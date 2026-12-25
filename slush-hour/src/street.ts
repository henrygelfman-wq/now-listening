import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Surface, Terrain } from './sim';
import { clamp, rng, smooth, snowify, tex, U } from './shared';
import { groundMaterial } from './ground';
import type { Trails } from './trails';
import { bakeMaterials, Fleet, vehicleMaterial, VEHICLES } from './vehicles';
import { signAtlas, interiorAtlas, SHOPS } from './signs';

/** Stage-1 proving ground: a looped winter street round a square. Not a real place; the real map replaces it in stage 2. */
export const GROUP = { world: 0x0001, mover: 0x0002, rag: 0x0004, prop: 0x0008 };
export const groups = (member: number, filter: number) => (member << 16) | filter;
const HX = 130, HZ = 42, CR = 22, ROAD = 4.7, PAVE_O = 3.6, PAVE_I = 2.6, KERB = .12;
const X0 = 165, Z0 = 78, CELL = .25, W = X0 * 2 / CELL, H = Z0 * 2 / CELL;
export const sdLoop = (x: number, z: number) => { const qx = Math.abs(x) - (HX - CR), qz = Math.abs(z) - (HZ - CR); return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - CR; };
interface Ramp { x: number; z: number; yaw: number; len: number; w: number; h: number }
const RAMPS: Ramp[] = [
  { x: -40, z: 0, yaw: Math.PI / 2, len: 5, w: 4, h: .95 }, { x: 34, z: -4, yaw: -Math.PI / 2, len: 5, w: 4, h: .95 }, { x: 84, z: 6, yaw: Math.PI / 2, len: 6.5, w: 4.5, h: 1.5 },
  { x: 70, z: -45.2, yaw: Math.PI / 2, len: 3.4, w: 1.9, h: .55 },
];
function loopPoint(s: number) {
  const a = 2 * (HX - CR), b = 2 * (HZ - CR), q = Math.PI / 2 * CR, L = 2 * a + 2 * b + 4 * q; s = ((s % L) + L) % L;
  // starts bottom-left of the +z straight, heading +x; outward normal returned too
  const seg: [number, (t: number) => number[]][] = [
    [a, t => [-(HX - CR) + t, HZ, 0, 1, 1, 0]], [q, t => arc(HX - CR, HZ - CR, Math.PI / 2 - t / CR)],
    [b, t => [HX, HZ - CR - t, 1, 0, 0, -1]], [q, t => arc(HX - CR, -(HZ - CR), -t / CR)],
    [a, t => [HX - CR - t, -HZ, 0, -1, -1, 0]], [q, t => arc(-(HX - CR), -(HZ - CR), -Math.PI / 2 - t / CR)],
    [b, t => [-HX, -(HZ - CR) + t, -1, 0, 0, 1]], [q, t => arc(-(HX - CR), HZ - CR, Math.PI - t / CR)]];
  const arc = (cx: number, cz: number, th: number) => { const c = Math.cos(th), n = Math.sin(th); return [cx + c * CR, cz + n * CR, c, n, n, -c]; };
  for (const [l, f] of seg) { if (s <= l) { const r = f(s); return { x: r[0], z: r[1], nx: r[2], nz: r[3], tx: r[4], tz: r[5] }; } s -= l; }
  return { x: 0, z: 0, nx: 0, nz: 1, tx: 1, tz: 0 };
}
export const LOOP_LEN = 4 * (HX - CR) + 4 * (HZ - CR) + 2 * Math.PI * CR;

export class Street implements Terrain {
  group = new THREE.Group(); lamps: THREE.Vector3[] = []; steam: THREE.Vector3[] = [];
  props: { body: RAPIER.RigidBody; obj: THREE.Object3D; kind: string; alive: boolean }[] = [];
  spawn = { x: -70, z: 44, yaw: Math.PI / 2 };
  private data = new Uint8Array(W * H * 4); private hills: (x: number, z: number) => number;
  private lampMat!: THREE.MeshStandardMaterial; private bulbMat!: THREE.MeshStandardMaterial; private winMats: THREE.MeshStandardMaterial[] = []; private pool!: THREE.InstancedMesh;

  cars: Fleet;
  constructor(private world: RAPIER.World, trails: Trails, models: THREE.Object3D, cars: THREE.Object3D) {
    this.cars = new Fleet(cars);
    const r = rng(11), waves = Array.from({ length: 7 }, () => [r() * .35 + .04, r() * .35 + .04, r() * 7, r()]);
    this.hills = (x, z) => waves.reduce((a, w) => a + Math.sin(x * w[0] + w[2]) * Math.cos(z * w[1] + w[2] * 2) * w[3], 0) * .05;
    this.paintSurface(r);
    const t = new THREE.DataTexture(this.data, W, H, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    const zeb = [70, 4 * (HX - CR) / 2 + 2 * (HZ - CR) + Math.PI * CR + 110];
    const mat = groundMaterial(t, new THREE.Vector4(1 / (2 * X0), 1 / (2 * Z0), .5, .5), trails, zeb);
    this.ground(mat); this.buildings(r); this.furniture(r, models, zeb);
  }

  // ---- terrain queries: one source of truth for grip, visuals and height ----
  height = (x: number, z: number) => {
    const d = sdLoop(x, z), a = Math.abs(d); let h = KERB * smooth(a, ROAD - .1, ROAD + .1);
    if (d < -ROAD - PAVE_I) h += (this.hills(x, z) + .06) * smooth(-d, ROAD + PAVE_I + .5, ROAD + PAVE_I + 7);
    for (const q of RAMPS) { const r = this.ramp(q, x, z); if (r > 0) h += r; }
    return h;
  };
  private ramp(q: Ramp, x: number, z: number) {
    const dx = x - q.x, dz = z - q.z, s = Math.sin(q.yaw), c = Math.cos(q.yaw), l = dx * s + dz * c, w = Math.abs(dx * c - dz * s);
    if (l < 0 || l > q.len + 1.6 || w > q.w / 2) return 0;
    const k = l < q.len ? Math.pow(l / q.len, 1.35) : 1 - (l - q.len) / 1.6; return q.h * k * smooth(q.w / 2 - w, 0, .7);
  }
  private sample(x: number, z: number, c: number) {
    const u = clamp((x + X0) / CELL - .5, 0, W - 1.01), v = clamp((z + Z0) / CELL - .5, 0, H - 1.01), i = u | 0, j = v | 0, f = u - i, g = v - j, D = this.data, k = (j * W + i) * 4 + c;
    return ((D[k] * (1 - f) + D[k + 4] * f) * (1 - g) + (D[k + W * 4] * (1 - f) + D[k + W * 4 + 4] * f) * g) / 255;
  }
  private out: Surface = { grip: 1, drag: 0, ice: 0, snow: 0, wet: 0 };
  surface = (x: number, z: number) => {
    const o = this.out, sn = this.sample(x, z, 0) * (.35 + .65 * U.uSnow.value); o.wet = this.sample(x, z, 1); o.ice = smooth(this.sample(x, z, 2), .3, .65); o.snow = sn;
    const park = sdLoop(x, z) < -ROAD - PAVE_I;
    let g = .98 - o.wet * .16 - smooth(sn, .1, .55) * .40 - (park ? .05 : 0); g = g * (1 - o.ice) + .19 * o.ice;
    o.grip = clamp(g, .16, 1); o.drag = smooth(sn, .3, 1) * (park ? 1.0 : .5); return o;
  };
  private paintSurface(r: () => number) {
    const nz = (x: number, z: number, f: number) => .5 + .25 * (Math.sin(x * f + Math.sin(z * f * .7) * 1.7) + Math.sin(z * f * 1.3 + Math.sin(x * f * .6) * 2.1));
    const ice = Array.from({ length: 34 }, () => { const s = r() * LOOP_LEN, p = loopPoint(s), o = (r() - .5) * 8; return [p.x + p.nx * o, p.z + p.nz * o, 1.2 + r() * 2.2, .7 + r() * 1, Math.atan2(p.tz, p.tx)]; });
    ice.push([10, 9, 11, 7, .3]);                                            // frozen pond in the square
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = (i + .5) * CELL - X0, z = (j + .5) * CELL - Z0, d = sdLoop(x, z), a = Math.abs(d); let sn = 0, wt = 0, ic = 0;
      if (a < ROAD) { // two wheel ruts per lane, slush between, ploughed ridge at the kerb
        let rut = 1; for (const c of [.95, 2.35]) rut = Math.min(rut, Math.abs(a - c) / .5);
        rut = clamp(rut, 0, 1); sn = .10 + rut * .36 * (.6 + nz(x, z, .35)) + smooth(a, 3.3, 4.6) * .5; wt = .85 - rut * .3 - smooth(a, 3.3, 4.6) * .4;
      } else if (d > 0 && d < ROAD + PAVE_O + 1) { const m = Math.abs(d - ROAD - 1.7); sn = .34 + smooth(m, .3, 1.5) * .55 + nz(x, z, .5) * .12; wt = .25 * (1 - smooth(m, .2, 1)); }
      else if (d > -ROAD - PAVE_I) sn = .62 + nz(x, z, .6) * .25;
      else { sn = .95; const path = Math.min(Math.abs(z - Math.sin(x * .05) * 6), Math.abs(x + 4 + Math.sin(z * .1) * 3)); sn -= .42 * smooth(2.1 - path, 0, .9); }
      for (const q of ice) { const dx = x - q[0], dz = z - q[1]; if (dx * dx + dz * dz > 130) continue; const c = Math.cos(q[4]), s = Math.sin(q[4]); const e = Math.hypot((dx * c + dz * s) / q[2], (dz * c - dx * s) / q[3]) + (nz(x, z, 1.9) - .5) * .4; ic = Math.max(ic, smooth(1.12 - e, 0, .35)); }
      const k = (j * W + i) * 4, D = this.data; D[k] = clamp(sn, 0, 1) * 255; D[k + 1] = clamp(wt, 0, 1) * 255; D[k + 2] = ic * 255; D[k + 3] = 255;
    }
  }

  // ---- meshes -----------------------------------------------------------------
  private strip(a: number, b: number, kind: number, cuts: number, h: (d: number) => number) {
    const n = Math.round(LOOP_LEN / 1.6), P: number[] = [], N: number[] = [], UV: number[] = [], K: number[] = [], I: number[] = [];
    for (let i = 0; i <= n; i++) { const s = i / n * LOOP_LEN, p = loopPoint(s); for (let j = 0; j <= cuts; j++) { const o = a + (b - a) * j / cuts; P.push(p.x + p.nx * o, h(o), p.z + p.nz * o); N.push(0, 1, 0); UV.push(o, s); K.push(kind); } }
    const w = cuts + 1; for (let i = 0; i < n; i++) for (let j = 0; j < cuts; j++) { const k = i * w + j; I.push(k, k + 1, k + w, k + 1, k + w + 1, k + w); }
    return this.geo(P, N, UV, K, I);
  }
  private geo(P: number[], N: number[] | null, UV: number[], K: number[], I: number[]) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I);
    if (N) g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); else g.computeVertexNormals(); return g;
  }
  private ground(mat: THREE.Material) {
    const parts = [this.strip(-ROAD, ROAD, 0, 2, () => 0), this.strip(ROAD, ROAD + .16, 3, 1, () => KERB), this.strip(-ROAD - .16, -ROAD, 3, 1, () => KERB),
      this.strip(ROAD + .16, ROAD + PAVE_O + .4, 1, 1, () => KERB), this.strip(-ROAD - PAVE_I, -ROAD - .16, 1, 1, () => KERB)];
    for (const s of [1, -1]) { const n = Math.round(LOOP_LEN / 1.6), P: number[] = [], N: number[] = [], UV: number[] = [], K: number[] = [], I: number[] = [];
      for (let i = 0; i <= n; i++) { const p = loopPoint(i / n * LOOP_LEN); for (const y of [0, KERB]) { P.push(p.x + p.nx * ROAD * s, y, p.z + p.nz * ROAD * s); N.push(-p.nx * s, .3, -p.nz * s); UV.push(ROAD, 0); K.push(3); } if (i < n) { const k = i * 2; s > 0 ? I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) : I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
      parts.push(this.geo(P, N, UV, K, I)); }
    // square + ramps
    const grid = (x0: number, z0: number, x1: number, z1: number, st: number, clipD: number, lift = 0) => { const nx = Math.round((x1 - x0) / st), nz = Math.round((z1 - z0) / st), P: number[] = [], UV: number[] = [], K: number[] = [], I: number[] = [];
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz, d = sdLoop(x, z); P.push(x, d > clipD ? this.height(x, z) - .3 : this.height(x, z) + lift, z); UV.push(9, 0); K.push(2); }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * (nx + 1) + i; I.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2); } return this.geo(P, null, UV, K, I); };
    const m = ROAD + PAVE_I; parts.push(grid(-HX + m - 2, -HZ + m - 2, HX - m + 2, HZ - m + 2, 1.5, -m + 1.3));
    for (const q of RAMPS) { const R = q.len + 2; parts.push(grid(q.x - R, q.z - R, q.x + R, q.z + R, .3, 1e9, -.012)); }
    for (const g of parts) { const me = new THREE.Mesh(g, mat); me.receiveShadow = true; this.group.add(me);
      this.world.createCollider(RAPIER.ColliderDesc.trimesh(g.attributes.position.array as Float32Array, new Uint32Array(g.index!.array)).setCollisionGroups(groups(GROUP.world, GROUP.rag | GROUP.prop)).setFriction(.45)); }
  }
  private wall(x: number, y: number, z: number, hx: number, hy: number, hz: number, yaw: number, dynOnly = false) {
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }).setFriction(.2).setCollisionGroups(groups(GROUP.world, dynOnly ? GROUP.rag | GROUP.prop : 0xffff)));
  }

  private buildings(r: () => number) {
    const signs = signAtlas(), inside = interiorAtlas();
    const S = (c: string, n: string, o = {}) => snowify(new THREE.MeshStandardMaterial({ map: tex(c, true), normalMap: tex(n), roughness: .92, ...o }));
    const mats: Record<string, THREE.MeshStandardMaterial> = {
      brick: S('brick_c.webp', 'brick_n.webp'), red: S('redbrick_c.webp', 'redbrick_n.webp'), stone: S('stone_c.webp', 'stone_n.webp'),
      trim: snowify(new THREE.MeshStandardMaterial({ color: 0xcfcac0, roughness: .8 })), dark: snowify(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: .5 })),
      roof: snowify(new THREE.MeshStandardMaterial({ color: 0x30343a, roughness: .8 }), { lo: .25, amount: 1.4 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x141a20, roughness: .12, metalness: .3 }),
      lit: new THREE.MeshStandardMaterial({ color: 0x3a2c1c, roughness: .35, emissive: 0xffa550, vertexColors: true, emissiveIntensity: .8 }),
      shop: new THREE.MeshStandardMaterial({ map: inside, roughness: .25, emissive: 0xffffff, emissiveMap: inside, emissiveIntensity: .8 }),
      sign: new THREE.MeshStandardMaterial({ map: signs, roughness: .5, emissive: 0xffffff, emissiveMap: signs, emissiveIntensity: .35 }),
    };
    this.winMats = [mats.lit, mats.shop, mats.sign];
    // frost creeping in from the pane edges
    for (const k of ['glass', 'lit', 'shop']) { const m = mats[k]; m.onBeforeCompile = s => { s.uniforms.uNoise = U.uNoise;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aPane; varying vec2 vPane;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvPane = aPane;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPane; uniform sampler2D uNoise;')
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        vec2 fp = min(vPane, 1. - vPane); float fr = texture2D(uNoise, vPane * .9 + .37).y; float frost = smoothstep(.19, .0, min(fp.x, fp.y * .7) - (fr - .5) * .35) * ${k === 'shop' ? '.55' : '.8'};
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .70, .78), frost); roughnessFactor = mix(roughnessFactor, .85, frost);`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= 1. - frost * .6;'); }; }
    type B = { p: number[]; n: number[]; u: number[]; c: number[]; q: number[] }; let bk: Record<string, B> = {};
    const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), nm = new THREE.Vector3(), ab = new THREE.Vector3(), ac = new THREE.Vector3();
    const quad = (k: string, a: number[], b: number[], c: number[], d: number[], uv: number[], col = [1, 1, 1]) => { const o = bk[k] ??= { p: [], n: [], u: [], c: [], q: [] };
      ab.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); ac.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]); nm.crossVectors(ab, ac).normalize().transformDirection(m4);
      const P = [a, b, c, a, c, d], T = [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]], Q = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]];
      P.forEach((e, i) => { v.set(e[0], e[1], e[2]).applyMatrix4(m4); o.p.push(v.x, v.y, v.z); o.n.push(nm.x, nm.y, nm.z); o.u.push(...T[i]); o.c.push(...col); o.q.push(...Q[i]); }); };
    const front = (k: string, x0: number, y0: number, x1: number, y1: number, z: number, uv?: number[], c?: number[]) => { if (x1 - x0 < .001 || y1 - y0 < .001) return; quad(k, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], uv ?? [x0 / 1.9, y0 / 1.9, x1 / 1.9, y1 / 1.9], c); };
    const box = (k: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c?: number[]) => { front(k, x0, y0, x1, y1, z1, undefined, c);
      quad(k, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [z0 / 1.9, y0 / 1.9, z1 / 1.9, y1 / 1.9], c); quad(k, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [z1 / 1.9, y0 / 1.9, z0 / 1.9, y1 / 1.9], c);
      quad(k, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [x0, z1, x1, z0], c); quad(k, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, z0, x1, z1], c); };
    const window = (wall: string, x: number, y: number, w: number, h: number, grand: boolean) => { const D = -.16, x0 = x - w / 2, x1 = x + w / 2, y1 = y + h;
      quad(wall, [x0, y, 0], [x0, y, D], [x0, y1, D], [x0, y1, 0], [0, 0, .1, 1]); quad(wall, [x1, y, D], [x1, y, 0], [x1, y1, 0], [x1, y1, D], [0, 0, .1, 1]); quad('trim', [x0, y1, D], [x1, y1, D], [x1, y1, 0], [x0, y1, 0], [0, 0, 1, .1]);
      const on = r() < .42, w2 = .55 + r() * .6; front(on ? 'lit' : 'glass', x0, y, x1, y1, D, undefined, on ? [w2, w2 * (.8 + r() * .25), w2 * (.6 + r() * .5)] : [1, 1, 1]);
      const f = .05, z = D + .035; for (const [a, b, c, d] of [[x0, y, x0 + f, y1], [x1 - f, y, x1, y1], [x0, y, x1, y + f], [x0, y1 - f, x1, y1], [x0, y + h / 2 - .03, x1, y + h / 2 + .03], [x - .018, y, x + .018, y1]]) front('trim', a, b, c, d, z);
      box('trim', x0 - .1, y - .1, -.02, x1 + .1, y, .13); box('trim', x0 - .1, y1, 0, x1 + .1, y1 + .2, .035); if (grand) box('trim', x0 - .2, y1 + .28, 0, x1 + .2, y1 + .4, .2); };
    const flush = () => { for (const k in bk) { const b = bk[k], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
        if (k === 'lit' || k === 'dark') g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); if (['glass', 'lit', 'shop'].includes(k)) g.setAttribute('aPane', new THREE.Float32BufferAttribute(b.q, 2));
        const me = new THREE.Mesh(g, mats[k]); me.castShadow = k !== 'glass' && k !== 'lit' && k !== 'shop'; me.receiveShadow = true; this.group.add(me); } bk = {}; };
    let s = 0, shop = 0, count = 0; const OFF = ROAD + PAVE_O + .1;
    while (s < LOOP_LEN - 3) {
      let w = 6 + r() * 3.4; if (LOOP_LEN - s - w < 6) w = LOOP_LEN - s;
      const a = loopPoint(s), b = loopPoint(s + w), ax = a.x + a.nx * OFF, az = a.z + a.nz * OFF, bx = b.x + b.nx * OFF, bz = b.z + b.nz * OFF, fw = Math.hypot(bx - ax, bz - az), hw = fw / 2;
      const cx = (ax + bx) / 2, cz = (az + bz) / 2, nx = -(a.nx + b.nx), nz = -(a.nz + b.nz), yaw = Math.atan2(nx, nz); s += w;
      m4.makeRotationY(yaw).setPosition(cx, KERB, cz); this.wall(cx - Math.sin(yaw) * 4, 6, cz - Math.cos(yaw) * 4, hw, 7, 4, yaw);
      const style = r(), wall = style < .45 ? 'brick' : style < .72 ? 'red' : 'stone', floors = 3 + (r() * 2.4 | 0), GH = 3.7, FH = 3 + r() * .35, bays = Math.max(2, Math.round(fw / 2.5)), bw = fw / bays, ww = bw * .46, top = GH + floors * FH, grand = wall === 'stone';
      const isShop = r() < .8;
      if (isShop) { // shopfront: stallriser, big warm window, door, fascia sign
        const c = [[.05, .09, .08], [.12, .03, .035], [.03, .05, .11], [.05, .05, .055], [.10, .075, .03], [.02, .08, .05]][shop % 6], dx = r() < .5 ? -hw + 1 : hw - 1, id = shop++ % SHOPS.length;
        const col = Math.floor(id % 2), row = Math.floor(id / 2), R = Math.ceil(SHOPS.length / 2); box('dark', -hw, 0, -.3, -hw + .22, GH - .1, .05, c); box('dark', hw - .22, 0, -.3, hw, GH - .1, .05, c);
        const wl = dx < 0 ? dx + .62 : -hw + .22, wr = dx < 0 ? hw - .22 : dx - .62, ia = (id * 7) % 4; box('dark', wl, 0, -.25, wr, .5, .0, c); front('shop', wl, .5, wr, 2.72, -.14, [(ia % 2) / 2 + .01, Math.floor(ia / 2) / 2 + .01, (ia % 2) / 2 + .49, Math.floor(ia / 2) / 2 + .49]);
        for (let i = 1, n = Math.round((wr - wl) / 1.5); i < n; i++) { const x = wl + (wr - wl) * i / n; box('dark', x - .03, .5, -.14, x + .03, 2.72, -.06, c); }
        const di = dx < 0 ? [-hw + .22, dx + .62] : [dx - .62, hw - .22]; box('dark', di[0], 0, -.5, di[1], 2.72, -.42, c); front('shop', di[0] + .16, .35, di[1] - .16, 2.5, -.41, [.05, .05, .2, .45]); box('dark', wl, 2.7, -.2, wr, 2.78, .02, c); box('dark', di[0], 2.7, -.5, di[1], 2.78, .02, c);
        front('sign', -hw + .24, 2.82, hw - .24, 3.42, .1, [col / 2, 1 - (row + 1) / R, (col + 1) / 2, 1 - row / R]); box('dark', -hw, 2.78, -.2, hw, 3.46, .09, c); box('trim', -hw, 3.46, -.1, hw, 3.6, .22);
        if (r() < .45) { const A = 1.05; quad('dark', [-hw + .3, 2.42, A], [hw - .3, 2.42, A], [hw - .3, 2.8, .1], [-hw + .3, 2.8, .1], [0, 0, 1, 1], c.map(q => q * 2.4)); front('dark', -hw + .3, 2.24, hw - .3, 2.42, A, undefined, c.map(q => q * 2.4)); }
        front(wall, -hw, 3.6, hw, GH, 0);
      } else { for (let i = 0; i < bays; i++) { const x = -hw + bw * (i + .5), x0 = x - bw / 2, x1 = x + bw / 2, door = i === (bays >> 1), W2 = door ? 1.1 : ww, y0 = door ? 0 : .95, y1 = door ? 2.5 : 2.85;
          front('stone', x0, 0, x - W2 / 2, GH, 0); front('stone', x + W2 / 2, 0, x1, GH, 0); front('stone', x - W2 / 2, 0, x + W2 / 2, y0, 0); front('stone', x - W2 / 2, y1, x + W2 / 2, GH, 0);
          if (door) { const c = [[.28, .02, .02], [.02, .06, .16], [.02, .11, .05], [.02, .02, .02]][r() * 4 | 0]; box('dark', x - .55, 0, -.2, x + .55, 2.12, -.12, c); front('lit', x - .5, 2.16, x + .5, 2.46, -.13, undefined, [1, .85, .6]); box('trim', x - .8, 2.5, 0, x + .8, 2.68, .5); box('trim', x - .7, 0, 0, x + .7, .15, .4); } else window('stone', x, y0, W2, y1 - y0, false); } }
      for (let f = 0; f < floors; f++) { const y = GH + f * FH, sill = .62, wh = FH - 1.22 + (f ? 0 : .15); for (let i = 0; i < bays; i++) { const x = -hw + bw * (i + .5); front(wall, x - bw / 2, y, x - ww / 2, y + FH, 0); front(wall, x + ww / 2, y, x + bw / 2, y + FH, 0); front(wall, x - ww / 2, y, x + ww / 2, y + sill, 0); front(wall, x - ww / 2, y + sill + wh, x + ww / 2, y + FH, 0); window(wall, x, y + sill, ww, wh, grand && f === 0); } if (f === 0 && r() < .5) box('trim', -hw, y + FH - .1, 0, hw, y + FH + .06, .09); }
      box('trim', -hw, top, -.2, hw, top + .16, .28); box(wall, -hw, top + .16, -.25, hw, top + .85, .0); box('trim', -hw, top + .85, -.3, hw, top + .95, .06);
      quad('roof', [-hw, top + .5, -.25], [hw, top + .5, -.25], [hw, top + 2.4, -4.5], [-hw, top + 2.4, -4.5], [0, 0, 1, 1]); for (const e of [-hw, hw]) { const q = [e, 0, -8]; e < 0 ? quad(wall, q, [e, 0, 0], [e, top + .85, 0], [e, top + 2.4, -8], [0, 0, 4, 6]) : quad(wall, [e, 0, 0], q, [e, top + 2.4, -8], [e, top + .85, 0], [0, 0, 4, 6]); }
      const chx = -hw + .7; box(wall, chx - .6, top + .8, -3.4, chx + .6, top + 3.6, -2.7); box('trim', chx - .68, top + 3.6, -3.48, chx + .68, top + 3.72, -2.62); for (let i = -1; i < 2; i++) box('dark', chx + i * .36 - .11, top + 3.72, -3.2, chx + i * .36 + .11, top + 4.15, -2.98, [.32, .13, .07]);
      if (r() < .4) { v.set(chx, top + 4.2, -3.1).applyMatrix4(m4); this.steam.push(v.clone()); }
      if (++count % 9 === 0) flush();
    }
    flush();
  }

  private furniture(r: () => number, models: THREE.Object3D, zeb: number[]) {
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    const inst = (g: THREE.BufferGeometry, m: THREE.Material, L: { x: number; y?: number; z: number; yaw?: number; s?: number }[], shadow = true) => { const I = new THREE.InstancedMesh(g, m, L.length); L.forEach((p, i) => I.setMatrixAt(i, M.compose(V.set(p.x, p.y ?? KERB, p.z), Q.setFromAxisAngle(up, p.yaw ?? 0), one.setScalar(p.s ?? 1)))); I.castShadow = shadow; I.receiveShadow = true; I.computeBoundingSphere(); this.group.add(I); return I; };
    const split = (g: THREE.BufferGeometry, m: THREE.Material, L: any[], shadow = true) => { const c = new Map<string, any[]>(); for (const p of L) { const k = Math.floor((p.x + 200) / 68) + (p.z > 0 ? 'n' : 's'); (c.get(k) ?? c.set(k, []).get(k)!).push(p); } for (const l of c.values()) inst(g, m, l, shadow); };
    const at = (s: number, o: number) => { const p = loopPoint(s); return { x: p.x + p.nx * o, z: p.z + p.nz * o, yaw: Math.atan2(p.tx, p.tz), nx: p.nx, nz: p.nz }; };
    const cyl = (r0: number, r1: number, h: number, y: number, n = 10) => { const g = new THREE.CylinderGeometry(r1, r0, h, n); g.translate(0, y + h / 2, 0); return g; };
    const iron = snowify(new THREE.MeshStandardMaterial({ color: 0x0d1210, roughness: .45, metalness: .6 }));
    // lamp posts (heritage lantern)
    const post = mergeGeometries([cyl(.17, .15, .25, 0), cyl(.12, .1, .7, .25), cyl(.075, .055, 3.4, .95), cyl(.1, .1, .08, 2.4), cyl(.05, .16, .14, 4.35, 6), cyl(.24, .05, .22, 5.05, 6), cyl(.03, .03, .14, 5.27, 6), new THREE.BoxGeometry(.8, .03, .03).translate(0, 4.1, 0)]);
    this.lampMat = new THREE.MeshStandardMaterial({ color: 0xfff0d0, emissive: 0xffb765, emissiveIntensity: 0, roughness: .3 });
    const L = []; for (let i = 0, n = Math.round(LOOP_LEN / 21); i < n; i++) { const s = i / n * LOOP_LEN + 4; const p = at(s, i % 2 ? ROAD + .55 : -ROAD - .5); L.push(p); this.lamps.push(new THREE.Vector3(p.x, 4.85, p.z)); this.wall(p.x, 1.5, p.z, .1, 1.5, .1, 0); }
    split(post, iron, L); inst(cyl(.12, .2, .56, 4.49, 6), this.lampMat, L, false);
    const glow = new THREE.CanvasTexture(radial()); this.pool = inst(new THREE.PlaneGeometry(15, 15).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glow, color: 0xffa04a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), L.map(p => ({ ...p, y: KERB + .05 })), false); this.pool.receiveShadow = false;
    // railings round the square, with gaps to ride through
    const rail = mergeGeometries([new THREE.BoxGeometry(2, .035, .03).translate(0, .18, 0), new THREE.BoxGeometry(2, .035, .03).translate(0, .98, 0), ...Array.from({ length: 13 }, (_, i) => cyl(.011, .011, 1.12, .03, 5).translate(-1 + (i + .5) * 2 / 13, 0, 0)), cyl(.03, .03, 1.25, 0, 6).translate(-1, 0, 0)]);
    const RL = []; const n = Math.floor(LOOP_LEN / 2.02); for (let i = 0; i < n; i++) { const s = (i + .5) / n * LOOP_LEN, p = at(s, -ROAD - PAVE_I); const gap = Math.abs(p.x) > HX - 9 ? Math.abs(p.z) < 7 : Math.abs(p.x + 4) < 8 || Math.abs(p.x - 60) < 7 || Math.abs(p.x + 75) < 7; if (gap) continue; RL.push({ ...p, yaw: p.yaw + Math.PI / 2 }); this.wall(p.x, .6, p.z, .05, .6, 1.02, p.yaw); }
    split(rail, iron, RL);
    // bare trees
    const bark = snowify(new THREE.MeshStandardMaterial({ color: 0x3a3029, roughness: .95 }), { lo: .3 }); const kinds = [1, 2, 3].map(k => treeGeo(rng(k * 77))); const TL: any[][] = [[], [], []];
    for (let i = 0; i < 46; i++) { const x = (r() - .5) * 2 * (HX - 16), z = (r() - .5) * 2 * (HZ - 14); if (Math.abs(z - Math.sin(x * .05) * 6) < 3.4 || Math.abs(x + 4 + Math.sin(z * .1) * 3) < 3.4 || Math.hypot((x - 10) / 11, (z - 9) / 7) < 1.2 || RAMPS.some(q => Math.hypot(x - q.x, z - q.z) < 12)) continue; TL[i % 3].push({ x, z, y: this.height(x, z) - .05, yaw: r() * 6, s: .8 + r() * .5 }); this.wall(x, 1.5, z, .2, 1.5, .2, 0); }
    TL.forEach((l, i) => l.length && split(kinds[i], bark, l));
    // festive strings across the road
    const bulbs: any[] = [], wire: THREE.BufferGeometry[] = []; const cols = [0xffd27a, 0xff5a3c, 0x58d6ff, 0xffd27a, 0x7dff8a]; const bc: THREE.Color[] = [];
    for (let i = 0; i < 20; i++) { const s = (i + .5) / 20 * LOOP_LEN, a = at(s, ROAD + PAVE_O), b = at(s, -ROAD - .5), pts = []; for (let k = 0; k <= 26; k++) { const t = k / 26, y = 6.6 - Math.sin(t * Math.PI) * 1.25 - t * .9; const q = new THREE.Vector3(a.x + (b.x - a.x) * t, y, a.z + (b.z - a.z) * t); pts.push(q); if (k % 1 === 0) { bulbs.push({ x: q.x, y: y - .07, z: q.z }); bc.push(new THREE.Color(cols[k % 5])); } } wire.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, .012, 3)); }
    this.group.add(new THREE.Mesh(mergeGeometries(wire), iron));
    this.bulbMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffffff, emissiveIntensity: 1 }); this.bulbMat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#ifdef USE_COLOR\n totalEmissiveRadiance *= vColor.rgb;\n#endif\n#ifdef USE_INSTANCING_COLOR\n totalEmissiveRadiance *= vColor.rgb;\n#endif'); };
    const bi = inst(new THREE.SphereGeometry(.055, 6, 5), this.bulbMat, bulbs, false); bc.forEach((c, i) => bi.setColorAt(i, c));
    // belisha beacons
    const BB: any[] = []; for (const s of zeb) for (const o of [ROAD + .4, -ROAD - .4]) { const p = at(s + 2.3, o); BB.push(p); this.wall(p.x, 1.3, p.z, .06, 1.3, .06, 0); }
    const stripes = Array.from({ length: 8 }, (_, i) => cyl(.045, .045, .33, i * .33)); const bw = (k: number) => mergeGeometries(stripes.filter((_, i) => i % 2 === k));
    inst(bw(0), new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: .5 }), BB); inst(bw(1), new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: .5 }), BB); inst(new THREE.SphereGeometry(.17, 14, 10).translate(0, 2.78, 0), this.beacon, BB, false);
    // parked vehicles
    const PC = [0x6d100d, 0x142238, 0x8f9499, 0x0d0e10, 0x20382b, 0xb9bdc1, 0x3d4a58, 0x7a5a12, 0x4a1f38, 0x2d5f7a], kinds2 = ['Hatch', 'Saloon', 'Estate', 'SUV', 'Micro', 'Hatch', 'Cab', 'Van']; let last = '';
    for (let s = 10; s < LOOP_LEN; s += 6.3) { const x = loopPoint(s).x; if (r() < .34 || zeb.some(z => Math.abs(s - z) < 9) || Math.abs(x) > HX - CR || Math.abs(x + 4) < 9 || Math.abs(x - 60) < 8 || Math.abs(x + 75) < 9) continue;
      let k = last; while (k === last) k = kinds2[r() * kinds2.length | 0]; last = k; const p = at(s, -ROAD + 1.08), flip = r() < .3 ? Math.PI : 0;
      this.cars.add(k, p.x, 0, p.z, p.yaw + Math.PI + flip + (r() - .5) * .07, new THREE.Color(k === 'Cab' ? (r() < .7 ? 0x060607 : 0x3a0d18) : k === 'Van' ? (r() < .7 ? 0xc4c7c9 : 0x1d3a5c) : PC[r() * PC.length | 0]), r() < .85);
      const l = VEHICLES[k]; this.wall(p.x, .8, p.z, l.w / 2, .8, l.l / 2, p.yaw); }
    this.group.add(this.cars.group);
    // phone boxes
    const box = models.getObjectByName('PhoneBox')!, bm = vehicleMaterial(), PB = [52, 58, 300, 412].map(s => at(s, ROAD + .85)); inst(bakeMaterials(box), bm, PB); for (const p of PB) this.wall(p.x, 1.2, p.z, .47, 1.2, .47, p.yaw);
    this.loose(r, at);
  }
  beacon = new THREE.MeshStandardMaterial({ color: 0xff9a1a, emissive: 0xff8a10, emissiveIntensity: 1, roughness: .4 });
  /** things that exist to be ridden into */
  private loose(r: () => number, at: (s: number, o: number) => { x: number; z: number; yaw: number }) {
    const one = vehicleMaterial(); const add = (raw: THREE.Object3D, kind: string, x: number, z: number, y: number, col: RAPIER.ColliderDesc, mass: number) => { const obj = new THREE.Mesh(bakeMaterials(raw), one); obj.receiveShadow = true; const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setLinearDamping(.25).setAngularDamping(.6).setCanSleep(true)); this.world.createCollider(col.setMass(mass).setFriction(.6).setRestitution(.2).setCollisionGroups(groups(GROUP.prop, 0xffff)), b); b.sleep(); obj.traverse(o => { o.castShadow = true; }); this.group.add(obj); obj.position.set(x, y, z); this.props.push({ body: b, obj, kind, alive: true }); };
    const orange = new THREE.MeshStandardMaterial({ color: 0xff4a10, roughness: .6 }), white = snowify(new THREE.MeshStandardMaterial({ color: 0xe9eff6, roughness: .95, normalMap: tex('snow_n.webp') })), black = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: .8 }), refl = new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: .3 });
    for (let i = 0; i < 9; i++) { const p = at(118 + i * 2.6, 1.5 + Math.sin(i * 1.6) * 1.1), g = new THREE.Group(); const c = new THREE.Mesh(new THREE.CylinderGeometry(.035, .15, .6, 16), orange), b = new THREE.Mesh(new THREE.BoxGeometry(.38, .05, .38), black), h = new THREE.Mesh(new THREE.CylinderGeometry(.078, .112, .17, 16), refl); h.position.y = .03; b.position.y = -.31; h.scale.setScalar(1.03); g.add(c, b, h); add(g, 'cone', p.x, p.z, .34, RAPIER.ColliderDesc.cone(.33, .17), 3); }
    const bin = new THREE.LatheGeometry([[.0, -.5], [.24, -.5], [.29, .42], [.31, .42], [.31, .48], [.2, .56], [0, .58]].map(p => new THREE.Vector2(p[0], p[1])), 18), binM = snowify(new THREE.MeshStandardMaterial({ color: 0x1b1d1f, roughness: .55 }), { lo: .5 });
    for (let i = 0; i < 12; i++) { const p = at(30 + i * 47 + r() * 8, ROAD + PAVE_O - .55); add(new THREE.Mesh(bin, binM), 'bin', p.x, p.z, KERB + .51, RAPIER.ColliderDesc.cylinder(.5, .29), 9); }
    const coal = new THREE.MeshStandardMaterial({ color: 0x060606, roughness: .7 });
    for (const [x, z] of [[-22, 14], [-20, 12.4], [48, -14], [70, 14], [-60, -12], [22, -18], [95, -10], [-90, 9]]) { const g = new THREE.Group(); for (const [y, s] of [[-.45, .46], [.18, .32], [.62, .21]]) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 3), white); m.position.y = y; g.add(m); }
      const nose = new THREE.Mesh(new THREE.ConeGeometry(.035, .24, 8), orange); nose.rotation.x = Math.PI / 2; nose.position.set(0, .62, .3); g.add(nose); for (const a of [-.07, .07]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.026, 6, 5), coal); e.position.set(a, .69, .185); g.add(e); } for (const y of [.08, .22, .34]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.024, 6, 5), coal); e.position.set(0, y, .31); g.add(e); }
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(.03, .14, .42, 14), orange); cone.position.y = 1.0; cone.rotation.z = .18; g.add(cone); add(g, 'snowman', x, z, this.height(x, z) + .88, RAPIER.ColliderDesc.capsule(.45, .38), 16); }
  }
  reset(p: { body: RAPIER.RigidBody; obj: THREE.Object3D; alive: boolean }) { p.alive = false; p.obj.visible = false; p.body.setEnabled(false); }
  update(t: number, night: number) {
    for (const p of this.props) if (p.alive && !p.body.isSleeping()) { const a = p.body.translation(), q = p.body.rotation(); p.obj.position.set(a.x, a.y, a.z); p.obj.quaternion.set(q.x, q.y, q.z, q.w); }
    this.lampMat.emissiveIntensity = night * 7; (this.pool.material as THREE.MeshBasicMaterial).opacity = night * .22; this.pool.visible = night > .01; this.bulbMat.emissiveIntensity = 1.2 + night * 2.6;
    this.beacon.emissiveIntensity = (t % 1.6 < .8 ? 3.2 : .15) * (.5 + night * .6); this.winMats[0].emissiveIntensity = .10 + night * 1.25; this.winMats[1].emissiveIntensity = .62 + night * .95; this.winMats[2].emissiveIntensity = .18 + night * .75;
  }
}
function radial() { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!, g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, '#fff'); g.addColorStop(.25, '#8a8a8a'); g.addColorStop(.6, '#222'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return c; }
function treeGeo(r: () => number) {
  const out: THREE.BufferGeometry[] = [], d = new THREE.Vector3();
  const grow = (p: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, lv: number) => { const pts = [p.clone()]; const q = p.clone(), v = dir.clone(); const k = lv < 2 ? 3 : 2; for (let i = 0; i < k; i++) { v.add(d.set(r() - .5, (r() - .3) * .5, r() - .5).multiplyScalar(.32)).normalize(); q.addScaledVector(v, len / k); pts.push(q.clone()); }
    const seg = lv < 2 ? 6 : lv < 3 ? 4 : 3, g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), k, rad, seg); const a = g.attributes.position, w = seg + 1; for (let i = 0; i < a.count; i++) { const t = Math.floor(i / w) / k, c = pts[Math.min(k, Math.floor(i / w))], s = 1 - t * .45; a.setXYZ(i, c.x + (a.getX(i) - c.x) * s, c.y + (a.getY(i) - c.y) * s, c.z + (a.getZ(i) - c.z) * s); } out.push(g);
    if (lv >= 4) return; const n = lv === 0 ? 4 : 3; for (let i = 0; i < n; i++) { const an = i / n * 6.28 + r() * 1.5, sp = .55 + r() * .5; d.set(Math.cos(an) * sp, .55 + r() * .5, Math.sin(an) * sp).normalize(); const nd = v.clone().lerp(d, .68).normalize(); grow(pts[k - (i && r() < .4 ? 1 : 0)], nd, len * (.62 + r() * .16), rad * .52, lv + 1); } };
  grow(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 3, .2, 0); return mergeGeometries(out);
}
