// Tripcut engine: watches clips, watches a reference, plans an edit, renders it. No network, no uploads.
(() => {
const MB = window.Mediabunny, FPS = 30, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
const mk = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const rest = () => new Promise(r => setTimeout(r));

/* ---------- opening files ---------- */
let uid = 0;
async function openClip(file) {
  const base = { id: ++uid, name: file.name, file };
  if (file.type.startsWith('image/')) {
    const img = await createImageBitmap(file);
    return { ...base, kind: 'photo', img, w: img.width, h: img.height, dur: 6 };
  }
  const input = new MB.Input({ formats: MB.ALL_FORMATS, source: new MB.BlobSource(file) });
  const track = await input.getPrimaryVideoTrack();
  if (!track) throw new Error('No video found in this file');
  if (!await track.canDecode()) throw new Error('This browser cannot read this video format');
  const start = Math.max(0, await track.getFirstTimestamp()), end = await track.computeDuration();
  return { ...base, kind: 'video', input, track, start, dur: end - start,
    w: await track.getDisplayWidth(), h: await track.getDisplayHeight() };
}
// Yields {t, draw(ctx, sx, sy, sw, sh, dx, dy, dw, dh)} for sorted clip-relative times.
async function* framesAt(clip, times) {
  let i = 0;
  if (clip.kind !== 'video') {
    for (const t of times) yield { t, i: i++, draw: (c, ...a) => clip.kind === 'photo' ? c.drawImage(clip.img, ...a) : clip.paint(c, t, ...a) };
    return;
  }
  const sink = new MB.VideoSampleSink(clip.track);
  for await (const s of sink.samplesAtTimestamps(times.map(t => clip.start + clamp(t, 0, clip.dur - 0.02)))) {
    const t = times[i++];
    try { if (s) yield { t, i: i - 1, draw: (c, ...a) => s.draw(c, ...a) }; } finally { s?.close(); }
  }
}

/* ---------- looking at frames ---------- */
function look(d, w, h) { // d: rgba
  const n = w * h, g = new Float32Array(n), hist = new Float32Array(64), lum = new Uint32Array(256);
  let cool = 0, air = 0, R = 0, G = 0, B = 0, sat = 0, rg = 0, rg2 = 0, yb = 0, yb2 = 0, L2 = 0;
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const r = d[p], gg = d[p + 1], b = d[p + 2], l = .299 * r + .587 * gg + .114 * b, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
    g[i] = l / 255; lum[l | 0]++; R += r; G += gg; B += b; L2 += l * l; sat += mx ? (mx - mn) / mx : 0;
    if (mx > 40 && mx - mn > .12 * mx && (b >= r || gg > r * 1.04)) cool++; // sea, sky, forest
    if (i < n * .4 && i > w && i % w && l > 70 && b > r * .92 && Math.abs(g[i] - g[i - 1]) + Math.abs(g[i] - g[i - w]) < .05) air++; // open sky
    const a = r - gg, c = (r + gg) / 2 - b; rg += a; rg2 += a * a; yb += c; yb2 += c * c;
    hist[(r >> 6) * 16 + (gg >> 6) * 4 + (b >> 6)] += 1 / n;
  }
  R /= n; G /= n; B /= n; rg /= n; yb /= n;
  const L = .299 * R + .587 * G + .114 * B;
  const colorful = (Math.sqrt(Math.max(0, rg2 / n - rg * rg + yb2 / n - yb * yb)) + .3 * Math.hypot(rg, yb)) / 255;
  const pc = q => { let s = 0; for (let i = 0; i < 256; i++) if ((s += lum[i]) >= q * n) return i / 255; return 1; };
  const cols = new Float32Array(w), rows = new Float32Array(h), pc_ = new Float32Array(w), pr = new Float32Array(h);
  let sharp = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, e = Math.abs(4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]);
    sharp += e; cols[x] += e; rows[y] += e; pc_[x] += g[i]; pr[y] += g[i];
  }
  return { g, w, h, hist, L: L / 255, std: Math.sqrt(Math.max(0, L2 / n - L * L)) / 255, sat: sat / n, warm: (R - B) / 255,
    colorful, lo: pc(.03), hi: pc(.97), sharp: sharp / n, cols, rows, pc: pc_, pr, scenic: .55 * cool / n + .75 * air / (n * .4) };
}
function shift(a, b, max) { // offset that best lines profile b up with a
  const n = a.length; let best = 1e9, at = 0; const ma = mean(a), mb = mean(b);
  for (let s = -max; s <= max; s++) {
    let e = 0, c = 0; for (let i = Math.max(1, 1 - s); i < Math.min(n - 1, n - 1 - s); i++) { e += Math.abs((a[i] - ma) - (b[i + s] - mb)); c++; }
    e = e / c * (1 + .015 * Math.abs(s)); if (e < best) { best = e; at = s; }
  }
  return at;
}
const histDiff = (a, b) => { let s = 0; for (let i = 0; i < 64; i++) s += Math.abs(a[i] - b[i]); return s / 2; };
const pixDiff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
function compare(a, b, dt) {
  const m = Math.max(3, a.w >> 3), dx = shift(a.pc, b.pc, m) / a.w / dt, dy = shift(a.pr, b.pr, m) / a.h / dt;
  const pd = pixDiff(a.g, b.g), hd = histDiff(a.hist, b.hist);
  return { dx, dy, pd, hd, move: Math.hypot(dx, dy) + pd / dt * .35 };
}

/* ---------- scouting a clip for good moments ---------- */
async function scout(clip, onProgress) {
  const k = 96 / Math.max(clip.w, clip.h), w = Math.max(24, Math.round(clip.w * k)), h = Math.max(24, Math.round(clip.h * k));
  const c = mk(w, h), x = c.getContext('2d', { willReadFrequently: true });
  const fps = clip.kind === 'photo' ? .4 : Math.min(6, 360 / clip.dur), times = [];
  for (let t = 0; t < clip.dur - .01; t += 1 / fps) times.push(t);
  const F = []; let prev;
  for await (const f of framesAt(clip, times)) {
    f.draw(x, 0, 0, clip.w, clip.h, 0, 0, w, h);
    const s = look(x.getImageData(0, 0, w, h).data, w, h); s.t = f.t;
    s.m = prev ? compare(prev, s, f.t - prev.t) : { dx: 0, dy: 0, pd: 0, hd: 0, move: 0 };
    s.cut = clip.kind === 'video' && !!prev && s.m.pd > .1 && s.m.hd > .28 && s.m.pd * 2 + s.m.hd * .55 > .42;
    if (clip.kind === 'video' && F.length > 2 && s.m.pd > .1 && s.m.pd > 5 * mean(F.slice(-3).map(f => f.m.pd))) s.cut = true; // a hidden edit: stillness, then a jump
    if (prev) prev.g = null; F.push(s); prev = s;
    if (F.length % 6 == 0) { onProgress?.(F.length / times.length); await rest(); }
  }
  if (prev) prev.g = null;
  if (F[1]) F[0].m = F[1].m;
  F.forEach((s, i) => {
    const a = F[Math.max(0, i - 1)].m, b = F[Math.min(F.length - 1, i + 1)].m;
    s.shake = clip.kind === 'video' ? clamp(Math.hypot(a.dx + b.dx - 2 * s.m.dx, a.dy + b.dy - 2 * s.m.dy) * .8) : 0;
    const expo = clamp((.16 - s.L) * 5) + clamp((s.L - .8) * 5);
    s.score = 1.1 * clamp(s.colorful / .35) + .9 * clamp(s.std / .26) + .8 * clamp(s.sharp / .13) + .25 * clamp(s.m.move / .5) - 1.1 * s.shake - 1.3 * expo;
    // where the interest sits across the frame, for cropping wide shots to vertical
    let sum = 0, mx = 0; const base = median(s.cols);
    for (let j = 0; j < w; j++) { const v = Math.max(0, s.cols[j] - base) ** 1.5; sum += v; mx += v * (j + .5) / w; }
    s.cx = sum > 1e-6 ? .5 + (mx / sum - .5) * .8 : .5;
  });
  clip.F = F; clip.fps = fps;
  return clip;
}
function windowOf(clip, t, len) {
  let W = clip.F.filter(f => f.t >= t - .5 / clip.fps && f.t <= t + len);
  if (!W.length) W = [clip.F.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a)];
  const a = k => mean(W.map(f => f[k]));
  return { score: mean(W.map(f => f.score)) + (W.slice(1).some(f => f.cut) ? -9 : 0), move: mean(W.map(f => f.m.move)), dx: mean(W.map(f => f.m.dx)),
    dy: mean(W.map(f => f.m.dy)), hist: W[W.length >> 1].hist, cx: a('cx'), scenic: a('scenic'), rows: W[W.length >> 1].rows,
    L: a('L'), std: a('std'), sat: a('sat'), warm: a('warm'), lo: a('lo'), hi: a('hi') };
}

/* ---------- listening ---------- */
async function decodeAudio(file) {
  const ctx = new OfflineAudioContext(2, 48000, 48000);
  try { return await ctx.decodeAudioData(await file.arrayBuffer()); } catch { }
  try {
    const input = new MB.Input({ formats: MB.ALL_FORMATS, source: new MB.BlobSource(file) }), tr = await input.getPrimaryAudioTrack();
    if (!tr) return null;
    const dur = await tr.computeDuration(), out = new OfflineAudioContext(2, Math.ceil(dur * 48000), 48000);
    for await (const { buffer, timestamp } of new MB.AudioBufferSink(tr).buffers()) {
      const n = out.createBufferSource(); n.buffer = buffer; n.connect(out.destination); n.start(Math.max(0, timestamp));
    }
    return await out.startRendering();
  } catch { return null; }
}
async function hear(buf) { // tempo, beat phase, loudness curve, drop
  const sr = 11025, off = new OfflineAudioContext(1, Math.ceil(Math.min(buf.duration, 240) * sr), sr), s = off.createBufferSource();
  s.buffer = buf; s.connect(off.destination); s.start();
  const x = (await off.startRendering()).getChannelData(0), hop = 128, rate = sr / hop, n = Math.floor(x.length / hop);
  const lo = new Float32Array(n), hi = new Float32Array(n), all = new Float32Array(n); let l1 = 0, l2 = 0, p = 0;
  for (let i = 0; i < n; i++) {
    let a = 0, b = 0, c = 0;
    for (let j = i * hop; j < (i + 1) * hop; j++) { l1 += .08 * (x[j] - l1); l2 += .08 * (l1 - l2); a += l2 * l2; const d = x[j] - p; p = x[j]; b += d * d; c += x[j] * x[j]; }
    lo[i] = a / hop; hi[i] = b / hop; all[i] = c / hop;
  }
  if (mean(all) < 1e-7) return null;
  const flux = new Float32Array(n), kickF = new Float32Array(n), ml = mean(lo) + 1e-9, mh = mean(hi) + 1e-9;
  for (let i = 2; i < n; i++) flux[i] = Math.max(0, Math.log1p(8 * lo[i] / ml) - Math.log1p(8 * lo[i - 2] / ml)) * 1.4 + Math.max(0, Math.log1p(8 * hi[i] / mh) - Math.log1p(8 * hi[i - 2] / mh));
  for (let i = 2; i < n; i++) kickF[i] = Math.max(0, Math.log1p(8 * lo[i] / ml) - Math.log1p(8 * lo[i - 2] / ml));
  const fm = mean(flux); for (let i = 0; i < n; i++) flux[i] = Math.max(0, flux[i] - fm);
  let best = -1, bpm = 120;
  for (let b = 70; b <= 180; b += .5) {
    const lag = 60 / b * rate; let v = 0;
    for (const m of [1, 2, 4]) { const L = lag * m, k = Math.floor(L), f = L - k; let q = 0; for (let i = 0; i + k + 1 < n; i++) q += flux[i] * (flux[i + k] * (1 - f) + flux[i + k + 1] * f); v += q / Math.max(1, n - k); }
    v *= Math.exp(-.5 * (Math.log2(b / 118) / .55) ** 2); if (v > best) { best = v; bpm = b; }
  }
  const at = t => { const q = t * rate, i = Math.floor(q); return i + 1 < n ? flux[i] * (1 - q + i) + flux[i + 1] * (q - i) : 0; };
  const comb = (b, ph) => { let s = 0, c = 0; for (let t = ph; t < n / rate; t += 60 / b) { s += Math.max(at(t), .7 * at(t - .012), .7 * at(t + .012)); c++; } return s / c; };
  let bb = [-1, bpm, 0];
  for (let b = bpm - .8; b <= bpm + .8; b += .05) for (let ph = 0; ph < 60 / b; ph += .012) { const v = comb(b, ph); if (v > bb[0]) bb = [v, b, ph]; }
  [, bpm] = bb; let phase = bb[2]; const beat = 60 / bpm, dur = n / rate;
  const kick = ph => { let v = 0, c = 0; for (let t = ph; t < dur; t += beat) { const i = Math.round(t * rate); v += Math.max(kickF[i] || 0, kickF[i + 1] || 0, kickF[i - 1] || 0, kickF[i + 2] || 0); c++; } return v / c; };
  if (kick(phase + beat / 2) > 1.15 * kick(phase)) phase += beat / 2;
  const e = (arr, a, b) => { let s = 0, c = 0; for (let i = Math.max(0, a * rate | 0); i < Math.min(n, b * rate); i++) { s += arr[i]; c++; } return c ? s / c : 0; };
  let db = [-1, 0]; for (let k = 0; k < 4; k++) { let v = 0; for (let t = phase + k * beat; t < dur; t += 4 * beat) v += at(t) + e(lo, t, t + .1) / ml * .5; if (v > db[0]) db = [v, k]; }
  phase += db[1] * beat;
  while (phase - 4 * beat >= -.02) phase -= 4 * beat;
  let dr = [0, null];
  for (let t = phase; t < dur - 2 * beat; t += beat) {
    if (t < 1.5) continue; const w = Math.min(8 * beat, t), a = e(lo, t - w, t) / ml, b = e(lo, t, t + 6 * beat) / ml, g = (b - a) * (e(all, t, t + 4 * beat) / mean(all)) ** .5;
    if (g > dr[0]) dr = [g, t];
  }
  const curve = []; for (let t = 0; t < dur; t += beat) curve.push(e(all, t, t + beat));
  return { bpm, beat, phase, dur, drop: dr[0] > .45 ? dr[1] : null, curve, energy: (a, b) => e(all, a, b) / mean(all) };
}

/* ---------- watching a reference video ---------- */
async function watch(file, onProgress) {
  const clip = await openClip(file); if (clip.kind !== 'video') throw new Error('Pick a video, not a photo');
  const dur = Math.min(60, clip.dur), k = 96 / Math.max(clip.w, clip.h), w = Math.round(clip.w * k), h = Math.round(clip.h * k);
  const c = mk(w, h), x = c.getContext('2d', { willReadFrequently: true }), F = [], times = [];
  for (let t = 0; t < dur - .01; t += 1 / FPS) times.push(t);
  let prev;
  for await (const f of framesAt(clip, times)) {
    f.draw(x, 0, 0, clip.w, clip.h, 0, 0, w, h);
    const s = look(x.getImageData(0, 0, w, h).data, w, h); s.t = f.t; if (F.length % 2 == 0) { s.pic = mk(w, h); s.pic.getContext('2d').drawImage(c, 0, 0); } s.m = prev ? compare(prev, s, f.t - prev.t) : { dx: 0, dy: 0, pd: 0, hd: 0, move: 0 };
    F.push(s); prev = s; if (F.length % 15 == 0) { onProgress?.(F.length / times.length); await rest(); }
  }
  const D = F.map(f => f.m.pd * 2 + f.m.hd * .55), cuts = [0];
  for (let i = 2; i < F.length - 1; i++) {
    const near = []; for (let j = Math.max(1, i - 9); j <= Math.min(F.length - 1, i + 9); j++) if (Math.abs(j - i) > 1) near.push(D[j]);
    const spike = D[i] > .16 && D[i] > 3 * median(near) + .04, burst = D[i] > .42 && Math.min(D[i - 1], D[i + 1]) < D[i] * .6;
    if ((spike || burst) && D[i] >= D[i - 1] && D[i] > D[i + 1] && F[i].t - cuts.at(-1) > .06) cuts.push(F[i].t);
  }
  const buf = await decodeAudio(file), beat = buf && await hear(buf);
  const shots = cuts.map((t, i) => {
    const d = (cuts[i + 1] ?? dur) - t, S = F.filter(f => f.t > t + .02 && f.t < t + d - .05), at = F.findIndex(f => f.t >= t - .001);
    const mv = j => { const f = F[at + j]; return f ? Math.hypot(f.m.dx, f.m.dy) : 0; };
    const around = i ? Math.max(Math.min(mv(-2), mv(-3)), Math.min(mv(1), mv(2))) : 0;
    const flash = i && F.slice(at, at + 3).some(f => f.L > .82) && S.length && median(S.map(f => f.L)) < .65;
    const near = F.filter(f => f.pic).reduce((a, b) => Math.abs(b.t - t - d / 2) < Math.abs(a.t - t - d / 2) ? b : a);
    return { t, d, pic: near.pic, like: near, energy: S.length ? median(S.map(f => f.m.move)) : 0, into: i == 0 ? 'hard' : flash ? 'flash' : around > 1.3 ? 'whip' : 'hard' };
  });
  const E = Math.max(.2, ...shots.map(s => s.energy)); shots.forEach(s => s.energy = clamp(s.energy / E));
  // words that stay put while the pictures change
  const mids = cuts.map((t, i) => F.reduce((a, b) => { const m = t + ((cuts[i + 1] ?? dur) - t) / 2; return Math.abs(b.t - m) < Math.abs(a.t - m) ? b : a; }));
  let words = null;
  if (mids.length >= 4) {
    const rows = new Float32Array(h); let tot = 0;
    for (let y = 1; y < h - 1; y++) for (let q = 1; q < w - 1; q++) {
      const i = y * w + q; let c2 = 0; for (const f of mids) if (Math.abs(f.g[i + 1] - f.g[i - 1]) + Math.abs(f.g[i + w] - f.g[i - w]) > .22) c2++;
      if (c2 >= mids.length * .75) { rows[y]++; tot++; }
    }
    if (tot > w * .35) { let s = 0; rows.forEach((v, y) => s += v * y); words = clamp(s / tot / h, .14, .72); }
  }
  F.forEach(f => { f.g = null; if (!shots.some(q => q.like === f)) f.pic = null; });
  const on = beat ? cuts.slice(1).filter(t => { const q = (t - beat.phase) / (beat.beat / 2); return Math.abs(q - Math.round(q)) * beat.beat / 2 < .07; }).length : 0;
  const m = key => mean(F.map(f => f[key]));
  return { name: file.name, dur, shots, beat, buf, on, words, look: { std: m('std'), sat: m('sat'), warm: m('warm'), L: m('L') } };
}

/* ---------- recipes and blueprints ---------- */
const NATURAL = { std: .235, sat: .42, warm: .05, L: .47 };
const RECIPES = {
  second: { name: 'One-second cuts', bpm: 120, words: 'stay', loop: true, look: NATURAL,
    shots: [[1.5, 'hero'], [1], [1], [.5], [.5], [1], [1], [.5], [.5], [1], [1], [1, 'loop']] },
  drop: { name: 'Wait for the drop', bpm: 122, words: 'drop', wordAt: 9, look: { std: .25, sat: .44, warm: .03, L: .45 }, dropAt: 1,
    shots: [[4, 'plain'], ...Array(8).fill([.12, 'burst']), [2, 'hero', 'punch'], [1], [1], [2], [.5], [.5], [1], [2, 'hero']] },
  guess: { name: 'Guess where', bpm: 100, words: 'reveal', look: { std: .24, sat: .4, warm: .08, L: .45 },
    shots: [[1.2, 'strong'], [1.2], [1.2], [.6], [.6], [1.2], [.6], [.6], [3.6, 'hero', 'flash']] },
};
// Turns a recipe or a reference into exact cut times on the beat of the sound in use.
function blueprint(style, ref, sound) {
  if (style === 'copy') {
    const same = sound.kind === 'ref', b0 = ref.beat?.beat ?? .5, b1 = sound.beat ?? .5; let t = 0;
    const src = ref.shots, big = src.map(s => s.d).sort((a, b) => b - a)[Math.min(2, src.length - 1)];
    const shots = src.map((s, i) => {
      const beats = Math.max(.5, Math.round(s.d / b0 * 2) / 2), d = same || !ref.beat ? s.d : beats * b1, o = { t, d, into: s.into, energy: s.energy, pic: s.pic, like: s.like, role: i == 0 || (s.d >= big && s.d > 1) ? 'hero' : '' };
      t += d; return o;
    });
    return { shots, dur: t, look: ref.look, words: 'stay', wordsY: ref.words, start: 0, drop: 0 };
  }
  const R = RECIPES[style], b = sound.beat; let t = 0;
  const shots = R.shots.map(([d, role = '', into = 'hard']) => {
    const n = role === 'burst' ? .25 : Math.max(d < .75 ? .5 : 1, Math.round(d / b * 2) / 2), o = { t, d: n * b, role, into, energy: role === 'plain' ? .2 : d < .75 ? .8 : .5 };
    t += n * b; return o;
  });
  return { shots, dur: t, look: R.look, words: R.words, loop: R.loop, wordT: R.wordAt ? shots[R.wordAt].t : 0, drop: R.dropAt != null ? shots[R.dropAt].t : style === 'guess' ? shots.at(-1).t : 0 };
}

/* ---------- choosing moments ---------- */
function rowMatch(a, b) { // does the detail sit at the same heights (horizon, subject)?
  const q = r => { const o = new Float32Array(8), n = r.length; for (let i = 0; i < n; i++) o[i * 8 / n | 0] += r[i]; const m = o.reduce((x, y) => x + y, 1e-6); return o.map(v => v / m); }, A = q(a), B = q(b);
  let d = 0; for (let i = 0; i < 8; i++) d += Math.abs(A[i] - B[i]); return 1 - d / 2;
}
function sourceSpan(d, ramp) { let s = 0; const n = Math.max(1, Math.round(d * FPS)); for (let i = 0; i < n; i++) s += speedAt(i / n, ramp, d) / FPS; return s; }
function speedAt(u, ramp, d) { return ramp ? .8 + 2.6 * Math.exp(-u * d / .13) : 1; } // lands fast, settles slow
function plan(clips, bp, old) {
  const all = clips.flatMap(c => c.F.map(f => f.score)), mu = mean(all), used = [], out = new Array(bp.shots.length);
  const ramped = s => bp.shots.length > 1 && (s.into === 'punch' || (s.role === 'hero' && s.t > 0 && s.d > 1.2));
  const count = {}, room = clips.reduce((s, c) => s + c.dur, 0) / bp.dur;
  const choose = (s, i) => {
    const kept = old?.[i]; if (kept?.locked && clips.includes(kept.clip) && kept.t0 + .1 < kept.clip.dur) return kept;
    const ramp = ramped(s), span = sourceSpan(s.d, ramp), cand = [], near = [out[i - 1], out[i + 1], ...(bp.loop && i == bp.shots.length - 2 ? [out[0]] : [])].filter(Boolean);
    for (const c of clips) {
      const last = Math.max(0, c.dur - span - .05), step = Math.max(.2, Math.min(.5, last / 40));
      for (let t = 0; t <= last + 1e-6; t += step) {
        const w = windowOf(c, t, span); let v = w.score - mu;
        if (s.role === 'plain') v = (c.plain ? 6 : 0) - .5 * v - 2.2 * w.scenic - 1.5 * clamp(w.move) - (w.L < .12 || w.L > .9 ? 3 : 0);
        else { v *= s.role === 'hero' ? 1.6 : s.role === 'strong' ? 1.2 : .9; v += w.scenic * (s.like ? .4 : s.role === 'hero' ? 4.5 : s.role === 'strong' ? 1.5 : .6); if (c.plain) v -= 6; }
        v -= .7 * Math.abs(clamp(w.move / .8) - s.energy);
        if (s.like) v += 1.5 * (1 - histDiff(s.like.hist, w.hist)) - 1.2 * Math.abs(s.like.L - w.L) + .8 * rowMatch(s.like.rows, w.rows);
        v -= (count[c.id] || 0) * (clips.length > 2 ? .9 : .25);
        for (const u of used) if (u.clip === c) { const gap = Math.max(u.t0 - (t + span), t - (u.t0 + u.span)); if (gap < 0) v -= 5; else if (gap < .8) v -= 1.2; }
        for (const o of near) { if (o.clip === c) v -= 2.5; v -= 1.6 * clamp(.5 - histDiff(o.w.hist, w.hist), 0, .5); if (w.dx * o.w.dx < -.02) v -= .35; }
        if (i == 0 && bp.loop && t < bp.shots.at(-1).d) v -= .6;
        if (span > c.dur) v -= 1.2 * (span / c.dur - 1) + 8 * Math.max(0, span / c.dur - 1.6);
        cand.push({ v, clip: c, t0: t, w, ramp, span: Math.min(span, c.dur) });
      }
    }
    cand.sort((a, b) => b.v - a.v); const m = cand[0]; m.alts = []; 
    for (const a of cand) { if (m.alts.length > 7) break; if (![m, ...m.alts].some(z => z.clip === a.clip && Math.abs(z.t0 - a.t0) < .8)) m.alts.push(a); }
    return m;
  };
  const rank = { plain: 0, hero: 1, strong: 2, '': 3, burst: 4, loop: 5 };
  const order = bp.shots.map((_, i) => i).sort((a, b) => (rank[bp.shots[a].role] - rank[bp.shots[b].role]) || a - b);
  for (const i of order) {
    const s = bp.shots[i]; let m;
    if (s.role === 'loop' && out[0]?.clip.kind === 'video' && out[0].t0 >= s.d && !old?.[i]?.locked) { // ends where the video begins, so it loops
      const t0 = out[0].t0 - s.d; m = { clip: out[0].clip, t0, span: s.d, ramp: false, w: windowOf(out[0].clip, t0, s.d), loops: true, alts: [] };
    } else m = choose(s, i);
    out[i] = m; used.push(m); count[m.clip.id] = (count[m.clip.id] || 0) + 1;
  }
  return out;
}

/* ---------- picture ---------- */
const FRAG = `precision highp float;varying vec2 v;uniform sampler2D s;uniform vec2 dir;uniform vec2 off;uniform float zoom,rad,lo,hi,sat,warm,con,gam,flash,seed,vig;
vec2 m(vec2 p){p=abs(p);return 1.-abs(1.-mod(p,2.));}
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+seed)*43758.5453);}
void main(){vec2 p=(v-.5)/zoom+.5+off;vec3 c=vec3(0.);
 if(dir.x*dir.x+dir.y*dir.y+rad*rad<1e-7)c=texture2D(s,m(p)).rgb;
 else{float j=h(v)-.5;for(int i=0;i<24;i++){float k=(float(i)+j)/23.-.5;c+=texture2D(s,m(p+dir*k+(p-.5)*rad*k)).rgb;}c/=24.;}
 c=clamp((c-lo)/(hi-lo),0.,1.);c=pow(c,vec3(gam));
 c=mix(c,smoothstep(0.,1.,c),con);
 float l=dot(c,vec3(.299,.587,.114));float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b));
 c=mix(vec3(l),c,1.+(sat-1.)*(1.-.6*(mx-mn)));
 c+=vec3(warm,warm*.15,-warm)*(l*(1.-l)*4.);
 float d=length((v-.5)*vec2(.8,1.));c*=1.-vig*smoothstep(.38,.8,d);
 c=mix(c,vec3(1.),flash);c+=(h(v+.37)-.5)*.022;gl_FragColor=vec4(c,1.);}`;
class Painter {
  constructor(w, h) {
    this.w = w; this.h = h; this.src = mk(w, h); this.sx = this.src.getContext('2d'); this.out = mk(w, h); this.ox = this.out.getContext('2d');
    this.glc = mk(w, h); const gl = this.gl = this.glc.getContext('webgl', { preserveDrawingBuffer: true, antialias: false });
    if (!gl) throw new Error('This browser has no WebGL, which the colour grade needs');
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}')); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(p); gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.u = {}; for (const n of ['dir', 'off', 'zoom', 'rad', 'lo', 'hi', 'sat', 'warm', 'con', 'gam', 'flash', 'seed', 'vig']) this.u[n] = gl.getUniformLocation(p, n);
  }
  crop(clip, cx) { // the 9:16 window inside the source
    const r = this.w / this.h, sw = Math.min(clip.w, clip.h * r), sh = sw / r;
    return [clamp(cx * clip.w - sw / 2, 0, clip.w - sw), (clip.h - sh) / 2, sw, sh];
  }
  load(frame, clip, cx, alpha = 1) { this.sx.globalAlpha = alpha; frame.draw(this.sx, ...this.crop(clip, cx), 0, 0, this.w, this.h); this.sx.globalAlpha = 1; }
  finish(grade, fx, words) {
    const { gl, u } = this; gl.viewport(0, 0, this.w, this.h); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, this.src);
    gl.uniform2f(u.dir, fx.bx || 0, fx.by || 0); gl.uniform2f(u.off, fx.ox || 0, fx.oy || 0); gl.uniform1f(u.zoom, fx.zoom || 1); gl.uniform1f(u.rad, fx.rad || 0);
    for (const k of ['lo', 'hi', 'sat', 'warm', 'con', 'gam', 'vig']) gl.uniform1f(u[k], grade[k]); gl.uniform1f(u.flash, fx.flash || 0); gl.uniform1f(u.seed, fx.seed || 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3); this.ox.drawImage(this.glc, 0, 0); if (words) drawWords(this.ox, this.w, this.h, words);
    return this.out;
  }
}
function gradeFor(w, look) { // bring each moment towards one shared look, gently
  const lo = clamp(w.lo * .5, 0, .08), hi = clamp(1 - (1 - w.hi) * .5, .8, 1), L = clamp((w.L - lo) / (hi - lo), .05, .95), std = w.std / (hi - lo);
  return { lo, hi, gam: clamp(Math.log(look.L) / Math.log(L), .72, 1.25) * .6 + .4, con: clamp((look.std - std) * 2.5 + .08, 0, .34),
    sat: clamp(1 + (look.sat - w.sat) * .55, .85, 1.22), warm: clamp((look.warm - w.warm) * .25, -.045, .05), vig: .13 };
}
function fxAt(shot, m, next, f, n, seed) { // f: frame in shot, n: frames in shot
  const u = f / n, fx = { seed: seed % 97 }, still = m.clip.kind === 'photo' || m.w.move < .12;
  fx.zoom = 1 + (still ? .07 : .025) * u;
  const dir = m.w.dx > .05 ? 1 : m.w.dx < -.05 ? -1 : 1;
  if (shot.into === 'whip' && f < 5) { const k = (1 - f / 5) ** 2; fx.bx = .34 * k * dir; fx.ox = -.22 * k * dir; }
  if (next?.into === 'whip' && n - f <= 4) { const k = ((5 - (n - f)) / 5) ** 2; fx.bx = .34 * k * dir; fx.ox = .22 * k * dir; }
  if (shot.into === 'punch' && f < 9) { const k = (1 - f / 9) ** 3; fx.zoom += .3 * k; fx.rad = .22 * k; if (f < 2) fx.flash = .35 - .2 * f; }
  if (shot.into === 'flash' && f < 6) fx.flash = .85 * (1 - f / 6) ** 1.6;
  return fx;
}

/* ---------- words ---------- */
function wrap(x, text, max) { // balanced lines
  const W = text.trim().split(/\s+/), fit = lim => { const L = []; let c = ''; for (const w of W) { const t = c ? c + ' ' + w : w; if (c && x.measureText(t).width > lim) { L.push(c); c = w; } else c = t; } if (c) L.push(c); return L; };
  let L = fit(max); const n = L.length; for (let m = max * .5; m < max; m += max * .04) { const q = fit(m); if (q.length === n && q.every(s => x.measureText(s).width <= m + 1)) return q; } return L;
}
function drawWords(x, w, h, o) {
  if (!o.text) return; const k = w / 1080, mid = 500 * k; x.save(); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.globalAlpha = o.alpha ?? 1;
  let size, L;
  if (o.big) { const t = o.text.toUpperCase(); x.font = `900 100px Overpass, sans-serif`; const W = Math.max(...t.split(/\s+/).map(s => x.measureText(s).width)); size = clamp(840 * k / W * 100, 90 * k, 270 * k); x.font = `900 ${size}px Overpass, sans-serif`; L = wrap(x, t, 880 * k); }
  else { size = (o.text.length > 60 ? 58 : o.text.length > 34 ? 66 : 76) * k; x.font = `700 ${size}px Overpass, sans-serif`; L = wrap(x, o.text, 820 * k); }
  const lh = size * (o.big ? .92 : 1.16), y0 = o.y * h - lh * (L.length - 1) / 2; if (o.scale) { x.translate(mid, o.y * h); x.scale(o.scale, o.scale); x.translate(-mid, -o.y * h); }
  L.forEach((s, i) => {
    const y = y0 + i * lh; x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = (o.big ? 34 : 16) * k; x.shadowOffsetY = 3 * k;
    if (!o.big) { x.strokeStyle = 'rgba(0,0,0,.82)'; x.lineWidth = size * .13; x.strokeText(s, mid, y); }
    x.fillStyle = '#fff'; x.fillText(s, mid, y);
  });
  x.restore();
}
function wordsY(picks) { // quietest band that TikTok's buttons leave clear
  const bands = [.2, .27, .6]; let best = [1e9, .22];
  bands.forEach((b, i) => { const v = mean(picks.map(m => { const R = m.w.rows, n = R.length; return mean([...R.slice((b - .06) * n | 0, (b + .06) * n | 0)]) / (mean([...R]) + 1e-6); })) + i * .08; if (v < best[0]) best = [v, b]; });
  return best[1];
}
function bigY(bp, picks) {
  const m = picks[Math.max(0, bp.shots.findIndex(s => s.t >= (bp.wordT || bp.drop) - .01))], R = [...m.w.rows], n = R.length, all = mean(R) + 1e-6;
  return [.17, .24, .32, .42].map((y, i) => [mean(R.slice((y - .07) * n | 0, (y + .07) * n | 0)) / all - i * .06, y]).sort((a, b) => a[0] - b[0])[0][1];
}
function wordsAt(bp, t, o) { // o: {hook, place, y}
  const y = bp.wordsY ?? o.y;
  if (bp.words === 'drop') { if (t < bp.drop - 1e-3) return { text: o.hook, y }; const a = t - (bp.wordT || bp.drop); if (a < -1e-3) return null; return a < 2.6 ? { text: o.place, big: true, y: o.bigY ?? .32, alpha: clamp((2.6 - a) / .3), scale: 1 + .22 * (1 - clamp(a / .2)) ** 3 } : null; }
  if (bp.words === 'reveal') { if (t < bp.drop - 1e-3) return { text: o.hook, y }; const a = t - bp.drop; return { text: o.place, big: true, y: o.bigY ?? .32, alpha: clamp(a / .12), scale: 1 + .22 * (1 - clamp(a / .25)) ** 3 }; }
  return { text: o.hook, y };
}

/* ---------- built-in music ---------- */
async function compose(style, bp, bpm) {
  const sr = 48000, dur = bp.dur + .02, c = new OfflineAudioContext(2, Math.ceil(dur * sr), sr), b = 60 / bpm, drop = bp.drop || 0;
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .12;
  const master = c.createGain(); master.gain.value = .82; comp.connect(master).connect(c.destination);
  const duck = c.createGain(); duck.connect(comp);
  const nb = c.createBuffer(1, sr * 2, sr), nd = nb.getChannelData(0); let sd = 7; for (let i = 0; i < nd.length; i++) { sd = (sd * 16807) % 2147483647; nd[i] = sd / 1073741823.5 - 1; }
  const ir = c.createBuffer(2, sr * 2, sr); for (let ch = 0; ch < 2; ch++) { const q = ir.getChannelData(ch); for (let i = 0; i < q.length; i++) { sd = (sd * 16807) % 2147483647; q[i] = (sd / 1073741823.5 - 1) * Math.exp(-i / sr * 3.2); } }
  const rev = c.createConvolver(); rev.buffer = ir; const rg = c.createGain(); rg.gain.value = .3; rev.connect(rg).connect(duck);
  const env = (t, a, d, v) => { const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0008, t + a + d); return g; };
  const osc = (type, f, t, d, det = 0) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.start(t); o.stop(Math.min(dur, t + d)); return o; };
  const noise = (t, d, type, f, v, q = .8) => { if (t >= dur) return; const s = c.createBufferSource(); s.buffer = nb; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; s.connect(fl).connect(env(t, .002, d, v)).connect(comp); s.start(t, (t * 7.3) % 1); s.stop(t + d + .1); };
  const kick = (t, v = .95) => { const o = osc('sine', 50, t, .4); o.frequency.setValueAtTime(165, t); o.frequency.exponentialRampToValueAtTime(46, t + .09); o.connect(env(t, .002, .3, v)).connect(comp); noise(t, .02, 'highpass', 2500, .2); duck.gain.setValueAtTime(.35, t); duck.gain.linearRampToValueAtTime(1, t + Math.min(.26, b * .6)); };
  const clap = (t, v = .5) => { for (const d of [0, .011, .022]) noise(t + d, .13, 'bandpass', 1700, v, .9); };
  const hz = m => 440 * 2 ** ((m - 69) / 12), root = style === 'guess' ? 57 : 54;
  const prog = style === 'guess' ? [[0, 3, 7, 10], [-4, 0, 3, 7], [3, 7, 10, 14], [-2, 2, 5, 9]] : [[0, 3, 7, 12], [-4, 0, 3, 8], [3, 7, 10, 15], [-2, 2, 5, 10]];
  const chord = t => prog[Math.floor((t - drop) / (4 * b) + 64 + 1e-6) % 4];
  const saw = (m, t, d, v, cut, wet = .5) => { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(cut * .35, t + d); f.Q.value = 1.5; const g = env(t, .006, d, v); f.connect(g); g.connect(duck); const s = c.createGain(); s.gain.value = wet; g.connect(s).connect(rev); for (const q of [-9, 0, 8]) osc('sawtooth', hz(m), t, d + .05, q).connect(f); };
  const pluckPat = [0, 2, 1, 3, 2, 1, 3, 2];
  for (let i = 0, t = drop % (b / 2); t < dur - .02; i++, t += b / 2) {
    const e = Math.round((t - drop) / (b / 2)), pre = style !== 'second' && t < drop - .01, C = chord(t), beatN = e % 2 == 0;
    if (pre) { const p = t / drop; saw(root + 12 + C[pluckPat[((e % 8) + 8) % 8]], t, .28, .05 + .05 * p, 500 + 2600 * p, .9); if (style === 'guess') { if (beatN) { const q = ((e / 2) % 4 + 4) % 4; if (q == 0 || q == 2) kick(t, .75); if (q == 1 || q == 3) clap(t, .28); } noise(t, .04, 'highpass', 8000, .1); if (((e % 8) + 8) % 8 == 0) saw(root - 12 + C[0], t, b * 3.6, .16, 420, .1); } else if (beatN && t > drop * .5) noise(t, .06, 'highpass', 7000, .08 + .1 * p); continue; }
    saw(root + 12 + C[pluckPat[((e % 8) + 8) % 8]], t, .3, .13, 5200, .7); if (e % 4 == 0 || e % 8 == 3 || e % 8 == 6) for (const n of C) saw(root + n, t, .34, .055, 3600, .5);
    saw(root - 24 + C[0], t, b * .42, beatN ? .12 : .3, 700, 0);
    if (beatN) { kick(t); if (((e / 2) % 2 + 2) % 2 == 1) clap(t); } else noise(t, .07, 'highpass', 7500, .22);
    noise(t + b / 4, .03, 'highpass', 9500, .07);
  }
  if (style !== 'second' && drop > 1) { // riser, a breath, then the hit
    const L = Math.min(drop, 4 * b), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = nb; s.loop = true; f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(400, drop - L); f.frequency.exponentialRampToValueAtTime(7000, drop - .06);
    g.gain.setValueAtTime(.001, drop - L); g.gain.exponentialRampToValueAtTime(.26, drop - .08); g.gain.linearRampToValueAtTime(0, drop - .03); s.connect(f).connect(g).connect(comp); s.start(drop - L); s.stop(drop);
    noise(drop, 1.4, 'highpass', 3000, .34); const o = osc('sine', 60, drop, 1.6); o.frequency.setValueAtTime(90, drop); o.frequency.exponentialRampToValueAtTime(30, drop + 1.2); o.connect(env(drop, .003, 1.3, .6)).connect(comp);
  }
  const buf = await c.startRendering(); let pk = 0; for (let q = 0; q < 2; q++) for (const v of buf.getChannelData(q)) pk = Math.max(pk, Math.abs(v));
  for (let q = 0; q < 2; q++) { const d = buf.getChannelData(q); for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] / pk * 1.5) * .97; }
  return buf;
}
// Lay the chosen stretch of a song under the edit, plus the opening shot's own sound where it plays at normal speed.
async function mixdown(track, offset, dur, natural) {
  const c = new OfflineAudioContext(2, Math.ceil(dur * 48000), 48000), g = c.createGain(); g.connect(c.destination);
  if (track) { const s = c.createBufferSource(); s.buffer = track; s.connect(g); offset >= 0 ? s.start(0, offset) : s.start(-offset); }
  g.gain.setValueAtTime(offset > .05 ? 0 : 1, 0); g.gain.linearRampToValueAtTime(1, .03); g.gain.setValueAtTime(1, dur - .04); g.gain.linearRampToValueAtTime(0, dur);
  if (natural) { const s = c.createBufferSource(), v = c.createGain(); s.buffer = natural.buf; v.gain.setValueAtTime(.8, 0); v.gain.setValueAtTime(.8, natural.d - .05); v.gain.linearRampToValueAtTime(0, natural.d); s.connect(v).connect(c.destination); s.start(0, natural.t0, natural.d); }
  return c.startRendering();
}
function songOffset(h, bp) { // which part of the song to use
  if (!h) return 0; const bar = h.beat * 4;
  if (bp.drop > .5) { const d = h.drop ?? h.phase + bar * Math.ceil((bp.drop - h.phase) / bar); const o = d - bp.drop; return o >= -.01 ? Math.max(0, o) : d + bar * Math.ceil(-o / bar) - bp.drop; }
  let best = [-1, h.phase]; for (let t = h.phase; t + bp.dur < h.dur; t += bar) { if (t < 0) continue; const v = h.energy(t, t + bp.dur) + .6 * h.energy(t, t + h.beat * 2); if (v > best[0]) best = [v, t]; } return Math.max(0, best[1]);
}

/* ---------- render ---------- */
let aac; // browsers without a built-in AAC encoder get one, loaded only when needed
const aacReady = () => aac ??= (async () => {
  const can = () => MB.canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000 }).catch(() => false); if (await can()) return true;
  try { if (!window.MediabunnyAacEncoder) await new Promise((ok, no) => { const e = document.createElement('script'); e.src = 'lib/aac.js'; e.onload = ok; e.onerror = no; document.head.append(e); }); window.MediabunnyAacEncoder.registerAacEncoder(); return await can(); } catch { return false; }
})();
async function render({ bp, picks, words, audio, w = 1080, h = 1920, onFrame, signal, silent }) {
  await Promise.all(['700 60px Overpass', '900 60px Overpass'].map(f => document.fonts.load(f)));
  const P = new Painter(w, h), out = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new MB.BufferTarget() });
  const vs = new MB.CanvasSource(P.out, { codec: 'avc', bitrate: w >= 1080 ? 14e6 : 4e6, keyFrameInterval: 1 }); out.addVideoTrack(vs, { frameRate: FPS });
  let as; if (audio && !silent) { if (await aacReady()) { as = new MB.AudioBufferSource({ codec: 'aac', bitrate: 192e3 }); out.addAudioTrack(as); } }
  await out.start(); if (as) { await as.add(audio); as.close(); }
  const total = Math.round(bp.dur * FPS); let g = 0;
  try {
    for (let i = 0; i < bp.shots.length; i++) {
      const s = bp.shots[i], m = picks[i], end = i == bp.shots.length - 1 ? total : Math.round((s.t + s.d) * FPS), first = g, n = end - g; if (n <= 0) continue;
      const list = []; let st = 0; const want = sourceSpan(s.d, m.ramp), avail = Math.max(.05, m.clip.dur - m.t0 - .03), fit = Math.min(1, avail / want);
      for (let f = 0; f < n; f++) { const sp = speedAt(f / n, m.ramp, s.d) * fit, sub = sp > 1.5 ? 3 : 1; for (let q = 0; q < sub; q++) list.push([m.t0 + st + sp / FPS * q / sub, f, q]); st += sp / FPS; }
      const grade = gradeFor(m.w, bp.look); let j = 0;
      const emit = async f => {
        const t = (first + f) / FPS, o = P.finish(grade, fxAt(s, m, bp.shots[i + 1], f, n, first + f), wordsAt(bp, t, words));
        await vs.add(t, 1 / FPS); g++; onFrame?.(g / total, o); if (g % 4 == 0) await rest(); if (signal?.aborted) throw new DOMException('Stopped', 'AbortError');
      };
      for await (const fr of framesAt(m.clip, list.map(a => a[0]))) {
        j = fr.i; const [, f, q] = list[j++]; P.load(fr, m.clip, m.w.cx, 1 / (q + 1)); if (!list[j] || list[j][1] !== f) await emit(f);
      }
      while (g < end) await emit(g - first);
    }
    vs.close(); await out.finalize();
  } catch (e) { await out.cancel().catch(() => { }); throw e; } finally { P.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  return Object.assign(new Blob([out.target.buffer], { type: 'video/mp4' }), { hasSound: !!as });
}
async function mute(blob) {
  const input = new MB.Input({ formats: MB.ALL_FORMATS, source: new MB.BlobSource(blob) }), output = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new MB.BufferTarget() });
  const c = await MB.Conversion.init({ input, output, audio: { discard: true } }); await c.execute(); return new Blob([output.target.buffer], { type: 'video/mp4' });
}
window.TC = { mute, FPS, openClip, scout, framesAt, windowOf, decodeAudio, hear, watch, RECIPES, blueprint, plan, Painter, gradeFor, fxAt, wordsAt, wordsY, bigY, speedAt, compose, mixdown, songOffset, render, mk, clamp };
})();
