let PRODUCT_DATA = null;
window.__CURRENT_LANDING_CODE__ = ENV.PRODUCT_LANDING_PAGE_ID;

// =========================
// Frontend Images
// =========================
const HERO_IMAGE = "/lan/masala-dani/images/smart-masala-dani-hero.webp";
const GALLERY_IMAGES = [
    "/lan/masala-dani/images/gallery-1.webp",
    "/lan/masala-dani/images/gallery-2.webp",
    "/lan/masala-dani/images/gallery-3.webp",
    "/lan/masala-dani/images/gallery-4.webp",
    "/lan/masala-dani/images/gallery-5.webp",
    "/lan/masala-dani/images/gallery-6.webp"
];

// =========================
// Utility Functions
// =========================
function toBanglaNumber(number) {
    const eng = "0123456789";
    const bang = "০১২৩৪৫৬৭৮৯";

    return number.toString().split("").map(d =>
        bang[eng.indexOf(d)] || d
    ).join("");
}

function toEnglishNumber(number) {
    const bang = "০১২৩৪৫৬৭৮৯";
    const eng = "0123456789";

    return number.toString().split("").map(d =>
        eng[bang.indexOf(d)] || d
    ).join("");
}

function isValidBDPhoneNew(phone) {
    phone = toEnglishNumber(phone);

    const regex = /^(?:\+8801|8801|01)[3-9]\d{8}$/;
    return regex.test(phone);
}

// =========================
// Product Fetch
// =========================
function showProductError() {
    if (document.getElementById("productError")) return;
    document.body.innerHTML = "";
    const div = document.createElement("div");
    div.id = "productError";
    div.className = "product-error";

    div.innerHTML = `
        <div class="error-box">
            <div class="spinner-ring"></div>
            <h2>Loading product</h2>
            <p>We are connecting to server...</p>
            <div class="sub-text">
                Retrying automatically...
            </div>
        </div>
    `;
    document.body.appendChild(div);
}

(async function () {
    document.getElementById("main_content").style.display = "none";
    try {
        const response = await fetch(
            `${ENV.API_BASE_URL}/site/api/landing-page/${ENV.PRODUCT_LANDING_PAGE_ID}/`
        );
        const response_data = await response.json();

        if (response_data.status) {
            document.getElementById("main_content").style.display = "block";
            PRODUCT_DATA = response_data.data.product[0];
            PRODUCT_DATA["productTitle"] = response_data.data.title
            setupProductData();
            setupGallery();
            updateSummary();
        } else {
            showProductError();
        }

    } catch (e) {
        showProductError();
    }
})();

function setupProductData() {
    GAViewItemEvent(PRODUCT_DATA);

    document.getElementById("productTitle").textContent = PRODUCT_DATA.productTitle;

    if (PRODUCT_DATA.short_description) {
        document.getElementById("productDescription").innerHTML = PRODUCT_DATA.short_description;

    }

    // Frontend Hero Image
    document.getElementById("heroImage").src = HERO_IMAGE;

    document.querySelectorAll(".product-old-price")
        .forEach(el => {
            el.textContent = `${toBanglaNumber(Math.floor(PRODUCT_DATA.price))} ৳`;

        });

    document.querySelectorAll(".product-new-price")
        .forEach(el => {

            el.textContent = `${toBanglaNumber(Math.floor(PRODUCT_DATA.discount_price))} ৳`;

        });

    showCampaignBadge(PRODUCT_DATA);

}

// =========================
// Gallery
// =========================

function setupGallery() {

    const gallery =
        document.getElementById("galleryGrid");

    gallery.innerHTML = "";

    GALLERY_IMAGES.forEach(image => {

        const img =
            document.createElement("img");

        img.src = image;

        img.addEventListener("click", () => {

            document.getElementById("heroImage").src =
                image;

        });

        gallery.appendChild(img);

    });

}

// =========================
// District Fetch
// =========================

/* ===== OLD (bdapi.vercel.app API) - commented out =====
const districtSelect = document.getElementById("deliverydistrict");
fetch('https://bdapi.vercel.app/api/v.1/district')
    .then(response => response.json())
    .then(data => {

        if (data.status === 200 && data.success) {

            data.data.forEach(district => {

                const option =
                    document.createElement('option');

                option.value =
                    district.name.toLowerCase();

                option.textContent =
                    district.bn_name;

                districtSelect.appendChild(option);

            });

        }

    })
    .catch(error =>
        console.log('District fetch error:', error));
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

const districtSelect = document.getElementById("deliverydistrict");
if (districtSelect) {
    _LAN_DISTRICTS.forEach((district, idx) => {
        const option = document.createElement('option');
        option.value = district.name.toLowerCase();
        option.setAttribute('district_id', idx + 1);
        option.textContent = district.bn_name;
        districtSelect.appendChild(option);
    });
}

// =========================
// Delivery Charge
// =========================

function getProductDeliveryCharge(product, district) {
    const dc = product.delivery_charge;
    if (!dc) {
        return district === "dhaka"
            ? 80
            : 120;
    }
    if (dc.area_and_charge?.all !== undefined) {
        return dc.area_and_charge.all;
    }
    if (dc.all !== undefined) {
        return dc.all;
    }
    const areaSets = ["area-set-1", "area-set-2", "area-set-3"];
    const area_and_charge = dc.area_and_charge;
    for (const key of areaSets) {
        if (!area_and_charge[key]) continue;
        const { area, charge } =
            area_and_charge[key];
        if (
            area.includes("all") ||
            area.includes(district)
        ) {
            return charge;
        }
    }

    return district === "dhaka"
        ? 80
        : 120;

}

// =========================
// Price Update
// =========================

const quantity = document.getElementById('quantity');

quantity.addEventListener('change', () => {
    updateSummary();
});

districtSelect.addEventListener("change", () => {
    updateSummary();
});

function updateSummary() {
    if (!PRODUCT_DATA) return;
    const qty = Number(quantity.value);

    const productTotal = qty * PRODUCT_DATA.discount_price;

    const deliveryCharge =
        getProductDeliveryCharge(
            PRODUCT_DATA,
            districtSelect.value
        );

    const summaryTotal =
        productTotal + deliveryCharge;

    document.getElementById("productTotal").innerText =
        toBanglaNumber(productTotal) + "৳";

    document.getElementById("summaryDelivery").innerText =
        toBanglaNumber(deliveryCharge) + "৳";

    document.getElementById("summaryTotal").innerText =
        toBanglaNumber(summaryTotal) + "৳";

    const inside = 80;
    const outside = 120;

    document.getElementById("deliveryNote").innerText =
        `ঢাকার ভিতরে ${toBanglaNumber(inside)}৳ / ঢাকার বাইরে ${toBanglaNumber(outside)}৳`;

}

// =========================
// FAQ
// =========================

const faqQuestions =
    document.querySelectorAll('.faq-question');

faqQuestions.forEach(item => {

    item.addEventListener('click', () => {

        const answer =
            item.nextElementSibling;

        answer.style.display =
            answer.style.display === 'block'
                ? 'none'
                : 'block';

    });

});

// REPLACE ONLY THIS PART

const faqToggleBtn = document.getElementById("faqToggleBtn");
const faqText = document.getElementById("faqText");
const faqIcon = document.getElementById("faqIcon");
const moreFaqs = document.getElementById("moreFaqs");

let expanded = false;

faqToggleBtn.addEventListener("click", () => {

  expanded = !expanded;

  if (expanded) {
    moreFaqs.style.display = "block";

    faqText.textContent = "Hide Questions";

    faqIcon.innerHTML = `
      <path d="M17.94 17.94C16.16 19.23 14.11 20 12 20 5 20 1 12 1 12a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-4.17 5.13M1 1l22 22"
        stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    `;

  } else {
    moreFaqs.style.display = "none";

    faqText.textContent = "View All Questions";

    faqIcon.innerHTML = `
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"
        stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="12" cy="12" r="3"
        stroke="currentColor" stroke-width="2"/>
    `;
  }

});
// =========================
// Countdown
// =========================

let time = 21599;

const timer =
    document.getElementById('timer');

setInterval(() => {

    let hours =
        Math.floor(time / 3600);

    let minutes =
        Math.floor((time % 3600) / 60);

    let seconds =
        time % 60;

    timer.innerHTML =
        `${hours}:${minutes}:${seconds}`;

    time--;

}, 1000);

// =========================
// Exit Popup
// =========================

document.addEventListener('mouseleave', () => {

    const popup =
        document.getElementById('popup');

    if (popup) {
        popup.style.display = 'flex';
    }

});

function closePopup() {
    const popup =
        document.getElementById('popup');

    if (popup) {
        popup.style.display = 'none';
    }

}


// =========================
// Order Submit
// =========================
function getTotalAmount(){
    const qty = Number(quantity.value);
    const deliveryCharge = getProductDeliveryCharge(PRODUCT_DATA, districtSelect.value);
    const productTotal = qty * PRODUCT_DATA.discount_price;
    return productTotal + deliveryCharge
}

function getProductJsonForEventSend(){
    const qtyInput = Number(quantity.value);
    const contents = [];
    contents.push({
        id: PRODUCT_DATA.id,
        name: PRODUCT_DATA.name,
        quantity: qtyInput,
        price: PRODUCT_DATA.discount_price,
    });
    return contents;
};


function showOrderSuccessModal(bill) {
    window.trackEvent?.("order_placed", { order_id: bill?.order_id, landing_page_code: ENV.PRODUCT_LANDING_PAGE_ID });
    document.getElementById("orderSuccessOverlay")?.remove();

    const overlay = document.createElement("div");
    overlay.id = "orderSuccessOverlay";
    overlay.style.position = "fixed";
    overlay.style.inset = "0";
    overlay.style.background = "rgba(0,0,0,0.6)";
    overlay.style.display = "flex";
    overlay.style.alignItems = "center";
    overlay.style.justifyContent = "center";
    overlay.style.zIndex = "9999";

    const card = document.createElement("div");
    card.style.textAlign = "center";
    card.style.padding = "35px 25px";
    card.style.background = "rgba(255,255,255,0.95)";
    card.style.borderRadius = "22px";
    card.style.boxShadow = "0 15px 40px rgba(0,0,0,0.15)";
    card.style.maxWidth = "420px";
    card.style.width = "90%";
    card.style.backdropFilter = "blur(8px)";
    
    const billHtml = (window.OrderBill && OrderBill.html(bill)) || "";
    card.style.maxHeight = "90vh";
    card.style.overflowY = "auto";
    card.innerHTML = `
        ${billHtml || `<div style="font-size:50px;">🎉</div>

        <h2>অর্ডার সফল হয়েছে!</h2>

        <p>আমরা আপনার অর্ডার গ্রহণ করেছি।</p>

        <div style="background:#eaffea;padding:10px;border-radius:10px;margin:10px 0;color:#1b7f2a;">
            ✔ কনফার্ম হয়েছে
        </div>`}

        <p style="margin-top:14px;">Redirect <b><span id="countdown">10</span></b> sec</p>

        <a href="https://wa.me/${ENV.WHATSAPP_NUMBER}"
        style="display:inline-block;margin-top:10px;padding:10px 15px;background:#25D366;color:#fff;border-radius:10px;text-decoration:none;">
        WhatsApp
        </a>
    `;

    overlay.appendChild(card);
    document.body.appendChild(overlay);

    let count = 10;
    const el = card.querySelector("#countdown");
    const interval = setInterval(() => {
        count--;
        el.textContent = count;
        if (count <= 0) {
            clearInterval(interval);
            window.location.href = "/";
        }
    }, 1000);
}

document.getElementById("orderForm")
    .addEventListener("submit", async function (e) {
        e.preventDefault();

        const submitBtn = document.getElementById("submitBtn");
        if (submitBtn.disabled) return;   

        submitBtn.disabled = true;
        submitBtn.innerHTML = "প্রসেসিং...";

        const customerData = {
            name: document.getElementById("name").value.trim(),
            phone: document.getElementById("phone").value.trim(),
            district: document.getElementById("deliverydistrict").value.trim(),
            address: document.getElementById("address").value.trim(),

        };

        if (
            !customerData.name ||
            !customerData.phone ||
            !customerData.district ||
            !customerData.address
        ) {

            alert("অনুগ্রহ করে সমস্ত তথ্য পূরণ করুন");

            submitBtn.disabled = false;
            submitBtn.innerHTML = "🛒 অর্ডার কনফার্ম করুন";
            return;

        }

        if (!isValidBDPhoneNew(customerData.phone)) {
            alert("সঠিক মোবাইল নাম্বার লিখুন");
            submitBtn.disabled = false;
            submitBtn.innerHTML = "🛒 অর্ডার কনফার্ম করুন";
            return;

        }

        const qty = Number(quantity.value);
        const deliveryCharge = getProductDeliveryCharge(PRODUCT_DATA, districtSelect.value);
        const productTotal = qty * PRODUCT_DATA.discount_price;
        const summaryTotal = productTotal + deliveryCharge;

        const formData = {
            customer: customerData,
            products: [{
                product_type: "MAIN",
                id: PRODUCT_DATA.id,
                name: PRODUCT_DATA.name,
                price: PRODUCT_DATA.discount_price,
                quantity: qty,
                total_amount: productTotal
            }],
            amount: {
                productTotal,
                deliveryCharge,
                totalAmount: summaryTotal,
            },
            note: document.getElementById("note")?.value.trim() || "",
            otp_required: false,
            landing_page_code: ENV.PRODUCT_LANDING_PAGE_ID,
            ...window.getAttributionData(),
        };

        try {
            const response = await fetch(
                `${ENV.API_BASE_URL}/site/api/create-order/`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Accept": "application/json"
                    },
                    body: JSON.stringify(formData)
                }
            );
            const data = await response.json();
            if (data.success) {
                closeModal();
                GAInitiatePurchaseEvent(getProductJsonForEventSend(), getTotalAmount(), null, customerData);

                showOrderSuccessModal(data.bill);
            } else if (data.otp_required) {
                showOtpVerifyModal({
                    phone: data.phone || formData.customer.phone,
                    message: data.message,
                    purpose: data.order_otp ? "order" : "blocked",
                    apiBase: ENV.API_BASE_URL,
                    orderEndpoint: "/site/api/create-order/",
                    orderPayload: formData,
                    onSuccess: function (successData) {
                        GAInitiatePurchaseEvent(getProductJsonForEventSend(), getTotalAmount(), null, customerData);
                        closeModal();
                        showOrderSuccessModal(successData && successData.bill);
                    }
                });
                submitBtn.disabled = false;
                submitBtn.innerHTML = "🛒 অর্ডার কনফার্ম করুন";
            } else if (data.blocked) {
                showBlockedMessageModal(data.message);
            } else {
                alert(data.message || "অর্ডার করতে সমস্যা হয়েছে");
            }
        } catch (err) {
            alert("অর্ডার সাবমিট করতে সমস্যা হয়েছে");
        }

        submitBtn.disabled = false;
        submitBtn.innerHTML = "🛒 অর্ডার কনফার্ম করুন";
    });





const iframe = document.querySelector("iframe");
function enableSound() {
  iframe.src = iframe.src.replace("mute=1", "mute=0");
}
document.getElementById("ShowVideo").addEventListener("click", function () {
    enableSound();
    document.querySelector(".video-section").scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
});
// const videoSection = document.querySelector(".video-section");
// const video = document.getElementById("productVideo");
// const videoSrc = video.src;

// function playVideo() {
//   if (!video.src.includes("autoplay=1")) {
//     video.src = videoSrc + "&autoplay=1&mute=1";
//   }
// }

// // Button click
// document.getElementById("ShowVideo").addEventListener("click", function () {
//   videoSection.scrollIntoView({ behavior: "smooth" });

//   setTimeout(() => {
//     playVideo();
//   }, 800);
// });

// // Scroll detect (video section এ আসলে)
// window.addEventListener("scroll", function () {
//   const rect = videoSection.getBoundingClientRect();

//   if (rect.top < window.innerHeight && rect.bottom > 200) {
//     playVideo();
//   }
// });

function showCampaignBadge(product) {
    const cp = product && product.campaign_pricing;
    const img = document.getElementById("heroImage");
    if (!cp || !cp.badge_text || !img) return;
    let host = img.parentElement;
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    const parts = cp.badge_text.split(" \u00b7 ");
    const corner = document.createElement("span");
    corner.className = "campaign-badge";
    corner.style.cssText = "position:absolute;top:0;left:0;z-index:5;width:12em;height:12em;overflow:hidden;pointer-events:none;font-size:13px;border-top-left-radius:24px";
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


window.bindOrderAttempt(["name", "phone", "deliverydistrict", "address", "quantity"], function () {
    if (!PRODUCT_DATA) return null;
    return {
        customer: {
            name: document.getElementById("name").value.trim(),
            phone: document.getElementById("phone").value.trim(),
            district: document.getElementById("deliverydistrict").value.trim(),
            address: document.getElementById("address").value.trim(),
        },
        products: [{ id: PRODUCT_DATA.id, quantity: Number(document.getElementById("quantity").value) || 1 }],
    };
});
