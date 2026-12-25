// Puts a frame or a caption border round a finished shot, and the screen for choosing one.
const mk = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const FONT = '-apple-system,system-ui,"Segoe UI",Roboto,sans-serif', SERIF = '"New York",ui-serif,"Iowan Old Style",Georgia,serif', HAND = 'Noteworthy,"Bradley Hand","Segoe Print",cursive';
const WOOD = { // light tone, dark tone, grain, wall
  Oak: ['#d9b27c', '#c0935a', '#8a5f30', '#e8e6e1'], Walnut: ['#7a5239', '#573723', '#2f1b10', '#b8543f'],
  Black: ['#34353a', '#17181a', '', '#8a8d91'], White: ['#ffffff', '#e4e4e0', '', '#3b5674'], Brass: ['#efd48a', '#b08a3a', '', '#26282c'],
};
export const STYLES = ['Gallery', 'Strip', 'Dark strip', 'Border', 'Instant', 'Glow', ...Object.keys(WOOD)];

function text(g, s, x, y, size, max, { color = '#17181b', weight = 400, align = 'left', font = FONT } = {}) {
  if (!s) return; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle'; g.font = `${weight} ${size}px ${font}`;
  const w = g.measureText(s).width; if (w > max) g.font = `${weight} ${Math.max(size * .55, size * max / w)}px ${font}`; g.fillText(s, x, y, max);
}
function stack(g, rows, cx, cy, u, max, color, soft) { // centred lines
  rows = rows.filter(r => r[0]); const gap = 1.25, tall = rows.reduce((a, r) => a + r[1] * gap, 0); let y = cy - tall * u / 2;
  for (const [s, size, weight, font] of rows) { text(g, s, cx, y + size * gap * u / 2, size * u, max, { color: weight > 500 || font ? color : soft, weight, align: 'center', font }); y += size * gap * u; }
}
function moulding(g, x, y, w, h, f, [hi, lo, grain]) {
  [[x, y, 0, w, 0], [x + w, y, 1, h, .12], [x + w, y + h, 2, w, .2], [x, y + h, 3, h, .06]].forEach(([ox, oy, r, L, dark], n) => {
    g.save(); g.translate(ox, oy); g.rotate(r * Math.PI / 2); g.beginPath(); g.moveTo(0, 0); g.lineTo(L, 0); g.lineTo(L - f, f); g.lineTo(f, f); g.closePath(); g.clip();
    const q = g.createLinearGradient(0, 0, 0, f); q.addColorStop(0, lo); q.addColorStop(.18, hi); q.addColorStop(.75, hi); q.addColorStop(.86, lo); q.addColorStop(1, lo); g.fillStyle = q; g.fillRect(0, 0, L, f);
    if (grain) {
      let s = 7 + n * 13; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647; rnd(); rnd(); g.strokeStyle = grain;
      for (let i = 0; i < 11; i++) { const yy = f * rnd(), a = f * .05 * rnd(), k = (2 + 3 * rnd()) / (f * 14), p = rnd() * 6; g.globalAlpha = .12 + .22 * rnd(); g.lineWidth = f * (.012 + .035 * rnd()); g.beginPath(); for (let j = 0; j <= 40; j++) g.lineTo(L * j / 40, yy + a * Math.sin(L * j / 40 * k * 6.28 + p)); g.stroke(); }
      g.globalAlpha = 1;
    }
    g.fillStyle = `rgba(0,0,0,${dark})`; g.fillRect(0, 0, L, f); g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = Math.max(.5, f * .02); g.beginPath(); g.moveTo(0, 0); g.lineTo(f, f); g.moveTo(L, 0); g.lineTo(L - f, f); g.stroke(); g.restore();
  });
}
// info: { phone, details, note }, each may be empty
export function render(pic, style, info) {
  const w = pic.width, h = pic.height, u = Math.min(w, h) / 100, { phone, details, note } = info, any = phone || details || note;
  const make = (l, t, r, b) => { const c = mk(w + (l + r) * u, h + (t + b) * u), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; return [c, g, l * u, t * u]; };
  const lines = [[note, 4.4, 600], [phone, 3.7, note ? 400 : 600], [details, 3.2, 400]], tall = lines.reduce((a, r) => a + (r[0] ? r[1] * 1.25 : 0), 0);
  if (style === 'Gallery') { // a print on a white wall, with a small caption
    const rows = [note, phone, details].filter(Boolean).length, side = 17, [c, g, x, y] = make(side, 26, side, rows ? 24 + rows * 6 : 26), cx = c.width / 2; g.fillStyle = '#fcfcfb'; g.fillRect(0, 0, c.width, c.height); g.drawImage(pic, x, y); let ty = y + h + 9 * u; const ink = '#17181b';
    if (phone) { const size = 4.5 * u, a = 'Shot on ', f = q => `${q} ${size}px ${SERIF}`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = ink; g.font = f(400); const wa = g.measureText(a).width; g.font = f(700); const wb = Math.min(g.measureText(phone).width, w - wa); g.fillText(phone, cx - (wa + wb) / 2 + wa, ty, wb); g.font = f(400); g.fillText(a, cx - (wa + wb) / 2, ty); ty += 6.6 * u; }
    if (details) { text(g, details, cx, ty, 3.8 * u, w, { color: '#3c3f44', align: 'center', font: SERIF }); ty += 6.6 * u; }
    if (note) text(g, note, cx, ty, 3.8 * u, w, { color: '#6a6d73', align: 'center', font: SERIF }); return c;
  }
  if (style.endsWith('trip')) {
    const dark = style[0] === 'D', ink = dark ? '#f6f6f4' : '#17181b', soft = dark ? '#a7abb0' : '#6a6d73', band = any ? 15 : 5, [c, g] = make(0, 0, 0, band);
    g.fillStyle = dark ? '#111214' : '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(pic, 0, 0);
    const m = 5 * u, y = h + band * u / 2, both = (phone || note) && details, max = both ? w * .5 - m : w - 2 * m;
    if (phone && note) { text(g, phone, m, y - 2.6 * u, 4.1 * u, max, { color: ink, weight: 700 }); text(g, note, m, y + 2.8 * u, 3.3 * u, max, { color: soft }); } else text(g, phone || note, m, y, 4.3 * u, max, { color: ink, weight: 700 });
    text(g, details, both ? w - m : m, y, 3.4 * u, w - 2 * m - (both ? w * .5 - m : 0), { color: soft, align: both ? 'right' : 'left' }); return c;
  }
  if (style === 'Border' || style === 'Instant') {
    const inst = style === 'Instant', b = inst ? Math.max(22, tall + 8) : any ? tall + 8 : 6, [c, g, x, y] = make(6, 6, 6, b);
    g.fillStyle = inst ? '#fbfaf5' : '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(pic, x, y);
    if (inst) { g.strokeStyle = 'rgba(0,0,0,.15)'; g.lineWidth = .25 * u; g.strokeRect(x, y, w, h); }
    stack(g, inst ? [[note, 6.5, 400, HAND], ...lines.slice(1)] : lines, c.width / 2, y + h + b * u / 2, u, w, '#17181b', '#6a6d73'); return c;
  }
  if (style === 'Glow') {
    const b = any ? tall + 10 : 9, [c, g, x, y] = make(9, 9, 9, b); let s = pic; // shrink then grow, which blurs in every browser
    for (const n of [256, 64, 14, 60, 240]) { const t = mk(n, n * c.height / c.width), q = t.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(s, 0, 0, t.width, t.height); s = t; }
    g.drawImage(s, 0, 0, c.width, c.height); g.fillStyle = 'rgba(0,0,0,.38)'; g.fillRect(0, 0, c.width, c.height);
    const path = () => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, 3 * u) : g.rect(x, y, w, h); };
    g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 5 * u; g.shadowOffsetY = 1.5 * u; path(); g.fill(); g.restore();
    g.save(); path(); g.clip(); g.drawImage(pic, x, y); g.restore(); stack(g, lines, c.width / 2, y + h + b * u / 2, u, w, '#fff', '#ffffffd0'); return c;
  }
  const kind = WOOD[style], P = 9, F = 4.5, M = 9, foot = any ? Math.max(M, tall + 7) : M, [c, g, x, y] = make(P + F + M, P + F + M, P + F + M, P + F + foot), W = c.width, H = c.height;
  g.fillStyle = kind[3]; g.fillRect(0, 0, W, H); const q = g.createLinearGradient(0, 0, W, H); q.addColorStop(0, 'rgba(255,255,255,.13)'); q.addColorStop(1, 'rgba(0,0,0,.1)'); g.fillStyle = q; g.fillRect(0, 0, W, H);
  g.save(); g.shadowColor = 'rgba(0,0,0,.42)'; g.shadowBlur = 4 * u; g.shadowOffsetX = 1.1 * u; g.shadowOffsetY = 2 * u; g.fillStyle = '#fbfaf6'; g.fillRect(P * u, P * u, W - 2 * P * u, H - 2 * P * u); g.restore();
  moulding(g, P * u, P * u, W - 2 * P * u, H - 2 * P * u, F * u, kind);
  const i = (P + F) * u, d = 1.8 * u; for (const [x1, y1, ww, hh, a] of [[0, d, W - 2 * i, d, .28], [d, 0, d, H - 2 * i, .22]]) { const s = g.createLinearGradient(i, i, i + (x1 ? d : 0), i + (y1 ? d : 0)); s.addColorStop(0, `rgba(0,0,0,${a})`); s.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = s; g.fillRect(i, i, ww, hh); }
  const e = .35 * u; g.fillStyle = '#cfcdc6'; g.fillRect(x - e, y - e, w + 2 * e, h + 2 * e); g.drawImage(pic, x, y);
  stack(g, lines, W / 2, y + h + foot * u / 2, u, w, '#17181b', '#6a6d73'); return c;
}

// ---------- screen ----------
const mem = (k, x) => { try { if (x === undefined) return localStorage['sight-' + k]; localStorage['sight-' + k] = x; } catch { } };
const D = document.createElement('dialog'); D.id = 'framer'; D.setAttribute('aria-label', 'Frame this shot');
D.innerHTML = `<header><button id="fback">Back</button><button id="fsave" class="go">Save framed</button></header>
<div id="fview"><canvas id="fcv" role="img" aria-label="Preview of the framed shot"></canvas></div>
<div id="fstyles"></div>
<div id="fshow"><button data-k="phone">Phone</button><button data-k="date">Date</button><button data-k="time">Time</button><button data-k="zoom">Settings</button></div>
<div id="ftext"><label for="fphone">Phone</label><input id="fphone" maxlength="40" autocomplete="off" placeholder="iPhone 16 Pro">
<label for="fnote">Note</label><input id="fnote" maxlength="60" autocomplete="off" placeholder="Add a title or place"></div><p id="fmsg" role="status"></p>`;
document.body.append(D);
const $ = id => document.getElementById(id), device = /iPad/.test(navigator.userAgent) ? 'iPad' : /iPhone/.test(navigator.userAgent) ? 'iPhone' : '';
let shot, big, mid, tiny, style = STYLES.includes(mem('style')) ? mem('style') : 'Gallery', file = null, timer, turn = 0, send;
const on = { phone: true, date: true, time: false, zoom: true }; try { Object.assign(on, JSON.parse(mem('show') || '{}')); } catch { }
$('fphone').value = mem('phone') ?? device;
if (!mem('phone') && !device) navigator.userAgentData?.getHighEntropyValues?.(['model']).then(m => { if (m.model && !$('fphone').value) { $('fphone').value = m.model; if (D.open) draw(); } }).catch(() => { });
const info = () => {
  const d = new Date(shot.id), f = o => d.toLocaleString(undefined, o);
  return { phone: on.phone ? $('fphone').value.trim() : '', note: $('fnote').value.trim(), details: [on.zoom && shot.exp && shot.exp.toFixed(1) + ' s', on.zoom && shot.z && shot.z.toFixed(1) + '×', on.date && f({ day: 'numeric', month: 'short', year: 'numeric' }), on.time && f({ hour: 'numeric', minute: '2-digit' })].filter(Boolean).join('  ·  ') };
};
const scaled = (s, max) => { const w = s.naturalWidth || s.width, h = s.naturalHeight || s.height, k = Math.min(1, max / Math.max(w, h)), c = mk(w * k, h * k), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, c.width, c.height); return c; };
function put(to, from) { to.width = from.width; to.height = from.height; to.getContext('2d').drawImage(from, 0, 0); }
function draw() {
  put($('fcv'), render(mid, style, info()));
  [...$('fstyles').children].forEach((b, i) => { b.setAttribute('aria-pressed', STYLES[i] === style); put(b.firstChild, render(tiny, STYLES[i], info())); });
  for (const b of $('fshow').children) { b.setAttribute('aria-pressed', !!on[b.dataset.k]); if (b.dataset.k === 'zoom') b.hidden = !shot.z; }
  file = null; $('fsave').disabled = true; clearTimeout(timer); const me = ++turn; // full size is made ahead, since iPhone only shares straight after a tap
  timer = setTimeout(async () => {
    const c = render(big, style, info()), blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .95)); c.width = 0; if (me !== turn) return;
    if (!blob) { $('fmsg').textContent = "Couldn't make the full-size picture. Close other apps and try again."; return; }
    file = new File([blob], `sightline-${shot.id}-framed.jpg`, { type: 'image/jpeg' }); $('fsave').disabled = false;
  }, 350);
}
$('fstyles').append(...STYLES.map(s => { const b = document.createElement('button'); b.append(mk(1, 1), s); b.onclick = () => { style = s; mem('style', s); draw(); }; return b; }));
$('fshow').onclick = e => { const k = e.target.dataset.k; if (k) { on[k] = !on[k]; mem('show', JSON.stringify(on)); draw(); } };
$('fphone').oninput = () => { mem('phone', $('fphone').value); draw(); }; $('fnote').oninput = draw;
for (const i of ['fphone', 'fnote']) $(i).onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
$('fback').onclick = () => D.close(); D.onclose = () => { turn++; clearTimeout(timer); for (const c of [big, mid, tiny]) if (c) c.width = 0; file = null; };
$('fsave').onclick = async () => { if (file) $('fmsg').textContent = await send(file) || ''; };
export async function openFramer(s, sender) {
  send = sender; const im = new Image(); im.src = s.url; await im.decode(); shot = s;
  big = scaled(im, 2900); mid = scaled(big, 900); tiny = scaled(mid, 150); $('fnote').value = '';
  $('fmsg').textContent = !mem('phone') && device ? `Type your exact ${device} model once and it will be remembered.` : ''; D.showModal(); $('fback').blur(); draw();
}
