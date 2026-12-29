// Snapshots of the sim, for instant replays and for racing your best run.
import { Vector3 as V, Quaternion as Q } from '../lib/three.module.min.js';
import { lerp } from './util.js';
const MODES = ['ground', 'air', 'rail', 'crash', 'buried'], VEC = ['p', 'v', 'd'], QUA = ['q', 'B'];
const SOFT = ['airT', 'tland', 'sv', 'fv', 'lean', 'skid', 'charge', 'imp', 'safeT', 'tuck', 'brake', 'crashT', 'railYaw', 'press', 'railOff', 'blunt', 'bv', 'grabT', 'flow', 'sigT'], HARD = ['mode', 'grab', 'sw', 'takeSw', 'bEnd', 'butter', 'railSw', 'sigK'];
export const F = 9 + 8 + SOFT.length + HARD.length;
const SCALE = new Float32Array(F).fill(100); SCALE.set([80, 25, 11]); SCALE.fill(30000, 9, 17); const qa = new Q(), qb = new Q();

export class Tape {
  constructor(hz, secs) { this.hz = hz; this.a = new Float32Array(Math.ceil(hz * secs) * F); this.clear(); }
  clear() { this.n = 0; }
  get length() { return this.n / this.hz; }
  rec(s) { while (this.n <= s.t * this.hz && (this.n + 1) * F <= this.a.length) this.put(s); }
  put(s) { const a = this.a; let i = this.n++ * F; for (const k of VEC) { a[i++] = s[k].x; a[i++] = s[k].y; a[i++] = s[k].z; } for (const k of QUA) { a[i++] = s[k].x; a[i++] = s[k].y; a[i++] = s[k].z; a[i++] = s[k].w; } for (const k of SOFT) a[i++] = s[k] || 0; a[i++] = MODES.indexOf(s.mode); for (const k of HARD.slice(1)) a[i++] = s[k] || 0; }
  read(t, o) { // fills a stand-in sim
    const a = this.a, x = Math.max(0, Math.min(this.n - 1.001, t * this.hz)), k = Math.floor(x), f = x - k; let i = k * F, j = i + F; o.t = t;
    for (const n of VEC) { o[n].set(lerp(a[i], a[j], f), lerp(a[i + 1], a[j + 1], f), lerp(a[i + 2], a[j + 2], f)); i += 3; j += 3; }
    for (const n of QUA) { qa.set(a[i], a[i + 1], a[i + 2], a[i + 3]); qb.set(a[j], a[j + 1], a[j + 2], a[j + 3]); o[n].copy(qa.normalize()).slerp(qb.normalize(), f); i += 4; j += 4; }
    for (const n of SOFT) o[n] = lerp(a[i++], a[j++], f); const h = f < 0.5 ? i : j; HARD.forEach((n, m) => o[n] = a[h + m]); o.mode = MODES[o.mode] || 'ground'; return o;
  }
  pack() { const b = new Int16Array(this.n * F); for (let i = 0; i < b.length; i++) b[i] = Math.max(-32767, Math.min(32767, Math.round(this.a[i] * SCALE[i % F]))); const u = new Uint8Array(b.buffer); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }
  static unpack(str, hz) { const s = atob(str), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); const b = new Int16Array(u.buffer), t = new Tape(hz, 0); t.a = new Float32Array(b.length); for (let i = 0; i < b.length; i++) t.a[i] = b[i] / SCALE[i % F]; t.n = b.length / F; return t; }
}
export function standIn(real) { const o = Object.create(real); for (const k of VEC) o[k] = new V(); for (const k of QUA) o[k] = new Q(); Object.assign(o, { aval: null, combo: [], grabs: {}, slid: {}, input: { x: 0, y: 0, hold: false, gx: 0, gy: 0 }, butter: 0 }); return o; }
