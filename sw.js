/* TCKR service worker — PWA shell.
   HTML: network-first (offline fallback). Same-origin static files: stale-while-revalidate.
   Never cached: /api/*, /admin/*, auth pages, and any cross-origin request (exchange APIs, websockets). */
const VERSION = 'tckr-20261207r';
const SHELL = ['/', '/offline.html', '/logo.svg', '/favicon.svg', '/icon-192.png', '/icon-512.png', '/fonts/inter.css', '/site.webmanifest'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).catch(() => {}));
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (/^\/(api|admin)\//.test(url.pathname) || url.pathname === '/auth.html' || url.pathname === '/sw.js') return;
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const r = await fetch(req);
        if (r.ok && url.pathname === '/') (await caches.open(VERSION)).put('/', r.clone());
        return r;
      } catch (_) {
        return (await caches.match('/')) || (await caches.match('/offline.html'));
      }
    })());
    return;
  }
  if (/\.(js|css|woff2|svg|png|ico|webmanifest)$/.test(url.pathname)) {
    e.respondWith((async () => {
      const c = await caches.open(VERSION), hit = await c.match(req);
      const net = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    })());
  }
});
