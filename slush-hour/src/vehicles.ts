import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { snowify } from './shared';
export const VEHICLES: Record<string, { l: number; w: number }> = { Hatch: { l: 4.05, w: 1.78 }, Saloon: { l: 4.75, w: 1.84 }, Estate: { l: 4.72, w: 1.82 }, SUV: { l: 4.5, w: 1.9 }, Micro: { l: 3.55, w: 1.64 }, Cab: { l: 4.85, w: 1.88 }, Van: { l: 5.4, w: 2 }, Bus: { l: 10.4, w: 2.5 } };
/** meshopt stores quantised attributes; make them plain floats before baking transforms */
export function toFloat(g: THREE.BufferGeometry) { for (const n of Object.keys(g.attributes)) { const a = g.attributes[n] as THREE.BufferAttribute; if (n === 'skinIndex' || (a.array instanceof Float32Array && !(a as any).isInterleavedBufferAttribute)) continue; const o = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) o[i * a.itemSize + k] = a.getComponent(i, k); g.setAttribute(n, new THREE.BufferAttribute(o, a.itemSize)); } return g; }
/** Folds every material into vertex attributes so a whole vehicle type is one draw call. aMat = roughness, metalness, paint mask, glow */
export function bakeMaterials(root: THREE.Object3D) {
  root.updateWorldMatrix(true, true); const out: THREE.BufferGeometry[] = [];
  root.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; const src = m.material as THREE.MeshStandardMaterial, g = toFloat(m.geometry.clone()).applyMatrix4(m.matrixWorld), n = g.attributes.position.count;
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const c = new Float32Array(n * 3), a = new Float32Array(n * 4), glow = src.name === 'drl' || src.name === 'boxglow' ? 1 : src.name === 'taxilight' ? .35 : 0, e = glow ? src.emissive : src.color;
    for (let i = 0; i < n; i++) { c.set([e.r, e.g, e.b], i * 3); a.set([src.roughness, src.metalness, src.name === 'carpaint' ? 1 : 0, glow], i * 4); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(a, 4)); if (!g.index) g.setIndex([...Array(n).keys()]); out.push(g); });
  return mergeGeometries(out)!;
}
export function vehicleMaterial(coat = false) {
  const o = { vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 1.35 }; const m = snowify(coat ? new THREE.MeshPhysicalMaterial({ ...o, clearcoat: 1, clearcoatRoughness: .13 }) : new THREE.MeshStandardMaterial(o), { amount: .5, lo: .84 }), prev = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { prev.call(m, s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMat; varying vec4 vMat;\n#ifdef USE_INSTANCING\nattribute vec3 aPaint;\n#endif\nvarying vec3 vPaint, vObj, vObjN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat; vObj = position; vObjN = normal; vPaint = vec3(1.);\n#ifdef USE_INSTANCING\nvPaint = aPaint;\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vMat; varying vec3 vPaint, vObj, vObjN;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 pc = vPaint; if (vPaint.r > 1.5) { // Thames Constabulary: white, with blue and lime checks down the sides
          pc = vec3(.78,.80,.82); if (vPaint.r > 2.5) pc = vec3(.012,.014,.02); float sd = step(.5, abs(vObjN.x)), y = vObj.y; vec2 g = floor(vec2(vObj.z*2.6, y*4.2)); float ck = mod(g.x+g.y, 2.); float band = step(.48,y)*step(y,.955)*sd; pc = mix(pc, mix(vec3(.01,.05,.42), vec3(.52,.78,.05), ck), band*step(vPaint.r,2.5)); pc = mix(pc, vec3(.85,.35,.02), step(2.5,vPaint.r)*step(.70,y)*step(y,.80)*sd); }
          diffuseColor.rgb *= mix(vec3(1.), pc, vMat.z); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMat.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vMat.w * 1.4;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= vMat.z * (1. - snowK);\n#endif'); };
  m.customProgramCacheKey = () => 'vehicle' + coat; return m;
}
interface Slot { b: THREE.Matrix4; m: THREE.Matrix4; p: THREE.Vector3; paint: THREE.Color; snow: boolean }
/** Parked vehicles: detailed shells near the camera, light ones beyond. */
export class Fleet {
  group = new THREE.Group(); private kinds = new Map<string, { slots: Slot[]; hi: THREE.InstancedMesh; lo: THREE.InstancedMesh; snow: THREE.InstancedMesh }>(); private mat = vehicleMaterial(); private shiny = vehicleMaterial(true); private t = 0;
  private snowMat = new THREE.MeshStandardMaterial({ color: 0xdfe6f0, roughness: .95 });
  constructor(models: THREE.Object3D) {
    for (const k of Object.keys(VEHICLES)) { const mk = (n: string, mt: THREE.Material, cap: number) => { const g = bakeMaterials(models.getObjectByName(n)!), I = new THREE.InstancedMesh(g, mt, cap); g.setAttribute('aPaint', new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3)); I.frustumCulled = false; I.count = 0; I.receiveShadow = true; this.group.add(I); return I; };
      const hi = mk(k, this.shiny, 8), lo = mk(k + '_lo', this.mat, 32), snow = mk(k + '_snow', this.snowMat, 40); hi.castShadow = lo.castShadow = true; this.kinds.set(k, { slots: [], hi, lo, snow }); }
  }
  private blob = (() => { const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, vertexShader: 'varying vec2 q; void main(){ q=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 q; void main(){ vec2 d=abs(q); float a=(1.-smoothstep(.55,1.,d.x))*(1.-smoothstep(.72,1.,d.y)); gl_FragColor=vec4(.01,.012,.018,a*.78); }' }), 160); m.frustumCulled = false; m.count = 0; this.group.add(m); return m; })();
  get shade() { return this.blob; } meshes() { return this.kinds.entries(); }
  private size = new Map<string, number[]>();
  add(k: string, x: number, y: number, z: number, yaw: number, paint: THREE.Color, snow: boolean, pitch = 0) { const K = this.kinds.get(k)!; let q = this.size.get(k); if (!q) { const b = K.lo.geometry; b.computeBoundingBox(); const c = b.boundingBox!; this.size.set(k, q = [(c.max.x - c.min.x) * 1.25, (c.max.z - c.min.z) * 1.16, (c.max.z + c.min.z) / 2]); }
    const m = new THREE.Matrix4().makeRotationY(yaw).multiply(new THREE.Matrix4().makeRotationX(pitch)).setPosition(x, y, z), b = m.clone().multiply(new THREE.Matrix4().makeTranslation(0, .02, q[2])).scale(new THREE.Vector3(q[0], 1, q[1])); const s: Slot = { b, m, p: new THREE.Vector3(x, y, z), paint, snow }; K.slots.push(s); this.t = 0; return () => { K.slots.splice(K.slots.indexOf(s), 1); this.t = 0; }; }
  update(cam: THREE.Vector3, dt: number, near = 20, far = 170, fwd?: THREE.Vector3) {
    if ((this.t -= dt) > 0) return; this.t = .2; let bl = 0;
    for (const { slots, hi, lo, snow } of this.kinds.values()) { let h = 0, l = 0, s = 0;
      const put = (I: THREE.InstancedMesh, i: number, q: Slot) => { I.setMatrixAt(i, q.m); (I.geometry.attributes.aPaint as THREE.BufferAttribute).setXYZ(i, q.paint.r, q.paint.g, q.paint.b); };
      for (const q of slots) { const d = q.p.distanceTo(cam); if (d > far || (fwd && d > 30 && (q.p.x - cam.x) * fwd.x + (q.p.z - cam.z) * fwd.z < 0)) continue; if (d < near && h < 8) put(hi, h++, q); else if (l < 32) put(lo, l++, q); if (q.snow && s < 40) put(snow, s++, q); if (bl < 160) this.blob.setMatrixAt(bl++, q.b); }
      hi.count = h; lo.count = l; snow.count = s; for (const I of [hi, lo, snow]) { I.instanceMatrix.needsUpdate = true; I.geometry.attributes.aPaint.needsUpdate = true; I.visible = I.count > 0; } }
    this.blob.count = bl; this.blob.instanceMatrix.needsUpdate = true;
  }
}

/** Vehicles on the move. Shares geometry with the parked ones; matrices change every frame. */
export class Movers {
  group = new THREE.Group(); private k = new Map<string, { hi: THREE.InstancedMesh; lo: THREE.InstancedMesh; snow: THREE.InstancedMesh; box: THREE.Box3 }>(); private blob: THREE.InstancedMesh; private m = new THREE.Matrix4();
  constructor(f: Fleet) { const cp = (I: THREE.InstancedMesh, cap: number) => { const g = new THREE.BufferGeometry(); for (const n of Object.keys(I.geometry.attributes)) if (n !== 'aPaint') g.setAttribute(n, I.geometry.attributes[n]); g.setIndex(I.geometry.index); g.setAttribute('aPaint', new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3)); const M = new THREE.InstancedMesh(g, I.material, cap); M.frustumCulled = false; M.count = 0; M.visible = false; M.castShadow = I.castShadow; M.receiveShadow = true; this.group.add(M); return M; };
    for (const [n, q] of f.meshes()) { q.lo.geometry.computeBoundingBox(); this.k.set(n, { hi: cp(q.hi, 6), lo: cp(q.lo, 14), snow: cp(q.snow, 14), box: q.lo.geometry.boundingBox! }); } this.blob = new THREE.InstancedMesh(f.shade.geometry, f.shade.material, 40); this.blob.frustumCulled = false; this.group.add(this.blob); }
  box(k: string) { return this.k.get(k)!.box; }
  begin() { for (const q of this.k.values()) q.hi.count = q.lo.count = q.snow.count = 0; this.blob.count = 0; }
  put(kind: string, M: THREE.Matrix4, p: THREE.Color, snow: boolean, near: boolean) { const q = this.k.get(kind)!; const s = (I: THREE.InstancedMesh) => { if (I.count >= I.instanceMatrix.count) return; (I.geometry.attributes.aPaint as THREE.BufferAttribute).setXYZ(I.count, p.r, p.g, p.b); I.setMatrixAt(I.count++, M); }; s(near && q.hi.count < 6 ? q.hi : q.lo); if (snow) s(q.snow); if (this.blob.count < 40) { const b = q.box; this.m.makeScale((b.max.x - b.min.x) * 1.25, 1, (b.max.z - b.min.z) * 1.16).setPosition(0, .03, (b.max.z + b.min.z) / 2).premultiply(M); this.blob.setMatrixAt(this.blob.count++, this.m); } }
  end() { for (const q of this.k.values()) for (const I of [q.hi, q.lo, q.snow]) { I.visible = I.count > 0; if (I.visible) { I.instanceMatrix.needsUpdate = true; I.geometry.attributes.aPaint.needsUpdate = true; } } this.blob.instanceMatrix.needsUpdate = true; }
}
