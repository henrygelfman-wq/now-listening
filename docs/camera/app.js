import { saliency, suggest, Tracker, kind } from './finder.js';
import { openFramer } from './frame.js';
const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const v = $('v'), box = $('box');
const SHAPES = { '3:4': 3 / 4, '1:1': 1, '4:5': 4 / 5, '9:16': 9 / 16, '4:3': 4 / 3, '16:9': 16 / 9 };
const mem = (k, x) => { try { if (x === undefined) return localStorage['sight-' + k]; localStorage['sight-' + k] = x; } catch { } };
let shape = SHAPES[mem('shape')] ? mem('shape') : '3:4', back = true, stream = null, W = 0, H = 0, bw = 0, boxW = 0;
let view = { x: 0, y: 0, z: 1 }, aim = { ...view }, found = null, lock = null, busy = false, eyes = null;
const mk = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });

// ---------- hints ----------
let hintT; function hint(m, ms = 3500) { clearTimeout(hintT); if ($('hint').textContent !== m) $('hint').textContent = m; if (m && ms) hintT = setTimeout(() => $('hint').textContent = '', ms); }

// ---------- camera ----------
async function open() {
  stream?.getTracks().forEach(t => t.stop()); release();
  if (!navigator.mediaDevices?.getUserMedia) return fail('This browser has no camera access. Open this page in Safari.');
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: back ? 'environment' : 'user' }, width: { ideal: 3840 }, height: { ideal: 2160 } } });
  } catch (e) {
    return fail(e.name === 'NotAllowedError' ? 'Camera access is off. In iPhone Settings, open Apps, Safari, Camera and choose Ask or Allow. Then come back and try again.'
      : e.name === 'NotFoundError' ? "Couldn't find a camera on this device." : "The camera didn't start. Close other apps that use it and try again.");
  }
  $('flipper').className = back ? '' : 'm';
  v.srcObject = stream; await v.play().catch(() => { });
  $('start').hidden = true; $('snap').disabled = false; mem('ok', 1); size();
}
function fail(m) { $('msg').textContent = m; $('go').textContent = 'Try again'; $('start').hidden = false; }
function size() {
  if (!v.videoWidth) return;
  const a = SHAPES[shape], sw = $('stage').clientWidth, sh = $('stage').clientHeight, turned = W !== v.videoWidth || H !== v.videoHeight;
  W = v.videoWidth; H = v.videoHeight; bw = Math.min(W, H * a); boxW = Math.min(sw, sh * a);
  box.style.width = boxW + 'px'; box.style.height = boxW / a + 'px';
  v.style.width = W * boxW / bw + 'px'; v.style.height = H * boxW / bw + 'px';
  if (turned) { release(); view = { ...aim }; }
  aim = fit(aim); show();
}
v.onresize = size; v.onloadedmetadata = size; new ResizeObserver(size).observe($('stage'));
document.addEventListener('visibilitychange', () => { if (!document.hidden && stream) { if (stream.getVideoTracks()[0].readyState !== 'live') open(); else v.play().catch(() => { }); } });
const fit = c => { const w = bw / c.z, h = w / SHAPES[shape]; return { z: c.z, x: clamp(c.x, w / 2, W - w / 2), y: clamp(c.y, h / 2, H - h / 2) }; };
function show() {
  const k = boxW / bw; v.style.transform = `translate(${boxW / 2 - view.x * k * view.z}px,${boxW / SHAPES[shape] / 2 - view.y * k * view.z}px) scale(${view.z})`;
  $('wide').textContent = view.z.toFixed(1) + '× · Reset'; $('wide').hidden = !lock && view.z < 1.03;
}
function release() {
  found = lock = null; aim = { x: W / 2, y: H / 2, z: 1 }; $('picks').replaceChildren(); box.classList.remove('lock');
}
$('wide').onclick = () => { release(); hint(''); };

// ---------- frame loop ----------
const small = mk(1, 1), sg = small.getContext('2d', { willReadFrequently: true });
function grey() {
  const k = 176 / Math.max(W, H), w = Math.round(W * k), h = Math.round(H * k); if (small.width !== w || small.height !== h) { small.width = w; small.height = h; }
  sg.drawImage(v, 0, 0, w, h); const d = sg.getImageData(0, 0, w, h).data, g = new Uint8Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
  return { g, w, h, k };
}
let seen = -1, away = 0;
function loop() {
  requestAnimationFrame(loop); if (!bw || v.readyState < 2) return;
  if (lock && v.currentTime !== seen) {
    seen = v.currentTime; const f = grey(), c = lock.crop, s = { x: c.x * f.k, y: c.y * f.k, w: c.w * f.k, h: c.h * f.k };
    if (!lock.t.step(f.g, s)) { release(); hint('The view changed. Tap Find best shot again.'); }
    else {
      const want = { x: c.x + c.w / 2 + lock.t.dx / f.k, y: c.y + c.h / 2 + lock.t.dy / f.k, z: c.z }; aim = fit(want);
      const ex = (want.x - aim.x) / c.w, ey = (want.y - aim.y) / c.h; // drifted past the edge of what the camera sees
      if (Math.max(Math.abs(ex), Math.abs(ey)) > .06) { away = 1; const l = back ? ex < 0 : ex > 0; hint(Math.abs(ex) > Math.abs(ey) ? (l ? '← Turn a little left' : 'Turn a little right →') : ey < 0 ? '↑ Tilt up a little' : '↓ Tilt down a little', 0); }
      else if (away) { away = 0; hint('Got it. Take the shot.'); }
    }
  }
  const e = lock && Math.abs(view.z / aim.z - 1) < .02 ? .45 : .16;
  view.x += (aim.x - view.x) * e; view.y += (aim.y - view.y) * e; view.z += (aim.z - view.z) * e; view = fit(view); show();
}

// ---------- finding the shot ----------
async function wake() {
  try {
    const { FilesetResolver, ObjectDetector, FaceDetector } = await import('./vendor/vision_bundle.mjs');
    const at = p => new URL('vendor/' + p, import.meta.url).href;
    const files = { wasmLoaderPath: at('vision_wasm_internal.js'), wasmBinaryPath: at('vision_wasm_internal.wasm') };
    const o = p => ({ baseOptions: { modelAssetPath: at(p), delegate: 'CPU' }, runningMode: 'IMAGE' });
    const things = await ObjectDetector.createFromOptions(files, { ...o('det.tflite'), scoreThreshold: .32, maxResults: 12 });
    const faces = await FaceDetector.createFromOptions(files, { ...o('face.tflite'), minDetectionConfidence: .5 });
    const c = mk(64, 64); c.getContext('2d').fillRect(0, 0, 64, 64); things.detect(c); faces.detect(c);
    eyes = { things, faces };
  } catch (e) { console.warn('Shot finder is running without subject detection', e); }
  $('find').disabled = false; $('find').textContent = 'Find best shot';
}
function subjects(c) { // everything in pixels of the sampled frame c
  if (!eyes) return [];
  const list = eyes.things.detect(c).detections.map(d => ({ name: d.categories[0].categoryName, score: d.categories[0].score, x: d.boundingBox.originX, y: d.boundingBox.originY, w: d.boundingBox.width, h: d.boundingBox.height }));
  const faceIn = (img, ox, oy, k) => eyes.faces.detect(img).detections.map(d => { const b = d.boundingBox; return { x: ox + (b.originX + b.width / 2) * k, y: oy + (b.originY + b.height * .4) * k, w: b.width * k, h: b.height * k }; });
  const loose = faceIn(c, 0, 0, 1);
  for (const s of list.filter(s => s.name === 'person').slice(0, 4)) {
    let i = loose.findIndex(f => f.x > s.x && f.x < s.x + s.w && f.y > s.y && f.y < s.y + s.h * .6);
    if (i >= 0) { s.face = loose.splice(i, 1)[0]; continue; }
    const side = Math.min(s.w * 1.3, s.h * .6), p = mk(192, 192), ox = s.x + s.w / 2 - side / 2, oy = s.y - side * .1; // look closer at a small figure
    p.getContext('2d').drawImage(c, ox, oy, side, side, 0, 0, 192, 192); s.face = faceIn(p, ox, oy, side / 192)[0];
  }
  for (const f of loose) list.push({ name: 'person', score: .7, face: f, x: f.x - f.w * .9, y: f.y - f.h, w: f.w * 1.8, h: f.h * 2.4 }); // face with no body found
  return list;
}
const pause = ms => new Promise(r => setTimeout(r, ms));
$('find').onclick = async () => {
  if (busy || !bw) return; busy = true; release(); $('find').disabled = true; $('find').textContent = 'Looking…'; $('scan').hidden = false; hint('Hold still', 0);
  try {
    let shot, sub; await pause(450);
    for (let i = 0; i < 3; i++) { // try a few frames if the first shows no clear subject
      const k = Math.min(1, 960 / Math.max(W, H)), c = mk(W * k, H * k), f = grey(); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      await pause(30); sub = subjects(c).map(s => ({ ...s, x: s.x / k, y: s.y / k, w: s.w / k, h: s.h / k, face: s.face && { x: s.face.x / k, y: s.face.y / k } })); shot = { c, f, k };
      if (sub.some(s => s.name === 'person' || s.score > .45)) break; await pause(150);
    }
    const kk = 120 / Math.max(W, H), t = mk(W * kk, H * kk), g = t.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(shot.c, 0, 0, t.width, t.height);
    const sal = saliency(g.getImageData(0, 0, t.width, t.height)), { picks, main } = suggest(sal, sub, W, H, SHAPES[shape]);
    found = { ...shot, picks }; const a = SHAPES[shape];
    $('picks').replaceChildren(...picks.map((p, i) => {
      const n = mk(168 * a, 168), b = document.createElement('button'); n.getContext('2d').drawImage(shot.c, p.x * shot.k, p.y * shot.k, p.w * shot.k, p.h * shot.k, 0, 0, n.width, n.height);
      n.style.width = 84 * a + 'px'; if (!back) n.style.transform = 'scaleX(-1)'; b.append(n); b.setAttribute('aria-label', `Shot ${i + 1}: ${p.why}`); b.onclick = () => choose(i); return b;
    }));
    choose(0);
    const m = main[0], e = .012; let tip = '';
    if (sal.light < 38) tip = "It's dark here. More light will help.";
    else if (m && m.w < W * .9) { const l = m.x < W * e, r = m.x + m.w > W * (1 - e); if (l !== r) tip = `Turn ${l === back ? 'left' : 'right'} to fit all of the ${kind(m.name)}, then try again`; }
    if (tip) hint(tip, 5000);
  } catch (e) { console.error(e); hint("Couldn't read that view. Try again."); }
  busy = false; $('scan').hidden = true; $('find').disabled = false; $('find').textContent = found ? 'Find again' : 'Find best shot';
};
function choose(i) {
  const p = found?.picks[i]; if (!p) return; const { f } = found, old = lock?.t;
  lock = { crop: p, t: new Tracker(f.g, f.w, f.h, { x: p.x * f.k, y: p.y * f.k, w: p.w * f.k, h: p.h * f.k }) };
  if (old) { lock.t.dx = old.dx; lock.t.dy = old.dy; }
  aim = fit({ x: p.x + p.w / 2, y: p.y + p.h / 2, z: p.z }); box.classList.add('lock'); away = 0; hint(p.why, 4000);
  [...$('picks').children].forEach((b, j) => b.setAttribute('aria-pressed', i === j));
}

// ---------- pinch and drag by hand ----------
const pts = new Map();
box.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; pts.set(e.pointerId, [e.clientX, e.clientY]); });
addEventListener('pointermove', e => {
  const q = pts.get(e.pointerId); if (!q || !bw) return; const gap = () => { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; };
  const n = pts.size, g0 = n > 1 ? gap() : 1, dx = e.clientX - q[0], dy = e.clientY - q[1]; if (n < 2 && view.z < 1.03 && !lock) return;
  if (n < 2 && !q[2] && Math.hypot(dx, dy) < 8) return; q[2] = 1;
  q[0] = e.clientX; q[1] = e.clientY; if (lock) { const now = { ...view }; release(); aim = now; }
  const k = boxW / bw * view.z; aim = fit({ z: n > 1 ? clamp(aim.z * gap() / g0, 1, 5) : aim.z, x: aim.x - (back ? 1 : -1) * dx / k / n, y: aim.y - dy / k / n }); view = { ...aim }; show();
});
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => pts.delete(e.pointerId));
document.addEventListener('gesturestart', e => e.preventDefault());

// ---------- buttons ----------
$('go').onclick = open;
$('turn').onclick = () => { back = !back; open(); };
$('shape').textContent = shape;
$('shape').onclick = () => { const k = Object.keys(SHAPES); shape = k[(k.indexOf(shape) + 1) % k.length]; $('shape').textContent = shape; mem('shape', shape); release(); size(); };
$('grid').onclick = () => { const on = $('lines').hidden; $('lines').hidden = !on; $('grid').setAttribute('aria-pressed', on); };

// ---------- taking and keeping shots ----------
const db = new Promise(r => { try { const q = indexedDB.open('sightline', 1); q.onupgradeneeded = () => q.result.createObjectStore('shots'); q.onsuccess = () => r(q.result); q.onerror = () => r(null); } catch { r(null); } });
const store = async (mode, fn) => { const d = await db; if (d) return new Promise(r => { try { const x = d.transaction('shots', mode), q = fn(x.objectStore('shots')); x.oncomplete = () => r(q.result); x.onerror = x.onabort = () => r(undefined); } catch { r(undefined); } }); };
let shots = []; // {id, file, url}
const wrap = (id, kept) => { const blob = kept.blob || kept, z = kept.z; // early shots were kept without their zoom
  const file = new File([blob], `sightline-${id}.jpg`, { type: 'image/jpeg' }); return { id, z, file, url: URL.createObjectURL(file) }; };
function badge() { const s = shots.at(-1); $('roll').style.backgroundImage = s ? `url(${s.url})` : ''; $('count').hidden = !s; $('count').textContent = shots.length; }
$('snap').onclick = async () => {
  if (!bw || v.readyState < 2) return;
  const w = bw / view.z, h = w / SHAPES[shape], c = mk(w, h); c.getContext('2d').drawImage(v, view.x - w / 2, view.y - h / 2, w, h, 0, 0, c.width, c.height);
  $('flash').className = 'on'; setTimeout(() => $('flash').className = '', 60);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .95)); if (!blob) return hint("That shot didn't save. Try again.");
  const kept = { blob, z: bw / w }, s = wrap(Date.now(), kept); shots.push(s); badge();
  const ok = await store('readwrite', t => t.put(kept, s.id)); offer(s); hint(ok ? 'Got it. Tap the thumbnail to save to Photos.' : 'Storage is full. Save this one to Photos before you close.');
  navigator.storage?.persist?.().catch(() => { });
};
// A shortcut to framing, shown for a few seconds after each shot
const quick = Object.assign(document.createElement('button'), { id: 'quick', textContent: 'Frame this shot', hidden: true }); box.append(quick); let quickT;
const framing = s => openFramer(s, share).catch(() => hint("Couldn't open that shot for framing."));
function offer(s) { quick.hidden = false; quick.onclick = () => { quick.hidden = true; framing(s); }; clearTimeout(quickT); quickT = setTimeout(() => quick.hidden = true, 7000); }
const frameBtn = Object.assign(document.createElement('button'), { id: 'frame', textContent: 'Frame it', className: 'go', onclick: () => framing(shots[cur()]) }); $('save1').after(frameBtn);
$('save1').textContent = 'Save'; $('saveall').style.cssText = 'background:var(--key);color:inherit';
async function share(file) {
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return 'Your original shot is still here too.'; } catch (e) { return e.name === 'AbortError' ? '' : "Sharing didn't open. Tap Save framed again."; } }
  const url = URL.createObjectURL(file); Object.assign(document.createElement('a'), { href: url, download: file.name }).click(); setTimeout(() => URL.revokeObjectURL(url), 60000); return 'Downloaded.';
}
const cur = () => clamp(Math.round($('reel').scrollLeft / ($('reel').clientWidth || 1)), 0, shots.length - 1);
const where = () => $('pos').textContent = shots.length ? `${cur() + 1} of ${shots.length}` : '';
function reel(i) { $('reel').replaceChildren(...shots.map((s, n) => Object.assign(new Image(), { src: s.url, alt: `Shot ${n + 1}` }))); $('reel').scrollLeft = i * $('reel').clientWidth; $('saveall').hidden = shots.length < 2; $('saveall').textContent = `Save all ${shots.length}`; where(); }
$('reel').onscroll = where;
$('roll').onclick = () => { if (!shots.length) return hint('Your shots will show up here.'); armed = false; $('del').textContent = 'Delete'; $('album').showModal(); reel(shots.length - 1); };
$('close').onclick = () => $('album').close();
let armed = false;
$('del').onclick = () => {
  if (!armed) { armed = true; $('del').textContent = 'Really delete?'; setTimeout(() => { armed = false; $('del').textContent = 'Delete'; }, 3000); return; }
  armed = false; $('del').textContent = 'Delete'; const i = cur(), [s] = shots.splice(i, 1); store('readwrite', t => t.delete(s.id)); URL.revokeObjectURL(s.url); badge(); shots.length ? reel(Math.max(0, i - 1)) : $('album').close();
};
async function save(list) {
  const files = list.map(s => s.file);
  if (navigator.canShare?.({ files })) { try { await navigator.share({ files }); $('amsg').textContent = 'Once they are in Photos, you can delete them here.'; } catch (e) { if (e.name !== 'AbortError') $('amsg').textContent = "Sharing didn't open. Press and hold the photo, then choose Save to Photos."; } return; }
  for (const s of list) { Object.assign(document.createElement('a'), { href: s.url, download: s.file.name }).click(); await pause(250); }
}
$('save1').onclick = () => save([shots[cur()]]); $('saveall').onclick = () => save(shots);

// ---------- start ----------
requestAnimationFrame(loop); wake();
if (mem('ok')) open();
(async () => { const keys = await store('readonly', t => t.getAllKeys()) || [], old = []; for (const k of keys) { const b = await store('readonly', t => t.get(k)); if (b) old.push(wrap(k, b)); } shots = [...old.filter(o => !shots.some(s => s.id === o.id)), ...shots]; badge(); })();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
