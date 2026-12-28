// The rider: clothing sculpted as distance fields at load, skinned to a small skeleton, posed every frame with two-bone IK.
import * as T from '../lib/three.module.min.js';
import { clamp, lerp, damp, smooth, noise, TAU } from './util.js';
import { patch } from './shade.js';
import { topTexture, pantsTexture } from './wardrobe.js';

const V = (x, y, z) => new T.Vector3(x, y, z), PI = Math.PI;
// Bind pose, metres. Faces +X (toe edge), left side toward -Z (nose of the board), soles at y=0.
const J = { pelvis: V(0, 0.97, 0), chest: V(0, 1.1, 0), top: V(0, 1.46, 0), head: V(0.01, 1.52, 0), crown: V(0.01, 1.8, 0) };
const side = (z, n) => { J['hip' + n] = V(0, 0.93, z * 0.1); J['knee' + n] = V(0.015, 0.52, z * 0.17); J['ank' + n] = V(0, 0.11, z * 0.24); J['sh' + n] = V(0, 1.42, z * 0.185); J['el' + n] = V(0.02, 1.2, z * 0.37); J['wr' + n] = V(0.05, 0.99, z * 0.53); J['ha' + n] = V(0.075, 0.85, z * 0.63); };
side(-1, 'L'); side(1, 'R');
const X = V(1, 0, 0), Y = V(0, 1, 0), BONES = {}; const bone = (n, a, b, pole = X) => BONES[n] = { o: J[a], e: J[b], pole };
bone('pelvis', 'pelvis', 'chest'); bone('chest', 'chest', 'top'); bone('head', 'head', 'crown');
for (const s of ['L', 'R']) { bone('thigh' + s, 'hip' + s, 'knee' + s); bone('shin' + s, 'knee' + s, 'ank' + s); bone('ua' + s, 'sh' + s, 'el' + s); bone('fa' + s, 'el' + s, 'wr' + s); bone('hand' + s, 'wr' + s, 'ha' + s); bone('foot' + s, 'ank' + s, 'knee' + s); BONES['foot' + s].e = J['ank' + s].clone().add(Y); }
const NAMES = Object.keys(BONES), L1 = J.hipL.distanceTo(J.kneeL), L2 = J.kneeL.distanceTo(J.ankL), A1 = J.shL.distanceTo(J.elL), A2 = J.elL.distanceTo(J.wrL);
const _x = V(), _y = V(), _z = V();
function frame(o, dir, pole, out) { _y.copy(dir).normalize(); _z.crossVectors(pole, _y).normalize(); _x.crossVectors(_y, _z); return out.makeBasis(_x, _y, _z).setPosition(o); }
for (const n of NAMES) { const b = BONES[n]; b.dir = b.e.clone().sub(b.o); b.inv = frame(b.o, b.dir, b.pole, new T.Matrix4()).invert(); }

// --- distance fields
const len = Math.hypot, smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
function cap(x, y, z, a, b, r1, r2) { const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z, px = x - a.x, py = y - a.y, pz = z - a.z, t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)); cap.t = t; return len(px - bx * t, py - by * t, pz - bz * t) - lerp(r1, r2, t); }
const ell = (x, y, z, cx, cy, cz, a, b, c) => { const k = len((x - cx) / a, (y - cy) / b, (z - cz) / c); return (k - 1) * Math.min(a, b, c); };
const fold = (x, y, z, f) => Math.sin(y * f + 2.6 * Math.sin(z * f * 0.31 + x * f * 0.27) + 1.7 * Math.sin(y * f * 0.23 + z * 9)) ;
const quilt = v => Math.pow(Math.abs(Math.sin(v * PI)), 0.55);

const SDF = {
  jacket(x, y, z) { const az = Math.abs(z), s = z < 0 ? 'L' : 'R', E = J['el' + s], S = J['sh' + s], W = J['wr' + s];
    let d = cap(x / 0.8, y, z, V0a, V0b, 0.188, 0.172) * 0.9; d = smin(d, cap(x, y, z, V1a, V1b, 0.088, 0.088), 0.09); d -= 0.010 * quilt(y / 0.082) * smooth(0.86, 0.95, y);
    let a = cap(x, y, z, S, E, 0.088, 0.075); const t1 = cap.t; const b = cap(x, y, z, E, W, 0.076, 0.062), t2 = cap.t; a = smin(a, b, 0.03); a -= 0.008 * quilt((a === b || t1 >= 1 ? 1 + t2 : t1) * 2.9 + 0.15) + 0.0022 * fold(x, y, az, 60) * smooth(0.13, 0, len(x - E.x, y - E.y, z - E.z));
    d = smin(d, a, 0.045); d = smin(d, ell(x, y, z, -0.095, 1.475, 0, 0.085, 0.075, 0.125), 0.05); d = smin(d, cap(x, y, z, V2a, V2b, 0.088, 0.083), 0.03); d -= 0.0022 * fold(x, y, z, 34) * smooth(1.15, 0.95, y);
    return Math.max(d, 0.855 - y, y - 1.565, len(x, y - 1.6, z) < 0.12 ? 0.0 + (0.078 - len(x - 0.01, 0, z)) * (y > 1.53 ? 1 : 0) - 0.0 : -1); },
  // oversized drape shared by hoodies and knits
  drape(x, y, z, hood) { const az = Math.abs(z), s = z < 0 ? 'L' : 'R', E = J['el' + s], S = J['sh' + s], W = J['wr' + s];
    let d = cap(x / 0.86, y, z, D0, D1, 0.222, 0.186) * 0.92; d = smin(d, cap(x, y, z, V1a, V1b, 0.092, 0.092), 0.1); d += 0.022 * smooth(0.845, 0.8, y);
    let a = cap(x, y, z, S, E, 0.108, 0.104); const b = cap(x, y, z, E, W, 0.108, 0.098), t2 = cap.t; a = smin(a, b, 0.04) + 0.036 * smooth(0.84, 0.95, t2) - 0.016 * smooth(0.55, 0.8, t2) * smooth(0.95, 0.82, t2);
    a -= 0.0055 * fold(x * 0.8, y * 1.15 + az * 0.5, az, 42) * (0.35 + smooth(0.16, 0, len(x - E.x, y - E.y, z - E.z)) + smooth(0.4, 0.8, t2)); d = smin(d, a, 0.06);
    if (hood) { d = smin(d, ell(x, y, z, -0.115, 1.465, 0, 0.098, 0.088, 0.15), 0.045); d = smin(d, len(len(x * 1.05 - 0.005, z) - 0.1, (y - 1.485 + x * 0.35) * 0.9) - 0.03, 0.03); } else d = smin(d, len(len(x, z) - 0.083, (y - 1.51) * 0.8) - 0.021, 0.02);
    d -= 0.0058 * fold(x, y * 0.9 + z * 0.35, z, 27) * smooth(1.32, 0.9, y) * smooth(0.8, 0.86, y); return Math.max(d, 0.775 - y, y - 1.565, y > 1.5 ? 0.074 - len(x - 0.01, z) : -1); },
  hoodie(x, y, z) { return SDF.drape(x, y, z, 1); }, shell(x, y, z) { return SDF.drape(x, y, z, 1); }, crew(x, y, z) { return SDF.drape(x, y, z, 0); },
  cap(x, y, z) { let d = Math.max(ell(x, y, z, -0.012, 1.705, 0, 0.134, 0.128, 0.12), 1.712 - y); const b = Math.max(Math.abs(y - 1.722 - x * 0.12 + z * z * 2.2) - 0.007, len((x + 0.1) * 0.95, z * 1.12) - 0.112, x + 0.09); return smin(d, b, 0.012) - 0.0015 * (Math.abs(z) < 0.005 ? -1 : 0); }, // cap is worn backwards
  knit(x, y, z) { return SDF.drape(x, y, z, 0); },
  pants(x, y, z) { const az = Math.abs(z), s = z < 0 ? 'L' : 'R', K = J['knee' + s], A = J['ank' + s]; let l = cap(x, y, z, J['hip' + s], K, 0.128, 0.137); l = smin(l, cap(x + 0.004, y, z, K, PA[s], 0.14, 0.166), 0.05); let d = smin(l, ell(x, y, z, -0.015, 0.92, 0, 0.162, 0.17, 0.2), 0.07);
    d = smin(d, Math.max(Math.abs(y - 0.6) - 0.085, Math.abs(x + 0.005) - 0.07, Math.abs(az - 0.275 - (0.6 - y) * 0.18) - 0.03), 0.02); // cargo pocket
    d -= 0.0115 * fold(x * 0.7, y * 1.1, az, 25) * (0.45 + 0.6 * smooth(0.22, 0, Math.abs(y - 0.5))) + 0.012 * fold(x * 0.6, y * 1.5, az * 0.6, 31) * smooth(0.36, 0.14, y); d += 0.034 * smooth(0.79, 0.87, y); return Math.max(d, 0.062 - y, y - 1.03); },
  beanie(x, y, z) { let d = ell(x, y, z, -0.012, 1.705, 0, 0.13, 0.138, 0.117); d = smin(d, ell(x, y, z, -0.055, 1.795, 0, 0.082, 0.07, 0.078), 0.05); const lo = 1.688 - smooth(0.05, -0.08, x) * 0.05, cf = Math.max(ell(x, y, z, -0.012, 1.705, 0, 0.139, 0.147, 0.126), Math.abs(y - lo - 0.035) - 0.03); d = smin(d, cf, 0.008); d -= 0.0022 * Math.sin(Math.atan2(z, x + 0.012) * 46); return Math.max(d, lo - y); },
  pom(x, y, z) { return ell(x, y, z, -0.03, 1.875, 0, 0.05, 0.047, 0.05) - 0.006 * Math.sin(x * 210) * Math.sin(y * 190) * Math.sin(z * 200); },
  hair(x, y, z) { return ell(x, y, z, -0.05, 1.6, 0, 0.07, 0.13, 0.1) - 0.006 * Math.sin(z * 170 + 2 * Math.sin(y * 30)) - 0.004 * Math.sin(z * 90 + y * 25); },
  boots(x, y, z) { const A = z < 0 ? J.ankL : J.ankR; let d = cap(x, y, z, V(-0.075, 0.055, A.z), V(0.145, 0.045, A.z), 0.058, 0.052); d = smin(d, cap(x, y, z, V(-0.02, 0.1, A.z), V(-0.005, 0.27, A.z * 0.95), 0.068, 0.07), 0.06); return Math.max(d - 0.002 * Math.sin(y * 160) * smooth(0.0, 0.05, x), -y); },
  gloves(x, y, z) { const s = z < 0 ? 'L' : 'R', W = J['wr' + s], H = J['ha' + s], g = z < 0 ? -1 : 1; let d = cap(x, y, z, W, H, 0.044, 0.041); d = smin(d, cap(x, y, z, W.clone().lerp(H, 0.3), H.clone().add(V(0.055, 0.045, -g * 0.02)), 0.02, 0.018), 0.02); return smin(d, cap(x, y, z, W.clone().lerp(J['el' + s], 0.12), W, 0.066, 0.056), 0.012); },
  helmet(x, y, z) { let d = ell(x, y, z, -0.005, 1.69, 0, 0.136, 0.125, 0.115); d = smin(d, ell(x, y, z, -0.03, 1.6, 0, 0.095, 0.09, 0.106), 0.03); const f = Math.max(0.052 - x, y - 1.725 - (x - 0.05) * 0.1); d = Math.max(d, -(Math.max(0.03 - x + (1.6 - y) * 0.2, y - 1.722))); d = Math.min(d, Math.max(ell(x, y, z, 0.03, 1.722, 0, 0.142, 0.03, 0.1), 0.05 - x)); return d - 0.0022 * (Math.abs(z) < 0.012 || Math.abs(Math.abs(z) - 0.05) < 0.007 ? -1 : 0) * (y > 1.74 ? 1 : 0); },
  strap(x, y, z) { return Math.max(Math.abs(ell(x, y, z, -0.005, 1.68, 0, 0.142, 0.14, 0.122)) - 0.004, Math.abs(y - 1.672) - 0.019, x - 0.08); },
  face(x, y, z) { let d = ell(x, y, z, 0.015, 1.655, 0, 0.098, 0.115, 0.083); d = smin(d, ell(x, y, z, 0.075, 1.6, 0, 0.042, 0.045, 0.045), 0.05); return smin(d, cap(x, y, z, V(0, 1.45, 0), V(0.005, 1.58, 0), 0.072, 0.07), 0.04) - 0.0018 * fold(x, y, z, 70) * smooth(1.6, 1.52, y); },
  goggle(x, y, z) { const e = ell(x, y, z, 0.0, 1.668, 0, 0.133, 0.15, 0.112); return Math.max(e, 0.055 - x, Math.abs(y - 1.668 + z * z * 1.4) - 0.047, Math.abs(z) - 0.092); },
  lens(x, y, z) { const e = ell(x, y, z, 0.0, 1.668, 0, 0.1365, 0.16, 0.115); return Math.max(e, 0.062 - x, Math.abs(y - 1.668 + z * z * 1.4) - 0.038, Math.abs(z) - 0.083); },
};
const D0 = V(0, 0.86, 0), D1 = V(0, 1.31, 0), PA = { L: V(0, 0.11, -0.232), R: V(0, 0.11, 0.232) };
const V0a = V(0, 0.93, 0), V0b = V(0, 1.31, 0), V1a = V(-0.005, 1.4, -0.15), V1b = V(-0.005, 1.4, 0.15), V2a = V(0, 1.44, 0), V2b = V(0.005, 1.56, 0);

function sculpt(f, lo, hi, c, colour, allow, uvf) { // naive surface nets
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / c) + 1), [nx, ny, nz] = n, D = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), at = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) D[at(i, j, k)] = f(lo[0] + i * c, lo[1] + j * c, lo[2] + k * c);
  const pos = [], idx = [], cn = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], ed = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const v = cn.map(q => D[at(i + q[0], j + q[1], k + q[2])]); let m = 0; for (let q = 0; q < 8; q++) if (v[q] < 0) m++; if (!m || m === 8) continue; let x = 0, y = 0, z = 0, w = 0;
    for (const [a, b] of ed) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); x += lerp(cn[a][0], cn[b][0], t); y += lerp(cn[a][1], cn[b][1], t); z += lerp(cn[a][2], cn[b][2], t); w++; } id[at(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + x / w) * c, lo[1] + (j + y / w) * c, lo[2] + (k + z / w) * c); }
  const quad = (a, b, d, e, fl) => { if (a < 0 || b < 0 || d < 0 || e < 0) return; fl ? idx.push(a, b, d, a, d, e) : idx.push(a, d, b, a, e, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const s = D[at(i, j, k)] < 0;
    if (s !== D[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], s);
    if (s !== D[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], s);
    if (s !== D[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], s); }
  const N = pos.length / 3, nor = new Float32Array(N * 3), col = new Float32Array(N * 3), si = new Uint16Array(N * 4), sw = new Float32Array(N * 4), uv = new Float32Array(N * 2), e = 0.004, C = new T.Color(), p = V();
  for (let i = 0; i < N; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], d0 = f(x, y, z); let a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), g = f(x, y, z + e) - f(x, y, z - e); const l = len(a, b, g) || 1; a /= l; b /= l; g /= l; nor.set([a, b, g], i * 3);
    let ao = 0; for (const h of [0.02, 0.05, 0.09]) ao += clamp((h - f(x + a * h, y + b * h, z + g * h)) / h, 0, 1); C.set(colour(x, y, z, a)); const k = 1 - 0.3 * ao; col.set([C.r * k, C.g * k, C.b * k], i * 3);
    if (uvf) uv.set(uvf(x, y, z), i * 2); p.set(x, y, z); const w = allow(x, y, z).map(nm => { const q = BONES[nm]; return [NAMES.indexOf(nm), 1 / Math.pow(Math.max(0.01, cap(x, y, z, q.o, q.e, 0, 0)), 4.5)]; }).sort((m, o) => o[1] - m[1]).slice(0, 4), sm = w.reduce((m, o) => m + o[1], 0); w.forEach(([q, o], j) => { si[i * 4 + j] = q; sw[i * 4 + j] = o / sm; }); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}

function boardGeo(b = {}) { const L = 0.79 * (b.len || 1), W0 = b.wid || 1, nz = 56, nx = 8, pos = [], uv = [], ix = [[], [], []]; const prof = z => { const a = Math.abs(z), w = 0.122 + 0.03 * Math.pow(clamp(a / 0.6), 2.2), t = clamp((a - 0.6) / (L - 0.6)); return [w * W0 * (b.nose ? 1 - z * 0.13 : 1) * Math.sqrt(Math.max(0, 1 - Math.pow(t, b.nose && z < 0 ? 2.1 : b.tail && z > 0 ? 7 : 3))), 0.1 * t * t + 0.004 * (1 - Math.pow(clamp(a / 0.6), 2))]; };
  for (const top of [1, 0]) for (let j = 0; j <= nz; j++) { const z = -Math.cos(j / nz * PI) * L * 0.9999, zz = lerp(z, (j / nz * 2 - 1) * L, 0.7), [w, y] = prof(zz); for (let i = 0; i <= nx; i++) { const u = i / nx * 2 - 1; pos.push(u * w, y + top * 0.011, zz - (b.tail && zz > 0.5 ? 0.15 * Math.pow(1 - Math.abs(u), 1.3) * smooth(0.5, L, zz) : 0)); uv.push(u * w / 0.31 + 0.5, zz / (2 * L) + 0.5); } }
  const W = nx + 1, o = W * (nz + 1); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * W + i; ix[0].push(a, a + W, a + 1, a + 1, a + W, a + W + 1); ix[1].push(o + a, o + a + 1, o + a + W, o + a + 1, o + a + W + 1, o + a + W); }
  for (let j = 0; j < nz; j++) { const a = j * W, b = a + nx; ix[2].push(a, o + a, a + W, a + W, o + a, o + a + W, b, b + W, o + b, b + W, o + b + W, o + b); }
  const mk = i => { let g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix[i]); if (i === 2) g = g.toNonIndexed(); g.computeVertexNormals(); return g; }; return [mk(0), mk(1), mk(2)]; }

export function boardArt(b, base, W = 160, H = 820) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), k = W / 160; g.scale(k, H / 820); g.fillStyle = base ? b.b : b.a; g.fillRect(0, 0, 160, 820); const F = base ? b.a : b.b, A = b.c;
  if (b.pat === 0) { for (let i = 0; i < 9; i++) { g.fillStyle = i % 3 === 2 ? A : F; g.beginPath(); g.moveTo(0, 120 + i * 34 + i * i * 3); g.lineTo(160, 20 + i * 34 + i * i * 3); g.lineTo(160, 34 + i * 38 + i * i * 3); g.lineTo(0, 136 + i * 38 + i * i * 3); g.fill(); } }
  if (b.pat === 1) { for (let i = 0; i < 26; i++) { g.fillStyle = [F, A, '#5fb3dc'][i % 3]; const y = 420 + (i * 97) % 380, x = (i * 61) % 160; g.beginPath(); g.moveTo(x, y - 60); g.lineTo(x + 34, y + 10); g.lineTo(x - 6, y + 40); g.lineTo(x - 36, y + 4); g.fill(); } }
  if (b.pat === 2) { g.strokeStyle = F; for (let i = 0; i < 26; i++) { g.lineWidth = i % 5 ? 1.6 : 3.4; if (i === 10) g.strokeStyle = A; if (i === 11) g.strokeStyle = F; g.beginPath(); for (let a = 0; a <= 64; a++) { const t = a / 64 * TAU, r = i * 17 + 6, q = 1 + 0.3 * noise(Math.cos(t) * 1.4 + i * 0.09, Math.sin(t) * 1.4, 5); const x = 60 + Math.cos(t) * r * q * 0.7, y = 300 + Math.sin(t) * r * q * 1.3; a ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); } }
  if (b.pat === 3) { for (let i = 0; i < 900; i++) { const h = noise(i, 1, 2) * 0.5 + 0.5; g.fillStyle = i % 23 === 0 ? A : F; g.fillRect(Math.floor((noise(i, 7, 1) * 0.5 + 0.5) * 20) * 8, Math.floor((noise(i, 3, 6) * 0.5 + 0.5) * 100) * 8.2, 8 * (1 + Math.floor(h * 5)), 4); } }
  if (b.pat === 4) { for (let i = 0; i < 11; i++) { g.fillStyle = i % 3 === 1 ? A : F; g.beginPath(); for (let a = 0; a <= 40; a++) { const t = a / 40 * TAU, r = 46 * (1 + 0.5 * noise(Math.cos(t) * 1.5 + i * 3, Math.sin(t) * 1.5, 11)); g.lineTo((i * 71) % 170 + Math.cos(t) * r * 0.8, 60 + i * 70 + Math.sin(t) * r); } g.fill(); } }
  if (b.pat === 5) { ['#f0b054', '#e8803a', F, '#a93a45', A].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(80, 420, 150 - i * 27, 0, 7); g.fill(); }); for (let i = 0; i < 9; i++) { g.fillStyle = b.a; g.fillRect(0, 440 + i * 17, 160, 3 + i * 1.3); } for (let i = 0; i < 5; i++) { g.fillStyle = [A, '#a93a45', F, '#e8803a', '#f0b054'][i]; g.fillRect(0, 60 + i * 13, 160, 13); g.fillRect(0, 700 - i * 13, 160, 13); } }
  if (b.pat === 6) { for (let y = 0; y < 21; y++) for (let x = 0; x < 4; x++) if ((x + y) & 1) { g.fillStyle = F; g.fillRect(x * 40, y * 40, 40, 40); } g.fillStyle = A; g.fillRect(0, 340, 160, 120); }
  if (b.pat === 7) { for (let i = 0; i < 160; i += 2) { g.strokeStyle = `rgba(70,38,14,${0.12 + 0.3 * Math.abs(noise(i / 5, 1, 3))})`; g.lineWidth = 2; g.beginPath(); for (let y = 0; y <= 820; y += 20) g.lineTo(i + 9 * noise(i / 30, y / 190, 8), y); g.stroke(); } g.fillStyle = F; g.fillRect(66, 0, 9, 820); g.fillStyle = A; g.fillRect(80, 0, 5, 820); g.fillStyle = F; g.beginPath(); g.arc(80, 250, 46, 0, 7); g.fill(); g.fillStyle = A; g.beginPath(); g.moveTo(40, 272); g.lineTo(72, 222); g.lineTo(86, 244); g.lineTo(98, 230); g.lineTo(121, 272); g.fill(); }
  g.save(); g.translate(base ? 112 : 104, base ? 720 : 770); g.rotate(-PI / 2); g.fillStyle = b.pat === 3 && !base ? A : base ? A : b.pat === 2 ? A : '#fff'; g.font = `800 italic ${base ? 118 : 62}px "Barlow Condensed",Impact,sans-serif`; g.fillText(base ? 'WHITEFALL' : 'WHITEFALL', 0, 0, base ? 620 : 300); g.restore(); return c;
}

// grabs: hand(s), board point x z, body pitch, board tip and turn, then (both hands) second point, and hip height
const AIR = [['l', 0.03, -0.72, 0.62, 0.3, 0.22], ['l', 0.15, -0.06, 1.12, 0, 0], ['r', 0.15, 0.03, 1.12, 0, 0], ['r', -0.14, 0.06, 0.8, -0.25, -0.35], ['r', 0.03, 0.72, 0.62, -0.3, -0.22], ['l', 0.15, -0.1, 1.05, 0.25, 0.3], ['l', -0.14, -0.05, 0.8, 0.25, 0.3], ['l', -0.14, -0.12, 0.55, 0.35, 0.45],
  ['b', -0.05, -0.68, 0.9, 0.5, 0.1, 0.09, -0.66], ['r', 0.14, -0.4, 1.2, 0.3, 0.2], ['b', 0.15, -0.12, 1.0, 0, 0, -0.14, 0.12], ['r', -0.14, 0.0, 1.25, 0.1, -0.15], ['b', 0.09, 0.66, 0.9, -0.5, -0.1, -0.05, 0.68], ['r', 0.15, 0.03, 1.45, 0, 0, 0, 0, 0.56], ['l', 0.14, 0.4, 1.2, -0.3, -0.2], ['b', 0.05, -0.66, 1.3, 0, 0, 0.05, 0.66, 0.36], ['n', 0, 0]];
const KEYS = ['h', 'hx', 'hz', 'pitch', 'roll', 'twist', 'head', 'lx', 'ly', 'lz', 'rx', 'ry', 'rz', 'edge', 'bp', 'by'];
export class Rider {
  constructor(scene) {
    this.g = new T.Group(); scene.add(this.g); this.body = new T.Group(); this.g.add(this.body); this.boardG = new T.Group(); this.body.add(this.boardG);
    this.bones = NAMES.map(() => { const b = new T.Bone(); b.matrixAutoUpdate = false; this.body.add(b); return b; }); this.sk = new T.Skeleton(this.bones, NAMES.map(() => new T.Matrix4()));
    this.s = {}; for (const k of KEYS) this.s[k] = [0, 0]; this.s.h[0] = 0.8; this.meshes = {}; this.flail = 0;
     this.topM = patch(new T.MeshStandardMaterial({ roughness: 0.22, metalness: 0 }), { key: 'bt' }); this.baseM = patch(new T.MeshStandardMaterial({ roughness: 0.3 }), { key: 'bt' });
    const blk = patch(new T.MeshStandardMaterial({ color: 0x17191c, roughness: 0.55 }), { key: 'std' }), st = patch(new T.MeshStandardMaterial({ color: 0xaab0b5, roughness: 0.3, metalness: 0.9 }), { key: 'std' });
    const add = (g, m, p = this.boardG) => { const q = new T.Mesh(g, m); q.castShadow = q.receiveShadow = true; p.add(q); return q; }; const e0 = new T.BufferGeometry(); this.deck = [this.topM, this.baseM, st].map(m => add(e0, m));
    for (const [z, an] of [[-0.25, 0.26], [0.25, -0.12]]) { const o = new T.Group(); o.position.set(-0.01, 0.014, z); o.rotation.y = an; this.boardG.add(o); add(new T.BoxGeometry(0.25, 0.022, 0.115).translate(0, 0.013, 0), blk, o); const hb = new T.CylinderGeometry(0.088, 0.072, 0.24, 12, 1, true, PI * 1.5 - 1.05, 2.1).rotateY(0).translate(-0.02, 0.15, 0); const m = add(hb, blk, o); m.rotation.z = -0.1; blk.side = T.DoubleSide; for (const [x, y, r] of [[0.03, 0.098, 0.5], [0.115, 0.055, 0.15]]) { const s = add(new T.TorusGeometry(0.063, 0.011, 6, 14, PI).scale(1, 0.8, 1), blk, o); s.rotation.y = PI / 2; s.position.set(x, y - 0.03, 0); } for (const q of [-1, 1]) add(new T.BoxGeometry(0.2, 0.05, 0.008).translate(-0.01, 0.04, q * 0.062), blk, o); }
  }
  setBoard(b) { boardGeo(b).forEach((g, i) => { this.deck[i].geometry.dispose(); this.deck[i].geometry = g; }); for (const [m, k] of [[this.topM, 0], [this.baseM, 1]]) { m.map?.dispose(); m.map = new T.CanvasTexture(boardArt(b, k)); m.map.colorSpace = T.SRGBColorSpace; m.map.anisotropy = 4; m.needsUpdate = true; } }
  setOutfit(o) { // {top, pants, head, lens}: only rebuilds what changed
    const c0 = this.cur || {}, torso = ['pelvis', 'chest'], arm = z => z < 0 ? ['uaL', 'faL'] : ['uaR', 'faR'], leg = z => z < 0 ? ['thighL', 'shinL'] : ['thighR', 'shinR'], hd = () => ['head'];
    const cloth = (q = {}, amp = 0.0032) => patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, envMapIntensity: 0.75, ...q }), { key: `cloth${amp}${q.metalness ? 1 : 0}${q.map ? 'm' : ''}`, vpars: 'uniform float uCloth;', vert: `transformed+=objectNormal*(sin(position.y*19.+uTime*21.)*sin(position.z*13.-uTime*17.+position.x*9.)+.5*sin(position.y*37.-uTime*33.))*${amp.toFixed(4)}*uCloth;` });
    const drop = n => { const m = this.meshes[n]; if (m) { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); this.body.remove(m); delete this.meshes[n]; } };
    const mk = (n, f, lo, hi, c, col, allow, mat, uvf) => { drop(n); this.geo ||= {}; const key = n === 'top' || n === 'pants' ? n + (o[n].kind || '') : 0, white = key && !(n === 'top' && o.top.kind === 'puffer'); let g = white && this.geo[key]; if (!g) { g = sculpt(SDF[f], lo, hi, c, col, allow, uvf); if (white) this.geo[key] = g; } const m = new T.SkinnedMesh(white ? g.clone() : g, mat || cloth()); m.bind(this.sk, new T.Matrix4()); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.body.add(m); this.meshes[n] = m; };
    const topUV = (x, y, z) => { const s = z < 0 ? 'L' : 'R', S = J['sh' + s], E = J['el' + s], W = J['wr' + s], a = cap(x, y, z, S, E, 0.1, 0.1), ta = cap.t, b = cap(x, y, z, E, W, 0.1, 0.1), tb = cap.t; if (Math.abs(z) > 0.215 && Math.min(a, b) < 0.03) { const L = a < b ? ta * A1 : A1 + tb * A2; return [(o.top.kind !== 'knit' ? 0.1 : 0.5) + Math.atan2(z - (z < 0 ? -1 : 1) * (0.185 + L * 0.62), Math.abs(x) + 0.03) * 0.11 / 0.64, (1.42 - L * 1.05 - 0.75) / 0.75]; } return [0.5 + Math.atan2(z, Math.abs(x) + 0.02) * 0.2 / 0.64, (y - 0.75) / 0.75]; };
    const hem = (x, y, z) => Math.abs(z) < 0.13 || (y < 1.12 && Math.abs(z) < 0.285 + (1.12 - y) * 0.2) ? (y < 0.93 ? ['pelvis', 'pelvis', 'chest', z < 0 ? 'thighL' : 'thighR'] : torso) : [...torso, ...arm(z)];
    if (o.top !== c0.top) { const p = o.top; if (p.kind === 'puffer') mk('top', 'jacket', [-0.24, 0.83, -0.64], [0.24, 1.6, 0.64], 0.0125, (x, y, z) => x > 0.05 && Math.abs(z) < 0.009 && y > 0.86 ? '#0e0f10' : y > 1.33 + Math.abs(z) * 0.1 || y < 0.885 ? p.c[1] : p.c[0], (x, y, z) => Math.abs(z) < 0.12 ? torso : [...torso, ...arm(z)]);
      else mk('top', p.kind, [-0.27, 0.75, -0.7], [0.27, 1.6, 0.7], 0.0135, (x, y, z) => p.kind === 'shell' && x > 0.03 && Math.abs(z) < 0.008 ? '#3a3a3a' : '#ffffff', hem, cloth({ map: topTexture(p), roughness: p.kind === 'shell' ? 0.62 : 0.95, envMapIntensity: 0.5, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -1800 }, 0.0055), topUV); }
    if (o.pants !== c0.pants) mk('pants', 'pants', [-0.26, 0.04, -0.46], [0.26, 1.05, 0.46], 0.0135, () => '#ffffff', (x, y, z) => ['pelvis', ...leg(z)], cloth({ map: pantsTexture(o.pants), roughness: 0.92, envMapIntensity: 0.55 }, 0.0095), (x, y, z) => { const A = Math.abs(z), cz = 0.1 + (0.93 - Math.min(0.93, y)) * 0.16; return [Math.atan2(A - cz, Math.abs(x) + 0.02) * 0.14 / 0.6 + (x < 0 ? 0.37 : 0), y / 0.6]; });
    if (!this.meshes.boots) { mk('boots', 'boots', [-0.17, -0.02, -0.34], [0.23, 0.32, 0.34], 0.011, (x, y) => y < 0.022 ? '#cfcac0' : '#26241f', (x, y, z) => y > 0.2 ? [z < 0 ? 'footL' : 'footR', z < 0 ? 'shinL' : 'shinR'] : [z < 0 ? 'footL' : 'footR']); mk('gloves', 'gloves', [-0.08, 0.76, -0.72], [0.2, 1.1, 0.72], 0.0095, (x, y, z) => y > 0.975 ? '#3b3d40' : '#26282b', (x, y, z) => [z < 0 ? 'handL' : 'handR']);
      mk('face', 'face', [-0.1, 1.36, -0.12], [0.15, 1.79, 0.12], 0.0095, (x, y) => y > 1.625 && x > 0.02 ? '#c08a6c' : '#22262b', (x, y) => y > 1.55 ? ['head'] : ['head', 'chest']); mk('strap', 'strap', [-0.17, 1.63, -0.15], [0.12, 1.71, 0.15], 0.006, (x, y) => Math.abs(y - 1.672) < 0.006 ? '#f2f0ea' : '#17191c', hd); mk('goggle', 'goggle', [0.03, 1.6, -0.12], [0.16, 1.74, 0.12], 0.006, () => '#111315', hd); }
    if (o.head !== c0.head) { for (const n of ['hat', 'pom', 'hair']) drop(n); const h = o.head; if (h.kind === 'helmet') mk('hat', 'helmet', [-0.17, 1.48, -0.15], [0.2, 1.84, 0.15], 0.0085, () => h.c, hd, cloth({ roughness: 0.34 }, 0)); else { if (h.kind === 'cap') mk('hat', 'cap', [-0.25, 1.62, -0.15], [0.16, 1.87, 0.15], 0.0075, () => h.c, hd, cloth({ roughness: 0.95, envMapIntensity: 0.4 }, 0)); else mk('hat', 'beanie', [-0.18, 1.6, -0.15], [0.16, 1.9, 0.15], 0.0085, (x, y) => h.c2 && y < 1.752 - smooth(0.05, -0.08, x) * 0.05 ? h.c2 : h.c, hd, cloth({ roughness: 1, envMapIntensity: 0.4 }, 0)); if (h.kind === 'pom') mk('pom', 'pom', [-0.11, 1.8, -0.08], [0.05, 1.95, 0.08], 0.008, () => h.c2, hd, cloth({ roughness: 1 }, 0.004)); mk('hair', 'hair', [-0.15, 1.44, -0.13], [0.05, 1.76, 0.13], 0.0095, () => '#5a3b22', (x, y) => y > 1.56 ? ['head'] : ['head', 'head', 'chest'], cloth({ roughness: 0.6 }, 0.006)); } }
    if (o.lens !== c0.lens) mk('lens', 'lens', [0.03, 1.6, -0.12], [0.16, 1.74, 0.12], 0.005, () => o.lens.c, hd, cloth({ roughness: 0.06, metalness: 1, envMapIntensity: 1.6 }, 0));
    this.cur = { ...o };
  }

  // see-through copy that shares the main rider's clothes
  ghostOf(r) {
    const mat = this.gm ||= new T.MeshBasicMaterial({ color: 0x1f8fff, transparent: true, opacity: 0.45, depthWrite: false }); for (const k in this.meshes) this.body.remove(this.meshes[k]); this.meshes = {};
    for (const k in r.meshes) { const m = new T.SkinnedMesh(r.meshes[k].geometry, mat); m.bind(this.sk, new T.Matrix4()); m.frustumCulled = false; this.body.add(m); this.meshes[k] = m; }
    this.deck.forEach((m, i) => { m.geometry = r.deck[i].geometry; }); this.boardG.traverse(o => { if (o.isMesh) { o.material = mat; o.castShadow = false; } });
  }

  // sim -> pose. o: {menu}
  update(sim, dt, o = {}) {
    const s = this.s, m = sim.mode, sp = sim.speed, sw = sim.sw * (m === 'air' ? sim.takeSw * sim.sw : 1), t = sim.t, tgt = {}; const set = (k, v, w = 13, z = 0.85) => tgt[k] = [v, w, z];
    const I = sim.input, lean = sim.lean * sw, sk = sim.skid; let c = 0.13 + clamp(sp / 40) * 0.12 + Math.abs(lean) * 0.2;
    if (o.menu) { const br = Math.sin(o.time * 1.5) * 0.004; set('h', 0.86 + br); set('hx', -0.02); set('hz', 0.03); set('pitch', 0.1); set('roll', 0.03); set('twist', 0.35); set('head', 0.75 + 0.25 * Math.sin(o.time * 0.5)); set('lx', 0.12); set('ly', -0.46); set('lz', -0.16); set('rx', 0.1); set('ry', -0.45); set('rz', 0.14); set('edge', 0); set('bp', 0); set('by', 0); }
    else if (m === 'ground') { c = Math.max(c, sim.charge * 0.78, sim.imp * 1.25 * smooth(0.6, 0, sim.safeT), sim.tuck * 0.72); const ed = lean * (0.3 + clamp(sp / 22) * 0.42) + sim.brake * -0.38; const j = sp > 3 ? Math.sin(t * 23) * 0.004 * clamp(sp / 20) : 0;
      set('h', lerp(0.84, 0.5, clamp(c)) + j, 17, 0.62); set('hx', -0.07 - c * 0.12 + lean * 0.1); set('hz', -0.03 * sw); set('pitch', 0.24 + c * 0.72 + lean * -0.12, 14); set('roll', 0.06 * sw + sim.tuck * 0.35 * sw); set('twist', (0.4 + sim.tuck * 0.3) * sw - lean * 0.25); set('head', 1.15 * sw); set('edge', ed, 12, 1); set('bp', 0); set('by', sim.brake * 0.9 * sw, 9, 1);
      const sway = Math.sin(t * 2.1) * 0.03; set('lx', 0.2 - lean * 0.14 + sim.tuck * 0.05, 9, 0.6); set('ly', -0.36 - c * 0.1 + Math.max(0, lean) * 0.1 + sway, 9, 0.6); set('lz', -0.3 + sim.tuck * 0.18 - sim.charge * -0.12, 9, 0.6); set('rx', 0.08 - lean * 0.18 - sim.charge * 0.2, 9, 0.6); set('ry', -0.34 - c * 0.08 + Math.max(0, -lean) * 0.12 - sway, 9, 0.6); set('rz', 0.33 - sim.tuck * 0.22, 9, 0.6);
      if (sim.butter) { const e = sim.bEnd, w = Math.sin(t * 6) * 0.05; set('h', 0.68, 14); set('hz', -0.24 * e, 11); set('roll', 0.3 * e, 11); set('bp', -0.3 * e, 12); set('twist', clamp(sim.bv / 6, -1, 1) * 0.8 + 0.3 * sw, 9); set('edge', 0); set('by', 0); set('lx', 0.1); set('ly', 0.02 + w); set('lz', -0.52); set('rx', 0.05); set('ry', 0.02 - w); set('rz', 0.52); } }
    else if (m === 'rail') { const b = Math.abs(sim.railYaw) / 1.57, w = Math.sin(t * 7) * 0.05; set('h', 0.66 - Math.abs(sim.press) * 0.1); set('hx', -0.06); set('hz', sim.press * -0.2 * sim.sw); set('pitch', 0.5); set('roll', -sim.press * 0.15 * sim.sw); set('twist', -sim.railYaw * 0.75 + 0.3 * sw * (1 - b)); set('head', sw * lerp(1.15, 0.1, b) - sim.railYaw * 0.35); set('edge', 0); set('bp', 0); set('by', 0); set('lx', 0.12); set('ly', 0.02 + w); set('lz', -0.5); set('rx', 0.06); set('ry', 0.02 - w); set('rz', 0.5); }
    else if (m === 'air') { const up = smooth(0, 0.18, sim.airT), ld = smooth(0.42, 0.12, sim.tland), sv = clamp(sim.sv / 8, -1, 1), fv = clamp(sim.fv / 6, -1, 1), g = sim.grab, k = up * (1 - ld), tk = lerp(0.72, g >= 0 ? 0.395 : lerp(0.58, 0.46, Math.max(Math.abs(sv), Math.abs(fv))), k);
      set('h', tk, 15); set('hx', -0.09); set('hz', 0); set('pitch', lerp(0.4, 0.75, k), 12); set('roll', 0, 12); set('twist', sv * 0.7 + 0.2 * sw, 8); set('head', sv * 0.9 + sw * 0.5 * (1 - Math.abs(sv)), 8); set('edge', 0); set('bp', 0, 10); set('by', 0, 10);
      const sp2 = 1 - Math.abs(sv) * 0.45; set('lx', 0.18 * sp2 + 0.06); set('ly', -0.1 * k - 0.12 + ld * 0.05); set('lz', -0.46 * sp2); set('rx', 0.12 + sv * 0.08); set('ry', -0.08 - 0.1 * k); set('rz', 0.46 * sp2);
      if (g >= 0 && ld < 0.6) { const G = AIR[g], tw = 1 + 0.45 * smooth(0.6, 0.95, sim.grabT); this.gr = G;
        if (g === 16) { const q = Math.min(1, sim.grabT * 4); set('by', 1.25 * q, 10); set('twist', -0.9 * q, 9); set('h', 0.6); set('lx', 0.1); set('ly', 0.12); set('lz', -0.52); set('rx', 0.05); set('ry', 0.12); set('rz', 0.52); }
        else { const z = G[0] === 'b' ? (G[2] + G[7]) / 2 : G[2]; set('pitch', G[3], 12); set('roll', z < -0.5 ? 0.5 : z > 0.5 ? -0.5 : 0, 12); set('bp', G[4] * tw, 9); set('by', G[5] * tw, 9); if (G[8]) set('h', G[8], 14); if (g === 7) { set('edge', -0.5 * tw, 9); set('hx', 0.05); } if (g === 11 || g === 13) set('hx', -0.16); }
        if (g === 16 || G[0] === 'b') {} else if (G[0] === 'l') { set('rx', -0.12); set('ry', 0.22); set('rz', 0.5); } else { set('lx', 0.0); set('ly', 0.22); set('lz', -0.52); } } }
    else { const f = Math.exp(-sim.crashT * 0.9), q = n => Math.sin(t * 11 * f + n) * f; set('h', 0.62 + 0.14 * q(1)); set('hx', -0.05); set('hz', 0.08 * q(2)); set('pitch', 0.6 + 0.6 * q(3)); set('roll', 0.5 * q(4)); set('twist', 0.6 * q(5)); set('head', 0.4 * q(6)); set('edge', 0); set('bp', 0); set('by', 0); set('lx', 0.3 * q(7)); set('ly', 0.25 * q(8)); set('lz', -0.45); set('rx', 0.3 * q(9)); set('ry', 0.25 * q(10)); set('rz', 0.45); }
    const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n; for (const key of KEYS) { const [v, w, z] = tgt[key], a = s[key]; for (let i = 0; i < n; i++) { a[1] += (w * w * (v - a[0]) - 2 * z * w * a[1]) * h; a[0] += a[1] * h; } }
    const onGrab = m === 'air' && sim.grab >= 0 && sim.grab < 16 && this.gr && sim.tland > 0.2; this.gk = damp(this.gk || 0, onGrab ? 1 : 0, 14, dt);
    this.pose(s);
    // root: spin about the body's middle in the air, about the edge on snow
    const lift = m === 'air' || m === 'crash' || m === 'buried' ? 0.62 : 0; this.lift = damp(this.lift || 0, lift, lift ? 30 : 12, dt); const up = V(0, 1, 0).applyQuaternion(sim.q), ref = V(0, 1, 0).applyQuaternion(sim.B); this.g.quaternion.copy(sim.q); this.g.position.copy(sim.p).addScaledVector(m === 'air' ? ref : up, m === 'air' ? this.lift : 0).addScaledVector(up, m === 'air' ? -this.lift : 0);
    if (m === 'crash') { const k = smooth(0.35, 0.9, sim.crashT) ; this.g.position.y += 0.35 * (1 - k * 0.4); }
    if (m === 'rail') this.g.position.addScaledVector(V(0, 0, -1).applyQuaternion(sim.q), sim.railOff * sim.sw).y += Math.abs(sim.blunt) * 0.03; this.bl = damp(this.bl || 0, sim.butter ? 1 : 0, 12, dt);
    const cs = sim.c, ss = -sim.p.z, onR = m === 'ground' && cs.kickers.some(k => cs.rampAt(k, sim.p.x, ss) > 0.02); this.ramp = damp(this.ramp || 0, onR ? 0.05 : 0, 25, dt);
    const e = s.edge[0]; this.body.rotation.set(0, 0, -e); this.body.position.set(Math.sign(e) * 0.12 * (1 - Math.cos(e)), Math.abs(Math.sin(e)) * 0.125 * (m === 'ground' ? 1 : 0) + (m === 'ground' ? 0.01 + this.ramp : 0) + this.bl * 0.15, 0); this.g.updateMatrixWorld(true);
  }
  pose(s) {
    const g = k => s[k][0], B = new T.Matrix4(), out = (n, o, dir, pole) => { const b = this.bones[NAMES.indexOf(n)]; frame(o, dir, pole, B); b.matrix.multiplyMatrices(B, BONES[n].inv); b.matrixWorldNeedsUpdate = true; };
    this.boardG.rotation.set(g('bp'), g('by'), 0); this.boardG.position.set(0, m0(g('bp')), 0); this.boardG.updateMatrix(); const bm = this.boardG.matrix, sole = 0.037, nrm = V(0, 1, 0).transformDirection(bm);
    const hips = V(g('hx'), g('h') + sole, g('hz')), tw = g('twist'), pt = g('pitch'), rl = g('roll');
    const up = V(Math.sin(pt), Math.cos(pt), 0), face = V(Math.cos(pt), -Math.sin(pt), 0); const q = new T.Quaternion().setFromAxisAngle(X, -rl); up.applyQuaternion(q); face.applyQuaternion(q);
    const pf = face.clone().applyAxisAngle(up, tw * 0.3), pu = up.clone().lerp(Y, 0.45).normalize(), cf = face.clone().applyAxisAngle(up, tw);
    out('pelvis', hips, pu, pf); const ch = hips.clone().addScaledVector(pu, 0.13); out('chest', ch, up, cf); const cz = V().crossVectors(cf, up).normalize(); // toward the right shoulder (+Z in bind)
    const hu = up.clone().lerp(Y, 0.72).normalize(), nk = ch.clone().addScaledVector(up, 0.42), hf = V(1, -0.12, 0).applyAxisAngle(Y, g('head')); out('head', nk, hu, hf);
    const legs = [['L', -0.25, 0.26, -1], ['R', 0.25, -0.12, 1]], pz = V().crossVectors(pf, pu).normalize(); for (const [n, z, an, sd] of legs) {
      const toe = V(1, 0, 0).applyAxisAngle(Y, an).transformDirection(bm), a = V(-0.012, sole + 0.11, z).applyMatrix4(bm), hp = hips.clone().addScaledVector(pz, sd * 0.1).addScaledVector(pu, -0.04), k = ik(hp, a, L1, L2, toe.clone().add(V(0, 0, sd * 0.35)));
      out('thigh' + n, hp, k.clone().sub(hp), toe); out('shin' + n, k, a.clone().sub(k), toe); out('foot' + n, a, nrm, toe); }
    for (const [n, sd, x, y, z] of [['L', -1, g('lx'), g('ly'), g('lz')], ['R', 1, g('rx'), g('ry'), g('rz')]]) {
      const sh = ch.clone().addScaledVector(up, 0.32).addScaledVector(cz, sd * 0.185), w = sh.clone().addScaledVector(cf, x).addScaledVector(Y, y).addScaledVector(cz, z); let hd = null; const G = this.gr;
      if (this.gk > 0.01 && G && (G[0] === 'b' || (G[0] === 'l') === (sd < 0))) { const o = G[0] === 'b' && sd > 0 ? 6 : 1, t = V(G[o], 0.03, G[o + 1]).applyMatrix4(bm); hd = t.clone().sub(sh).normalize(); w.lerp(t.addScaledVector(hd, -0.1), this.gk); }
      const pole = V().addScaledVector(cf, -0.7).addScaledVector(Y, -0.45).addScaledVector(cz, sd * 0.65), mx = (A1 + A2) * 0.985; const dv = w.clone().sub(sh); if (dv.length() > mx) w.copy(sh).addScaledVector(dv.normalize(), mx);
      const e = ik(sh, w, A1, A2, pole), fd = w.clone().sub(e); out('ua' + n, sh, e.clone().sub(sh), cf); out('fa' + n, e, fd, cf); const h = fd.clone().normalize(); if (hd) h.lerp(hd, this.gk * 0.6); h.y -= 0.12; out('hand' + n, w, h, cf); }
  }
}
const m0 = bp => Math.abs(Math.sin(bp)) * 0.02;
function ik(a, t, l1, l2, pole) { const d = t.clone().sub(a), L = clamp(d.length(), 0.08, (l1 + l2) * 0.998); d.normalize(); const c = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(); return a.clone().addScaledVector(d, l1 * clamp(c, -1, 1)).addScaledVector(p, l1 * Math.sqrt(Math.max(0, 1 - c * c))); }
