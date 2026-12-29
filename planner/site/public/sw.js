// Lets the planner open with no connection. Saved data is handled by sync.js, never here.
const C = 'planner-4', LOOKS = ['aurora', 'violet', 'ice', 'ember'];
const FILES = ['/', '/style.css', '/masks.css', '/fonts/figtree.woff2', '/sync.js', '/data.js', '/sky.js', '/app.js', '/manifest.webmanifest', '/icons/192.png', '/img/land.jpg', '/img/front.webp', '/img/back.webp', '/img/front-lit.webp', '/img/back-lit.webp', ...LOOKS.map(l => `/img/${l}.jpg`), '/film', ...['film.css', 'film.js', 'engine.js', 'sim.js', 'plays.js', 'three.module.min.js'].map(f => '/filmroom/' + f)], PAGES = ['/', '/film'];
const good = r => r && r.ok && !r.redirected && r.type === 'basic', page = r => good(r) && r.headers.get('x-planner') === '1';
self.addEventListener('install', e => e.waitUntil((async () => { const c = await caches.open(C); await Promise.all(FILES.map(async f => { const r = await fetch(f, { cache: 'reload' }); if (PAGES.includes(f) ? page(r) : good(r)) await c.put(f, r); })); self.skipWaiting(); })()));
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== C) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url); if (q.method !== 'GET' || u.origin !== location.origin || !FILES.includes(u.pathname)) return;
  e.respondWith((async () => {
    const c = await caches.open(C), old = await c.match(u.pathname);
    if (old && /^\/(img|fonts|icons)\/|three\.module/.test(u.pathname)) return old;
    const net = fetch(q).then(r => { if (PAGES.includes(u.pathname) ? page(r) : good(r)) c.put(u.pathname, r.clone()); return r; });
    if (!old) return net; net.catch(() => { });
    try { const r = await Promise.race([net, new Promise(k => setTimeout(k, 3500))]); return r && r.status < 500 ? r : old; } catch { return old; }
  })());
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(w => w[0] ? w[0].focus() : self.clients.openWindow('/'))); });
