import { saliency, suggest, Tracker, Motion, sort } from './finder.js';
import { LOOKS, measure, pickLook, isDark, crispness, develop } from './develop.js';
import { Stack } from './stack.js';
import { clearGlass, clearHaze, veil } from './glare.js';
import { DIALS, touched, tweak, cutOut, blurBehind, ai } from './edit.js';
import { openFramer } from './frame.js';
const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const v = $('v'), box = $('box');
const mk = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const SHAPES = { '3:4': 3 / 4, '1:1': 1, '4:5': 4 / 5, '9:16': 9 / 16, '4:3': 4 / 3, '16:9': 16 / 9 };
const mem = (k, x) => { try { if (x === undefined) return localStorage['sight-' + k]; localStorage['sight-' + k] = x; } catch { } };
const ring = Object.assign(document.createElement('div'), { id: 'ring', hidden: true, innerHTML: '<svg viewBox="0 0 24 24"><path d="M4 12h15M13 6l6 6-6 6"/></svg>' }); $('flipper').append(ring);
let track = null, caps = {}, hw = 1, base = 1, settled = Promise.resolve(); // hw: how far the camera's own zoom is in
const lookTag = Object.assign(document.createElement('div'), { id: 'look', hidden: true }), still = Object.assign(mk(1, 1), { id: 'still', hidden: true }); box.append(lookTag); $('flipper').append(still);
const SHUT = { auto: 'Auto', window: 'Window', trails: 'Trails', freeze: 'Freeze' }; let shut = SHUT[mem('shut')] ? mem('shut') : 'auto';
let shape = SHAPES[mem('shape')] ? mem('shape') : '3:4', back = true, stream = null, W = 0, H = 0, bw = 0, boxW = 0;
let view = { x: 0, y: 0, z: 1 }, aim = { ...view }, motion = null, guide = null, lock = null, busy = false, eyes = null;

// ---------- hints ----------
let hintT; function hint(m, ms = 3500) { clearTimeout(hintT); if ($('hint').textContent !== m) $('hint').textContent = m; if (m && ms) hintT = setTimeout(() => $('hint').textContent = '', ms); }

// ---------- camera ----------
let wants = {}; const tune = async o => { Object.assign(wants, o); try { await track.applyConstraints({ advanced: [{ ...wants }] }); } catch { } }; // each request replaces the last, so send all settings together
const dim = on => { const c = caps.exposureCompensation; if (c && (on || wants.exposureCompensation)) tune({ exposureCompensation: on ? Math.max(c.min, -.7) : 0 }); }; // protects lights at night, where the browser allows it
// The iPhone's combined camera changes lens by itself as it zooms, so far things stay sharp. The plain one can only enlarge.
async function better() { try { const all = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); for (const m of [/triple/i, /dual wide/i, /dual/i]) { const d = all.find(d => m.test(d.label) && !/front/i.test(d.label)); if (d) return d; } } catch { } return null; }
const ask = more => navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 3840 }, height: { ideal: 2160 }, frameRate: { ideal: 30 }, ...more } });
async function open() {
  stream?.getTracks().forEach(t => t.stop()); release();
  if (!navigator.mediaDevices?.getUserMedia) return fail('This browser has no camera access. Open this page in Safari.');
  try {
    stream = await ask({ facingMode: { ideal: back ? 'environment' : 'user' } });
    const d = back && await better(), now = stream.getVideoTracks()[0]; if (d && d.label !== now.label && d.deviceId !== now.getSettings?.().deviceId) { stream.getTracks().forEach(t => t.stop()); stream = await ask({ deviceId: { exact: d.deviceId } }).catch(() => ask({ facingMode: { ideal: 'environment' } })); }
  } catch (e) {
    return fail(e.name === 'NotAllowedError' ? 'Camera access is off. In iPhone Settings, open Apps, Safari, Camera and choose Ask or Allow. Then come back and try again.'
      : e.name === 'NotFoundError' ? "Couldn't find a camera on this device." : "The camera didn't start. Close other apps that use it and try again.");
  }
  track = stream.getVideoTracks()[0]; caps = track.getCapabilities?.() || {}; hw = 1; base = caps.zoom?.min <= 1 && caps.zoom.max >= 1 ? 1 : track.getSettings?.().zoom || 1; settled = Promise.resolve();
  const auto = {}; for (const k of ['focusMode', 'exposureMode', 'whiteBalanceMode']) if (caps[k]?.includes?.('continuous')) auto[k] = 'continuous';
  if (caps.zoom && base === 1) auto.zoom = 1; wants = auto; if (Object.keys(auto).length) tune({}); chips();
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
  const total = view.z * hw * base, plain = !lock && !guide && view.z * hw < (glassy() ? 1.13 : 1.03); $('wide').textContent = total.toFixed(1) + '× · Reset'; $('wide').hidden = plain; lenses.hidden = !plain || lenses.children.length < 2;
}
function release() {
  motion = guide = lock = null; ring.hidden = still.hidden = lookTag.hidden = true; v.style.filter = ''; dim(false); if (hw !== 1) { hw = 1; settled = lens(1); } aim = { x: W / 2, y: H / 2, z: glassy() ? 1.1 : 1 }; box.classList.remove('lock');
}
const glassy = () => shut === 'window'; // needs a spare margin to slide in
const lenses = Object.assign(document.createElement('div'), { id: 'lenses', hidden: true }); box.append(lenses);
function chips() {
  const z = caps.zoom; lenses.replaceChildren(...(z ? [.5, 1, 2, 4, 8].filter(n => n >= z.min - .01 && n <= z.max + .01) : []).map(n => Object.assign(document.createElement('button'), { textContent: (n < 1 ? '.5' : n) + '×', ariaPressed: String(Math.abs(n - base) < .05), onclick: () => { if (busy) return; release(); base = n; settled = lens(1); chips(); } })));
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
let seen = -1, away = 0, pale = 0, paleAt = 0;
function loop() {
  requestAnimationFrame(loop); if (!bw || v.readyState < 2) return;
  if ((lock || motion) && v.currentTime !== seen) {
    seen = v.currentTime; const f = grey();
    if (motion && !motion.follow(f.g)) { // moved too fast: anything seen before can't be found again
      if (guide) { release(); here(); } else { motion = new Motion(f.g, f.w, f.h); seenShots = []; hint('A little slower', 0); }
    } else if (guide) steer(f);
    else if (lock && !lock.busy) keep(f);
  }
  if (!lock && !motion && !busy && pale < 99 && shut === 'auto' && performance.now() - paleAt > 700) { paleAt = performance.now(); grey(); pale = veil(sg.getImageData(0, 0, small.width, small.height)).hazy ? pale + 1 : 0; if (pale > 3) { pale = 99; hint('Shooting through glass? Tap Auto to switch to Window', 6000); } }
  const e = lock && Math.abs(view.z / aim.z - 1) < .02 ? .45 : .16;
  view.x += (aim.x - view.x) * e; view.y += (aim.y - view.y) * e; view.z += (aim.z - view.z) * e; view = fit(view); show();
}

// Words for where to point the phone, given how far off the framing is
const way = (x, y) => { const l = back ? x < 0 : x > 0; return Math.abs(x) > Math.abs(y) ? (l ? '← Turn left' : 'Turn right →') : y < 0 ? '↑ Tilt up' : '↓ Tilt down'; };
function off(c, dx, dy) { const want = { x: c.x + c.w / 2 + dx, y: c.y + c.h / 2 + dy, z: c.z }, near = fit(want); return { want, near, x: (want.x - near.x) / c.w, y: (want.y - near.y) / c.h }; }
// The camera's own zoom keeps real detail, where enlarging the picture can't. It only zooms on the middle, so go as far as the shot allows.
async function lens(m) { await tune({ zoom: base * m }); await pause(350); }
async function tighten() { // in steps, so each closer view can be checked against the last, even from .5x to 8x
  const me = lock; me.tight = me.busy = true;
  for (let n = 0; n < 7; n++) {
    const f = grey(), c = me.crop; me.t.step(f.g, { x: c.x * f.k, y: c.y * f.k, w: c.w * f.k, h: c.h * f.k }); if (me.t.bad) break; const x = c.x + me.t.dx / f.k, y = c.y + me.t.dy / f.k, pad = .1;
    const reach = Math.min(W / 2 / Math.max(W / 2 - x + c.w * pad, x + c.w * (1 + pad) - W / 2), H / 2 / Math.max(H / 2 - y + c.h * pad, y + c.h * (1 + pad) - H / 2));
    const m = Math.min(1.8, reach, caps.zoom.max / base / hw, c.z * 1.05); if (m < 1.12) break;
    const was = mk(f.w, f.h); was.getContext('2d').drawImage(small, 0, 0);
    still.width = boxW * 2; still.height = boxW * 2 / SHAPES[shape]; const w = bw / view.z, h = w / SHAPES[shape]; still.getContext('2d').drawImage(v, view.x - w / 2, view.y - h / 2, w, h, 0, 0, still.width, still.height); still.hidden = false; // hides the jump
    await (settled = lens(hw * m)); if (lock !== me) return;
    // check that the view really is m times closer before relying on it
    const big = mk(f.w, f.h), g = big.getContext('2d'); g.drawImage(was, f.w / 2 * (1 - m), f.h / 2 * (1 - m), f.w * m, f.h * m); const d = g.getImageData(0, 0, f.w, f.h).data, ref = new Uint8Array(f.w * f.h);
    for (let i = 0; i < ref.length; i++) ref[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
    const nc = { ...c, x: W / 2 + (x - W / 2) * m, y: H / 2 + (y - H / 2) * m, w: c.w * m, h: c.h * m, z: c.z / m }, now = grey(), sm = { x: nc.x * f.k, y: nc.y * f.k, w: nc.w * f.k, h: nc.h * f.k };
    const t = new Tracker(ref, f.w, f.h, sm); t.reach = 24; t.step(now.g, sm);
    if (t.bad || t.dev < 4 || t.q >= .6) { await (settled = lens(hw)); break; }
    hw *= m; me.crop = nc; me.t = t; t.take(now.g, { ...sm, x: sm.x + t.dx, y: sm.y + t.dy }); aim = off(nc, t.dx / f.k, t.dy / f.k).near; view = { ...aim }; show(); still.hidden = true;
  }
  me.busy = false; if (lock === me) { show(); still.hidden = true; }
}
function keep(f) {
  const c = lock.crop;
  if (!lock.t.step(f.g, { x: c.x * f.k, y: c.y * f.k, w: c.w * f.k, h: c.h * f.k })) { const early = performance.now() - lock.at < 2000; release(); if (early) here(); else hint('The view changed. Tap Find best shot again.'); return; }
  const o = off(c, lock.t.dx / f.k, lock.t.dy / f.k); aim = o.near;
  const moved = Math.hypot(lock.t.dx - (lock.px ?? 1e9), lock.t.dy - lock.py); lock.px = lock.t.dx; lock.py = lock.t.dy;
  if (!lock.tight && caps.zoom?.max > base * 1.15 && performance.now() - lock.at > 600 && moved < 1.5) return tighten();
  if (Math.max(Math.abs(o.x), Math.abs(o.y)) > .06) { away = 1; hint(way(o.x, o.y) + ' a little', 0); } else if (away) { away = 0; hint(DONE, 0); }
}
function steer(f) { // bring the phone back to the best spot, then zoom in
  const o = off(guide.crop, (motion.dx - guide.dx) / f.k, (motion.dy - guide.dy) / f.k), c = guide.crop;
  if (c.z > 1.3 && caps.zoom?.max > base * 1.15 && performance.now() - guide.at < 8000) { // bring it near the middle, where the camera can truly zoom
    const m = Math.min(c.z * .85, caps.zoom.max / base), over = (d, room) => Math.sign(d) * Math.max(0, Math.abs(d) - Math.max(0, room));
    o.x = over(o.want.x - W / 2, W / 2 / m - c.w * .6) / c.w; o.y = over(o.want.y - H / 2, H / 2 / m - c.h * .6) / c.h;
  }
  const far = Math.max(Math.abs(o.x), Math.abs(o.y));
  if (far < .04) return lockOn(guide, motion.dx - guide.dx, motion.dy - guide.dy);
  if (performance.now() - guide.at > 15000) { release(); return here(); }
  const k = boxW / bw * view.z, h = boxW / SHAPES[shape], m = 44, x = (o.want.x - view.x) * k + boxW / 2, y = (o.want.y - view.y) * k + h / 2;
  ring.hidden = false; ring.style.transform = `translate(${clamp(x, m, boxW - m)}px,${clamp(y, m, h - m)}px)`; ring.firstChild.style.transform = `rotate(${Math.atan2(o.y, o.x)}rad)`;
  hint(way(o.x, o.y) + ' to the best shot', 0);
}

// ---------- finding the shot ----------
const DONE = 'This is the shot. Take it.'; let seenShots = [];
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
  for (const f of loose) if (!list.some(s => sort(s.name) === 'animal' && f.x > s.x && f.x < s.x + s.w && f.y > s.y && f.y < s.y + s.h)) list.push({ name: 'person', score: .7, face: f, x: f.x - f.w * .9, y: f.y - f.h, w: f.w * 1.8, h: f.h * 2.4 }); // face with no body found
  return list;
}
const pause = ms => new Promise(r => setTimeout(r, ms));
// Who the photo is really of: the most prominent person or animal that fills a fair part of it
function who(subs, c) {
  let best = null, top = .08;
  for (const s of subs) { const k = sort(s.name); if (k !== 'person' && k !== 'animal') continue; const a = Math.max(0, Math.min(c.x + c.w, s.x + s.w) - Math.max(c.x, s.x)) * Math.max(0, Math.min(c.y + c.h, s.y + s.h) - Math.max(c.y, s.y)) / (c.w * c.h); if (a * s.score > top) { top = a * s.score; best = k; } }
  return best;
}
function look(f, only) { // judge the current view, or frame one chosen subject
  const k = Math.min(1, 960 / Math.max(W, H)), c = mk(W * k, H * k); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
  const at = { dx: motion?.dx || 0, dy: motion?.dy || 0 };
  let found = subjects(c); const reachy = caps.zoom ? caps.zoom.max / base : 1, living = s => ['person', 'animal'].includes(sort(s.name));
  const closer = (x, y, m) => { // look again at part of the view, straight from the camera, so small far things can be recognised
    const w = c.width * m, h = c.height * m, X = clamp(x - w / 2, 0, c.width - w), Y = clamp(y - h / 2, 0, c.height - h), t = mk(c.width, c.height); t.getContext('2d').drawImage(v, X / k, Y / k, w / k, h / k, 0, 0, t.width, t.height);
    return subjects(t).map(s => ({ ...s, x: X + s.x * m, y: Y + s.y * m, w: s.w * m, h: s.h * m, face: s.face && { x: X + s.face.x * m, y: Y + s.face.y * m } }));
  };
  const by = (s, x, y) => Math.max(s.x - x, x - s.x - s.w, 0) / s.w + Math.max(s.y - y, y - s.y - s.h, 0) / s.h; // how far outside something a tap fell; a near miss still counts
  if (only) { const x = (only.x + (only.w || 0) / 2) * k, y = (only.y + (only.h || 0) / 2) * k; for (const m of [.45, .22]) { const more = closer(x, y, m).filter(s => by(s, x, y) < .3 && s.w < c.width * m * .95); if (more.length) { found = [...more, ...found]; break; } } }
  else if (reachy > 2.5 && !found.some(living)) found = [...found, ...closer(c.width / 2, c.height / 2, .5).filter(living)];
  let sub = found.map(s => ({ ...s, x: s.x / k, y: s.y / k, w: s.w / k, h: s.h / k, face: s.face && { x: s.face.x / k, y: s.face.y / k } }));
  if (only) { // a tap takes the thing under it, a drawn box is used as drawn
    const hit = !only.w && sub.filter(s => by(s, only.x, only.y) < .3).sort((a, b) => by(a, only.x, only.y) - by(b, only.x, only.y) || living(b) - living(a) || b.score - a.score)[0], d = bw * .16, o = only.w ? { name: 'thing', ...only } : hit || { name: 'thing', x: only.x - d / 2, y: only.y - d / 2, w: d, h: d };
    const like = only.w && sub.find(s => { const X = Math.max(0, Math.min(o.x + o.w, s.x + s.w) - Math.max(o.x, s.x)) * Math.max(0, Math.min(o.y + o.h, s.y + s.h) - Math.max(o.y, s.y)); return X > o.w * o.h * .6; }); sub = [{ ...o, name: o.name === 'thing' && like ? (sort(like.name) === 'person' ? 'thing' : like.name) : o.name, person: like && sort(like.name) === 'person', score: 1, chosen: true }];
  }
  const kk = 120 / Math.max(W, H), t = mk(W * kk, H * kk), g = t.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, t.width, t.height);
  const sal = saliency(g.getImageData(0, 0, t.width, t.height)), { picks, rate, main } = suggest(sal, sub, W, H, SHAPES[shape], 1, Math.min(reachy, 10 / base));
  const p = picks[0], q = mk(96, 96 / SHAPES[shape]), qg = q.getContext('2d'); qg.drawImage(c, p.x * k, p.y * k, p.w * k, p.h * k, 0, 0, q.width, q.height); const about = (sub[0]?.person ? 'person' : who(sub, p)) || (main[0] && sort(main[0].name)), qm = measure(qg.getImageData(0, 0, q.width, q.height)), style = pickLook(qm, about);
  let sharp = 0; for (let i = 1; i < f.g.length; i++) sharp += Math.abs(f.g[i] - f.g[i - 1]); c.width = 0;
  return { ...at, f, crop: picks[0], rate, light: sal.light, sharp, about, style, dark: isDark(qm) };
}
function lockOn(b, dx = 0, dy = 0) {
  const { f, crop: p } = b; motion = guide = null; ring.hidden = true;
  const t = new Tracker(f.g, f.w, f.h, { x: p.x * f.k, y: p.y * f.k, w: p.w * f.k, h: p.h * f.k }); t.dx = dx; t.dy = dy; t.reach = 18;
  lock = { crop: p, t, at: performance.now(), about: b.about, style: b.style }; v.style.filter = LOOKS[b.style].css; dim(b.dark); lookTag.textContent = b.style; lookTag.hidden = false; aim = off(p, dx / f.k, dy / f.k).near; box.classList.add('lock'); away = 0; hint(b.light < 38 ? "This is the shot, but it's dark. Hold very still." : DONE, 0);
}
function here() { try { lockOn(look(grey())); } catch (e) { console.error(e); hint("Couldn't read that view. Try again."); } } // best shot in the current view only
$('find').onclick = async () => {
  if (busy || !bw) return; busy = true; release(); $('find').disabled = true; $('find').textContent = 'Looking…'; $('scan').hidden = false; hint('Slowly move your phone around the scene', 0);
  try {
    await settled;
    const f0 = grey(), start = performance.now(), track = []; const me = motion = new Motion(f0.g, f0.w, f0.h); seenShots = [];
    for (; ;) {
      await pause(180); if (!motion) break; // cancelled
      const f = grey(); if (!motion.follow(f.g)) continue;
      const s = look(f); seenShots.push(s); track.push(s);
      const t = performance.now() - start, wide = Math.max(...track.map(a => Math.max(Math.abs(a.dx) / f.w, Math.abs(a.dy) / f.h)));
      const past = track.filter(a => (a.t ??= t) < t - 700).at(-1), still = past && Math.hypot(past.dx - s.dx, past.dy - s.dy) < f.w * .03;
      if (t > 7000 || (t > 2400 && (wide < .06 || still) && motion === me) || (t > 4000 && still)) break;
    }
    if (motion && seenShots.length) {
      const top = Math.max(...seenShots.map(s => s.sharp)), score = s => s.rate - 1.5 * (1 - s.sharp / top); // blurred views lose
      const b = seenShots.reduce((a, s) => score(s) > score(a) ? s : a); seenShots = [];
      guide = { ...b, at: performance.now() }; steer(grey());
    } else if (motion) { release(); here(); }
  } catch (e) { console.error(e); release(); hint("Couldn't read that view. Try again."); }
  busy = false; $('scan').hidden = true; $('find').disabled = false; $('find').textContent = lock || guide ? 'Find again' : 'Find best shot';
};

// ---------- choosing a subject: tap it, or draw a box around it ----------
const mark = Object.assign(document.createElement('div'), { id: 'mark', hidden: true }); box.append(mark);
function spot(x, y) { const b = box.getBoundingClientRect(), k = boxW / bw * view.z; let X = x - b.left; if (!back) X = b.width - X; return { x: view.x + (X - b.width / 2) / k, y: view.y + (y - b.top - b.height / 2) / k }; }
function choose(a, b) {
  if (!bw || busy || lock || guide) return; const p = spot(...a), q = b && spot(...b), only = q ? { x: Math.min(p.x, q.x), y: Math.min(p.y, q.y), w: Math.abs(p.x - q.x), h: Math.abs(p.y - q.y) } : p;
  try { aim = { x: W / 2, y: H / 2, z: glassy() ? 1.1 : 1 }; const f = grey(); motion = new Motion(f.g, f.w, f.h); guide = { ...look(f, only), at: performance.now() }; $('find').textContent = 'Find again'; steer(f); } catch (e) { console.error(e); release(); hint("Couldn't read that view. Try again."); }
}
function draw(a, b) { const r = box.getBoundingClientRect(); mark.hidden = false; mark.style.cssText = `left:${Math.min(a[0], b[0]) - r.left}px;top:${Math.min(a[1], b[1]) - r.top}px;width:${Math.abs(a[0] - b[0])}px;height:${Math.abs(a[1] - b[1])}px`; }

// ---------- pinch and drag by hand ----------
const pts = new Map(); let from = null, drawn = null;
box.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; pts.set(e.pointerId, [e.clientX, e.clientY]); from = pts.size === 1 ? [e.clientX, e.clientY] : null; drawn = null; mark.hidden = true; });
addEventListener('pointermove', e => {
  const q = pts.get(e.pointerId); if (!q || !bw || busy || guide) return; const gap = () => { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; };
  const n = pts.size, g0 = n > 1 ? gap() : 1, dx = e.clientX - q[0], dy = e.clientY - q[1]; if (n < 2 && view.z < 1.13 && !lock) { if (from && (drawn || Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 14)) { drawn = [e.clientX, e.clientY]; draw(from, drawn); } return; }
  if (n < 2 && !q[2] && Math.hypot(dx, dy) < 8) return; q[2] = 1;
  q[0] = e.clientX; q[1] = e.clientY; if (lock) { const now = { z: view.z * hw, x: W / 2 + (view.x - W / 2) / hw, y: H / 2 + (view.y - H / 2) / hw }; release(); aim = now; }
  const k = boxW / bw * view.z; aim = fit({ z: n > 1 ? clamp(aim.z * gap() / g0, 1, 5) : aim.z, x: aim.x - (back ? 1 : -1) * dx / k / n, y: aim.y - dy / k / n }); view = { ...aim }; show();
});
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => {
  const q = pts.get(e.pointerId); pts.delete(e.pointerId); mark.hidden = true; if (!q || !from) return; const a = from, b = drawn; from = drawn = null; if (n === 'pointercancel') return;
  if (b) { if (Math.abs(a[0] - b[0]) > 18 && Math.abs(a[1] - b[1]) > 18) choose(a, b); } else if (!q[2]) choose(a);
});
document.addEventListener('gesturestart', e => e.preventDefault());

// ---------- buttons ----------
const shutBtn = Object.assign(document.createElement('button'), { id: 'shut', onclick: () => { const k = Object.keys(SHUT); shut = k[(k.indexOf(shut) + 1) % k.length]; mem('shut', shut); shutBtn.textContent = SHUT[shut]; if (!lock && !guide) release(); hint({ auto: 'Shutter picks itself for each scene', window: 'For shooting through glass. Take the photo, then slide sideways',  trails: 'Slow shutter: moving things and lights become streaks', freeze: 'Fast shutter: movement is frozen' }[shut]); } });
shutBtn.textContent = SHUT[shut]; shutBtn.setAttribute('aria-label', 'Shutter mode'); $('grid').before(shutBtn);
$('go').onclick = open;
$('turn').onclick = () => { back = !back; open(); };
$('shape').textContent = shape;
$('shape').onclick = () => { const k = Object.keys(SHAPES); shape = k[(k.indexOf(shape) + 1) % k.length]; $('shape').textContent = shape; mem('shape', shape); release(); size(); };
$('grid').onclick = () => { const on = $('lines').hidden; $('lines').hidden = !on; $('grid').setAttribute('aria-pressed', on); };

// ---------- taking and keeping shots ----------
const db = new Promise(r => { try { const q = indexedDB.open('sightline', 1); q.onupgradeneeded = () => q.result.createObjectStore('shots'); q.onsuccess = () => r(q.result); q.onerror = () => r(null); } catch { r(null); } });
const store = async (mode, fn) => { const d = await db; if (d) return new Promise(r => { try { const x = d.transaction('shots', mode), q = fn(x.objectStore('shots')); x.oncomplete = () => r(q.result); x.onerror = x.onabort = () => r(undefined); } catch { r(undefined); } }); };
let shots = []; // {id, file, url}
const wrap = (id, kept) => { // kept: { blob, raw, look, auto, about, z, exp }, or just a picture for the earliest shots
  if (kept instanceof Blob) kept = { blob: kept };
  const one = (b, tag) => { const file = new File([b], `sightline-${id}${tag}.jpg`, { type: 'image/jpeg' }); return { file, url: URL.createObjectURL(file) }; };
  let fine = one(kept.blob, ''), past = []; const raw = one(kept.raw || kept.blob, '-original');
  return { id, z: kept.z, exp: kept.exp, kept, get plain() { return kept.look === 'Original' && !kept.work && !touched(kept.adj); }, get file() { return (this.plain ? raw : fine).file; }, get url() { return (this.plain ? raw : fine).url; }, get rawUrl() { return raw.url; }, get undos() { return past.length || (kept.work ? 1 : 0); }, async bake(blob) { past.push(kept.work || null); if (past.length > 6) past.splice(1, 1); kept.work = blob; }, async undo() { kept.work = past.length ? past.pop() : null; },
    async set(look, blob) { kept.raw ||= kept.blob; kept.look = look; if (blob) { kept.blob = blob; URL.revokeObjectURL(fine.url); fine = one(blob, ''); } await store('readwrite', t => t.put(kept, id)); }, drop() { URL.revokeObjectURL(fine.url); URL.revokeObjectURL(raw.url); } };
};
function badge() { const s = shots.at(-1); $('roll').style.backgroundImage = s ? `url(${s.url})` : ''; $('count').hidden = !s; $('count').textContent = shots.length; }
const rect = () => { const w = bw / view.z, h = w / SHAPES[shape]; return { x: view.x - w / 2, y: view.y - h / 2, w, h }; };
const cut = (src, r) => { const c = mk(r.w, r.h), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height); return c; };
function detail(c, W0 = 0) { // fine detail in the middle, at full size or at a shared width
  const k = W0 ? W0 / c.width : 1, n = Math.min(480, c.width * k | 0, c.height * k | 0), t = mk(n, n), g = t.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(c, (c.width - n / k) / 2, (c.height - n / k) / 2, n / k, n / k, 0, 0, n, n); return crispness(g.getImageData(0, 0, n, n));
}
async function burst() { // the sharpest of several video frames
  let best = null, top = -1, last = -1; const t0 = performance.now();
  for (let n = 0; n < 6 && performance.now() - t0 < 420;) {
    if (v.currentTime !== last) { last = v.currentTime; n++; const c = cut(v, rect()), d = detail(c).detail; if (d > top) { if (best) best.width = 0; best = c; top = d; } else c.width = 0; }
    await pause(16);
  }
  return best;
}
async function photo() { // a real still, which has more detail than video. Its field of view differs, so match it to the video first.
  if (!('ImageCapture' in window) || !ImageCapture.prototype.takePhoto) return null;
  const f = grey(), r = rect(), blob = await Promise.race([new ImageCapture(track).takePhoto(), pause(3000)]); if (!blob) return null;
  const url = URL.createObjectURL(blob), im = new Image(); im.src = url;
  try {
    await im.decode(); const pw = im.naturalWidth, ph = im.naturalHeight; if ((pw > ph) !== (W > H) && W !== H) return null;
    const box0 = { x: f.w * .15, y: f.h * .15, w: f.w * .7, h: f.h * .7 }, t = mk(f.w, f.h), g = t.getContext('2d', { willReadFrequently: true }); let fitBest = null;
    for (const s of [1, 1.03, 1.06, 1.1, 1.14, 1.19, 1.25, 1.33]) {
      const k = Math.max(f.w, f.h) / Math.max(pw, ph) * s, ox = (f.w - pw * k) / 2, oy = (f.h - ph * k) / 2; g.fillRect(0, 0, f.w, f.h); g.drawImage(im, ox, oy, pw * k, ph * k);
      const d = g.getImageData(0, 0, f.w, f.h).data, a = new Uint8Array(f.w * f.h); for (let i = 0; i < a.length; i++) a[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
      const m = new Tracker(f.g, f.w, f.h, box0); if (m.dev < 4) return null; m.step(a, box0); if (!m.bad && (!fitBest || m.q < fitBest.q)) fitBest = { q: m.q, k, ox, oy, dx: m.dx, dy: m.dy };
    }
    if (!fitBest || fitBest.q > .4) return null; const b = fitBest, to = (p, d, o) => (p * f.k + d - o) / b.k, sz = f.k / b.k;
    const c = { x: to(r.x, b.dx, b.ox), y: to(r.y, b.dy, b.oy), w: r.w * sz, h: r.h * sz };
    if (c.x < -c.w * .03 || c.y < -c.h * .03 || c.x + c.w > pw + c.w * .03 || c.y + c.h > ph + c.h * .03) return null;
    c.x = clamp(c.x, 0, Math.max(0, pw - c.w)); c.y = clamp(c.y, 0, Math.max(0, ph - c.h)); return cut(im, c);
  } finally { URL.revokeObjectURL(url); }
}
// Reads the scene and chooses the exposure: { ms, trails } for a slow shutter, or null for an instant
async function meter() {
  if (shut === 'freeze') return null; if (shut === 'trails') return { ms: 1000, trails: true };
  const r = rect(), k = 150 / Math.max(r.w, r.h), c = mk(r.w * k, r.h * k), g = c.getContext('2d', { willReadFrequently: true }), see = () => { g.drawImage(v, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height); return g.getImageData(0, 0, c.width, c.height); };
  const a = see(), m = measure(a); if (!isDark(m)) return null;
  const f0 = grey(); await pause(180); const b = see().data, f1 = grey(), t = new Tracker(f0.g, f0.w, f0.h, { x: f0.w * .15, y: f0.h * .15, w: f0.w * .7, h: f0.h * .7 }); t.step(f1.g, {});
  const sx = Math.round(t.dx / f0.k * k), sy = Math.round(t.dy / f0.k * k); let moving = 0, n = 0; // what changed once the hand's own movement is taken out
  for (let y = 4; y < c.height - 4; y++) for (let x = 4; x < c.width - 4; x++) { const X = x + sx, Y = y + sy; if (X < 1 || Y < 1 || X >= c.width - 1 || Y >= c.height - 1) continue; n++; const o = (y * c.width + x) * 4 + 1; let d = 255; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) d = Math.min(d, Math.abs(a.data[o] - b[((Y + j) * c.width + X + i) * 4 + 1])); if (d > 22) moving++; }
  const go = moving / (n || 1) > .006 && lock?.about !== 'person'; return { ms: go ? 1000 : 600, trails: go };
}
// Grabs every frame while the shutter is open, then lines them up and blends them, so a slow phone still gets smooth streaks
async function slow({ ms, trails }) {
  const most = trails ? 30 : 16, r = rect(), k = Math.min(1, Math.sqrt(45e6 / most / (r.w * r.h))), w = Math.round(r.w * k), h = Math.round(r.h * k), M = Math.round(Math.max(w, h) * .03), shots = [];
  const t0 = performance.now(); let last = -1, end = t0;
  while (shots.length < most && (performance.now() - t0 < ms || (shots.length < 6 && performance.now() - t0 < ms * 2))) {
    if (v.currentTime === last) { await pause(4); continue; } last = v.currentTime; const x = Math.max(0, r.x * k - M), y = Math.max(0, r.y * k - M), c = mk(Math.min(W * k, r.x * k + w + M) - x, Math.min(H * k, r.y * k + h + M) - y); // a margin, so lining up never runs out of picture
    c.getContext('2d').drawImage(v, -x, -y, W * k, H * k); shots.push({ c, x: x - r.x * k, y: y - r.y * k }); end = performance.now(); await pause(0);
  }
  hint('Got it. Developing…', 0); await pause(20);
  const first = mk(w, h), put = f => (g, dx, dy) => g.drawImage(f.c, f.x + dx, f.y + dy); put(shots[0])(first.getContext('2d', { willReadFrequently: true }), 0, 0); const s = new Stack(first, trails); shots[0].c.width = 0;
  for (let i = 1; i < shots.length; i++) { s.frame(put(shots[i])); shots[i].c.width = 0; if (i % 4 === 0) await pause(0); }
  window.lastStack = [s.n, shots.length]; return { c: s.done(), n: s.n, exp: Math.max(.1, (end - t0) / 1000) };
}
// Through glass: frames gathered while the phone slides sideways
async function glass() {
  const most = 14, r = rect(), k = Math.min(1, Math.sqrt(1.9e6 / (r.w * r.h))), w = Math.round(r.w * k), h = Math.round(r.h * k), M = Math.round(w * .13), shots = []; let last = -1, t0 = performance.now(), next = 0;
  hint(back ? 'Slide your phone slowly sideways →' : 'Slide slowly sideways', 0);
  while (shots.length < most && performance.now() - t0 < 4500) {
    const t = performance.now() - t0; if (v.currentTime === last || t < next) { await pause(8); continue; } last = v.currentTime; next = t + 125; const x = Math.max(0, r.x * k - M), y = Math.max(0, r.y * k - M), c = mk(Math.min(W * k, r.x * k + w + M) - x, Math.min(H * k, r.y * k + h + M) - y);
    c.getContext('2d').drawImage(v, -x, -y, W * k, H * k); shots.push({ c, x: x - r.x * k, y: y - r.y * k }); hint(`Slide your phone slowly sideways → ${Math.round(shots.length / most * 100)}%`, 0);
  }
  hint('Got it. Clearing the reflections…', 0); await pause(20); const o = await clearGlass(shots, w, h, () => pause(0)); window.lastGlass = { n: o.n, cleared: o.cleared, reach: o.reach };
  const g = o.c.getContext('2d', { willReadFrequently: true }), im = g.getImageData(0, 0, w, h); if (veil(im).level > 16) { clearHaze(im); g.putImageData(im, 0, 0); } return o;
}
const jpeg = (c, q) => new Promise(r => c.toBlob(r, 'image/jpeg', q));
$('snap').onclick = async () => {
  if (!bw || v.readyState < 2 || $('snap').disabled) return; $('snap').disabled = true;
  try {
    if (lock?.busy) await settled;
    const z = view.z * hw * base, set = lock?.style; let about = lock?.about; $('flash').className = 'on'; setTimeout(() => $('flash').className = '', 60);
    const plan = glassy() ? null : await meter(); let c = null, exp = 0, from, before = null, slid = 0; if (glassy()) { const o = await glass(); c = o.c; before = o.before; slid = o.reach; from = 'glass'; }
    if (plan) { hint(plan.trails ? 'Hold still… catching the movement' : 'Hold still… gathering light', 0); await pause(20); const s = await slow(plan); if (s.n > 3) { c = s.c; exp = s.exp; from = plan.trails ? 'trails' : 'clean'; } }
    if (!c) {
      const [a, b] = await Promise.all([burst(), photo().catch(e => (console.warn(e), null))]); c = a; from = 'video';
      if (b && b.width > a.width * 1.05 && detail(b, a.width).detail > detail(a, a.width).detail * .85) { c = b; from = 'photo'; }
    }
    const real = c.width; window.lastShot = { from, width: c.width, exp }; hint('Finishing your photo…', 0); await pause(30);
    const soft = detail(c, Math.min(1200, c.width)), up = clamp(1600 / c.width, 1, 1.6), k = Math.min(up, Math.sqrt(12e6 / (c.width * c.height)));
    if (Math.abs(k - 1) > .02) { const n = mk(c.width * k, c.height * k), g = n.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, n.width, n.height); c = n; }
    if (!set) try { const k = 640 / Math.max(c.width, c.height), t = mk(c.width * k, c.height * k); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); const subs = subjects(t); about = who(subs, { x: 0, y: 0, w: t.width, h: t.height }) || (subs[0] && sort(subs[0].name)); } catch (e) { console.warn(e); }
    const big = await jpeg(c, .94), work = before ? big : null, raw = before ? await jpeg(before, .92) : big, pale0 = !before && veil((() => { const t = mk(200, 200 * c.height / c.width), q = t.getContext('2d'); q.drawImage(c, 0, 0, t.width, t.height); return q.getImageData(0, 0, t.width, t.height); })()).hazy, g = c.getContext('2d', { willReadFrequently: true }), s1 = mk(160, 160 * c.height / c.width), sg1 = s1.getContext('2d'); sg1.drawImage(c, 0, 0, s1.width, s1.height);
    const m = measure(sg1.getImageData(0, 0, s1.width, s1.height)), look = set || pickLook(m, about);
    g.putImageData(develop(g.getImageData(0, 0, c.width, c.height), look, m), 0, 0); const c0 = c.width, blob = await jpeg(c, .94); c.width = 0; if (!blob) throw new Error('no picture');
    const kept = { blob, raw, work, look, auto: look, about, z, exp, real: Math.min(1, real / c0) }, s = wrap(Date.now(), kept); shots.push(s); badge();
    const ok = await store('readwrite', t => t.put(kept, s.id)); offer(s);
    hint(!ok ? 'Storage is full. Save this one to Photos before you close.' : from === 'glass' ? (slid < .012 ? 'Saved, but the phone barely moved. Slide a little further next time.' : 'Got it, reflections cleared. Tap the thumbnail to see it.') : pale0 ? 'Looks hazy. Tap the thumbnail, then AI, then Clear glare.' : !exp && soft.sure && soft.ratio < .265 ? 'A bit soft. Try again, or tap the thumbnail, then AI, then Sharpen.' : `Got it: ${look}${exp ? `, ${exp.toFixed(1)} s shutter` : ''}. Tap the thumbnail to see it.`, 5000);
    navigator.storage?.persist?.().catch(() => { });
  } catch (e) { console.error(e); hint("That shot didn't save. Try again."); }
  $('snap').disabled = false;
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
// Filters under each photo. Auto is what the app chose; any other can be picked, and it is always made from the original.
const NAMES = ['Original', ...Object.keys(LOOKS)], strip = Object.assign(document.createElement('div'), { id: 'strip' }); $('amsg').before(strip); let stripFor = null, working = false, statT;
const pixels = c => c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
async function rawCanvas(s, max) { const url = URL.createObjectURL(s.kept.work || s.kept.raw || s.kept.blob), im = new Image(); im.src = url; await im.decode(); const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = mk(im.naturalWidth * k, im.naturalHeight * k), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); return c; }
function finish(im, n, m, a = {}) { // filter at its chosen strength, then the hand adjustments
  const s = (a.strength ?? 100) / 100, was = n !== 'Original' && s < 1 ? im.data.slice() : null; if (n !== 'Original' && s > 0) develop(im, n, m); if (was) for (let i = 0; i < was.length; i++) im.data[i] = was[i] + (im.data[i] - was[i]) * s; return tweak(im, a);
}
const marked = s => [...strip.children].forEach(b => { b.setAttribute('aria-pressed', b.dataset.n === s.kept.look); });
async function filters(s) {
  dials(s); tools(s); if (stripFor === s) return marked(s); stripFor = s; const t = await rawCanvas(s, 160).catch(() => null); if (!t || stripFor !== s) return;
  const src = pixels(t), m = measure(src);
  strip.replaceChildren(...NAMES.map(n => {
    const b = document.createElement('button'), c = mk(t.width, t.height), im = new ImageData(new Uint8ClampedArray(src.data), t.width, t.height); if (n !== 'Original') develop(im, n, m);
    c.getContext('2d').putImageData(im, 0, 0); b.append(c, n === s.kept.auto ? 'Auto' : n); b.dataset.n = n; if (n === s.kept.auto) b.setAttribute('aria-label', `Auto, ${n}`); b.onclick = () => apply(s, n); return b;
  })); const a = strip.querySelector(`[data-n="${s.kept.auto}"]`); if (a) strip.prepend(a); strip.scrollLeft = 0; marked(s);
}
let again = null;
async function apply(s, n, force) {
  if (working) return void (again = [s, n]); if (s.kept.look === n && !force) return; working = true; const i = shots.indexOf(s);
  try {
    let blob; if (n !== 'Original' || s.kept.work || touched(s.kept.adj)) { if (!force) $('amsg').textContent = `Applying ${n}…`; await pause(30); const c = await rawCanvas(s, 1e5), k = 160 / Math.max(c.width, c.height), q = mk(c.width * k, c.height * k); q.getContext('2d').drawImage(c, 0, 0, q.width, q.height); const im = finish(pixels(c), n, measure(pixels(q)), s.kept.adj); c.getContext('2d').putImageData(im, 0, 0); blob = await jpeg(c, .94); c.width = 0; if (!blob) throw 0; }
    await s.set(n, blob); if ($('reel').children[i]) $('reel').children[i].src = s.url; badge(); marked(s); if (!force) $('amsg').textContent = n === 'Original' ? 'Original, with no filter.' : n === s.kept.auto ? `${n}, picked for this scene.` : `${n} filter on.`;
  } catch { $('amsg').textContent = "Couldn't apply that filter. Try again."; }
  working = false; if (again) { const [a, b] = again; again = null; await apply(a, b, true); }
}
// ---------- Filters, Adjust and AI ----------
const tabs = Object.assign(document.createElement('div'), { id: 'tabs' }), adj = Object.assign(document.createElement('div'), { id: 'adj', hidden: true }), kit = Object.assign(document.createElement('div'), { id: 'kit', hidden: true }), say = (m = '') => $('amsg').textContent = m; strip.before(tabs); strip.after(adj, kit);
const PANES = { Filters: strip, Adjust: adj, AI: kit };
function tab(n) { stopMark(); for (const b of tabs.children) { const on = b.textContent === n; b.setAttribute('aria-selected', on); PANES[b.textContent].hidden = !on; } }
tabs.setAttribute('role', 'tablist'); tabs.append(...Object.keys(PANES).map(n => { const b = Object.assign(document.createElement('button'), { textContent: n, onclick: () => tab(n) }); b.setAttribute('role', 'tab'); return b; }));
let dial = 'light', quickPic = null;
adj.innerHTML = '<div id="dials"></div><label><span id="dname"></span><input id="slide" type="range"><output id="dval"></output></label>';
function dials(s) {
  const a = s.kept.adj || {}, [name, lo, hi, zero] = DIALS[dial]; $('dials').replaceChildren(...Object.entries(DIALS).map(([k, d]) => { const b = Object.assign(document.createElement('button'), { textContent: d[0], onclick: () => { dial = k; dials(s); b.scrollIntoView; } }); b.setAttribute('aria-pressed', k === dial); if ((a[k] ?? d[3]) !== d[3]) b.className = 'set'; return b; }));
  $('dname').textContent = name; Object.assign($('slide'), { min: lo, max: hi, value: a[dial] ?? zero }); $('dval').textContent = $('slide').value; $('slide').setAttribute('aria-label', name);
}
async function preview(s) { // a small quick version while the slider moves
  if (quickPic?.s !== s || quickPic.work !== s.kept.work) { const c = await rawCanvas(s, 900), k = 160 / Math.max(c.width, c.height), q = mk(c.width * k, c.height * k); q.getContext('2d').drawImage(c, 0, 0, q.width, q.height); quickPic = { s, work: s.kept.work, c, src: pixels(c), m: measure(pixels(q)) }; }
  const { c, src, m } = quickPic, im = finish(new ImageData(new Uint8ClampedArray(src.data), c.width, c.height), s.kept.look, m, s.kept.adj); c.getContext('2d').putImageData(im, 0, 0); const el = $('reel').children[shots.indexOf(s)]; if (el) el.src = c.toDataURL('image/jpeg', .85);
}
let drawing = false, more = false;
$('slide').oninput = async () => { const s = shots[cur()]; if (!s) return; let x = +$('slide').value; const [, , , zero] = DIALS[dial]; if (zero === 0 && Math.abs(x) < 4) x = 0; (s.kept.adj ||= {})[dial] = x; $('dval').textContent = x; if (drawing) return void (more = true); drawing = true; try { do { more = false; await preview(s); await pause(0); } while (more); } catch { } drawing = false; };
$('slide').onchange = async () => { const s = shots[cur()]; if (!s) return; while (drawing) await pause(20); dials(s); await apply(s, s.kept.look, true); };
// AI tools. Each one makes a new version to build on; Undo steps back, and the original is always kept.
const TOOLS = { sharpen: 'Sharpen', glare: 'Clear glare', erase: 'Erase', blur: 'Blur background', undo: 'Undo' }; let marking = null;
function tools(s) {
  if (marking) return; kit.replaceChildren(...Object.entries(TOOLS).map(([k, n]) => { const b = Object.assign(document.createElement('button'), { textContent: n, disabled: working || (k === 'undo' && !s.undos), onclick: () => RUN[k](shots[cur()]) }); b.dataset.t = k; return b; }));
}
async function bake(s, make, done) { // run one tool on the full picture and keep the result
  if (working) return; working = true; tools(s); let ok = false;
  try { const c = await rawCanvas(s, 1e5), o = await make(c), blob = await jpeg(o, .94); if (!blob) throw new Error('no picture'); await s.bake(blob); c.width = o.width = 0; ok = true; } catch (e) { console.warn('AI tool', e); say(e.plain || (navigator.onLine ? "That didn't work on this photo. Your photo hasn't changed." : 'This needs the internet the first time, to fetch the AI. Try again online.')); }
  working = false; if (ok) { stripFor = null; quickPic = null; await apply(s, s.kept.look, true); say(done); } filters(s);
}
const plainly = m => Object.assign(new Error(m), { plain: m }), percent = m => p => say(`${m} ${Math.round(p * 100)}%`);
const RUN = {
  sharpen: s => { say(mem('ai-sharpen') ? 'Getting ready…' : 'Fetching the AI, first time only…'); bake(s, async c => { const o = await ai('detail', c, { real: s.kept.real || Math.min(1, 1080 / c.width), tell: percent('Rebuilding detail…') }); mem('ai-sharpen', 1); return o; }, 'Sharper and cleaner. Tap Undo if you prefer it before.'); },
  glare: s => { say('Clearing the glare…'); bake(s, async c => { await pause(30); const im = pixels(c); if (veil(im).level < 10) throw plainly("There's no haze over this one. For bright spots, tap Erase and paint over them."); clearHaze(im); c.getContext('2d').putImageData(im, 0, 0); return c; }, 'Haze cleared. For bright spots, tap Erase and paint over them.'); },
  erase: s => startMark(s, 'erase', 'Paint over the glare or anything you want gone'),
  blur: s => startMark(s, 'blur', 'Tap your subject to keep it sharp'),
  undo: async s => { if (working) return; await s.undo(); stripFor = null; quickPic = null; await apply(s, s.kept.look, true); say('Went back one step.'); filters(s); },
};
const paint = Object.assign(document.createElement('canvas'), { id: 'paint', hidden: true }); $('reel').after(paint);
function startMark(s, kind, words) {
  const el = $('reel').children[cur()], R = $('reel').getBoundingClientRect(), k = Math.min(R.width / el.naturalWidth, R.height / el.naturalHeight), w = el.naturalWidth * k, h = el.naturalHeight * k; say(words);
  paint.width = w * 2; paint.height = h * 2; paint.hidden = false; paint.style.cssText = `left:${R.left + (R.width - w) / 2}px;top:${R.top + (R.height - h) / 2}px;width:${w}px;height:${h}px`; const g = paint.getContext('2d'); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = '#ff6250'; marking = { s, kind, any: false, points: [], line: false };
  const size = document.createElement('input'); kit.replaceChildren(Object.assign(document.createElement('button'), { textContent: 'Cancel', onclick: () => { stopMark(); say(); } }), ...(kind === 'erase' ? [Object.assign(size, { type: 'range', id: 'brush', min: 8, max: 60, value: 26, ariaLabel: 'Brush size' })] : []), Object.assign(document.createElement('button'), { id: 'gomark', textContent: kind === 'erase' ? 'Erase' : 'Blur', className: 'go', disabled: true, onclick: doMark }));
  const xy = e => { const b = paint.getBoundingClientRect(); return [(e.clientX - b.left) * 2, (e.clientY - b.top) * 2]; };
  paint.onpointerdown = async e => {
    paint.setPointerCapture?.(e.pointerId); const [x, y] = xy(e), me = marking; if (!me) return;
    if (kind === 'erase') { me.line = true; g.lineWidth = size.value * 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + .1, y); g.stroke(); me.any = true; $('gomark').disabled = false; return; }
    if (me.wait) return; me.wait = true; say(mem('ai-touch') ? 'Finding its outline…' : 'Fetching the AI, first time only…'); await pause(30);
    try { me.c ||= await rawCanvas(s, 1024); me.points.push({ x: x / paint.width, y: y / paint.height }); const { mask, area } = await cutOut(me.c, me.points); mem('ai-touch', 1); if (marking !== me) return; if (area < .002) { me.points.pop(); say("Couldn't find an outline there. Tap the middle of your subject."); } else { me.mask = mask; g.clearRect(0, 0, paint.width, paint.height); g.drawImage(mask, 0, 0, paint.width, paint.height); g.globalCompositeOperation = 'source-in'; g.fillRect(0, 0, paint.width, paint.height); g.globalCompositeOperation = 'source-over'; $('gomark').disabled = false; say('Tap anything else to keep sharp, or tap Blur'); } } catch (e) { console.warn(e); say("The outline tool didn't load. Check your connection and try again."); }
    me.wait = false;
  };
  paint.onpointermove = e => { if (!marking?.line) return; for (const q of e.getCoalescedEvents?.() || [e]) { const [x, y] = xy(q); g.lineTo(x, y); } g.stroke(); }; paint.onpointerup = paint.onpointercancel = () => { if (marking) marking.line = false; };
}
function stopMark() { if (!marking) return; const s = marking.s; marking = null; paint.hidden = true; tools(s); }
function doMark() {
  const { s, kind, mask } = marking; const m = kind === 'erase' ? mk(paint.width, paint.height) : mask; if (kind === 'erase') m.getContext('2d').drawImage(paint, 0, 0); stopMark();
  if (kind === 'blur') { say('Blurring the background…'); return bake(s, async c => { await pause(30); return blurBehind(c, m); }, 'Background blurred.'); }
  say(mem('ai-fill') ? 'Erasing…' : 'Fetching the AI, first time only…'); bake(s, async c => { const o = await ai('fill', c, { mask: m, tell: percent('Erasing…') }); mem('ai-fill', 1); return o; }, 'Erased. The AI fills the gap with its best guess, so check it looks right.');
}
$('album').addEventListener('close', stopMark);
const where = () => { const s = shots[cur()]; $('pos').textContent = s ? `${cur() + 1} of ${shots.length}` : ''; clearTimeout(statT); if (s) statT = setTimeout(() => filters(s), stripFor ? 160 : 0); };
function reel(i) { $('reel').replaceChildren(...shots.map((s, n) => Object.assign(new Image(), { src: s.url, alt: `Shot ${n + 1}` }))); $('reel').scrollLeft = i * $('reel').clientWidth; $('saveall').hidden = shots.length < 2; $('saveall').textContent = `Save all ${shots.length}`; where(); }
$('reel').onscroll = where; tab('Filters');
$('roll').onclick = () => { if (!shots.length) return hint('Your shots will show up here.'); armed = false; $('del').textContent = 'Delete'; stripFor = null; $('amsg').textContent = 'To put shots in Photos, tap Save, then Save Image.'; tab('Filters'); $('album').showModal(); reel(shots.length - 1); };
$('close').onclick = () => $('album').close();
let armed = false;
$('del').onclick = () => {
  if (!armed) { armed = true; $('del').textContent = 'Really delete?'; setTimeout(() => { armed = false; $('del').textContent = 'Delete'; }, 3000); return; }
  armed = false; $('del').textContent = 'Delete'; const i = cur(), [s] = shots.splice(i, 1); store('readwrite', t => t.delete(s.id)); s.drop(); badge(); shots.length ? reel(Math.max(0, i - 1)) : $('album').close();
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
