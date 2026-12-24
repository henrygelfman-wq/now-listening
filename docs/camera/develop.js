// Finishes a photo: picks a look for the scene, corrects light, cleans noise and sharpens.
// The aim is a photo that looks like the scene did. Tone is changed on brightness alone, so hues stay put,
// and colour is only added where it is weak, so strong colours never turn neon.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// con contrast, sat colour for muted areas, warm red against blue, lift shadows, sharp, css a close match for the live view
export const LOOKS = {
  Portrait: { con: .025, sat: .03, warm: .008, lift: .05, sharp: .35, css: 'brightness(1.02) contrast(1.01) saturate(1.02)' },
  Companion: { con: .05, sat: .08, warm: .004, lift: .05, sharp: .6, css: 'brightness(1.01) contrast(1.03) saturate(1.05)' },
  Fresh: { con: .045, sat: .11, warm: .01, lift: .05, sharp: .55, css: 'brightness(1.03) contrast(1.02) saturate(1.07)' },
  Golden: { con: .045, sat: .06, warm: .012, lift: .04, sharp: .45, css: 'contrast(1.03) saturate(1.04)' },
  'Open air': { con: .06, sat: .11, warm: 0, lift: .04, sharp: .55, css: 'contrast(1.04) saturate(1.07)' },
  'Night glow': { con: .03, sat: .04, warm: 0, lift: .06, sharp: .2, css: 'brightness(1.1) contrast(1.01) saturate(1.02)' },
  Crisp: { con: .06, sat: .05, warm: 0, lift: .04, sharp: .6, css: 'contrast(1.04) saturate(1.03)' },
};
export function measure({ data }) {
  const n = data.length / 4, hist = new Uint32Array(256), grey = [0, 0, 0]; let light = 0, gold = 0, nature = 0, greys = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2], l = .3 * r + .59 * g + .11 * b, top = Math.max(r, g, b), sat = top ? (top - Math.min(r, g, b)) / top : 0;
    hist[l | 0]++; light += l / n;
    if (sat < .16 && l > 60 && l < 235) { greys++; grey[0] += r; grey[1] += g; grey[2] += b; } // things that ought to be neutral
    if (r > 130 && r > g && g > b * 1.15 && sat > .4) gold += 1 / n;
    if (sat > .18 && ((g >= r && g > b) || (b > r && b >= g && l > 70))) nature += 1 / n;
  }
  const at = q => { let s = 0; for (let i = 0; i < 256; i++) if ((s += hist[i]) >= q * n) return i; return 255; };
  return { light, grey: greys > n * .08 ? grey.map(c => c / greys) : null, gold, nature, lo: at(.005), hi: at(.995), mid: at(.5), q1: at(.2), q3: at(.8) };
}
export function pickLook(m, kind) {
  if (m.light < 52) return 'Night glow';
  if (kind === 'person') return 'Portrait'; if (kind === 'food') return 'Fresh'; if (kind === 'animal') return 'Companion';
  if (m.gold > .3) return 'Golden';
  return m.nature > .32 ? 'Open air' : 'Crisp';
}
// How much fine detail there is compared with broad edges: about .25 is badly blurred, .33 and up is sharp.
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
  // Light: only fix what is off. A photo that already uses the full range is left nearly alone.
  const lo = Math.min(m.lo, 16) * .45, hi = 255 - Math.min(255 - m.hi, night ? 60 : 40) * .4, mid = clamp((m.mid - lo) / (hi - lo), .03, .97);
  const goal = night ? clamp(mid * 2.6, .22, .4) : clamp(mid, .4, .58), gamma = clamp(1 + (Math.log(goal) / Math.log(mid) - 1) * .6, night ? .56 : .84, 1.08);
  const spread = (m.q3 - m.q1) / 255, con = L.con * clamp(1.5 - spread * 1.6, .25, 1.2); // punchy scenes need less contrast
  const tone = Float32Array.from({ length: 256 }, (_, i) => { let v = clamp((i - lo) / (hi - lo), 0, 1) ** gamma; v += con * Math.sin((v - .5) * 2 * Math.PI) * (v > .5 ? .7 : .45); v += L.lift * v * (1 - v) ** 4 * 4; return clamp(v, 0, 1) * 255; });
  // Colour cast: judged only from things that should be grey, and only partly removed
  let cast = [1, 1, 1]; if (m.grey) { const a = (m.grey[0] + m.grey[1] + m.grey[2]) / 3, much = name === 'Golden' || night ? .1 : .3; cast = m.grey.map(c => clamp(1 + (a / c - 1) * much, .975, 1.025)); }
  const mul = [cast[0] * (1 + L.warm), cast[1], cast[2] * (1 - L.warm)], even = .3 * mul[0] + .59 * mul[1] + .11 * mul[2];
  const Y = new Float32Array(n); for (let i = 0, j = 0; i < n; i++, j += 4) Y[i] = .3 * data[j] + .59 * data[j + 1] + .11 * data[j + 2];
  const soft = blur(Y, w, h, Math.max(1, Math.round(Math.min(w, h) / 1100))), floor = night ? 6 : 2.5;
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    const y0 = Y[i], d = y0 - soft[i], a = Math.abs(d); // small differences are noise and get smoothed, real edges get sharpened a little
    const e = a < floor ? -d * (night ? .6 : .25) * (1 - a / floor) : clamp(d * L.sharp * (1 - floor / a), -8, 8);
    const at = clamp(y0, 0, 254.99), f = at | 0, y1 = clamp(tone[f] + (tone[f + 1] - tone[f]) * (at - f) + e, 0, 255);
    const gain = Math.min(y1 / Math.max(y0, 1), 2.4) / even; let R = data[j] * gain * mul[0], G = data[j + 1] * gain * mul[1], B = data[j + 2] * gain * mul[2];
    const top = Math.max(R, G, B), low = Math.min(R, G, B), s = top > 0 ? (top - low) / top : 0, skin = R > G && G > B && s > .12 && s < .65;
    let k = 1 + L.sat * (skin ? .3 : 1) * Math.max(0, 1 - s * 1.5) * Math.min(1, s * 8); // greys stay grey, strong colours stay as they are
    if (gain > 1) k *= 1 - .22 * Math.min(1, gain - 1); // brightened shadows would otherwise look too colourful
    R = y1 + (R - y1) * k; G = y1 + (G - y1) * k; B = y1 + (B - y1) * k;
    // near white, slow down smoothly rather than clip, but never dim what was already bright
    const peak = Math.max(R, G, B), was = Math.max(data[j], data[j + 1], data[j + 2]), knee = Math.max(225, was); if (peak > knee) { const room = 255 - knee, over = peak - knee, f = (knee + (room > 0 ? room * over / (over + room) : 0)) / peak; R *= f; G *= f; B *= f; }
    data[j] = R; data[j + 1] = G; data[j + 2] = B;
  }
  return img;
}
