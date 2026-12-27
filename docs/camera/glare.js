// Shooting through glass.
//   clearGlass: several frames taken while the phone slides sideways. The scene is lined up, and because a reflection sits at
//               another depth it lands somewhere else in each frame. Reflections only ever add light, so the darker, steady value is the scene.
//   clearHaze:  one picture. Takes away the pale veil that glass or low sun lays over dark areas.
const mk = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ctx = c => c.getContext('2d', { willReadFrequently: true });
const luma = (d, n) => { const o = new Float32Array(n); for (let i = 0, j = 0; i < n; i++, j += 4) o[i] = d[j] * .3 + d[j + 1] * .59 + d[j + 2] * .11; return o; };
function box(a, w, h, r) { // mean over a (2r+1) square, edges held
  const t = new Float32Array(w * h), o = new Float32Array(w * h), m = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) { const p = y * w; let s = a[p] * (r + 1); for (let i = 1; i <= r; i++) s += a[p + Math.min(i, w - 1)]; for (let x = 0; x < w; x++) { t[p + x] = s * m; s += a[p + Math.min(x + r + 1, w - 1)] - a[p + Math.max(x - r, 0)]; } }
  for (let x = 0; x < w; x++) { let s = t[x] * (r + 1); for (let i = 1; i <= r; i++) s += t[Math.min(i, h - 1) * w + x]; for (let y = 0; y < h; y++) { o[y * w + x] = s * m; s += t[Math.min(y + r + 1, h - 1) * w + x] - t[Math.max(y - r, 0) * w + x]; } }
  return o;
}
// Contrast-only copy of the picture, so a passing glow doesn't upset the matching
function edges(y, w, h) { const b = box(y, w, h, 6), o = new Float32Array(w * h); for (let i = 0; i < o.length; i++) o[i] = clamp(y[i] - b[i], -28, 28); return o; }
function patch(A, B, w, h, x, y, T, cx, cy, R) { // where the T-square of A at x,y went in B, searching R around cx,cy
  const st = T > 24 ? 2 : 1; let best = 1e9, bx = 0, by = 0; const S = new Map();
  const cost = (dx, dy) => { const k = dx * 4096 + dy; if (S.has(k)) return S.get(k); let s = 0; const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X + T > w || Y + T > h) s = 1e9; else for (let j = 0; j < T; j += st) { let p = (y + j) * w + x, q = (Y + j) * w + X; for (let i = 0; i < T; i += st, p += st, q += st) { const d = A[p] - B[q]; s += d < 0 ? -d : d; } } S.set(k, s); return s; };
  const coarse = R > 4 ? 2 : 1; for (let j = -R; j <= R; j += coarse) for (let i = -R; i <= R; i += coarse) { const c = cost(cx + i, cy + j); if (c < best) { best = c; bx = cx + i; by = cy + j; } }
  if (coarse > 1) { const x0 = bx, y0 = by; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const c = cost(x0 + i, y0 + j); if (c < best) { best = c; bx = x0 + i; by = y0 + j; } } }
  if (best > 1e8) return null; const sub = (l, r) => { const d = l + r - 2 * best; return l < 1e8 && r < 1e8 && d > 0 ? clamp((l - r) / (2 * d), -.5, .5) : 0; };
  let own = 0; for (let j = 0; j < T; j += st) for (let i = 0, p = (y + j) * w + x; i < T; i += st, p += st) own += Math.abs(A[p]);
  return { dx: bx + sub(cost(bx - 1, by), cost(bx + 1, by)), dy: by + sub(cost(bx, by - 1), cost(bx, by + 1)), q: best / (own || 1) };
}
// Least squares fit of x' = a x - b y + c, y' = b x + a y + d  (shift, turn and scale)
function similar(ps) {
  const n = ps.length; let mx = 0, my = 0, ux = 0, uy = 0; for (const p of ps) { mx += p.x; my += p.y; ux += p.u; uy += p.v; } mx /= n; my /= n; ux /= n; uy /= n;
  let sa = 0, sb = 0, ss = 0; for (const p of ps) { const x = p.x - mx, y = p.y - my, u = p.u - ux, v = p.v - uy; sa += x * u + y * v; sb += x * v - y * u; ss += x * x + y * y; }
  const a = ss > 1 ? sa / ss : 1, b = ss > 1 ? sb / ss : 0; return { a, b, c: ux - a * mx + b * my, d: uy - b * mx - a * my };
}
const miss = (m, p) => Math.hypot(m.a * p.x - m.b * p.y + m.c - p.u, m.b * p.x + m.a * p.y + m.d - p.v);
function agree(ps, tol, near) { // the movement most of the picture shares
  let best = [], score = -1;
  const test = m => { if (Math.abs(m.a - 1) > .06 || Math.abs(m.b) > .06) return; const g = ps.filter(p => miss(m, p) < tol), far = near ? Math.hypot(m.c - near.c, m.d - near.d) : 0, s = g.length - Math.min(3, far / 60); if (s > score) { score = s; best = g; } };
  for (const p of ps) test({ a: 1, b: 0, c: p.u - p.x, d: p.v - p.y }); for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) if (Math.hypot(ps[i].x - ps[j].x, ps[i].y - ps[j].y) > 60) test(similar([ps[i], ps[j]]));
  return best.length < 4 ? null : { m: similar(best), n: best.length };
}
export async function clearGlass(frames, w, h, breathe = async () => { }) { // frames: canvases with .c and offset .x .y of the wanted w by h picture inside each
  const mid = frames.length >> 1, K = Math.min(1, 640 / Math.max(w, h)), sw = Math.round(w * K), sh = Math.round(h * K);
  const look = f => { const t = mk(sw, sh), g = ctx(t); g.imageSmoothingQuality = 'high'; g.drawImage(f.c, f.x * K, f.y * K, f.c.width * K, f.c.height * K); const y = luma(g.getImageData(0, 0, sw, sh).data, sw * sh); t.width = 0; return edges(y, sw, sh); }, A = look(frames[mid]);
  const main = mk(w, h); ctx(main).drawImage(frames[mid].c, frames[mid].x, frames[mid].y); frames[mid].c.width = 0; const free = () => frames.forEach(f => f.c.width = 0);
  const T = 40, spots = []; for (let j = 0; j < 8; j++) for (let i = 0; i < 7; i++) { const x = Math.round((sw - T) * (.02 + .96 * i / 6)), y = Math.round((sh - T) * (.02 + .96 * j / 7)); let e = 0; for (let b = 0; b < T; b += 2) for (let a = 0; a < T; a += 2) e += Math.abs(A[(y + b) * sw + x + a]); if (e / (T * T / 4) > 2.2) spots.push({ x, y }); }
  const list = [], pos = { [mid]: { a: 1, b: 0, c: 0, d: 0 } };
  const visit = (i, from) => { // start from the neighbour's movement, as each step is small
    const B = look(frames[i]), g = pos[from] || pos[mid], ps = []; for (const s of spots) { const px = s.x + T / 2, py = s.y + T / 2, gx = Math.round(g.a * px - g.b * py + g.c - px), gy = Math.round(g.b * px + g.a * py + g.d - py), r = patch(A, B, sw, sh, s.x, s.y, T, gx, gy, 14); if (r && r.q < .75) ps.push({ x: px, y: py, u: px + r.dx, v: py + r.dy }); }
    const f = agree(ps, 1.1, g); if (f && f.n >= Math.max(4, ps.length * .3)) { pos[i] = f.m; list.push(i); return i; } pos[i] = g; return i;
  };
  for (let i = mid + 1, p = mid; i < frames.length; i++) p = visit(i, p); await breathe(); for (let i = mid - 1, p = mid; i >= 0; i--) p = visit(i, p); await breathe();
  list.push(mid); list.sort((a, b) => a - b); const n = w * h, N = list.length; if (N < 5) { free(); return { c: main, n: N, cleared: 0, reach: 0 }; }
  // Warp every usable frame onto the middle one, evened out in brightness, and keep their colours
  const base = ctx(main).getImageData(0, 0, w, h).data, all = []; let reach = 0;
  for (const i of list) {
    if (i === mid) { all.push(base); continue; }
    const m = pos[i], s = m.a * m.a + m.b * m.b, c = mk(w, h), g = ctx(c), ia = m.a / s, ib = m.b / s, tx = m.c / K, ty = m.d / K; // the way back
    g.drawImage(main, 0, 0); g.imageSmoothingQuality = 'high'; g.setTransform(ia, -ib, ib, ia, -(ia * tx + ib * ty), -(-ib * tx + ia * ty)); g.drawImage(frames[i].c, frames[i].x, frames[i].y); frames[i].c.width = 0; reach = Math.max(reach, Math.hypot(tx, ty) / w);
    const d = g.getImageData(0, 0, w, h).data, rs = []; for (let k = 0; k < n; k += 997) { const p = base[k * 4 + 1], q = d[k * 4 + 1]; if (p > 12 && p < 235 && q > 6) rs.push(p / q); } rs.sort((a, b) => a - b); const gain = rs.length > 40 ? clamp(rs[rs.length >> 1], .8, 1.25) : 1;
    if (Math.abs(gain - 1) > .012) for (let k = 0; k < d.length; k += 4) { d[k] *= gain; d[k + 1] *= gain; d[k + 2] *= gain; } all.push(d); c.width = 0; await breathe();
  }
  // For every pixel: the plain average, and the average of the darker frames (skipping the very darkest, which may be noise or a passer-by)
  const from = N > 7 ? 1 : 0, to = Math.max(from + 2, Math.round(N * .3)), mean = new Float32Array(n * 3), low = new Float32Array(n * 3), dif = new Float32Array(n), lo = new Float32Array(n), Y = new Float32Array(N), id = new Uint8Array(N);
  for (let i = 0, j = 0, a = 0; i < n; i++, j += 4, a += 3) {
    for (let k = 0; k < N; k++) { const d = all[k], y = d[j] * .3 + d[j + 1] * .59 + d[j + 2] * .11; let p = k; while (p > 0 && Y[p - 1] > y) { Y[p] = Y[p - 1]; id[p] = id[p - 1]; p--; } Y[p] = y; id[p] = k; }
    let r = 0, g = 0, b = 0, R = 0, G = 0, B = 0, ly = 0, my = 0; for (let k = 0; k < N; k++) { const d = all[id[k]]; R += d[j]; G += d[j + 1]; B += d[j + 2]; my += Y[k]; if (k >= from && k < to) { r += d[j]; g += d[j + 1]; b += d[j + 2]; ly += Y[k]; } }
    const q = 1 / N, z = 1 / (to - from); mean[a] = R * q; mean[a + 1] = G * q; mean[a + 2] = B * q; low[a] = r * z; low[a + 1] = g * z; low[a + 2] = b * z; lo[i] = ly * z; dif[i] = my * q - lo[i];
    if (i % 400000 === 399999) await breathe();
  }
  all.length = 0;
  // A reflection is a broad patch of extra light. Fine edges differ only because the line-up is never perfect, so they are discounted.
  const s = dif.slice(); { const t = Float32Array.from(dif.filter((_, i) => i % 53 === 0)).sort(); var noise = t[t.length >> 2] || 0; }
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, e = Math.abs(lo[i + 1] - lo[i - 1]) + Math.abs(lo[i + w] - lo[i - w]); s[i] = Math.max(0, dif[i] - noise - e * .22); }
  const wide = box(box(s, w, h, Math.max(2, Math.round(w / 260))), w, h, Math.max(2, Math.round(w / 260))), out = new ImageData(w, h), o = out.data; let hit = 0;
  for (let i = 0, j = 0, a = 0; i < n; i++, j += 4, a += 3) { let k = clamp((wide[i] - 1.2) / 4.5, 0, 1); k = k * k * (3 - 2 * k); if (k > .5) hit++; o[j] = mean[a] + (low[a] - mean[a]) * k + .5; o[j + 1] = mean[a + 1] + (low[a + 1] - mean[a + 1]) * k + .5; o[j + 2] = mean[a + 2] + (low[a + 2] - mean[a + 2]) * k + .5; o[j + 3] = 255; }
  const c = mk(w, h); ctx(c).putImageData(out, 0, 0); free(); return { c, before: main, n: N, cleared: hit / n, reach };
}
export function veil(img) { // how much pale light lies over each area: a small map, plus the overall level
  const { data: d, width: w, height: h } = img, gw = 14, gh = Math.max(4, Math.round(14 * h / w)), map = new Float32Array(gw * gh), hist = new Uint32Array(256), all = new Uint32Array(256); let count = 0;
  for (let b = 0; b < gh; b++) for (let a = 0; a < gw; a++) { hist.fill(0); let n = 0; const x0 = a * w / gw | 0, x1 = (a + 1) * w / gw | 0, y0 = b * h / gh | 0, y1 = (b + 1) * h / gh | 0, st = Math.max(1, (x1 - x0) / 40 | 0); for (let y = y0; y < y1; y += st) for (let x = x0; x < x1; x += st) { const j = (y * w + x) * 4; const q = Math.min(d[j], d[j + 1], d[j + 2]); hist[q]++; all[q]++; n++; count++; } let s = 0, k = 0; while (k < 255 && (s += hist[k]) < n * .03) k++; map[b * gw + a] = k; }
  // the darkest thing nearby should be nearly black, so look around each area too
  const near = map.slice(); for (let b = 0; b < gh; b++) for (let a = 0; a < gw; a++) { let m = 255; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) if (a + p >= 0 && b + q >= 0 && a + p < gw && b + q < gh) m = Math.min(m, map[(b + q) * gw + a + p]); near[b * gw + a] = m; }
  const sorted = near.slice().sort(), level = sorted[sorted.length * .3 | 0]; let floor = 0, s = 0; while (floor < 255 && (s += all[floor]) < count * .004) floor++;
  return { near, gw, gh, level, hazy: level > 34 && floor > 18 }; // pale things are not haze if something in the picture is still truly dark
}
export function clearHaze(img, much = .85) {
  const { data: d, width: w, height: h } = img, { near, gw, gh, level } = veil(img), top = Math.min(110, level * 1.7 + 14); let m = near.map(v => Math.max(0, Math.min(v, top) - 6) * much); m = box(box(m, gw, gh, 1), gw, gh, 1);
  for (let y = 0; y < h; y++) { const v = clamp((y + .5) / h * gh - .5, 0, gh - 1), y0 = v | 0, y1 = Math.min(gh - 1, y0 + 1), fy = v - y0; for (let x = 0; x < w; x++) {
    const u = clamp((x + .5) / w * gw - .5, 0, gw - 1), x0 = u | 0, x1 = Math.min(gw - 1, x0 + 1), fx = u - x0, a = (m[y0 * gw + x0] * (1 - fx) + m[y0 * gw + x1] * fx) * (1 - fy) + (m[y1 * gw + x0] * (1 - fx) + m[y1 * gw + x1] * fx) * fy, j = (y * w + x) * 4, k = 1 + .3 * a / (255 - a); // the veil was added on top, so taking it off is most of the cure
    d[j] = (d[j] - a) * k; d[j + 1] = (d[j + 1] - a) * k; d[j + 2] = (d[j + 2] - a) * k; } }
  return level;
}
