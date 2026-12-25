import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { snowify } from './shared';
export const VEHICLES: Record<string, { l: number; w: number }> = { Hatch: { l: 4.05, w: 1.78 }, Saloon: { l: 4.75, w: 1.84 }, Estate: { l: 4.72, w: 1.82 }, SUV: { l: 4.5, w: 1.9 }, Micro: { l: 3.55, w: 1.64 }, Cab: { l: 4.85, w: 1.88 }, Van: { l: 5.4, w: 2 } };
/** meshopt stores quantised attributes; make them plain floats before baking transforms */
export function toFloat(g: THREE.BufferGeometry) { for (const n of Object.keys(g.attributes)) { const a = g.attributes[n] as THREE.BufferAttribute; if (n === 'skinIndex' || (a.array instanceof Float32Array && !(a as any).isInterleavedBufferAttribute)) continue; const o = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) o[i * a.itemSize + k] = a.getComponent(i, k); g.setAttribute(n, new THREE.BufferAttribute(o, a.itemSize)); } return g; }
/** Folds every material into vertex attributes so a whole vehicle type is one draw call. aMat = roughness, metalness, paint mask, glow */
export function bakeMaterials(root: THREE.Object3D) {
  root.updateWorldMatrix(true, true); const out: THREE.BufferGeometry[] = [];
  root.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; const src = m.material as THREE.MeshStandardMaterial, g = toFloat(m.geometry.clone()).applyMatrix4(m.matrixWorld), n = g.attributes.position.count;
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const c = new Float32Array(n * 3), a = new Float32Array(n * 4), glow = src.name === 'drl' || src.name === 'boxglow' ? 1 : src.name === 'taxilight' ? .35 : 0, e = glow ? src.emissive : src.color;
    for (let i = 0; i < n; i++) { c.set([e.r, e.g, e.b], i * 3); a.set([src.roughness, src.metalness, src.name === 'carpaint' ? 1 : 0, glow], i * 4); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(a, 4)); out.push(g.index ? g : g); });
  return mergeGeometries(out)!;
}
export function vehicleMaterial() {
  const m = snowify(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 1.25 }), { amount: .5, lo: .62 }), prev = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { prev.call(m, s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMat; varying vec4 vMat;\n#ifdef USE_INSTANCING\nattribute vec3 aPaint;\n#endif\nvarying vec3 vPaint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat; vPaint = vec3(1.);\n#ifdef USE_INSTANCING\nvPaint = aPaint;\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vMat; varying vec3 vPaint;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(vec3(1.), vPaint, vMat.z);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMat.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vMat.w * 1.4;'); };
  m.customProgramCacheKey = () => 'vehicle'; return m;
}
interface Slot { m: THREE.Matrix4; p: THREE.Vector3; paint: THREE.Color; snow: boolean }
/** Parked vehicles: detailed shells near the camera, light ones beyond. */
export class Fleet {
  group = new THREE.Group(); private kinds = new Map<string, { slots: Slot[]; hi: THREE.InstancedMesh; lo: THREE.InstancedMesh; snow: THREE.InstancedMesh }>(); private mat = vehicleMaterial(); private t = 0;
  private snowMat = new THREE.MeshStandardMaterial({ color: 0xdfe6f0, roughness: .95 });
  constructor(models: THREE.Object3D) {
    for (const k of Object.keys(VEHICLES)) { const mk = (n: string, mt: THREE.Material, cap: number) => { const g = bakeMaterials(models.getObjectByName(n)!), I = new THREE.InstancedMesh(g, mt, cap); g.setAttribute('aPaint', new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3)); I.frustumCulled = false; I.count = 0; I.receiveShadow = true; this.group.add(I); return I; };
      const hi = mk(k, this.mat, 8), lo = mk(k + '_lo', this.mat, 32), snow = mk(k + '_snow', this.snowMat, 40); hi.castShadow = lo.castShadow = true; this.kinds.set(k, { slots: [], hi, lo, snow }); }
  }
  add(k: string, x: number, y: number, z: number, yaw: number, paint: THREE.Color, snow: boolean) { this.kinds.get(k)!.slots.push({ m: new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z), p: new THREE.Vector3(x, y, z), paint, snow }); this.t = 0; }
  update(cam: THREE.Vector3, dt: number, near = 20, far = 170) {
    if ((this.t -= dt) > 0) return; this.t = .3;
    for (const { slots, hi, lo, snow } of this.kinds.values()) { let h = 0, l = 0, s = 0;
      const put = (I: THREE.InstancedMesh, i: number, q: Slot) => { I.setMatrixAt(i, q.m); (I.geometry.attributes.aPaint as THREE.BufferAttribute).setXYZ(i, q.paint.r, q.paint.g, q.paint.b); };
      for (const q of slots) { const d = q.p.distanceTo(cam); if (d > far) continue; if (d < near && h < 8) put(hi, h++, q); else if (l < 32) put(lo, l++, q); if (q.snow && s < 40) put(snow, s++, q); }
      hi.count = h; lo.count = l; snow.count = s; for (const I of [hi, lo, snow]) { I.instanceMatrix.needsUpdate = true; I.geometry.attributes.aPaint.needsUpdate = true; I.visible = I.count > 0; } }
  }
}
