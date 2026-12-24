// Finishes a photo: picks a look for the scene, corrects light and colour, cleans noise and sharpens.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// con contrast, sat colour, warm red against blue, lift shadows, vig darker corners, sharp, css a close match for the live view
export const LOOKS = {
  Portrait: { con: .07, sat: .06, warm: .025, lift: .07, vig: .1, sharp: .55, css: 'brightness(1.03) contrast(1.03) saturate(1.06) sepia(.04)' },
  Companion: { con: .13, sat: .15, warm: .015, lift: .05, vig: .08, sharp: .95, css: 'contrast(1.08) saturate(1.14)' },
  Fresh: { con: .11, sat: .24, warm: .035, lift: .06, vig: .06, sharp: .85, css: 'brightness(1.04) contrast(1.06) saturate(1.22) sepia(.04)' },
  Golden: { con: .11, sat: .18, warm: .06, lift: .03, vig: .1, sharp: .7, css: 'contrast(1.06) saturate(1.16) sepia(.1)' },
  'Open air': { con: .15, sat: .26, warm: -.005, lift: .03, vig: .05, sharp: .85, css: 'contrast(1.1) saturate(1.24)' },
  'Night glow': { con: .1, sat: .1, warm: .01, lift: .13, vig: .06, sharp: .35, css: 'brightness(1.15) contrast(1.05) saturate(1.1)' },
  Crisp: { con: .16, sat: .1, warm: 0, lift: .04, vig: .05, sharp: 1, css: 'contrast(1.11) saturate(1.09)' },
};
export function measure({ data }) {
  const n = data.length / 4, hist = new Uint32Array(256), mean = [0, 0, 0]; let light = 0, gold = 0, nature = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2], l = .3 * r + .59 * g + .11 * b, top = Math.max(r, g, b), sat = top ? (top - Math.min(r, g, b)) / top : 0;
    hist[l | 0]++; light += l / n; mean[0] += r / n; mean[1] += g / n; mean[2] += b / n;
    if (r > 130 && r > g && g > b * 1.15 && sat > .4) gold += 1 / n;
    if (sat > .18 && ((g >= r && g > b) || (b > r && b >= g && l > 70))) nature += 1 / n;
  }
  const at = q => { let s = 0; for (let i = 0; i < 256; i++) if ((s += hist[i]) >= q * n) return i; return 255; };
  return { light, mean, gold, nature, lo: at(.004), hi: at(.996), mid: at(.5) };
}
export function pickLook(m, kind) {
  if (m.light < 52) return 'Night glow';
  if (kind === 'person') return 'Portrait'; if (kind === 'food') return 'Fresh'; if (kind === 'animal') return 'Companion';
  if (m.gold > .28 && m.mean[0] > m.mean[2] * 1.25) return 'Golden';
  return m.nature > .32 ? 'Open air' : 'Crisp';
}
// How much fine detail there is compared with broad edges: about .25 is badly blurred, .45 and up is crisp.
export function crispness({ data, width: w, height: h }) {
  let a = 0, b = 0; for (let y = 2; y < h; y += 2) for (let x = 0; x < w - 4; x++) { const i = (y * w + x) * 4 + 1, d = Math.abs(data[i] - data[i + 16]); if (d > 14) { b += d; a += Math.abs(data[i] - data[i + 4]); } }
  return { ratio: b ? a / b : 1, detail: a / (w * h / 2), sure: b / (w * h / 2) > 1.2 };
}
function blur(src, w, h, r) { // two quick box passes each way
  let a = src, b = new Float32Array(src.length); const n = 2 * r + 1;
  for (let p = 0; p < 2; p++) {
    for (let y = 0; y < h; y++) { const o = y * w; let s = 0; for (let i = -r; i <= r; i++) s += a[o + clamp(i, 0, w - 1)]; for (let x = 0; x < w; x++) { b[o + x] = s / n; s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
    if (a === src) a = new Float32Array(src.length);
    const s = new Float32Array(w); for (let i = -r; i <= r; i++) { const o = clamp(i, 0, h - 1) * w; for (let x = 0; x < w; x++) s[x] += b[o + x]; }
    for (let y = 0; y < h; y++) { const o = y * w, add = Math.min(h - 1, y + r + 1) * w, cut = Math.max(0, y - r) * w; for (let x = 0; x < w; x++) { a[o + x] = s[x] / n; s[x] += b[add + x] - b[cut + x]; } }
  }
  return a;
}
export function develop(img, name, m) { // changes img in place
  const L = LOOKS[name], { data, width: w, height: h } = img, n = w * h, night = name === 'Night glow';
  // light: stretch gently to full range, then nudge the middle
  const lo = Math.min(m.lo, 22) * .85, hi = Math.max(m.hi, night ? 150 : 205) + (255 - Math.max(m.hi, 205)) * .15, goal = night ? 84 : 118;
  const gamma = clamp(Math.log(goal / 255) / Math.log(clamp((m.mid - lo) / (hi - lo), .08, .92)), night ? .68 : .86, 1.12);
  // colour cast: take out part of it, but leave warm light alone
  const avg = (m.mean[0] + m.mean[1] + m.mean[2]) / 3, fix = name === 'Golden' ? 0 : .3, cast = m.mean.map(c => clamp(1 + (avg / Math.max(1, c) - 1) * fix, .95, 1.05));
  const lut = [1 + L.warm, 1, 1 - L.warm].map((t, c) => Uint8ClampedArray.from({ length: 256 }, (_, i) => {
    let v = clamp((i * cast[c] - lo) / (hi - lo), 0, 1) ** gamma; v += L.con * Math.sin((v - .5) * 2 * Math.PI) / Math.PI * 1.2; v += L.lift * (1 - v) ** 3 * v * 4;
    return clamp(v * t, 0, 1) * 255 + .5;
  }));
  const Y = new Float32Array(n); for (let i = 0, j = 0; i < n; i++, j += 4) Y[i] = .3 * data[j] + .59 * data[j + 1] + .11 * data[j + 2];
  const r = Math.max(1, Math.round(Math.min(w, h) / 1100)), soft = blur(Y, w, h, r), floor = night ? 7 : 2.5, cx = w / 2, cy = h / 2, far = cx * cx + cy * cy;
  for (let y = 0, i = 0, j = 0; y < h; y++) for (let x = 0; x < w; x++, i++, j += 4) {
    const d = Y[i] - soft[i], a = Math.abs(d); // small differences are noise and get smoothed, real edges get sharpened
    const e = a < floor ? -d * (night ? .7 : .35) * (1 - a / floor) : clamp(d * L.sharp * (1 - floor / a), -26, 26);
    let R = lut[0][clamp(data[j] + e + .5 | 0, 0, 255)], G = lut[1][clamp(data[j + 1] + e + .5 | 0, 0, 255)], B = lut[2][clamp(data[j + 2] + e + .5 | 0, 0, 255)];
    const top = Math.max(R, G, B), s = top ? (top - Math.min(R, G, B)) / top : 0, l = .3 * R + .59 * G + .11 * B, skin = R > G && G > B && s < .6 ? .55 : 1;
    const k = 1 + L.sat * (1 - s) * 1.5 * skin, v = 1 - L.vig * (((x - cx) ** 2 + (y - cy) ** 2) / far) ** 1.6;
    data[j] = (l + (R - l) * k) * v; data[j + 1] = (l + (G - l) * k) * v; data[j + 2] = (l + (B - l) * k) * v;
  }
  return img;
}
