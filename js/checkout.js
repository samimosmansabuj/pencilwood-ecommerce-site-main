/* =========================================
   STATE
========================================= */
let checkoutData = null;
let checkoutStartTracked = false;

let selectedDistrictId = null;

let selectedDeliveryCharge = 0;

let districtsData = [];

let CUSTOMER_PROFILE = null;

let appliedCoupon = null;  

let couponDiscount = 0;

let ckCustomState = {};

// campaign "price changed" handling (see the PRICE CHANGED section at the end of this file)
let priceChangeLines = [];      // lines shown in the #ckPriceChange panel
let lastPriceChangeResp = [];   // lines[] of the last HTTP 409 {code:"price_changed"} answer

(function injectCkCustomStyles() {
    if (document.getElementById("ckCustomStyles")) return;
    const st = document.createElement("style");
    st.id = "ckCustomStyles";
    st.textContent = `
        .ck-custom-box{margin-top:8px;padding:10px 12px;border:1px dashed #C9963A;border-radius:10px;background:#fffaf0;}
        .ck-custom-head{font-size:13px;font-weight:700;color:#8a6d2b;margin-bottom:8px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
        .ck-custom-chip{font-size:11px;font-weight:700;background:#C9963A;color:#fff;padding:1px 8px;border-radius:999px;}
        .ck-cf-field{margin-bottom:8px;}
        .ck-cf-field:last-child{margin-bottom:0;}
        .ck-cf-field label{display:block;font-size:12px;font-weight:600;margin-bottom:3px;color:#333;}
        .ck-cf-field .ck-req{color:#dc2626;}
        .ck-cf-field input,.ck-cf-field select,.ck-cf-field textarea{width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid #ccc;border-radius:8px;font-size:14px;font-family:inherit;background:#fff;}
        .ck-cf-field textarea{min-height:70px;resize:vertical;}
        .ck-cf-field input:focus,.ck-cf-field select:focus,.ck-cf-field textarea:focus{outline:none;border-color:#C9963A;}
        .ck-cf-field.error input,.ck-cf-field.error select,.ck-cf-field.error textarea{border-color:#dc2626;background:#fff5f5;}
    `;
    document.head.appendChild(st);
})();

function ckLineKey(item) {
    return item.cart_id != null ? `c${item.cart_id}` : `g${item.line_index}`;
}

function ckNoteMapKey(item) {
    return String(item.cart_id != null ? item.cart_id : item.line_index);
}

function ckCustomItems() {
    return (checkoutData?.items || []).filter(i => i.is_customized && !i.is_gift);
}

function ckCustomBlock(item) {
    if (!item.is_customized || item.is_gift) return "";

    const key = ckLineKey(item);
    const st = ckCustomState[key] || { f: {}, note: "" };
    const fields = Array.isArray(item.customization_fields) ? item.customization_fields : [];
    const extra = Number(item.customization_price || 0);
    const mandatory = item.customization_mode === "mandatory";

    let body;
    if (fields.length) {
        body = fields.map((f, i) => {
            const val = st.f[i] != null ? st.f[i] : "";
            const req = f.required ? ` <span class="ck-req">*</span>` : "";
            const ph = ckEscapeHtml(f.placeholder || "");
            const attrs = `data-ck-line="${key}" data-ck-field="${i}"`;
            let input;
            if (f.type === "textarea") {
                input = `<textarea ${attrs} maxlength="500" placeholder="${ph}">${ckEscapeHtml(val)}</textarea>`;
            } else if (f.type === "select") {
                const opts = (f.options || []).map(o =>
                    `<option value="${ckEscapeHtml(o)}" ${o === val ? "selected" : ""}>${ckEscapeHtml(o)}</option>`).join("");
                input = `<select ${attrs}><option value="">Select...</option>${opts}</select>`;
            } else if (f.type === "number") {
                input = `<input type="number" ${attrs} value="${ckEscapeHtml(val)}" placeholder="${ph}">`;
            } else {
                input = `<input type="text" ${attrs} maxlength="200" value="${ckEscapeHtml(val)}" placeholder="${ph}">`;
            }
            return `<div class="ck-cf-field" data-ck-wrap="${key}-${i}">
                        <label>${ckEscapeHtml(f.label)}${req}</label>${input}
                    </div>`;
        }).join("");
    } else {
        const val = st.note || item.customization_note || "";
        const ph = ckEscapeHtml(item.customization_placeholder || "Write what you want customized...");
        body = `<div class="ck-cf-field" data-ck-wrap="${key}-note">
                    <textarea data-ck-line="${key}" maxlength="1000" placeholder="${ph}">${ckEscapeHtml(val)}</textarea>
                </div>`;
    }

    return `<div class="ck-custom-box" data-ck-box="${key}">
                <div class="ck-custom-head">
                    ✏️ ${mandatory ? "Customization details" : "Customized"} — ${ckEscapeHtml(item.product)}
                    ${extra > 0 ? `<span class="ck-custom-chip">+৳ ${extra} each</span>` : ""}
                </div>
                ${body}
            </div>`;
}

function ckOnCustomInput(e) {
    const el = e.target;
    if (!el || !el.dataset || el.dataset.ckLine === undefined) return;
    const key = el.dataset.ckLine;
    const st = (ckCustomState[key] = ckCustomState[key] || { f: {}, note: "" });
    if (el.dataset.ckField !== undefined) st.f[el.dataset.ckField] = el.value;
    else st.note = el.value;
    if (String(el.value || "").trim()) el.closest(".ck-cf-field")?.classList.remove("error");
}
document.addEventListener("input", ckOnCustomInput);
document.addEventListener("change", ckOnCustomInput);

function ckComposeNote(item) {
    const st = ckCustomState[ckLineKey(item)] || { f: {}, note: "" };
    const fields = Array.isArray(item.customization_fields) ? item.customization_fields : [];
    if (!fields.length) {
        return String(st.note != null && st.note !== "" ? st.note : (item.customization_note || "")).trim().slice(0, 1000);
    }
    const lines = [];
    fields.forEach((f, i) => {
        const v = String(st.f[i] || "").trim();
        if (v) lines.push(`${f.label}: ${v}`);
    });
    return lines.join("\n").slice(0, 1000);
}

function ckCollectCustomNotes() {
    const out = {};
    ckCustomItems().forEach(item => { out[ckNoteMapKey(item)] = ckComposeNote(item); });
    return out;
}

function ckValidateCustomization() {
    for (const item of ckCustomItems()) {
        const key = ckLineKey(item);
        const st = ckCustomState[key] || { f: {}, note: "" };
        const fields = Array.isArray(item.customization_fields) ? item.customization_fields : [];
        let firstBad = null;

        if (fields.length) {
            fields.forEach((f, i) => {
                if (f.required && !String(st.f[i] || "").trim()) {
                    const w = document.querySelector(`[data-ck-wrap="${key}-${i}"]`);
                    w?.classList.add("error");
                    if (!firstBad) firstBad = w;
                }
            });
            if (!firstBad && !ckComposeNote(item)) {
                firstBad = document.querySelector(`[data-ck-wrap="${key}-0"]`);
                firstBad?.classList.add("error");
            }
        } else if (!ckComposeNote(item)) {
            firstBad = document.querySelector(`[data-ck-wrap="${key}-note"]`);
            firstBad?.classList.add("error");
        }

        if (firstBad || (!fields.length && !ckComposeNote(item))) {
            toast(`Please write the customization for ${item.product}`);
            (firstBad || document.querySelector(`[data-ck-box="${key}"]`))?.scrollIntoView({ behavior: "smooth", block: "center" });
            firstBad?.querySelector("input, textarea, select")?.focus();
            return false;
        }
    }
    return true;
}

/* =========================================
   INIT
========================================= */
window.addEventListener(
    "DOMContentLoaded",
    async () => {

        await loadDistricts();

        await loadCustomerProfile();

        await loadSavedAddresses();

        await loadCheckoutSummary();

        bindDistrictChange();

        bindAddressSelect();

        bindLiveValidationClear();

        bindOrderAttemptCapture();
    }
);

/* =========================================
   TOKEN
========================================= */
function getToken() {

    return (
        localStorage.getItem("access") ||
        localStorage.getItem("token") ||
        ""
    );
}

/* =========================================
   AUTH HEADERS
========================================= */
function getAuthHeaders() {
    const headers = {
        "Content-Type": "application/json"
    };

    const token = getToken();

    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }

    return headers;
}

/* =========================================
   CUSTOMER PROFILE
========================================= */
async function loadCustomerProfile() {
    if (!isLoggedIn()) return;

    try {
        const res = await fetch(`${API_BASE}/api/auth/profile/`, {
            method: "GET",
            headers: getAuthHeaders()
        });
        const data = await res.json();

        if (!data.status) return;

        CUSTOMER_PROFILE = data.data;

        const nameField = document.getElementById("ckName");
        const phoneField = document.getElementById("ckPhone");

        const phone = CUSTOMER_PROFILE.phone || "";
        const name = CUSTOMER_PROFILE.name || "";

        if (phoneField) {
            phoneField.value = phone;
            if (phone) {
                phoneField.readOnly = true;
                phoneField.classList.add("field-locked");
            } else {
                phoneField.readOnly = false;
                phoneField.classList.remove("field-locked");
            }
        }

        const hasRealName = name && name !== phone;

        if (nameField) {
            if (hasRealName) {
                nameField.value = name;
                nameField.readOnly = true;
                nameField.classList.add("field-locked");
            } else {
                nameField.readOnly = false;
                nameField.classList.remove("field-locked");
            }
        }

    } catch (err) {
        console.error("PROFILE LOAD ERROR:", err);
    }
}

/* =========================================
   LOAD DISTRICTS FROM BACKEND API
========================================= */
/* ===== OLD (bdapi.vercel.app) - commented out =====
async function loadDistricts() {

    const districtSelect =
        document.getElementById("ckDistrict");

    if (!districtSelect) return;

    try {

        const res = await fetch(
            "https://bdapi.vercel.app/api/v.1/district"
        );

        const data = await res.json();

        districtSelect.innerHTML = `
            <option value="">
                Select District
            </option>
        `;

        if (
            data.status === 200 &&
            data.success
        ) {

            districtsData = data.data;

            data.data.forEach(district => {

                districtSelect.innerHTML += `
                    <option
                        value="${district.name}"
                        data-id="${district.id}">
                        ${district.bn_name}
                    </option>
                `;
            });
        }

    } catch (err) {

        console.error(
            "DISTRICT ERROR:",
            err
        );
    }
}

===== END OLD ===== */

/* ===== PREVIOUS: bdapis.com API version - commented out =====
const DISTRICT_API_URL = "https://bdapis.com/api/v1.2/districts";
const DISTRICT_CACHE_KEY = "bd_districts_v1_2";

async function _ckFetchDistricts() {
    try {
        const cached = sessionStorage.getItem(DISTRICT_CACHE_KEY);
        if (cached) return JSON.parse(cached);
    } catch (e) {}

    const res = await fetch(DISTRICT_API_URL);
    const json = await res.json();
    const list = (json && json.data) || [];
    if (list.length) {
        try { sessionStorage.setItem(DISTRICT_CACHE_KEY, JSON.stringify(list)); } catch (e) {}
    }
    return list;
}

async function loadDistricts() {
    const select = document.getElementById("ckDistrict");
    if (!select) return;

    try {
        const list = await _ckFetchDistricts();
    districtsData = list;
        // single innerHTML write = fast
        select.innerHTML =
            '<option value="">Select District</option>' +
            list.map(d => `<option value="${d.district}" data-id="${d.district}">${d.districtbn}</option>`).join("");
    } catch (err) {
        console.error("District Load Error:", err);
    }
}
===== END PREVIOUS ===== */

/* ===== NEW: static local districts (no external API) ===== */
var _CK_DISTRICTS = [
    {
        "district": "Barguna",
        "districtbn": "বরগুনা",
        "coordinates": "22.0953, 90.1121"
    },
    {
        "district": "Barishal",
        "districtbn": "বরিশাল",
        "coordinates": "22.7022, 90.3696"
    },
    {
        "district": "Bhola",
        "districtbn": "ভোলা",
        "coordinates": "22.1785, 90.7101"
    },
    {
        "district": "Jhalokati",
        "districtbn": "ঝালকাঠী",
        "coordinates": "22.5721, 90.1870"
    },
    {
        "district": "Patuakhali",
        "districtbn": "পটুয়াখালী",
        "coordinates": "22.2249, 90.4548"
    },
    {
        "district": "Pirojpur",
        "districtbn": "পিরোজপুর",
        "coordinates": "22.5791, 89.9759"
    },
    {
        "district": "Bandarban",
        "districtbn": "বান্দরবান",
        "coordinates": "21.8311, 92.3686"
    },
    {
        "district": "Brahmanbaria",
        "districtbn": "ব্রাহ্মণবাড়িয়া",
        "coordinates": "23.9608, 91.1115"
    },
    {
        "district": "Chandpur",
        "districtbn": "চাঁদপুর",
        "coordinates": "23.2513, 90.8518"
    },
    {
        "district": "Chattogram",
        "districtbn": "চট্টগ্রাম",
        "coordinates": "22.5150, 91.7539"
    },
    {
        "district": "Cox's Bazar",
        "districtbn": "কক্স বাজার",
        "coordinates": "21.5641, 92.0282"
    },
    {
        "district": "Cumilla",
        "districtbn": "কুমিল্লা",
        "coordinates": "23.4576, 91.1809"
    },
    {
        "district": "Feni",
        "districtbn": "ফেনী",
        "coordinates": "22.9409, 91.4067"
    },
    {
        "district": "Khagrachari",
        "districtbn": "খাগড়াছড়ি",
        "coordinates": "23.1322, 91.9490"
    },
    {
        "district": "Lakshmipur",
        "districtbn": "লক্ষ্মীপুর",
        "coordinates": "22.9447, 90.8282"
    },
    {
        "district": "Noakhali",
        "districtbn": "নোয়াখালী",
        "coordinates": "22.8724, 91.0973"
    },
    {
        "district": "Rangamati",
        "districtbn": "রাঙ্গামাটি",
        "coordinates": "22.7324, 92.2985"
    },
    {
        "district": "Dhaka",
        "districtbn": "ঢাকা",
        "coordinates": "23.8105, 90.3372"
    },
    {
        "district": "Faridpur",
        "districtbn": "ফরিদপুর",
        "coordinates": "23.5424, 89.6309"
    },
    {
        "district": "Gazipur",
        "districtbn": "গাজীপুর",
        "coordinates": "24.0958, 90.4125"
    },
    {
        "district": "Gopalganj",
        "districtbn": "গোপালগঞ্জ",
        "coordinates": "23.0488, 89.8879"
    },
    {
        "district": "Kishoreganj",
        "districtbn": "কিশোরগঞ্জ",
        "coordinates": "24.4260, 90.9821"
    },
    {
        "district": "Madaripur",
        "districtbn": "মাদারীপুর",
        "coordinates": "23.2393, 90.1870"
    },
    {
        "district": "Manikganj",
        "districtbn": "মানিকগঞ্জ",
        "coordinates": "23.8617, 90.0003"
    },
    {
        "district": "Munshiganj",
        "districtbn": "মুন্সিগঞ্জ",
        "coordinates": "23.4981, 90.4127"
    },
    {
        "district": "Narayanganj",
        "districtbn": "নারায়ণগঞ্জ",
        "coordinates": "23.7147, 90.5636"
    },
    {
        "district": "Narsingdi",
        "districtbn": "নরসিংদী",
        "coordinates": "24.1344, 90.7860"
    },
    {
        "district": "Rajbari",
        "districtbn": "রাজবাড়ী",
        "coordinates": "23.7151, 89.5875"
    },
    {
        "district": "Shariatpur",
        "districtbn": "শরিয়তপুর",
        "coordinates": "23.2423, 90.4348"
    },
    {
        "district": "Tangail",
        "districtbn": "টাঙ্গাইল",
        "coordinates": "24.3917, 89.9948"
    },
    {
        "district": "Bagerhat",
        "districtbn": "বাগেরহাট",
        "coordinates": "22.6602, 89.7895"
    },
    {
        "district": "Chuadanga",
        "districtbn": "চুয়াডাঙ্গা",
        "coordinates": "23.6161, 88.8263"
    },
    {
        "district": "Jashore",
        "districtbn": "যশোর",
        "coordinates": "23.1634, 89.2182"
    },
    {
        "district": "Jhenaidah",
        "districtbn": "ঝিনাইদহ",
        "coordinates": "23.5450, 89.1726"
    },
    {
        "district": "Khulna",
        "districtbn": "খুলনা",
        "coordinates": "22.6738, 89.3967"
    },
    {
        "district": "Kushtia",
        "districtbn": "কুষ্টিয়া",
        "coordinates": "23.8907, 89.1099"
    },
    {
        "district": "Magura",
        "districtbn": "মাগুরা",
        "coordinates": "23.4290, 89.4364"
    },
    {
        "district": "Meherpur",
        "districtbn": "মেহেরপুর",
        "coordinates": "23.8052, 88.6724"
    },
    {
        "district": "Narail",
        "districtbn": "নড়াইল",
        "coordinates": "23.1163, 89.5840"
    },
    {
        "district": "Satkhira",
        "districtbn": "সাতক্ষীরা",
        "coordinates": "22.3155, 89.1115"
    },
    {
        "district": "Jamalpur",
        "districtbn": "জামালপুর",
        "coordinates": "25.0831, 89.7853"
    },
    {
        "district": "Mymensingh",
        "districtbn": "ময়মনসিংহ",
        "coordinates": "24.7539, 90.4073"
    },
    {
        "district": "Netrokona",
        "districtbn": "নেত্রকোনা",
        "coordinates": "24.8103, 90.8656"
    },
    {
        "district": "Sherpur",
        "districtbn": "শেরপুর",
        "coordinates": "25.0746, 90.1495"
    },
    {
        "district": "Bogura",
        "districtbn": "বগুড়া",
        "coordinates": "24.8510, 89.3697"
    },
    {
        "district": "Joypurhat",
        "districtbn": "জয়পুরহাট",
        "coordinates": "25.0947, 89.0945"
    },
    {
        "district": "Naogaon",
        "districtbn": "নওগাঁ",
        "coordinates": "24.9132, 88.7531"
    },
    {
        "district": "Natore",
        "districtbn": "নাটোর",
        "coordinates": "24.4102, 89.0076"
    },
    {
        "district": "Chapai Nawabganj",
        "districtbn": "চাঁপাইনবাবগঞ্জ",
        "coordinates": "24.7413, 88.2912"
    },
    {
        "district": "Pabna",
        "districtbn": "পাবনা",
        "coordinates": "24.1585, 89.4481"
    },
    {
        "district": "Rajshahi",
        "districtbn": "রাজশাহী",
        "coordinates": "24.3733, 88.6049"
    },
    {
        "district": "Sirajganj",
        "districtbn": "সিরাজগঞ্জ",
        "coordinates": "24.3141, 89.5700"
    },
    {
        "district": "Dinajpur",
        "districtbn": "দিনাজপুর",
        "coordinates": "25.6279, 88.6332"
    },
    {
        "district": "Gaibandha",
        "districtbn": "গাইবান্ধা",
        "coordinates": "25.3297, 89.5430"
    },
    {
        "district": "Kurigram",
        "districtbn": "কুড়িগ্রাম",
        "coordinates": "25.8072, 89.6295"
    },
    {
        "district": "Lalmonirhat",
        "districtbn": "লালমনিরহাট",
        "coordinates": "25.9923, 89.2847"
    },
    {
        "district": "Nilphamari",
        "districtbn": "নিলফামারী",
        "coordinates": "25.8483, 88.9414"
    },
    {
        "district": "Panchagarh",
        "districtbn": "পঞ্চগড়",
        "coordinates": "26.2709, 88.5952"
    },
    {
        "district": "Rangpur",
        "districtbn": "রংপুর",
        "coordinates": "25.7468, 89.2508"
    },
    {
        "district": "Thakurgaon",
        "districtbn": "ঠাকুরগাঁও",
        "coordinates": "26.0418, 88.4283"
    },
    {
        "district": "Habiganj",
        "districtbn": "হবিগঞ্জ",
        "coordinates": "24.4771, 91.4507"
    },
    {
        "district": "Moulvibazar",
        "districtbn": "মৌলভীবাজার",
        "coordinates": "24.3095, 91.7315"
    },
    {
        "district": "Sunamganj",
        "districtbn": "সুনামগঞ্জ",
        "coordinates": "25.0715, 91.3992"
    },
    {
        "district": "Sylhet",
        "districtbn": "সিলেট",
        "coordinates": "24.8993, 91.8700"
    }
];

async function loadDistricts() {
    const select = document.getElementById("ckDistrict");
    if (!select) return;

    districtsData = _CK_DISTRICTS;
    select.innerHTML =
        '<option value="">Select District</option>' +
        _CK_DISTRICTS.map(d => `<option value="${d.district}" data-id="${d.district}">${d.districtbn}</option>`).join("");
}

/* =========================================
   DISTRICT CHANGE
========================================= */
function bindDistrictChange() {

    const districtSelect =
        document.getElementById("ckDistrict");

    if (!districtSelect) return;

    districtSelect.addEventListener(
        "change",
        async () => {

            selectedDistrictId =
                districtSelect.value;

            await loadCheckoutSummary();
        }
    );
}

/* =========================================
   LOAD CHECKOUT SUMMARY (auth or guest)
========================================= */
function ckTrackCheckoutStart(summary) {
    const items = summary.items || [];
    if (checkoutStartTracked || !items.length || !document.getElementById("checkoutProducts")) return;
    checkoutStartTracked = true;
    window.trackEvent?.("checkout_start", { total: summary.subtotal || 0, item_count: items.length });
}

async function loadCheckoutSummary() {

    try {
        const district = document.getElementById("ckDistrict")?.value;

        if (isLoggedIn()) {
            const selectedCartIds = JSON.parse(localStorage.getItem("checkout_cart_ids")) || [];
            const params = new URLSearchParams();
            selectedCartIds.forEach(id => params.append("cart_ids", id));
            if (district) params.append("district", district);
            params.append("offer_picks", JSON.stringify(getOfferPicks()));

            const res = await fetch(`${API_BASE}/api/checkout/summary/?${params.toString()}`, {
                method: "GET",
                headers: getAuthHeaders()
            });
            const data = await res.json();

            if (!data.status) {
                ckSummaryFailed(data, res.status);
                return;
            }

            checkoutData = data.data;
            selectedDeliveryCharge = Number(data.data.delivery_charge || 0);
            renderDeliveryChargeText();
            ckSyncPriceChanges(data.data.items || []);
            renderCheckoutProducts(data.data.items || []);
            renderOffers(data.data.offers || []);
            renderSummary(data.data.items || [], data.data.subtotal || 0);
            ckTrackCheckoutStart(data.data);
            await revalidateAppliedCouponIfAny();

            GAInitiateCheckoutEvent(
                (data.data.items || []).map(item => ({
                    id: item.product_id,
                    name: item.product,
                    price: item.total / item.quantity,
                    quantity: item.quantity,
                    ...ckTrackCampaign(item)
                })),
                data.data.subtotal || 0
            );

        } else {
            const guestItems = JSON.parse(localStorage.getItem("checkout_guest_items")) || [];

            if (!guestItems.length) {
                toast("No items to checkout");
                return;
            }

            const params = new URLSearchParams();
            params.append("items", JSON.stringify(guestItems));
            if (district) params.append("district", district);
            params.append("offer_picks", JSON.stringify(getOfferPicks()));

            const res = await fetch(`${API_BASE}/api/checkout/summary/?${params.toString()}`, {
                method: "GET"
            });
            const data = await res.json();

            if (!data.status) {
                ckSummaryFailed(data, res.status);
                return;
            }

            checkoutData = data.data;
            selectedDeliveryCharge = Number(data.data.delivery_charge || 0);
            renderDeliveryChargeText();
            ckSyncPriceChanges(data.data.items || []);
            renderCheckoutProducts(data.data.items || []);
            renderOffers(data.data.offers || []);
            renderSummary(data.data.items || [], data.data.subtotal || 0);
            ckTrackCheckoutStart(data.data);
            await revalidateAppliedCouponIfAny();

            GAInitiateCheckoutEvent(
                (data.data.items || []).map(item => ({
                    id: item.product_id,
                    name: item.product,
                    price: item.total / item.quantity,
                    quantity: item.quantity,
                    ...ckTrackCampaign(item)
                })),
                data.data.subtotal || 0
            );
        }

    } catch (err) {
        console.error("CHECKOUT ERROR:", err);
        ckSummaryFailed({ message: "Failed to load checkout" }, 0);
    }
}

/* The summary could not be loaded: never leave the page on "Loading checkout..." with a ৳0 total.
   Show what went wrong and a way back to the cart (or a retry). */
function ckSummaryFailed(data, httpStatus) {
    const msg = (data && data.message) || "Checkout failed";
    toast(msg);
    checkoutData = null;
    const box = document.getElementById("checkoutProducts");
    if (box) {
        box.innerHTML = `
            <div class="ck-product" style="flex-direction:column;align-items:flex-start;gap:10px;">
                <div style="color:#b91c1c;font-weight:600;">${ckEscapeHtml(msg)}</div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <a class="ck-pc-btn" href="/cart" style="text-decoration:none;">Back to cart</a>
                    <button type="button" class="ck-pc-btn" onclick="loadCheckoutSummary()">Try again</button>
                </div>
            </div>`;
    }
}

function renderDeliveryChargeText() {
    const info = checkoutData && checkoutData.delivery_info;
    // before a district is chosen we show the CHEAPEST charge and say which area it is for
    const preview = !!(info && !info.district_selected && info.groups && info.groups.length && info.varies);

    let label = "Delivery Charge";
    if (preview) {
        const cheapest = info.groups[0].districts;          // groups are sorted cheapest first
        if (cheapest.length <= 2) label = `Inside ${cheapest.join(" & ")} Delivery Charge`;
    }

    const boxLabel = document.getElementById("deliveryChargeLabel");
    if (boxLabel) boxLabel.textContent = label + ":";
    const sumLabel = document.getElementById("ckShippingLabel");
    if (sumLabel) sumLabel.textContent = label;

    const deliveryText = document.getElementById("deliveryChargeText");
    if (deliveryText) deliveryText.innerText = `৳ ${selectedDeliveryCharge}`;

    // the per-product list is only meaningful for a real district, so hide it until one is chosen
    const wrap = document.getElementById("deliveryBreakdownWrap");
    if (wrap) wrap.style.display = preview ? "none" : "";
}

/* =========================================
   RENDER PRODUCTS
========================================= */
function renderCheckoutProducts(items) {
    const container = document.getElementById("checkoutProducts");
    if (!container) return;
    container.innerHTML = "";

    if (!items.length) {
        container.innerHTML = `<div class="empty-checkout">No checkout items found</div>`;
        return;
    }

    items.forEach(item => {
        const variantText = item.variant && typeof item.variant === "object"
            ? Object.values(item.variant).join(" / ")
            : "";

        const giftBadge = item.is_gift
            ? `<span style="color:#16a34a;font-size:11px;font-weight:700;background:#dcfce7;padding:1px 7px;border-radius:999px;margin-left:6px;">🎁 GIFT</span>`
            : "";

        container.innerHTML += `
            <div class="ck-product${item.is_gift ? ' ck-product-gift' : ''}">
                <div class="ck-product-info">
                    <div class="ck-product-name">
                        ${item.product}${giftBadge}
                        ${variantText ? `<span style="color:#888;font-size:12px"> (${variantText})</span>` : ""}
                    </div>
                    ${ckCampTag(item)}
                    <div class="ck-product-meta">
                        ${item.is_gift ? `Qty: ${item.quantity}` : `Qty:
                        <span class="ck-qty">
                            <button type="button" class="ck-qty-btn" data-ck-qty="-1" data-key="${ckLineKey(item)}" ${Number(item.quantity) <= 1 ? "disabled" : ""} aria-label="Decrease quantity">−</button>
                            <span class="ck-qty-n">${item.quantity}</span>
                            <button type="button" class="ck-qty-btn" data-ck-qty="1" data-key="${ckLineKey(item)}" aria-label="Increase quantity">+</button>
                        </span>`}
                    </div>
                    ${item.is_customized && Number(item.customization_price) > 0 && Number(item.quantity) > 0
                        ? `<div class="ck-product-meta" style="color:#8a6d2b;">Base ৳ ${Math.round(item.total / item.quantity - item.customization_price)} + Customization ৳ ${item.customization_price}${item.quantity > 1 ? " each" : ""}</div>`
                        : ""}
                    ${ckCustomBlock(item)}
                </div>
                <div class="ck-product-right">
                    <div class="ck-product-price">
                        ৳ ${item.total}
                    </div>
                </div>
            </div>
        `;
    });
}

/* =========================================
   RENDER SUMMARY
========================================= */
function renderSummary(items, subtotal) {
    const summaryBox = document.getElementById("checkoutSummaryItems");
    if (!summaryBox) return;
    summaryBox.innerHTML = "";
    let breakdownHtml = "";
    // the server decides how delivery is counted (delivery_info.count_mode); the browser never computes it
    const dInfo = checkoutData && checkoutData.delivery_info;
    const orderWise = !!(dInfo && dInfo.count_mode === "ORDER_WISE");

    items.forEach(item => {
        const variantText = item.variant && typeof item.variant === "object"
            ? Object.values(item.variant).join(" / ")
            : "";

        const giftBadge = item.is_gift
            ? `<span style="color:#16a34a;font-size:11px;font-weight:700;background:#dcfce7;padding:1px 7px;border-radius:999px;margin-left:6px;">🎁 GIFT</span>`
            : "";

        summaryBox.innerHTML += `
            <div class="sum-row">
                <span>
                    ${item.product}${giftBadge}${variantText ? ` (${variantText})` : ""}${item.campaign && !item.is_gift ? ' <small class="cmp-sum-tag" title="Campaign price">🏷</small>' : ""}
                    × ${item.quantity}
                </span>
                <span>
                    ৳ ${item.total}
                </span>
            </div>
        `;

        // PER PRODUCT: a product's charge is on its first row only (the server sends 0 on its other rows);
        // PER ORDER: no per-product charge, ONE order line is added after the loop.
        if (!orderWise && Number(item.delivery_charge || 0) > 0) {
            breakdownHtml += `
                <div class="delivery-item">
                    <span class="delivery-item-name">${item.product}</span>
                    <span class="delivery-item-charge">৳ ${item.delivery_charge}</span>
                </div>
            `;
        }
    });

    if (orderWise && Number(checkoutData.delivery_charge || 0) > 0) {
        breakdownHtml = `
            <div class="delivery-item">
                <span class="delivery-item-name">Delivery charge</span>
                <span class="delivery-item-charge">৳ ${checkoutData.delivery_charge}</span>
            </div>
        `;
    }

    document.getElementById("ckSubtotal").innerText = subtotal;

    const breakdown = document.getElementById("deliveryBreakdown");
    if (breakdown) {
        // cart with a campaign line: show the server's groups (campaign name / "Regular items"); otherwise unchanged
        breakdown.innerHTML = ckDeliveryGroupsHtml() || breakdownHtml || `<div class="delivery-item">No delivery charge</div>`;
    }

    updateTotals();
}

/* =========================================
   UPDATE TOTALS
========================================= */
function updateTotals() {

    const subtotal =
        Number(
            document.getElementById(
                "ckSubtotal"
            ).innerText || 0
        );

    const shipping =
        Number(
            selectedDeliveryCharge || 0
        );

    const subtotalAfterDiscount =
        subtotal - couponDiscount;

    const total = 
        subtotalAfterDiscount + shipping;

    const afterDiscountRow = 
        document.getElementById(
            "subtotalAfterDiscountRow"
        );
    const afterDiscountAmount = 
        document.getElementById(
            "ckSubtotalAfterDiscount"
        );

    if (couponDiscount > 0) {
        if (afterDiscountRow) afterDiscountRow.style.display = "flex";
        if (afterDiscountAmount) afterDiscountAmount.innerText = subtotalAfterDiscount;
    } else {
        if (afterDiscountRow) afterDiscountRow.style.display = "none";
    }

    document.getElementById(
        "ckShipping"
    ).innerText = shipping;

    document.getElementById(
        "ckTotal"
    ).innerText = total;
}

/* =========================================
   COUPON
========================================= */

async function revalidateAppliedCouponIfAny() {
    if (!appliedCoupon) return;
    await applyCoupon(appliedCoupon.code, true);
}

function setCouponMessage(message, type) {
    const el = document.getElementById("couponMessage");
    if (!el) return;
    el.textContent = message || "";
    el.className = "coupon-message" + (type ? ` ${type}` : "");
}

function updateCouponUI() {
    const row = document.getElementById("couponDiscountRow");
    const codeEl = document.getElementById("ckCouponCode");
    const amountEl = document.getElementById("ckCouponDiscount");
    const input = document.getElementById("ckCouponInput");
    const btn = document.getElementById("couponApplyBtn");

    if (appliedCoupon) {
        if (row) row.style.display = "flex";
        if (codeEl) codeEl.textContent = appliedCoupon.code;
        if (amountEl) amountEl.innerText = couponDiscount;

        if (input) {
            input.value = appliedCoupon.code;
            input.disabled = true;
        }
        if (btn) {
            btn.textContent = "Remove";
            btn.classList.add("remove");
            btn.setAttribute("onclick", "removeCoupon()");
        }
    } else {
        if (row) row.style.display = "none";
        if (input) input.disabled = false;
        if (btn) {
            btn.textContent = "Apply";
            btn.classList.remove("remove");
            btn.setAttribute("onclick", "applyCoupon()");
        }
    }

    updateTotals();
}


async function applyCoupon(code, silent) {
    const input = document.getElementById("ckCouponInput");
    const btn = document.getElementById("couponApplyBtn");

    const couponCode = (code || input?.value || "").trim();

    if (!couponCode) {
        if (!silent) setCouponMessage("Enter a coupon code", "error");
        return;
    }

    const phone = document.getElementById("ckPhone")?.value.trim();
    if (!phone) {
        if (!silent) {
            setCouponMessage("", "");
            toast("Please enter your phone number first");
        }
        return;
    }

    const items = (checkoutData?.items || [])
        .filter(item => !item.is_gift)
        .map(item => ({
            product_id: item.product_id,
            variant_id: item.variant_id || null,
            quantity: item.quantity,
            ...(item.campaign ? { campaign: item.campaign, surface: "campaign_page" } : {})
        }));

    if (btn && !silent) btn.disabled = true;

    try {
        const res = await fetch(`${API_BASE}/site/api/apply-coupon/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                code: couponCode,
                phone,
                items
            })
        });
        const data = await res.json();

        if (data.status) {
            appliedCoupon = { code: data.data.code };
            couponDiscount = Number(data.data.discount_amount || 0);
            // the API may add a rule note (e.g. coupon not applied to campaign items) - show it as sent
            const couponNote = (data.data && (data.data.note || data.data.message)) || "";
            setCouponMessage(`Coupon "${data.data.code}" applied` + (couponNote ? ` — ${couponNote}` : ""), "success");
        } else {
            appliedCoupon = null;
            couponDiscount = 0;
            setCouponMessage(data.message || "Invalid coupon code", "error");
        }

    } catch (err) {
        console.error("COUPON ERROR:", err);
        appliedCoupon = null;
        couponDiscount = 0;
        if (!silent) setCouponMessage("Failed to apply coupon", "error");
    }

    if (btn) btn.disabled = false;
    updateCouponUI();
}

function removeCoupon() {
    appliedCoupon = null;
    couponDiscount = 0;
    setCouponMessage("", "");

    const input = document.getElementById("ckCouponInput");
    if (input) input.value = "";

    updateCouponUI();
}

/* =========================================
   LOAD SAVED ADDRESSES
========================================= */
async function loadSavedAddresses() {

    const select =
        document.getElementById(
            "ckAddressSelect"
        );

    if (!select) return;

    // Saved addresses are only for logged-in accounts. Guests just type the address.
    const savedField = document.getElementById("ckSavedAddressField");
    const addressLabel = document.getElementById("ckAddressFieldLabel");
    if (!isLoggedIn()) {
        window.__SAVED_ADDRESSES__ = [];
        if (savedField) savedField.style.display = "none";
        if (addressLabel) addressLabel.textContent = "Address";
        return;
    }
    if (savedField) savedField.style.display = "";

    let addresses = [];

    const token = localStorage.getItem("access") || localStorage.getItem("token");

    if (token) {
        try {
            const res = await fetch(`${API_BASE}/api/addresses/`, {
                headers: { "Authorization": `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.status && Array.isArray(data.data)) {
                addresses = data.data;
            }
        } catch (err) {
            console.error("LOAD SAVED ADDRESSES ERROR:", err);
        }
    } else {
        addresses =
            JSON.parse(
                localStorage.getItem(
                    "pw_addresses"
                )
            ) || [];
    }

    window.__SAVED_ADDRESSES__ = addresses;

    select.innerHTML = `
        <option value="">
            Select Saved Address
        </option>
    `;

    addresses.forEach((addr, index) => {

        select.innerHTML += `
            <option value="${index}">
                ${addr.address} — ${addr.district}
            </option>
        `;
    });
}

/* =========================================
   ADDRESS SELECT
========================================= */
function bindAddressSelect() {

    const select =
        document.getElementById(
            "ckAddressSelect"
        );

    if (!select) return;

    select.addEventListener(
        "change",
        () => {

            const addresses = window.__SAVED_ADDRESSES__ || [];

            const selected =
                addresses[select.value];

            const addressField = document.getElementById("ckAddress");
            const districtSelect = document.getElementById("ckDistrict");
            const nameField = document.getElementById("ckName");
            const phoneField = document.getElementById("ckPhone");

            const addressLabel = document.getElementById("ckAddressFieldLabel");

            if (!selected) {
                if (addressField) {
                    addressField.value = "";
                    addressField.readOnly = false;
                    addressField.placeholder = "Area / Road / House";
                }
                if (districtSelect) {
                    districtSelect.disabled = false;
                    districtSelect.value = "";
                }
                if (addressLabel) addressLabel.textContent = "Or Enter New Address";
                return;
            }

            if (addressLabel) addressLabel.textContent = "Using Saved Address";

            if (nameField && !nameField.readOnly) {
                nameField.value = selected.name || "";
            }

            if (phoneField && !phoneField.readOnly) {
                phoneField.value = selected.phone || "";
            }

            if (addressField) {
                addressField.value = selected.address || "";
                addressField.readOnly = true;
            }

            if (districtSelect) {
                districtSelect.value = selected.district || "";
                districtSelect.disabled = true;
                districtSelect.dispatchEvent(new Event("change"));
            }

            selectedDistrictId =
                selected.district || "";

            loadCheckoutSummary();
        }
    );
}

/* =========================================
   VALIDATION
========================================= */

// Fields checked on submit, in the order they appear on the form.
// `label` is used in the toast message shown to the user.
const CHECKOUT_REQUIRED_FIELDS = [
    { id: "ckName", label: "Full Name" },
    { id: "ckPhone", label: "Phone Number" },
    { id: "ckAddress", label: "Delivery Address" },
    { id: "ckDistrict", label: "District" },
];

function clearFieldError(el) {
    if (!el) return;
    el.classList.remove("field-error");
    const wrap = el.closest(".ck-field") || el.parentElement;
    wrap?.querySelector(".field-error-msg")?.remove();
}

function clearAllFieldErrors() {
    CHECKOUT_REQUIRED_FIELDS.forEach(f => {
        clearFieldError(document.getElementById(f.id));
    });
}

function showFieldError(el, message) {
    if (!el) return;
    el.classList.add("field-error");

    // avoid duplicate messages if validate runs more than once
    const wrap = el.closest(".ck-field") || el.parentElement;
    wrap?.querySelector(".field-error-msg")?.remove();

    const msgEl = document.createElement("div");
    msgEl.className = "field-error-msg";
    msgEl.textContent = message;
    wrap?.appendChild(msgEl);
}

// Re-validates a single field as the user types/selects, so the red
// highlight clears the moment they fix it (no need to resubmit).
function bindLiveValidationClear() {
    CHECKOUT_REQUIRED_FIELDS.forEach(f => {
        const el = document.getElementById(f.id);
        if (!el) return;
        const evt = (el.tagName === "SELECT") ? "change" : "input";
        el.addEventListener(evt, () => {
            if (el.value && el.value.trim()) {
                clearFieldError(el);
            }
        });
    });
}

/* =========================================
   ORDER ATTEMPT (pre-purchase phone capture)
========================================= */
function bindOrderAttemptCapture() {
    const phoneField = document.getElementById("ckPhone");
    if (!phoneField) return;
    phoneField.addEventListener("blur", saveOrderAttemptIfPossible);
}

function ckEscapeHtml(str) {
    return String(str == null ? "" : str)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

async function saveOrderAttemptIfPossible() {
    const phone = document.getElementById("ckPhone")?.value.trim();
    if (!phone || phone.length < 11) return;

    const items = checkoutData?.items || [];
    if (!items.length) return;

    const payload = {
        customer: {
            name: document.getElementById("ckName")?.value.trim() || "",
            phone,
            address: document.getElementById("ckAddress")?.value.trim() || "",
            district: document.getElementById("ckDistrict")?.value || ""
        },
        products: items.map(item => ({
            id: item.product_id,
            variant_id: item.variant_id || null,
            quantity: item.quantity
        })),
        source: "checkout",
        page_url: window.location.href
    };

    try {
        await fetch(`${API_BASE}/site/api/order-attempt/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
    } catch (err) {
        console.error("ORDER ATTEMPT SAVE ERROR:", err);
    }
}


function validateCheckoutForm() {
    clearAllFieldErrors();

    const missing = [];

    CHECKOUT_REQUIRED_FIELDS.forEach(f => {
        const el = document.getElementById(f.id);
        if (!el) return;
        const value = (el.value || "").trim();
        if (!value) {
            missing.push(f);
            showFieldError(el, `${f.label} is required`);
        }
    });

    if (missing.length) {
        const first = document.getElementById(missing[0].id);

        if (missing.length === 1) {
            toast(`Please fill in ${missing[0].label}`);
        } else {
            const names = missing.map(f => f.label).join(", ");
            toast(`Please fill in the highlighted fields: ${names}`);
        }

        first?.scrollIntoView({ behavior: "smooth", block: "center" });
        first?.focus();

        return false;
    }

    return true;
}

/* =========================================
   PLACE ORDER (auth or guest)
========================================= */
async function placeOrder() {

    if (!validateCheckoutForm()) {
        return;
    }

    if (!ckValidateCustomization()) {
        return;
    }

    // pressing Place Order again after a "price changed" message confirms the new (regular) price
    if (!(await ckResolveStalePriceChanges())) {
        return;
    }

    const placeBtn = document.getElementById("placeOrderBtn");
    if (placeBtn) {
        if (placeBtn.disabled) return;
        placeBtn.disabled = true;
        placeBtn.textContent = "Placing Order...";
    }

    const name = document.getElementById("ckName").value.trim();
    const phone = document.getElementById("ckPhone").value.trim();
    const address = document.getElementById("ckAddress").value.trim();
    const district = document.getElementById("ckDistrict").value;
    const note = (document.getElementById("ckNote")?.value || "").trim();

    try {
        let body;
        const attribution = window.getAttributionData ? window.getAttributionData() : {};
        const couponCode = appliedCoupon ? appliedCoupon.code : null;

        if (isLoggedIn()) {
            const selectedCartIds = JSON.parse(localStorage.getItem("checkout_cart_ids")) || [];
            const guestItemsFallback = JSON.parse(localStorage.getItem("checkout_guest_items")) || [];
            body = { cart_ids: selectedCartIds, items: guestItemsFallback, name, phone, address, district, note, coupon_code: couponCode, offer_picks: getOfferPicks(), customization_notes: ckCollectCustomNotes(), ...attribution };
        } else {
            const guestItems = JSON.parse(localStorage.getItem("checkout_guest_items")) || [];
            if (!guestItems.length) {
                toast("No items to checkout");
                return;
            }
            body = { items: guestItems, name, phone, address, district, note, coupon_code: couponCode, offer_picks: getOfferPicks(), customization_notes: ckCollectCustomNotes(), ...attribution };
        }

        const res = await fetch(`${API_BASE}/api/checkout/place-order/`, {
            method: "POST",
            headers: getAuthHeaders(),
            body: JSON.stringify(body)
        });
        const data = await res.json();

        if (data.status) {
            GAInitiatePurchaseEvent(
                (checkoutData?.items || []).map(item => ({
                    id: item.product_id,
                    name: item.product,
                    price: item.total / item.quantity,
                    quantity: item.quantity,
                    ...ckTrackCampaign(item)
                })),
                checkoutData?.subtotal || 0,
                data.order_id,
                { name, phone, address, district }
            );

            localStorage.removeItem("checkout_cart_ids"); localStorage.removeItem("checkout_offer_picks");
            localStorage.removeItem("checkout_guest_items");

            appliedCoupon = null;
            couponDiscount = 0;

            if (!isLoggedIn()) {
                clearGuestCart();
            } else if (CUSTOMER_PROFILE && (!CUSTOMER_PROFILE.name || CUSTOMER_PROFILE.name === CUSTOMER_PROFILE.phone)) {
                fetch(`${API_BASE}/api/auth/profile/`, {
                    method: "PUT",
                    headers: getAuthHeaders(),
                    body: JSON.stringify({ name })
                }).catch(err => console.error("PROFILE NAME SAVE ERROR:", err));
            }

            localStorage.removeItem("checkout_cart_ids"); localStorage.removeItem("checkout_offer_picks");
            localStorage.removeItem("checkout_guest_items");
            if (!isLoggedIn()) clearGuestCart();

            showOrderSuccess(data);
        } else {
            if (data.code === "price_changed") {
                ckHandlePriceChanged(data);
                if (placeBtn) {
                    placeBtn.textContent = "Place Order";
                    placeBtn.disabled = false;
                }
                return;
            }
            if (data.otp_required) {
                showOtpVerifyModal({
                    phone: data.phone || phone,
                    message: data.message,
                    purpose: data.order_otp ? "order" : "blocked",
                    apiBase: API_BASE,
                    orderEndpoint: "/api/checkout/place-order/",
                    orderPayload: body,
                    onSuccess: function (successData) {
                        showOrderSuccess(successData);
                    }
                });
                // if (placeBtn) {
                //     placeBtn.textContent = "Place Order";
                //     placeBtn.disabled = false;
                // }
                return;
            } else {
                toast(data.message || "Order failed");

                if (data.field && document.getElementById(data.field)) {
                    showFieldError(document.getElementById(data.field), data.message || "Invalid value");
                }
                if (placeBtn) {
                    placeBtn.textContent = "Place Order";
                    placeBtn.disabled = false;
                }
            }
        }
    } catch (err) {
        console.error("ORDER ERROR:", err);
        toast("Something went wrong. Please try again.");
        if (placeBtn) {
            placeBtn.textContent = "Place Order";
            placeBtn.disabled = false;
        }
    }
}

/* =========================================
   TOAST
========================================= */
function toast(msg) {

    const c =
        document.getElementById(
            "toast-container"
        );

    if (!c) {
        alert(msg);
        return;
    }

    const el =
        document.createElement("div");

    el.className = "toast";

    el.innerText = msg;

    c.appendChild(el);

    setTimeout(() => {
        el.classList.add("show");
    }, 50);

    setTimeout(() => {

        el.classList.remove("show");

        setTimeout(() => {
            el.remove();
        }, 300);

    }, 2800);
}

/* =========================================
   SUCCESS POP-UP
========================================= */

function showOrderSuccess(data) {

    window.trackEvent?.("order_placed", {
        order_id: data?.order_id,
        total: checkoutData?.subtotal || 0,
        item_count: (checkoutData?.items || []).length,
    });

    localStorage.removeItem("checkout_cart_ids"); localStorage.removeItem("checkout_offer_picks");
    localStorage.removeItem("checkout_guest_items");

    if (!isLoggedIn()) {
        clearGuestCart();
    }

    const redirectUrl = isLoggedIn() ? "/my-orders" : "/";
    const billHtml = (window.OrderBill && OrderBill.html(data && data.bill)) || "";
    const seconds = billHtml ? 15 : 3;

    const overlay = document.createElement("div");

    overlay.id = "orderSuccessModal";

    overlay.innerHTML = `
        <div class="success-modal" style="max-height:92vh;overflow-y:auto;">

            ${billHtml || `
            <div class="success-icon">
                ✓
            </div>

            <h2>
                Order Placed Successfully
            </h2>

            <p>
                Thank you for your order.
                We have received your order and
                will contact you soon.
            </p>`}

            <div class="success-order-text" style="margin-top:14px;">
                Redirecting in <b id="orderRedirectCountdown">${seconds}</b> seconds...
            </div>

        </div>
    `;

    document.body.appendChild(overlay);

    let left = seconds;
    const countEl = overlay.querySelector("#orderRedirectCountdown");
    const timer = setInterval(() => {
        left -= 1;
        if (countEl) countEl.textContent = Math.max(left, 0);
        if (left <= 0) {
            clearInterval(timer);
            window.location.href = redirectUrl;
        }
    }, 1000);
}

function toggleDeliveryBreakdown() {

    const box =
        document.getElementById(
            "deliveryBreakdown"
        );

    const arrow =
        document.getElementById(
            "deliveryArrow"
        );

    if (!box) return;

    box.classList.toggle("show");

    if (
        box.classList.contains("show")
    ) {

        arrow.innerText = "▲";

    } else {

        arrow.innerText = "▼";
    }
}

/* =========================================
   OFFERS (buy X get Y free) - free item chooser
========================================= */
// English digits -> Bengali digits (offer texts are Bengali, so the numbers should be too)
const ofToBn = n => String(n == null ? "" : n).replace(/\d/g, d => "০১২৩৪৫৬৭৮৯"[d]);

function getOfferPicks() {
    try { return JSON.parse(localStorage.getItem("checkout_offer_picks")) || {}; }
    catch (e) { return {}; }
}
function setOfferPicks(p) { localStorage.setItem("checkout_offer_picks", JSON.stringify(p)); }

function renderOffers(offers) {
    let box = document.getElementById("ckOffers");
    if (!box) return;

    // keep local picks in sync with what the server accepted
    const picks = getOfferPicks();
    offers.forEach(o => {
        if (o.mode === "choose" && o.matched_tier) picks[o.id] = o.picks || [];
        else delete picks[o.id];
    });
    setOfferPicks(picks);

    const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, m => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));
    let html = "";

    offers.forEach(o => {
        // what has to be bought more: depends on how the offer counts (any product / same product / exact same variant)
        const nudgeWhat = o.count_mode === "variant" ? "একই ভ্যারিয়েন্টের" : (o.count_mode === "product" ? "একই প্রোডাক্টের" : "");
        const href = o.link && o.link.slug ? `/product/${encodeURIComponent(o.link.slug)}` : "";
        const title = href
            ? `<a class="of-title of-link" href="${href}">🎁 ${esc(o.name)}</a>`
            : `<div class="of-title">🎁 ${esc(o.name)}</div>`;
        const nudgeTag = href ? `a class="of-nudge of-link" href="${href}"` : `div class="of-nudge"`;
        const nudgeEnd = href ? "a" : "div";
        const nudge = o.next_tier
            ? `<${nudgeTag}>${nudgeWhat ? nudgeWhat + " " : ""}আরও ${ofToBn(o.next_tier.need_more)}টি নিলে ${o.mode === "choose" ? ofToBn(o.next_tier.free_qty) + "টি ফ্রি" : "বেশি গিফট"} পাবেন!${o.next_tier.group ? ` <small>(${esc(o.next_tier.group)})</small>` : ""}${href ? " ›" : ""}</${nudgeEnd}>` : "";

        if (!o.matched_tier) {
            if (nudge) html += `<div class="of-card">${title}${nudge}</div>`;
            return;
        }
        if (o.mode === "auto") {
            html += `<div class="of-card">${title}
                <div class="of-sub">ফ্রি গিফট অটো যোগ হয়েছে: ${o.auto_gifts.map(g => esc(g.name) + " × " + ofToBn(g.quantity)).join(", ") || "—"}</div>${nudge}</div>`;
            return;
        }

        const pickMap = {};
        (o.picks || []).forEach(p => pickMap[p.product_id + ":" + (p.variant_id || 0)] = p.quantity);

        const left = o.remaining;
        // one small picture per choice (a product, or one variant of it); click = pick it as the free gift
        const tiles = [];
        o.pool.forEach(p => {
            if (p.has_variants) p.variants.forEach(v => tiles.push({ pid: p.product_id, vid: v.variant_id, img: v.image || p.image, name: `${p.name} (${v.label})`, ok: v.available, max: v.max_pick }));
            else tiles.push({ pid: p.product_id, vid: 0, img: p.image, name: p.name, ok: p.available, max: p.max_pick });
        });
        const tileHtml = t => {
            const q = pickMap[t.pid + ":" + t.vid] || 0;
            return `<button type="button" class="of-tile ${q ? "sel" : ""} ${t.ok ? "" : "out"}" data-offer="${o.id}" data-pid="${t.pid}" data-vid="${t.vid}" data-max="${t.max}" data-earned="${o.earned_free}" data-left="${left}"
                title="${esc(t.name)}${t.ok ? "" : " - স্টকে নেই"}" aria-label="${esc(t.name)}" ${t.ok ? "" : "disabled"}>
                <img src="${esc(t.img)}" alt="${esc(t.name)}" loading="lazy">${q > 1 ? `<b class="of-badge">${ofToBn(q)}</b>` : ""}${q ? '<i class="of-tick">✓</i>' : ""}</button>`;
        };
        const countHint = o.count_mode === "variant" ? "একই ভ্যারিয়েন্ট কিনলে প্রযোজ্য" : (o.count_mode === "product" ? "একই প্রোডাক্টের যেকোনো ভ্যারিয়েন্ট ধরা হবে" : "");
        html += `<div class="of-card">
            ${title}
            <div class="of-sub">${ofToBn(o.earned_free)}টি ফ্রি ফ্রেম বেছে নিন —
                <b class="${left ? "of-left" : "of-done"}">${left ? "আরও " + ofToBn(left) + "টি বাকি" : "সব বাছাই হয়েছে ✓"}</b>${countHint ? ` <small>(${countHint})</small>` : ""}</div>
            ${nudge}
            <div class="of-tiles">${tiles.map(tileHtml).join("")}</div></div>`;
    });

    box.innerHTML = html;
}

// click a picture: pick it -> click again to add one more (if more are free) -> click again to remove it
document.addEventListener("click", function (e) {
    const tile = e.target.closest(".of-tile");
    if (!tile) return;
    const oid = tile.dataset.offer, pid = Number(tile.dataset.pid), vid = Number(tile.dataset.vid) || null;
    const max = Number(tile.dataset.max), earned = Number(tile.dataset.earned), left = Number(tile.dataset.left);
    const picks = getOfferPicks();
    let list = (picks[oid] || []).slice();
    const row = list.find(x => x.product_id === pid && (x.variant_id || null) === vid);
    if (row) {
        if (left > 0 && row.quantity < max) row.quantity += 1;      // more free items still to take
        else list = list.filter(x => x !== row);                    // otherwise this click un-picks it
    } else if (left > 0) {
        list.push({ product_id: pid, variant_id: vid, quantity: 1 });
    } else if (earned === 1) {
        list = [{ product_id: pid, variant_id: vid, quantity: 1 }]; // only one free item: swap to the new choice
    } else {
        toast("সব ফ্রি আইটেম বাছাই হয়েছে - আগে একটি বাদ দিন");
        return;
    }
    picks[oid] = list.filter(x => x.quantity > 0);
    setOfferPicks(picks);
    loadCheckoutSummary();
});

// quantity + / - on a bought line (so the customer can reach "buy X, get Y free" right here)
document.addEventListener("click", async function (e) {
    const b = e.target.closest(".ck-qty-btn");
    if (!b) return;
    const item = ((checkoutData && checkoutData.items) || []).find(i => !i.is_gift && ckLineKey(i) === b.dataset.key);
    if (!item) return;
    const q = Math.max(1, Number(item.quantity) + Number(b.dataset.ckQty));
    if (q === Number(item.quantity)) return;
    b.disabled = true;
    try {
        if (isLoggedIn()) {
            const res = await fetch(`${API_BASE}/api/ecom/cart/update/${item.cart_id}/`, {
                method: "POST",
                headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
                body: JSON.stringify({ quantity: q })
            });
            const d = await res.json();
            if (!d.status) toast(d.message || "Could not update quantity");
        } else {
            const list = JSON.parse(localStorage.getItem("checkout_guest_items")) || [];
            if (list[item.line_index]) {
                list[item.line_index].quantity = q;
                localStorage.setItem("checkout_guest_items", JSON.stringify(list));
            }
        }
    } catch (err) {
        toast("Could not update quantity");
    }
    loadCheckoutSummary();
});

/* =========================================
   CAMPAIGN: tags, delivery groups, tracking
========================================= */
function ckCampTag(item) {
    return window.PWCampaign ? PWCampaign.lineTagFromSummary(item) : "";
}

function ckTrackCampaign(item) {
    if (!item || !item.campaign || item.is_gift) return {};
    const q = Number(item.quantity) || 1;
    return { campaign: item.campaign, campaign_price: Number(item.campaign_price != null ? item.campaign_price : item.total / q) };
}

/* server groups: [{ label, amount, waived, normal_amount, products:[{name}] }] */
function ckDeliveryGroupsHtml() {
    const db = checkoutData && checkoutData.delivery_breakdown;
    if (!(checkoutData && checkoutData.has_campaign && db && Array.isArray(db.groups) && db.groups.length)) return "";
    // one "Regular items" group in per-order mode = just ONE line "Delivery charge ৳X"
    const onlyOrderLine = db.groups.length === 1 && db.groups[0].type === "normal" && db.groups[0].count_mode === "ORDER_WISE";
    return db.groups.map(g => {
        if (onlyOrderLine) {
            return `
            <div class="delivery-item cmp-dgroup">
                <span class="delivery-item-name">Delivery charge</span>
                <span class="delivery-item-charge">৳ ${g.amount}</span>
            </div>`;
        }
        const names = (g.products || []).map(p => ckEscapeHtml(p.name)).join(", ");
        const amount = g.waived
            ? `<span class="cmp-d-incl">Free</span>`
            : `৳ ${g.amount}`;
        return `
            <div class="delivery-item cmp-dgroup">
                <span class="delivery-item-name">${ckEscapeHtml(g.label)}${names ? `<small>${names}</small>` : ""}${g.waived ? `<small class="cmp-d-note">No extra delivery charge for these items. The campaign delivery charge above covers them.</small>` : ""}</span>
                <span class="delivery-item-charge">${amount}</span>
            </div>`;
    }).join("");
}

/* =========================================
   CAMPAIGN: PRICE CHANGED  (HTTP 409 { code:"price_changed", lines:[...] })
   Customer can: remove the line, switch it to the regular price, keep N at the campaign
   price (stock limit), or press Place Order again to confirm the regular price.
   Nothing is changed silently.
========================================= */
function ckLineMatch(item, l) {
    return Number(item.product_id) === Number(l.product_id) &&
        (item.variant_id || null) === (l.variant_id || null) &&
        (item.campaign || null) === (l.campaign || null);
}

function ckSyncPriceChanges(items) {
    const lines = [];
    (items || []).filter(i => i.campaign && !i.is_gift).forEach(item => {
        const resp = lastPriceChangeResp.find(l => ckLineMatch(item, l));
        const stale = item.campaign_valid === false;
        if (!stale && (!resp || item.campaign_valid === true)) return;
        lines.push({
            product_id: item.product_id,
            variant_id: item.variant_id || null,
            campaign: item.campaign,
            product: item.product,
            cart_id: item.cart_id != null ? item.cart_id : null,
            quantity: item.quantity,
            reason: (resp && resp.reason) || item.campaign_reason || null,
            message: (resp && resp.message) || item.campaign_message || "",
            new_unit_price: resp && resp.new_unit_price != null ? resp.new_unit_price : (item.normal_unit_price != null ? item.normal_unit_price : null),
            campaign_unit_price: resp && resp.campaign_unit_price != null ? resp.campaign_unit_price : null,
            remaining: resp && resp.remaining != null ? resp.remaining : (item.campaign_stock_left != null ? item.campaign_stock_left : null)
        });
    });
    priceChangeLines = lines;
    renderPriceChangePanel();
}

function ckPcKind(l) {
    return window.PWCampaign ? PWCampaign.reasonKind(l.reason, l.remaining) : "ended";
}

function renderPriceChangePanel() {
    const box = document.getElementById("ckPriceChange");
    if (!box) return;
    if (!priceChangeLines.length) { box.innerHTML = ""; return; }

    const rows = priceChangeLines.map((l, i) => {
        const kind = ckPcKind(l);
        const text = l.message || (window.PWCampaign ? PWCampaign.reasonText(kind, { remaining: l.remaining, normalUnit: l.new_unit_price }) : "The campaign price changed.");
        const prices = (l.campaign_unit_price != null && l.new_unit_price != null)
            ? `<div class="ck-pc-prices"><s>৳ ${l.campaign_unit_price}</s> → <b>৳ ${l.new_unit_price}</b> each</div>` : "";
        const cap = (kind === "limited" && Number(l.remaining) > 0)
            ? `<button type="button" class="ck-pc-btn" data-pc-act="cap" data-pc-idx="${i}">Keep ${Number(l.remaining)} at campaign price</button>` : "";
        return `
            <div class="ck-pc-row">
                <div class="ck-pc-name">${ckEscapeHtml(l.product)}</div>
                <div class="ck-pc-msg">${ckEscapeHtml(text)}</div>
                ${prices}
                <div class="ck-pc-actions">
                    ${cap}
                    <button type="button" class="ck-pc-btn" data-pc-act="normal" data-pc-idx="${i}">Use regular price</button>
                    <button type="button" class="ck-pc-btn ck-pc-danger" data-pc-act="remove" data-pc-idx="${i}">Remove</button>
                </div>
            </div>`;
    }).join("");

    box.innerHTML = `
        <div class="ck-pc">
            <div class="ck-pc-title">⚠️ Campaign price changed</div>
            <div class="ck-pc-sub">Please review the lines below. Choose an option for each line, or press <b>Place Order</b> again to confirm the regular price.</div>
            ${rows}
        </div>`;
}

function ckHandlePriceChanged(data) {
    lastPriceChangeResp = Array.isArray(data.lines) ? data.lines : [];
    toast(data.message || "Some campaign prices have changed. Please review your order.");
    loadCheckoutSummary().then(() => {
        document.getElementById("ckPriceChange")?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
}

document.addEventListener("click", async function (e) {
    const b = e.target.closest("[data-pc-act]");
    if (!b) return;
    const l = priceChangeLines[Number(b.dataset.pcIdx)];
    if (!l) return;
    b.disabled = true;
    const ok = await ckApplyPriceAction(l, b.dataset.pcAct);
    if (ok) loadCheckoutSummary();
    else b.disabled = false;
});

async function ckApplyPriceAction(l, act) {
    try {
        const ok = isLoggedIn() ? await ckApplyPriceActionServer(l, act) : ckApplyPriceActionGuest(l, act);
        if (ok) lastPriceChangeResp = lastPriceChangeResp.filter(x => !(Number(x.product_id) === Number(l.product_id) &&
            (x.variant_id || null) === (l.variant_id || null) && (x.campaign || null) === (l.campaign || null)));
        return ok;
    } catch (err) {
        console.error("PRICE CHANGE ACTION ERROR:", err);
        toast("Could not update this line. Please try again.");
        return false;
    }
}

function ckGoCartIfEmpty(count) {
    if (count > 0) return;
    toast("Your checkout is empty");
    setTimeout(() => { window.location.href = PWChannel.url("/cart"); }, 800);
}

function ckApplyPriceActionGuest(l, act) {
    const list = JSON.parse(localStorage.getItem("checkout_guest_items")) || [];
    const idx = list.findIndex(i => Number(i.product_id) === Number(l.product_id) &&
        (i.variant_id || null) === (l.variant_id || null) && (i.campaign || null) === (l.campaign || null));
    if (idx < 0) return true;
    const it = list[idx];

    if (act === "remove") {
        list.splice(idx, 1);
        if (window.PWCampaign) PWCampaign.guestRemoveLine(l.product_id, l.variant_id, l.campaign);
    } else if (act === "cap") {
        it.quantity = Number(l.remaining);
        if (window.PWCampaign) PWCampaign.guestSetQty(l.product_id, l.variant_id, l.campaign, it.quantity);
    } else {                                   // "normal": same product, regular price
        delete it.campaign;
        const twin = list.findIndex((o, k) => k !== idx && !o.campaign && Number(o.product_id) === Number(it.product_id) &&
            (o.variant_id || null) === (it.variant_id || null) && !!o.is_customized === !!it.is_customized);
        if (twin >= 0) {
            list[twin].quantity = Number(list[twin].quantity) + Number(it.quantity);
            list.splice(idx, 1);
        }
        if (window.PWCampaign) PWCampaign.guestSwitchToNormal(l.product_id, l.variant_id, l.campaign);
    }
    localStorage.setItem("checkout_guest_items", JSON.stringify(list));
    if (act === "remove") window.trackEvent?.("remove_from_cart", { product_id: l.product_id, variant_id: l.variant_id || null });
    if (typeof updateCartCountFromBackend === "function") updateCartCountFromBackend();
    ckGoCartIfEmpty(list.length);
    return true;
}

async function ckApplyPriceActionServer(l, act) {
    const ids = JSON.parse(localStorage.getItem("checkout_cart_ids")) || [];
    const cartId = l.cart_id;
    if (cartId == null) { toast("Please refresh the checkout page"); return false; }

    if (act === "cap") {
        const res = await fetch(`${API_BASE}/api/ecom/cart/update/${cartId}/`, {
            method: "POST", headers: getAuthHeaders(), body: JSON.stringify({ quantity: Number(l.remaining) })
        });
        const d = await res.json();
        if (!d.status) { toast(d.message || "Could not update quantity"); return false; }
        return true;
    }

    let newId = null;
    if (act === "normal") {
        // re-add the same product WITHOUT the campaign, then drop the campaign line
        const item = ((checkoutData && checkoutData.items) || []).find(i => i.cart_id === cartId) || {};
        const payload = { product_id: l.product_id, quantity: Number(l.quantity) || 1 };
        if (l.variant_id) payload.variant_id = l.variant_id;
        if (item.is_customized) {
            payload.is_customized = true;
            payload.customization_note = item.customization_note || ckComposeNote(item);
        }
        const addRes = await fetch(`${API_BASE}/cart/add/`, { method: "POST", headers: getAuthHeaders(), body: JSON.stringify(payload) });
        const addData = await addRes.json();
        if (!addData.status) { toast(addData.message || "Could not switch to the regular price"); return false; }
        newId = addData.cart_id != null ? addData.cart_id : null;
    }

    const delRes = await fetch(`${API_BASE}/cart/remove/${cartId}/`, { method: "DELETE", headers: getAuthHeaders() });
    const delData = await delRes.json();
    if (!delData.status) { toast(delData.message || "Could not update the cart"); return false; }
    if (act === "remove") window.trackEvent?.("remove_from_cart", { product_id: l.product_id, variant_id: l.variant_id || null });

    const next = ids.filter(x => x !== cartId);
    if (newId != null && !next.includes(newId)) next.push(newId);
    localStorage.setItem("checkout_cart_ids", JSON.stringify(next));
    if (typeof updateCartCountFromBackend === "function") updateCartCountFromBackend();
    ckGoCartIfEmpty(next.length);
    return true;
}

/* second press of Place Order: lines whose campaign is over / sold out switch to the regular price.
   "Only N left" lines need an explicit choice (we never guess the quantity). */
async function ckResolveStalePriceChanges() {
    if (!priceChangeLines.length) return true;
    const limited = priceChangeLines.find(l => ckPcKind(l) === "limited");
    if (limited) {
        toast(`Please choose an option for ${limited.product}`);
        document.getElementById("ckPriceChange")?.scrollIntoView({ behavior: "smooth", block: "center" });
        return false;
    }
    for (const l of priceChangeLines.slice()) {
        if (!(await ckApplyPriceAction(l, "normal"))) return false;
    }
    priceChangeLines = [];
    renderPriceChangePanel();
    return true;
}
