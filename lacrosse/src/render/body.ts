// The player model. Anatomy, cloth, helmet, gloves, cleats and stick are sculpted as distance
// fields, meshed once at load, and skinned on the GPU. Every person in the scene is an instance.
import * as THREE from 'three';
import { cone, ell, noise3, polygonize, rbox, ridge, smax, smin, sstep, type P3, type Sdf } from './sculpt';

/** Bind-pose joints, in yards, facing +Z with arms and legs hanging straight down. +X is the player's left. */
export const J = {
  pelvis: [0, 1.0, 0], chest: [0, 1.2, 0], neck: [0, 1.665, 0],
  shoulder: [0.245, 1.565, 0], elbow: [0.245, 1.25, 0], wrist: [0.245, 0.965, 0],
  hip: [0.112, 0.965, 0], knee: [0.112, 0.525, 0], ankle: [0.112, 0.085, 0],
} as const;
export const LEN = { uArm: 0.315, fArm: 0.285, thigh: 0.44, shin: 0.44, foot: 0.085 };
export const B = { pelvis: 0, chest: 1, head: 2, uaL: 3, faL: 4, haL: 5, uaR: 6, faR: 7, haR: 8, thL: 9, shL: 10, ftL: 11, thR: 12, shR: 13, ftR: 14, shaft: 15, shead: 16 };
export const NB = 17;
/** Per-figure colours, one texel each. */
export const PAL = { jersey: 0, trim: 1, shorts: 2, stripe: 3, helmet: 4, helmet2: 5, mask: 6, glove: 7, glove2: 8, skin: 9, sock: 10, shoe: 11, shaft: 12, plastic: 13, net: 14, dark: 15, num: 16, numOut: 17, arm: 18, leg: 19, hair: 20, pad: 21 };
export const NP = 22;
export const TEX_W = NB * 3 + NP + 2;
/** Surfaces: what a triangle is made of. The fragment shader paints each one. */
const S = { jersey: 0, shorts: 1, shell: 2, plastic: 3, bars: 4, glove: 5, face: 6, arm: 7, pad: 8, leg: 9, shoe: 10, shaft: 11, head: 12, net: 13, hair: 14, pants: 15, cap: 16, hand: 17 };

type W = [number, number, number];
class Mesh {
  pos: number[] = []; nor: number[] = []; idx: number[] = []; bone: number[] = []; w: number[] = []; part: number[] = []; ao: number[] = []; uv: number[] = [];
  /** Mesh a field. mirror adds the same shape on the other side of the body with the matching bones. */
  sculpt(f: Sdf, lo: P3, hi: P3, cell: number, part: number, weight: (x: number, y: number, z: number) => W, occ: Sdf | null, mirror = false) {
    const s = polygonize(f, lo, hi, cell), n = s.pos.length / 3, A: number[] = []; for (let i = 0; i < n; i++) { const [x, y, z, a, b, c] = [s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2], s.nor[i * 3], s.nor[i * 3 + 1], s.nor[i * 3 + 2]]; let o = 0; if (occ) for (const [d, k] of [[0.018, 0.9], [0.04, 0.55], [0.085, 0.32]]) o += Math.max(0, d - occ(x + a * d, y + b * d, z + c * d)) / d * k; A.push(Math.max(0.22, 1 - o * 0.75)); }
    for (const m of mirror ? [1, -1] : [1]) { const base = this.pos.length / 3; for (let i = 0; i < n; i++) { const x = s.pos[i * 3], y = s.pos[i * 3 + 1], z = s.pos[i * 3 + 2]; this.pos.push(x * m, y, z); this.nor.push(s.nor[i * 3] * m, s.nor[i * 3 + 1], s.nor[i * 3 + 2]); const [b0, b1, k] = weight(x, y, z); this.bone.push(m < 0 ? flip(b0) : b0, m < 0 ? flip(b1) : b1); this.w.push(k); this.part.push(part); this.ao.push(A[i]); this.uv.push(0, 0); } for (let i = 0; i < s.idx.length; i += 3) this.idx.push(base + s.idx[i], base + s.idx[i + (m < 0 ? 2 : 1)], base + s.idx[i + (m < 0 ? 1 : 2)]); }
  }
  v(p: THREE.Vector3, n: THREE.Vector3, b: number, part: number, ao = 1, u = 0, v = 0) { this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.bone.push(b, b); this.w.push(0); this.part.push(part); this.ao.push(ao); this.uv.push(u, v); return this.pos.length / 3 - 1; }
  /** Sweep a round bar along a smooth curve. */
  bar(pts: P3[], r: number | ((t: number) => number), bone: number, part: number, seg: number, rad: number, ao = 1) {
    const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal'), fr = c.computeFrenetFrames(seg, false), row: number[][] = [], P = new THREE.Vector3(), N = new THREE.Vector3(); for (let i = 0; i <= seg; i++) { const q = c.getPointAt(i / seg), R = typeof r === 'number' ? r : r(i / seg), L: number[] = []; for (let k = 0; k < rad; k++) { const a = (k / rad) * Math.PI * 2; N.copy(fr.normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[i], Math.sin(a)); P.copy(q).addScaledVector(N, R); L.push(this.v(P, N, bone, part, ao)); } row.push(L); }
    for (let i = 0; i < seg; i++) for (let k = 0; k < rad; k++) { const a = row[i][k], b = row[i][(k + 1) % rad], d = row[i + 1][k], e = row[i + 1][(k + 1) % rad]; this.idx.push(a, b, e, a, e, d); }
  }
}
const flip = (b: number) => (b >= 3 && b <= 5 ? b + 3 : b >= 6 && b <= 8 ? b - 3 : b >= 9 && b <= 11 ? b + 3 : b >= 12 && b <= 14 ? b - 3 : b);

// ---- anatomy and kit ------------------------------------------------------
const torso = (pads: number): Sdf => (x, y, z) => {
  const a = Math.abs(x); let d = ell(a, y, z, 0.066, 1.462, 0.018, 0.138, 0.165, 0.112);          // ribcage and pecs
  d = smin(d, ell(a, y, z, 0.085, 1.45, -0.035, 0.115, 0.17, 0.092), 0.05);                       // lats
  d = smin(d, ell(x, y, z, 0, 1.2, 0.006, 0.163, 0.29, 0.116), 0.09);
  d = smin(d, cone(a, y, z, [0, 1.665, -0.03], [0.198, 1.578, -0.01], 0.052, 0.05 + pads * 0.007), 0.06); // trapezius out to the pads
  if (pads) d = smin(d, ell(a, y, z, 0.192, 1.572, -0.004, 0.08, 0.05, 0.086), 0.05);
  d = smin(d, cone(x, y, z, [0, 1.16, 0], [0, 0.93, -0.004], 0.15, 0.15, 0.9), 0.08); d = smin(d, rbox(x, y, z, 0, 0.98, -0.002, 0.194, 0.11, 0.146, 0.13), 0.1);
  // Cloth: long drapes at the hem, diagonal pulls from the armpit, soft crumple everywhere.
  const an = Math.atan2(x, z), n = noise3(x * 6 + 3, y * 5, z * 6), n2 = noise3(x * 15, y * 13 + 9, z * 15), hem = sstep(1.3, 0.97, y);
  d += hem * 0.0085 * ridge(an * 4.5 + n * 1.6 + y * 3) + (1 - hem) * 0.0048 * ridge(y * 15 - a * 21 + n * 2.6) * sstep(0.06, 0.17, a) * sstep(1.6, 1.46, y) + 0.0062 * sstep(1.38, 1.24, y) * sstep(1.05, 1.16, y) * ridge(y * 23 + x * 9 * (z > 0 ? 1 : -1) + n * 2.2) + n2 * 0.0024;
  d = smax(d, 0.95 + 0.012 * Math.cos(an * 2) - y, 0.012);
  const nk = Math.hypot(x, (z + 0.012) * 0.92) - 0.078 - (z > 0 ? sstep(1.6, 1.665, y) * 0.012 : 0); d = smax(d, -Math.max(nk, 1.565 + (z > 0 ? a * 1.05 : 0.055) - y), 0.008); return d; };
const sleeve = (pads: number): Sdf => (x, y, z) => { let d = cone(x, y, z, [0.226, 1.56, -0.004], [0.256, 1.36, 0.002], 0.075, 0.074, 1.08); if (pads) d = smin(d, ell(x, y, z, 0.25, 1.55, -0.002, 0.071, 0.068, 0.078), 0.04); const an = Math.atan2(x - 0.25, z), n = noise3(x * 9, y * 7, z * 9); d += 0.0065 * sstep(1.52, 1.38, y) * ridge(an * 3.5 + n * 2) + 0.003 * ridge(y * 30 + an * 1.4 + n * 2) * sstep(1.6, 1.5, y); return smax(d, 1.372 - (x - 0.25) * 0.12 - y, 0.01); };
const arm: Sdf = (x, y, z) => { let d = cone(x, y, z, [0.247, 1.52, 0], [0.247, 1.262, -0.002], 0.056, 0.043); d = smin(d, ell(x, y, z, 0.246, 1.4, 0.02, 0.044, 0.088, 0.042), 0.03); d = smin(d, ell(x, y, z, 0.25, 1.415, -0.022, 0.045, 0.1, 0.04), 0.03); d = smin(d, cone(x, y, z, [0.247, 1.25, 0], [0.247, 0.995, 0], 0.041, 0.031), 0.03); d = smin(d, ell(x, y, z, 0.258, 1.185, 0.008, 0.036, 0.085, 0.04), 0.03); d = smin(d, ell(x, y, z, 0.236, 1.175, -0.01, 0.032, 0.08, 0.034), 0.03); d += 0.012 * sstep(0.095, 0.075, Math.abs(y - 1.25)); return smax(d, 0.98 - y, 0.01); };
const elbow: Sdf = (x, y, z) => { let d = cone(x, y, z, [0.247, 1.335, 0], [0.249, 1.165, 0], 0.059, 0.053); d = smin(d, rbox(x, y, z, 0.249, 1.255, -0.045, 0.04, 0.062, 0.024, 0.02), 0.02); d += 0.0035 * Math.cos((y - 1.25) * 118) * sstep(-0.01, -0.05, z); return smax(d, Math.abs(y - 1.25) - 0.086, 0.012); };
const glove: Sdf = (x, y, z) => {
  const a = x - 0.245; let d = cone(x, y, z, [0.245, 1.045, 0.002], [0.245, 0.965, 0.004], 0.056, 0.044, 1.12); d = smax(d, y - 1.05, 0.012); d += 0.004 * Math.cos((y - 0.965) * 130) * sstep(-0.02, 0.03, z);                              // flared cuff in rolls
  d = smin(d, ell(x, y, z, 0.245, 0.936, 0.002, 0.052, 0.042, 0.04), 0.02);
  for (let r = 0; r < 3; r++) d = smin(d, rbox(x, y, z, 0.245 + (r === 1 ? 0 : 0.001), 0.968 - r * 0.027, 0.04 + r * 0.004, 0.047, 0.0115, 0.017, 0.009), 0.004); // backhand rolls
  for (let i = 0; i < 4; i++) { const fx = 0.245 - 0.0375 + i * 0.025, k = i === 0 || i === 3 ? 0.004 : 0; let f = cone(x, y, z, [fx, 0.9, 0.046], [fx, 0.872 + k, 0.03], 0.0165, 0.0155); f = smin(f, cone(x, y, z, [fx, 0.868 + k, 0.02], [fx, 0.869 + k, -0.018], 0.015, 0.014), 0.006); f = smin(f, cone(x, y, z, [fx, 0.876 + k, -0.03], [fx, 0.9, -0.04], 0.0138, 0.0125), 0.006); d = smin(d, f, 0.004); }
  let t = cone(x, y, z, [0.202, 0.952, 0.004], [0.193, 0.915, -0.026], 0.02, 0.0175); t = smin(t, cone(x, y, z, [0.193, 0.908, -0.034], [0.214, 0.885, -0.053], 0.0165, 0.0145), 0.006); void a; return smin(d, t, 0.006); };
const hand: Sdf = (x, y, z) => { let d = ell(x, y, z, 0.245, 0.93, 0.004, 0.036, 0.046, 0.02); for (let i = 0; i < 4; i++) { const fx = 0.245 - 0.027 + i * 0.018; let f = cone(x, y, z, [fx, 0.9, 0.012], [fx, 0.866, 0.012], 0.0098, 0.0092); f = smin(f, cone(x, y, z, [fx, 0.862, 0.008], [fx, 0.845, -0.018], 0.009, 0.0078), 0.005); d = smin(d, f, 0.005); } d = smin(d, cone(x, y, z, [0.212, 0.935, 0], [0.203, 0.886, -0.014], 0.013, 0.0095), 0.01); return smin(d, cone(x, y, z, [0.246, 1.02, 0], [0.245, 0.95, 0.002], 0.03, 0.025), 0.02); };
const shorts: Sdf = (x, y, z) => { const a = Math.abs(x); let d = ell(x, y, z, 0, 0.985, -0.004, 0.16, 0.115, 0.115); d = smin(d, ell(a, y, z, 0.072, 0.9, -0.045, 0.086, 0.1, 0.088), 0.05); d = smin(d, cone(a, y, z, [0.098, 0.9, 0], [0.127, 0.62, 0.006], 0.096, 0.107, 1.08), 0.028); const an = Math.atan2(a - 0.12, z), n = noise3(x * 6, y * 5 + 4, z * 6), low = sstep(0.92, 0.64, y); d += low * 0.0105 * ridge(an * 3.5 + n * 1.7 + (x > 0 ? 0.7 : 0)) + 0.004 * ridge(y * 24 - a * 16 + n * 2.3) * sstep(0.72, 0.86, y) * sstep(1.0, 0.92, y) + noise3(x * 14, y * 12, z * 14) * 0.0025; return smax(smax(d, 0.605 + 0.008 * Math.cos(an) - y, 0.012), y - 1.03, 0.02); };
const legShape = (x: number, y: number, z: number) => { let d = cone(x, y, z, [0.112, 0.86, 0], [0.113, 0.56, 0.004], 0.088, 0.058); d = smin(d, ell(x, y, z, 0.102, 0.64, 0.03, 0.046, 0.1, 0.04), 0.04); d = smin(d, ell(x, y, z, 0.112, 0.52, 0.014, 0.05, 0.056, 0.05), 0.03); d = smin(d, cone(x, y, z, [0.112, 0.5, 0.002], [0.112, 0.1, 0.0], 0.046, 0.033), 0.03); d = smin(d, ell(x, y, z, 0.124, 0.375, -0.026, 0.037, 0.105, 0.042), 0.035); return smin(d, ell(x, y, z, 0.099, 0.36, -0.024, 0.034, 0.095, 0.04), 0.035); };
const leg: Sdf = (x, y, z) => smax(legShape(x, y, z) - 0.006 * sstep(0.335, 0.328, y) - 0.0014 * sstep(0.33, 0.32, y) * Math.cos(Math.atan2(x - 0.112, z) * 26), 0.08 - y, 0.01);
const trouser: Sdf = (x, y, z) => { const a = Math.abs(x); let d = ell(x, y, z, 0, 0.98, -0.004, 0.172, 0.12, 0.125); d = smin(d, ell(a, y, z, 0.075, 0.925, -0.05, 0.092, 0.1, 0.092), 0.05); d = smin(d, cone(a, y, z, [0.1, 0.92, 0], [0.114, 0.52, 0.006], 0.096, 0.076), 0.03); d = smin(d, cone(a, y, z, [0.114, 0.52, 0.004], [0.114, 0.075, -0.004], 0.076, 0.062), 0.03); const n = noise3(x * 7, y * 6, z * 7), an = Math.atan2(a - 0.113, z); d += 0.005 * ridge(y * 26 + an + n * 2) * (sstep(0.3, 0.12, y) + sstep(0.62, 0.55, y) * sstep(0.44, 0.5, y)) + 0.003 * ridge(an * 3 + n * 2); return smax(smax(d, 0.07 - y, 0.01), y - 1.03, 0.02); };
const footprint = (x: number, z: number) => { const t = Math.min(1, Math.max(0, (z + 0.042) / 0.17)); return Math.hypot(x - (0.112 + 0.006 * t), z - (-0.042 + 0.17 * t)) - (0.04 + 0.011 * t); };
const shoe = (studs: boolean): Sdf => (x, y, z) => { let d = ell(x, y, z, 0.112, 0.058, -0.04, 0.042, 0.055, 0.05); d = smin(d, cone(x, y, z, [0.112, 0.094, -0.004], [0.117, 0.05, 0.115], 0.047, 0.035), 0.03); d = smin(d, ell(x, y, z, 0.118, 0.038, 0.13, 0.049, 0.034, 0.062), 0.03); d = smin(d, cone(x, y, z, [0.112, 0.15, -0.008], [0.112, 0.08, -0.006], 0.044, 0.047), 0.02); d = smax(d, y - 0.158 + z * 0.12, 0.01); d = smin(d, smax(footprint(x, z) - 0.004, Math.abs(y - 0.021) - 0.0095, 0.006), 0.005); d -= 0.0022 * sstep(0.028, 0.012, Math.abs(x - 0.115)) * (0.5 + 0.5 * Math.cos(z * 300)) * sstep(0.02, 0.04, z) * sstep(0.11, 0.09, z); if (studs) for (const [sx, sz] of [[0.09, -0.05], [0.134, -0.05], [0.082, 0.08], [0.15, 0.08], [0.096, 0.145], [0.142, 0.145]]) d = Math.min(d, cone(x, y, z, [sx, 0.013, sz], [sx, 0.004, sz], 0.0085, 0.005)); return smax(d, -y, 0.003); };
const neck: Sdf = (x, y, z) => { let d = cone(x, y, z, [0, 1.76, -0.012], [0, 1.6, -0.028], 0.06, 0.07); d = smin(d, cone(Math.abs(x), y, z, [0.045, 1.76, -0.02], [0.014, 1.61, 0.038], 0.016, 0.013), 0.025); return smax(d, 1.56 - y, 0.01); };
const face: Sdf = (x, y, z) => { const a = Math.abs(x); let d = ell(x, y, z, 0, 1.82, -0.004, 0.08, 0.112, 0.1); d = smin(d, ell(x, y, z, 0, 1.752, 0.03, 0.057, 0.062, 0.064), 0.04); d = smin(d, ell(x, y, z, 0, 1.712, 0.062, 0.026, 0.021, 0.027), 0.03); d = smin(d, ell(a, y, z, 0.044, 1.778, 0.06, 0.022, 0.02, 0.022), 0.025); d = smin(d, cone(a, y, z, [0.008, 1.826, 0.088], [0.05, 1.824, 0.066], 0.011, 0.01), 0.018); d = smax(d, -ell(a, y, z, 0.032, 1.803, 0.098, 0.02, 0.013, 0.02), 0.012); d = smin(d, ell(a, y, z, 0.032, 1.803, 0.071, 0.0145, 0.0125, 0.0135), 0.003); d = smin(d, cone(x, y, z, [0, 1.812, 0.093], [0, 1.774, 0.113], 0.0075, 0.0125), 0.012); d = smin(d, ell(a, y, z, 0.011, 1.769, 0.103, 0.0085, 0.0075, 0.009), 0.006); d = smin(d, cone(a, y, z, [0, 1.7435, 0.092], [0.021, 1.741, 0.082], 0.0068, 0.0045), 0.005); d = smin(d, cone(a, y, z, [0, 1.732, 0.09], [0.017, 1.734, 0.082], 0.0075, 0.005), 0.005); d = smin(d, ell(a, y, z, 0.083, 1.79, -0.006, 0.012, 0.028, 0.02), 0.008); return Math.min(d, neck(x, y, z)) < 0.03 ? smin(d, neck(x, y, z), 0.03) : Math.min(d, neck(x, y, z)); };
const shell: Sdf = (x, y, z) => {
  const a = Math.abs(x); let d = ell(x, y, z, 0, 1.825, -0.008, 0.124, 0.143, 0.164); d = smin(d, ell(x, y, z, 0, 1.765, -0.028, 0.119, 0.112, 0.143), 0.05);
  d = smin(d, cone(a, y, z, [0.1, 1.77, 0.02], [0.082, 1.695, 0.096], 0.026, 0.017), 0.035);              // jaw line sweeping to the chin
  d = smax(d, 1.692 + sstep(0.02, -0.12, z) * 0.012 - y, 0.012);
  d -= 0.0055 * sstep(0.034, 0.026, a) * sstep(1.86, 1.9, y);                                              // raised centre ridge
  d -= 0.004 * sstep(0.012, -0.004, Math.abs(a - 0.085 - (1.93 - y) * 0.25) - 0.008) * sstep(1.84, 1.87, y) * sstep(0.09, 0.03, z);
  for (const [p, q, r] of [[[0.052, 1.965, 0.05], [0.058, 1.958, -0.075], 0.0095], [[0.094, 1.918, 0.03], [0.098, 1.9, -0.1], 0.0095], [[0.03, 1.87, -0.172], [0.075, 1.845, -0.15], 0.01]] as [P3, P3, number][]) d = smax(d, -cone(a, y, z, p, q, r, r * 0.8), 0.006); // vents
  d = smax(d, -ell(a, y, z, 0.128, 1.772, -0.008, 0.022, 0.017, 0.021), 0.006);                            // ear hole
  d = smax(d, -smin(ell(x, y, z, 0, 1.79, 0.1, 0.099, 0.074, 0.115), rbox(x, y, z, 0, 1.73, 0.13, 0.084, 0.078, 0.085, 0.035), 0.04), 0.007); // face opening
  return smax(d, -ell(x, y, z, 0, 1.66, -0.012, 0.09, 0.075, 0.115), 0.012); };
const plastics: Sdf = (x, y, z) => { const a = Math.abs(x); // visor brim and chin cup
  const r = Math.hypot(x / 0.121, (z - 0.0) / 0.212), top = 1.868 - (z - 0.13) * 0.24 - a * a * 1.1; let v = smax((r - 1) * 0.13, Math.abs(y - top) - 0.0062, 0.005); v = smax(v, 0.075 - z + a * 0.25, 0.01);
  const rr = Math.hypot(x, (z - 0.03) * 0.82) - 0.097; let c = smax(Math.abs(rr) - 0.0085, Math.abs(y - 1.692 - (z > 0.08 ? (z - 0.08) * 0.05 : 0)) - 0.0215, 0.008); c = smax(c, 0.045 - z, 0.01); c = smin(c, ell(x, y, z, 0, 1.69, 0.146, 0.034, 0.024, 0.012), 0.01); return Math.min(v, c); };
const cap: Sdf = (x, y, z) => { let d = ell(x, y, z, 0, 1.845, -0.008, 0.094, 0.105, 0.112); d = smax(d, 1.842 - y - z * 0.05, 0.006); const br = smax(Math.hypot(x / 0.082, (z - 0.055) / 0.125) * 0.09 - 0.09, Math.abs(y - 1.85 + (z - 0.08) * 0.16 + x * x * 2.2) - 0.0045, 0.004); return smin(d, smax(br, 0.05 - z, 0.01), 0.008); };
const hair: Sdf = (x, y, z) => { let d = ell(x, y, z, 0, 1.7, -0.105, 0.078, 0.075, 0.042); d += 0.007 * ridge(Math.atan2(x, 0.1) * 13 + noise3(x * 20, y * 9, 0) * 2.4) + 0.012 * sstep(1.7, 1.63, y) * noise3(x * 40, 0, 0); return smax(d, y - 1.76, 0.01); };

const wTorso = (_x: number, y: number): W => [B.pelvis, B.chest, sstep(1.0, 1.24, y)];
const wSleeve = (_x: number, y: number): W => [B.chest, B.uaL, 0.1 + 0.9 * sstep(1.645, 1.5, y)];
const wArm = (_x: number, y: number): W => (y > 1.1 ? [B.uaL, B.faL, sstep(1.305, 1.2, y)] : [B.faL, B.haL, sstep(1.03, 0.97, y) * 0.75]);
const wGlove = (_x: number, y: number): W => [B.faL, B.haL, 0.45 + 0.55 * sstep(1.05, 0.985, y)];
const wShorts = (x: number, y: number): W => [B.pelvis, x >= 0 ? B.thL : B.thR, sstep(1.0, 0.845, y) * (0.5 + 0.5 * sstep(0, 0.06, Math.abs(x)))];
const wLeg = (_x: number, y: number): W => (y > 0.3 ? [B.thL, B.shL, sstep(0.59, 0.46, y)] : [B.shL, B.ftL, sstep(0.15, 0.08, y) * 0.8]);
const wTrouser = (x: number, y: number): W => { const L = x >= 0; return y > 0.72 ? wShorts(x, y) : y > 0.3 ? [L ? B.thL : B.thR, L ? B.shL : B.shR, sstep(0.61, 0.44, y)] : [L ? B.shL : B.shR, L ? B.ftL : B.ftR, 0]; };
const wShoe = (_x: number, y: number): W => [B.shL, B.ftL, 0.35 + 0.65 * sstep(0.155, 0.1, y)];
const wHead = (_x: number, y: number): W => [B.chest, B.head, sstep(1.6, 1.7, y)];
const wSkull = (): W => [B.head, B.head, 0];
const union = (...f: Sdf[]): Sdf => (x, y, z) => { let d = 9; for (const g of f) d = Math.min(d, g(x, y, z)); return d; };

function stick(M: Mesh, lod: number) {
  const n = 8, r = 0.0155; for (let e = 0; e < 1; e++) for (let i = 0; i < n; i++) { const a = ((i - 0.5) / n) * Math.PI * 2, b = ((i + 0.5) / n) * Math.PI * 2, N = new THREE.Vector3(Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2)), q = [[a, 0], [b, 0], [b, 1], [a, 1]].map(([t, y]) => M.v(new THREE.Vector3(Math.cos(t) * r, y, Math.sin(t) * r), N, B.shaft, S.shaft)); M.idx.push(q[0], q[2], q[1], q[0], q[3], q[2]); }
  const cx = [0.012, 0.018, 0.033, 0.055, 0.079, 0.1, 0.1115, 0.107, 0.08, 0.042, 0], cy = [0, 0.04, 0.09, 0.14, 0.19, 0.24, 0.285, 0.325, 0.354, 0.367, 0.371], cz = [0.002, -0.004, -0.01, -0.012, -0.01, -0.003, 0.007, 0.017, 0.025, 0.029, 0.03], off = [0.03, 0.036, 0.046, 0.05, 0.05, 0.048, 0.042, 0.032, 0.022, 0.016, 0.014];
  const rail = (k: number, o: number): P3[] => { const L = cx.map((x, i) => [x * k, cy[i] - o * 0.05, cz[i] - off[i] * o] as P3); return [...L, ...L.slice(0, -1).reverse().map(p => [-p[0], p[1], p[2]] as P3)]; }; const seg = lod === 0 ? 56 : lod === 1 ? 26 : 16, rad = lod === 0 ? 7 : lod === 1 ? 5 : 4;
  M.bar(rail(1, 0), 0.0078, B.shead, S.head, seg, rad); M.bar(rail(0.95, 1), 0.0062, B.shead, S.head, seg, rad); if (lod < 2) for (const s of [1, -1]) for (const i of lod ? [2, 4, 6] : [1, 2, 3, 4, 5, 6, 7]) { const a: P3 = [cx[i] * s, cy[i], cz[i]], b: P3 = [cx[i] * 0.95 * s, cy[i] - off[i] * 0.05 + (i % 2 ? 0.012 : -0.012), cz[i] - off[i]]; M.bar([a, [(a[0] + b[0]) / 2 + 0.002 * s, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], b], 0.0058, B.shead, S.head, 2, rad); }
  M.bar([[0, -0.075, 0], [0, -0.03, -0.004], [0, 0.02, -0.014]], t => 0.0205 - t * 0.004, B.shead, S.head, 3, rad + 1);
  // The pocket: a hanging bag of mesh strung to the lower rail.
  const u = lod === 0 ? 12 : 7, v = lod === 0 ? 16 : 9, at = (t: number): [number, number, number] => { const y = 0.02 + t * 0.345; let i = 0; while (i < cy.length - 2 && cy[i + 1] < y) i++; const k = Math.min(1, (y - cy[i]) / (cy[i + 1] - cy[i])); const L = (q: number[]) => q[i] + (q[i + 1] - q[i]) * k; return [L(cx) * 0.95, y, L(cz) - L(off)]; };
  const P = (a: number, t: number) => { const [w, y, z] = at(t), q = a * 2 - 1, bag = 0.072 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.06)), 1.2) * (1 - 0.35 * t); return new THREE.Vector3(q * w, y, z - bag * (1 - q * q)); }; const g: number[][] = []; for (let j = 0; j <= v; j++) { const R: number[] = []; for (let i = 0; i <= u; i++) { const a = i / u, t = j / v, p = P(a, t), e = 0.02, N = P(Math.min(1, a + e), t).sub(P(Math.max(0, a - e), t)).cross(P(a, Math.min(1, t + e)).sub(P(a, Math.max(0, t - e)))).normalize(); R.push(M.v(p, N, B.shead, S.net, 0.95, p.x, p.y - p.z * 0.6)); } g.push(R); } for (let j = 0; j < v; j++) for (let i = 0; i < u; i++) M.idx.push(g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j][i], g[j + 1][i + 1], g[j + 1][i]);
}
/** detail 0 is for close-ups, 1 for normal play, 2 for shadows, far figures and slow machines. */
export function buildBody(lod: number, staff = false): THREE.InstancedBufferGeometry {
  const M = new Mesh(), k = [1, 2.05, 3.5][lod], pads = staff ? 0 : 1, T = torso(pads), SL = sleeve(pads); const low = staff ? trouser : shorts, foot = shoe(lod === 0), body = union(T, low, neck), arms = union(SL, arm, staff ? hand : glove, ...(staff ? [] : [elbow])), legs = union(low, leg, foot);
  M.sculpt(T, [-0.34, 0.93, -0.19], [0.34, 1.73, 0.19], 0.0145 * k, S.jersey, wTorso, union(body, staff ? face : shell)); M.sculpt(SL, [0.12, 1.34, -0.13], [0.38, 1.67, 0.13], 0.0135 * k, S.jersey, wSleeve, arms, true);
  M.sculpt(arm, [0.17, 0.97, -0.09], [0.33, 1.6, 0.09], 0.0125 * k, S.arm, wArm, arms, true); if (staff) M.sculpt(hand, [0.18, 0.82, -0.05], [0.31, 1.03, 0.05], 0.008 * k, S.hand, wGlove, arms, true); else { M.sculpt(elbow, [0.16, 1.14, -0.1], [0.34, 1.36, 0.09], 0.0125 * k, S.pad, wArm, arms, true); M.sculpt(glove, [0.155, 0.84, -0.085], [0.32, 1.07, 0.09], 0.0082 * k, S.glove, wGlove, arms, true); }
  M.sculpt(low, [-0.28, staff ? 0.05 : 0.58, -0.2], [0.28, 1.06, 0.2], 0.0165 * k, staff ? S.pants : S.shorts, staff ? wTrouser : wShorts, union(low, T, (x, y, z) => leg(Math.abs(x), y, z))); if (!staff) M.sculpt(leg, [0.01, 0.06, -0.12], [0.22, 0.72, 0.12], 0.0135 * k, S.leg, wLeg, legs, true); M.sculpt(foot, [0.04, -0.01, -0.12], [0.2, 0.18, 0.22], 0.0092 * k, S.shoe, wShoe, legs, true);
  M.sculpt(face, [-0.12, 1.55, -0.13], [0.12, 1.95, 0.15], (staff ? 0.0085 : 0.0095) * Math.min(k, 2), S.face, wHead, staff ? union(face, cap) : union(face, shell, plastics)); if (staff) M.sculpt(cap, [-0.12, 1.82, -0.14], [0.12, 1.97, 0.2], 0.0095 * Math.min(k, 2), S.cap, wSkull, null);
  else {
    M.sculpt(shell, [-0.16, 1.66, -0.2], [0.16, 1.99, 0.18], 0.0074 * k, S.shell, wSkull, union(shell, face)); M.sculpt(plastics, [-0.15, 1.65, 0.02], [0.15, 1.9, 0.23], 0.0064 * k, S.plastic, wSkull, union(shell, plastics)); if (lod < 2) M.sculpt(hair, [-0.1, 1.6, -0.17], [0.1, 1.78, -0.04], 0.0095 * k, S.hair, () => [B.head, B.chest, 0.25], union(hair, shell));
    const Y = lod === 2 ? [1.8, 1.748, 1.712] : [1.846, 1.796, 1.771, 1.746, 1.721], R = lod === 2 ? 0.0068 : 0.0043, seg = [22, 12, 7][lod], rad = [6, 4, 3][lod], bulge = (y: number) => 0.166 + 0.018 * Math.sin(Math.min(1, Math.max(0, (1.86 - y) / 0.17)) * Math.PI * 0.75);
    for (const y of Y) { const pts: P3[] = []; for (let i = -6; i <= 6; i++) { const a = (i / 6) * 1.32; pts.push([Math.sin(a) * 0.1075, y - Math.cos(a) * 0.004 + (1 - Math.cos(a)) * 0.008, 0.028 + Math.cos(a) * (bulge(y) - 0.028)]); } M.bar(pts, R, B.head, S.bars, seg, rad); } for (const x of lod === 2 ? [0] : [-0.031, 0, 0.031]) { const y0 = x ? 1.796 : 1.796, pts: P3[] = []; for (let i = 0; i <= 5; i++) { const y = y0 + (1.7 - y0) * (i / 5); pts.push([x * (1 - 0.12 * (i / 5)), y, bulge(y) - x * x * 7 - 0.001]); } M.bar(pts, R * 0.95, B.head, S.bars, 6, rad); }
    stick(M, lod);
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(M.pos, 3)); const nn = new Int8Array(M.nor.length); M.nor.forEach((v, i) => { nn[i] = Math.round(v * 127); }); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3, true)); g.setAttribute('aBone', new THREE.BufferAttribute(new Uint8Array(M.bone), 2)); const X = new Float32Array(M.w.length * 3); for (let i = 0; i < M.w.length; i++) { X[i * 3] = M.w[i]; X[i * 3 + 1] = M.part[i]; X[i * 3 + 2] = M.ao[i]; } g.setAttribute('aX', new THREE.BufferAttribute(X, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(M.uv, 2)); g.setIndex(M.idx); return g;
}

export function digitTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 1280; c.height = 160; const x = c.getContext('2d')!; x.fillStyle = '#000'; x.fillRect(0, 0, 1280, 160); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 148px "Graduate", "Rockwell", serif'; x.lineJoin = 'round'; x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 10; i++) { x.strokeStyle = '#0f0'; x.lineWidth = 26; x.strokeText(String(i), i * 128 + 64, 86, 96); x.fillStyle = '#f00'; x.fillText(String(i), i * 128 + 64, 86, 96); x.strokeStyle = '#f00'; x.lineWidth = 7; x.strokeText(String(i), i * 128 + 64, 86, 96); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}


/** Crest art for the helmets (left cell home, right cell away) and one row of surname per figure. */
export const NAME_ROWS = 32;

const VERT_HEAD = /* glsl */`
uniform highp sampler2D uData; attribute vec2 aBone; attribute vec3 aX; attribute float aInst;
flat varying int vRow; flat varying int vPart; varying vec3 vP; varying vec2 vU; varying float vAO; varying float vSide; flat varying vec4 vMisc; flat varying vec4 vMisc2;
mat4 boneAt(float b){ int y=int(aInst+.5); int x=int(b+.5)*3; vec4 r0=texelFetch(uData,ivec2(x,y),0),r1=texelFetch(uData,ivec2(x+1,y),0),r2=texelFetch(uData,ivec2(x+2,y),0); return mat4(r0.x,r1.x,r2.x,0., r0.y,r1.y,r2.y,0., r0.z,r1.z,r2.z,0., r0.w,r1.w,r2.w,1.); }
`;
const SWAY = /* glsl */`
 vP=position; vU=uv; vAO=aX.z; vPart=int(aX.y+.5); vRow=int(aInst+.5); vMisc=texelFetch(uData, ivec2(${NB * 3 + NP}, vRow),0); vMisc2=texelFetch(uData, ivec2(${NB * 3 + NP + 1}, vRow),0);
 { float loose = vPart==0 ? smoothstep(1.3,.95,position.y)*step(position.y,1.34) + smoothstep(1.5,1.37,position.y)*step(.22,abs(position.x))*.6 : vPart==1 ? smoothstep(.9,.61,position.y) : vPart==14 ? 1.4*smoothstep(1.74,1.62,position.y) : 0.; float ph = position.x*17. + position.z*13. + position.y*9.; transformed += (vMisc2.xyz * (1. + .35*sin(ph + vMisc2.w*11.)) + vec3(sin(vMisc2.w*13.+ph), 0., cos(vMisc2.w*15.+ph*1.2)) * .16 * length(vMisc2.xyz)) * loose; }
`;
const FRAG_HEAD = /* glsl */`
uniform highp sampler2D uData; uniform sampler2D uDigits, uCrest, uNames, uNoise; uniform vec3 uRim; uniform float uSnow; flat varying int vRow; flat varying int vPart; varying vec3 vP; varying vec2 vU; varying float vAO; flat varying vec4 vMisc; flat varying vec4 vMisc2;
vec3 pal(int p){ return texelFetch(uData, ivec2(${NB * 3}+p, vRow), 0).rgb; }
vec2 digit(float d, vec2 uv){ if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.) return vec2(0.); return texture2D(uDigits, vec2((d+.14+uv.x*.72)/10., uv.y)).rg; }
vec2 number(float n, vec2 q){ if (n<10.) return digit(n, vec2((q.x-.5)*1.75+.5, q.y)); float t=floor(n/10.), o=n-t*10.; return max(digit(t, vec2(q.x*2.-.06,q.y)), digit(o, vec2(q.x*2.-.94,q.y))); }
float band(float v, float a, float b){ float w=fwidth(v)*.7+1e-5; return smoothstep(a-w,a+w,v)*(1.-smoothstep(b-w,b+w,v)); }
struct Srf { vec3 c; float r; float m; float h; float sheen; float ao; };
Srf paint() {
  Srf s; s.c=vec3(.5); s.r=.8; s.m=0.; s.h=0.; s.sheen=0.; s.ao=1.; vec3 P=vP; float ax=abs(P.x); float px=length(fwidth(P));
  if (vPart==0) { // game jersey: knit body, mesh side panels, yoke, cuffs, numbers
    vec3 J=pal(${PAL.jersey}), T=pal(${PAL.trim}); s.c=J; s.r=.78; s.sheen=1.; bool sl = P.y>1.3 && ax>.2 && length(vec2(ax-.25,P.z))<.13 && P.y<1.56; float knit=1.-smoothstep(.0012,.0032,px);
    vec2 k=vec2(atan(P.x,P.z)*.17, P.y)*190.; vec2 kf=abs(fract(vec2(k.x, k.y+.5*floor(k.x)))-.5); s.h += (smoothstep(.12,.34,length(kf))-.5)*.0011*knit; s.c*=1.-.13*knit*(1.-smoothstep(.1,.24,length(kf)));
    int cut=int(fract(vMisc.x+.001)*10.); if (vMisc.y>.5 && vMisc.y<1.5) { s.c=mix(vec3(.9),vec3(.025),band(fract(P.x*12.5+.25),.0,.5)); s.r=.7; }
    else {
      vec3 O=pal(${PAL.numOut}); float body=1.-float(sl), cuffY=P.y+(ax-.25)*.12; if (vMisc.y<.5) {
        float zc=P.z+.004, w=.034+.012*smoothstep(1.3,1.0,P.y); if (cut!=2) { float below=step(P.y,1.5)*step(.09,ax)*body; s.c=mix(s.c,T,band(zc,-w,w)*below); s.c=mix(s.c,O,(band(zc,w+.004,w+.009)+band(zc,-w-.009,-w-.004))*below*.9); s.h-=.0012*(band(zc,w-.001,w+.001)+band(zc,-w-.001,-w+.001))*below; }
        if (cut==1) { float yk=smoothstep(-.0015,.0015,P.y-(1.592-ax*.16-(P.z>0.?.03:.0))); s.c=mix(s.c,T,yk*body); }
        if (cut==2) { float hb=P.y+ax*.0; s.c=mix(s.c,T,(band(hb,1.2,1.235)+band(hb,1.165,1.188))*body); s.c=mix(s.c,O,(band(hb,1.192,1.196)+band(hb,1.239,1.243))*body*.9); }
        if (cut==0 || cut==3) { float sh=band(P.z,-.03,.02)*step(1.5,P.y)*step(.1,ax); s.c=mix(s.c,T,sh); }
        s.c=mix(s.c,T,(1.-smoothstep(.0045,.0065,abs(length(vec2(P.x,(P.z+.012)*.92))-.084-(P.z>0.?smoothstep(1.6,1.665,P.y)*.012:0.))))*step(1.57,P.y)*step(ax,.11));
        if (sl || (ax>.18&&P.y<1.46&&P.y>1.33&&abs(P.z)<.1&&ax>.165)) { if (cut==2) { s.c=mix(s.c,T,band(cuffY,1.4,1.425)+band(cuffY,1.44,1.456)); } else { s.c=mix(s.c,T,band(cuffY,1.3,1.392)); s.c=mix(s.c,O,band(cuffY,1.396,1.4)); } s.h-=.0014*band(cuffY,1.388,1.391); }
        s.h-=.0014*band(P.y,.966,.97); }
      else { s.c=mix(s.c,T,band(P.y,1.61,1.8)); if (ax<.012 && P.z>0. && P.y>1.42) s.c=mix(s.c,T,.8); }
      if (vMisc.x>-.5 && !sl) { vec2 q = P.z>0. ? vec2(P.x/.205+.5,(P.y-1.33)/.165) : vec2(-P.x/.25+.5,(P.y-1.24)/.215); if (q.x>-.15&&q.x<1.15&&q.y>-.05&&q.y<1.05) { vec2 n=number(floor(vMisc.x+.001),q); s.c=mix(s.c,pal(${PAL.numOut}),smoothstep(.3,.55,n.g)); s.c=mix(s.c,pal(${PAL.num}),smoothstep(.4,.6,n.r)); float t=smoothstep(.3,.55,n.g); s.h+=t*.0012; s.r=mix(s.r,.55,t); s.sheen*=1.-t*.7; }
        if (P.z<0.) { vec2 w=vec2(-P.x/.27+.5,(P.y-1.487)/.044); if (w.x>0.&&w.x<1.&&w.y>0.&&w.y<1.) { float n=texture2D(uNames, vec2(w.x,1.-(float(vRow)+1.-w.y)/${NAME_ROWS}.)).r; s.c=mix(s.c,pal(${PAL.num}),smoothstep(.35,.6,n)); } } } }
  } else if (vPart==1 || vPart==15) { vec3 T=pal(${PAL.stripe}); s.c=pal(${PAL.shorts}); s.r=.72; s.sheen=1.; float knit=1.-smoothstep(.0012,.003,px); vec2 k=P.xy*230.; s.h+=(sin(k.x+k.y)*sin(k.x-k.y))*.0004*knit;
    if (vPart==1) { float an=atan(ax-.12,P.z); float st=band(an,1.28,1.9)*step(.13,ax); s.c=mix(s.c,T,st); s.c=mix(s.c,pal(${PAL.numOut}),(band(an,1.2,1.26)+band(an,1.92,1.98))*step(.13,ax)*.85); s.c=mix(s.c,T,band(P.y,.5,.64)); s.h-=.0016*band(P.y,.64,.645); if (P.z>0. && P.x>0.) { vec2 q=vec2((P.x-.135)/.085+.5,(P.y-.72)/.085+.5); if (q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.) { vec4 t=texture2D(uCrest, vec2((q.x+vMisc.w)*.5,q.y)); s.c=mix(s.c,t.rgb,t.a); } } } else s.h-=.0014*band(abs(ax-.113),.0,.0025)*step(P.y,.9);
  } else if (vPart==2) { // painted shell with clear coat
    s.c=pal(${PAL.helmet}); s.r=.2; vec3 H=pal(${PAL.helmet2}); s.c=mix(s.c,H,band(ax,-.1,.017)*step(1.86,P.y)); s.c=mix(s.c,H,band(ax,.024,.029)*step(1.86,P.y)); float cav=smoothstep(.0,.03,length(max(vec3(ax/.1,(P.y-1.785)/.08,0.),0.))); if (P.z>-.12 && P.z<.1 && ax>.08) { vec2 q=vec2((P.x>0.?-1.:1.)*(P.z+.05)/.1+.5,(P.y-1.84)/.1+.5); if (q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.) { vec4 t=texture2D(uCrest, vec2((q.x+vMisc.w)*.5,q.y)); s.c=mix(s.c,t.rgb,t.a); } } float vent=0.; { vec3 Q=vec3(ax,P.yz); vec3 a0=vec3(.052,1.965,.05),b0=vec3(.058,1.958,-.075),a1=vec3(.094,1.918,.03),b1=vec3(.098,1.9,-.1),a2=vec3(.03,1.87,-.172),b2=vec3(.075,1.845,-.15); float d0=length(Q-a0-(b0-a0)*clamp(dot(Q-a0,b0-a0)/dot(b0-a0,b0-a0),0.,1.))-.0092; float d1=length(Q-a1-(b1-a1)*clamp(dot(Q-a1,b1-a1)/dot(b1-a1,b1-a1),0.,1.))-.0092; float d2=length(Q-a2-(b2-a2)*clamp(dot(Q-a2,b2-a2)/dot(b2-a2,b2-a2),0.,1.))-.0095; float d3=length((Q-vec3(.128,1.772,-.008))/vec3(1.,.82,1.))-.0195; float d=min(min(d0,d1),min(d2,d3)); vent=1.-smoothstep(-.0012,.0012,d); } float inn=(1.-smoothstep(1.67,1.697,P.y))+step(ax,.094)*step(-.0,P.z)*step(P.y,1.852)*step(length(vec2(ax/.099,(P.y-1.79)/.074)),.985); inn=clamp(max(inn,vent),0.,1.); s.c=mix(s.c,vec3(.025),inn); s.r=mix(s.r,.85,inn);
  } else if (vPart==3) { s.c=P.y>1.8 ? pal(${PAL.helmet2}) : pal(${PAL.helmet2})*.95; s.r=.3; if (P.y<1.75) { float g=band(fract((P.y-1.67)*70.),.0,.12)*step(.0,P.z); s.h-=g*.0008; } }
  else if (vPart==4) { s.c=pal(${PAL.mask}); s.r=.26; s.m=.75; }
  else if (vPart==5) { vec3 G=pal(${PAL.glove}), D=pal(${PAL.glove2}); s.c=G; s.r=.6; s.sheen=.5; float gl=P.y; bool back=P.z>.012; if (!back) { s.c=D*.8; s.r=.85; } float cuff=band(gl,.985,1.0)+band(gl,1.012,1.026); s.c=mix(s.c,D,cuff*float(back)); s.c=mix(s.c,D,band(gl,.955,.982)*step(.034,P.z)*step(abs(ax-.245),.022)); float n=1.-smoothstep(.001,.0028,px); s.h+=.0005*n*sin(P.x*900.)*sin(P.y*900.); s.ao=.55+.45*smoothstep(.35,.8,vAO);
  } else if (vPart==6) { vec3 K=pal(${PAL.skin}); s.c=K; s.r=.52; float e=length(vec2((ax-.032)/.0125,(P.y-1.8025)/.0066)); if (P.z>.06 && P.y>1.7) { float blush=smoothstep(.035,.0,length(P.xy-vec2(sign(P.x)*.042,1.768))); s.c=mix(s.c,s.c*vec3(1.1,.82,.78),blush*.5); float lip=smoothstep(.0065,.0045,abs(P.y-1.7375+ax*ax*4.))*smoothstep(.024,.018,ax); s.c=mix(s.c,K*vec3(.92,.6,.58),lip*.8); s.c*=1.-.6*smoothstep(.0016,.0005,abs(P.y-1.7378))*smoothstep(.022,.016,ax); float brow=smoothstep(.0055,.0025,abs(P.y-1.8235-(.03-abs(ax-.032))*.1))*band(ax,.013,.052); s.c=mix(s.c,pal(${PAL.hair}),brow*.85); if (e<1.) { s.c=vec3(.88,.86,.84); s.r=.12; float i=length(vec2(ax-.0315,P.y-1.8025)); s.c=mix(s.c,vec3(.16,.1,.06),smoothstep(.0062,.0052,i)); s.c=mix(s.c,vec3(.01),smoothstep(.0032,.0025,i)); s.c*=smoothstep(1.,.75,e)*.6+.4; } else if (e<1.35) s.c*=.55; } if (P.z<.035 && P.y>1.74) { float hl=smoothstep(.02,.0,P.z-.02); s.c=mix(s.c,pal(${PAL.hair}),hl*step(1.75,P.y)*step(ax,.081)); }
    float n=1.-smoothstep(.0008,.002,px); s.h+=(texture2D(uNoise,P.xy*9.).b-.5)*.0009*n;
  } else if (vPart==7 || vPart==17) { s.c=vPart==17?pal(${PAL.skin}):pal(${PAL.arm}); vec3 K=pal(${PAL.skin}); bool bare=distance(s.c,K)<.02; s.r=bare?.5:.75; s.sheen=bare?0.:.8; if (bare) { s.c*=.96+.09*(texture2D(uNoise,P.xy*3.+P.z).r-.5); s.h+=(texture2D(uNoise,P.xy*8.).b-.5)*.0006; } }
  else if (vPart==8) { s.c=pal(${PAL.pad}); s.r=.55; s.sheen=.4; s.c=mix(s.c,pal(${PAL.trim}),band(P.y,1.24,1.262)*step(P.z,-.03)); }
  else if (vPart==9) { float top=.332; vec3 K=pal(${PAL.leg}); if (P.y<top) { s.c=pal(${PAL.sock}); s.r=.85; s.sheen=.8; vec3 T=pal(${PAL.stripe}); s.c=mix(s.c,T,band(P.y,.286,.3)+band(P.y,.262,.276)); float rib=1.-smoothstep(.0014,.003,px); s.h+=.0009*rib*cos(atan(ax-.112,P.z)*52.); } else { s.c=K; s.r=.5; s.c*=.96+.1*(texture2D(uNoise,P.xy*3.).r-.5); s.c=mix(s.c,s.c*vec3(1.06,.86,.82),smoothstep(.05,.0,abs(P.y-.522))*step(0.,P.z)*.5); s.h+=(texture2D(uNoise,P.xy*8.).b-.5)*.0006; } }
  else if (vPart==10) { s.c=pal(${PAL.shoe}); s.r=.38; vec3 A=pal(${PAL.stripe}); float so=band(P.y,-.1,.0305); float sw=abs(P.y-(.05+(P.z-.02)*.38)); s.c=mix(s.c,A,smoothstep(.0085,.0065,sw)*band(P.z,-.03,.095)*step(.026,abs(ax-.114))); s.c=mix(s.c,vec3(.75),so); s.c=mix(s.c,vec3(.06),band(P.y,-.1,.0125)); s.c=mix(s.c,vec3(.93),band(fract(P.z*47.),.0,.5)*band(P.z,.025,.105)*step(abs(ax-.115),.02)*step(.055,P.y)); s.c=mix(s.c,vec3(.27,.3,.14),.35*smoothstep(.03,.0,P.y)*texture2D(uNoise,P.xz*6.).g); }
  else if (vPart==11) { s.c=pal(${PAL.shaft}); s.r=.3; s.m=.85; float y=P.y; if (y<.018) { s.c=vec3(.03); s.m=0.; s.r=.8; } else if (y<.16) { s.c=vec3(.88); s.m=0.; s.r=.9; float a=atan(P.x,P.z); s.h+=.0015*sin(y*420.+a); s.c*=.82+.18*smoothstep(-.6,.4,sin(y*420.+a)); } else s.c=mix(s.c,vec3(.92),band(y,.55,.63)*.75*step(0.,P.z)); }
  else if (vPart==12) { s.c=pal(${PAL.plastic}); s.r=.32; if (P.y<-.02) { s.c=vec3(.04); } }
  else if (vPart==13) { vec2 q=vec2(vU.x+vU.y,vU.x-vU.y)/.0265; vec2 f=fwidth(q); vec2 d=.5-abs(fract(q)-.5); vec2 l=1.-smoothstep(.1-f*.5,.1+f*.8,d); float a=max(l.x,l.y); float sh=0.; for (int i=0;i<3;i++) sh=max(sh,1.-smoothstep(.0021,.0021+fwidth(vU.y),abs(vU.y-.285-float(i)*.026-vU.x*vU.x*1.6))); a=max(a,sh); float far_=clamp((max(f.x,f.y)-.3)*2.,0.,1.); float dz=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))); if (mix(a,.34+.66*sh,far_) < mix(.5,dz,far_)) discard; s.c=mix(pal(${PAL.net}),pal(${PAL.trim}),sh); s.r=.9; }
  else if (vPart==14) { if (vMisc.z<-.5) discard; s.c=pal(${PAL.hair})*(.75+.5*texture2D(uNoise,vec2(P.x*14.,P.y*.7)).g); s.r=.55; s.h+=.0015*sin(P.x*900.+sin(P.y*40.)*2.); }
  else if (vPart==16) { s.c=pal(${PAL.helmet}); s.r=.85; s.sheen=.6; if (P.y>1.86 && P.z>.05) { vec2 q=vec2(P.x/.075+.5,(P.y-1.9)/.075+.5); if (vMisc.y>1.5 && q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.) { vec4 t=texture2D(uCrest, vec2((q.x+vMisc.w)*.5,q.y)); s.c=mix(s.c,t.rgb,t.a); } } s.h-=.001*band(ax,.0,.0015)*step(P.z,.08); }
  if (uSnow>0.) { float n=texture2D(uNoise,P.xz*5.+P.y).r; s.c=mix(s.c,vec3(.9,.94,1.),uSnow*smoothstep(.52,.62,n)*step(1.5,P.y)*.8); }
  return s;
}
`;
export interface BodyMat { mat: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial; rim: { value: THREE.Color }; snow: { value: number } }
export function bodyMaterial(data: THREE.DataTexture, digits: THREE.Texture, crest: THREE.Texture, names: THREE.Texture, noise: THREE.Texture): BodyMat {
  const rim = { value: new THREE.Color(0.35, 0.4, 0.5) }, snow = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, side: THREE.DoubleSide, envMapIntensity: 1 });
  const skin = `mat4 bm = boneAt(aBone.x)*(1.-aX.x) + boneAt(aBone.y)*aX.x;`;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uData: { value: data }, uDigits: { value: digits }, uCrest: { value: crest }, uNames: { value: names }, uNoise: { value: noise }, uRim: rim, uSnow: snow });
    s.vertexShader = VERT_HEAD + s.vertexShader.replace('#include <beginnormal_vertex>', `${skin} vec3 objectNormal = normalize(mat3(bm)*normal);`).replace('#include <begin_vertex>', `vec3 transformed = (bm*vec4(position,1.)).xyz; ${SWAY}`);
    s.fragmentShader = FRAG_HEAD + s.fragmentShader
      .replace('#include <color_fragment>', 'Srf sf = paint(); diffuseColor.rgb = sf.c;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sf.r;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sf.m;')
      .replace('#include <normal_fragment_maps>', `{ vec3 vp=-vViewPosition, sx=dFdx(vp), sy=dFdy(vp); vec2 dh=vec2(dFdx(sf.h),dFdy(sf.h)); vec3 R1=cross(sy,normal), R2=cross(normal,sx); float dt=dot(sx,R1); vec3 g=sign(dt)*(dh.x*R1+dh.y*R2); normal=normalize(abs(dt)*normal-g); }`)
      .replace('#include <aomap_fragment>', `float ao = mix(1., vAO, .92)*sf.ao; reflectedLight.indirectDiffuse *= ao; reflectedLight.directDiffuse *= .55+.45*ao; reflectedLight.indirectSpecular *= ao*ao; reflectedLight.directSpecular *= ao;`)
      .replace('#include <opaque_fragment>', `float nv = saturate(dot(normal, normalize(vViewPosition))), rf = pow(1.-nv, 3.); outgoingLight += uRim*rf*ao*(.12+.55*sf.c)*(.35+.65*sf.sheen); if (vPart==6||vPart==7||vPart==9||vPart==17) outgoingLight += sf.c*vec3(.5,.13,.07)*pow(1.-nv,1.6)*.22*ao; if (vMisc.z>.01) outgoingLight += vec3(1.,.95,.7)*vMisc.z*rf*1.2;\n#include <opaque_fragment>`);
  };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = s => { s.uniforms.uData = { value: data }; s.vertexShader = VERT_HEAD + s.vertexShader.replace('#include <begin_vertex>', `${skin} vec3 transformed = (bm*vec4(position,1.)).xyz; ${SWAY}`); };
  return { mat, depth, rim, snow };
}
