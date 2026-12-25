// Draws every body in the scene with one instanced mesh. Bones and colours live in a texture row per figure.
import * as THREE from 'three';
import type { Person, TeamDef } from '../data/teams';
import { Animator, type View } from './anim';
import { NB, NP, PAL, TEX_W, bodyMaterial, buildBody, digitTexture, type BodyMat } from './body';

export type Palette = string[]; // indexed by PAL
const SKIN = ['#f1c7a3', '#e0a87e', '#c68a5e', '#a06a42', '#7a4c2e', '#5a3622'];
const lum = (h: string) => { const c = new THREE.Color(h).convertLinearToSRGB(); return 0.3 * c.r + 0.59 * c.g + 0.11 * c.b; };
const mix = (a: string, b: string, k: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();

export interface Kit { jersey: string; trim: string; shorts: string; stripe: string; helmet: string; helmet2: string; num: string; out: string; glove: string; sock: string; shaft: string; plastic: string; ui: string; uiInk: string }
/** Home wears its colour. Visitors wear white, or their dark kit if the home side is the pale one. */
export function kits(h: TeamDef, a: TeamDef, safe = false): [Kit, Kit] {
  const mk = (t: TeamDef, jersey: string, trim: string, accent: string): Kit => {
    const light = lum(jersey) > 0.55, num = light ? (lum(t.c1) < 0.5 ? t.c1 : lum(t.c2) < 0.5 ? t.c2 : '#17171c') : lum(t.c2) > 0.5 ? t.c2 : '#ffffff'; const ui = lum(t.c1) > 0.86 ? t.c2 : t.c1;
    return { jersey, trim, shorts: light ? (lum(accent) < 0.6 ? accent : jersey) : mix(jersey, '#000000', 0.25), stripe: trim, helmet: t.helmet, helmet2: lum(t.helmet) > 0.5 ? (lum(t.c1) < 0.6 ? t.c1 : t.c3) : t.c2, num, out: light ? '#ffffff' : lum(num) > 0.5 ? '#101014' : '#ffffff', glove: lum(jersey) > 0.7 ? accent : trim, sock: light ? jersey : trim, shaft: '#2a2c33', plastic: '#f4f4ef', ui, uiInk: lum(ui) > 0.55 ? '#14161c' : '#ffffff' };
  };
  if (safe) { const A = { ...h, c1: '#123a8c', c2: '#ffffff', c3: '#8fb8ff', helmet: '#123a8c' }, C = { ...a, c1: '#f2b705', c2: '#1a1a1a', c3: '#ffffff', helmet: '#fff3c4' }; return [mk(A, A.c1, '#8fb8ff', A.c1), mk(C, C.c1, '#1a1a1a', '#1a1a1a')]; }
  const homeLight = lum(h.c1) > 0.72; const H = mk(h, h.c1, h.c2, h.c1 === '#ffffff' ? h.c2 : h.c1);
  let V: Kit; if (homeLight) { const dark = lum(a.c1) < 0.55 ? a.c1 : lum(a.c2) < 0.55 ? a.c2 : a.c3; V = mk(a, dark, dark === a.c1 ? a.c2 : a.c1, dark); } else { const ac = lum(a.c1) < 0.62 ? a.c1 : lum(a.c2) < 0.62 ? a.c2 : a.c3; V = mk(a, '#f6f6f2', a.c1 === '#ffffff' ? a.c2 : a.c1, ac); }
  // Broadcast colours must differ too.
  const d = new THREE.Color(H.ui), e = new THREE.Color(V.ui); if (Math.hypot(d.r - e.r, d.g - e.g, d.b - e.b) < 0.22) { V.ui = lum(a.c2) > 0.86 ? a.c3 : a.c2; V.uiInk = lum(V.ui) > 0.55 ? '#14161c' : '#ffffff'; }
  return [H, V];
}
export function playerPalette(k: Kit, p: Person): Palette {
  const o: string[] = []; o[PAL.jersey] = k.jersey; o[PAL.trim] = k.trim; o[PAL.shorts] = k.shorts; o[PAL.stripe] = k.stripe; o[PAL.helmet] = k.helmet; o[PAL.helmet2] = k.helmet2; o[PAL.mask] = lum(k.helmet) > 0.5 ? '#3a3d45' : '#d8dade'; o[PAL.glove] = k.glove; o[PAL.glove2] = lum(k.glove) > 0.5 ? '#2c2e35' : '#f0f0ea'; o[PAL.skin] = SKIN[p.skin]; o[PAL.sock] = k.sock; o[PAL.shoe] = p.num % 3 ? '#f2f2f2' : '#1c1d22'; o[PAL.shaft] = p.num % 2 ? '#2a2c33' : '#9aa0aa'; o[PAL.plastic] = p.num % 4 === 1 ? k.trim : '#f4f4ef'; o[PAL.net] = p.num % 5 === 2 ? '#2b2b30' : '#f7f4e8'; o[PAL.dark] = '#17181c'; o[PAL.num] = k.num; o[PAL.numOut] = k.out; return o;
}
export function refPalette(skin: number): Palette { const o: string[] = new Array(NP).fill('#17181c'); o[PAL.jersey] = '#f2f2f2'; o[PAL.trim] = '#17181c'; o[PAL.shorts] = '#17181c'; o[PAL.stripe] = '#17181c'; o[PAL.helmet] = '#f5f5f5'; o[PAL.helmet2] = '#f5f5f5'; o[PAL.mask] = SKIN[skin]; o[PAL.glove] = SKIN[skin]; o[PAL.glove2] = SKIN[skin]; o[PAL.skin] = SKIN[skin]; o[PAL.shoe] = '#0d0d0f'; return o; }
export function coachPalette(k: Kit, skin: number, dark: boolean): Palette { const o: string[] = new Array(NP).fill('#23252c'); o[PAL.jersey] = dark ? k.ui : '#23252c'; o[PAL.trim] = k.ui; o[PAL.shorts] = '#c7b48c'; o[PAL.stripe] = '#c7b48c'; o[PAL.helmet] = k.ui; o[PAL.helmet2] = k.ui; o[PAL.mask] = SKIN[skin]; o[PAL.glove] = SKIN[skin]; o[PAL.glove2] = o[PAL.jersey]; o[PAL.skin] = SKIN[skin]; o[PAL.sock] = '#c7b48c'; o[PAL.shoe] = '#3a2d22'; return o; }

export class Figures {
  data: Float32Array; tex: THREE.DataTexture; mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; mats: BodyMat; anims: Animator[] = []; max: number; n = 0; tris: number;
  constructor(max: number, detail: number) {
    this.max = max; this.data = new Float32Array(TEX_W * max * 4); this.tex = new THREE.DataTexture(this.data, TEX_W, max, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true; this.geo = buildBody(detail); const id = new Float32Array(max); for (let i = 0; i < max; i++) { id[i] = i; this.anims.push(new Animator()); } this.geo.setAttribute('aInst', new THREE.InstancedBufferAttribute(id, 1)); this.geo.instanceCount = 0; this.mats = bodyMaterial(this.tex, digitTexture());
    this.mesh = new THREE.Mesh(this.geo, this.mats.mat); this.mesh.customDepthMaterial = this.mats.depth; this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.tris = this.geo.index!.count / 3;
  }
  private col = new THREE.Color();
  palette(i: number, p: Palette, num: number, kind = 0) { const b = (i * TEX_W + NB * 3) * 4; for (let k = 0; k < NP; k++) { this.col.set(p[k] ?? '#888888'); this.data[b + k * 4] = this.col.r; this.data[b + k * 4 + 1] = this.col.g; this.data[b + k * 4 + 2] = this.col.b; this.data[b + k * 4 + 3] = 1; } const m = b + NP * 4; this.data[m] = num; this.data[m + 1] = kind; this.data[m + 2] = 0; this.data[m + 3] = 0; }
  glow(i: number, v: number) { this.data[(i * TEX_W + NB * 3 + NP) * 4 + 2] = v; }
  update(i: number, v: View, dt: number, stick = 1.0, head = 1) { this.anims[i].update(v, dt, this.data, i * TEX_W * 4, stick, head); }
  hide(i: number) { this.data.fill(0, i * TEX_W * 4, i * TEX_W * 4 + NB * 12); }
  commit(n: number) { this.n = n; this.geo.instanceCount = n; this.tex.needsUpdate = true; }
}
export const baseView = (): View => ({ x: 0, z: 0, face: 0, vx: 0, vz: 0, st: 'free', t: 0, dur: 0, sub: '', hand: 1, charge: 0, style: 0, guard: false, has: false, sprint: false, goalie: false, pole: false, def: false, lx: 10, ly: 1.5, lz: 0, hitT: 9, catchT: 9, scoopT: 9, gl: 0, gy: 1.15, gf: 0, dx: 1, dz: 0, incoming: 0, height: 1.96, build: 0, seed: 0, stick: true, signal: '', ballNear: false, tired: 0, released: false });
export const lumOf = lum;
