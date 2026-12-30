/* ==========================================================================
   CART SLIDE DRAWER CONTROLLER
   Fast, responsive slide-out cart drawer with instant quantity and removal
   ========================================================================== */

   (function () {
    "use strict";
  
    let DRAWER_ITEMS_CACHE = [];
  
    /* =========================
       AUTH / TOKEN HELPERS
    ========================= */
    function getAuthToken() {
      return localStorage.getItem("access") || localStorage.getItem("token") || "";
    }
  
    function isUserLoggedIn() {
      return !!getAuthToken();
    }
  
    function getApiBase() {
      if (typeof API_BASE !== "undefined" && API_BASE) return API_BASE;
      if (window.API_BASE) return window.API_BASE;
      return "https://api.pencilwoodbd.com/api"; // Default fallback
    }
  
    /* =========================
       GUEST CART HELPERS
    ========================= */
    const GUEST_KEY = "guest_cart";
  
    // A different customization note is a different cart line.
    function normNote(note) {
      return String(note || "").trim().slice(0, 1000);
    }
  
    function noteHash(note) {
      const s = normNote(note);
      if (!s) return "0";
      let h = 5381;
      for (let k = 0; k < s.length; k++) h = ((h * 33) ^ s.charCodeAt(k)) >>> 0;
      return h.toString(36);
    }
  
    // a line is (product, variant, customization, campaign)
    function sameLine(i, item) {
      return i.product_id === item.product_id &&
        (i.variant_id || null) === (item.variant_id || null) &&
        !!i.is_customized === !!item.is_customized &&
        (i.campaign || null) === (item.campaign || null);
    }

    function campaignTag(item) {
      if (!item.campaign || !window.PWCampaign) return "";
      return window.PWCampaign.lineTag({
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

    function customBadge(item) {
      if (!item.is_customized) return "";
      const extra = Number(item.customization_price || 0);
      return `<span class="drawer-item-variant" style="color:#8a6d2b;display:block;">✏️ Customized${extra ? ` (+৳ ${extra})` : ""} · details at checkout</span>`;
    }
  
    function getLocalGuestCart() {
      try {
        return JSON.parse(localStorage.getItem(GUEST_KEY)) || [];
      } catch {
        return [];
      }
    }
  
    function saveLocalGuestCart(cart) {
      localStorage.setItem(GUEST_KEY, JSON.stringify(cart));
    }
  
    function countGuestItems() {
      return getLocalGuestCart().reduce((sum, i) => sum + Number(i.quantity || 0), 0);
    }
  
    /* =========================
       IMAGE FIXER
    ========================= */
    function resolveImgUrl(img) {
      if (!img) return "images/pencilwood-bd-logo.png";
      if (img.startsWith("http://") || img.startsWith("https://") || img.startsWith("data:")) return img;
      const base = getApiBase();
      if (img.startsWith("/")) return base + img;
      return base + "/" + img;
    }
  
    function escapeHtml(str) {
      if (!str) return "";
      return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
    }
  
    /* =========================
       OPEN & CLOSE DRAWER
    ========================= */
    function openCartDrawer() {
      const drawer = document.getElementById("cartDrawer");
      const overlay = document.getElementById("cartDrawerOverlay");
  
      if (!drawer || !overlay) {
        // If component not yet in DOM, fallback to /cart
        window.location.href = PWChannel.url("/cart");
        return;
      }
  
      drawer.classList.add("open");
      overlay.classList.add("open");
      document.body.classList.add("cart-drawer-open");
  
      loadCartDrawerItems();
    }
  
    function closeCartDrawer() {
      const drawer = document.getElementById("cartDrawer");
      const overlay = document.getElementById("cartDrawerOverlay");
  
      if (drawer) drawer.classList.remove("open");
      if (overlay) overlay.classList.remove("open");
      document.body.classList.remove("cart-drawer-open");
    }
  
    function continueShoppingFromDrawer() {
      closeCartDrawer();
      const path = window.location.pathname;
      if (!path.includes("product-list")) {
        window.location.href = PWChannel.url("/product-list");
      }
    }
  
    /* Keyboard shortcut (Esc) to close */
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        const drawer = document.getElementById("cartDrawer");
        if (drawer && drawer.classList.contains("open")) {
          closeCartDrawer();
        }
      }
    });
  
    /* =========================
       LOAD & RENDER ITEMS
    ========================= */
    async function loadCartDrawerItems() {
      const container = document.getElementById("drawerCartItems");
      const emptyBox = document.getElementById("drawerCartEmpty");
      const loadingBox = document.getElementById("drawerCartLoading");
      const footer = document.getElementById("drawerCartFooter");
      const countBadge = document.getElementById("drawerCartCount");
  
      if (!container) return;
  
      if (loadingBox) loadingBox.style.display = "flex";
      if (emptyBox) emptyBox.style.display = "none";
      container.innerHTML = "";
  
      let items = [];
  
      try {
        if (isUserLoggedIn()) {
          const res = await fetch(`${getApiBase()}/cart/`, {
            headers: { "Authorization": `Bearer ${getAuthToken()}` }
          });
          const data = await res.json();
  
          if (data && data.status && Array.isArray(data.data)) {
            items = data.data.map(i => ({
              key: `db-${i.id}`,
              server_id: i.id,
              product_id: i.product_id,
              variant_id: i.variant_id || null,
              product: i.product || "Product",
              image: i.image,
              quantity: Number(i.quantity || 1),
              price: Number(i.price || 0),
              total: Number(i.total || (i.price * i.quantity)),
              min_quantity: i.min_quantity,
              wholesale_note: i.wholesale_note,
              attributes: i.variant || null,
              customization_note: i.customization_note || "",
              is_customized: !!i.is_customized,
              customization_price: Number(i.customization_price || 0),
              out_of_stock: false,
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
          let guestCart = getLocalGuestCart();
  
          if (guestCart.length > 0) {
            try {
              const ids = guestCart.map(i => i.product_id).filter(Boolean).join(",");
              if (ids) {
                const cq = window.PWCampaign ? window.PWCampaign.campaignLinesQuery(guestCart) : "";
                const res = await fetch(`${getApiBase()}/cart/guest-refresh/?ids=${ids}${cq}`, cq ? { cache: "no-store" } : undefined);
                const data = await res.json();
  
                if (data && data.status && Array.isArray(data.data)) {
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
                    return (item.campaign && window.PWCampaign) ? window.PWCampaign.mergeGuestLine(merged, data) : merged;
                  });
  
                  saveLocalGuestCart(guestCart);
                }
              }
            } catch (err) {
              console.warn("Drawer guest cart live refresh notice:", err);
            }
          }
  
          items = guestCart.map(i => {
            const extra = i.is_customized ? Number(i.customization_price || 0) : 0;
            const baseUnit = (i.campaign && window.PWCampaign) ? window.PWCampaign.guestBaseUnit(i) : Number(i.discount_price || i.price || 0);
            const unit = baseUnit + extra;
            const qty = Number(i.quantity || 1);
            const outOfStock = typeof i.stock === "number" && i.stock < qty;
            return {
              key: `guest-${i.product_id}-${i.variant_id || 0}-${i.is_customized ? 1 : 0}${i.campaign ? "-c-" + i.campaign : ""}`,
              server_id: null,
              product_id: i.product_id,
              variant_id: i.variant_id,
              product: i.name || "Product",
              image: i.image,
              quantity: qty,
              price: unit,
              total: unit * qty,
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
        console.error("Cart drawer load error:", err);
      }
  
      if (loadingBox) loadingBox.style.display = "none";
      DRAWER_ITEMS_CACHE = items;
  
      // EMPTY CART STATE
      if (!items.length) {
        if (emptyBox) emptyBox.style.display = "flex";
        if (footer) footer.style.display = "none";
        if (countBadge) countBadge.textContent = "0";
        syncAllCartBadges(0);
        return;
      }
  
      // POPULATE ITEMS
      if (emptyBox) emptyBox.style.display = "none";
      if (footer) footer.style.display = "block";
  
      let html = "";
      items.forEach(item => {
        const img = resolveImgUrl(item.image);
        const title = escapeHtml(item.product);
  
        let variantStr = "";
        if (item.attributes) {
          if (typeof item.attributes === "object") {
            variantStr = Object.values(item.attributes).join(" / ");
          } else if (typeof item.attributes === "string") {
            variantStr = item.attributes;
          }
        }
  
        const stockWarning = item.out_of_stock
          ? `<div class="drawer-item-stock-warn">Quantity exceeds available stock</div>`
          : "";
  
        html += `
          <div class="drawer-item" data-key="${item.key}">
            <input type="checkbox" class="drawer-item-check" data-key="${item.key}"
              ${item.out_of_stock ? "" : "checked"} onchange="updateDrawerSummary()">
            <img class="drawer-item-img" src="${img}" alt="${title}" loading="lazy" />
            <div class="drawer-item-info">
              <span class="drawer-item-title" title="${title}">${title}</span>
              ${variantStr ? `<span class="drawer-item-variant">${escapeHtml(variantStr)}</span>` : ""}
              ${customBadge(item)}
              ${PWChannel.noteHtml(item)}
              ${campaignTag(item)}
              <div class="drawer-item-price-row">
                <span class="drawer-item-total">৳ ${item.total.toLocaleString()}</span>
                <span class="drawer-item-unit">${item.quantity} × ৳ ${item.price.toLocaleString()}</span>
              </div>
              ${stockWarning}
            </div>
            <div class="drawer-item-actions">
              <button class="drawer-item-remove" onclick="removeDrawerItem('${item.key}')" title="Remove item" aria-label="Remove item">
                <i class="fa fa-trash-o"></i>
              </button>
              <div class="drawer-qty-pill">
                <button class="drawer-qty-btn drawer-qty-minus ${item.quantity <= (item.min_quantity || 1) ? "disabled" : ""}"
                  onclick="stepDrawerQty('${item.key}', -1)" aria-label="Decrease quantity" ${item.quantity <= (item.min_quantity || 1) ? "disabled" : ""}>−</button>
                ${PWChannel.quantityHtml(item, "drawer-qty-val", "stepDrawerQty")}
                <button class="drawer-qty-btn drawer-qty-plus"
                  onclick="stepDrawerQty('${item.key}', 1)" aria-label="Increase quantity">+</button>
              </div>
            </div>
          </div>
        `;
      });
  
      container.innerHTML = html;
      updateDrawerSummary();
    }
  
    /* =========================
       SUMMARY & SELECTION
    ========================= */
    function getDrawerSelectedItems() {
      const checks = document.querySelectorAll(".drawer-item-check:checked");
      const keys = Array.from(checks).map(cb => cb.dataset.key);
      return DRAWER_ITEMS_CACHE.filter(item => keys.includes(item.key));
    }
  
    function updateDrawerSummary() {
      const subtotalEl = document.getElementById("drawerCartSubtotal");
      const countBadge = document.getElementById("drawerCartCount");
  
      const selected = getDrawerSelectedItems();
      let subtotal = 0;
      let totalQty = 0;
  
      selected.forEach(item => {
        subtotal += Number(item.total || 0);
        totalQty += Number(item.quantity || 0);
      });
  
      // Total count across all items in cart
      const overallCount = DRAWER_ITEMS_CACHE.reduce((acc, i) => acc + Number(i.quantity || 0), 0);
  
      if (subtotalEl) subtotalEl.textContent = `৳ ${subtotal.toLocaleString()}`;
      if (countBadge) countBadge.textContent = overallCount;
  
      syncAllCartBadges(overallCount);
    }
  
    /* =========================
       QUANTITY & REMOVAL
    ========================= */
    const pendingDrawerUpdates = new Map();
  
    async function stepDrawerQty(key, delta) {
      const item = DRAWER_ITEMS_CACHE.find(i => i.key === key);
      if (!item) return;
  
      const currentQty = Number(item.quantity || 1);
      const newQty = currentQty + delta;
  
      // Minimum quantity is 1! Never 0 or negative, never auto-remove on minus!
      if (newQty < (delta < 0 ? item.min_quantity || 1 : 1)) {
        if (PWChannel.isWholesale) loadCartDrawerItems();
        return;
      }
  
      // Update state synchronously in cache
      item.quantity = newQty;
      item.total = Math.round(item.price * newQty);
  
      // Immediate optimistic UI update
      const itemCard = document.querySelector(`.drawer-item[data-key="${key}"]`);
      if (itemCard) {
        const valEl = itemCard.querySelector(".drawer-qty-val");
        const totalEl = itemCard.querySelector(".drawer-item-total");
        const unitEl = itemCard.querySelector(".drawer-item-unit");
        const minusBtn = itemCard.querySelector(".drawer-qty-minus");
  
        if (valEl) valEl.textContent = newQty;
        if (totalEl) totalEl.textContent = `৳ ${item.total.toLocaleString()}`;
        if (unitEl) unitEl.textContent = `${newQty} × ৳ ${item.price.toLocaleString()}`;
  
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
  
      updateDrawerSummary();
  
      // Persist changes
      if (item.server_id) {
        // Debounce server requests by 250ms for smooth multiple rapid clicks
        if (pendingDrawerUpdates.has(key)) {
          clearTimeout(pendingDrawerUpdates.get(key));
        }
  
        const timer = setTimeout(async () => {
          pendingDrawerUpdates.delete(key);
          try {
            const res = await fetch(`${getApiBase()}/cart/update/${item.server_id}/`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${getAuthToken()}`
              },
              body: JSON.stringify({ quantity: item.quantity })
            });
            const data = await res.json();
            if (!data.status || PWChannel.isWholesale) {
              loadCartDrawerItems();
            }
          } catch (err) {
            console.error("Drawer qty update error:", err);
            loadCartDrawerItems();
          }
        }, 250);
  
        pendingDrawerUpdates.set(key, timer);
      } else {
        // Guest cart update
        let guestCart = getLocalGuestCart();
        const gi = guestCart.find(i => sameLine(i, item));
        if (gi) {
          gi.quantity = newQty;
          saveLocalGuestCart(guestCart);
        }
        if (PWChannel.isWholesale) loadCartDrawerItems();
      }
  
      // Sync external cart page if open
      if (typeof loadCartItems === "function" && document.getElementById("cartItemsContainer")) {
        loadCartItems();
      }
    }
  
    // Backward compatibility: handles either delta or absolute target
    async function changeDrawerQty(key, val) {
      if (val === 1 || val === -1) {
        return stepDrawerQty(key, val);
      }
      const item = DRAWER_ITEMS_CACHE.find(i => i.key === key);
      if (!item) return;
      const delta = val - item.quantity;
      return stepDrawerQty(key, delta);
    }
  
    async function removeDrawerItem(key) {
      const item = DRAWER_ITEMS_CACHE.find(i => i.key === key);
      if (!item) return;
  
      // Optimistic remove animation
      const itemCard = document.querySelector(`.drawer-item[data-key="${key}"]`);
      if (itemCard) {
        itemCard.style.opacity = "0.4";
        itemCard.style.transform = "scale(0.96)";
        itemCard.style.transition = "all 0.2s ease";
      }
  
      if (item.server_id) {
        try {
          const res = await fetch(`${getApiBase()}/cart/remove/${item.server_id}/`, {
            method: "DELETE",
            headers: {
              "Authorization": `Bearer ${getAuthToken()}`
            }
          });
          const data = await res.json();
          if (data.status) {
            window.trackEvent?.("remove_from_cart", { product_id: item.product_id, variant_id: item.variant_id, quantity: item.quantity });
          }
          loadCartDrawerItems();
        } catch (err) {
          console.error("Drawer remove error:", err);
          loadCartDrawerItems();
        }
      } else {
        let guestCart = getLocalGuestCart();
        const countBefore = guestCart.length;
        guestCart = guestCart.filter(i => !sameLine(i, item));
        saveLocalGuestCart(guestCart);
        if (guestCart.length < countBefore) {
          window.trackEvent?.("remove_from_cart", { product_id: item.product_id, variant_id: item.variant_id, quantity: item.quantity });
        }
        loadCartDrawerItems();
      }
  
      // Sync external cart page if open
      if (typeof loadCartItems === "function" && document.getElementById("cartItemsContainer")) {
        loadCartItems();
      }
    }
  
    /* =========================
       CHECKOUT FLOW
    ========================= */
    function goToCheckoutFromDrawer() {
      const selected = getDrawerSelectedItems();
  
      if (!selected.length) {
        if (typeof toast === "function") {
          toast("Please select at least one product to checkout");
        } else {
          alert("Please select at least one product to checkout");
        }
        return;
      }
  
      if (isUserLoggedIn()) {
        const selectedIds = selected.map(i => i.server_id).filter(Boolean);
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
  
      closeCartDrawer();
      window.location.href = PWChannel.url("/checkout");
    }
  
    /* =========================
       SYNC ALL BADGES
    ========================= */
    function syncAllCartBadges(count) {
      if (typeof count === "undefined") {
        count = isUserLoggedIn()
          ? DRAWER_ITEMS_CACHE.reduce((acc, i) => acc + Number(i.quantity || 0), 0)
          : countGuestItems();
      }
  
      const dots = [
        document.getElementById("cartDot"),
        document.getElementById("navCartDot"),
        document.getElementById("drawerCartCount")
      ];
  
      dots.forEach(dot => {
        if (dot) dot.textContent = count;
      });
  
      if (typeof updateCartCountFromBackend === "function") {
        // Also notify main.js if needed
      }
    }
  
    /* =========================
       GLOBAL EXPORTS
    ========================= */
    window.openCartDrawer = openCartDrawer;
    window.closeCartDrawer = closeCartDrawer;
    window.continueShoppingFromDrawer = continueShoppingFromDrawer;
    window.loadCartDrawerItems = loadCartDrawerItems;
    window.updateDrawerSummary = updateDrawerSummary;
    window.changeDrawerQty = changeDrawerQty;
    window.stepDrawerQty = stepDrawerQty;
    window.removeDrawerItem = removeDrawerItem;
    window.goToCheckoutFromDrawer = goToCheckoutFromDrawer;
    window.syncAllCartBadges = syncAllCartBadges;
  
    // Auto-init badge count on DOMContentLoaded
    document.addEventListener("DOMContentLoaded", function () {
      if (!isUserLoggedIn()) {
        syncAllCartBadges(countGuestItems());
      }
    });
  
  })();
  