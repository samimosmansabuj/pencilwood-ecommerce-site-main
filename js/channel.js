(function () {
    var SHOW_WHOLESALE_TAB = true;
    var PREFIX = "/wholesale";
    var SCOPED_PATHS = /^\/(product-list|product\/|product-details|cart|checkout|wishlist)/;
    var CHANNEL_KEYS = ["guest_cart", "guest_wishlist", "checkout_cart_ids", "checkout_guest_items", "checkout_offer_picks"];
    var MINIMUMS_KEY = "pw_wholesale_minimums";

    var active = /^\/wholesale(\/|$)/.test(window.location.pathname);
    var readRaw = Storage.prototype.getItem;
    var removeRaw = Storage.prototype.removeItem;

    function readJson(key, fallback) {
        try {
            return JSON.parse(readRaw.call(localStorage, key)) || fallback;
        } catch (e) {
            return fallback;
        }
    }

    function url(path) {
        return active && SCOPED_PATHS.test(path) ? PREFIX + path : path;
    }

    function escapeAttr(value) {
        return String(value).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; });
    }

    function remember(json) {
        var rows = (json && json.results && json.results.data) || (json && json.data);
        if (!rows) return;
        var minimums = readJson(MINIMUMS_KEY, {});
        [].concat(rows).forEach(function (row) {
            var min = row && (row.wholesale ? row.wholesale.min_quantity : row.min_quantity);
            if (min) minimums[row.product_id || row.id] = min;
        });
        try {
            localStorage.setItem(MINIMUMS_KEY, JSON.stringify(minimums));
        } catch (e) { }
    }

    if (active) {
        ["getItem", "setItem", "removeItem"].forEach(function (name) {
            var original = Storage.prototype[name];
            Storage.prototype[name] = function (key) {
                var args = Array.prototype.slice.call(arguments);
                if (CHANNEL_KEYS.indexOf(key) !== -1) args[0] = "wholesale_" + key;
                return original.apply(this, args);
            };
        });

        var send = window.fetch;
        window.fetch = function (input, init) {
            if (typeof input !== "string" || !window.API_BASE || input.indexOf(window.API_BASE) !== 0) {
                return send.call(window, input, init);
            }
            var target = new URL(input, window.location.href);
            target.searchParams.set("channel", "wholesale");
            if (/\/cart\/guest-refresh\/$/.test(target.pathname)) {
                target.searchParams.set("lines", JSON.stringify(readJson("wholesale_guest_cart", []).map(function (i) {
                    return { product_id: i.product_id, quantity: i.quantity };
                })));
            }
            return send.call(window, target.toString(), init).then(function (response) {
                response.clone().json().then(remember).catch(function () { });
                return response;
            });
        };
    }

    function rewriteLink(event) {
        var link = event.target.closest && event.target.closest("a[href]");
        if (!link || link.origin !== window.location.origin || link.classList.contains("pw-ws-link")) return;
        var next = url(link.pathname);
        if (next !== link.pathname) link.pathname = next;
    }
    window.addEventListener("click", rewriteLink, true);
    window.addEventListener("auxclick", rewriteLink, true);

    var root = document.documentElement;
    root.classList.toggle("pw-wholesale", active);
    root.classList.toggle("pw-ws-hidden", !SHOW_WHOLESALE_TAB);
    document.write('<link rel="stylesheet" href="css/wholesale.css?v=1">');

    if (active) {
        document.addEventListener("DOMContentLoaded", function () {
            var nav = document.getElementById("topnavbar-container");
            if (nav) nav.insertAdjacentHTML("afterend", '<div class="pw-ws-bar">Wholesale · separate cart and checkout</div>');
        });
    }

    function quantityFor(productId) {
        if (!active) return 1;
        var input = document.getElementById("wsQty");
        if (input && Number(input.dataset.product) === Number(productId)) {
            return Math.max(1, parseInt(input.value, 10) || 1);
        }
        return readJson(MINIMUMS_KEY, {})[productId] || 1;
    }

    function addedMessage(otherCount) {
        var other = otherCount != null ? otherCount : readJson(active ? "guest_cart" : "wholesale_guest_cart", []).length;
        if (!other) return "Added to cart 🛒";
        return active
            ? "Added to wholesale cart. Retail items are in a separate cart."
            : "Added to cart. Wholesale items are in a separate cart.";
    }

    function cardPrice(product) {
        return "৳ " + product.price + ' <small class="pw-ws-unit">/pc · Min ' + product.wholesale.min_quantity + "</small>";
    }

    function quantityHtml(item, className, stepFunction) {
        if (!active) return '<span class="' + className + '">' + item.quantity + "</span>";
        return '<input type="number" min="' + (item.min_quantity || 1) + '" class="' + className + ' pw-ws-qty" value="' + item.quantity +
            '" aria-label="Quantity" onchange="' + stepFunction + "('" + escapeAttr(item.key) + "', Math.floor(this.value) - " + Number(item.quantity) + ')">';
    }

    function noteHtml(item) {
        return item.wholesale_note ? '<div class="pw-ws-note">' + escapeAttr(item.wholesale_note) + "</div>" : "";
    }

    function paintProduct(product, customExtra) {
        var data = product && product.wholesale;
        var buy = document.getElementById("buyBtn");
        if (!active || !data || !buy) return;

        var moq = data.min_quantity;
        var extra = Number(data.extra_charge || 0);
        var hasVariants = !!(product.variants && product.variants.length);
        var floor = extra || hasVariants ? 1 : moq;
        var box = document.getElementById("pwWholesale");

        if (!box) {
            box = document.createElement("div");
            box.id = "pwWholesale";
            box.className = "pw-ws-box";
            box.innerHTML =
                "<table>" + data.slabs.map(function (s) {
                    var range = s.to ? s.from + "–" + s.to : s.from + "+";
                    return "<tr><td>" + range + " pcs</td><td>৳ " + Number(s.price) + " per piece</td></tr>";
                }).join("") + "</table>" +
                "<div>Minimum order: <b>" + moq + " pcs</b> · Lowest price: <b>৳ " + Number(data.lowest_price) + "</b> per piece</div>" +
                (extra ? "<div>Below minimum: +৳ " + extra + " per piece</div>" : "") +
                '<label>Quantity <input type="number" id="wsQty" min="' + floor + '" value="' + moq + '" data-product="' + Number(product.id) + '"></label>' +
                '<div id="wsTotal"></div>';
            buy.parentElement.parentElement.insertBefore(box, buy.parentElement);
        }

        var input = document.getElementById("wsQty");
        function update() {
            var quantity = parseInt(input.value, 10) || 0;
            var unit = null;
            if (quantity >= moq) {
                data.slabs.forEach(function (s) { if (s.from <= quantity) unit = Number(s.price); });
            } else if (quantity > 0 && extra) {
                unit = Number(data.slabs[0].price) + extra;
            }
            var total = document.getElementById("wsTotal");
            if (unit === null) {
                total.textContent = "Minimum order is " + moq + " pieces.";
                return;
            }
            unit += customExtra;
            total.textContent = quantity + " × ৳ " + Number(unit.toFixed(2)) + " = ৳ " + Number((unit * quantity).toFixed(2));
        }
        input.oninput = update;
        input.onchange = function () {
            if (!(parseInt(input.value, 10) >= floor)) input.value = floor;
            update();
        };
        update();
    }

    function guestDataForMerge() {
        function tag(row) { return Object.assign({}, row, { channel: "wholesale" }); }
        return {
            cart: readJson("wholesale_guest_cart", []).map(tag),
            wishlist: readJson("wholesale_guest_wishlist", []).map(tag)
        };
    }

    function clearMergedGuestData() {
        removeRaw.call(localStorage, "wholesale_guest_cart");
        removeRaw.call(localStorage, "wholesale_guest_wishlist");
    }

    window.PWChannel = {
        isWholesale: active,
        url: url,
        quantityFor: quantityFor,
        addedMessage: addedMessage,
        cardPrice: cardPrice,
        quantityHtml: quantityHtml,
        noteHtml: noteHtml,
        paintProduct: paintProduct,
        guestDataForMerge: guestDataForMerge,
        clearMergedGuestData: clearMergedGuestData
    };
})();