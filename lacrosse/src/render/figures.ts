// Draws every body in the scene with one instanced mesh. Bones and colours live in a texture row per figure.
import * as THREE from 'three';
import { hash } from '../core/math';
import type { Person, TeamDef } from '../data/teams';
import { Animator, type View } from './anim';
import { J, NAME_ROWS, NB, NP, PAL, TEX_W, bodyMaterial, digitTexture, type BodyMat } from './body';
import { HEAD_SHAPES, PLAYER, STAFF, bodyGeometry, playerSkin, staffSkin, stickGeometry, type HeadShape, type Rig } from './people';
import { drawCrest } from './crests';
import { noise } from './field';

export type Palette = string[]; // indexed by PAL
/** Six complexions from three photographed ones: which map, and how it is tinted. */
const SKIN: [number, number, number, number][] = [[0, 0.93, 0.98, 1.04], [0, 0.76, 0.76, 0.76], [1, 0.84, 0.88, 0.93], [1, 0.5, 0.48, 0.47], [2, 1.35, 1.45, 1.5], [2, 0.85, 0.92, 0.96]];
/** Palette entries can carry a fourth number after a slash: metalness, material variant or skin map. */
const SILVER = '#c3c7cd';
const lum = (h: string) => { const c = new THREE.Color(h).convertLinearToSRGB(); return 0.3 * c.r + 0.59 * c.g + 0.11 * c.b; };
const mix = (a: string, b: string, k: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();

export interface Kit { jersey: string; trim: string; shorts: string; stripe: string; helmet: string; helmet2: string; num: string; out: string; glove: string; sock: string; shaft: string; plastic: string; ui: string; uiInk: string }
/** Home wears its colour. Visitors wear white, or their dark kit if the home side is the pale one. */
export function kits(h: TeamDef, a: TeamDef, safe = false): [Kit, Kit] {
  const mk = (t: TeamDef, jersey: string, trim: string, accent: string): Kit => {
    const light = lum(jersey) > 0.55, num = light ? (lum(t.c1) < 0.5 ? t.c1 : lum(t.c2) < 0.5 ? t.c2 : '#17171c') : lum(t.c2) > 0.5 ? t.c2 : '#ffffff'; const ui = lum(t.c1) > 0.86 ? t.c2 : t.c1;
    return { jersey, trim, shorts: light ? (lum(accent) < 0.6 ? accent : jersey) : mix(jersey, '#000000', 0.25), stripe: trim, helmet: SILVER, helmet2: lum(t.c1) < 0.62 ? t.c1 : lum(t.c2) < 0.62 ? t.c2 : t.c3, num, out: light ? '#ffffff' : lum(num) > 0.5 ? '#101014' : '#ffffff', glove: lum(jersey) > 0.7 ? accent : trim, sock: light ? jersey : trim, shaft: '#2a2c33', plastic: '#f4f4ef', ui, uiInk: lum(ui) > 0.55 ? '#14161c' : '#ffffff' };
  };
  if (safe) { const A = { ...h, c1: '#123a8c', c2: '#ffffff', c3: '#8fb8ff', helmet: '#123a8c' }, C = { ...a, c1: '#f2b705', c2: '#1a1a1a', c3: '#ffffff', helmet: '#fff3c4' }; return [mk(A, A.c1, '#8fb8ff', A.c1), mk(C, C.c1, '#1a1a1a', '#1a1a1a')]; }
  const homeLight = lum(h.c1) > 0.72; const H = mk(h, h.c1, h.c2, h.c1 === '#ffffff' ? h.c2 : h.c1);
  let V: Kit; if (homeLight) { const dark = lum(a.c1) < 0.55 ? a.c1 : lum(a.c2) < 0.55 ? a.c2 : a.c3; V = mk(a, dark, dark === a.c1 ? a.c2 : a.c1, dark); } else { const ac = lum(a.c1) < 0.62 ? a.c1 : lum(a.c2) < 0.62 ? a.c2 : a.c3; V = mk(a, '#f6f6f2', a.c1 === '#ffffff' ? a.c2 : a.c1, ac); }
  // Broadcast colours must differ too.
  const d = new THREE.Color(H.ui).convertLinearToSRGB(), e = new THREE.Color(V.ui).convertLinearToSRGB(); if (Math.hypot(d.r - e.r, d.g - e.g, d.b - e.b) < 0.32) { V.ui = lum(a.c2) > 0.86 ? a.c3 : a.c2; V.uiInk = lum(V.ui) > 0.55 ? '#14161c' : '#ffffff'; }
  return [H, V];
}
const HAIR = ['#17120f', '#2a1c14', '#4a2f1c', '#7d5230', '#b98d4f', '#8a3f1e'];
/** What a player likes to carry. Attackmen want a pinched throat, defenders a wide stiff head. */
export interface StickSpec { head: HeadShape; shaft: string; plastic: string; net: string }
export function stickFor(k: Kit, p: Person, role: 'attack' | 'mid' | 'pole' | 'goalie'): StickSpec {
  const n = (p.num * 7 + hash(p.name)) >>> 0, pick = <T,>(a: T[], s: number) => a[(n >>> s) % a.length];
  const head: HeadShape = role === 'goalie' ? 'goalie' : role === 'pole' ? 'defense' : role === 'attack' ? (n % 4 ? 'attack' : 'middie') : n % 3 ? 'middie' : 'attack';
  // brushed alloy, black alloy, raw titanium, gunmetal, team lacquer, matte carbon, gold anodised
  const shaft = pick(['#c6cad0/.95', '#16171b/.7', '#9a958c/.95', '#4d525c/.9', k.trim + '/.35', '#1b1c1f/.05', '#8c7240/.95', '#e9e9e6/.1'], 2);
  // solid, fading into team colour at the scoop, or black at the throat
  const plastic = pick(['#f1f1ec/0', '#f1f1ec/1', '#f1f1ec/2', '#17181b/0', k.trim + '/0', '#17181b/1', '#f1f1ec/0', k.trim + '/2'], 5);
  const tape = pick([0.2, 0.34, 0.12, 0.27, 0.45], 3), col = pick([0, 1, 1, 0, 2], 6); const net = `${pick(['#f3f1e6', '#f3f1e6', '#1f2024', '#e8e2cf', k.trim, '#f3f1e6'], 8)}/${(col + (role === 'pole' ? 0.55 : tape)).toFixed(2)}`;
  return { head, shaft, plastic, net };
}
export function playerPalette(k: Kit, p: Person, role: 'attack' | 'mid' | 'pole' | 'goalie' = 'mid'): Palette {
  const o: string[] = [], n = p.num, S = stickFor(k, p, role); o[PAL.jersey] = k.jersey; o[PAL.trim] = k.trim; o[PAL.shorts] = k.shorts; o[PAL.stripe] = k.stripe; o[PAL.helmet] = k.helmet; o[PAL.helmet2] = k.helmet2; o[PAL.mask] = n % 6 === 1 ? '#2a2c31' : '#b9bec6'; o[PAL.glove] = k.glove; o[PAL.glove2] = lum(k.glove) > 0.5 ? '#26282e' : '#e4e4de'; o[PAL.skin] = '@' + p.skin; o[PAL.sock] = k.sock; o[PAL.shoe] = n % 3 ? '#e6e6e4' : '#1c1d22'; o[PAL.shaft] = S.shaft; o[PAL.plastic] = S.plastic; o[PAL.net] = S.net; o[PAL.dark] = '#17181c'; o[PAL.num] = k.num; o[PAL.numOut] = k.out;
  // Habits of dress: compression sleeves, tights, elbow pads in white or black.
  o[PAL.arm] = n % 7 === 3 ? '#e4e4e0/1' : n % 7 === 5 ? '#1a1b20/1' : '#888888/0'; o[PAL.leg] = n % 9 === 4 ? '#1a1b20/1' : '#888888/0'; o[PAL.hair] = HAIR[p.skin > 2 ? n % 2 : n % 6]; o[PAL.pad] = n % 3 === 1 ? '#dededa' : '#212329'; return o;
}
export function refPalette(skin: number): Palette { const o: string[] = new Array(NP).fill('#17181c'); o[PAL.jersey] = '#f2f2f2'; o[PAL.skin] = '@' + skin; o[PAL.helmet] = '#17181b'; o[PAL.shoe] = '#101114'; o[PAL.hair] = HAIR[skin % 2]; return o; }
export function coachPalette(k: Kit, skin: number, dark: boolean): Palette { const o: string[] = new Array(NP).fill('#23252c'); o[PAL.jersey] = dark ? k.ui : '#eceae4'; o[PAL.trim] = dark ? '#f4f4f0' : k.ui; o[PAL.shorts] = dark ? '#b9a47c' : '#2b2e36'; o[PAL.stripe] = k.ui; o[PAL.helmet] = k.ui; o[PAL.skin] = '@' + skin; o[PAL.shoe] = '#e8e8e4'; o[PAL.hair] = HAIR[skin % 3]; return o; }

const GEO = new Map<string, THREE.InstancedBufferGeometry>();
/** Unpacked once per page and shared by every match. */
export function bodyGeo(lod: number, staff: boolean) { const k = lod + (staff ? 's' : 'p'); let g = GEO.get(k); if (!g) GEO.set(k, (g = bodyGeometry(staff ? 'staff' : 'player', lod))); return g; }
export function stickGeo(shape: HeadShape, lod: number) { const k = shape + lod; let g = GEO.get(k); if (!g) GEO.set(k, (g = stickGeometry(shape, lod))); return g; }

const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), ma = new THREE.Matrix4(), va = new THREE.Vector3(), vb = new THREE.Vector3(), vs = new THREE.Vector3();
/** The animator works in a straight-limbed pose. The sculpt sits in a natural crouch, so each bone is corrected, then the half-turn joints are filled in. */
function finish(d: Float32Array, o: number, R: Rig) {
  for (const key in R.fix) { const b = +key, f = R.fix[key], i = o + b * 12; const tx = f[3], ty = f[7], tz = f[11]; for (let r = 0; r < 3; r++) { const k = i + r * 4, x = d[k], y = d[k + 1], z = d[k + 2]; d[k] = x * f[0] + y * f[4] + z * f[8]; d[k + 1] = x * f[1] + y * f[5] + z * f[9]; d[k + 2] = x * f[2] + y * f[6] + z * f[10]; d[k + 3] += x * tx + y * ty + z * tz; } }
  const get = (b: number, q: THREE.Quaternion) => { const i = o + b * 12, e = ma.elements, sx = Math.hypot(d[i], d[i + 4], d[i + 8]) || 1, sy = Math.hypot(d[i + 1], d[i + 5], d[i + 9]) || 1; let X0 = d[i] / sx, X1 = d[i + 4] / sx, X2 = d[i + 8] / sx, Y0 = d[i + 1] / sy, Y1 = d[i + 5] / sy, Y2 = d[i + 9] / sy; const dt = X0 * Y0 + X1 * Y1 + X2 * Y2; Y0 -= X0 * dt; Y1 -= X1 * dt; Y2 -= X2 * dt; const l = Math.hypot(Y0, Y1, Y2) || 1; Y0 /= l; Y1 /= l; Y2 /= l; e[0] = X0; e[1] = X1; e[2] = X2; e[4] = Y0; e[5] = Y1; e[6] = Y2; e[8] = X1 * Y2 - X2 * Y1; e[9] = X2 * Y0 - X0 * Y2; e[10] = X0 * Y1 - X1 * Y0; q.setFromRotationMatrix(ma); return (sx + sy) / 2; };
  const map = (b: number, p: number[], v: THREE.Vector3) => { const i = o + b * 12; v.set(d[i] * p[0] + d[i + 1] * p[1] + d[i + 2] * p[2] + d[i + 3], d[i + 4] * p[0] + d[i + 5] * p[1] + d[i + 6] * p[2] + d[i + 7], d[i + 8] * p[0] + d[i + 9] * p[1] + d[i + 10] * p[2] + d[i + 11]); };
  for (const [h, a, b, p] of R.half) { const s = (get(a, qa) + get(b, qb)) / 2; qa.slerp(qb, 0.5); map(a, p, va); map(b, p, vb); va.add(vb).multiplyScalar(0.5); ma.makeRotationFromQuaternion(qa); const e = ma.elements; vs.set(p[0], p[1], p[2]).multiplyScalar(s).applyQuaternion(qa); const i = o + h * 12; for (let r = 0; r < 3; r++) { const k = i + r * 4; d[k] = e[r] * s; d[k + 1] = e[4 + r] * s; d[k + 2] = e[8 + r] * s; d[k + 3] = (r === 0 ? va.x - vs.x : r === 1 ? va.y - vs.y : va.z - vs.z); } }
}

interface Set_ { mesh: THREE.Mesh; ids: THREE.InstancedBufferAttribute; geo: THREE.InstancedBufferGeometry; tris: number }
let DIGITS: THREE.Texture | null = null;
export class Figures {
  data: Float32Array; tex: THREE.DataTexture; group = new THREE.Group(); mats: BodyMat; private mats2: BodyMat; anims: Animator[] = []; max: number; n = 0;
  private bodies: Set_[] = []; private staffs: Set_[] = []; private sticks: Set_[][] = []; private head: number[] = []; private staff: boolean[] = []; private hid: boolean[] = []; X: Float32Array; Z: Float32Array; private sway: { x: number; z: number; vx: number; vz: number; lx: number; lz: number }[] = []; private crest: THREE.CanvasTexture; private names: THREE.CanvasTexture; private t = 0; lodBias = 1; tris = 0;
  /** best: finest level allowed (0 close-up, 1 normal, 2 economy). */
  constructor(max: number, home: TeamDef, away: TeamDef, public best = 0) {
    this.max = max; this.data = new Float32Array(TEX_W * max * 4); this.tex = new THREE.DataTexture(this.data, TEX_W, max, THREE.RGBAFormat, THREE.FloatType); this.X = new Float32Array(max); this.Z = new Float32Array(max);
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d')!; drawCrest(g, home, 128, 128, 224); drawCrest(g, away, 384, 128, 224); this.crest = new THREE.CanvasTexture(c); this.crest.colorSpace = THREE.SRGBColorSpace; this.crest.anisotropy = 4;
    const nc = document.createElement('canvas'); nc.width = 512; nc.height = NAME_ROWS * 40; this.names = new THREE.CanvasTexture(nc); this.names.anisotropy = 4; const dg = (DIGITS ??= digitTexture()), nz = noise(); this.mats = bodyMaterial(this.tex, dg, this.crest, this.names, nz, playerSkin); this.mats2 = bodyMaterial(this.tex, dg, this.crest, this.names, nz, staffSkin, this.mats);
    for (let i = 0; i < max; i++) { this.anims.push(new Animator()); this.staff.push(false); this.hid.push(false); this.head.push(1); this.sway.push({ x: 0, z: 0, vx: 0, vz: 0, lx: 0, lz: 0 }); }
    const add = (src: THREE.BufferGeometry | null, M: BodyMat): Set_ => { const geo = new THREE.InstancedBufferGeometry(); if (src) { geo.index = src.index; for (const k in src.attributes) geo.setAttribute(k, src.attributes[k]); } const ids = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); ids.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aInst', ids); geo.instanceCount = 0; geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); const mesh = new THREE.Mesh(geo, M.mat); mesh.customDepthMaterial = M.depth; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.visible = false; this.group.add(mesh); return { mesh, ids, geo, tris: src ? src.index!.count / 3 : 0 }; };
    for (const lod of [0, 1, 2]) { const on = lod >= best; this.bodies.push(add(on ? bodyGeo(lod, false) : null, this.mats)); this.staffs.push(add(lod >= Math.max(1, best) ? bodyGeo(lod, true) : null, this.mats2)); this.sticks.push(HEAD_SHAPES.map(h => add(on ? stickGeo(h, lod) : null, this.mats))); }
  }
  dispose() { for (const s of [...this.bodies, ...this.staffs, ...this.sticks.flat()]) s.geo.dispose(); this.tex.dispose(); this.crest.dispose(); this.names.dispose(); this.mats.mat.dispose(); this.mats2.mat.dispose(); }
  private col = new THREE.Color();
  /** kind 0 player, 1 referee, 2 coach. */
  palette(i: number, p: Palette, num: number, kind = 0, team = 0, name = '', cut = 0, head: HeadShape = 'middie') {
    this.head[i] = HEAD_SHAPES.indexOf(head);
    const b = (i * TEX_W + NB * 3) * 4; for (let k = 0; k < NP; k++) { const e = p[k] ?? '#888888', q = b + k * 4; if (e[0] === '@') { const S = SKIN[+e.slice(1)]; this.data[q] = S[1]; this.data[q + 1] = S[2]; this.data[q + 2] = S[3]; this.data[q + 3] = S[0]; continue; } const [h, x] = e.split('/'); this.col.set(h); this.data[q] = this.col.r; this.data[q + 1] = this.col.g; this.data[q + 2] = this.col.b; this.data[q + 3] = x === undefined ? 1 : +x; } const m = b + NP * 4; this.data[m] = num < 0 ? num : num + cut * 0.1; this.data[m + 1] = kind || (num % 5 === 0 || num % 5 === 3 ? 0 : 0.2) + (num % 4 === 1 ? 0.1 : 0); this.data[m + 2] = 0; this.data[m + 3] = team; this.staff[i] = kind > 0;
    if (i < NAME_ROWS && kind === 0) { const c = this.names.image as HTMLCanvasElement, g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, i * 40, 512, 40); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 38px "Barlow Condensed", sans-serif'; const t = name.toUpperCase().split('').join('\u200a\u200a'); g.fillText(t, 256, i * 40 + 21, 490); this.names.needsUpdate = true; }
  }
  glow(i: number, v: number) { this.data[(i * TEX_W + NB * 3 + NP) * 4 + 2] = v; }
  update(i: number, v: View, dt: number, stick = 1.0, head = 1) {
    this.anims[i].update(v, dt, this.data, i * TEX_W * 4, stick, head); finish(this.data, i * TEX_W * 4, this.staff[i] ? STAFF_FIT : PLAYER); this.X[i] = v.x; this.Z[i] = v.z; this.hid[i] = false;
    // Loose cloth trails the body on a soft spring.
    const s = this.sway[i], k = Math.min(dt, 0.033); if (k > 0) { const ax = (v.vx - s.lx) / k, az = (v.vz - s.lz) / k, tx = -v.vx * 0.0042 - Math.max(-60, Math.min(60, ax)) * 0.0011, tz = -v.vz * 0.0042 - Math.max(-60, Math.min(60, az)) * 0.0011; s.vx += ((tx - s.x) * 260 - s.vx * 16) * k; s.vz += ((tz - s.z) * 260 - s.vz * 16) * k; s.x += s.vx * k; s.z += s.vz * k; s.lx = v.vx; s.lz = v.vz; }
    const m = (i * TEX_W + NB * 3 + NP + 1) * 4; this.data[m] = Math.max(-0.06, Math.min(0.06, s.x)); this.data[m + 1] = 0; this.data[m + 2] = Math.max(-0.06, Math.min(0.06, s.z)); this.data[m + 3] = this.t + i;
  }
  hide(i: number) { this.hid[i] = true; }
  /** Pick a level of detail for each figure and upload the bones. */
  commit(n: number, cam?: THREE.Vector3, fov = 40, dt = 1 / 60) {
    this.t += dt; this.n = n; const P: number[][] = [[], [], []], S: number[][] = [[], [], []], K: number[][][] = [0, 1, 2].map(() => HEAD_SHAPES.map(() => [])); const z = Math.tan((fov * Math.PI) / 360) / Math.tan((40 * Math.PI) / 360);
    for (let i = 0; i < n; i++) { if (this.hid[i]) continue; const d = cam ? Math.hypot(this.X[i] - cam.x, this.Z[i] - cam.z, cam.y - 1) * z * this.lodBias : 0, l = Math.max(this.best, d < 11 ? 0 : d < 46 ? 1 : 2); if (this.staff[i]) S[Math.max(1, l)].push(i); else { P[l].push(i); K[l][this.head[i]].push(i); } }
    this.tris = 0; const put = (s: Set_, l: number[]) => { s.geo.instanceCount = l.length; s.mesh.visible = l.length > 0; if (l.length) { (s.ids.array as Float32Array).set(l); s.ids.needsUpdate = true; this.tris += l.length * s.tris; } }; for (let k = 0; k < 3; k++) { put(this.bodies[k], P[k]); put(this.staffs[k], S[k]); HEAD_SHAPES.forEach((_, h) => put(this.sticks[k][h], K[k][h])); } this.tex.needsUpdate = true;
  }
}
/** Staff have their own build. Their joints are shifted onto the animator's skeleton. */
const STAFF_FIT: Rig = (() => { const keys = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'], at = [3, 4, 5, 9, 10, 11], fix: Record<string, number[]> = {}; for (const k in STAFF.fix) fix[k] = [...STAFF.fix[k]]; keys.forEach((n, i) => { const A = STAFF.J[n], C = PLAYER.J[n]; for (const [b, s] of [[at[i], 1], [at[i] + 3, -1]]) { const f = fix[b]; f[3] += s * (C[0] - A[0]); f[7] += C[1] - A[1]; } }); const eye = (n: string): number[] => { const A = STAFF.J[n], C = PLAYER.J[n]; return [1, 0, 0, C[0] - A[0], 0, 1, 0, C[1] - A[1], 0, 0, 1, C[2] - A[2]]; }; fix[0] = eye('pelvis'); fix[1] = eye('chest'); fix[2] = eye('neck'); return { ...STAFF, fix }; })();
/** Jersey cut per school. */
export const cutOf = (t: TeamDef) => (hash(t.id) >> 3) % 4;
export const baseView = (): View => ({ x: 0, z: 0, face: 0, vx: 0, vz: 0, st: 'free', t: 0, dur: 0, sub: '', hand: 1, charge: 0, style: 0, guard: false, has: false, sprint: false, goalie: false, pole: false, def: false, lx: 10, ly: 1.5, lz: 0, hitT: 9, catchT: 9, scoopT: 9, gl: 0, gy: 1.15, gf: 0, dx: 1, dz: 0, incoming: 0, height: 1.96, build: 0, seed: 0, stick: true, signal: '', ballNear: false, tired: 0, released: false });
export const lumOf = lum;
