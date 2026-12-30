// ================= GLOBAL VARIABLES =================
let productName = "";
let productUnitPrice = 0; // Number for calculation
let offerActive = false; // Offer OFF by default
let productID = 0; // To store fetched product ID for order payload
let productInventory = 0; // total available stock

// ================= UTILITY =================
function toBanglaNumber(number) {
    const eng = "0123456789";
    const bang = "০১২৩৪৫৬৭৮৯";
    return number.toString().split("").map(d => bang[eng.indexOf(d)] || d).join("");
}

function toEnglishNumber(number) {
    const bang = "০১২৩৪৫৬৭৮৯";
    const eng = "0123456789";
    return number.toString().split("").map(d => eng[bang.indexOf(d)] || d).join("");
}

// ================= PHONE VALIDATION =================
function isValidBDPhone(phone) {
    phone = phone.replace(/\s+/g, "");

    if (phone.startsWith("+8801") && phone.length === 14) return true;
    if (phone.startsWith("8801") && phone.length === 13) return true;
    if (phone.startsWith("01") && phone.length === 11) return true;

    return false;
}

// ================= PRODUCT FETCH =================
async function loadProduct() {
    try {
        const url = `${ENV.API_BASE_URL}/site/api/landing-page/${ENV.PRODUCT_LANDING_PAGE_ID}/`;
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const json = await response.json();

        // Check structure
        if (
            !json.status ||
            !json.data ||
            !json.data.product ||
            json.data.product.length === 0
        ) {
            throw new Error("No product found for this landing page.");
        }

        const product = json.data.product[0];

        // Safe image handling
        // const mainImage = product.images && product.images.length > 0 ? product.images[0].image : "/static/default-product.png";
        // document.getElementById("hero-product-img").src = mainImage;

        const price = product.discount_price || product.price || 0;
        document.querySelectorAll(".product-new-price").forEach(el => {
            el.textContent = toBanglaNumber(Math.floor(price));
        });
        showCampaignBadge(product);

        // Globals
        productName = product.name;
        productUnitPrice = Number(price);
        productID = product.id;
        productInventory = product.inventory_quantity || 0; // API must provide stock
        calculateOrder();
        GAViewItemEvent({ id: productID, name: productName, discount_price: productUnitPrice });

        document.getElementById("pageLoader").style.display = "none";
        document.getElementById("mainContent").style.display = "block";

    } catch (err) {
        console.error("Product fetch error:", err);
        document.querySelector("#pageLoader p").innerText = "লোড ব্যর্থ হয়েছে। রিফ্রেশ করুন। বিস্তারিত: " + err.message;
    }
}

// ================= DISTRICT LOAD =================
/* ===== OLD (bdapi.vercel.app API) - commented out =====
function loadDistricts() {
    const districtSelect = document.getElementById("deliverydistrict");
    fetch('https://bdapi.vercel.app/api/v.1/district')
        .then(response => response.json())
        .then(data => {
            if (data.status === 200 && data.success) {
                data.data.forEach(district => {
                    const option = document.createElement('option');
                    option.value = district.name.toLowerCase();
                    option.setAttribute('district_id', district.id);
                    option.textContent = district.bn_name;
                    districtSelect.appendChild(option);
                });
            }
        })
        .catch(error => console.log('Error fetching district:', error));
}
===== END OLD ===== */

/* ===== NEW: static local districts ===== */
var _LAN_DISTRICTS = [
  { name: "Barguna", bn_name: "বরগুনা" },
  { name: "Barishal", bn_name: "বরিশাল" },
  { name: "Bhola", bn_name: "ভোলা" },
  { name: "Jhalokati", bn_name: "ঝালকাঠী" },
  { name: "Patuakhali", bn_name: "পটুয়াখালী" },
  { name: "Pirojpur", bn_name: "পিরোজপুর" },
  { name: "Bandarban", bn_name: "বান্দরবান" },
  { name: "Brahmanbaria", bn_name: "ব্রাহ্মণবাড়িয়া" },
  { name: "Chandpur", bn_name: "চাঁদপুর" },
  { name: "Chattogram", bn_name: "চট্টগ্রাম" },
  { name: "Cox's Bazar", bn_name: "কক্স বাজার" },
  { name: "Cumilla", bn_name: "কুমিল্লা" },
  { name: "Feni", bn_name: "ফেনী" },
  { name: "Khagrachari", bn_name: "খাগড়াছড়ি" },
  { name: "Lakshmipur", bn_name: "লক্ষ্মীপুর" },
  { name: "Noakhali", bn_name: "নোয়াখালী" },
  { name: "Rangamati", bn_name: "রাঙ্গামাটি" },
  { name: "Dhaka", bn_name: "ঢাকা" },
  { name: "Faridpur", bn_name: "ফরিদপুর" },
  { name: "Gazipur", bn_name: "গাজীপুর" },
  { name: "Gopalganj", bn_name: "গোপালগঞ্জ" },
  { name: "Kishoreganj", bn_name: "কিশোরগঞ্জ" },
  { name: "Madaripur", bn_name: "মাদারীপুর" },
  { name: "Manikganj", bn_name: "মানিকগঞ্জ" },
  { name: "Munshiganj", bn_name: "মুন্সিগঞ্জ" },
  { name: "Narayanganj", bn_name: "নারায়ণগঞ্জ" },
  { name: "Narsingdi", bn_name: "নরসিংদী" },
  { name: "Rajbari", bn_name: "রাজবাড়ী" },
  { name: "Shariatpur", bn_name: "শরিয়তপুর" },
  { name: "Tangail", bn_name: "টাঙ্গাইল" },
  { name: "Bagerhat", bn_name: "বাগেরহাট" },
  { name: "Chuadanga", bn_name: "চুয়াডাঙ্গা" },
  { name: "Jashore", bn_name: "যশোর" },
  { name: "Jhenaidah", bn_name: "ঝিনাইদহ" },
  { name: "Khulna", bn_name: "খুলনা" },
  { name: "Kushtia", bn_name: "কুষ্টিয়া" },
  { name: "Magura", bn_name: "মাগুরা" },
  { name: "Meherpur", bn_name: "মেহেরপুর" },
  { name: "Narail", bn_name: "নড়াইল" },
  { name: "Satkhira", bn_name: "সাতক্ষীরা" },
  { name: "Jamalpur", bn_name: "জামালপুর" },
  { name: "Mymensingh", bn_name: "ময়মনসিংহ" },
  { name: "Netrokona", bn_name: "নেত্রকোনা" },
  { name: "Sherpur", bn_name: "শেরপুর" },
  { name: "Bogura", bn_name: "বগুড়া" },
  { name: "Joypurhat", bn_name: "জয়পুরহাট" },
  { name: "Naogaon", bn_name: "নওগাঁ" },
  { name: "Natore", bn_name: "নাটোর" },
  { name: "Chapai Nawabganj", bn_name: "চাঁপাইনবাবগঞ্জ" },
  { name: "Pabna", bn_name: "পাবনা" },
  { name: "Rajshahi", bn_name: "রাজশাহী" },
  { name: "Sirajganj", bn_name: "সিরাজগঞ্জ" },
  { name: "Dinajpur", bn_name: "দিনাজপুর" },
  { name: "Gaibandha", bn_name: "গাইবান্ধা" },
  { name: "Kurigram", bn_name: "কুড়িগ্রাম" },
  { name: "Lalmonirhat", bn_name: "লালমনিরহাট" },
  { name: "Nilphamari", bn_name: "নিলফামারী" },
  { name: "Panchagarh", bn_name: "পঞ্চগড়" },
  { name: "Rangpur", bn_name: "রংপুর" },
  { name: "Thakurgaon", bn_name: "ঠাকুরগাঁও" },
  { name: "Habiganj", bn_name: "হবিগঞ্জ" },
  { name: "Moulvibazar", bn_name: "মৌলভীবাজার" },
  { name: "Sunamganj", bn_name: "সুনামগঞ্জ" },
  { name: "Sylhet", bn_name: "সিলেট" }
];

function loadDistricts() {
    const districtSelect = document.getElementById("deliverydistrict");
    if (!districtSelect) return;
    _LAN_DISTRICTS.forEach((district, idx) => {
        const option = document.createElement('option');
        option.value = district.name.toLowerCase();
        option.setAttribute('district_id', idx + 1);
        option.textContent = district.bn_name;
        districtSelect.appendChild(option);
    });
}

// ================= DELIVERY CHARGE =================
function calculateDeliveryCharge(districtValue) {
    switch (districtValue) {
        case "dhaka":
            return 60;
        case "chattogram":
            return 120;
        default:
            return 150;
    }
}

// ================= CALCULATION =================
function calculateOrder() {
    const qtyInput = document.getElementById("modalQuantity");
    const districtSelect = document.getElementById("deliverydistrict");

    const summarySubBar = document.getElementById("summarySubBar");
    const subEl = document.getElementById("summarySub");
    const discountEl = document.getElementById("summaryDiscount");
    const deliveryEl = document.getElementById("summaryDelivery");
    const totalEl = document.getElementById("summaryTotal");

    let qty = parseInt(qtyInput.value) || 1;
    let subtotal = productUnitPrice * qty;

    let discount = 0;
    let delivery = 0;

    if (districtSelect.value) {
        delivery = calculateDeliveryCharge(districtSelect.value);
    }

    // Offer logic
    if (offerActive) {
        let discountRate = 0;
        if (qty === 2) discountRate = 0.10;
        else if (qty === 3) discountRate = 0.20;
        else if (qty >= 4) discountRate = 0.30;

        discount = Math.round(subtotal * discountRate);

        if (qty >= 4) delivery = 0; // free delivery
    }

    let total = subtotal - discount + delivery;

    // Update UI in Bangla
    summarySubBar.innerText = subtotal;
    subEl.innerText = subtotal;
    discountEl.innerText = discount;
    deliveryEl.innerText = delivery;
    totalEl.innerText = total;

    // Offer section show/hide
    const offerSection = document.getElementById("offerSection");
    if (offerSection) {
        offerSection.style.display = offerActive ? "block" : "none";
    }

    // Discount row show/hide
    const discountRow = document.querySelector('.discount-row');
    if (discountRow) {
        discountRow.style.display = offerActive ? "flex" : "none";
    }

    // Scroll hook show/hide
    const scrollHook = document.querySelector('.scroll-hook');
    if (scrollHook) {
        scrollHook.style.display = offerActive ? "block" : "none";
    }

}

// ================= QUANTITY CONTROL =================
function setupQuantityButtons() {
    const qtyInput = document.getElementById("modalQuantity");
    const qtyPlus = document.getElementById("qtyPlus");
    const qtyMinus = document.getElementById("qtyMinus");

    qtyPlus.addEventListener("click", () => {
        qtyInput.value = parseInt(qtyInput.value) + 1;
        calculateOrder();
    });

    qtyMinus.addEventListener("click", () => {
        let current = parseInt(qtyInput.value) || 1;
        if (current > 1) {
            qtyInput.value = current - 1;
            calculateOrder();
        }
    });
}

// ================= DISTRICT CHANGE =================
function setupDistrictChange() {
    const districtSelect = document.getElementById("deliverydistrict");
    districtSelect.addEventListener("change", calculateOrder);
}

// ================= OFFER FUNCTIONS =================
function enableOffer() {
    offerActive = true;
    calculateOrder();
}
function disableOffer() {
    offerActive = false;
    calculateOrder();
}
window.enableOffer = enableOffer;
window.disableOffer = disableOffer;

// ================= MODAL OPEN/CLOSE & ORDER =================
function setupModal() {
    const WHATSAPP_NUMBER = ENV.WHATSAPP_NUMBER;
    const modal = document.getElementById("orderModal");
    const modalOpenBtns = document.querySelectorAll('.btn-order, .btn-order-sm, .btn-order-lg');

    modalOpenBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            if (!modal) return;
            modal.classList.add('show');
            modal.style.display = 'block';
            document.body.style.overflow = 'hidden';
            GAAddToCartEvent({ id: productID, name: productName, discount_price: productUnitPrice });
        });
    });

    if (modal) {
        // Close modal click outside
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.classList.remove('show');
                modal.style.display = 'none';
                document.body.style.overflow = '';
            }
        });



        const product_details_for_event_send = function getProductJsonForEventSend(){
            const qtyInput = modal.querySelector('#modalQuantity').value;
            const contents = [];
            contents.push({
                id: productID,
                name: productName,
                quantity: qtyInput,
                price: productUnitPrice,
            });
            return contents;
        };

        // Confirm Order button with backend save
        modal.addEventListener('click', async (e) => {
            if (e.target && e.target.matches('.btn-order-lg')) {
                e.preventDefault();

                if (e.target.disabled) return;   
                e.target.disabled = true;

                const nameInput = modal.querySelector('#orderName');
                const numberInput = modal.querySelector('#orderPhoneNumber');
                const whatsappInput = modal.querySelector('#orderWhatsappNumber');
                const addressInput = modal.querySelector('#orderAddress');
                const districtSelect = modal.querySelector('#deliverydistrict');
                const noteInput = modal.querySelector('#orderNote');
                const qtyInput = modal.querySelector('#modalQuantity');

                // ===== STOCK CHECK =====
                const qty = Number(qtyInput.value || 1);
                if (qty > productInventory) {
                    const modalContent = modal.querySelector('.modal-content');
                    modalContent.innerHTML = `
                        <div style="text-align:center; padding:30px 20px; background:#fff; border-radius:20px;">
                            <h2>দুঃখিত!</h2>
                            <p>স্টক শেষ। পরে আবার চেষ্টা করুন।</p>
                        </div>
                    `;
                    return; // stop further order processing
                }
                
                [nameInput, numberInput, addressInput].forEach(f => f.style.border = '');

                if (!nameInput.value.trim()) { alert("দয়া করে আপনার নাম লিখুন।"); nameInput.style.border = '2px solid red'; nameInput.focus(); return; }
                if (!numberInput.value.trim()) { alert("দয়া করে মোবাইল নাম্বার লিখুন।"); numberInput.style.border = '2px solid red'; numberInput.focus(); return; }
                if (!isValidBDPhone(numberInput.value.trim())) {alert("দয়া করে সঠিক মোবাইল নম্বর লিখুন! (01XXXXXXXXX / 8801XXXXXXXXX / +8801XXXXXXXXX)");numberInput.style.border = '2px solid red';numberInput.focus();return;}
                if (whatsappInput.value.trim() && !isValidBDPhone(whatsappInput.value.trim())) {alert("দয়া করে সঠিক WhatsApp নম্বর লিখুন!");whatsappInput.style.border = '2px solid red';whatsappInput.focus();return; }
                if (!addressInput.value.trim()) { alert("দয়া করে ঠিকানা লিখুন।"); addressInput.style.border = '2px solid red'; addressInput.focus(); return; }
                if (!districtSelect.value) { alert("দয়া করে জেলা নির্বাচন করুন।"); districtSelect.style.border = '2px solid red'; districtSelect.focus(); return; }

                const subtotal = productUnitPrice * Number(qtyInput.value);
                let discount = 0;
                if (offerActive) {
                    if (qtyInput.value == 2) discount = Math.round(subtotal * 0.10);
                    else if (qtyInput.value == 3) discount = Math.round(subtotal * 0.20);
                    else if (qtyInput.value >= 4) discount = Math.round(subtotal * 0.30);
                }

                const delivery = (Number(qtyInput.value) >= 4 && offerActive) ? 0 : calculateDeliveryCharge(districtSelect.value);

                // backend compatible total
                const total = subtotal + delivery;

                // frontend display/event total
                const displayTotal = subtotal - discount + delivery;

                // GAInitiateCheckoutEvent(product_details_for_event_send(), total);
                GAInitiateCheckoutEvent(product_details_for_event_send(), displayTotal);

                function getCustomerJSON() {
                    customer_details = {
                        name: nameInput.value.trim(),
                        phone: numberInput.value.trim(),
                        address: addressInput.value.trim(),
                        district: districtSelect.value,
                        note: noteInput.value.trim()
                    }
                    return customer_details
                }

                const customerData = getCustomerJSON();

                const payload = {

                    customer: {
                        name: customerData.name,
                        phone: customerData.phone,
                        district: customerData.district,
                        address: customerData.address,
                    },

                    products: [
                        {
                            product_type: "MAIN",
                            id: productID,
                            name: productName,
                            price: productUnitPrice,
                            quantity: Number(qtyInput.value),
                            total_amount: subtotal
                        }
                    ],

                    amount: {
                        productTotal: subtotal,
                        deliveryCharge: delivery,
                        totalAmount: total,
                    },

                    note: noteInput.value.trim(),
                    otp_required: false,
                    landing_page_code: ENV.PRODUCT_LANDING_PAGE_ID,
                    ...window.getAttributionData(),
                };

                function handleOrderSuccess(bill) {
                    window.trackEvent?.("order_placed", { order_id: bill?.order_id, landing_page_code: ENV.PRODUCT_LANDING_PAGE_ID });
                    GAInitiatePurchaseEvent(product_details_for_event_send(), displayTotal, null, customerData);

                    // Success UI
                    const modalContent = modal.querySelector('.modal-content');
                    const billHtml = (window.OrderBill && OrderBill.html(bill)) || "";
                    modalContent.innerHTML = `
                        <div style="text-align:center; padding:30px 20px; background:#fff; border-radius:20px; max-height:90vh; overflow-y:auto;">
                            ${billHtml || `<h2>ধন্যবাদ!</h2>
                            <p>আপনার অর্ডার সফলভাবে গ্রহণ করা হয়েছে।</p>`}
                            <p style="margin-top:14px;">হোমপেজে রিডিরেক্ট হবে <span id="countdown">10</span> সেকেন্ডে...</p>
                            <a href="https://wa.me/${WHATSAPP_NUMBER}" target="_blank" class="btn btn-primary" style="margin-top:10px; display:inline-block;">Contact with WhatsApp</a>
                        </div>
                    `;

                    document.body.style.overflow = 'hidden';

                    let countdown = 10;
                    const countdownEl = document.getElementById("countdown");
                    const interval = setInterval(() => {
                        countdown -= 1;
                        countdownEl.textContent = countdown;
                        if (countdown <= 0) {
                            clearInterval(interval);
                            window.location.href = "/";
                        }
                    }, 1000);
                }

                // POST to backend
                try {
                    // const response = await fetch(`${ENV.API_BASE_URL}/site/api/landing/order/`, {
                    const response = await fetch(`${ENV.API_BASE_URL}/site/api/create-order/`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(payload)
                    });

                    const result = await response.json();

                    if (result.success) {
                        handleOrderSuccess(result.bill);
                    } else if (result.otp_required) {
                        e.target.disabled = false;
                        e.target.innerText = "Confirm Order (COD)";
                        showOtpVerifyModal({
                            phone: result.phone || customerData.phone,
                            message: result.message,
                            purpose: result.order_otp ? "order" : "blocked",
                            apiBase: ENV.API_BASE_URL,
                            orderEndpoint: "/site/api/create-order/",
                            orderPayload: payload,
                            onSuccess: function (successData) {
                                handleOrderSuccess(successData && successData.bill);
                            }
                        });
                    } else if (result.blocked) {
                        e.target.disabled = false;
                        e.target.innerText = "Confirm Order (COD)";
                        showBlockedMessageModal(result.message);
                    } else {
                        throw new Error(result.message || 'Order failed');
                    }

                } catch (err) {
                    alert("Order failed. Please try again.");
                    console.log("Order API error:", err);
                    e.target.disabled = false;
                    e.target.innerText = "Confirm Order (COD)";
                }
            }
        });
    }
}

// ================= INIT =================
document.addEventListener("DOMContentLoaded", () => {
    loadProduct();
    loadDistricts();
    setupQuantityButtons();
    setupDistrictChange();
    setupModal();
    calculateOrder(); // initial
});

function showCampaignBadge(product) {
    const cp = product && product.campaign_pricing;
    const img = document.getElementById("hero-product-img");
    if (!cp || !cp.badge_text || !img) return;
    let host = img.parentElement;
    if (!host.classList.contains("camp-host")) {
        host = document.createElement("span");
        host.className = "camp-host";
        host.style.cssText = "position:relative;display:inline-block;max-width:100%;vertical-align:top";
        img.parentElement.insertBefore(host, img);
        host.appendChild(img);
    }
    const parts = cp.badge_text.split(" \u00b7 ");
    const corner = document.createElement("span");
    corner.className = "campaign-badge";
    corner.style.cssText = "position:absolute;top:0;left:0;z-index:5;width:12em;height:12em;overflow:hidden;pointer-events:none;font-size:10px;border-top-left-radius:0";
    const band = document.createElement("span");
    band.style.cssText = "position:absolute;top:2.5em;left:-4em;width:16em;height:3em;display:flex;flex-direction:column;justify-content:center;background:linear-gradient(#EF4444,#D32F2F);color:#fff;text-align:center;font-weight:800;line-height:1.25;white-space:nowrap;transform:rotate(-45deg);box-shadow:0 2px 4px rgba(0,0,0,.3)";
    if (parts.length > 1) {
        const name = document.createElement("span");
        name.style.fontSize = ".8em";
        name.textContent = parts[0];
        band.appendChild(name);
    }
    const off = document.createElement("span");
    off.textContent = parts.length > 1 ? parts.slice(1).join(" \u00b7 ") : parts[0];
    band.appendChild(off);
    corner.appendChild(band);
    host.appendChild(corner);
}


window.bindOrderAttempt(["orderName", "orderPhoneNumber", "orderAddress", "deliverydistrict", "modalQuantity"], function () {
    if (!productID) return null;
    const value = function (id) { return (document.getElementById(id)?.value || "").trim(); };
    return {
        customer: {
            name: value("orderName"),
            phone: value("orderPhoneNumber"),
            district: value("deliverydistrict"),
            address: value("orderAddress"),
        },
        products: [{ id: productID, quantity: Number(value("modalQuantity")) || 1 }],
    };
});
