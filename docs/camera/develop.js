// Finishes a photo: picks a filter for the scene, corrects light, grades colour, cleans noise and sharpens.
// Tone is changed on brightness alone, so hues stay put. Each filter then turns colours down or keeps them by hue:
// the mood comes from quiet surroundings and deep shadows with one or two colours left alive, never from adding colour.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// ev overall brightness, con contrast, clar local contrast, lift shadows, sharp
// hues: how much of each colour to keep, as [hue, amount] points round the colour wheel
// dark / bright: tint for shadows and highlights as [red, blue], in 0-255 steps
// css: a rough match for the live view
export const LOOKS = {
  'After dark': { ev: .78, con: .085, clar: .3, lift: .015, sharp: .5, hues: [[0, 1.12], [20, 1.1], [27, .8], [35, .24], [48, .13], [80, .14], [130, .3], [175, .42], [215, .42], [265, .35], [320, .6], [345, 1.05]], dark: [-4, 5], bright: [-4, 3], css: 'brightness(.9) contrast(1.15) saturate(.5)' },
  Slate: { ev: .86, con: .075, clar: .26, lift: .03, sharp: .55, hues: [[0, 1.02], [22, .92], [35, .5], [55, .36], [90, .36], [140, .4], [200, .5], [240, .5], [300, .55], [345, .98]], dark: [-3, 4], bright: [-1, 1], css: 'brightness(.94) contrast(1.12) saturate(.62)' },
  Portrait: { ev: .92, con: .05, clar: .1, lift: .035, sharp: .32, hues: [[0, .94], [15, .95], [35, .9], [50, .68], [90, .5], [140, .48], [200, .58], [240, .58], [300, .65], [345, .92]], dark: [-2, 3], bright: [1, -1], css: 'brightness(.97) contrast(1.06) saturate(.82)' },
  Wild: { ev: .9, con: .065, clar: .22, lift: .03, sharp: .6, hues: [[0, 1], [25, .97], [42, .84], [60, .58], [95, .46], [140, .44], [200, .56], [240, .56], [300, .6], [345, .98]], dark: [-2, 3], bright: [1, -1], css: 'brightness(.95) contrast(1.09) saturate(.75)' },
  Forest: { ev: .84, con: .07, clar: .24, lift: .03, sharp: .55, hues: [[0, 1.05], [25, 1], [42, .78], [62, .58], [95, .55], [140, .58], [195, .66], [235, .64], [300, .7], [345, 1.02]], dark: [-3, 3], bright: [1, -1], css: 'brightness(.92) contrast(1.1) saturate(.72)' },
  Ember: { ev: .88, con: .065, clar: .2, lift: .025, sharp: .45, hues: [[0, 1.05], [28, 1], [45, .86], [65, .62], [110, .42], [190, .5], [240, .52], [300, .7], [345, 1.03]], dark: [-2, 3], bright: [1, -2], css: 'brightness(.94) contrast(1.09) saturate(.88)' },
  Table: { ev: .94, con: .06, clar: .2, lift: .035, sharp: .5, hues: [[0, 1.04], [28, 1], [50, .9], [75, .76], [115, .68], [190, .5], [240, .48], [300, .7], [345, 1.02]], dark: [0, 1], bright: [1, -1], css: 'brightness(.98) contrast(1.07) saturate(.9)' },
  Natural: { ev: 1, con: .05, clar: 0, lift: .04, sharp: .5, hues: null, sat: .06, dark: [0, 0], bright: [0, 0], css: 'contrast(1.03) saturate(1.03)' },
  Mono: { ev: .88, con: .085, clar: .32, lift: .02, sharp: .55, hues: [[0, 0]], dark: [0, 0], bright: [0, 0], css: 'grayscale(1) contrast(1.15) brightness(.95)' },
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
export const isDark = m => m.light < 62;
export function pickLook(m, kind) {
  if (kind === 'person') return 'Portrait'; if (kind === 'food') return 'Table'; if (kind === 'animal') return 'Wild';
  if (isDark(m)) return 'After dark';
  if (m.gold > .3) return 'Ember';
  return m.nature > .32 ? 'Forest' : 'Slate';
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
function local(Y, w, h) { // brightness of the wider surroundings, worked out small and read back smoothly
  const q = Math.max(1, Math.round(Math.min(w, h) / 160)), sw = Math.ceil(w / q), sh = Math.ceil(h / q), a = new Float32Array(sw * sh);
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { let s = 0, c = 0; for (let j = 0; j < q; j += q > 4 ? 2 : 1) for (let i = 0; i < q; i += q > 4 ? 2 : 1) { const X = x * q + i, V = y * q + j; if (X < w && V < h) { s += Y[V * w + X]; c++; } } a[y * sw + x] = s / c; }
  const b = blur(a, sw, sh, 7), out = new Float32Array(w * h);
  for (let y = 0, i = 0; y < h; y++) { const v = clamp((y + .5) / q - .5, 0, sh - 1), y0 = v | 0, fy = v - y0, p = y0 * sw, r = Math.min(sh - 1, y0 + 1) * sw;
    for (let x = 0; x < w; x++, i++) { let u = (x + .5) / q - .5; if (u < 0) u = 0; else if (u > sw - 1) u = sw - 1; const x0 = u | 0, x1 = x0 + 1 < sw ? x0 + 1 : x0, fx = u - x0, t = b[p + x0] + (b[p + x1] - b[p + x0]) * fx, d = b[r + x0] + (b[r + x1] - b[r + x0]) * fx; out[i] = t + (d - t) * fy; } }
  return out;
}
export function develop(img, name, m) { // changes img in place
  const L = LOOKS[name], { data, width: w, height: h } = img, n = w * h, night = isDark(m), moody = name === 'After dark';
  const [dr, db] = L.dark, [br, bb] = L.bright, keep = new Float32Array(361); if (L.hues) for (let d = 0; d <= 360; d++) { // smooth curve through the hue points
    const H = L.hues; let i = H.length - 1; while (i > 0 && H[i][0] > d) i--; const a = H[i], b = H[(i + 1) % H.length], gap = (b[0] - a[0] + 360) % 360 || 360, t = (d - a[0]) / gap; keep[d] = a[1] + (b[1] - a[1]) * t * t * (3 - 2 * t); }
  // Light: only fix what is off. A photo that already uses the full range is left nearly alone.
  const lo = Math.min(m.lo, 16) * .45, hi = 255 - Math.min(255 - m.hi, night ? 90 : 40) * (night ? .6 : .4), mid = clamp((m.mid - lo) / (hi - lo), .03, .97);
  const goal = (moody ? clamp(mid * 1.6, .1, .3) : night ? clamp(mid * 2.6, .22, .4) : clamp(mid, .4, .58)) * L.ev, gamma = clamp(1 + (Math.log(goal) / Math.log(mid) - 1) * .7, night ? .56 : .84, 1.25);
  const spread = (m.q3 - m.q1) / 255, con = L.con * clamp(1.5 - spread * 1.6, .25, 1.2); // punchy scenes need less contrast
  const tone = Float32Array.from({ length: 256 }, (_, i) => { let v = clamp((i - lo) / (hi - lo), 0, 1) ** gamma; v += con * Math.sin((v - .5) * 2 * Math.PI) * (v > .5 ? .7 : .45); v += L.lift * v * (1 - v) ** 4 * 4; return clamp(v, 0, 1) * 255; });
  // Colour cast: judged only from things that should be grey, and only partly removed
  let cast = [1, 1, 1]; if (m.grey) { const a = (m.grey[0] + m.grey[1] + m.grey[2]) / 3, much = name === 'Ember' ? .1 : .3; cast = m.grey.map(c => clamp(1 + (a / c - 1) * much, .975, 1.025)); }
  const mul = cast, even = .3 * mul[0] + .59 * mul[1] + .11 * mul[2];
  const Y = new Float32Array(n); for (let i = 0, j = 0; i < n; i++, j += 4) Y[i] = .3 * data[j] + .59 * data[j + 1] + .11 * data[j + 2];
  const soft = blur(Y, w, h, Math.max(1, Math.round(Math.min(w, h) / 1100))), floor = night ? 6 : 2.5, wide = L.clar ? local(Y, w, h) : null, amt = new Float32Array(257), sh = new Float32Array(257), hl = new Float32Array(257);
  for (let i = 0; i < 257; i++) { const v = Math.min(1, i / 255); amt[i] = L.clar * Math.sin(Math.PI * v) ** .7 || 0; sh[i] = (1 - v) ** 3 * Math.min(1, v * 14); hl[i] = v * v * (1 - v) * 4; }
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    const y0 = Y[i], d = y0 - soft[i], a = Math.abs(d); // small differences are noise and get smoothed, real edges get sharpened a little
    const e = a < floor ? -d * (night ? .6 : .25) * (1 - a / floor) : clamp(d * L.sharp * (1 - floor / a), -8, 8);
    const at = clamp(y0, 0, 254.99), f = at | 0, t0 = tone[f] + (tone[f + 1] - tone[f]) * (at - f), y1 = clamp(t0 + e + (wide ? clamp(y0 - wide[i], -45, 45) * amt[t0 | 0] : 0), 0, 255);
    const gain = Math.min(y1 / Math.max(y0, 1), 2.4) / even; let R = data[j] * gain * mul[0], G = data[j + 1] * gain * mul[1], B = data[j + 2] * gain * mul[2];
    const top = Math.max(R, G, B), low = Math.min(R, G, B), s = top > 0 ? (top - low) / top : 0, skin = R > G && G > B && s > .12 && s < .65;
    let k;
    if (L.hues) {
      const span = top - low; let H = 0; if (span > .5) { H = top === R ? (G - B) / span : top === G ? 2 + (B - R) / span : 4 + (R - G) / span; if (H < 0) H += 6; }
      k = keep[H * 60 | 0]; if (k > 1) k = 1 + (k - 1) * Math.max(0, 1 - s * .9);
    } else k = 1 + L.sat * (skin ? .3 : 1) * Math.max(0, 1 - s * 1.5) * Math.min(1, s * 8); // greys stay grey, strong colours stay as they are
    if (gain > 1) k *= 1 - .22 * Math.min(1, gain - 1); // brightened shadows would otherwise look too colourful
    R = y1 + (R - y1) * k; G = y1 + (G - y1) * k; B = y1 + (B - y1) * k;
    const v = y1 | 0; R += dr * sh[v] + br * hl[v]; B += db * sh[v] + bb * hl[v]; // never tint pure black or white
    // near white, slow down smoothly rather than clip, but never dim what was already bright
    const peak = Math.max(R, G, B), was = Math.max(data[j], data[j + 1], data[j + 2]), knee = Math.max(225, was); if (peak > knee) { const room = 255 - knee, over = peak - knee, f = (knee + (room > 0 ? room * over / (over + room) : 0)) / peak; R *= f; G *= f; B *= f; }
    data[j] = R; data[j + 1] = G; data[j + 2] = B;
  }
  return img;
}
