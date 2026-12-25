import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export interface Mat { c: number; r?: number; m?: number; glow?: number }
const M4 = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
/** Collects modelled parts into one vertex-coloured mesh, drawn with vehicleMaterial(). */
export class Kit {
  parts: THREE.BufferGeometry[] = []; base = new THREE.Matrix4();
  geo(g: THREE.BufferGeometry, mt: Mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s: number | number[] = 1) {
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); const n = g.attributes.position.count, c = new Float32Array(n * 3), a = new Float32Array(n * 4); C.setHex(mt.c); for (let i = 0; i < n; i++) { c.set([C.r, C.g, C.b], i * 3); a.set([mt.r ?? .85, mt.m ?? 0, 0, mt.glow ?? 0], i * 4); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(a, 4)); if (typeof s === 'number') S.setScalar(s); else S.set(s[0], s[1], s[2]); g.applyMatrix4(M4.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S)).applyMatrix4(this.base); this.parts.push(g); return this; }
  /** box from its bottom centre */
  box(mt: Mat, w: number, h: number, d: number, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) { return this.geo(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), mt, x, y, z, rx, ry, rz); }
  /** tapered column from its bottom centre */
  cyl(mt: Mat, r0: number, r1: number, h: number, x = 0, y = 0, z = 0, n = 10, ry = 0) { return this.geo(new THREE.CylinderGeometry(r1, r0, h, n).translate(0, h / 2, 0), mt, x, y, z, 0, ry); }
  ball(mt: Mat, rx: number, ry: number, rz: number, x: number, y: number, z: number, n = 10, ax = 0, ay = 0) { return this.geo(new THREE.SphereGeometry(1, n, Math.ceil(n * .7)), mt, x, y, z, ax, ay, 0, [rx, ry, rz]); }
  /** round bar between two points */
  bar(mt: Mat, r: number, a: number[], b: number[], n = 5) { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); const g = new THREE.CylinderGeometry(r, r, l, n).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); return this.geo(g, mt, a[0], a[1], a[2]); }
  build() { const g = mergeGeometries(this.parts)!; this.parts = []; return g; }
  mesh(mat: THREE.Material, shadow = true) { const m = new THREE.Mesh(this.build(), mat); m.castShadow = shadow; m.receiveShadow = true; return m; }
}
/** Plain quads with per-vertex colour, for walls, roofs and railings that come straight from the map. */
export class Quads {
  p: number[] = []; n: number[] = []; c: number[] = []; a: number[] = []; i: number[] = []; private col = [1, 1, 1]; private mt = [.9, 0, 0, 0];
  mat(c: number, r = .9, m = 0, glow = 0) { C.setHex(c); this.col = [C.r, C.g, C.b]; this.mt = [r, m, 0, glow]; return this; }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(...this.col); this.a.push(...this.mt); return this.p.length / 3 - 1; }
  /** corners anticlockwise from the visible side */
  quad(a: number[], b: number[], c: number[], d: number[]) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; const k = this.p.length / 3; for (const q of [a, b, c, d]) this.vert(q[0], q[1], q[2], nx, ny, nz); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  /** upright slab along a→b, `t` thick, following separate heights at each end */
  slab(ax: number, az: number, bx: number, bz: number, ya: number, yb: number, h0: number, h1: number, t: number) { const L = Math.hypot(bx - ax, bz - az) || 1, ox = -(bz - az) / L * t / 2, oz = (bx - ax) / L * t / 2; const A = (y: number, s: number) => [ax + ox * s, ya + y, az + oz * s], B = (y: number, s: number) => [bx + ox * s, yb + y, bz + oz * s];
    this.quad(A(h0, 1), B(h0, 1), B(h1, 1), A(h1, 1)); this.quad(B(h0, -1), A(h0, -1), A(h1, -1), B(h1, -1)); this.quad(A(h1, 1), B(h1, 1), B(h1, -1), A(h1, -1)); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.a, 4)); g.setIndex(this.i); return g; }
}
