// Keeps the game playable offline. Fresh files win when online; bump V to drop old caches.
const V = 'whitefall-10', FILES = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'js/main.js', 'js/util.js', 'js/levels.js', 'js/course.js', 'js/physics.js', 'js/shade.js', 'js/world.js', 'js/rider.js', 'js/wardrobe.js', 'js/anatomy.js', 'js/creatures.js', 'js/menu.js', 'js/skis.js', 'js/audio.js', 'js/replay.js', 'js/bots.js', 'js/modes.js', 'js/builder.js', 'js/tour.js', 'js/bigair.js', 'js/venue.js', 'js/lobby.js', 'lib/three.module.min.js', 'assets/peaks_h.png', 'assets/peaks_n.webp', 'assets/icon.png', 'assets/share.jpg', 'assets/fonts/overpass-latin-500-normal.woff2', 'assets/fonts/overpass-latin-600-normal.woff2', 'assets/fonts/overpass-latin-900-normal.woff2', 'assets/fonts/covered-by-your-grace-latin-400-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('whitefall-') && n !== V).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(V).then(c => c.put(e.request, k))); } return r; }).catch(() => caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || Response.error())));
});
