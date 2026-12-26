// Procedural animation. Each figure has a stick pose, a torso pose and two feet that
// plant on the turf and stay there, so nothing slides. Arms and legs follow by IK.
import * as THREE from 'three';
import { clamp, clamp01, lerp, smooth, wrap } from '../core/math';
import type { St } from '../sim/types';
import { B, J, LEN, NB } from './body';

/** Everything the animator needs to know about one figure, already interpolated. */
export interface View {
  x: number; z: number; face: number; vx: number; vz: number; st: St | 'idle' | 'cheer' | 'ref' | 'coach' | 'fan'; t: number; dur: number; sub: string; hand: number; charge: number; style: number;
  guard: boolean; has: boolean; sprint: boolean; goalie: boolean; pole: boolean; def: boolean; lx: number; ly: number; lz: number; hitT: number; catchT: number; scoopT: number;
  gl: number; gy: number; gf: number; dx: number; dz: number; incoming: number; height: number; build: number; seed: number; stick: boolean; signal: string; ballNear: boolean; tired: number; released: boolean;
}
type V3 = [number, number, number];
const v3 = () => new THREE.Vector3();
interface Foot { x: number; y: number; z: number; ox: number; oz: number; sw: number; pitch: number; yaw: number; oy: number }
interface Pose { T: V3; D: V3; tp: number; g: number; twist: number; pitch: number; roll: number; crouch: number; hipYaw: number; free: number; F: V3; spin: number; wide: number }
const P = (T: V3, D: V3, tp: number, o: Partial<Pose> = {}): Pose => ({ T, D, tp, g: 0.36, twist: 0, pitch: 0.12, roll: 0, crouch: 0.03, hipYaw: 0, free: 0, F: [0.3, 0.0, 0.2], spin: 0, wide: 0, ...o });
// Stick poses for a right-hander, relative to the chest joint: +x left, +y up, +z forward.
const K = {
  carry: P([-0.23, 0.3, 0.27], [-0.3, 0.94, 0.05], 0.66, { twist: 0.35 }),
  carry1: P([-0.3, 0.25, 0.27], [-0.16, 0.97, 0.12], 0.72, { twist: 0.15, free: 1, F: [0.32, -0.02, 0.18] }),
  protect: P([-0.38, 0.27, -0.02], [-0.28, 0.92, -0.26], 0.74, { twist: 0.85, free: 1, F: [0.32, 0.2, 0.42], crouch: 0.09, pitch: 0.24 }),
  ready: P([-0.17, 0.12, 0.33], [-0.5, 0.82, 0.22], 0.6, { crouch: 0.06, pitch: 0.17 }),
  runoff: P([-0.12, 0.02, 0.3], [-0.72, 0.62, 0.2], 0.62, { pitch: 0.16 }),
  defend: P([-0.2, 0.0, 0.42], [0.24, 0.24, 0.93], 0.52, { crouch: 0.17, pitch: 0.36, wide: 0.1 }),
  defFar: P([-0.24, 0.04, 0.36], [0.16, 0.7, 0.66], 0.54, { crouch: 0.1, pitch: 0.24, wide: 0.05 }),
  goalie: P([-0.17, 0.16, 0.34], [-0.3, 0.94, 0.1], 0.72, { crouch: 0.14, pitch: 0.24, wide: 0.11, g: 0.4 }),
  incoming: P([-0.22, 0.42, 0.28], [-0.24, 0.94, 0.2], 0.62, { crouch: 0.03 }),
};
const lerpP = (a: Pose, b: Pose, k: number): Pose => { const m = (x: V3, y: V3): V3 => [lerp(x[0], y[0], k), lerp(x[1], y[1], k), lerp(x[2], y[2], k)]; return { T: m(a.T, b.T), D: m(a.D, b.D), F: m(a.F, b.F), tp: lerp(a.tp, b.tp, k), g: lerp(a.g, b.g, k), twist: lerp(a.twist, b.twist, k), pitch: lerp(a.pitch, b.pitch, k), roll: lerp(a.roll, b.roll, k), crouch: lerp(a.crouch, b.crouch, k), hipYaw: lerp(a.hipYaw, b.hipYaw, k), free: lerp(a.free, b.free, k), spin: lerp(a.spin, b.spin, k), wide: lerp(a.wide, b.wide, k) }; };
/** Piecewise curve through poses at given times. */
const curve = (t: number, keys: [number, Pose][]): Pose => { if (t <= keys[0][0]) return keys[0][1]; for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) return lerpP(keys[i - 1][1], keys[i][1], smooth((t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]))); return keys[keys.length - 1][1]; };

const SHOT_WIND = [P([-0.3, 0.44, -0.12], [-0.2, 0.42, -0.88], 0.54, { twist: 1.0, pitch: -0.02, crouch: 0.06, g: 0.46, roll: 0.05 }), P([-0.42, 0.1, -0.08], [-0.78, 0.1, -0.6], 0.54, { twist: 1.05, pitch: 0.12, crouch: 0.1, g: 0.44 }), P([-0.32, -0.12, -0.06], [-0.42, -0.62, -0.62], 0.54, { twist: 0.95, pitch: 0.24, crouch: 0.16, g: 0.44 })];
const SHOT_REL = [P([-0.14, 0.44, 0.4], [-0.1, 0.5, 0.86], 0.5, { twist: -0.25, pitch: 0.24, g: 0.46 }), P([-0.3, 0.12, 0.38], [-0.45, 0.06, 0.88], 0.5, { twist: -0.2, pitch: 0.2, crouch: 0.08, g: 0.44 }), P([-0.2, -0.1, 0.38], [-0.12, -0.18, 0.97], 0.5, { twist: -0.2, pitch: 0.2, crouch: 0.1, g: 0.44 })];
const SHOT_FOL = [P([0.16, 0.08, 0.4], [0.62, -0.5, 0.55], 0.5, { twist: -0.95, pitch: 0.42, crouch: 0.08, g: 0.42 }), P([0.12, 0.2, 0.38], [0.88, 0.08, 0.3], 0.5, { twist: -1.0, pitch: 0.24, crouch: 0.06, g: 0.42 }), P([0.02, 0.36, 0.38], [0.36, 0.86, 0.2], 0.5, { twist: -0.8, pitch: 0.06, g: 0.42 })];

const Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), AX = new THREE.Vector3(1, 0, 0), AZ = new THREE.Vector3(0, 0, 1);
const ta = v3(), tb = v3(), tc = v3(), td = v3(), te = v3(), tf = v3(), tg = v3(), th = v3(), hipP = v3(), kneeP = v3(), ankP = v3(), m = new THREE.Matrix4();

export class Animator {
  cur: Pose = P([-0.2, 0.2, 0.3], [-0.2, 0.95, 0.1], 0.6); foot: Foot[] = [0, 1].map(() => ({ x: 0, y: 0, z: 0, ox: 0, oz: 0, sw: -1, pitch: 0, yaw: 0, oy: 0 })); phase = 0; lastX = 0; lastZ = 0; init = false; face = 0; lean = 0; bank = 0; svx = 0; svz = 0; fall = 0; fdir = 0; rollA = 0; look = 0; lookY = 0; time = Math.random() * 20; y0 = 0; hop = 0;
  /** Stick head centre in world space, for drawing the carried ball. */
  head = new THREE.Vector3(); headDir = new THREE.Vector3(); chest = new THREE.Vector3(); step = 0;

  private pose(v: View): Pose {
    const sp = Math.hypot(v.vx, v.vz), run = clamp01((sp - 2) / 4), T = this.time; let p: Pose; const cyc = Math.sin(this.phase * Math.PI * 2);
    const mv = Math.atan2(v.vz, v.vx), rel = sp > 1 ? wrap(mv - v.face) : 0; const fwd = Math.cos(rel);
    // Baseline from what he is doing between actions
    if (v.goalie) { p = { ...K.goalie, T: [...K.goalie.T], D: [...K.goalie.D] } as Pose; if (v.has) p = lerpP(K.carry, p, 0.2); if (v.st === 'save' || Math.abs(v.gl) > 0.06 || Math.abs(v.gy - 1.15) > 0.12) this.reach(v, p); }
    else if (v.has) { p = v.guard ? { ...K.protect } : lerpP(K.carry, K.carry1, v.sprint ? 1 : run * 0.45); const a = 0.2 + 0.12 * run; p.D = [p.D[0] + cyc * a * 0.5, p.D[1], p.D[2] + Math.cos(this.phase * Math.PI * 2) * a * 0.5]; p.T = [p.T[0] + cyc * 0.035, p.T[1] + Math.abs(cyc) * 0.02, p.T[2] + cyc * 0.05]; p.spin = cyc * 0.6 * (v.guard ? 0.5 : 1); if (v.sprint) p.F = [0.3, -0.05, 0.12 - cyc * 0.32]; else if (sp < 1) p.spin = Math.sin(T * 5) * 0.4; }
    else if (v.def) p = v.guard ? { ...K.defend } : lerpP(K.defFar, K.runoff, run * 0.8);
    else p = lerpP(K.ready, K.runoff, run); if (v.incoming > 0 && !v.goalie) p = lerpP(p, K.incoming, v.incoming);
    p = { ...p }; if (!v.has && run > 0.2 && !v.goalie) { p.T = [p.T[0], p.T[1] + Math.abs(cyc) * 0.02, p.T[2]]; p.twist += cyc * 0.2 * run; p.D = [p.D[0] + cyc * 0.14 * run, p.D[1], p.D[2]]; } else if (v.has) p.twist += cyc * 0.1 * run;
    p.pitch += 0.1 * run * Math.max(0, fwd) + (v.sprint ? 0.1 : 0) + v.tired * 0.12 * (sp < 1 ? 1 : 0); p.pitch += Math.sin(T * 1.7) * 0.012;
    if (v.catchT < 0.28 && !v.goalie) { const k = Math.sin((v.catchT / 0.28) * Math.PI); p.T = [p.T[0] - 0.04 * k, p.T[1] + 0.05 * k, p.T[2] - 0.16 * k]; p.D = [p.D[0], p.D[1], p.D[2] - 0.45 * k]; }
    if (v.hitT < 0.3) { const k = Math.sin((v.hitT / 0.3) * Math.PI); p.pitch += 0.12 * k; p.roll += 0.16 * k * (v.seed % 2 ? 1 : -1); }
    const t = v.t, s = v.style;
    switch (v.st) {
      case 'charge': { const k = smooth(v.charge / 0.45); p = lerpP(p, SHOT_WIND[s], k); p.T = [p.T[0], p.T[1], p.T[2] - 0.04 * clamp01(v.charge)]; if (v.charge > 1) p.T[1] += Math.sin(T * 38) * 0.006 * Math.min(1, v.charge - 1); break; }
      case 'shoot': p = curve(t, [[0, SHOT_WIND[s]], [0.075, SHOT_REL[s]], [0.17, SHOT_FOL[s]], [0.36, lerpP(SHOT_FOL[s], K.runoff, 0.5)]]); break;
      case 'dive': p = curve(t, [[0, SHOT_WIND[0]], [0.12, SHOT_REL[0]], [0.24, P([0, 0.42, 0.36], [0.1, 0.3, 0.95], 0.5, { pitch: 0.1 })]]); break;
      case 'pass': p = curve(t, [[0, lerpP(K.carry, SHOT_WIND[0], 0.55)], [0.07, P([-0.18, 0.42, 0.34], [-0.1, 0.72, 0.68], 0.54, { twist: 0 })], [0.17, P([-0.04, 0.24, 0.44], [0.08, 0.1, 0.98], 0.52, { twist: -0.4, pitch: 0.24 })], [0.32, K.ready]]); break;
      case 'fake': p = curve(t, [[0, p], [0.09, SHOT_WIND[0]], [0.17, lerpP(SHOT_WIND[0], SHOT_REL[0], 0.55)], [0.3, K.carry]]); break;
      case 'scoop': p = curve(t, [[0, P([-0.1, -0.34, 0.36], [0, -0.42, 0.9], 0.62, { pitch: 0.95, crouch: 0.3 })], [0.1, P([-0.1, -0.24, 0.44], [0, 0.02, 1], 0.62, { pitch: 0.85, crouch: 0.27 })], [0.26, K.carry]]); break;
      case 'dodge': { const k = t / v.dur; if (v.sub === 'split') p = lerpP(p, P([-0.3, 0.02, 0.24], [-0.4, 0.86, 0.1], 0.64, { crouch: 0.16, pitch: 0.34, roll: -0.24 * Math.sin(k * Math.PI), twist: 0.3 }), Math.sin(k * Math.PI)); else if (v.sub === 'roll') p = lerpP(p, { ...K.protect, crouch: 0.15 }, Math.sin(k * Math.PI)); else if (v.sub === 'face') p = curve(k, [[0, K.carry], [0.35, P([0.2, 0.34, 0.24], [0.45, 0.86, 0.1], 0.6, { twist: -0.6, crouch: 0.1 })], [0.7, P([0.1, 0.3, 0.26], [0.2, 0.92, 0.1], 0.62, { twist: -0.2, crouch: 0.08 })], [1, K.carry]]); else p = lerpP(p, { ...K.protect, twist: 0.6, pitch: 0.5, crouch: 0.15, F: [0.22, 0.12, 0.44] }, smooth(k * 5)); break; }
      case 'check': { const b = v.def ? K.defend : K.defFar; if (v.sub === 'poke') p = curve(t, [[0, b], [0.07, P([-0.14, 0.04, 0.28], [-0.04, 0.12, 0.99], 0.4, { pitch: 0.3, crouch: 0.14, wide: 0.1 })], [0.13, P([-0.02, 0.13, 0.62], [0, 0.06, 1], 0.36, { pitch: 0.46, twist: -0.3, crouch: 0.14, wide: 0.1 })], [0.22, P([-0.02, 0.13, 0.6], [0, 0.04, 1], 0.36, { pitch: 0.46, twist: -0.3, crouch: 0.14 })], [0.5, b]]); else if (v.sub === 'slap') p = curve(t, [[0, b], [0.11, P([-0.36, 0.34, 0.16], [-0.6, 0.78, 0.1], 0.56, { twist: 0.65 })], [0.2, P([0.02, 0.08, 0.5], [0.42, -0.02, 0.9], 0.54, { twist: -0.55, pitch: 0.36 })], [0.3, P([0.12, 0, 0.46], [0.75, -0.16, 0.62], 0.54, { twist: -0.7, pitch: 0.36 })], [0.72, b]]); else if (v.sub === 'lift') p = curve(t, [[0, P([-0.12, -0.22, 0.44], [0, -0.1, 1], 0.5, { pitch: 0.4, crouch: 0.2 })], [0.2, P([-0.1, 0.32, 0.46], [0, 0.6, 0.8], 0.5, { pitch: 0.1 })], [0.6, b]]); else if (v.sub === 'intercept') p = curve(t, [[0, b], [0.1, P([-0.16, 0.6, 0.3], [-0.05, 0.92, 0.38], 0.4, { pitch: -0.05, crouch: 0 })], [0.42, K.ready]]); else p = curve(t, [[0, b], [0.1, P([-0.24, 0.12, 0.2], [0.96, 0.16, 0.1], 0.72, { pitch: 0.3, crouch: 0.2, g: 0.52 })], [0.2, P([-0.24, 0.26, 0.48], [0.98, 0.12, 0.1], 0.72, { pitch: 0.5, crouch: 0.08, g: 0.52 })], [0.42, P([-0.24, 0.22, 0.42], [0.97, 0.16, 0.1], 0.72, { pitch: 0.4, crouch: 0.1, g: 0.52 })], [0.85, b]]); break; }
      case 'stumble': { const k = Math.sin(clamp01(t / v.dur) * Math.PI); p = lerpP(p, P([-0.36, 0.12, 0.2], [-0.7, 0.5, 0.4], 0.6, { pitch: 0.42, roll: (v.dx * -Math.sin(v.face) + v.dz * Math.cos(v.face)) * -0.4, crouch: 0.17, twist: 0.4, free: 1, F: [0.52, 0.2, 0.1 + Math.sin(T * 14) * 0.12], wide: 0.08 }), k); break; }
      case 'faceoff': p = P([-0.12, -0.36, 0.34], [-0.95, -0.12, 0.16], 0.72, { pitch: 1.02, crouch: 0.42, g: 0.34, wide: 0.12 }); if (v.sub === 'clamp') { p.D = [-0.9, -0.2, 0.42]; p.pitch = 1.2; p.spin = 1.2; } else if (v.sub === 'rake') { p.D = [-0.6, -0.2, 0.75]; p.twist = -0.4; p.T = [0.06, -0.36, 0.36]; } else if (v.sub === 'jump') { p.pitch = 0.7; p.D = [-0.7, 0, 0.7]; p.crouch = 0.28; } break;
      case 'down': p = P([-0.34, 0.22, 0.2], [-0.8, 0.3, 0.5], 0.6, { pitch: 0.1, free: 1, F: [0.45, 0.2, 0.2] }); break;
      case 'celebrate': { const w = Math.sin(T * 9); p = v.sub === '0' ? P([-0.28, 0.72, 0.08], [-0.15 + w * 0.12, 0.98, 0.1], 0.34, { free: 1, F: [0.3, 0.72 + w * 0.05, 0.1], pitch: -0.14 }) : v.sub === '1' ? P([-0.3, 0.3, 0.26], [-0.4, 0.86, 0.2], 0.5, { free: 1, F: [0.24, 0.4 + w * 0.24, 0.4], pitch: 0.12, crouch: 0.08 }) : P([-0.24, 0.62, 0.26], [0.96, 0.24, 0], 0.7, { g: 0.5, pitch: -0.08 }); break; }
      case 'sulk': p = lerpP(p, P([-0.24, -0.22, 0.14], [-0.3, -0.5, 0.8], 0.6, { pitch: 0.42, free: 1, F: [0.26, -0.34, 0.06] }), 0.9); break;
      case 'box': case 'idle': p = P([-0.26, -0.1, 0.14], [-0.1, 0.98, 0.1], 0.66, { free: 1, F: [0.29, -0.33 + Math.sin(T * 1.3) * 0.02, 0.06], pitch: 0.06, twist: Math.sin(T * 0.6) * 0.12 }); break;
      case 'cheer': { const w = Math.sin(T * 8 + v.seed); p = P([-0.28, 0.6 + w * 0.12, 0.12], [-0.1 + w * 0.2, 0.98, 0], 0.4, { free: 1, F: [0.3, 0.62 - w * 0.12, 0.12], pitch: -0.05 }); break; }
      case 'fan': { const q = v.sub, A = (T: V3, F: V3, o = {}) => P(T, [0, 1, 0], 0.4, { free: 1, F, ...o }); const e = Math.sin(v.seed * 3.1) * 0.04;
        p = q === 'sit0' ? A([-0.13, -0.3, 0.42], [0.14, -0.31, 0.4], { crouch: 0.52, pitch: 0.16 }) : q === 'sit1' ? A([-0.05, -0.2, 0.46], [0.06, -0.23, 0.46], { crouch: 0.52, pitch: 0.42, wide: 0.1 }) : q === 'sit2' ? A([-0.17, -0.31, 0.38], [0.05, 0.26, 0.3], { crouch: 0.52, pitch: 0.08, wide: 0.05 })
          : q === 'clap0' ? A([-0.13, 0.2, 0.4], [0.13, 0.22, 0.4], { pitch: 0.04 }) : q === 'clap1' ? A([-0.03, 0.2 + e, 0.4], [0.03, 0.22 + e, 0.41], { pitch: 0.06 }) : q === 'arms0' ? A([-0.36, 0.74 + e, 0.06], [0.36, 0.76, 0.06], { pitch: -0.1 }) : q === 'arms1' ? A([-0.2, 0.8, 0.1], [0.24, 0.8 + e, 0.1], { pitch: -0.06 }) : A([-0.27, -0.26, 0.16], [0.24, 0.8, 0.14], { pitch: -0.05, roll: 0.05 }); break; }
      case 'coach': { const w = Math.sin(T * 1.1 + v.seed); p = P([-0.24, -0.05, 0.2], [0, 1, 0], 0.4, { free: 1, F: w > 0.55 ? [0.18, 0.42, 0.46] : [0.24, 0.02, 0.24], twist: w * 0.2, pitch: 0.1 }); p.T = w < -0.4 ? [-0.2, 0.42, 0.34] : [-0.22, 0.0, 0.26]; break; }
      case 'ref': { const w = v.signal; p = P([-0.28, -0.34, 0.04 - cyc * 0.24 * run], [0, 1, 0], 0.4, { free: 1, F: [0.28, -0.34, 0.04 + cyc * 0.24 * run], pitch: 0.06 + 0.1 * run }); if (w === 'goal') { p.T = [-0.3, 0.72, 0.1]; p.F = [0.3, 0.72, 0.1]; } else if (w === 'point') { p.F = [0.18, 0.42, 0.52]; } else if (w === 'flag') { p.T = [-0.26, 0.76, 0.06]; } else if (w === 'whistle') p.T = [-0.05, 0.5, 0.22]; else if (w === 'hold') { p.T = [-0.05, 0.12, 0.3]; p.F = [0.02, 0.05, 0.34]; } else if (w === 'set') { p.T = [-0.18, -0.2, 0.3]; p.F = [0.18, -0.2, 0.3]; p.pitch = 0.5; p.crouch = 0.12; } break; }
    }
    if (!v.stick) p.free = 1; return p;
  }
  /** Goalie stick goes to the spot the simulation says it is at. */
  private reach(v: View, p: Pose) { const a = wrap(v.gf - v.face); const l = -v.gl, y = v.gy / (v.height / 1.96) - J.chest[1] + 0.12; const tx = l * Math.cos(a), tz = 0.42; const T: V3 = [clamp(tx * 0.55, -0.42, 0.3), clamp(y * 0.55 + 0.05, -0.42, 0.55), 0.38]; const D: V3 = [tx - T[0] + (Math.abs(tx) < 0.15 ? -0.05 : 0), y - T[1], tz - T[2] + 0.08]; const n = Math.hypot(...D) || 1; const k = clamp01(Math.max(Math.abs(v.gl) * 2.2, Math.abs(v.gy - 1.15) * 1.6)); p.T = [lerp(p.T[0], T[0], k), lerp(p.T[1], T[1], k), lerp(p.T[2], T[2], k)]; p.D = [lerp(p.D[0], D[0] / n, k), lerp(p.D[1], D[1] / n, k), lerp(p.D[2], D[2] / n, k)]; p.tp = lerp(p.tp, 0.66, k); p.roll = clamp(tx * 0.35, -0.35, 0.35) * -1 * k; p.crouch += y < -0.4 ? 0.2 * k : 0; p.pitch += y < -0.4 ? 0.35 * k : 0; p.wide += 0.08 * k; }

  update(v: View, dt: number, out: Float32Array, o: number, stickLen: number, headScale: number) {
    this.time += dt; const sp = Math.hypot(v.vx, v.vz), s = v.height / 1.96;
    if (!this.init || Math.hypot(v.x - this.lastX, v.z - this.lastZ) > 3) { this.init = true; this.face = v.face; const ca = Math.cos(v.face), sa = Math.sin(v.face); this.foot.forEach((f, i) => { const l = (i ? -1 : 1) * 0.15; f.x = v.x + sa * l; f.z = v.z - ca * l; f.sw = -1; f.y = 0; f.yaw = v.face; }); this.svx = v.vx; this.svz = v.vz; this.fall = 0; }
    this.lastX = v.x; this.lastZ = v.z;
    // Acceleration makes the body lean before the feet catch up.
    const ax = dt > 0 ? (v.vx - this.svx) / Math.max(dt, 1 / 120) : 0, az = dt > 0 ? (v.vz - this.svz) / Math.max(dt, 1 / 120) : 0; const ks = 1 - Math.exp(-14 * dt); this.svx += (v.vx - this.svx) * ks; this.svz += (v.vz - this.svz) * ks;
    this.face = v.face; const ca = Math.cos(v.face), sa = Math.sin(v.face); const lf = clamp((ax * ca + az * sa) * 0.004, -0.22, 0.22), lb = clamp((ax * sa - az * ca) * 0.004, -0.25, 0.25); const kl = 1 - Math.exp(-9 * dt); this.lean += (lf - this.lean) * kl; this.bank += (lb - this.bank) * kl;
    // Stride
    const spd = Math.hypot(this.svx, this.svz); const cad = spd < 0.35 ? 0 : lerp(1.15, 2.05, clamp01(spd / 8.2)), stance = lerp(0.62, 0.3, clamp01(spd / 7)); const old = this.phase; this.phase = (this.phase + cad * dt) % 1; this.step = Math.floor(this.phase * 2) !== Math.floor(old * 2) && spd > 1.5 ? 1 : 0;
    // Poses blend; quick actions blend quickly
    const tgt = this.pose(v); const fast = v.st === 'shoot' || v.st === 'pass' || v.st === 'check' || v.st === 'scoop' || v.st === 'dive' ? 42 : v.st === 'save' || v.goalie ? 30 : v.st === 'charge' || v.st === 'dodge' || v.st === 'fake' ? 24 : 12; const k = 1 - Math.exp(-fast * dt); const free = this.cur.free; this.cur = lerpP(this.cur, tgt, k); this.cur.free = lerp(free, tgt.free, 1 - Math.exp(-10 * dt)); const p = this.cur;
    const hs = v.hand >= 0 ? 1 : -1; // mirror for left-handers
    const isDown = v.st === 'down' || (v.st === 'dive' && v.t > 0.05); const fk = v.st === 'dive' ? 7 : 9; const up = v.st === 'down' && v.t > v.dur - 0.35; if (isDown && !up && this.fall < 0.05) { const b = v.st === 'dive' ? 0 : wrap(Math.atan2(v.dz, v.dx) - v.face); this.fdir = v.st === 'dive' ? 0 : b; } this.fall += ((isDown && !up ? 1 : 0) - this.fall) * (1 - Math.exp(-(up || !isDown ? 6 : fk) * dt));
    const mv = Math.atan2(this.svz, this.svx), rel = wrap(mv - v.face); // hips open toward the direction of travel
    const hipT = spd > 1.2 ? clamp(Math.abs(rel) > Math.PI / 2 ? wrap(rel + Math.PI) : rel, -0.85, 0.85) : 0; this.rollA += (hipT - this.rollA) * (1 - Math.exp(-10 * dt));
    let spinY = 0; if (v.st === 'dodge' && v.sub === 'roll') spinY = smooth(v.t / v.dur) * Math.PI * 2 * (v.hand > 0 ? 1 : -1); const jump = v.st === 'celebrate' && v.sub === '0' ? Math.abs(Math.sin(this.time * 5.5)) * 0.16 : v.st === 'cheer' ? Math.abs(Math.sin(this.time * 6 + v.seed)) * 0.1 : v.st === 'check' && v.sub === 'intercept' ? Math.sin(clamp01(v.t / 0.4) * Math.PI) * 0.22 : 0; this.hop += (jump - this.hop) * (1 - Math.exp(-20 * dt));
    const bob = spd > 0.5 ? (0.5 + 0.5 * Math.cos(this.phase * Math.PI * 4)) * 0.045 * clamp01(spd / 5) : 0; const crouch = p.crouch + clamp01(spd / 9) * 0.045 + 0.02;
    // Feet: planted feet do not move. A swinging foot aims for where the body will be.
    const F = this.foot, face = v.face + spinY * 0, wide = 0.115 + p.wide; const airborne = this.fall > 0.3 || this.hop > 0.05;
    for (let i = 0; i < 2; i++) {
      const f = F[i], sgn = i ? -1 : 1; const hx = v.x + sa * sgn * wide, hz = v.z - ca * sgn * wide; const ph = (this.phase + (i ? 0.5 : 0)) % 1;
      if (airborne) { f.sw = -1; f.x += (hx - f.x) * 0.3; f.z += (hz - f.z) * 0.3; f.y += (this.hop - f.y) * 0.4; f.ox = f.x; f.oz = f.z; f.yaw = v.face; continue; }
      if (cad > 0) {
        if (ph < stance) { if (f.sw >= 0) { f.sw = -1; } f.y += (0 - f.y) * (1 - Math.exp(-40 * dt)); const q = ph / stance; f.pitch += ((q > 0.55 ? (q - 0.55) * 1.7 * clamp01(spd / 4) : 0) - f.pitch) * (1 - Math.exp(-30 * dt)); const gap = Math.hypot(f.x - hx, f.z - hz); if (gap > 0.72) { const e = 0.72 / gap; f.x = hx + (f.x - hx) * e; f.z = hz + (f.z - hz) * e; } }
        else { if (f.sw < 0) { f.sw = 0; f.ox = f.x; f.oz = f.z; f.oy = f.y; } const q = (ph - stance) / (1 - stance); f.sw = q; const left = ((1 - q) * (1 - stance) + stance * 0.5) / cad; const tx = hx + this.svx * left, tz = hz + this.svz * left; const e = smooth(q); f.x = lerp(f.ox, tx, e); f.z = lerp(f.oz, tz, e); const h = lerp(0.07, 0.34, clamp01(spd / 8)) * (Math.cos(rel) > -0.2 ? 1 : 0.55); f.y = Math.sin(Math.min(1, q * 1.02) * Math.PI) * h * (1 - 0.35 * q); f.pitch = lerp(1.1 * clamp01(spd / 5), -0.25 * clamp01(spd / 5), smooth(q * 1.15)); const ya = spd > 1 ? v.face + this.rollA * 0.9 : v.face - sgn * 0.12; f.yaw += wrap(ya - f.yaw) * (1 - Math.exp(-18 * dt)); }
      } else { // standing: shuffle a foot only when it is out of place
        const ty = v.face - sgn * 0.16, gap = Math.hypot(f.x - hx, f.z - hz), other = F[1 - i]; f.pitch *= 0.8; if (f.sw < 0) { f.y *= 0.7; if ((gap > 0.13 || Math.abs(wrap(ty - f.yaw)) > 0.5) && (other.sw < 0 || other.sw >= 1)) { f.sw = 0; f.ox = f.x; f.oz = f.z; } } else { f.sw += dt / 0.2; const e = smooth(f.sw); f.x = lerp(f.ox, hx, e); f.z = lerp(f.oz, hz, e); f.y = Math.sin(clamp01(f.sw) * Math.PI) * 0.07; f.yaw += wrap(ty - f.yaw) * 0.3; if (f.sw >= 1) { f.sw = -1; f.y = 0; } }
      }
    }
    // Torso
    const yaw = Math.PI / 2 - v.face, sw = Math.cos(this.phase * Math.PI * 2) * 0.16 * clamp01(spd / 5); const pelvisY = (J.pelvis[1] - crouch - 0.012) * s - bob + this.hop; const qPel = new THREE.Quaternion().setFromAxisAngle(UP, yaw - this.rollA * 0.8 - spinY + sw + (hs > 0 ? 0.25 : -0.25) * p.twist * 0.4);
    const pitch = p.pitch + this.lean, roll = p.roll * hs + this.bank * 1.1; Q1.setFromAxisAngle(AX, pitch * 0.35); qPel.multiply(Q1); Q1.setFromAxisAngle(AZ, roll * 0.6); qPel.multiply(Q1); const pel = ta.set(v.x - ca * pitch * 0.06, pelvisY, v.z - sa * pitch * 0.06).clone();
    const qChest = new THREE.Quaternion().setFromAxisAngle(UP, yaw - spinY - p.twist * hs - sw * 0.8); Q1.setFromAxisAngle(AX, pitch); const qFrame = new THREE.Quaternion().setFromAxisAngle(UP, yaw - spinY).multiply(Q2.setFromAxisAngle(AX, pitch * 0.9)); { const inv = new THREE.Quaternion().setFromAxisAngle(UP, -p.twist * hs - sw * 0.8); qChest.copy(new THREE.Quaternion().setFromAxisAngle(UP, yaw - spinY)).multiply(Q1).multiply(inv); } Q1.setFromAxisAngle(AZ, roll); qChest.multiply(Q1); qFrame.multiply(Q1);
    if (this.fall > 0.01) { // tip the whole body over in the direction of the hit
      const f = smooth(this.fall) * 1.42, a = this.fdir + v.face; const axis = tb.set(Math.sin(a), 0, -Math.cos(a)).normalize(); axis.set(axis.x, 0, axis.z); const q = new THREE.Quaternion().setFromAxisAngle(axis, -f); qPel.premultiply(q); qChest.premultiply(q); qFrame.premultiply(q); pel.y = lerp(pel.y, 0.2 * s, smooth(this.fall)); }
    const chest = tb.set(0, (J.chest[1] - J.pelvis[1]) * s, (J.chest[2] - J.pelvis[2]) * s).applyQuaternion(qPel).add(pel).clone(); this.chest.copy(chest); const neck = tc.set(0, (J.neck[1] - J.chest[1]) * s, (J.neck[2] - J.chest[2]) * s).applyQuaternion(qChest).add(chest).clone();
    // Head follows the ball
    const lk = Math.atan2(v.lz - v.z, v.lx - v.x), far = Math.hypot(v.lz - v.z, v.lx - v.x); let ly = clamp(wrap(lk - v.face), -1.15, 1.15), lp = clamp(Math.atan2(v.ly - 1.8, Math.max(1, far)), -0.55, 0.5); if (v.st === 'sulk') { ly = 0; lp = -0.5; } this.look += (ly - this.look) * (1 - Math.exp(-9 * dt)); this.lookY += (lp - this.lookY) * (1 - Math.exp(-9 * dt)); const qHead = new THREE.Quaternion().setFromAxisAngle(UP, yaw - spinY - this.look).multiply(Q1.setFromAxisAngle(AX, -this.lookY + pitch * 0.18)); if (this.fall > 0.3) qHead.copy(qChest);
    const W = 1 + v.build * 0.12; this.put(out, o, B.pelvis, qPel, pel, J.pelvis, s, W); this.put(out, o, B.chest, qChest, chest, J.chest, s, W); this.put(out, o, B.head, qHead, neck, J.neck, s, 1);
    // Stick
    const T = td.set(p.T[0] * hs, p.T[1], p.T[2]).multiplyScalar(s).applyQuaternion(qFrame).add(chest).clone(), D = te.set(p.D[0] * hs, p.D[1], p.D[2]).normalize().applyQuaternion(qFrame).normalize().clone(); const shaft = stickLen, tp = p.tp * (stickLen > 1.3 ? (v.def ? 1.45 : 1.65) : 1); const butt = tf.copy(T).addScaledVector(D, -tp).clone();
    if (butt.y < 0.04) { butt.y = 0.04; D.copy(T).sub(butt).normalize(); } const tip = tg.copy(butt).addScaledVector(D, shaft + 0.2); if (tip.y < 0.06) { D.y += (0.06 - tip.y) / shaft; D.normalize(); }
    const fw = th.set(ca, 0, sa).applyAxisAngle(D, (p.spin + (v.st === 'faceoff' ? 1.5 : 0)) * hs); fw.addScaledVector(D, -fw.dot(D)); if (fw.lengthSq() < 0.02) fw.set(0, 1, 0).addScaledVector(D, -D.y); fw.normalize(); const sx = new THREE.Vector3().crossVectors(D, fw);
    if (v.stick) { this.basis(out, o, B.shaft, sx, D, fw, butt, 0, 1, shaft, 1); const hp = new THREE.Vector3().copy(butt).addScaledVector(D, shaft); this.basis(out, o, B.shead, sx, D, fw, hp, 0, headScale, headScale === 1 ? 1 : 1.2, 1); this.head.copy(hp).addScaledVector(D, 0.2 * (headScale > 1 ? 1.2 : 1)).addScaledVector(fw, -0.03); this.headDir.copy(D); } else { this.zero(out, o, B.shaft); this.zero(out, o, B.shead); this.head.copy(T); }
    // Arms: the hand nearer the head is the dominant one
    for (const side of [1, -1]) { const L = side > 0, dom = side === -hs; const sh = new THREE.Vector3(J.shoulder[0] * side * W, J.shoulder[1] - J.chest[1], J.shoulder[2] - J.chest[2]).multiplyScalar(s).applyQuaternion(qChest).add(chest); const hand = new THREE.Vector3(); if (dom) hand.copy(T); else { const g = Math.min(p.g, tp - 0.04) * (stickLen > 1.3 ? 1.35 : 1); hand.copy(T).addScaledVector(D, -g); if (p.free > 0.01) { const fr = new THREE.Vector3(p.F[0] * hs, p.F[1], p.F[2]).multiplyScalar(s).applyQuaternion(qFrame).add(chest); hand.lerp(fr, smooth(p.free)); } }
      const pole = new THREE.Vector3(side * 0.75, -0.75, -0.45).applyQuaternion(qFrame); this.limb(out, o, L ? B.uaL : B.uaR, L ? B.faL : B.faR, sh, hand, LEN.uArm * s, (LEN.fArm + 0.083) * s, pole, qFrame, side * J.shoulder[0], J.shoulder[1], J.elbow[1], s, W, L ? B.haL : B.haR, dom || p.free < 0.5 ? D : null); }
    // Legs
    for (let i = 0; i < 2; i++) { const L = i === 0, sg = L ? 1 : -1, f = F[i]; hipP.set(J.hip[0] * sg, J.hip[1] - J.pelvis[1], J.hip[2] - J.pelvis[2]).multiplyScalar(s).applyQuaternion(qPel).add(pel); const fy = Math.PI / 2 - f.yaw; const qf = new THREE.Quaternion().setFromAxisAngle(UP, fy).multiply(Q1.setFromAxisAngle(AX, f.pitch)); if (this.fall > 0.05) { ankP.set(J.hip[0] * sg * 1.3, -0.78 + (L ? 0.1 : 0), L ? 0.05 : -0.12).multiplyScalar(s).applyQuaternion(qPel).add(pel); ankP.y = Math.max(0.08, ankP.y); qf.slerp(qPel, this.fall); } else { // roll off the toe
          ankP.set(0, (J.ankle[1]) * s, -0.14 * s * 0).applyQuaternion(qf); const lift = Math.max(0, Math.sin(f.pitch)) * 0.15 * s; ankP.set(f.x, f.y + J.ankle[1] * s + lift, f.z); if (v.st === 'fan' && v.sub[0] === 's') { ankP.x += ca * 0.4; ankP.z += sa * 0.4; } }
      const dv = kneeP.copy(ankP).sub(hipP), len = dv.length(), mx = (LEN.thigh + LEN.shin) * s * 0.998; if (len > mx) { if (this.fall < 0.05) { const need = Math.sqrt(Math.max(0, mx * mx - (dv.x * dv.x + dv.z * dv.z))); const y = hipP.y - need; if (y > ankP.y) { ankP.y = Math.min(y, ankP.y + 0.24); const e = Math.asin(clamp((ankP.y - J.ankle[1] * s - f.y) / (0.15 * s), 0, 0.95)); qf.setFromAxisAngle(UP, fy).multiply(Q1.setFromAxisAngle(AX, Math.max(f.pitch, e))); } } }
      const pole = new THREE.Vector3(sg * 0.12, 0.1, 1).applyAxisAngle(UP, Math.PI / 2 - (v.face + this.rollA * 0.7 - spinY)); if (this.fall > 0.2) pole.applyQuaternion(Q2.identity()).set(sg * 0.4, 0.8, 0.4); this.limb(out, o, L ? B.thL : B.thR, L ? B.shL : B.shR, hipP.clone(), ankP.clone(), LEN.thigh * s, LEN.shin * s, pole, null, J.hip[0] * sg, J.hip[1], J.knee[1], s, W); this.put(out, o, L ? B.ftL : B.ftR, qf, this.end, [J.ankle[0] * sg, J.ankle[1], 0], s, 1); }
  }
  end = new THREE.Vector3();

  /** Two-bone IK. Writes both segments and leaves the reached end point in `end`. */
  private limb(out: Float32Array, o: number, b0: number, b1: number, a: THREE.Vector3, t: THREE.Vector3, l0: number, l1: number, pole: THREE.Vector3, q: THREE.Quaternion | null, bx: number, by0: number, by1: number, s: number, w: number, hand = -1, grip: THREE.Vector3 | null = null) {
    const d = new THREE.Vector3().copy(t).sub(a); let L = d.length(); const mx = (l0 + l1) * 0.998, mn = Math.abs(l0 - l1) + 0.02; if (L < 1e-4) { d.set(0, -1, 0); L = 1; } d.divideScalar(L); L = clamp(L, mn, mx); const c = clamp((l0 * l0 + L * L - l1 * l1) / (2 * l0 * L), -1, 1), h = Math.sqrt(1 - c * c) * l0; const n = pole.clone().addScaledVector(d, -pole.dot(d)); if (n.lengthSq() < 1e-6) n.set(0, 0, 1); n.normalize(); const mid = a.clone().addScaledVector(d, c * l0).addScaledVector(n, h); const e = a.clone().addScaledVector(d, L); this.end.copy(e);
    const seg = (b: number, p0: THREE.Vector3, p1: THREE.Vector3, y: number) => { const Y = p0.clone().sub(p1).normalize(); const Z = q ? n.clone().negate() : n.clone(); Z.addScaledVector(Y, -Z.dot(Y)); if (Z.lengthSq() < 1e-6) Z.set(0, 0, 1); Z.normalize(); const X = new THREE.Vector3().crossVectors(Y, Z); this.basis(out, o, b, X, Y, Z, p0, y, s * w, s, s * w, bx); return [X, Y, Z]; };
    seg(b0, a, mid, by0); const S = seg(b1, mid, e, by1); if (hand >= 0) { let Y = S[1], Z = S[2], X = S[0]; if (grip) { // curl the glove around the shaft
        X = grip.clone().multiplyScalar(bx > 0 ? -1 : 1); X.addScaledVector(Y, -X.dot(Y) * 0.55).normalize(); Z = new THREE.Vector3().crossVectors(X, Y).normalize(); Y = new THREE.Vector3().crossVectors(Z, X).normalize(); } const wr = grip ? e.clone().addScaledVector(Y, 0.083 * s).addScaledVector(Z, 0.01 * s) : e.clone().addScaledVector(S[1], 0.083 * s); this.basis(out, o, hand, X, Y, Z, wr, J.wrist[1], s, s, s, bx); }
  }
  private put(out: Float32Array, o: number, b: number, q: THREE.Quaternion, p: THREE.Vector3, bind: readonly number[], s: number, w: number) { m.makeRotationFromQuaternion(q); const e = m.elements, i = o + b * 12; const sx = s * w, sz = s * w; for (let r = 0; r < 3; r++) { const X = e[r] * sx, Y = e[4 + r] * s, Z = e[8 + r] * sz, k = i + r * 4; out[k] = X; out[k + 1] = Y; out[k + 2] = Z; out[k + 3] = (r === 0 ? p.x : r === 1 ? p.y : p.z) - X * bind[0] - Y * bind[1] - Z * bind[2]; } }
  private basis(out: Float32Array, o: number, b: number, X: THREE.Vector3, Y: THREE.Vector3, Z: THREE.Vector3, p: THREE.Vector3, by: number, sx: number, sy: number, sz: number, bx = 0) { const i = o + b * 12; const x = [X.x, X.y, X.z], y = [Y.x, Y.y, Y.z], z = [Z.x, Z.y, Z.z], q = [p.x, p.y, p.z]; for (let r = 0; r < 3; r++) { const k = i + r * 4; out[k] = x[r] * sx; out[k + 1] = y[r] * sy; out[k + 2] = z[r] * sz; out[k + 3] = q[r] - out[k] * bx - out[k + 1] * by; } }
  private zero(out: Float32Array, o: number, b: number) { out.fill(0, o + b * 12, o + b * 12 + 12); }
}
void NB; void tg;
