// Skis: the stance, the grabs, what the tricks are called, and the hardware. Skier space faces +X, left is -Z.
import * as T from '../lib/three.module.min.js';
import { clamp, lerp, smooth, TAU } from './util.js';

const WORDS = { Indy: 'Safety', Melon: 'Blunt grab', Method: 'Critical', 'Rocket Air': 'Truckdriver', Crail: 'Lead Tail', Truckdriver: 'Octograb', 'Roast Beef': 'Double Tail', 'Bloody Dracula': 'Backscratcher', Stiffy: 'Spread Eagle', Seatbelt: 'Daffy', Cannonball: 'Cossack', Frontside: 'Left', Backside: 'Right', Boardslide: 'Rail slide', Lipslide: 'Back slide', Crippler: 'Flair', 'Haakon Flip': 'Flatspin', Helicopter: 'Moonwalk', Nollie: 'Nose pop', 'Land a boardslide or lipslide': 'Slide a rail sideways', 'Boardslide or lipslide.': 'Rail slide or back slide.', 'Get the board back before you land.': 'Get the skis back under you before you land.' };
const RE = new RegExp(Object.keys(WORDS).sort((a, b) => b.length - a.length).map(w => w.replace('.', '\\.')).join('|'), 'g');
export const skiWords = s => s.replace(RE, w => WORDS[w]);

// grabs: hands as [hand, ski, along the ski, out from its middle]; k = per-ski [pitch L R, turn L R, forward L R, up L R, out L R]; b = body
const AIR = [
  { g: [['r', 1, 0.56, 0.03]], k: [0.15, 0.8, 0, 0, 0, 0.05, -0.05, 0.12, 0, 0], b: { pitch: 0.85, h: 0.5 } },
  { g: [['r', -1, 0.24, -0.03]], k: [0.25, 0.25, -0.34, 0.34, 0.05, 0.05, 0, 0.07, 0, 0], b: { pitch: 1.0, h: 0.42, twist: -0.35 } },
  { g: [['r', 1, 0.0, 0.05]], k: [0.1, 0.1, 0, 0, 0, 0, 0, 0.08, 0, 0.02], b: { pitch: 0.95, h: 0.42, roll: 0.25 } },
  { g: [['r', 1, -0.2, 0.05]], k: [-0.1, -0.2, 0, -0.1, 0, -0.08, 0, 0.1, 0, 0.04], b: { pitch: 0.75, h: 0.42, roll: 0.35, twist: 0.4 } },
  { g: [['r', 1, -0.52, 0.03]], k: [-0.35, -0.95, 0, -0.1, 0, -0.18, 0, 0.16, 0, 0.03], b: { pitch: 0.45, h: 0.55, roll: 0.2, twist: 0.55 } },
  { g: [['r', -1, -0.16, 0.03]], k: [0.35, 0.15, -0.2, 0.2, -0.12, 0.08, 0.12, 0, 0, 0], b: { pitch: 0.75, h: 0.42, twist: 0.35 } },
  { g: [['r', -1, -0.5, -0.02]], k: [-0.9, -0.3, 0.35, 0, -0.1, 0, 0.12, 0, 0, 0], b: { pitch: 0.75, h: 0.48, twist: -0.3 } },
  { g: [['l', 1, 0.42, -0.02]], k: [0.3, 0.6, -0.42, 0.42, 0.05, 0.08, 0, 0.1, 0, 0], b: { pitch: 1.0, h: 0.46, twist: 0.35 } },
  { g: [['l', -1, 0.5, 0], ['r', 1, 0.5, 0]], k: [0.8, 0.8, 0.06, -0.06, 0.08, 0.08, 0.1, 0.1, 0, 0], b: { pitch: 0.85, h: 0.5 } },
  { g: [['l', -1, -0.52, 0.03]], k: [-0.95, -0.35, 0.1, 0, -0.18, 0, 0.16, 0, 0.03, 0], b: { pitch: 0.45, h: 0.55, roll: -0.2, twist: -0.55 } },
  { g: [['l', 1, 0.12, 0.02], ['r', -1, 0.12, 0.02]], k: [0.15, 0.15, -0.5, 0.5, 0, 0, 0, 0.08, 0, 0], b: { pitch: 1.2, h: 0.4 } },
  { g: [['l', -1, -0.46, 0.03], ['r', 1, -0.46, 0.03]], k: [-1.0, -1.0, 0, 0, -0.14, -0.14, 0.18, 0.18, 0.03, 0.03], b: { pitch: 0.25, h: 0.56 } },
  { k: [-1.35, -1.35, 0.08, -0.08, -0.36, -0.36, 0.34, 0.34, 0, 0], b: { pitch: -0.22, h: 0.92, head: 0, lx: 0.12, ly: 0.32, lz: -0.42, rx: 0.12, ry: 0.32, rz: 0.42 } },
  { k: [0.1, 0.1, 0.5, -0.5, 0.05, 0.05, 0.16, 0.16, 0.42, 0.42], b: { pitch: 0.1, h: 0.86, head: 0, lx: 0.05, ly: 0.18, lz: -0.55, rx: 0.05, ry: 0.18, rz: 0.55 } },
  { k: [0.62, -1.05, 0, 0, 0.5, -0.42, 0.24, 0.2, 0, 0], b: { pitch: 0.12, h: 0.9, head: 0, lx: 0.1, ly: 0.02, lz: -0.5, rx: 0.32, ry: 0.05, rz: 0.36 } },
  { k: [0.5, 0.5, 0.55, -0.55, 0.36, 0.36, 0.32, 0.32, 0.36, 0.36], b: { pitch: 0.95, h: 0.66, head: 0, lx: 0.36, ly: -0.26, lz: -0.02, rx: 0.36, ry: -0.26, rz: 0.02 } },
];
const Z = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

// fills the body targets through set(); returns where each ski should sit and which way the poles hang
export function skiStance(r, sim, o, set) {
  const m = sim.mode, sp = sim.speed, t = sim.t, sw = sim.sw, I = sim.input; let k = Z.slice(), pole = [-0.55, -0.8, 0.14]; r.sg3 = null; const body = b => { for (const n in b) set(n, b[n], 13); };
  const arms = (x, y, z, w = 10) => { set('lx', x, w); set('ly', y, w); set('lz', -z, w); set('rx', x, w); set('ry', y, w); set('rz', z, w); }; set('hz', 0); set('edge', 0); set('bp', 0, 12); set('by', 0, 10);
  if (o.menu) { const b = Math.sin(o.time * 1.5) * 0.004; body({ h: 0.86 + b, hx: -0.05, pitch: 0.2, roll: 0.02, twist: 0.12 }); set('head', 0.15 + 0.35 * Math.sin(o.time * 0.5)); arms(0.3, -0.36 + b, 0.17); pole = [0.02, -1, 0.16]; k = [0, 0, 0.05, -0.05, 0.03, -0.03, 0, 0, 0.03, 0.03]; }
  else if (m === 'ground') { const lean = sim.lean, tk = sim.tuck, c = Math.max(0.16 + clamp(sp / 40) * 0.12 + Math.abs(lean) * 0.18, sim.charge * 0.78, sim.imp * 1.25 * smooth(0.6, 0, sim.safeT), tk * 0.74), back = sw < 0 ? 1 : 0, j = sp > 3 ? Math.sin(t * 23) * 0.004 * clamp(sp / 20) : 0, pump = Math.sin(t * 2.1) * 0.03;
    set('h', lerp(0.86, 0.52, clamp(c)) + j, 17, 0.62); set('hx', -0.07 - c * 0.17); set('pitch', 0.26 + c * 0.75 + tk * 0.16, 14); set('roll', lean * -0.2); set('twist', back ? 0.75 : lean * 0.32 + sim.brake * 0.5); set('head', back ? 2.1 : lean * -0.25); set('edge', lean * (0.3 + clamp(sp / 22) * 0.42) + sim.brake * -0.38, 12, 1); set('by', sim.brake * 0.95, 9, 1);
    arms(lerp(0.34, 0.42, tk) - sim.charge * 0.25, lerp(-0.27, -0.2, tk) + pump, lerp(0.25, 0.05, tk) + Math.abs(lean) * 0.06, 9); pole = tk > 0.4 ? [-1, 0.1, 0.12] : sim.charge > 0.3 ? [-0.9, -0.42, 0.1] : [-0.6, -0.78, 0.16];
    k = [0, 0, 0, 0, lean * 0.09, -lean * 0.09, 0, 0, 0.012 + c * 0.03, 0.012 + c * 0.03];
    if (sim.butter) { const e = sim.bEnd, w = Math.sin(t * 6) * 0.05; body({ h: 0.7, hx: 0.24 * e, pitch: 0.25 + 0.22 * e, roll: 0, bp: -0.3 * e, edge: 0, by: 0 }); arms(0.1, 0.03 + w, 0.52); pole = [-0.3, -0.6, 0.7]; } }
  else if (m === 'rail') { const w = Math.sin(t * 7) * 0.05, y = sim.railYaw; body({ h: 0.68 - Math.abs(sim.press) * 0.08, hx: sim.press * 0.18 - 0.04, pitch: 0.42, roll: 0, twist: -y * 0.6 }); set('head', clamp(-y, -1.3, 1.3)); set('lx', 0.16); set('ly', w); set('lz', -0.48); set('rx', 0.16); set('ry', -w); set('rz', 0.48); pole = [-0.4, -0.45, 0.75]; k = [0, 0, 0, 0, 0, 0, 0, 0, 0.07, 0.07]; }
  else if (m === 'air') { const up = smooth(0, 0.18, sim.airT), ld = smooth(0.42, 0.12, sim.tland), q = up * (1 - ld), sv = clamp(sim.sv / 8, -1, 1), fv = clamp(sim.fv / 6, -1, 1), g = sim.grab, sg = r.sg > 0.01 && sim.sigK >= 0;
    body({ h: lerp(0.76, lerp(0.62, 0.5, Math.max(Math.abs(sv), Math.abs(fv))), q), hx: -0.08, pitch: lerp(0.38, 0.62, q), roll: 0, twist: sv * 0.65 }); set('head', sv * 0.85, 8); arms(0.26, -0.16 + ld * 0.06, lerp(0.34, 0.24, Math.abs(sv))); pole = [-0.72, -0.52, 0.42];
    if (sg) { const T1 = sim.sigT, n = sim.sigK; if (n === 0) { body({ h: 1.0, hx: -0.02, pitch: 1.3, twist: 0, head: 0 }); arms(-0.02, 0.16, 0.54); k = [-1.35, -1.35, 0.05, -0.05, -0.74, -0.74, 0.86, 0.86, 0, 0]; pole = [-0.9, 0.1, 0.4]; } else if (n === 1) { const s = Math.sin(T1 * TAU * 2); body({ h: 0.92, hx: 0, pitch: 0.06, twist: s * 0.35, head: 0 }); set('lx', 0.1 - s * 0.3); set('ly', -0.08); set('lz', -0.42); set('rx', 0.1 + s * 0.3); set('ry', -0.08); set('rz', 0.42); k = [s * 0.75, -s * 0.75, 0, 0, s * 0.5, -s * 0.5, 0.2, 0.2, 0.02, 0.02]; } else { body({ h: 0.98, hx: 0, pitch: -0.12, twist: 0, head: 0 }); arms(0.02, 0.1, 0.62); k = [-1.0, -1.0, -0.62, 0.62, -0.32, -0.32, 0.3, 0.38, -0.04, -0.04]; pole = [0, -0.25, 1]; } }
    else if (g === 16 && ld < 0.6) { const u = Math.min(1, sim.grabT * 4); body({ by: 1.25 * u, twist: -0.8 * u, h: 0.62 }); arms(0.12, 0.1, 0.5); }
    else if (g >= 0 && ld < 0.6) { const G = AIR[g], tw = G.g ? 1 + 0.3 * smooth(0.6, 0.95, sim.grabT) : 1 + 0.12 * smooth(0.6, 0.95, sim.grabT); k = G.k.map((v, i) => i < 4 ? v * tw : v); if (G.g) { if (G.g.length < 2) { const f = G.g[0][0] === 'l'; if (f) { set('rx', 0.05); set('ry', 0.24); set('rz', 0.5); } else { set('lx', 0.05); set('ly', 0.24); set('lz', -0.5); } } r.sg3 = G.g; } body(G.b); } }
  else { const f = Math.exp(-sim.crashT * 0.9), q = n => Math.sin(t * 11 * f + n) * f; body({ h: 0.64 + 0.12 * q(1), hx: 0.08 * q(2) - 0.05, pitch: 0.6 + 0.6 * q(3), roll: 0.5 * q(4), twist: 0.6 * q(5), head: 0.4 * q(6) }); set('lx', 0.3 * q(7)); set('ly', 0.25 * q(8)); set('lz', -0.45); set('rx', 0.3 * q(9)); set('ry', 0.25 * q(10)); set('rz', 0.45); k = [0.5 * q(11), 0.5 * q(12), 0.4 * q(13), 0.4 * q(14), 0.2 * q(15), 0.2 * q(16), 0.1, 0.05, 0.1, 0.1]; pole = [-0.4, 0.2 * q(3), 0.8]; }
  return [k, pole];
}

export function hardware(add, blk, mats) { // two skis with bindings, and two poles
  const e0 = new T.BufferGeometry(), out = { skis: [], decks: [], poles: [] }, steel = mats[2];
  for (const s of [-1, 1]) { const g = new T.Group(); g.rotation.order = 'YXZ'; out.skis.push(g); out.decks.push(mats.map(m => add(e0, m, g)));
    add(new T.BoxGeometry(0.062, 0.036, 0.085).translate(0, 0.03, -0.165), blk, g); add(new T.BoxGeometry(0.066, 0.05, 0.1).translate(0, 0.037, 0.15), blk, g); add(new T.BoxGeometry(0.056, 0.012, 0.36).translate(0, 0.018, -0.01), blk, g);
    const p = new T.Group(); out.poles.push(p); add(new T.CylinderGeometry(0.0085, 0.006, 0.98, 8).translate(0, -0.49, 0), steel, p); add(new T.CylinderGeometry(0.017, 0.015, 0.15, 10).translate(0, 0.01, 0), blk, p); add(new T.CylinderGeometry(0.012, 0.042, 0.014, 12).translate(0, -0.92, 0), blk, p); }
  return out;
}
// hard shell boots, one per side in the rider's bind pose (soles at y = 0, toes toward +X)
const len = Math.hypot, box = (x, y, z, a, b, c, r) => { const p = Math.max(Math.abs(x) - a + r, 0), q = Math.max(Math.abs(y) - b + r, 0), s = Math.max(Math.abs(z) - c + r, 0); return len(p, q, s) - r + Math.min(0, Math.max(Math.abs(x) - a, Math.abs(y) - b, Math.abs(z) - c) + r); };
export const bootShell = (x, y, z) => { const w = Math.abs(z) - 0.24, foot = box(x - 0.028, y - 0.055, w, 0.158, 0.055 - Math.max(0, x - 0.08) * 0.12, 0.053, 0.03), t = clamp((y - 0.08) / 0.24), cx = lerp(-0.02, 0.035, t), cuff = Math.max(len((x - cx) / 1.12, w) - lerp(0.066, 0.074, t), 0.06 - y, y - 0.325), k = 0.035, h = Math.max(k - Math.abs(foot - cuff), 0) / k; let d = Math.min(foot, cuff) - h * h * k * 0.25; for (const [by, bx] of [[0.1, 0.09], [0.16, 0.075], [0.225, 0.095], [0.285, 0.108]]) d = Math.min(d, box(x - bx, y - by, w, 0.016, 0.008, 0.05, 0.006)); return d; };
export const bootTint = (x, y, z) => { const w = Math.abs(z) - 0.24; if (y < 0.018) return '#17181a'; for (const [by, bx] of [[0.1, 0.09], [0.16, 0.075], [0.225, 0.095], [0.285, 0.108]]) if (Math.abs(y - by) < 0.011 && x > bx - 0.02 && Math.abs(w) < 0.056) return '#c9ccd0'; return y > 0.15 ? '#eceae4' : '#33383f'; };
