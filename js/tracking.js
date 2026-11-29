// tracking.js — captures marketing attribution and persists it for checkout
(function () {
  const STORAGE_KEY = "pwbd_attribution";
  const MAX_AGE_DAYS = 30;

  function getParam(name) {
    return new URLSearchParams(window.location.search).get(name);
  }

  function readAttribution() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      const ageDays = (Date.now() - data.saved_at) / (1000 * 60 * 60 * 24);
      if (ageDays > MAX_AGE_DAYS) {
        localStorage.removeItem(STORAGE_KEY);
        return null;
      }
      return data;
    } catch (e) {
      return null;
    }
  }

  function saveAttribution() {
    const utm_source = getParam("utm_source");
    const utm_medium = getParam("utm_medium");
    const utm_campaign = getParam("utm_campaign");
    const fbclid = getParam("fbclid");
    const ttclid = getParam("ttclid");
    const gclid = getParam("gclid");
    const clickId = fbclid || ttclid || gclid || null;

    if (utm_source || clickId) {
      const data = {
        utm_source: utm_source || null,
        utm_medium: utm_medium || null,
        utm_campaign: utm_campaign || null,
        click_id: clickId,
        referrer: document.referrer || "direct",
        landing_url: window.location.pathname,
        saved_at: Date.now(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      return;
    }

    if (!readAttribution()) {
      const data = {
        utm_source: null,
        utm_medium: null,
        utm_campaign: null,
        click_id: null,
        referrer: document.referrer || "direct",
        landing_url: window.location.pathname,
        saved_at: Date.now(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    }
  }

  saveAttribution();

  window.getAttributionData = function () {
    const data = readAttribution() || {};
    return {
      utm_source: data.utm_source || null,
      utm_medium: data.utm_medium || null,
      utm_campaign: data.utm_campaign || null,
      click_id: data.click_id || null,
      referrer: data.referrer || null,
      landing_url: data.landing_url || null,
    };
  };
})();

(function () {
  var VISITOR_KEY = "pwbd_visitor_id";
  var lastAttempt = "";

  function uuidv4() {
      if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
      return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
          var r = (Math.random() * 16) | 0;
          var v = c === "x" ? r : (r & 0x3) | 0x8;
          return v.toString(16);
      });
  }

  function apiBase() {
      return (window.ENV && window.ENV.API_BASE_URL) || window.API_BASE || "";
  }

  function cleanProducts(products) {
      return (products || []).map(function (p) {
          var id = p.id || p.product_id;
          if (!id) return null;
          var line = { id: id, quantity: Number(p.quantity) || 1 };
          if (p.variant_id) line.variant_id = p.variant_id;
          return line;
      }).filter(Boolean);
  }

  window.getVisitorId = function () {
      try {
          var id = localStorage.getItem(VISITOR_KEY);
          if (!id) {
              id = uuidv4();
              localStorage.setItem(VISITOR_KEY, id);
          }
          return id;
      } catch (e) {
          return null;
      }
  };

  window.buildOtpContext = function (customer, products) {
      customer = customer || {};
      var attribution = typeof window.getAttributionData === "function" ? window.getAttributionData() : {};
      var landing = window.__CURRENT_LANDING_CODE__ || null;
      return {
          visitor_id: window.getVisitorId(),
          name: customer.name || "",
          address: customer.address || "",
          district: customer.district || "",
          products: cleanProducts(products),
          source: landing ? "landing" : "checkout",
          landing_page_code: landing,
          page_url: window.location.href,
          utm_source: attribution.utm_source || null,
          utm_medium: attribution.utm_medium || null,
          utm_campaign: attribution.utm_campaign || null,
      };
  };

  window.saveOrderAttempt = function (customer, products) {
      customer = customer || {};
      var phone = String(customer.phone || "").replace(/\s+/g, "");
      if (!/^(?:\+88)?01\d{9}$/.test(phone)) return;

      var context = window.buildOtpContext(customer, products);
      if (!context.products.length) return;

      var body = JSON.stringify({
          customer: { name: context.name, phone: phone, address: context.address, district: context.district },
          products: context.products,
          source: context.source,
          landing_page_code: context.landing_page_code,
          page_url: context.page_url,
          utm_source: context.utm_source,
          utm_medium: context.utm_medium,
          utm_campaign: context.utm_campaign,
      });
      if (body === lastAttempt) return;
      lastAttempt = body;

      fetch(apiBase() + "/site/api/order-attempt/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: body,
          keepalive: true,
      }).catch(function () { lastAttempt = ""; });
  };

  window.bindOrderAttempt = function (fieldIds, collect, watchSelector) {
      var timer = null;

      function schedule() {
          clearTimeout(timer);
          timer = setTimeout(function () {
              var data = collect();
              if (data) window.saveOrderAttempt(data.customer, data.products);
          }, 600);
      }

      ["focusout", "change"].forEach(function (eventName) {
          document.addEventListener(eventName, function (e) {
              if (e.target && fieldIds.indexOf(e.target.id) !== -1) schedule();
          });
      });

      var watched = watchSelector ? document.querySelector(watchSelector) : null;
      if (watched && window.MutationObserver) {
          new MutationObserver(schedule).observe(watched, { childList: true, subtree: true, characterData: true });
      }
  };
})();
