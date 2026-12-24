'use strict';
{
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------- choices ----------
const t = 1 / 3, h = .5;
const LAYOUTS = {
  one: ['Single', [[0, 0, 1, 1]]],
  duo: ['Pair', [[0, 0, h, 1], [h, 0, h, 1]]],
  stack: ['Stacked', [[0, 0, 1, h], [0, h, 1, h]]],
  trip: ['Triptych', [[0, 0, t, 1], [t, 0, t, 1], [2 * t, 0, t, 1]]],
  split: ['Split photo', [[0, 0, t, 1], [t, 0, t, 1], [2 * t, 0, t, 1]]],
  rows: ['Rows', [[0, 0, 1, t], [0, t, 1, t], [0, 2 * t, 1, t]]],
  hero: ['Feature', [[0, 0, 1, .62], [0, .62, h, .38], [h, .62, h, .38]]],
  side: ['Side', [[0, 0, .62, 1], [.62, 0, .38, h], [.62, h, .38, h]]],
  four: ['Grid', [[0, 0, h, h], [h, 0, h, h], [0, h, h, h], [h, h, h, h]]],
  salon: ['Salon', [[0, 0, .6, .58], [.6, 0, .4, .4], [0, .58, .6, .42], [.6, .4, .4, .6]]],
  six: ['Six', [0, 1, 2, 3, 4, 5].map(i => [i % 2 * h, (i >> 1) * t, h, t])],
  nine: ['Nine', [...Array(9).keys()].map(i => [i % 3 * t, (i / 3 | 0) * t, t, t])],
};
const FRAMES = { // name, light tone, dark tone, grain colour
  none: ['No frame'],
  black: ['Black', '#34353a', '#17181a', ''],
  white: ['White', '#ffffff', '#e4e4e0', ''],
  oak: ['Oak', '#d9b27c', '#c0935a', '#8a5f30'],
  walnut: ['Walnut', '#7a5239', '#573723', '#2f1b10'],
  ash: ['Ash', '#e9ddc9', '#d6c6ac', '#a8916f'],
  cherry: ['Cherry', '#a4553a', '#843d28', '#54200f'],
  brass: ['Brass', '#efd48a', '#b08a3a', ''],
  silver: ['Silver', '#eceef0', '#a3a8ae', ''],
  blue: ['Painted blue', '#3c5fa8', '#2b4785', ''],
  red: ['Painted red', '#c8402f', '#a02c1f', ''],
};
const MATS = ['#fbfaf6', '#f0e9da', '#d9d8d3', '#8d9096', '#1c1d20', '#23385c', '#5b2230', '#d9b8ab', '#b9c4cf'];
const WALLS = ['#e8e6e1', '#ffffff', '#c9c6c0', '#8a8d91', '#26282c', '#b8543f', '#d99a86', '#e3bd5c', '#3b5674', '#9fb4c4'];
const RATIOS = { '4:5': 4 / 5, '1:1': 1, '9:16': 9 / 16, '2:3': 2 / 3, '3:2': 3 / 2, '16:9': 16 / 9, 'photo': 0 };
const LOOKS = {
  'Studio oak': { frame: 'oak', fw: 4, mat: '#fbfaf6', mw: 9, wall: '#e8e6e1', pad: 9 },
  'Museum': { frame: 'black', fw: 2.5, mat: '#fbfaf6', mw: 14, wall: '#8a8d91', pad: 8 },
  'Terracotta': { frame: 'walnut', fw: 4, mat: '#f0e9da', mw: 8, wall: '#b8543f', pad: 10 },
  'Brass on blue': { frame: 'brass', fw: 3, mat: '#23385c', mw: 7, wall: '#3b5674', pad: 9 },
  'Clean border': { frame: 'none', fw: 3, mat: '#ffffff', mw: 6, wall: '#ffffff', pad: 0 },
  'Loft': { frame: 'white', fw: 3, mat: '#d9d8d3', mw: 6, wall: '#26282c', pad: 9 },
  'Poster': { frame: 'red', fw: 3, mat: '#fbfaf6', mw: 0, wall: '#e3bd5c', pad: 9 },
};

let S = { v: 1, ratio: '4:5', layout: 'one', each: false, gap: 4, ...LOOKS['Studio oak'], photos: [] };
let sel = -1, tab = 'Looks', past = [], next = [], base = JSON.stringify(S);

// ---------- storage (this device only) ----------
const db = new Promise(res => {
  try {
    const r = indexedDB.open('mitre', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => res(null);
  } catch { res(null); }
});
const store = async (mode, fn) => {
  const d = await db; if (!d) return;
  return new Promise(res => {
    try {
      const x = d.transaction('kv', mode), q = fn(x.objectStore('kv'));
      x.oncomplete = () => res(q.result);
      x.onerror = x.onabort = () => { if (mode === 'readwrite') toast('Storage is full, so this may not be here next time.'); res(); };
    } catch { res(); }
  });
};
const put = (k, v) => store('readwrite', s => s.put(v, k));
const get = k => store('readonly', s => s.get(k));

// ---------- photos ----------
const imgs = new Map(), turned = new Map();
function mk(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
async function decode(blob, max = 2600) {
  const url = URL.createObjectURL(blob), im = new Image();
  try {
    await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = url; });
    const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
    const c = mk(im.naturalWidth * k, im.naturalHeight * k), g = c.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}
const toBlob = (c, q) => new Promise(r => c.toBlob(r, 'image/jpeg', q));
function pic(p) {
  const src = p && imgs.get(p.id); if (!src) return null;
  if (!p.rot) return src;
  const old = turned.get(p.id); if (old && old.rot === p.rot) return old.c;
  const odd = p.rot % 2, c = mk(odd ? src.height : src.width, odd ? src.width : src.height), g = c.getContext('2d');
  g.translate(c.width / 2, c.height / 2); g.rotate(p.rot * Math.PI / 2); g.drawImage(src, -src.width / 2, -src.height / 2);
  turned.set(p.id, { rot: p.rot, c }); return c;
}
const slot = i => S.layout === 'split' ? 0 : i;
const ratio = () => { const p = pic(S.photos.find(Boolean)); return RATIOS[S.ratio] || (p ? clamp(p.width / p.height, .4, 2.5) : .8); };

// ---------- drawing ----------
const shade = [0, .12, .2, .06]; // light comes from the upper left
function drawFrame(g, x, y, w, h, fw, kind) {
  const [, hi, lo, grain] = FRAMES[kind];
  [[x, y, 0, w], [x + w, y, 1, h], [x + w, y + h, 2, w], [x, y + h, 3, h]].forEach(([ox, oy, r, L], n) => {
    g.save(); g.translate(ox, oy); g.rotate(r * Math.PI / 2);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(L, 0); g.lineTo(L - fw, fw); g.lineTo(fw, fw); g.closePath(); g.clip();
    const q = g.createLinearGradient(0, 0, 0, fw);
    q.addColorStop(0, lo); q.addColorStop(.18, hi); q.addColorStop(.75, hi); q.addColorStop(.86, lo); q.addColorStop(1, lo);
    g.fillStyle = q; g.fillRect(0, 0, L, fw);
    if (grain) {
      g.strokeStyle = grain; let s = 7 + n * 13; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647; rnd(); rnd();
      for (let i = 0; i < 11; i++) {
        const yy = fw * rnd(), a = fw * .05 * rnd(), f = (2 + 3 * rnd()) / (fw * 14), ph = rnd() * 6;
        g.globalAlpha = .12 + .22 * rnd(); g.lineWidth = fw * (.012 + .035 * rnd()); g.beginPath();
        for (let k = 0; k <= 40; k++) { const X = L * k / 40; g.lineTo(X, yy + a * Math.sin(X * f * 6.28 + ph)); }
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    g.fillStyle = `rgba(0,0,0,${shade[n]})`; g.fillRect(0, 0, L, fw);
    g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = Math.max(.5, fw * .02);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(fw, fw); g.moveTo(L, 0); g.lineTo(L - fw, fw); g.stroke();
    g.restore();
  });
}
function innerShadow(g, x, y, w, h, d) {
  if (d <= 0) return;
  let q = g.createLinearGradient(0, y, 0, y + d); q.addColorStop(0, 'rgba(0,0,0,.3)'); q.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = q; g.fillRect(x, y, w, Math.min(d, h));
  q = g.createLinearGradient(x, 0, x + d, 0); q.addColorStop(0, 'rgba(0,0,0,.24)'); q.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = q; g.fillRect(x, y, Math.min(d, w), h);
}
// Works out every rectangle, so drawing and touch targets always agree.
function plan(W, H, s) {
  const u = Math.min(W, H) / 100, P = s.pad * u, cells = LAYOUTS[s.layout][1], G = s.gap * u;
  const lay = (x, y, w, h) => cells.map(([a, b, c, d]) => ({ x: x + a * (w + G), y: y + b * (h + G), w: c * (w + G) - G, h: d * (h + G) - G }));
  const inset = (r, d) => ({ x: r.x + d, y: r.y + d, w: Math.max(1, r.w - 2 * d), h: Math.max(1, r.h - 2 * d) });
  const outer = { x: P, y: P, w: W - 2 * P, h: H - 2 * P };
  let bodies = [outer], k = 1;
  if (s.each) { bodies = lay(outer.x, outer.y, outer.w, outer.h); k = Math.min(1, Math.min(...bodies.map(b => Math.min(b.w, b.h))) / (55 * u)); }
  const F = s.frame === 'none' ? 0 : s.fw * u * k, M = s.mw * u * k;
  const mats = bodies.map(b => inset(b, F));
  const holes = s.each ? mats.map(m => inset(m, M)) : (m => lay(m.x, m.y, m.w, m.h))(inset(mats[0], M));
  return { u, F, M, bodies, mats, holes };
}
// Placement of a photo inside a box. x and y are the focal point, 0 to 1.
function place(p, c, box) {
  const k = Math.max(box.w / c.width, box.h / c.height) * p.z, w = c.width * k, h = c.height * k;
  p.x = clamp(p.x, box.w / 2 / w, 1 - box.w / 2 / w); p.y = clamp(p.y, box.h / 2 / h, 1 - box.h / 2 / h);
  return { x: box.x + box.w / 2 - p.x * w, y: box.y + box.h / 2 - p.y * h, w, h };
}
const span = hs => { const a = hs[0], b = hs[hs.length - 1]; return { x: a.x, y: a.y, w: b.x + b.w - a.x, h: b.y + b.h - a.y }; };
function draw(g, W, H, s) {
  const { u, F, M, bodies, mats, holes } = plan(W, H, s);
  g.imageSmoothingQuality = 'high';
  g.fillStyle = s.wall; g.fillRect(0, 0, W, H);
  if (s.pad > 0) {
    const q = g.createLinearGradient(0, 0, W, H); q.addColorStop(0, 'rgba(255,255,255,.13)'); q.addColorStop(1, 'rgba(0,0,0,.1)');
    g.fillStyle = q; g.fillRect(0, 0, W, H);
  }
  bodies.forEach((b, i) => {
    if (s.pad > 0 || s.each) {
      g.save(); g.shadowColor = 'rgba(0,0,0,.42)'; g.shadowBlur = 4 * u; g.shadowOffsetX = 1.1 * u; g.shadowOffsetY = 2 * u;
      g.fillStyle = s.mat; g.fillRect(b.x, b.y, b.w, b.h); g.restore();
    }
    g.fillStyle = s.mat; g.fillRect(b.x, b.y, b.w, b.h);
    if (F) { drawFrame(g, b.x, b.y, b.w, b.h, F, s.frame); if (M) innerShadow(g, mats[i].x, mats[i].y, mats[i].w, mats[i].h, F * .4); }
  });
  holes.forEach((o, i) => {
    const split = s.layout === 'split', p = s.photos[split ? 0 : i], c = pic(p);
    if (M && s.frame !== 'none') { // cut edge of the mat board
      const e = .35 * u; g.fillStyle = '#cfcdc6'; g.fillRect(o.x - e, o.y - e, o.w + 2 * e, o.h + 2 * e);
      g.fillStyle = '#fff'; g.fillRect(o.x, o.y, o.w + e, o.h + e);
    }
    g.save(); g.beginPath(); g.rect(o.x, o.y, o.w, o.h); g.clip();
    if (c) { const r = place(p, c, split ? span(holes) : o); g.drawImage(c, r.x, r.y, r.w, r.h); }
    else { const q = g.createLinearGradient(o.x, o.y, o.x + o.w, o.y + o.h); q.addColorStop(0, '#c4cbd2'); q.addColorStop(1, '#98a2ac'); g.fillStyle = q; g.fillRect(o.x, o.y, o.w, o.h); }
    if (F && !M) innerShadow(g, o.x, o.y, o.w, o.h, F * .4);
    g.restore();
  });
}

// ---------- stage ----------
const cv = $('cv'), art = $('art'), stage = $('stage');
let W = 0, H = 0, queued = false;
function paint() {
  if (queued) return; queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const m = 14, r = ratio(), bw = stage.clientWidth - 2 * m, bh = stage.clientHeight - 2 * m;
    if (bw < 20 || bh < 20) return;
    W = Math.min(bw, bh * r); H = W / r;
    const d = Math.min(3, devicePixelRatio || 1), pw = Math.round(W * d), ph = Math.round(H * d);
    art.style.width = W + 'px'; art.style.height = H + 'px';
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    draw(cv.getContext('2d'), pw, ph, S);
    const hs = plan(W, H, S).holes, box = $('cells');
    while (box.children.length > hs.length) box.lastChild.remove();
    while (box.children.length < hs.length) { const b = document.createElement('button'); b.dataset.i = box.children.length; box.append(b); }
    hs.forEach((o, i) => {
      const b = box.children[i], full = !!pic(S.photos[slot(i)]);
      b.style.cssText = `left:${o.x}px;top:${o.y}px;width:${o.w}px;height:${o.h}px`;
      b.className = sel >= 0 && slot(i) === sel ? 'sel' : '';
      b.setAttribute('aria-label', full ? `Photo ${i + 1}. Arrow keys move it, plus and minus zoom.` : `Add a photo to opening ${i + 1}`);
      if (b.dataset.full !== String(full)) { b.dataset.full = full; b.innerHTML = full ? '' : '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>'; }
    });
    const p = S.photos[sel];
    $('edit').hidden = !p; if (p) $('zoom').value = p.z;
    $('undo').disabled = !past.length; $('redo').disabled = !next.length;
    $('save').disabled = !S.photos.some((p, i) => p && i < LAYOUTS[S.layout][1].length);
  });
}
new ResizeObserver(paint).observe(stage);

function commit() {
  const now = JSON.stringify(S); if (now === base) return;
  past.push(base); if (past.length > 60) past.shift();
  next = []; base = now; put('state', now); paint();
}
function travel(from, to) {
  if (!from.length) return;
  to.push(base); base = from.pop(); S = JSON.parse(base); put('state', base);
  if (!S.photos[sel]) sel = -1; panel(); paint();
}
$('undo').onclick = () => travel(past, next);
$('redo').onclick = () => travel(next, past);

// Drag to move, pinch or scroll to zoom
const pts = new Map(); let moved = false, active = -1;
const boxFor = i => { const hs = plan(W, H, S).holes; return S.layout === 'split' ? span(hs) : hs[i]; };
function pan(i, dx, dy) { const p = S.photos[i], c = pic(p); if (!c) return; const r = place(p, c, boxFor(i)); p.x -= dx / r.w; p.y -= dy / r.h; place(p, c, boxFor(i)); paint(); }
function zoom(i, z) { const p = S.photos[i]; if (!p) return; p.z = clamp(z, 1, 4); paint(); }
art.addEventListener('pointerdown', e => {
  const b = e.target.closest('button'); if (!b) { if (!pts.size) { sel = -1; paint(); } return; }
  if (!pts.size) { moved = false; active = slot(+b.dataset.i); }
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
});
addEventListener('pointermove', e => {
  const q = pts.get(e.pointerId); if (!q) return;
  if (!moved && pts.size < 2 && Math.hypot(e.clientX - q.sx, e.clientY - q.sy) < 6) return;
  moved = true;
  const gap = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  const n = pts.size, before = n > 1 ? gap() : 0, dx = (e.clientX - q.x) / n, dy = (e.clientY - q.y) / n;
  q.x = e.clientX; q.y = e.clientY;
  if (!S.photos[active]) return;
  sel = active; if (n > 1) zoom(active, S.photos[active].z * gap() / before); pan(active, dx, dy);
});
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (pts.delete(e.pointerId) && !pts.size && moved) commit(); });
$('cells').onclick = e => {
  const b = e.target.closest('button'); if (!b || (moved && e.detail)) return;
  const i = slot(+b.dataset.i); if (pic(S.photos[i])) { sel = sel === i ? -1 : i; paint(); } else choose(i);
};
$('cells').onkeydown = e => {
  const i = slot(+e.target.dataset.i), p = S.photos[i], d = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key]; if (!p) return;
  if (d) { e.preventDefault(); pan(i, ...d); commit(); }
  if (e.key === '+' || e.key === '=' || e.key === '-') { zoom(i, p.z * (e.key === '-' ? .9 : 1.1)); commit(); }
};
let wheelT; art.addEventListener('wheel', e => {
  const b = e.target.closest('button'); if (!b) return; e.preventDefault();
  const i = slot(+b.dataset.i); if (!S.photos[i]) return; zoom(i, S.photos[i].z * Math.exp(-e.deltaY / 400)); clearTimeout(wheelT); wheelT = setTimeout(commit, 300);
}, { passive: false });
document.addEventListener('gesturestart', e => e.preventDefault());

$('zoom').oninput = e => zoom(sel, +e.target.value); $('zoom').onchange = commit;
$('rotate').onclick = () => { const p = S.photos[sel]; if (p) { p.rot = (p.rot + 1) % 4;[p.x, p.y] = [1 - p.y, p.x]; commit(); } };
$('replace').onclick = () => choose(sel);
$('remove').onclick = () => { S.photos[sel] = null; sel = -1; commit(); };

// ---------- adding photos ----------
let target = -1;
function choose(i) { target = i; $('file').value = ''; $('file').click(); }
$('add').onclick = () => choose(-1);
$('file').onchange = async e => {
  const files = [...e.target.files]; if (!files.length) return;
  toast(files.length > 1 ? `Adding ${files.length} photos…` : 'Adding photo…', 0);
  const ps = []; let bad = 0;
  for (const f of files.slice(0, 9)) try {
    const c = await decode(f), id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    imgs.set(id, c); put('p:' + id, await toBlob(c, .93)); ps.push({ id, x: .5, y: .5, z: 1, rot: 0 });
  } catch { bad++; }
  if (ps.length) {
    if (!S.photos.some(Boolean) && ps.length > LAYOUTS[S.layout][1].length)
      S.layout = Object.keys(LAYOUTS).find(k => k !== 'split' && LAYOUTS[k][1].length >= ps.length);
    const n = S.layout === 'split' ? 1 : LAYOUTS[S.layout][1].length;
    if (target >= 0) S.photos[target] = ps.shift();
    let extra = 0;
    for (const p of ps) { let i = 0; while (i < n && S.photos[i]) i++; if (i < n) S.photos[i] = p; else if (n === 1) S.photos[0] = p; else extra++; }
    toast(extra ? `${extra} didn't fit. Pick a layout with more openings.` : files.length > 9 ? 'Added the first 9 photos.' : '');
    navigator.storage?.persist?.().catch(() => { });
    commit(); panel();
  }
  if (bad) toast(`Couldn't open ${bad} of those files as a photo.`);
};

// ---------- controls ----------
const TABS = ['Looks', 'Layout', 'Frame', 'Mat', 'Wall', 'Size'];
const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const row = (...k) => el('div', { className: 'row' }, ...k);
const press = (b, on) => (b.setAttribute('aria-pressed', on), b);
const set = o => { Object.assign(S, o); if (o.layout) sel = -1; commit(); mark(); };
let marks = []; const mark = () => marks.forEach(([b, f]) => press(b, f()));
function opt(name, face, on, go, big) {
  const b = el('button', { className: 'opt' + (big ? ' big' : ''), onclick: go }, face, name); marks.push([b, on]); return b;
}
function slider(name, key, min, max, step) {
  const i = el('input', { type: 'range', id: 's-' + key, min, max, step, value: S[key] });
  i.oninput = () => { S[key] = +i.value; paint(); }; i.onchange = commit;
  return el('div', { className: 'sl' }, el('label', { htmlFor: i.id, textContent: name }), i);
}
function swatches(key, list, names) {
  const face = c => { const i = el('i'); i.style.background = c; return i; };
  const own = face(list.includes(S[key]) ? 'conic-gradient(#e33,#ec3,#3b5,#3bd,#34d,#c3c,#e33)' : S[key]);
  const input = el('input', { type: 'color', value: S[key], ariaLabel: 'Custom ' + key + ' colour' });
  const wrap = el('label', { className: 'opt' }, own, 'Custom', input); wrap.style.position = 'relative';
  input.oninput = () => { S[key] = input.value; own.style.background = input.value; paint(); mark(); }; input.onchange = commit;
  return row(...list.map((c, i) => opt(names[i], face(c), () => S[key] === c, () => set({ [key]: c }))), wrap);
}
const panels = {
  Looks: () => [row(...Object.entries(LOOKS).map(([n, l]) => {
    const r = ratio(), c = mk(208 * r, 208); c.style.width = 104 * r + 'px';
    draw(c.getContext('2d'), c.width, c.height, { ...S, ...l, photos: S.photos });
    return opt(n, c, () => Object.keys(l).every(k => S[k] === l[k]), () => set({ ...l }), true);
  }))],
  Layout: () => [
    row(...Object.entries(LAYOUTS).map(([k, [n, cells]]) => {
      const i = el('i');
      i.innerHTML = '<svg viewBox="0 0 40 40">' + cells.map(([x, y, w, h]) => `<rect x="${x * 42}" y="${y * 42}" width="${w * 42 - 2}" height="${h * 42 - 2}"/>`).join('') + '</svg>';
      return opt(n, i, () => S.layout === k, () => set({ layout: k }));
    })),
    el('div', { className: 'sl' }, ...[['One shared frame', false], ['Frame each', true]].map(([n, v]) => { const b = el('button', { textContent: n, onclick: () => set({ each: v }) }); marks.push([b, () => S.each === v]); return b; })),
    slider('Spacing', 'gap', 0, 12, .5)],
  Frame: () => [
    row(...Object.entries(FRAMES).map(([k, [n]]) => {
      const i = el('i'), c = mk(120, 120), g = c.getContext('2d'); c.style.width = '60px';
      g.fillStyle = '#fbfaf6'; g.fillRect(0, 0, 120, 120); if (k !== 'none') drawFrame(g, 14, 14, 300, 300, 44, k);
      i.append(c); return opt(n, i, () => S.frame === k, () => set({ frame: k }));
    })), slider('Thickness', 'fw', 1, 12, .25)],
  Mat: () => [swatches('mat', MATS, ['White', 'Cream', 'Stone', 'Grey', 'Black', 'Navy', 'Wine', 'Blush', 'Sky']), slider('Width', 'mw', 0, 24, .5)],
  Wall: () => [swatches('wall', WALLS, ['Plaster', 'White', 'Putty', 'Slate', 'Charcoal', 'Brick', 'Clay', 'Ochre', 'Denim', 'Mist']), slider('Margin', 'pad', 0, 22, .5)],
  Size: () => [row(...Object.entries(RATIOS).map(([k, r]) => {
    const i = el('i'); r = r || .75; const w = 24 * Math.min(1, r), h = 24 * Math.min(1, 1 / r);
    i.innerHTML = `<svg viewBox="0 0 24 24"><rect x="${12 - w / 2}" y="${12 - h / 2}" width="${w}" height="${h}" rx="1.5"/></svg>`;
    return opt(k === 'photo' ? 'Match photo' : k, i, () => S.ratio === k, () => set({ ratio: k }));
  }))],
};
function panel() {
  const old = $('panel').querySelector('.row')?.scrollLeft || 0, same = $('panel').dataset.t === tab;
  marks = []; $('panel').replaceChildren(...panels[tab]()); $('panel').dataset.t = tab; mark();
  if (same) $('panel').querySelector('.row').scrollLeft = old;
  $('panel').setAttribute('aria-label', tab);
  [...$('tabs').children].forEach(b => b.setAttribute('aria-selected', b.textContent === tab));
}
$('tabs').append(...TABS.map(n => { const b = el('button', { textContent: n, onclick: () => { tab = n; panel(); } }); b.setAttribute('role', 'tab'); return b; }));

// ---------- export ----------
let file = null, url = '';
$('save').onclick = async () => {
  $('save').disabled = true; toast('Preparing full size…', 0); await new Promise(r => setTimeout(r, 30));
  try {
    const r = ratio(), L = 3000, c = mk(r >= 1 ? L : L * r, r >= 1 ? L / r : L);
    draw(c.getContext('2d'), c.width, c.height, S);
    const blob = await toBlob(c, .95); if (!blob) throw 0;
    file = new File([blob], `mitre-${Date.now()}.jpg`, { type: 'image/jpeg' });
    URL.revokeObjectURL(url); url = URL.createObjectURL(file); $('outimg').src = url;
    const can = navigator.canShare?.({ files: [file] });
    $('outmsg').textContent = `${c.width} × ${c.height} pixels, no watermark. ` + (can ? 'Tap Save or share, then Save Image to put it in Photos.' : 'Tap Save or share to download it.');
    c.width = 0; $('out').showModal(); toast('');
  } catch { toast("Couldn't make the picture. Close other apps and try again."); }
  paint();
};
$('share').onclick = async () => {
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; }
    catch (e) { if (e.name !== 'AbortError') $('outmsg').textContent = "Sharing didn't open. Press and hold the picture, then choose Save to Photos."; return; }
  }
  el('a', { href: url, download: file.name }).click();
};
$('outx').onclick = () => $('out').close();

let toastT; function toast(m, ms = 3500) { clearTimeout(toastT); $('toast').textContent = m; if (m && ms) toastT = setTimeout(() => $('toast').textContent = '', ms); }

// ---------- start ----------
(async () => {
  panel(); paint();
  const saved = await get('state');
  if (saved) try {
    const s = JSON.parse(saved);
    if (LAYOUTS[s.layout] && FRAMES[s.frame] && s.ratio in RATIOS) {
      await Promise.all(s.photos.map(async (p, i) => { const b = p && await get('p:' + p.id); if (b) try { imgs.set(p.id, await decode(b)); return; } catch { } s.photos[i] = null; }));
      if (!past.length && base === JSON.stringify(S)) { S = { ...S, ...s }; base = JSON.stringify(S); }
    }
  } catch { }
  const keep = new Set([...imgs.keys()].map(i => 'p:' + i)); // tidy photos no longer in use
  for (const k of await store('readonly', s => s.getAllKeys()) || []) if (k.startsWith('p:') && !keep.has(k)) store('readwrite', s => s.delete(k));
  panel(); paint();
})();
const ios = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
try { $('hint').hidden = !ios || navigator.standalone || !!localStorage.mitreHint; } catch { }
$('hintx').onclick = () => { $('hint').hidden = true; try { localStorage.mitreHint = 1; } catch { } };
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => { });
}
