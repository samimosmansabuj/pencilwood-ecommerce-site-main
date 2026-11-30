/**
 * Pencilwood Service Worker - KILL SWITCH
 * All clean URLs (/product/:slug, /campaign/:slug, /lan/..., /cart ...) are now handled
 * by the server (.htaccess). Old cached service workers were answering /campaign/:slug
 * with a 404 on some browsers, so this version removes itself and clears its caches.
 * There is intentionally NO fetch handler: every request goes straight to the server.
 */
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    } catch (e) {}
    try { await self.registration.unregister(); } catch (e) {}
    try {
      const clients = await self.clients.matchAll({ type: 'window' });
      clients.forEach((c) => c.navigate(c.url));
    } catch (e) {}
  })());
});