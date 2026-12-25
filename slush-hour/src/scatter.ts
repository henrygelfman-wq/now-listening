import * as THREE from 'three';
export interface Spot { x: number; y: number; z: number; yaw: number; s?: number; kind?: number }
/** Thousands of placed objects, only the visible ones drawn: near version, far version, nothing beyond. */
export class Scatter {
  cells = new Map<string, Spot[]>(); meshes: { m: THREE.InstancedMesh; near: number; far: number; kind: number }[] = []; private t = Math.random() * .2;
  constructor(private group: THREE.Group, private size = 64) { }
  mesh(g: THREE.BufferGeometry, mat: THREE.Material, cap: number, near: number, far: number, shadow = false, kind = -1) { const m = new THREE.InstancedMesh(g, mat, cap); m.frustumCulled = false; m.count = 0; m.castShadow = shadow; m.receiveShadow = shadow; this.group.add(m); this.meshes.push({ m, near, far, kind }); return m; }
  add(p: Spot) { const k = Math.floor(p.x / this.size) + ',' + Math.floor(p.z / this.size); (this.cells.get(k) ?? this.cells.set(k, []).get(k)!).push(p); }
  /** forget everything in a square of half-width h */
  drop(x: number, z: number, h: number) { for (let i = Math.floor((x - h) / this.size); i < (x + h) / this.size; i++) for (let j = Math.floor((z - h) / this.size); j < (z + h) / this.size; j++) this.cells.delete(i + ',' + j); }
  private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private P = new THREE.Vector3(); private S = new THREE.Vector3(); private static Y = new THREE.Vector3(0, 1, 0);
  update(cam: THREE.Vector3, fwd: THREE.Vector3, dt: number, onNear?: (p: Spot, d: number) => void) { if ((this.t -= dt) > 0) return; this.t = .22; let R = 0; for (const q of this.meshes) { q.m.count = 0; R = Math.max(R, q.far); } const s = this.size, i0 = Math.floor((cam.x - R) / s), i1 = Math.floor((cam.x + R) / s), j0 = Math.floor((cam.z - R) / s), j1 = Math.floor((cam.z + R) / s);
    // nearest cells first, so when a cap is reached it's the distant ones that go
    const c: [number, Spot[]][] = []; for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const l = this.cells.get(i + ',' + j); if (l) { const dx = (i + .5) * s - cam.x, dz = (j + .5) * s - cam.z; c.push([dx * dx + dz * dz, l]); } } c.sort((a, b) => a[0] - b[0]);
    for (const [, l] of c) for (const p of l) { const dx = p.x - cam.x, dz = p.z - cam.z, d = Math.hypot(dx, dz); if (d > R) continue; onNear?.(p, d); if (d > 28 && dx * fwd.x + dz * fwd.z < d * .25) continue; let M: THREE.Matrix4 | null = null; for (const q of this.meshes) if (d >= q.near && d < q.far && (q.kind < 0 || q.kind === p.kind) && q.m.count < q.m.instanceMatrix.count) { M ??= this.M.compose(this.P.set(p.x, p.y, p.z), this.Q.setFromAxisAngle(Scatter.Y, p.yaw), this.S.setScalar(p.s ?? 1)); q.m.setMatrixAt(q.m.count++, M); } }
    for (const q of this.meshes) { q.m.instanceMatrix.needsUpdate = true; q.m.visible = q.m.count > 0; } }
}
