// Draws every body in the scene with one instanced mesh. Bones and colours live in a texture row per figure.
import * as THREE from 'three';
import { hash } from '../core/math';
import type { Person, TeamDef } from '../data/teams';
import { Animator, type View } from './anim';
import { NAME_ROWS, NB, NP, PAL, TEX_W, bodyMaterial, buildBody, digitTexture, type BodyMat } from './body';
import { drawCrest } from './crests';
import { noise } from './field';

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
  const d = new THREE.Color(H.ui).convertLinearToSRGB(), e = new THREE.Color(V.ui).convertLinearToSRGB(); if (Math.hypot(d.r - e.r, d.g - e.g, d.b - e.b) < 0.32) { V.ui = lum(a.c2) > 0.86 ? a.c3 : a.c2; V.uiInk = lum(V.ui) > 0.55 ? '#14161c' : '#ffffff'; }
  return [H, V];
}
const HAIR = ['#17120f', '#2a1c14', '#4a2f1c', '#7d5230', '#b98d4f', '#8a3f1e'];
export function playerPalette(k: Kit, p: Person): Palette {
  const o: string[] = [], n = p.num, sk = SKIN[p.skin]; o[PAL.jersey] = k.jersey; o[PAL.trim] = k.trim; o[PAL.shorts] = k.shorts; o[PAL.stripe] = k.stripe; o[PAL.helmet] = k.helmet; o[PAL.helmet2] = k.helmet2; o[PAL.mask] = lum(k.helmet) > 0.5 ? '#3a3d45' : '#cfd3d8'; o[PAL.glove] = k.glove; o[PAL.glove2] = lum(k.glove) > 0.5 ? '#26282e' : '#ececE6'; o[PAL.skin] = sk; o[PAL.sock] = k.sock; o[PAL.shoe] = n % 3 ? '#f2f2f2' : '#1c1d22'; o[PAL.shaft] = n % 2 ? '#3a3d45' : '#b4bac2'; o[PAL.plastic] = n % 4 === 1 ? k.trim : '#f4f4ef'; o[PAL.net] = n % 5 === 2 ? '#2b2b30' : '#f7f4e8'; o[PAL.dark] = '#17181c'; o[PAL.num] = k.num; o[PAL.numOut] = k.out;
  // Habits of dress: compression sleeves, tights, elbow pads in white or black.
  o[PAL.arm] = n % 7 === 3 ? '#f0f0ec' : n % 7 === 5 ? '#1a1b20' : sk; o[PAL.leg] = n % 9 === 4 ? '#1a1b20' : sk; o[PAL.hair] = HAIR[p.skin > 2 ? n % 2 : n % 6]; o[PAL.pad] = n % 3 === 1 ? '#f0f0ec' : '#212329'; return o;
}
export function refPalette(skin: number): Palette { const o: string[] = new Array(NP).fill('#17181c'); o[PAL.jersey] = '#f2f2f2'; for (const k of [PAL.skin, PAL.arm]) o[k] = SKIN[skin]; o[PAL.helmet] = '#f5f5f5'; o[PAL.shoe] = '#101114'; o[PAL.hair] = HAIR[skin % 2]; return o; }
export function coachPalette(k: Kit, skin: number, dark: boolean): Palette { const o: string[] = new Array(NP).fill('#23252c'); o[PAL.jersey] = dark ? k.ui : '#eceae4'; o[PAL.trim] = dark ? '#f4f4f0' : k.ui; o[PAL.shorts] = dark ? '#b9a47c' : '#2b2e36'; o[PAL.stripe] = k.ui; o[PAL.helmet] = k.ui; for (const q of [PAL.skin, PAL.arm]) o[q] = SKIN[skin]; o[PAL.shoe] = '#e8e8e4'; o[PAL.hair] = HAIR[skin % 3]; return o; }

const GEO = new Map<string, THREE.InstancedBufferGeometry>();
/** Sculpting is done once per page and shared by every match. */
export function bodyGeo(lod: number, staff: boolean) { const k = lod + (staff ? 's' : 'p'); let g = GEO.get(k); if (!g) GEO.set(k, (g = buildBody(lod, staff))); return g; }

export class Figures {
  data: Float32Array; tex: THREE.DataTexture; group = new THREE.Group(); mats: BodyMat; anims: Animator[] = []; max: number; n = 0;
  private sets: { mesh: THREE.Mesh; ids: THREE.InstancedBufferAttribute; geo: THREE.InstancedBufferGeometry; tris: number }[] = []; private staff: boolean[] = []; private hid: boolean[] = []; X: Float32Array; Z: Float32Array; private sway: { x: number; z: number; vx: number; vz: number; lx: number; lz: number }[] = []; private crest: THREE.CanvasTexture; private names: THREE.CanvasTexture; private t = 0; lodBias = 1; shadowLod: number; tris = 0;
  /** best: finest level allowed (0 close-up, 1 normal, 2 economy). */
  constructor(max: number, home: TeamDef, away: TeamDef, public best = 0) {
    this.max = max; this.data = new Float32Array(TEX_W * max * 4); this.tex = new THREE.DataTexture(this.data, TEX_W, max, THREE.RGBAFormat, THREE.FloatType); this.X = new Float32Array(max); this.Z = new Float32Array(max);
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d')!; drawCrest(g, home, 128, 128, 224); drawCrest(g, away, 384, 128, 224); this.crest = new THREE.CanvasTexture(c); this.crest.colorSpace = THREE.SRGBColorSpace; this.crest.anisotropy = 4;
    const nc = document.createElement('canvas'); nc.width = 512; nc.height = NAME_ROWS * 40; this.names = new THREE.CanvasTexture(nc); this.names.anisotropy = 4; this.mats = bodyMaterial(this.tex, digitTexture(), this.crest, this.names, noise());
    for (let i = 0; i < max; i++) { this.anims.push(new Animator()); this.staff.push(false); this.hid.push(false); this.sway.push({ x: 0, z: 0, vx: 0, vz: 0, lx: 0, lz: 0 }); }
    this.shadowLod = Math.max(1, best); const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); ghost.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', 'gl_Position = vec4(2., 2., 2., 1.);'); }; void ghost;
    for (const [lod, st] of [[0, false], [1, false], [2, false], [1, true]] as [number, boolean][]) {
      const src = lod < best && !st ? null : bodyGeo(st ? Math.max(lod, best) : lod, st), geo = new THREE.InstancedBufferGeometry(); if (src) { geo.index = src.index; for (const k in src.attributes) geo.setAttribute(k, src.attributes[k]); } const ids = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); ids.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aInst', ids); geo.instanceCount = 0;
      const mesh = new THREE.Mesh(geo, this.mats.mat); mesh.customDepthMaterial = this.mats.depth; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.visible = false; this.group.add(mesh); this.sets.push({ mesh, ids, geo, tris: src ? src.index!.count / 3 : 0 }); }
  }
  dispose() { for (const s of this.sets) s.geo.dispose(); this.tex.dispose(); this.crest.dispose(); this.names.dispose(); this.mats.mat.dispose(); }
  private col = new THREE.Color();
  /** kind 0 player, 1 referee, 2 coach. */
  palette(i: number, p: Palette, num: number, kind = 0, team = 0, name = '', cut = 0) {
    const b = (i * TEX_W + NB * 3) * 4; for (let k = 0; k < NP; k++) { this.col.set(p[k] ?? '#888888'); this.data[b + k * 4] = this.col.r; this.data[b + k * 4 + 1] = this.col.g; this.data[b + k * 4 + 2] = this.col.b; this.data[b + k * 4 + 3] = 1; } const m = b + NP * 4; this.data[m] = num < 0 ? num : num + cut * 0.1; this.data[m + 1] = kind || (num % 5 === 0 || num % 5 === 3 ? 0 : 0.25); this.data[m + 2] = 0; this.data[m + 3] = team; this.staff[i] = kind > 0;
    if (i < NAME_ROWS && kind === 0) { const c = this.names.image as HTMLCanvasElement, g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, i * 40, 512, 40); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 38px "Barlow Condensed", sans-serif'; const t = name.toUpperCase().split('').join('\u200a\u200a'); g.fillText(t, 256, i * 40 + 21, 490); this.names.needsUpdate = true; }
  }
  glow(i: number, v: number) { this.data[(i * TEX_W + NB * 3 + NP) * 4 + 2] = v; }
  update(i: number, v: View, dt: number, stick = 1.0, head = 1) {
    this.anims[i].update(v, dt, this.data, i * TEX_W * 4, stick, head); this.X[i] = v.x; this.Z[i] = v.z; this.hid[i] = false;
    // Loose cloth trails the body on a soft spring.
    const s = this.sway[i], k = Math.min(dt, 0.033); if (k > 0) { const ax = (v.vx - s.lx) / k, az = (v.vz - s.lz) / k, tx = -v.vx * 0.0042 - Math.max(-60, Math.min(60, ax)) * 0.0011, tz = -v.vz * 0.0042 - Math.max(-60, Math.min(60, az)) * 0.0011; s.vx += ((tx - s.x) * 260 - s.vx * 16) * k; s.vz += ((tz - s.z) * 260 - s.vz * 16) * k; s.x += s.vx * k; s.z += s.vz * k; s.lx = v.vx; s.lz = v.vz; }
    const m = (i * TEX_W + NB * 3 + NP + 1) * 4; this.data[m] = Math.max(-0.06, Math.min(0.06, s.x)); this.data[m + 1] = 0; this.data[m + 2] = Math.max(-0.06, Math.min(0.06, s.z)); this.data[m + 3] = this.t + i;
  }
  hide(i: number) { this.hid[i] = true; }
  /** Pick a level of detail for each figure and upload the bones. */
  commit(n: number, cam?: THREE.Vector3, fov = 40, dt = 1 / 60) {
    this.t += dt; this.n = n; const L: number[][] = [[], [], [], []]; const z = Math.tan((fov * Math.PI) / 360) / Math.tan((40 * Math.PI) / 360); for (let i = 0; i < n; i++) { if (this.hid[i]) continue; if (this.staff[i]) { L[3].push(i); continue; } const d = cam ? Math.hypot(this.X[i] - cam.x, this.Z[i] - cam.z, cam.y - 1) * z * this.lodBias : 0; L[Math.max(this.best, d < 13 ? 0 : d < 52 ? 1 : 2)].push(i); }
    this.tris = 0; this.sets.forEach((s, k) => { const l = L[k]; s.geo.instanceCount = l.length; s.mesh.visible = l.length > 0; (s.ids.array as Float32Array).set(l); s.ids.needsUpdate = true; this.tris += l.length * s.tris; }); this.tex.needsUpdate = true;
  }
}
/** Jersey cut per school. */
export const cutOf = (t: TeamDef) => (hash(t.id) >> 3) % 4;
export const baseView = (): View => ({ x: 0, z: 0, face: 0, vx: 0, vz: 0, st: 'free', t: 0, dur: 0, sub: '', hand: 1, charge: 0, style: 0, guard: false, has: false, sprint: false, goalie: false, pole: false, def: false, lx: 10, ly: 1.5, lz: 0, hitT: 9, catchT: 9, scoopT: 9, gl: 0, gy: 1.15, gf: 0, dx: 1, dz: 0, incoming: 0, height: 1.96, build: 0, seed: 0, stick: true, signal: '', ballNear: false, tired: 0, released: false });
export const lumOf = lum;
