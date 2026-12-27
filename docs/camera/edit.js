// Editing tools that sit on top of the filters: hand adjustments, background blur, and the link to the AI worker
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mk = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const ctx = c => c.getContext('2d', { willReadFrequently: true }), at = p => new URL('vendor/' + p, import.meta.url).href;
export const DIALS = { strength: ['Filter', 0, 100, 100], light: ['Light', -100, 100, 0], contrast: ['Contrast', -100, 100, 0], shadows: ['Shadows', -100, 100, 0], highlights: ['Highlights', -100, 100, 0], warmth: ['Warmth', -100, 100, 0], color: ['Color', -100, 100, 0], grain: ['Film grain', 0, 100, 0] };
export const touched = a => !!a && Object.keys(DIALS).some(k => k !== 'strength' && a[k]);
export function tweak(img, a) { // tone on brightness alone, like the filters, so colours stay true
  if (!touched(a)) return img; const { data: d, width: w } = img, L = (a.light || 0) / 100, C = (a.contrast || 0) / 100, S = (a.shadows || 0) / 100, H = (a.highlights || 0) / 100, W = (a.warmth || 0) / 100 * .11, K = (a.color || 0) / 100, N = (a.grain || 0) / 100 * 20, scale = Math.max(1, Math.round(w / 1100));
  const tone = Float32Array.from({ length: 257 }, (_, i) => { let v = Math.min(1, i / 255) ** (2 ** (-L * .9)); v += C * .16 * Math.sin((v - .5) * 2 * Math.PI); v += S * .55 * v * (1 - v) ** 3 * 2.2; v += H * .5 * v ** 3 * (1 - v) * 2.4; return clamp(v, 0, 1) * 255; });
  const rnd = new Float32Array(8192); if (N) for (let i = 0; i < 8192; i++) rnd[i] = Math.random() + Math.random() - 1;
  for (let j = 0, i = 0; j < d.length; j += 4, i++) {
    let r = d[j], g = d[j + 1], b = d[j + 2]; const y = r * .3 + g * .59 + b * .11, f = y | 0, t = tone[f] + (tone[f + 1] - tone[f]) * (y - f), k = Math.min(3, t / Math.max(y, 1)); r *= k; g *= k; b *= k;
    if (W) { r *= 1 + W; b *= 1 - W; const e = t / Math.max(1, r * .3 + g * .59 + b * .11); r *= e; g *= e; b *= e; }
    if (K) { const s = Math.max(r, g, b), q = s > 0 ? (s - Math.min(r, g, b)) / s : 0, c = K > 0 ? 1 + K * .7 * (1 - q * .7) : 1 + K; r = t + (r - t) * c; g = t + (g - t) * c; b = t + (b - t) * c; }
    const top = Math.max(r, g, b); if (top > 255) { const m = (255 - t) / Math.max(1, top - t); r = t + (r - t) * m; g = t + (g - t) * m; b = t + (b - t) * m; }
    if (N) { const X = i % w / scale | 0, Y = (i / w | 0) / scale | 0, n = rnd[(X * 7919 + Y * 104729 + (X * Y & 1023)) & 8191] * N * (1 - Math.abs(t / 255 - .45)); r += n; g += n; b += n; }
    d[j] = r; d[j + 1] = g; d[j + 2] = b;
  }
  return img;
}
// ---------- background blur ----------
let cutter = null;
export async function cutOut(c, points) { // a soft outline of whatever is at the tapped points
  if (!cutter) { const { InteractiveSegmenter } = await import('./vendor/vision_bundle.mjs'); cutter = await InteractiveSegmenter.createFromOptions({ wasmLoaderPath: at('vision_wasm_internal.js'), wasmBinaryPath: at('vision_wasm_internal.wasm') }, { baseOptions: { modelAssetPath: at('touch.tflite'), delegate: 'CPU' }, outputConfidenceMasks: true, outputCategoryMask: false }); }
  const k = 512 / Math.max(c.width, c.height), t = mk(c.width * k, c.height * k), g = ctx(t); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, t.width, t.height); let sum = null, w, h;
  for (const p of points) { const r = cutter.segment(t, { keypoint: p }), m = r.confidenceMasks.at(-1), a = m.getAsFloat32Array(); w = m.width; h = m.height; if (!sum) sum = a.slice(); else for (let i = 0; i < a.length; i++) sum[i] = Math.max(sum[i], a[i]); r.close?.(); }
  const o = mk(w, h), im = new ImageData(w, h); let area = 0; for (let i = 0; i < sum.length; i++) { const v = clamp((sum[i] - .25) / .5, 0, 1); area += v; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = 255; im.data[i * 4 + 3] = v * 255; } ctx(o).putImageData(im, 0, 0); return { mask: o, area: area / sum.length };
}
export function blurBehind(c, mask) { // an even lens-like blur, with the subject left out so it doesn't smear into the background
  const w = c.width, h = c.height, k = Math.min(1, 720 / Math.max(w, h)), W = Math.round(w * k), H = Math.round(h * k), t = mk(W, H), g = ctx(t); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data, m = mk(W, H), q = ctx(m); q.imageSmoothingQuality = 'high'; q.drawImage(mask, 0, 0, W, H); const a = q.getImageData(0, 0, W, H).data, n = W * H, P = [0, 1, 2, 3].map(() => new Float32Array(n));
  for (let i = 0; i < n; i++) { const o = Math.max(.0005, 1 - Math.min(1, a[i * 4 + 3] / 160)), y = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11, z = o * (1 + 5 * (y / 255) ** 6); P[0][i] = d[i * 4] * z; P[1][i] = d[i * 4 + 1] * z; P[2][i] = d[i * 4 + 2] * z; P[3][i] = z; } // bright points weigh more, as they do through a real lens
  const r = Math.max(3, Math.round(Math.max(W, H) / 95)); for (const p of P) for (let i = 0; i < 2; i++) soften(p, W, H, r); const im = new ImageData(W, H); for (let i = 0; i < n; i++) { for (let z = 0; z < 3; z++) im.data[i * 4 + z] = P[z][i] / P[3][i]; im.data[i * 4 + 3] = 255; } g.putImageData(im, 0, 0);
  const top = mk(w, h), u = ctx(top); u.imageSmoothingQuality = 'high'; u.drawImage(mask, 0, 0, w, h); u.globalCompositeOperation = 'source-in'; u.drawImage(c, 0, 0); const o = ctx(c); o.imageSmoothingQuality = 'high'; o.drawImage(t, 0, 0, w, h); o.drawImage(top, 0, 0); top.width = 0; return c;
}
function soften(a, w, h, r) { const t = new Float32Array(a.length), m = 1 / (2 * r + 1); for (let y = 0; y < h; y++) { const p = y * w; let s = a[p] * (r + 1); for (let i = 1; i <= r; i++) s += a[p + Math.min(i, w - 1)]; for (let x = 0; x < w; x++) { t[p + x] = s * m; s += a[p + Math.min(x + r + 1, w - 1)] - a[p + Math.max(x - r, 0)]; } } for (let x = 0; x < w; x++) { let s = t[x] * (r + 1); for (let i = 1; i <= r; i++) s += t[Math.min(i, h - 1) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = s * m; s += t[Math.min(y + r + 1, h - 1) * w + x] - t[Math.max(y - r, 0) * w + x]; } } }
// ---------- AI worker ----------
let worker = null, rest;
export function ai(job, c, { mask = null, real = 1, tell = () => { } } = {}) {
  clearTimeout(rest); worker ||= new Worker(new URL('ai-worker.js', import.meta.url), { type: 'module' });
  return new Promise(async (ok, no) => {
    const end = () => { rest = setTimeout(() => { worker?.terminate(); worker = null; }, 45000); }, fail = e => { worker?.terminate(); worker = null; no(e instanceof Error ? e : new Error(e?.message || String(e))); };
    worker.onerror = fail; worker.onmessage = ({ data }) => { if (data.p !== undefined) return tell(data.p); if (data.error) return fail(data.error); const o = mk(data.out.width, data.out.height); ctx(o).drawImage(data.out, 0, 0); data.out.close?.(); window.aiGpu = data.gpu; end(); ok(o); };
    try { const bmp = await createImageBitmap(c), mb = mask && await createImageBitmap(mask); worker.postMessage({ job, bmp, mask: mb, real }, mb ? [bmp, mb] : [bmp]); } catch (e) { fail(e); }
  });
}
