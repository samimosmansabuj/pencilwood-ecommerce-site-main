/* =========================
   TOKEN
========================= */
function getToken() {
    return localStorage.getItem("access") || localStorage.getItem("token") || "";
}
function isLoggedIn() {
    return !!getToken();
}

/* =========================
   GUEST CART (localStorage)
   Shape: [{ product_id, variant_id, quantity, name, image, price, discount_price, attributes }]
========================= */
const GUEST_CART_KEY = "guest_cart";

function getGuestCart() {
    try {
        return JSON.parse(localStorage.getItem(GUEST_CART_KEY)) || [];
    } catch {
        return [];
    }
}

function saveGuestCart(cart) {
    localStorage.setItem(GUEST_CART_KEY, JSON.stringify(cart));
}

function guestCartCount() {
    return getGuestCart().reduce((sum, i) => sum + Number(i.quantity || 0), 0);
}

/* A different customization note is a different cart line. */
function normCartNote(note) {
    return String(note || "").trim().slice(0, 1000);
}

function cartNoteHash(note) {
    const s = normCartNote(note);
    if (!s) return "0";
    let h = 5381;
    for (let k = 0; k < s.length; k++) h = ((h * 33) ^ s.charCodeAt(k)) >>> 0;
    return h.toString(36);
}

function cartEscapeHtml(str) {
    return String(str == null ? "" : str)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/* A line is (product, variant, customization, campaign): the same product added from a campaign page
   and from a normal page are TWO separate lines. */
function sameGuestLine(i, productId, variantId, customized, campaign) {
    return i.product_id === productId &&
        (i.variant_id || null) === (variantId || null) &&
        !!i.is_customized === !!customized &&
        (i.campaign || null) === (campaign || null);
}

/* small campaign tag / warning shown under a cart line */
function cartCampaignTag(item) {
    if (!item.campaign || !window.PWCampaign) return "";
    return PWCampaign.lineTag({
        campaign: item.campaign,
        title: item.campaign_title,
        badge: item.campaign_valid === false ? "" : item.campaign_badge,
        valid: item.campaign_valid === false ? false : (item.campaign_valid ? true : undefined),
        reason: item.campaign_reason,
        remaining: item.campaign_remaining,
        message: item.campaign_message,
        normalUnit: item.normal_unit != null ? item.normal_unit : null
    });
}

function cartExtraPrice(i) {
    return i && i.is_customized ? Number(i.customization_price || 0) : 0;
}

function cartCustomBadge(item) {
    if (!item.is_customized) return "";
    const extra = Number(item.customization_price || 0);
    return `<div class="cart-custom-note" style="font-size:12px;color:#8a6d2b;margin-top:2px;">✏️ Customized${extra ? ` (+৳ ${extra})` : ""} · write details at checkout</div>`;
}

function guestCartAdd(productId, variantId, quantity, snapshot = {}) {
    const cart = getGuestCart();
    const note = normCartNote(snapshot.customization_note);
    const customized = !!snapshot.is_customized;
    const campaign = snapshot.campaign || null;
    const existing = cart.find(i => sameGuestLine(i, productId, variantId, customized, campaign));

    if (existing) {
        existing.quantity += quantity;
    } else {
        cart.push({
            product_id: productId,
            variant_id: variantId || null,
            quantity,
            name: snapshot.name || "",
            image: snapshot.image || "",
            price: snapshot.price || 0,
            discount_price: snapshot.discount_price || null,
            attributes: snapshot.attributes || null,
            customization_note: note,
            is_customized: customized,
            customization_price: Number(snapshot.customization_price || 0),
            ...(campaign ? { campaign: campaign, campaign_title: snapshot.campaign_title || "", surface: snapshot.surface || "campaign_page" } : {}),
        });
    }
    saveGuestCart(cart);
}

function guestCartUpdateQty(productId, variantId, quantity, customized = false, campaign = null) {
    const cart = getGuestCart();
    const item = cart.find(i => sameGuestLine(i, productId, variantId, customized, campaign));
    if (item) {
        item.quantity = quantity;
        saveGuestCart(cart);
    }
}

function guestCartRemove(productId, variantId, customized = false, campaign = null) {
    let cart = getGuestCart();
    cart = cart.filter(i => !sameGuestLine(i, productId, variantId, customized, campaign));
    saveGuestCart(cart);
}

function clearGuestCart() {
    localStorage.removeItem(GUEST_CART_KEY);
}

/* =========================
   UNIFIED CART STATE
========================= */
let CART_ITEMS_CACHE = [];

function getSelectedItems() {
    const checkboxes = document.querySelectorAll(".cart-check:checked");
    const selectedKeys = Array.from(checkboxes).map(cb => String(cb.getAttribute("data-key")));
    return CART_ITEMS_CACHE.filter(item => selectedKeys.includes(String(item.key)));
}

function updateSummaryFromSelection() {
    const summaryList = document.getElementById("cartSummaryList");
    const subtotalEl = document.getElementById("cartSubtotal");
    const itemCountEl = document.getElementById("cartItemCount");
    if (!summaryList || !subtotalEl || !itemCountEl) return;

    const selected = getSelectedItems();
    let totalQty = 0, subtotal = 0;
    summaryList.innerHTML = "";

    selected.forEach(item => {
        const productName = item.product.split(' ').slice(0, 5).join(' ') +
            (item.product.split(' ').length > 5 ? '...' : '');
        totalQty += Number(item.quantity || 0);
        subtotal += Number(item.total || 0);

        summaryList.innerHTML += `
            <div class="summary-row">
                <span>${productName} × ${item.quantity}${item.campaign ? ' <small class="cmp-sum-tag" title="Campaign price">🏷</small>' : ""}</span>
                <span>৳ ${item.total}</span>
            </div>
        `;
    });

    subtotalEl.textContent = `৳ ${subtotal}`;
    itemCountEl.textContent = `${totalQty} Items`;
}

/* =========================
   LOAD CART (auth or guest)
========================= */
function fixImage(img) {
    if (!img) return "";
    if (img.startsWith("http")) return img;
    return API_BASE + img;
}

async function loadCartItems() {
    const container = document.getElementById("cartItemsContainer");
    const emptyBox = document.getElementById("emptyCartBox");
    if (!container) return;

    container.innerHTML = `<p>Loading cart...</p>`;

    let items = [];

    try {
        if (isLoggedIn()) {
            const res = await fetch(`${API_BASE}/cart/`, {
                headers: { "Authorization": `Bearer ${getToken()}` }
            });
            const data = await res.json();

            if (data.status && Array.isArray(data.data)) {
                items = data.data.map(i => ({
                    key: `db-${i.id}`,
                    server_id: i.id,
                    product_id: i.product_id,
                    variant_id: i.variant_id || null,
                    product: i.product,
                    image: i.image,
                    quantity: i.quantity,
                    price: i.price,
                    total: i.total,
                    min_quantity: i.min_quantity,
                    wholesale_note: i.wholesale_note,
                    attributes: i.variant,
                    customization_note: i.customization_note || "",
                    is_customized: !!i.is_customized,
                    customization_price: Number(i.customization_price || 0),
                    out_of_stock: false,
                    // campaign fields come from the server (same names as the checkout summary lines)
                    ...(i.campaign ? {
                        campaign: i.campaign,
                        campaign_title: i.campaign_title || "",
                        campaign_valid: i.campaign_valid === false ? false : true,
                        campaign_reason: i.campaign_reason || null,
                        campaign_remaining: i.campaign_stock_left != null ? i.campaign_stock_left : (i.campaign_remaining != null ? i.campaign_remaining : null),
                        campaign_message: i.campaign_message || "",
                        campaign_badge: i.badge_text || "",
                        normal_unit: i.normal_unit_price != null ? Number(i.normal_unit_price) : null,
                    } : {}),
                }));
            }
        } else {
            let guestCart = getGuestCart();

            if (guestCart.length) {
                // 🔥 REFRESH PRICE/STOCK FROM BACKEND (batch, single call)
                try {
                    const ids = guestCart.map(i => i.product_id).join(",");
                    const cq = window.PWCampaign ? PWCampaign.campaignLinesQuery(guestCart) : "";
                    const res = await fetch(`${API_BASE}/cart/guest-refresh/?ids=${ids}${cq}`, cq ? { cache: "no-store" } : undefined);
                    const data = await res.json();

                    if (data.status && Array.isArray(data.data)) {
                        guestCart = guestCart.map(item => {
                            const live = data.data.find(p => p.id === item.product_id);
                            if (!live) return item;

                            let livePrice = live.price;
                            let liveDiscount = live.discount_price;
                            let liveStock = live.stock;
                            let liveImage = live.image || item.image;
                            let liveCustomPrice = Number(live.customization_price || 0);

                            if (item.variant_id && Array.isArray(live.variants)) {
                                const v = live.variants.find(v => v.id === item.variant_id);
                                if (v) {
                                    if (v.customization_price != null) liveCustomPrice = Number(v.customization_price);
                                    livePrice = v.price;
                                    liveDiscount = v.discount_price;
                                    liveStock = v.stock;
                                    liveImage = v.image || item.image || live.image;
                                }
                            }

                            const merged = {
                                ...item,
                                name: live.name || item.name,
                                image: liveImage,
                                customization_price: liveCustomPrice,
                                price: livePrice,
                                discount_price: liveDiscount,
                                stock: liveStock,
                                min_quantity: live.min_quantity,
                                wholesale_note: live.wholesale_note,
                            };
                            return (item.campaign && window.PWCampaign) ? PWCampaign.mergeGuestLine(merged, data) : merged;
                        });

                        saveGuestCart(guestCart); // persist refreshed snapshot
                    }
                } catch (err) {
                    console.error("GUEST CART REFRESH ERROR:", err);
                    // fail hole purano snapshot diyei continue
                }
            }

            items = guestCart.map(i => {
                const baseUnit = (i.campaign && window.PWCampaign) ? PWCampaign.guestBaseUnit(i) : Number(i.discount_price || i.price || 0);
                const unit = baseUnit + cartExtraPrice(i);
                const outOfStock = typeof i.stock === "number" && i.stock < i.quantity;
                return {
                    key: `guest-${i.product_id}-${i.variant_id || 0}-${i.is_customized ? 1 : 0}${i.campaign ? "-c-" + i.campaign : ""}`,
                    server_id: null,
                    product_id: i.product_id,
                    variant_id: i.variant_id,
                    product: i.name,
                    image: i.image,
                    quantity: i.quantity,
                    price: unit,
                    total: unit * i.quantity,
                    min_quantity: i.min_quantity,
                    wholesale_note: i.wholesale_note,
                    attributes: i.attributes,
                    customization_note: i.customization_note || "",
                    is_customized: !!i.is_customized,
                    customization_price: Number(i.customization_price || 0),
                    out_of_stock: outOfStock,
                    ...(i.campaign ? {
                        campaign: i.campaign,
                        surface: i.surface || "campaign_page",
                        campaign_title: i.campaign_title || "",
                        campaign_valid: i.campaign_valid,
                        campaign_reason: i.campaign_reason || null,
                        campaign_remaining: i.campaign_remaining != null ? i.campaign_remaining : null,
                        campaign_badge: i.campaign_valid ? (i.campaign_badge || "") : "",
                        normal_unit: Number(i.discount_price || i.price || 0),
                    } : {}),
                };
            });
        }
    } catch (err) {
        console.error(err);
        container.innerHTML = `<p style="color:red">Failed to load cart</p>`;
        return;
    }

    CART_ITEMS_CACHE = items;
    const cartLayout = document.querySelector(".cart-layout");

    if (!items.length) {
        if (cartLayout) cartLayout.style.display = "none";
        if (emptyBox) emptyBox.style.display = "block";
        return;
    }

    if (emptyBox) emptyBox.style.display = "none";
    container.innerHTML = "";

    items.forEach(item => {
        const img = fixImage(item.image);
        const productName = item.product.split(' ').slice(0, 5).join(' ') +
            (item.product.split(' ').length > 5 ? '...' : '');
    
        const variantText = item.attributes && typeof item.attributes === "object"
            ? Object.values(item.attributes).join(" / ")
            : "";
    
        const stockWarning = item.out_of_stock
            ? `<div class="cart-stock-warning" style="color:red;font-size:12px">Stock unavailable for this quantity</div>`
            : "";
    
        container.innerHTML += `
            <div class="cart-item">
                <input type="checkbox" class="cart-check" data-key="${item.key}" ${item.out_of_stock ? "" : "checked"} onchange="updateSummaryFromSelection()">
                <img class="cart-img" src="${img}" />
                <div class="cart-info">
                    <div class="cart-name">
                        ${productName}
                        ${variantText ? `<span style="color:#888;font-size:12px"> (${variantText})</span>` : ""}
                    </div>
                    ${cartCustomBadge(item)}
                    ${PWChannel.noteHtml(item)}
                    ${cartCampaignTag(item)}
                    <div class="cart-total-price">৳ ${item.total}</div>
                    <div class="cart-subtotal-mini">${item.quantity} x ৳ ${item.price}</div>
                    ${stockWarning}
                </div>
                <div class="cart-qty">
                    <button class="cart-qty-btn cart-qty-minus ${item.quantity <= (item.min_quantity || 1) ? "disabled" : ""}"
                        onclick="stepCartQty('${item.key}', -1)" aria-label="Decrease quantity" ${item.quantity <= (item.min_quantity || 1) ? "disabled" : ""}>−</button>
                    ${PWChannel.quantityHtml(item, "cart-qty-val", "stepCartQty")}
                    <button class="cart-qty-btn cart-qty-plus"
                        onclick="stepCartQty('${item.key}', 1)" aria-label="Increase quantity">+</button>
                </div>
                <button class="remove-btn" onclick="removeCartItem('${item.key}')" title="Remove item" aria-label="Remove item">×</button>
            </div>
        `;
    });

    // update right away (and once more shortly after) so the subtotal is never left at ৳0
    updateSummaryFromSelection();
    setTimeout(updateSummaryFromSelection, 100);
}

// any tick / untick of a cart checkbox refreshes the summary
document.addEventListener("change", function (e) {
    if (e.target && e.target.classList && e.target.classList.contains("cart-check")) updateSummaryFromSelection();
});

/* =========================
   CHECKOUT
========================= */
function goToCheckout() {
    const selected = getSelectedItems();
    if (!selected.length) {
        toast("Select at least one product");
        return;
    }

    if (isLoggedIn()) {
        const selectedIds = selected.map(i => i.server_id);
        localStorage.setItem("checkout_cart_ids", JSON.stringify(selectedIds));
        localStorage.removeItem("checkout_guest_items");
    } else {
        const selectedItems = selected.map(i => ({
            product_id: i.product_id,
            variant_id: i.variant_id,
            quantity: i.quantity,
            is_customized: !!i.is_customized,
            customization_note: i.customization_note || "",
            ...(i.campaign ? { campaign: i.campaign, surface: i.surface || "campaign_page" } : {})
        }));
        localStorage.setItem("checkout_guest_items", JSON.stringify(selectedItems));
        localStorage.removeItem("checkout_cart_ids");
    }

    window.location.href = PWChannel.url("/checkout");
}

/* =========================
   QTY / REMOVE (auth or guest, dispatched by key)
========================= */
const pendingCartPageUpdates = new Map();

async function stepCartQty(key, delta) {
    const item = CART_ITEMS_CACHE.find(i => i.key === key);
    if (!item) return;

    const currentQty = Number(item.quantity || 1);
    const newQty = currentQty + delta;

    // Minimum is 1! Never 0 or negative, never auto-remove on minus!
    if (newQty < (delta < 0 ? item.min_quantity || 1 : 1)) {
        if (PWChannel.isWholesale) loadCartItems();
        return;
    }

    // Synchronous update in memory
    item.quantity = newQty;
    item.total = Math.round(item.price * newQty);

    // Optimistic DOM update on card
    const card = document.querySelector(`.cart-check[data-key="${key}"]`)?.closest(".cart-item");
    if (card) {
        const valSpan = card.querySelector(".cart-qty-val") || card.querySelector(".cart-qty span");
        const totalDiv = card.querySelector(".cart-total-price");
        const subtotalMini = card.querySelector(".cart-subtotal-mini");
        const minusBtn = card.querySelector(".cart-qty-minus");

        if (valSpan) valSpan.textContent = newQty;
        if (totalDiv) totalDiv.textContent = `৳ ${item.total.toLocaleString()}`;
        if (subtotalMini) subtotalMini.textContent = `${newQty} x ৳ ${item.price.toLocaleString()}`;

        if (minusBtn) {
            if (newQty <= (item.min_quantity || 1)) {
                minusBtn.classList.add("disabled");
                minusBtn.setAttribute("disabled", "true");
            } else {
                minusBtn.classList.remove("disabled");
                minusBtn.removeAttribute("disabled");
            }
        }
    }

    updateSummaryFromSelection();

    if (item.server_id) {
        if (pendingCartPageUpdates.has(key)) {
            clearTimeout(pendingCartPageUpdates.get(key));
        }
        const timer = setTimeout(async () => {
            pendingCartPageUpdates.delete(key);
            try {
                const res = await fetch(`${API_BASE}/cart/update/${item.server_id}/`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${getToken()}` },
                    body: JSON.stringify({ quantity: item.quantity })
                });
                const data = await res.json();
                if (!data.status || PWChannel.isWholesale) {
                    loadCartItems();
                }
            } catch (err) {
                console.error("Cart qty update error:", err);
                loadCartItems();
            }
        }, 250);
        pendingCartPageUpdates.set(key, timer);
    } else {
        guestCartUpdateQty(item.product_id, item.variant_id, newQty, item.is_customized, item.campaign || null);
        updateCartCountFromBackend?.();
        if (PWChannel.isWholesale) loadCartItems();
    }

    if (typeof loadCartDrawerItems === "function") {
        loadCartDrawerItems();
    }
}

async function changeQty(key, val) {
    if (val === 1 || val === -1) {
        return stepCartQty(key, val);
    }
    const item = CART_ITEMS_CACHE.find(i => i.key === key);
    if (!item) return;
    const delta = val - item.quantity;
    return stepCartQty(key, delta);
}

async function removeCartItem(key) {
    const item = CART_ITEMS_CACHE.find(i => i.key === key);
    if (!item) return;

    if (item.server_id) {
        const res = await fetch(`${API_BASE}/cart/remove/${item.server_id}/`, {
            method: "DELETE",
            headers: { "Authorization": `Bearer ${getToken()}` }
        });
        const data = await res.json();
        if (data.status) {
            window.trackEvent?.("remove_from_cart", { product_id: item.product_id, variant_id: item.variant_id, quantity: item.quantity });
            loadCartItems();
        }
    } else {
        const countBefore = getGuestCart().length;
        guestCartRemove(item.product_id, item.variant_id, item.is_customized, item.campaign || null);
        if (getGuestCart().length < countBefore) {
            window.trackEvent?.("remove_from_cart", { product_id: item.product_id, variant_id: item.variant_id, quantity: item.quantity });
        }
        loadCartItems();
        updateCartCountFromBackend?.();
    }
}

/* =========================
   CART COUNT (used by navbar)
========================= */
function updateCartCountFromBackend() {
    const dot = document.getElementById("cartDot");
    if (!dot) return;

    if (!isLoggedIn()) {
        dot.textContent = guestCartCount();
        return;
    }

    fetch(`${API_BASE}/cart/`, { headers: { "Authorization": `Bearer ${getToken()}` } })
        .then(res => res.json())
        .then(data => {
            const items = data.data || [];
            let total = 0;
            items.forEach(i => { total += i.quantity || 0; });
            dot.textContent = total;
        })
        .catch(console.error);
}

/* =========================
   TOAST
========================= */
function toast(msg) {
    const c = document.getElementById("toast-container");
    if (!c) { alert(msg); return; }
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    c.appendChild(el);
    setTimeout(() => el.classList.add("show"), 50);
    setTimeout(() => {
        el.classList.remove("show");
        setTimeout(() => el.remove(), 300);
    }, 2500);
}

/* =========================
   EXPORTS & INIT
========================= */
window.stepCartQty = stepCartQty;
window.changeQty = changeQty;
window.removeCartItem = removeCartItem;

window.addEventListener("DOMContentLoaded", () => {
    loadCartItems();
});