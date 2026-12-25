import * as THREE from 'three';
import type { Surface, Terrain } from './sim';
import { clamp, lerp, smooth, url, U } from './shared';
export const KERB = .12;
export interface Deck { name: string; a: number[]; b: number[]; w: number; ha: number; hb: number; hump: number }
export interface MapIndex { half: number; chunk: number; grid: number; water: number; names: string[]; chunks: number[][]; decks: Deck[]; credit: string; date: string }
export interface Ramp { x: number; z: number; yaw: number; len: number; w: number; h: number; y?: number }
async function pixels(name: string) { const i = new Image(); i.src = url('map/' + name); await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' })!; x.drawImage(i, 0, 0); return { d: x.getImageData(0, 0, i.width, i.height).data, n: i.width }; }
/** Real ground heights, kerbs, bridge decks and grip. The shader reads the same mask, so what you see is what you feel. */
export class Ground implements Terrain {
  tex!: THREE.DataTexture; n = 0; private D!: Uint8Array; private T!: Int16Array; private gn = 0; ramps: Ramp[] = []; half: number;
  /** rider's current height: decides whether you're on a bridge or underneath it */
  refY = 1e3;
  constructor(public ix: MapIndex) { this.half = ix.half; }
  async load() {
    const [m, i, h] = await Promise.all([pixels('mask.png'), pixels('ice.png'), fetch(url('map/height.bin')).then(r => r.arrayBuffer())]); this.T = new Int16Array(h); this.gn = Math.round(Math.sqrt(this.T.length)); const n = this.n = m.n; const D = this.D = new Uint8Array(n * n * 4);
    for (let k = 0; k < n * n; k++) { D[k * 4] = m.d[k * 4]; D[k * 4 + 1] = m.d[k * 4 + 1]; D[k * 4 + 2] = m.d[k * 4 + 2]; D[k * 4 + 3] = i.d[k * 4]; }
    const t = this.tex = new THREE.DataTexture(D, n, n, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  }
  base(x: number, z: number) { const g = this.ix.grid, n = this.gn, u = clamp((x + this.half) / g, 0, n - 1.001), v = clamp((z + this.half) / g, 0, n - 1.001), i = u | 0, j = v | 0, f = u - i, h = v - j, T = this.T, k = j * n + i; return ((T[k] * (1 - f) + T[k + 1] * f) * (1 - h) + (T[k + n] * (1 - f) + T[k + n + 1] * f) * h) / 100; }
  /** height of a bridge deck here, or null */
  deck(x: number, z: number, pad = 0): number | null { for (const d of this.ix.decks) { const ux = d.b[0] - d.a[0], uz = d.b[1] - d.a[1], L = Math.hypot(ux, uz), px = x - d.a[0], pz = z - d.a[1], t = (px * ux + pz * uz) / L, w = Math.abs(px * uz - pz * ux) / L; if (w <= d.w / 2 + pad && t >= -pad && t <= L + pad) return this.profile(d, clamp(t / L, 0, 1)); } return null; }
  profile(d: Deck, k: number) { return lerp(d.ha, d.hb, d === this.ix.decks[1] ? smooth(k, 0, .86) : k) + d.hump * 4 * k * (1 - k); }
  water(x: number, z: number) { const n = this.n, i = clamp(x + this.half | 0, 0, n - 1), j = clamp(z + this.half | 0, 0, n - 1); return this.D[(j * n + i) * 4 + 3] > 240; }
  private s4 = [0, 0, 0, 0];
  sample(x: number, z: number) { const n = this.n, u = clamp(x + this.half - .5, 0, n - 1.01), v = clamp(z + this.half - .5, 0, n - 1.01), i = u | 0, j = v | 0, f = u - i, g = v - j, D = this.D, k = (j * n + i) * 4, o = this.s4; for (let c = 0; c < 4; c++) o[c] = (D[k + c] * (1 - f) + D[k + 4 + c] * f) * (1 - g) + (D[k + n * 4 + c] * (1 - f) + D[k + n * 4 + 4 + c] * f) * g; o[0] = (o[0] - 128) / 12; o[1] = (o[1] - 128) / 12; o[2] /= 255; o[3] = o[3] > 210 ? 0 : o[3] / 200; return o; }
  height = (x: number, z: number) => {
    const dk = this.deck(x, z), wet = this.water(x, z); let h: number; if (dk !== null && (wet || this.refY > dk - 1.7)) h = dk; else if (wet) return this.ix.water - 1.4; else h = this.base(x, z);
    h += KERB * (1 - smooth(this.sample(x, z)[0], -.12, .12)); for (const q of this.ramps) { const r = rampH(q, x, z); if (r > 0) h += r; } return h; };
  private out: Surface = { grip: 1, drag: 0, ice: 0, snow: 0, wet: 0 };
  surface = (x: number, z: number) => {
    const m = this.sample(x, z), o = this.out, d = m[0], b = m[2]; const nz = noise(x, z, .35); let sn: number, wt: number; const park = m[1] > 0;
    if (d > 0) { const l = d % 3.25, rut = clamp(Math.min(Math.abs(l - .85), Math.abs(l - 2.4)) / .5, 0, 1); sn = lerp(.55, .06, b) + rut * lerp(.36, .15, b) * (.6 + nz) + (1 - smooth(d, .2, 1.3)) * .4; wt = (.85 - rut * .3) * lerp(.3, 1, b); } else if (park) { sn = .95; wt = 0; } else { sn = .36 + nz * .3 + smooth(d, -1, 0) * .25; wt = .15; }
    o.snow = clamp(sn, 0, 1) * (.35 + .65 * U.uSnow.value); o.wet = clamp(wt, 0, 1); o.ice = smooth(m[3], .3, .65); let g = .98 - o.wet * .16 - smooth(o.snow, .1, .55) * .38 - (park ? .05 : 0); g = g * (1 - o.ice) + .19 * o.ice; o.grip = clamp(g, .16, 1); o.drag = smooth(o.snow, .3, 1) * (park ? .9 : .45); return o; };
}
export const noise = (x: number, z: number, f: number) => .5 + .25 * (Math.sin(x * f + Math.sin(z * f * .7) * 1.7) + Math.sin(z * f * 1.3 + Math.sin(x * f * .6) * 2.1));
export function rampH(q: Ramp, x: number, z: number) { const dx = x - q.x, dz = z - q.z; if (dx * dx + dz * dz > 100) return 0; const s = Math.sin(q.yaw), c = Math.cos(q.yaw), l = dx * s + dz * c, w = Math.abs(dx * c - dz * s); if (l < 0 || l > q.len || w > q.w / 2) return 0; return q.h * Math.pow(l / q.len, 1.35); }
