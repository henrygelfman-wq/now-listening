// AI photo tools, run off the main thread so the app stays smooth. The models are on the phone; no picture leaves it.
import * as ort from './vendor/ort.mjs';
const here = p => new URL('vendor/' + p, import.meta.url).href; ort.env.wasm.wasmPaths = { mjs: here('ort-wasm-simd-threaded.asyncify.mjs'), wasm: here('ort-wasm-simd-threaded.asyncify.wasm') }; ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error';
const made = {}; let gpu = null; // gpu: null until checked
async function model(name, wantGpu) {
  if (made[name]) return made[name];
  const data = new Uint8Array(await (await fetch(here(name + '.onnx'))).arrayBuffer());
  if (wantGpu) { try { gpu = !!(navigator.gpu && await navigator.gpu.requestAdapter()); if (gpu) return made[name] = await ort.InferenceSession.create(data, { executionProviders: ['webgpu'] }); } catch (e) { gpu = false; console.warn('No graphics help for AI, using the processor', e); } }
  return made[name] = await ort.InferenceSession.create(data, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
}
const mk = (w, h) => new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))), ctx = c => c.getContext('2d', { willReadFrequently: true });
const tell = p => postMessage({ p });
function floats(d, n, f) { const o = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) o[c * n + i] = f(d[i * 4 + c]); return o; }

// Detail: rebuilds texture and clears noise, tile by tile, then blends with the real picture so it stays believable
async function detail(bmp, real) { // real: how much true detail the picture has, 0 to 1 of its width
  let s = await model('detail', true); const w = bmp.width, h = bmp.height, budget = gpu ? 1.1e6 : 2e5, k = Math.min(real, 1, Math.sqrt(budget / (w * h))), iw = Math.round(w * k), ih = Math.round(h * k), grow = Math.max(1, Math.min(gpu ? 1.5 : 1.25, 2600 / w, Math.sqrt(9e6 / (w * h)))), W = Math.round(w * grow), H = Math.round(h * grow);
  const inp = mk(iw, ih), ig = ctx(inp); ig.imageSmoothingQuality = 'high'; ig.drawImage(bmp, 0, 0, iw, ih); const ai = mk(W, H), ag = ctx(ai); ag.imageSmoothingQuality = 'high';
  const T = gpu ? 192 : 128, P = 10, step = T - 2 * P, sx = W / iw, sy = H / ih, nx = Math.ceil(iw / step), ny = Math.ceil(ih / step); let done = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = i * step, y = j * step, tw = Math.min(step, iw - x), th = Math.min(step, ih - y), t = mk(T, T), tg = ctx(t); // edges repeat so borders come out clean
    const bx = Math.max(0, Math.min(iw - T, x - P)), by = Math.max(0, Math.min(ih - T, y - P)); tg.drawImage(inp, 0, 0, 1, 1, 0, 0, T, T); tg.drawImage(inp, bx, by, Math.min(T, iw), Math.min(T, ih), 0, 0, Math.min(T, iw), Math.min(T, ih));
    const feed = floats(tg.getImageData(0, 0, T, T).data, T * T, v => v / 255); let r;
    try { r = (await s.run({ x: new ort.Tensor('float32', feed, [1, 3, T, T]) })).y; } catch (e) { if (!gpu) throw e; gpu = false; delete made.detail; return detail(bmp, real); }
    const o = await r.getData(), Q = T * 4;
    if (gpu && !done) { let bad = 0, c = 0; for (let y = P; y < T - P; y += 7) for (let x = P; x < T - P; x += 7) { const e = Math.abs(o[(y * 4 + 2) * Q + x * 4 + 2] - feed[y * T + x]); bad += e < 9 ? e : 9; c++; } if (!(bad / c < .16)) { gpu = false; delete made.detail; return detail(bmp, real); } } // some graphics chips get this wrong, so compare with the picture first
    const im = new ImageData(Q, Q), n = Q * Q; for (let p = 0, q = 0; p < n; p++, q += 4) { im.data[q] = o[p] * 255 + .5; im.data[q + 1] = o[n + p] * 255 + .5; im.data[q + 2] = o[2 * n + p] * 255 + .5; im.data[q + 3] = 255; } r.dispose?.();
    const big = mk(Q, Q); ctx(big).putImageData(im, 0, 0); const X0 = Math.round(x * sx), Y0 = Math.round(y * sy), X1 = Math.round((x + tw) * sx), Y1 = Math.round((y + th) * sy); // whole output pixels, so tiles meet with no seam
    ag.drawImage(big, (X0 / sx - bx) * 4, (Y0 / sy - by) * 4, (X1 - X0) / sx * 4, (Y1 - Y0) / sy * 4, X0, Y0, X1 - X0, Y1 - Y0); tell(++done / (nx * ny));
  }
  const out = mk(W, H), og = ctx(out); og.imageSmoothingQuality = 'high'; og.drawImage(bmp, 0, 0, W, H); og.globalAlpha = .72; og.drawImage(ai, 0, 0); return out;
}
// Fill: paints over a marked area using what surrounds it
async function fill(bmp, mask) { // mask: a bitmap, white where to erase
  const s = await model('fill', false), w = bmp.width, h = bmp.height, out = mk(w, h), og = ctx(out); og.drawImage(bmp, 0, 0); tell(.2);
  const mw = 256, mh = Math.max(8, Math.round(256 * h / w)), mc = mk(mw, mh), mg = ctx(mc); mg.drawImage(mask, 0, 0, mw, mh); const md = mg.getImageData(0, 0, mw, mh).data, on = i => md[i * 4 + 3] > 60, seen = new Uint8Array(mw * mh), parts = [];
  for (let i = 0; i < mw * mh; i++) { if (seen[i] || !on(i)) continue; const st = [i], b = [mw, mh, 0, 0]; seen[i] = 1; while (st.length) { const p = st.pop(), x = p % mw, y = p / mw | 0; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x + 1); b[3] = Math.max(b[3], y + 1); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy, q = Y * mw + X; if (X >= 0 && Y >= 0 && X < mw && Y < mh && !seen[q] && on(q)) { seen[q] = 1; st.push(q); } } } parts.push(b.map((v, k) => v * (k % 2 ? h / mh : w / mw))); }
  let n = 0; for (const [x0, y0, x1, y1] of parts.slice(0, 12)) { // each marked spot gets its own close-up, with plenty of surroundings
    const side = Math.min(Math.max(512, Math.max(x1 - x0, y1 - y0) * 2.2), Math.max(w, h)), x = Math.max(Math.min(0, (w - side) / 2), Math.min(w - side, (x0 + x1 - side) / 2)), y = Math.max(Math.min(0, (h - side) / 2), Math.min(h - side, (y0 + y1 - side) / 2)), N = 512, k = N / side;
    const a = mk(N, N), g = ctx(a); g.imageSmoothingQuality = 'high'; g.drawImage(out, 0, 0, w, h, -x * k, -y * k, w * k, h * k); const m = mk(N, N), q = ctx(m); q.drawImage(mask, -x * k, -y * k, w * k, h * k);
    const d = g.getImageData(0, 0, N, N), e = q.getImageData(0, 0, N, N), c = N * N, f = new Float32Array(c * 4); for (let i = 0; i < c; i++) { const keep = e.data[i * 4 + 3] < 30 && d.data[i * 4 + 3] > 250 ? 1 : 0; f[i] = keep - .5; for (let z = 0; z < 3; z++) f[(z + 1) * c + i] = keep * (d.data[i * 4 + z] / 127.5 - 1); }
    const r = (await s.run({ x: new ort.Tensor('float32', f, [1, 4, N, N]) })).y, o = await r.getData(); for (let i = 0; i < c; i++) { for (let z = 0; z < 3; z++) d.data[i * 4 + z] = (o[z * c + i] + 1) * 127.5; d.data[i * 4 + 3] = e.data[i * 4 + 3]; } r.dispose?.();
    ctx(a).putImageData(d, 0, 0); og.imageSmoothingQuality = 'high'; og.drawImage(a, x, y, side, side); tell(.2 + .8 * ++n / Math.min(12, parts.length));
  }
  return out;
}
onmessage = async ({ data: { job, bmp, mask, real } }) => { try { const c = job === 'fill' ? await fill(bmp, mask) : await detail(bmp, real), out = c.transferToImageBitmap(); postMessage({ out, gpu }, [out]); } catch (e) { postMessage({ error: String(e?.message || e) }); } };
