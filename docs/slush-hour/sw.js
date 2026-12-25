// Keeps this folder separate from any other app on the same address, and lets the game open offline.
const NAME = 'slush-hour-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(NAME).then(c => fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.status === 200) c.put(e.request, r.clone()); return r; }).catch(() => c.match(e.request, { ignoreSearch: true }).then(h => h || Response.error()))));
});
