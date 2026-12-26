// Loads the baked people and sticks. They are made offline by tools/build_player.py.
import * as THREE from 'three';
import player from '../assets/player.json'; import staff from '../assets/staff.json'; import stick from '../assets/sticks.json';
import playerBin from '../assets/player.bin?inline'; import staffBin from '../assets/staff.bin?inline'; import stickBin from '../assets/sticks.bin?inline';
import pn from '../assets/player_n.webp?inline'; import pa from '../assets/player_ao.webp?inline'; import p0 from '../assets/player_skin0.webp?inline'; import p1 from '../assets/player_skin1.webp?inline'; import p2 from '../assets/player_skin2.webp?inline';
import sn from '../assets/staff_n.webp?inline'; import sa from '../assets/staff_ao.webp?inline'; import s0 from '../assets/staff_skin0.webp?inline'; import s1 from '../assets/staff_skin1.webp?inline'; import s2 from '../assets/staff_skin2.webp?inline';

export type HeadShape = 'attack' | 'middie' | 'defense' | 'goalie';
export const HEAD_SHAPES: HeadShape[] = ['attack', 'middie', 'defense', 'goalie'];
export interface Rig { J: Record<string, number[]>; rest: Record<string, number[]>; fix: Record<string, number[]>; half: [number, number, number, number[]][] }
export const PLAYER = player as unknown as Rig & Pack, STAFF = staff as unknown as Rig & Pack;
interface Pack { scale: number; lods: { verts: number; tris: number; at: Record<string, [number, string]> }[] }
export interface Skins { n: THREE.Texture; ao: THREE.Texture; skin: THREE.Texture[] }

const bytes = (uri: string) => { const s = atob(uri.slice(uri.indexOf(',') + 1)), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
const T: Record<string, any> = { int16: Int16Array, uint16: Uint16Array, uint8: Uint8Array, int8: Int8Array, uint32: Uint32Array };
const cache = new Map<string, Uint8Array>(); const bin = (k: string, uri: string) => { let b = cache.get(k); if (!b) cache.set(k, (b = bytes(uri))); return b; };
const view = (b: Uint8Array, at: [number, string], n: number) => new T[at[1]](b.buffer, at[0], n);
export function bodyGeometry(kind: 'player' | 'staff', lod: number) {
  const M = kind === 'player' ? PLAYER : STAFF, L = M.lods[lod], b = bin(kind, kind === 'player' ? playerBin : staffBin), g = new THREE.InstancedBufferGeometry(), n = L.verts, A = (k: string, w: number, norm = false) => new THREE.BufferAttribute(view(b, L.at[k], n * w), w, norm);
  // three needs a plain position attribute for bounds; the shader rescales the packed integers.
  g.setAttribute('position', A('p', 4)); g.setAttribute('normal', A('n', 4, true)); g.setAttribute('aUv', A('uv', 2)); g.setAttribute('aRest', A('r', 4)); g.setAttribute('aBone', A('b', 4)); g.setAttribute('aW', A('w', 4, true)); g.setIndex(new THREE.BufferAttribute(view(b, L.at.i, L.tris * 3), 1)); return g;
}
const PART = { shaft: 11, head: 12, net: 13 };
/** One stick: shaft, sculpted plastic head and a strung pocket. The shaft is a unit long and stretched by its bone. */
export function stickGeometry(shape: HeadShape, lod: number) {
  const S = stick as any, b = bin('stick', stickBin), pos: number[] = [], nor: number[] = [], uv: number[] = [], rest: number[] = [], bone: number[] = [], idx: number[] = [], K = 12000; const v = (x: number, y: number, z: number, a: number, c: number, d: number, bn: number, part: number, ao = 1, u = 0, w = 0) => { pos.push(Math.round(x * K), Math.round(y * K), Math.round(z * K), 0); nor.push(Math.round(a * 127), Math.round(c * 127), Math.round(d * 127), Math.round(ao * 127)); rest.push(Math.round(x * K), Math.round(y * K), Math.round(z * K), part); uv.push(Math.round(20000 + u * 40000), Math.round(20000 + w * 40000)); bone.push(bn); return pos.length / 4 - 1; };
  const n = [10, 8, 5][lod], r = 0.0142; for (let i = 0; i < n; i++) { const a = ((i - 0.5) / n) * 6.28318, c = ((i + 0.5) / n) * 6.28318, m = (a + c) / 2, k = n === 8 || n === 10 ? 0 : 1; const q = [[a, 0], [c, 0], [c, 1], [a, 1]].map(([t, y]) => { const e = k ? t : t * 0.45 + m * 0.55; return v(Math.cos(t) * r * (1 + 0.12 * Math.abs(Math.cos(2 * t))), y, Math.sin(t) * r * (1 + 0.12 * Math.abs(Math.cos(2 * t))), Math.cos(e), 0, Math.sin(e), 15, PART.shaft); }); idx.push(q[0], q[2], q[1], q[0], q[3], q[2]); }
  const H = S.heads[shape][lod], P = view(b, [H.p[0], H.p[1]], H.p[2] * 4), N = view(b, [H.n[0], H.n[1]], H.n[2] * 4), I = view(b, [H.i[0], H.i[1]], H.i[2] * 3), base = pos.length / 4; for (let i = 0; i < H.p[2]; i++) { pos.push(P[i * 4], P[i * 4 + 1], P[i * 4 + 2], 0); rest.push(P[i * 4], P[i * 4 + 1], P[i * 4 + 2], PART.head); nor.push(N[i * 4], N[i * 4 + 1], N[i * 4 + 2], 127); uv.push(0, 0); bone.push(16); } for (const i of I) idx.push(base + i);
  // Mesh hangs from the back rail in a bag that is deepest where the ball sits.
  const [W, Y, F, D] = S[shape] as number[][], nu = [14, 9, 5][lod], nv = [18, 11, 6][lod], deep = { attack: 0.078, middie: 0.07, defense: 0.064, goalie: 0.1 }[shape], mid = { attack: 0.52, middie: 0.5, defense: 0.45, goalie: 0.5 }[shape]; const at = (t: number) => { const y = 0.016 + t * (Y[Y.length - 1] - 0.026); let i = 0; while (i < Y.length - 2 && Y[i + 1] < y) i++; const k = Math.min(1, Math.max(0, (y - Y[i]) / (Y[i + 1] - Y[i] || 1))), L = (q: number[]) => q[i] + (q[i + 1] - q[i]) * k; return [L(W), y, L(F) - L(D)]; };
  const Q = (a: number, t: number) => { const [w, y, z] = at(Math.min(1, Math.max(0, t))), q = a * 2 - 1, e = Math.pow(Math.max(0, t), Math.log(0.5) / Math.log(mid)), bag = deep * Math.pow(Math.sin(Math.PI * Math.min(1, e * 0.92 + 0.05)), 1.15); return new THREE.Vector3(q * w, y, z - bag * (1 - Math.pow(Math.abs(q), 2.4))); }; const G: number[][] = []; for (let j = 0; j <= nv; j++) { const R: number[] = []; for (let i = 0; i <= nu; i++) { const a = i / nu, t = j / nv, p = Q(a, t), e = 0.02, c = Q(Math.min(1, a + e), t).sub(Q(Math.max(0, a - e), t)).cross(Q(a, Math.min(1, t + e)).sub(Q(a, Math.max(0, t - e)))).normalize(); R.push(v(p.x, p.y, p.z, c.x, c.y, c.z, 16, PART.net, 0.92, p.x, p.y - p.z * 0.6)); } G.push(R); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) idx.push(G[j][i], G[j][i + 1], G[j + 1][i + 1], G[j][i], G[j + 1][i + 1], G[j + 1][i]);
  const m = pos.length / 4, bones = new Uint8Array(m * 4), w = new Uint8Array(m * 4); for (let i = 0; i < m; i++) { bones[i * 4] = bone[i]; w[i * 4] = 255; } const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Int16Array(pos), 4)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nor), 4, true)); g.setAttribute('aUv', new THREE.BufferAttribute(new Uint16Array(uv), 2)); g.setAttribute('aRest', new THREE.BufferAttribute(new Int16Array(rest), 4)); g.setAttribute('aBone', new THREE.BufferAttribute(bones, 4)); g.setAttribute('aW', new THREE.BufferAttribute(w, 4, true)); g.setIndex(idx); return g;
}

let LOADED: Promise<void> | null = null; export let playerSkin!: Skins, staffSkin!: Skins;
/** Decode the maps. size caps the resolution so phones stay inside their memory budget. */
export function loadPeople(size: number) {
  return (LOADED ??= (async () => {
    const tex = async (uri: string, srgb: boolean, cap: number) => { const im = new Image(); im.src = uri; await im.decode().catch(() => new Promise((ok, no) => { if (im.complete && im.naturalWidth) ok(0); else { im.onload = ok; im.onerror = no; } })); let src: HTMLImageElement | HTMLCanvasElement = im; if (im.naturalWidth > cap) { const c = document.createElement('canvas'); c.width = c.height = cap; const x = c.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, cap, cap); src = c; } const t = new THREE.Texture(src); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.flipY = false; t.anisotropy = size > 1024 ? 8 : 2; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; };
    const set = async (n: string, a: string, s: string[], cap: number): Promise<Skins> => ({ n: await tex(n, false, cap), ao: await tex(a, false, Math.min(1024, cap)), skin: await Promise.all(s.map(u => tex(u, true, Math.min(cap, 1024)))) });
    playerSkin = await set(pn, pa, [p0, p1, p2], size); staffSkin = await set(sn, sa, [s0, s1, s2], Math.min(1024, size));
  })());
}
