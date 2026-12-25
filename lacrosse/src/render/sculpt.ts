// Signed-distance sculpting kit. Shapes are blended like clay, then turned into a clean quad
// mesh with surface nets. Everything a player is made of starts here.
export type P3 = [number, number, number];
export type Sdf = (x: number, y: number, z: number) => number;
export const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
export const sstep = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const ell = (x: number, y: number, z: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) => { const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k0 = Math.sqrt(a * a + b * b + c * c), k1 = Math.sqrt((a * a) / (rx * rx) + (b * b) / (ry * ry) + (c * c) / (rz * rz)); return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1; };
/** Capsule whose radius runs from ra at a to rb at b. sq flattens it along z. */
export const cone = (x: number, y: number, z: number, a: P3, b: P3, ra: number, rb: number, sq = 1) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz))), dx = px - bx * t, dy = py - by * t, dz = (pz - bz * t) / sq; return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * t); };
export const rbox = (x: number, y: number, z: number, cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, r: number) => { const qx = Math.abs(x - cx) - hx + r, qy = Math.abs(y - cy) - hy + r, qz = Math.abs(z - cz) - hz + r; return Math.sqrt(Math.max(qx, 0) ** 2 + Math.max(qy, 0) ** 2 + Math.max(qz, 0) ** 2) + Math.min(Math.max(qx, qy, qz), 0) - r; };
const h3 = (x: number, y: number, z: number) => { let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
/** Value noise, -1..1. */
export const noise3 = (x: number, y: number, z: number) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = x - i, g = y - j, h = z - k, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), w = h * h * (3 - 2 * h), L = (a: number, b: number, t: number) => a + (b - a) * t; return L(L(L(h3(i, j, k), h3(i + 1, j, k), u), L(h3(i, j + 1, k), h3(i + 1, j + 1, k), u), v), L(L(h3(i, j, k + 1), h3(i + 1, j, k + 1), u), L(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), u), v), w) * 2 - 1; };
/** A soft cloth ridge: sharp crest, wide valley. */
export const ridge = (t: number) => { const s = Math.sin(t); return 1 - 1.9 * Math.pow(s * s + 0.02, 0.36); };

export interface Surf { pos: number[]; nor: number[]; idx: number[] }
/** Surface nets: one vertex per crossing cell, pulled onto the true surface, normals from the field itself. */
export function polygonize(f: Sdf, lo: P3, hi: P3, cell: number): Surf {
  const n = [0, 1, 2].map(i => Math.max(2, Math.ceil((hi[i] - lo[i]) / cell) + 1)), [nx, ny, nz] = n, G = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), at = (i: number, j: number, k: number) => i + nx * (j + ny * k); const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) G[at(i, j, k)] = f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const e = cell * 0.35, grad = (x: number, y: number, z: number): P3 => { const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l]; };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, m = 0, neg = 0; const v: number[] = []; for (let c = 0; c < 8; c++) { const d = G[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; v.push(d); if (d < 0) neg++; } if (neg === 0 || neg === 8) continue;
    for (let a = 0; a < 8; a++) for (let b = 0; b < 3; b++) { const c = a | (1 << b); if (c === a || v[a] < 0 === v[c] < 0) continue; const t = v[a] / (v[a] - v[c]); sx += (a & 1) + (b === 0 ? t : 0); sy += ((a >> 1) & 1) + (b === 1 ? t : 0); sz += (a >> 2) + (b === 2 ? t : 0); m++; }
    let x = lo[0] + (i + sx / m) * cell, y = lo[1] + (j + sy / m) * cell, z = lo[2] + (k + sz / m) * cell; let g = grad(x, y, z); for (let r = 0; r < 2; r++) { const d = Math.max(-cell * 0.45, Math.min(cell * 0.45, f(x, y, z))) * 0.8; x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; g = grad(x, y, z); }
    id[at(i, j, k)] = pos.length / 3; pos.push(x, y, z); nor.push(...g);
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const s = G[at(i, j, k)] < 0;
    if (s !== G[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
    if (s !== G[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
    if (s !== G[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s); }
  return { pos, nor, idx };
}
