// App files: newest from the network, or the saved copy when offline or slow. Detection files never change, so the saved copy wins.
const NAME = 'sightline-1', FILES = ['./', 'style.css', 'app.js', 'finder.js', 'frame.js', 'develop.js', 'stack.js', 'glare.js', 'edit.js', 'ai-worker.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];
const BIG = ['vision_bundle.mjs', 'vision_wasm_internal.js', 'vision_wasm_internal.wasm', 'det.tflite', 'face.tflite', 'touch.tflite'].map(f => 'vendor/' + f);
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => Promise.all([c.addAll(FILES), ...BIG.map(async f => await c.match(f) || c.add(f))])).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('sightline-') && k !== NAME).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(NAME).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    if (hit && u.pathname.includes('/vendor/')) return hit;
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!hit) return net;
    return Promise.race([net.catch(() => hit), new Promise(r => setTimeout(r, 2500, hit))]);
  }));
});
