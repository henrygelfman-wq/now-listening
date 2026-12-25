import * as THREE from 'three';
import { BikeSim, WHEELBASE, WHEEL_R } from './sim';
import { snowify, damp } from './shared';
import { bakeMaterials } from './vehicles';
void bakeMaterials;
const AXIS = new THREE.Vector3(0, .12, -.055).normalize(), X = new THREE.Vector3(1, 0, 0);
export class BikeView {
  root = new THREE.Group(); frame!: THREE.Object3D; private fork!: THREE.Object3D; private low!: THREE.Object3D; private swing!: THREE.Object3D; private rw!: THREE.Object3D; private fw!: THREE.Object3D;
  gripL = new THREE.Vector3(); gripR = new THREE.Vector3(); steerQ = new THREE.Quaternion(); steer = 0; paint!: THREE.MeshStandardMaterial; head = new THREE.SpotLight(0xfff1d8, 0, 38, .5, .7, 1.4); headMat!: THREE.MeshStandardMaterial; tailMat!: THREE.MeshStandardMaterial;
  private lowP = new THREE.Vector3(); private frameP = new THREE.Vector3(); quat = new THREE.Quaternion();
  constructor(scene: THREE.Object3D) {
    const get = (n: string) => scene.getObjectByName(n)!; this.root.name = 'bike'; this.frame = get('Frame'); this.swing = get('Swingarm'); this.rw = get('RearWheel'); this.fork = get('Fork'); this.low = get('ForkLower'); this.fw = get('FrontWheel'); this.root.add(this.frame, this.swing, this.rw, this.fork); this.frame.attach(this.fork); this.frame.attach(this.swing); this.lowP.copy(this.low.position); this.frameP.copy(this.frame.position);
    const done = new Set<THREE.Material>(); this.root.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; const t = m.material as THREE.MeshStandardMaterial; if (done.has(t)) return; done.add(t); if (t.name === 'paint') this.paint = t; if (t.name === 'headlight') this.headMat = t; else if (t.name === 'taillight') this.tailMat = t; else snowify(t, { amount: .28, lo: .75 }); });
    this.head.position.set(0, .95, 1.08); this.head.target.position.set(0, .1, 9); this.head.castShadow = false; this.frame.add(this.head, this.head.target);
  }
  sync(s: BikeSim, x: number, y: number, z: number, yaw: number, dt: number) {
    const want = Math.abs(s.v) > .4 ? Math.atan(WHEELBASE * s.yawRate / s.v) * .9 - s.slide * .8 : s.steer * .45; this.steer = damp(this.steer, THREE.MathUtils.clamp(want + (Math.abs(s.v) < 5 ? s.steer * .22 * (1 - Math.abs(s.v) / 5) : 0), -.6, .6), 16, dt);
    const r = this.root; const e = new THREE.Euler(-s.pitch, 0, 0); this.quat.setFromEuler(new THREE.Euler(0, yaw, 0)); const lean = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -s.lean), p = new THREE.Quaternion().setFromEuler(e); r.quaternion.copy(this.quat).multiply(lean).multiply(p);
    // pivot on the rear axle so the tyre stays planted
    const o = new THREE.Vector3(0, WHEEL_R, 0).applyQuaternion(p); r.position.set(x, y, z).add(new THREE.Vector3(0, WHEEL_R - o.y, -o.z).applyQuaternion(this.quat.clone().multiply(lean)));
    this.frame.position.y = this.frameP.y - s.susR; this.frame.rotation.x = (s.susF - s.susR) / WHEELBASE; this.swing.rotation.x = s.susR / .46; this.low.position.copy(this.lowP).addScaledVector(AXIS, s.susF * 1.0);
    this.fork.quaternion.setFromAxisAngle(AXIS, this.steer); this.rw.rotation.x = s.wheelR; this.fw.rotation.x = s.wheelF; this.pose();
  }
  pose() { this.root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(this.frame.matrixWorld).invert().multiply(this.fork.matrixWorld); const h = this.fork.position; void h; this.steerQ.setFromAxisAngle(AXIS, this.steer);
    this.gripL.set(.315, 1.085 - .93, .848 - .93).applyMatrix4(inv); this.gripR.set(-.315, 1.085 - .93, .848 - .93).applyMatrix4(inv); }
  tail(o: THREE.Vector3) { return o.set(0, .33, 0).applyMatrix4(this.root.matrixWorld); }
  static X = X;
}
