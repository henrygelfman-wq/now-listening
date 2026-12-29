// What is under the clothes, and what goes on the head: skeleton, bare torso, helmets and goggles, all as distance fields.
import * as T from '../lib/three.module.min.js';
import { clamp, lerp, smooth, noise, rng } from './util.js';

const V = (x, y, z) => new T.Vector3(x, y, z), len = Math.hypot, PI = Math.PI;
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);
const ell = (x, y, z, cx, cy, cz, a, b, c) => (len((x - cx) / a, (y - cy) / b, (z - cz) / c) - 1) * Math.min(a, b, c);
function cap(x, y, z, a, b, r1, r2 = r1) { const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z, px = x - a.x, py = y - a.y, pz = z - a.z, t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)); return len(px - bx * t, py - by * t, pz - bz * t) - lerp(r1, r2, t); }

// --- helmets. shell(x,y,z) is the hard part, low(x) the height of its bottom edge from face to nape
const low = (x, f, m, b) => x > 0 ? lerp(m, f, smooth(0.0, 0.075, x)) : lerp(m, b, smooth(-0.015, -0.1, x));
const slot = (x, y, z, sx, sz, l, w) => len(Math.max(Math.abs(x - sx) - l, 0), Math.abs(z) - sz) - w; // seen from above
const VENTS = { park: [[0.055, 0.028, 0.02, 0.0085], [-0.035, 0.03, 0.026, 0.0085], [-0.03, 0.068, 0.018, 0.008]], skate: [[0.045, 0.03, 0.003, 0.0115], [-0.005, 0.034, 0.003, 0.0115], [-0.055, 0.03, 0.003, 0.0115]], visor: [[0.03, 0, 0.03, 0.0085], [-0.045, 0.042, 0.022, 0.0085]] };
export const vent = (k, x, y, z) => { let d = 1; if (VENTS[k] && y > 1.735) for (const v of VENTS[k]) d = Math.min(d, slot(x, y, z, v[0], v[1], v[2], v[3])); return d; };
const dent = (d, v) => v < 0.012 ? d + 0.011 * smooth(0.004, -0.006, v) : d;
const SHELL = {
  park(x, y, z) { let d = ell(x, y, z, -0.01, 1.7, 0, 0.143, 0.126, 0.121); d = smin(d, ell(x, y, z, -0.035, 1.655, 0, 0.116, 0.085, 0.112), 0.03); const e = low(x, 1.727, 1.668, 1.612);
    d = smin(d, smax(ell(x, y, z, 0.03, 1.737, 0, 0.119, 0.017, 0.092), 0.03 - x, 0.01), 0.016); d = smax(d, e - y, 0.011); return dent(d, vent('park', x, y, z)); },
  skate(x, y, z) { let d = ell(x, y, z, -0.01, 1.7, 0, 0.144, 0.134, 0.126); d = smax(d, low(x, 1.722, 1.672, 1.64) - y, 0.012); return dent(d, vent('skate', x, y, z)); },
  full(x, y, z) { let d = ell(x, y, z, -0.012, 1.692, 0, 0.15, 0.138, 0.126); d = smin(d, ell(x, y, z, -0.01, 1.61, 0, 0.12, 0.09, 0.114), 0.04); d = smin(d, ell(x, y, z, 0.07, 1.585, 0, 0.105, 0.05, 0.086), 0.035);
    const eye = Math.max(len(Math.max(Math.abs(y - 1.671) - 0.03, 0), Math.max(Math.abs(z) - 0.085, 0)) - 0.024, 0.015 - x); d = smax(d, -eye, 0.012); d = smin(d, smax(ell(x, y, z, 0.045, 1.752, 0, 0.15, 0.013, 0.098), 0.03 - x, 0.01), 0.014);
    const v = Math.max(len(Math.abs(z) - 0.034, (y - 1.585) * 2.2) - 0.016, 0.1 - x, -d - 0.01); return smax(smax(d, -v, 0.006), 1.545 + Math.max(0, -x) * 0.35 - y, 0.012); },
  bucket(x, y, z) { const r = len((x + 0.008) / 1.06, z), t = clamp((y - 1.7) / 0.12); let d = smax(r - lerp(0.128, 0.104, t), y - 1.815, 0.02); d = smax(d, 1.7 - y, 0.004); const b = Math.max(Math.abs(y - 1.722 + (r - 0.12) * 0.78) * 0.79 - 0.0078, r - 0.192, 0.095 - r); return smin(d, b, 0.012); },
};
SHELL.visor = (x, y, z) => { let d = ell(x, y, z, -0.01, 1.7, 0, 0.146, 0.128, 0.122); d = smin(d, ell(x, y, z, -0.035, 1.655, 0, 0.118, 0.085, 0.113), 0.03); d = smax(d, low(x, 1.732, 1.655, 1.612) - y, 0.011); return dent(d, vent('visor', x, y, z)); };
SHELL.bear = (x, y, z) => { const az = Math.abs(z); let d = smax(ell(x, y, z, -0.01, 1.7, 0, 0.148, 0.136, 0.13), low(x, 1.728, 1.665, 1.612) - y, 0.014); let e = ell(x, y, az, -0.01, 1.828, 0.082, 0.024, 0.04, 0.04); e = smax(e, -ell(x, y, az, 0.022, 1.83, 0.084, 0.02, 0.026, 0.026), 0.006); return smin(d, e, 0.014) - 0.003 * Math.sin(x * 260 + 2 * Math.sin(y * 90)) * Math.sin(y * 240) * Math.sin(z * 250 + x * 80); };
const head0 = (x, y, z) => ell(x, y, z, -0.006, 1.7, 0, 0.128, 0.13, 0.112);
const HUG = { beanie: (x, y, z) => ell(x, y, z, -0.012, 1.705, 0, 0.1395, 0.147, 0.1265), cap: (x, y, z) => ell(x, y, z, -0.012, 1.7, 0, 0.134, 0.135, 0.12), bone: (x, y, z) => ell(x, y, z, -0.012, 1.7, 0, 0.099, 0.1, 0.079) };
HUG.pom = HUG.beanie;
export const HEAD = {
  shell: SHELL,
  pads(x, y, z) { const az = Math.abs(z); let d = smax(ell(x, y, az, -0.006, 1.638, 0.085, 0.05, 0.062, 0.034), 0.066 - az, 0.01); d = Math.min(d, cap(x, y, az, HP[0], HP[1], 0.0058)); d = Math.min(d, cap(x, y, az, HP[1], HP[2], 0.0058)); return Math.min(d, ell(x, y, z, 0.062, 1.548, 0, 0.014, 0.008, 0.02)); },
  visor(x, y, z) { const e = ell(x, y, z, -0.004, 1.685, 0, 0.155, 0.17, 0.129), lo = 1.612 + z * z * 2.6 - smooth(0.02, 0, Math.abs(z)) * -0.012; return smax(smax(e, lo - y, 0.008), Math.max(y - 1.758 + z * z * 1.2, 0.035 - x), 0.008); },
  goggle(x, y, z) { return smax(smax(ell(x, y, z, 0, 1.668, 0, 0.131, 0.15, 0.108), 0.045 - x, 0.012), oval(y, z, 0.094, 0.048), 0.012); },
  lens(x, y, z) { return smax(smax(ell(x, y, z, 0, 1.668, 0, 0.1365, 0.155, 0.113), 0.05 - x, 0.008), oval(y, z, 0.0855, 0.0395), 0.008); },
  strap: k => { const f = SHELL[k] && k !== 'bucket' ? SHELL[k] : HUG[k] || head0; return (x, y, z) => smax(f(x, y, z) - 0.0055, Math.max(Math.abs(y - 1.676 - smooth(0, -0.1, x) * (SHELL[k] ? 0.006 : 0)) - 0.0165, x - 0.092), 0.004); },
  mop(x, y, z) { const lo = x > 0.03 ? 1.722 - 0.012 * Math.sin(z * 90) : lerp(1.55, 1.6, smooth(-0.06, 0.03, x)); let d = ell(x, y, z, -0.012, 1.7, 0, 0.127, 0.12, 0.108); d = smin(d, ell(x, y, z, -0.045, 1.62, 0, 0.082, 0.1, 0.1), 0.04); d -= 0.006 * Math.sin(z * 120 + 3 * Math.sin(y * 26 + x * 20)) + 0.004 * Math.sin(x * 95 + z * 60 + y * 30) + 0.003 * Math.sin(z * 260 + y * 40); return smax(d, lo - y, 0.01); },
};
const HP = [V(0.005, 1.6, 0.089), V(0.028, 1.572, 0.068), V(0.062, 1.549, 0)];
const oval = (y, z, w, h) => { const q = (y - 1.668 + z * z * 1.1) + smooth(0.032, 0.0, Math.abs(z)) * smooth(1.67, 1.63, y) * -0.014; return (Math.pow(Math.pow(Math.abs(z) / w, 2.8) + Math.pow(Math.abs(q) / h, 2.8), 1 / 2.8) - 1) * h; };
export const lidUV = (x, y, z) => [0.5 + Math.asin(clamp(z / len(x, y - 1.66, z), -1, 1)) / PI, ((Math.atan2(y - 1.66, x + 0.008) / PI + 2.25) % 2) / 1.5];
// paint for the hard shells: u runs ear to ear, v from brow over the crown to the nape
export function lidTexture(o) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), R = rng(5), [A, B = A, C = B] = o.c, X = u => u * 512, Y = v => 512 - v * 512; g.fillStyle = A; g.fillRect(0, 0, 512, 512);
  if (o.pat === 'stripe') for (const s of [-1, 1]) { g.fillStyle = B; g.fillRect(X(0.5 + s * 0.045) - 13, 0, 26, 512); g.fillStyle = C; g.fillRect(X(0.5 + s * 0.092) - 3, 0, 6, 512); }
  if (o.pat === 'split') { g.fillStyle = B; g.fillRect(256, 0, 256, 512); }
  if (o.pat === 'check') { for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) if ((i + j) & 1) { g.fillStyle = B; g.fillRect(i * 32, j * 32, 32, 32); } }
  if (o.pat === 'speck') for (let i = 0; i < 1500; i++) { g.fillStyle = i % 4 ? B : C; g.globalAlpha = 0.9; g.beginPath(); g.arc(R() * 512, R() * 512, 0.8 + R() * R() * 5, 0, 7); g.fill(); } g.globalAlpha = 1;
  if (o.pat === 'flame') for (const [col, k] of [[B, 1], [C, 0.68]]) { g.fillStyle = col; g.beginPath(); g.moveTo(0, 512); for (let i = 0; i <= 12; i++) { const x = i / 12 * 512, h = (150 + 70 * ((i * 7) % 5) / 4) * k; g.quadraticCurveTo(x - 14, 512 - h * 0.35 - 90 * k, x + (i & 1 ? 9 : -9), 512 - h - 130 * k); g.quadraticCurveTo(x + 12, 512 - 90 * k, x + 21, 512 - 105 * k); } g.lineTo(512, 512); g.fill(); }
  if (o.pat === 'camo') for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const n = noise(x / 19, y / 19, 4) + 0.5 * noise(x / 9, y / 9, 8); if (Math.abs(n) > 0.24) { g.fillStyle = n > 0 ? B : C; g.fillRect(x * 4, y * 4, 4, 4); } }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}

// --- bare torso and arms
export function torso(J) {
  const N0 = V(0, 1.42, 0), N1 = V(0.005, 1.55, 0), A0 = V(-0.005, 1.395, -0.14), A1 = V(-0.005, 1.395, 0.14), T0 = V(-0.02, 1.415, 0.12), T1 = V(-0.008, 1.5, 0.03);
  return (x, y, z) => { const az = Math.abs(z), s = z < 0 ? 'L' : 'R', S = J['sh' + s], E = J['el' + s], W = J['wr' + s];
    let d = smin(ell(x, y, z, 0, 1.275, 0, 0.115, 0.2, 0.162), ell(x, y, z, 0.002, 1.05, 0, 0.103, 0.18, 0.14), 0.09); d = smin(d, cap(x, y, z, A0, A1, 0.058), 0.05); d = smin(d, cap(x, y, az, T0, T1, 0.03), 0.05); d = smin(d, cap(x, y, z, N0, N1, 0.056), 0.03);
    d = smin(d, ell(x, y, az, 0.062, 1.318, 0.068, 0.05, 0.052, 0.07), 0.025); d = smin(d, ell(x, y, az, -0.075, 1.33, 0.085, 0.04, 0.085, 0.06), 0.04);
    if (x > 0) { const m = smooth(1.0, 1.05, y) * smooth(1.27, 1.22, y); d += 0.0042 * m * Math.exp(-((z / 0.011) ** 2)) + 0.0028 * m * smooth(0.075, 0.05, az) * Math.pow(Math.abs(Math.cos((y - 1.05) / 0.062 * PI)), 8) + 0.003 * m * Math.exp(-(((az - 0.075) / 0.014) ** 2)); d += 0.006 * Math.exp(-(((y - 1.085) / 0.008) ** 2) - ((z / 0.008) ** 2)); } else d += 0.007 * Math.exp(-((z / 0.016) ** 2)) * smooth(1.42, 1.36, y);
    const t = clamp((az - Math.abs(S.z)) / Math.abs(E.z - S.z)); let a = cap(x, y, z, S, E, 0.05, 0.038) - 0.008 * Math.sin(PI * t); a = smin(a, ell(x, y, z, S.x, S.y - 0.022, S.z * 1.04, 0.058, 0.066, 0.056), 0.03); const f = clamp((az - Math.abs(E.z)) / Math.abs(W.z - E.z)); a = smin(a, cap(x, y, z, E, W, 0.038, 0.027) - 0.007 * Math.sin(PI * Math.min(1, f * 1.5)), 0.025);
    return Math.max(smin(d, a, 0.035), 0.95 - y, y - 1.53); };
}
export const waist = f => (x, y, z) => smax(f(x, y, z) - 0.009, Math.abs(y - 1.024) - 0.031, 0.004);
export const belt = (x, y, z) => { const k = len((x + 0.004) / 0.099, z / 0.125); return Math.max(Math.abs(k - 1) * 0.1 - 0.0075, Math.abs(y - 1.022) - 0.017) - 0.002; };

// --- skeleton. Each part: [bones it follows, field, box low, box high, cell, mirror to the other side]
export function skeleton(J) {
  const at = (a, b, t) => a.clone().lerp(b, t), S = J.shR, E = J.elR, W = J.wrR, H = J.haR, D = H.clone().sub(W).normalize(), IN = V(0, -0.35, -1).normalize();
  const xs = y => y > 1.42 ? lerp(-0.052, -0.012, smooth(1.42, 1.58, y)) : y > 1.2 ? lerp(-0.082, -0.052, smooth(1.3, 1.44, y)) : lerp(-0.038, -0.082, smooth(1.03, 1.22, y));
  const spine = (x, y, z, p) => { const q = (y / p - Math.floor(y / p) - 0.5) * p, cx = xs(y), w = p * 0.36; let d = Math.max(len(x - cx, z) - 0.0185, Math.abs(q) - w) - 0.002; d = Math.min(d, cap(x - cx, q, z, SP[0], SP[1], 0.0058, 0.0045)); return Math.min(d, cap(x - cx, q, Math.abs(z), SP[2], SP[3], 0.0055, 0.0045)); }, SP = [V(-0.016, 0, 0), V(-0.046, -0.007, 0), V(-0.012, 0, 0.012), V(-0.018, 0.001, 0.034)];
  const wid = y => lerp(lerp(0.128, 0.137, smooth(1.08, 1.18, y)), 0.05, Math.pow(smooth(1.2, 1.47, y), 1.25)), box = (o, r) => [[o.x - r, o.y - r, o.z - r], [o.x + r, o.y + r, o.z + r]], around = (a, b, r) => [[Math.min(a.x, b.x) - r, Math.min(a.y, b.y) - r, Math.min(a.z, b.z) - r], [Math.max(a.x, b.x) + r, Math.max(a.y, b.y) + r, Math.max(a.z, b.z) + r]];
  const eye = (x, y, az) => ell(x, y, az, 0.092, 1.681 - (az - 0.034) * 0.25, 0.0345, 0.05, 0.0225, 0.0245), nose = (x, y, z) => ell(x, y, z, 0.108, 1.645, 0, 0.03, 0.017, lerp(0.013, 0.006, smooth(1.638, 1.66, y)));
  const teeth = (x, y, z, y0, h) => { const r = len((x - 0.05) / 1.12, z), a = Math.atan2(z, x - 0.05); return Math.max(Math.abs(r - 0.037) - 0.0055, Math.abs(y - y0) - h, 0.056 - x) + 0.0028 * Math.pow(Math.abs(Math.cos(a * 7.5)), 10) - 0.001; };
  const parts = { always: [], bare: [], legs: [] };
  const skull = (x, y, z) => { const az = Math.abs(z); let d = ell(x, y, z, -0.014, 1.713, 0, 0.101, 0.089, 0.077); d = smin(d, ell(x, y, z, 0.05, 1.706, 0, 0.046, 0.03, 0.058), 0.03); d = smin(d, ell(x, y, z, 0.052, 1.636, 0, 0.044, 0.035, 0.041), 0.02); d = smin(d, cap(x, y, az, SK[0], SK[1], 0.0125, 0.0085), 0.014); d = smax(d, -ell(x, y, az, 0.028, 1.678, 0.103, 0.036, 0.034, 0.028), 0.014); d = smax(d, -eye(x, y, az), 0.008); d = smax(d, -nose(x, y, z), 0.005); d = smax(d, 1.612 - y + smooth(0.02, -0.06, x) * 0.03, 0.01); return Math.min(d, teeth(x, y, z, 1.6055, 0.0095)); }, SK = [V(0.062, 1.655, 0.05), V(-0.012, 1.662, 0.073)];
  const JW = [V(0.0, 1.648, 0.066), V(0.004, 1.585, 0.057), V(0.072, 1.558, 0.022), V(0.086, 1.557, 0)]; const jaw = (x, y, z) => { const az = Math.abs(z); let d = smin(cap(x, y, az, JW[0], JW[1], 0.008, 0.0105), cap(x, y, az, JW[1], JW[2], 0.0105, 0.012), 0.012); d = smin(d, cap(x, y, az, JW[2], JW[3], 0.0125, 0.0135), 0.012); return Math.min(d, teeth(x, y, z, 1.5795, 0.009)); };
  const dark = (x, y, z) => { const e = Math.min(eye(x, y, Math.abs(z)), nose(x, y, z)); return e < 0.004 && x > 0.02 ? lerp(0.05, 1, smooth(-0.002, 0.004, e)) : 1; };
  parts.always.push([['head'], skull, [-0.135, 1.56, -0.095], [0.12, 1.82, 0.095], 0.0047, 0, dark], [['head'], jaw, [-0.03, 1.53, -0.09], [0.12, 1.67, 0.09], 0.0047], [['chest', 'head'], (x, y, z) => Math.max(spine(x, y, z, 0.025), 1.44 - y, y - 1.625), [-0.115, 1.42, -0.05], [0.04, 1.64, 0.05], 0.005]);
  const FX = V(1, 0, 0), fing = []; const pt = (l, u, c) => W.clone().addScaledVector(D, l).addScaledVector(FX, u).addScaledVector(IN, c);
  for (let i = 0; i < 4; i++) { const u = (i - 1.5) * 0.0165, k = [0.92, 1.02, 1, 0.84][3 - i], sp = 1 + 0.35; for (const [a, b, r, c0, c1] of [[0.028, 0.074, 0.0052, 0, 0], [0.086, 0.114, 0.005, 0.002, 0.008], [0.124, 0.142, 0.0045, 0.012, 0.02], [0.151, 0.164, 0.004, 0.026, 0.034]]) fing.push([pt(a * k, u * (0.6 + a * 6 * 0.6), c0), pt(b * k, u * (0.6 + b * 6 * 0.6), c1), r]); }
  fing.push([pt(0.02, 0.022, 0), pt(0.05, 0.043, 0.006), 0.0055], [pt(0.06, 0.049, 0.009), pt(0.083, 0.058, 0.014), 0.005], [pt(0.092, 0.061, 0.017), pt(0.106, 0.065, 0.021), 0.0045]);
  const bend = (p, [a, b, r]) => Math.min(cap(p[0], p[1], p[2], a, b, r * 0.85), len(p[0] - a.x, p[1] - a.y, p[2] - a.z) - r * 1.2, len(p[0] - b.x, p[1] - b.y, p[2] - b.z) - r * 1.15), hand = (x, y, z) => { let d = 1; const p = [x, y, z]; for (const f of fing) d = Math.min(d, bend(p, f)); const q = pt(0.014, 0, 0); return Math.min(d, ell(x, y, z, q.x, q.y, q.z, 0.024, 0.013, 0.013) + 0.0025 * Math.sin(x * 330) * Math.sin(z * 330 + y * 200)); };
  parts.always.push([['handR'], hand, ...around(W, H, 0.052).map((v, i) => i ? [v[0] + 0.02, v[1], v[2]] : v), 0.0044, 1]);
  const ribs = (x, y, z) => { const b = wid(y), a = b * 0.7 + 0.012, k = len((x - 0.002) / a, z / b), rd = (k - 1) * a * 0.92, Y = y + x * 0.42, P = 0.0315, i = Math.floor((Y - 1.09) / P), q = Y - 1.09 - (i + 0.5) * P, az = Math.abs(z); let d = i < 0 || i > 10 ? 1 : len(rd * 1.35, q) - 0.0072; if (d === 1) d = 0.02; const gap = Math.max(0, 1.245 - y) * 0.85; if (x > 0) d = smax(d, (gap - az) * 0.75, 0.006); // the arch under the breastbone
    const bx = a * 0.99, st = Math.max(Math.abs(x - bx) - 0.0065, az - lerp(0.011, 0.02, smooth(1.3, 1.4, y)), 1.225 - y, y - 1.402) - 0.002; d = smin(d, st, 0.008); return Math.min(d, Math.max(spine(x, y, z, 0.033), 0.985 - y, y - 1.437)); };
  parts.bare.push([['chest', 'pelvis'], ribs, [-0.145, 0.97, -0.155], [0.125, 1.45, 0.155], 0.0052]);
  const G = V(-0.03, 1.415, 0.158), plate = (x, y, z) => { const c = cap(x, y, z, CL[0], CL[1], 0.0085, 0.0065) + 0; let s = Math.max(Math.abs(x + 0.112 - (z - 0.09) * 0.55) - 0.0045, ell(y, z, 0, 1.325, 0.098 + (y - 1.33) * 0.2, 0, 0.082, 0.046, 1)); s = smin(s, cap(x, y, z, CL[2], CL[3], 0.007, 0.0095), 0.01); return Math.min(c, s, ell(x, y, z, G.x, G.y, G.z, 0.02, 0.022, 0.012)); }, CL = [V(0.058, 1.405, 0.018), V(0.0, 1.448, 0.168), V(-0.122, 1.365, 0.07), V(-0.012, 1.45, 0.172)];
  parts.bare.push([['chest'], plate, [-0.17, 1.22, 0.0], [0.09, 1.48, 0.2], 0.0052, 1]);
  const h0 = at(S, E, 0.05), h1 = at(S, E, 0.9), hum = (x, y, z) => smin(smin(cap(x, y, z, h0, h1, 0.0125, 0.0105), len(x - S.x, y - S.y, z - S.z) - 0.0225, 0.016), ell(x, y, z, h1.x, h1.y, h1.z, 0.026, 0.0165, 0.0165), 0.014); parts.bare.push([['uaR'], hum, ...around(S, E, 0.04), 0.0052, 1]);
  const f0 = at(E, W, 0.1), f1 = at(E, W, 0.93), of = V(0.0135, 0, 0), ra = [f0.clone().add(of), f1.clone().add(of), f0.clone().sub(of), f1.clone().sub(of)], fore = (x, y, z) => { let d = smin(cap(x, y, z, ra[0], ra[1], 0.0065, 0.0085), len(x - ra[1].x, y - ra[1].y, z - ra[1].z) - 0.0115, 0.01); const u = smin(cap(x, y, z, ra[2], ra[3], 0.0085, 0.0058), len(x - ra[2].x, y - ra[2].y, z - ra[2].z) - 0.0135, 0.01); return Math.min(d, u, len(x - ra[0].x, y - ra[0].y, z - ra[0].z) - 0.0105); }; parts.bare.push([['faR'], fore, ...around(E, W, 0.04), 0.0048, 1]);
  const hip = J.hipR, K = J.kneeR, A = J.ankR, pelvis = (x, y, z) => { const az = Math.abs(z); let w = Math.abs(ell(x, y, az, 0.012, 0.985, 0.03, 0.085, 0.082, 0.108)) - 0.0065; w = smax(smax(w, 0.945 - y, 0.012), 0.036 - az + x * 0.35, 0.012); w = smax(w, y - 1.035 + (x - 0.01) ** 2 * 3, 0.01); let r = len(len((x - 0.008) / 0.062, z / 0.082) * 0.07 - 0.07, (y - 0.915 - x * -0.35) * 0.9) - 0.0115; r = smin(r, ell(x, y, az, 0, 0.93, 0.082, 0.027, 0.028, 0.022), 0.02); r = smin(r, ell(x, y, az, -0.03, 0.872, 0.05, 0.014, 0.028, 0.014), 0.02); return Math.min(smin(w, r, 0.02), ell(x, y, z, -0.052, 0.965, 0, 0.018, 0.055, 0.034 - (0.98 - y) * 0.18) - 0.002 * Math.sin(y * 330)); };
  parts.legs.push([['pelvis'], pelvis, [-0.1, 0.83, -0.155], [0.115, 1.06, 0.155], 0.0052]);
  const k0 = at(hip, K, 0.12), k1 = at(hip, K, 0.92), out = hip.clone().add(V(0, -0.012, 0.028)), fem = (x, y, z) => { let d = smin(cap(x, y, z, k0, k1, 0.0155, 0.0145), cap(x, y, z, hip, out, 0.021, 0.018), 0.02); return smin(d, ell(x, y, Math.abs(z - k1.z), k1.x - 0.004, k1.y - 0.004, 0.015, 0.027, 0.021, 0.02), 0.02); }; parts.legs.push([['thighR'], fem, ...around(hip, K, 0.055), 0.0056, 1]);
  const t0 = at(K, A, 0.09), tib = (x, y, z) => { let d = smin(cap(x, y, z, t0, A, 0.0145, 0.0115), ell(x, y, z, t0.x, t0.y, t0.z, 0.026, 0.0155, 0.033), 0.018); const f = V(-0.012, 0, 0.027); return Math.min(d, cap(x, y, z, t0.clone().add(f), A.clone().add(f), 0.0072, 0.0085), ell(x, y, z, K.x + 0.042, K.y + 0.002, K.z, 0.0105, 0.021, 0.0185)); }; parts.legs.push([['shinR'], tib, ...around(K, A, 0.06), 0.0056, 1]);
  return parts;
}
export function merge(L, mirrorOf) { // joins sculpted pieces; pieces marked with 1 are also copied to the other side
  const P = [], N = [], C = [], SI = [], SW = [], U = [], I = []; for (const [g, m] of L) for (const f of m ? [1, -1] : [1]) { const o = P.length / 3, p = g.attributes.position.array, n = g.attributes.normal.array, si = g.attributes.skinIndex.array, ix = g.index.array; for (let i = 0; i < p.length; i += 3) { P.push(p[i], p[i + 1], p[i + 2] * f); N.push(n[i], n[i + 1], n[i + 2] * f); U.push(0, 0); } C.push(...g.attributes.color.array); for (const s of si) SI.push(f < 0 ? mirrorOf(s) : s); SW.push(...g.attributes.skinWeight.array); for (let i = 0; i < ix.length; i += 3) f > 0 ? I.push(o + ix[i], o + ix[i + 1], o + ix[i + 2]) : I.push(o + ix[i], o + ix[i + 2], o + ix[i + 1]); g.dispose?.(); }
  const g = new T.BufferGeometry(), F = (k, a, n) => g.setAttribute(k, new T.Float32BufferAttribute(a, n)); F('position', P, 3); F('normal', N, 3); F('color', C, 3); F('skinWeight', SW, 4); F('uv', U, 2); g.setAttribute('skinIndex', new T.Uint16BufferAttribute(SI, 4)); g.setIndex(I); return g;
}
