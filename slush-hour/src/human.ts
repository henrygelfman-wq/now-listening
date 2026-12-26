import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { snowify, tex, clamp, damp, lerp } from './shared';
import { GROUP, groups } from './city';
const V = THREE.Vector3, Q = THREE.Quaternion, M4 = THREE.Matrix4;
const B = (s: string) => 'Bip01_' + s;
const v1 = new V(), v2 = new V(), v3 = new V(), q1 = new Q(), q2 = new Q(), m1 = new M4(), m2 = new M4();
const X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1);
const basis = (d: THREE.Vector3, h: THREE.Vector3, o: THREE.Matrix4) => { const b = v3.crossVectors(h, d).normalize(), hh = new V().crossVectors(d, b).normalize(); return o.makeBasis(hh, b, d); };
interface Bone { o: THREE.Object3D; parent: string; lp: THREE.Vector3; lq: THREE.Quaternion; bq: THREE.Quaternion; bp: THREE.Vector3; q: THREE.Quaternion; p: THREE.Vector3 }
const FINGERS = ['0', '01', '02', '1', '11', '12', '2', '21', '22', '3', '31', '32', '4', '41', '42'];
export interface RidePose { steer: number; back: number; pitch: number; lean: number; speed: number; oneHand: number; kick: number; kickSide: number; bump: number; brake: number; t: number; gripL: THREE.Vector3; gripR: THREE.Vector3; steerQ: THREE.Quaternion; air: number; pose?: number }

/** One rigged person. All posing is done in "character space" (rest pose metres, facing +Z). */
export class Human {
  group: THREE.Group; bones: Record<string, Bone> = {}; order: string[] = []; scale = .01; root!: THREE.Object3D; private rootQ = new Q(); private rootP = new V();
  mixer: THREE.AnimationMixer; actions: Record<string, THREE.AnimationAction> = {}; jacket!: THREE.MeshStandardMaterial;
  private snap: Record<string, THREE.Quaternion> = {}; private snapP = new V(); private blendT = 1; private blendD = 1;
  rag: { body: RAPIER.RigidBody; bone: string; off: THREE.Quaternion; offP: THREE.Vector3 }[] = []; private joints: RAPIER.ImpulseJoint[] = [];
  constructor(gltf: { scene: THREE.Group }, clips: Record<string, THREE.AnimationClip>) {
    this.group = gltf.scene; const g = this.group; g.updateMatrixWorld(true); this.root = g.getObjectByName('Bip01')!; this.root.getWorldQuaternion(this.rootQ); this.root.getWorldPosition(this.rootP); this.scale = this.root.getWorldScale(v1).x;
    const walk = (o: THREE.Object3D, parent: string) => { const b: Bone = { o, parent, lp: o.position.clone(), lq: o.quaternion.clone(), bq: o.getWorldQuaternion(new Q()), bp: o.getWorldPosition(new V()), q: new Q(), p: new V() }; this.bones[o.name] = b; this.order.push(o.name); o.children.forEach(c => (c as THREE.Bone).isBone && walk(c, o.name)); };
    this.root.children.forEach(c => (c as THREE.Bone).isBone && walk(c, ''));
    g.traverse(o => { const m = o as THREE.SkinnedMesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; const mt = m.material as THREE.MeshStandardMaterial;
      // meshes are stored quantised, so work out metres per unit and keep the rest pose for the cloth shader
      { const n = m.geometry.attributes.position.count, a = new Float32Array(n * 3), p0 = new V(), r0 = new V(); let e = 0, u = 0; m.skeleton.update(); for (let i = 0; i < n; i++) { m.getVertexPosition(i, p0).applyMatrix4(m.matrixWorld); p0.toArray(a, i * 3); r0.fromBufferAttribute(m.geometry.attributes.position as THREE.BufferAttribute, i); if (i && i % 9 === 0) { e += p0.distanceTo(v1.fromArray(a, 0)); u += r0.distanceTo(v2.fromBufferAttribute(m.geometry.attributes.position as THREE.BufferAttribute, 0)); } } m.geometry.setAttribute('aRest', new THREE.BufferAttribute(a, 3)); mt.userData.unit = u / e; }
      if (mt.name === 'puffer') { mt.color.set(0x17181b); mt.roughness = .52; mt.normalMap = tex('nylon_n.webp'); mt.normalScale.set(.75, .75); mt.vertexColors = true; mt.envMapIntensity = .9; snowify(mt, { amount: .5, lo: .72, flutter: true }); this.jacket = mt; }
      else if (mt.name === 'body') snowify(mt, { amount: .4, lo: .78, flutter: true }); else if (mt.name === 'zip') { mt.color.set(0x8d9094); } });
    this.mixer = new THREE.AnimationMixer(g);
    for (const k in clips) { const c = clips[k].clone(); c.tracks = c.tracks.filter(t => { const n = t.name.split('.'); return n[1] === 'quaternion' ? this.bones[n[0]] && !/Eye|Mouth|lip|Lip|Jaw|Brow|brow|Cheek|Tongue|Nose|Masseter|Caninus/.test(n[0]) : t.name === B('Pelvis') + '.position'; });
      const pt = c.tracks.find(t => t.name.endsWith('.position')); if (pt) { const v = pt.values, n = v.length / 3; // keep the bob, drop the travel
        const m = [0, 0]; for (let i = 0; i < n; i++) { m[0] += v[i * 3] / n; m[1] += v[i * 3 + 1] / n; } const dx = (v[(n - 1) * 3] - v[0]) / (n - 1), dy = (v[(n - 1) * 3 + 1] - v[1]) / (n - 1), lp = this.bones[B('Pelvis')].lp; for (let i = 0; i < n; i++) { v[i * 3] = v[i * 3] - m[0] - dx * (i - (n - 1) / 2) + lp.x; v[i * 3 + 1] = v[i * 3 + 1] - m[1] - dy * (i - (n - 1) / 2) + lp.y; } }
      this.actions[k] = this.mixer.clipAction(c); }
  }
  // ---- forward kinematics helpers
  private par(b: Bone) { return b.parent ? this.bones[b.parent].q : this.rootQ; }
  private place(b: Bone) { const pp = b.parent ? this.bones[b.parent].p : this.rootP; b.p.copy(b.lp).multiplyScalar(this.scale).applyQuaternion(this.par(b)).add(pp); }
  private setQ(n: string, q: THREE.Quaternion) { const b = this.bones[n]; b.q.copy(q); b.o.quaternion.copy(q1.copy(this.par(b)).invert().multiply(q)); this.place(b); }
  private setL(n: string, q?: THREE.Quaternion) { const b = this.bones[n]; const l = q ?? b.lq; b.o.quaternion.copy(l); b.q.copy(this.par(b)).multiply(l); this.place(b); }
  /** rotate the rest pose of a bone by a character-space rotation */
  private turn(n: string, d: THREE.Quaternion) { this.setQ(n, q2.copy(d).multiply(this.bones[n].bq)); }
  private setPelvis(p: THREE.Vector3) { const b = this.bones[B('Pelvis')]; b.o.position.copy(v1.copy(p).sub(this.rootP).applyQuaternion(q1.copy(this.rootQ).invert()).divideScalar(this.scale)); b.p.copy(p); }
  private aim(n: string, childN: string, to: THREE.Vector3, hB: THREE.Vector3, hD: THREE.Vector3) { const b = this.bones[n]; this.place(b); const dB = new V().subVectors(this.bones[childN].bp, b.bp).normalize(), dD = new V().subVectors(to, b.p).normalize();
    basis(dD, hD, m1); basis(dB, hB, m2); this.setQ(n, q2.setFromRotationMatrix(m1.multiply(m2.transpose())).multiply(b.bq)); }
  private limb(a: string, b: string, c: string, target: THREE.Vector3, pole: THREE.Vector3, leg: boolean) {
    const A = this.bones[a], Bn = this.bones[b], C = this.bones[c]; this.place(A); const l1 = A.bp.distanceTo(Bn.bp), l2 = Bn.bp.distanceTo(C.bp); const d = new V().subVectors(target, A.p); const L = clamp(d.length(), .12, (l1 + l2) * .995); d.normalize();
    const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); const pp = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(); const mid = A.p.clone().addScaledVector(d, x).addScaledVector(pp, h), end = A.p.clone().addScaledVector(d, L);
    const hD = new V().crossVectors(new V().subVectors(mid, A.p), new V().subVectors(end, mid)).normalize(); const hB = leg ? X : new V().crossVectors(new V().subVectors(Bn.bp, A.bp), new V().subVectors(C.bp, Bn.bp)).normalize();
    this.aim(a, b, mid, hB, hD); this.aim(b, c, end, hB, hD);
  }
  private hand(s: 'L' | 'R', curl: number, steerQ: THREE.Quaternion, dir?: THREE.Vector3, pal?: THREE.Vector3) {
    const n = B(s + '_Hand'), H = this.bones[n], f = (k: string) => this.bones[B(s + '_Finger' + k)]; const fb = new V().add(f('1').bp).add(f('2').bp).add(f('3').bp).add(f('4').bp).multiplyScalar(.25).sub(H.bp).normalize(); const lb = new V().subVectors(f('1').bp, f('4').bp).normalize(); const sg = s === 'L' ? -1 : 1;
    const fd = (dir ? dir.clone() : new V(0, -.42, .9).applyQuaternion(steerQ)).normalize(), ld = pal ? pal.clone() : new V(sg, -.1, .06).applyQuaternion(steerQ); basis(fd, ld, m1); basis(fb, lb, m2); this.setQ(n, q2.setFromRotationMatrix(m1.multiply(m2.transpose())).multiply(H.bq));
    const ax = lb.clone().multiplyScalar(sg); for (const k of FINGERS) { const b = f(k), th = k[0] === '0'; const an = th ? curl * .35 : curl * (k.length === 1 ? 1.0 : 1.15); this.setL(B(s + '_Finger' + k), q2.copy(b.lq).multiply(new Q().setFromAxisAngle(v1.copy(ax).applyQuaternion(q1.copy(b.bq).invert()), an))); }
  }
  // ---- riding ---------------------------------------------------------------
  private one = 0; private kk = 0;
  ride(p: RidePose, frame: THREE.Matrix4, dt: number) {
    frame.decompose(this.group.position, this.group.quaternion, this.group.scale); const E = new THREE.Euler(), R = (x: number, y = 0, z = 0) => new Q().setFromEuler(E.set(x, y, z, 'YXZ'));
    const ps = p.pose ?? 0, on = (k: string, v: boolean) => this.tk[k] = damp(this.tk[k] ?? 0, v ? 1 : 0, 10, dt), up = on('up', ps === 3 || ps === 7), two = on('two', ps === 2), leg = on('leg', ps === 4 || ps === 5), sup = on('sup', ps === 6), tuck = on('tuck', ps === 8); if (leg < .02 || ps === 4 || ps === 5) this.legS = ps === 5 ? -1 : ps === 4 ? 1 : this.legS;
    this.one = damp(this.one, Math.max(p.oneHand, two), 9, dt); this.kk = damp(this.kk, p.kick, 22, dt);
    const crouch = clamp(p.speed / 22, 0, 1) * (1 - p.back), stand = p.air * .10; const pel = new V(-p.lean * .05, .935 - p.bump * .5 + stand, .25 - p.back * .17 + p.brake * .02); pel.y += up * .30 + sup * .42 + tuck * .04; pel.z += up * .06 - sup * .62; pel.x += leg * this.legS * -.05;
    // lean as far back as straight arms allow
    let lean = .34 + crouch * .34 - p.back * .62 * (1 - up * .5) + p.brake * .10 + sup * .95 + tuck * .45 - two * .22 - up * .10; const side = -p.lean * .30; const gl = p.gripL, reach = .56;
    for (let i = 0; i < 9; i++) { const sh = v1.set(.19, Math.cos(lean) * .50, Math.sin(lean) * .50).add(pel); if (sh.distanceTo(gl) < reach) break; lean += .07; }
    const yaw = p.steer * .10 + this.one * .22; this.setPelvis(pel); this.turn(B('Pelvis'), R(lean * .35 - .12, 0, side * .3)); this.setPelvis(pel);
    this.turn(B('Spine'), R(lean * .55, yaw * .3, side * .5)); this.turn(B('Spine1'), R(lean * .85, yaw * .6, side * .8)); this.turn(B('Spine2'), R(lean * 1.1 + Math.sin(p.t * 1.9) * .012, yaw, side)); this.turn(B('Neck'), R(lean * .7 + p.pitch * .35, yaw + p.steer * .1, side * .3));
    // eyes on the road, whatever the bike is doing
    this.turn(B('Head'), R(clamp(p.pitch * .78 - .02 + crouch * .06, -.3, .72) + Math.sin(p.t * 1.1) * .015, p.steer * .32 + Math.sin(p.t * .53) * .05, p.lean * .5)); for (const s of ['L', 'R']) this.setL(B(s + '_Clavicle'));
    for (const s of ['L', 'R'] as const) { const sg = s === 'L' ? 1 : -1, t = (s === 'L' ? p.gripL : p.gripR).clone(); t.add(new V(-sg * .012, .042, -.088).applyQuaternion(p.steerQ)); const free = s === 'L' ? this.one : two;
      if (free > .01) { const w = new V(sg * (.58 + two * .12), 1.52 - two * .06 + Math.sin(p.t * 5 + sg) * .05, .12 + Math.sin(p.t * 7) * .07); t.lerp(w, free); }
      this.limb(B(s + '_UpperArm'), B(s + '_Forearm'), B(s + '_Hand'), t, new V(sg * .75, -.45 + free * .2, -.4), false);
      if (free > .4) this.hand(s, .12 + Math.abs(Math.sin(p.t * 6)) * .25, p.steerQ, new V(sg * .45, .85, .15), new V(0, .1, 1)); else this.hand(s, 1.02, p.steerQ);
      // feet
      const ft = new V(sg * .185, .455, .425); let toe = -.05 - p.back * .10; const kick = p.kickSide === sg ? this.kk : 0; if (kick > .01) { ft.lerp(new V(sg * .82, .72, .62), kick); toe -= kick * .7; }
      if (leg > .01 && sg === -this.legS) { ft.lerp(new V(this.legS * .52, .86, .34), leg); toe -= leg * .5; } if (sup > .01) { ft.lerp(new V(sg * .16, 1.28, -1.05), sup); toe += sup * 1.1; }
      const slow = p.speed < .7 && s === 'L' ? clamp(1 - p.speed / .7, 0, 1) * (1 - kick) : 0; if (slow > 0) ft.lerp(new V(.30, .10 + p.lean * .2, .30), slow);
      this.limb(B(s + '_Thigh'), B(s + '_Calf'), B(s + '_Foot'), ft, new V(sg * (.30 + p.back * .1), .25, 1), true); this.turn(B(s + '_Foot'), R(toe * (1 - slow), sg * .16 + kick * sg * 1.1, 0)); this.setL(B(s + '_Toe0')); }
    this.applyBlend(dt);
  }
  // ---- fists, bats and guns, laid over whatever the body is doing -----------------
  /** work out joint positions after a clip has posed the skeleton */
  private sync() { for (const n of this.order) { const b = this.bones[n]; b.q.copy(this.par(b)).multiply(b.o.quaternion); if (n === B('Pelvis')) b.p.copy(b.o.position).multiplyScalar(this.scale).applyQuaternion(this.rootQ).add(this.rootP); else this.place(b); } }
  private pose(n: string, d: THREE.Quaternion) { const b = this.bones[n]; this.setQ(n, d.multiply(b.q)); }
  /** everything in character space. Returns where the weapon sits and points. */
  arms(o: { aim?: THREE.Vector3; two?: boolean; side: 'L' | 'R'; jab: number; jabS: number; bat: boolean; thr: number; kick: number; riding: boolean }) {
    this.sync(); const E = new THREE.Euler(), R = (x: number, y = 0, z = 0) => new Q().setFromEuler(E.set(x, y, z, 'YXZ')), out = { at: new V(), dir: new V(0, .3, 1), on: true }, S = o.side, sg = S === 'L' ? 1 : -1, sh = (s: string) => this.bones[B(s + '_UpperArm')], re = (s: string) => { for (const k of ['Clavicle', 'UpperArm', 'Forearm', 'Hand']) this.setL(B(s + '_' + k), this.bones[B(s + '_' + k)].o.quaternion.clone()); }, fix = () => { for (const k of ['Spine2', 'Neck', 'Head']) this.setL(B(k), this.bones[B(k)].o.quaternion.clone()); re('L'); re('R'); };
    const reach = (s: 'L' | 'R', t: THREE.Vector3, d: THREE.Vector3, pal: THREE.Vector3, curl = 1.1) => { this.limb(B(s + '_UpperArm'), B(s + '_Forearm'), B(s + '_Hand'), t, new V((s === 'L' ? 1 : -1) * .7, -.9, -.2), false); this.hand(s, curl, new Q(), d, pal); };
    if (o.thr < 1) { const a = o.thr < .5 ? lerp(.2, -1.2, Math.min(1, o.thr * 3)) : lerp(-1.2, 1.4, Math.min(1, (o.thr - .5) * 4)); if (!o.riding) { this.pose(B('Spine1'), R(0, a * .3 * sg)); fix(); } this.place(sh(S)); const t = sh(S).p.clone().add(new V(sg * .08, .3 - Math.max(0, a) * .3, Math.sin(a) * .42)); reach(S, t, new V(0, .5, 1), new V(-sg, .4, 0), .7); out.at.copy(this.bones[B(S + '_Hand')].p).y += .07; out.on = o.thr < .45; return out; }
    if (o.aim) { const d = o.aim, yaw = Math.atan2(d.x, d.z); if (!o.riding) { this.pose(B('Spine1'), R(0, clamp(yaw + (o.two ? -.5 : .2) * -sg, -.9, .9) * .5)); fix(); } this.place(sh(S)); const c = sh(S).p.clone(), two = o.two && !o.riding; const t = c.clone().addScaledVector(d, two ? .30 - o.kick * .05 : .545 - o.kick * .06).add(new V(two ? sg * -.07 : 0, two ? -.07 : o.kick * .05, 0)); reach(S, t, d, new V(-sg * .15, 1, 0)); if (two) { const s2 = S === 'L' ? 'R' : 'L'; reach(s2, c.clone().addScaledVector(d, .52).add(new V(sg * -.05, -.05, 0)), d, new V(sg * .15, 1, 0)); } this.turn(B('Head'), R(-Math.asin(clamp(d.y, -.9, .9)) * .7, clamp(yaw, -1.2, 1.2))); out.at.copy(this.bones[B(S + '_Hand')].p).addScaledVector(d, .06).y += .01; out.dir.copy(d); return out; }
    const k = Math.sin(clamp(o.jab, 0, 1) * Math.PI); if (o.riding) { this.place(sh(S)); const p = sh(S).p, a = o.jab < 1 ? lerp(2.4, .2, Math.min(1, o.jab * 1.4)) : .5; const t = o.bat ? p.clone().add(new V(sg * Math.sin(a) * .5, .05, Math.cos(a) * .5)) : p.clone().add(new V(sg * (.18 + k * .34), .05, .28)); const d = o.bat ? new V(sg * Math.sin(a), .3, Math.cos(a)).normalize() : new V(sg * k, .1, 1 - k * .7); reach(S, t, d, new V(0, 1, 0), 1.3); out.at.copy(this.bones[B(S + '_Hand')].p).addScaledVector(d, .06); out.dir.copy(d); return out; }
    this.pose(B('Spine1'), R(.06, o.bat ? (o.jab < 1 ? lerp(-.5, .7, Math.min(1, o.jab * 1.4)) : -.15) : -o.jabS * k * .5)); fix(); for (const s of ['L', 'R'] as const) { const g = s === 'L' ? 1 : -1; this.place(sh(s)); const p = sh(s).p, t = new V(g * .13, p.y - .04, p.z + .3); let d = new V(0, .3, 1), pal = new V(-g, .4, 0); if (o.bat && s === 'R') { const a = o.jab < 1 ? lerp(-1.9, 1.3, Math.min(1, o.jab * 1.35)) : -1.0; t.set(p.x + Math.sin(a) * .42, p.y + (o.jab < 1 ? -.04 : .02), p.z + Math.max(.06, Math.cos(a) * .45)); d = new V(Math.sin(a), o.jab < 1 ? .25 : 1.2, Math.max(-.6, Math.cos(a))).normalize(); pal = new V(0, 1, 0); out.dir.copy(d); } else if (o.bat) continue; else if (g === o.jabS) t.set(g * .04, p.y + .06, p.z + .28 + k * .3); reach(s, t, d, pal, 1.35); } out.at.copy(this.bones[B('R_Hand')].p).addScaledVector(out.dir, .06); return out; }
  // ---- walking --------------------------------------------------------------
  private tk: Record<string, number> = {}; private legS = 1;
  cur = ''; play(n: string, fade = .22) { if (this.cur === n) return; const a = this.actions[n]; a.reset().setEffectiveWeight(1).fadeIn(fade).play(); if (this.cur) this.actions[this.cur].fadeOut(fade); this.cur = n; }
  stopClips() { this.mixer.stopAllAction(); this.cur = ''; }
  walk(dt: number, speed: number) { this.group.scale.setScalar(1); const n = speed < .15 ? 'idle' : speed < 2.4 ? 'walk' : speed < 5 ? 'run' : 'sprint'; this.play(n); const a = this.actions[n]; a.timeScale = n === 'idle' ? 1 : n === 'walk' ? speed / 1.45 : n === 'run' ? speed / 3.6 : speed / 5.8; this.mixer.update(dt); this.applyBlend(dt); }
  /** freeze the current pose and ease out of it */
  blendFrom(d = .28) { for (const n of this.order) (this.snap[n] ??= new Q()).copy(this.bones[n].o.quaternion); this.snapP.copy(this.bones[B('Pelvis')].o.position); this.blendT = 0; this.blendD = d; }
  private applyBlend(dt: number) { if (this.blendT >= 1) return; this.blendT = Math.min(1, this.blendT + dt / this.blendD); const k = this.blendT * this.blendT * (3 - 2 * this.blendT); for (const n of this.order) { const o = this.bones[n].o; o.quaternion.slerpQuaternions(this.snap[n], q1.copy(o.quaternion), k); } const o = this.bones[B('Pelvis')].o; o.position.lerpVectors(this.snapP, v1.copy(o.position), k); }
  // ---- ragdoll ---------------------------------------------------------------
  ragdoll(w: RAPIER.World, vel: THREE.Vector3, spin: THREE.Vector3, about: THREE.Vector3) {
    this.stopClips(); this.group.updateMatrixWorld(true); const wp: Record<string, THREE.Vector3> = {}, wq: Record<string, THREE.Quaternion> = {}; for (const n of this.order) { wp[n] = this.bones[n].o.getWorldPosition(new V()); wq[n] = this.bones[n].o.getWorldQuaternion(new Q()); }
    const S: [string, string, number, number][] = [['Pelvis', 'Spine1', .13, 12], ['Spine2', 'Neck', .15, 18], ['Head', '', .115, 5], ['L_UpperArm', 'L_Forearm', .055, 3], ['L_Forearm', 'L_Hand', .045, 2.5], ['R_UpperArm', 'R_Forearm', .055, 3], ['R_Forearm', 'R_Hand', .045, 2.5], ['L_Thigh', 'L_Calf', .075, 8], ['L_Calf', 'L_Foot', .06, 5], ['R_Thigh', 'R_Calf', .075, 8], ['R_Calf', 'R_Foot', .06, 5]];
    const by: Record<string, RAPIER.RigidBody> = {}, pos: Record<string, THREE.Vector3> = {}, rot: Record<string, THREE.Quaternion> = {};
    for (const [a, b, r, m] of S) { const A = wp[B(a)], E = b ? wp[B(b)] : A.clone().add(new V(0, .2, 0).applyQuaternion(q1.copy(wq[B('Head')]).multiply(q2.copy(this.bones[B('Head')].bq).invert()))); const mid = A.clone().add(E).multiplyScalar(.5), dir = new V().subVectors(E, A), len = dir.length(); const bq = new Q().setFromUnitVectors(Y, dir.normalize());
      const rv = new V().subVectors(mid, about), lv = vel.clone().add(new V().crossVectors(spin, rv)); const bd = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(mid.x, Math.max(mid.y, .1), mid.z).setRotation({ x: bq.x, y: bq.y, z: bq.z, w: bq.w }).setLinvel(lv.x, lv.y, lv.z).setAngvel({ x: spin.x, y: spin.y, z: spin.z }).setLinearDamping(.12).setAngularDamping(2.6).setCcdEnabled(true));
      w.createCollider(RAPIER.ColliderDesc.capsule(Math.max(.02, len / 2 - r * .55), r).setMass(m).setFriction(.5).setRestitution(.15).setCollisionGroups(groups(GROUP.rag, GROUP.world | GROUP.prop | GROUP.car)), bd); by[a] = bd; pos[a] = mid; rot[a] = bq; const iq = bq.clone().invert();
      this.rag.push({ body: bd, bone: B(a), off: iq.clone().multiply(wq[B(a)]), offP: A.clone().sub(mid).applyQuaternion(iq) }); }
    const J = (a: string, b: string, at: THREE.Vector3, hinge?: [number, number]) => { const la = at.clone().sub(pos[a]).applyQuaternion(rot[a].clone().invert()), lb = at.clone().sub(pos[b]).applyQuaternion(rot[b].clone().invert());
      const jd = RAPIER.JointData.spherical(la, lb); this.joints.push(w.createImpulseJoint(jd, by[a], by[b], true)); void hinge; };
    J('Pelvis', 'Spine2', wp[B('Spine1')]); J('Spine2', 'Head', wp[B('Head')]); for (const s of ['L', 'R']) { J('Spine2', s + '_UpperArm', wp[B(s + '_UpperArm')]); J(s + '_UpperArm', s + '_Forearm', wp[B(s + '_Forearm')]); J('Pelvis', s + '_Thigh', wp[B(s + '_Thigh')]); J(s + '_Thigh', s + '_Calf', wp[B(s + '_Calf')]); }
  }
  /** muscles: pull each limb gently toward a tucked pose so it flails like a person, not a sack */
  updateRagdoll(stiff: number) {
    const g = this.group; g.position.set(0, 0, 0); g.quaternion.identity(); g.scale.setScalar(1); const W: Record<string, { q: THREE.Quaternion; p: THREE.Vector3 }> = {};
    for (const r of this.rag) { const t = r.body.translation(), q = r.body.rotation(); const bq = new Q(q.x, q.y, q.z, q.w); W[r.bone] = { q: bq.clone().multiply(r.off), p: r.offP.clone().applyQuaternion(bq).add(v1.set(t.x, t.y, t.z)) }; }
    if (stiff > 0) for (const s of ['L', 'R']) for (const [a, b] of [['UpperArm', 'Forearm'], ['Thigh', 'Calf']]) { const A = this.rag.find(r => r.bone === B(s + '_' + a))!, C = this.rag.find(r => r.bone === B(s + '_' + b))!; const da = Y.clone().applyQuaternion(q1.copy(A.body.rotation() as any)), dc = Y.clone().applyQuaternion(q2.copy(C.body.rotation() as any)); const ax = new V().crossVectors(da, dc), an = Math.acos(clamp(da.dot(dc), -1, 1)); if (an > 2.1 && ax.lengthSq() > 1e-6) { ax.normalize().multiplyScalar((an - 2.1) * stiff); C.body.applyTorqueImpulse({ x: -ax.x, y: -ax.y, z: -ax.z }, true); A.body.applyTorqueImpulse(ax, true); } }
    const pel = W[B('Pelvis')]; this.setPelvis(pel.p); this.setQ(B('Pelvis'), pel.q); this.setPelvis(pel.p); const ch = W[B('Spine2')]; const P0 = pel.q.clone().multiply(this.bones[B('Pelvis')].bq.clone().invert()), C0 = ch.q.clone().multiply(this.bones[B('Spine2')].bq.clone().invert());
    const mix = (t: number) => P0.clone().slerp(C0, t); this.turn(B('Spine'), mix(.3)); this.turn(B('Spine1'), mix(.65)); this.setQ(B('Spine2'), ch.q); this.turn(B('Neck'), C0); this.setQ(B('Head'), W[B('Head')].q);
    for (const s of ['L', 'R']) { this.setL(B(s + '_Clavicle')); for (const k of ['UpperArm', 'Forearm', 'Thigh', 'Calf']) this.setQ(B(s + '_' + k), W[B(s + '_' + k)].q); this.setL(B(s + '_Hand')); this.setL(B(s + '_Foot')); this.setL(B(s + '_Toe0')); for (const f of FINGERS) this.setL(B(s + '_Finger' + f)); }
  }
  /** nobody flies across London because a shoulder started inside a car door */
  tame(max = 17) { for (const r of this.rag) { const v = r.body.linvel(), l = Math.hypot(v.x, v.y, v.z); if (l > max) { const k = max / l; r.body.setLinvel({ x: v.x * k, y: v.y * k, z: v.z * k }, true); } } }
  ragPos(o: THREE.Vector3) { const t = this.rag[0].body.translation(); return o.set(t.x, t.y, t.z); }
  ragSpeed() { const t = this.rag[0].body.linvel(); return Math.hypot(t.x, t.y, t.z); }
  clearRagdoll(w: RAPIER.World) { for (const r of this.rag) w.removeRigidBody(r.body); this.rag = []; this.joints = []; }
  headPos(o: THREE.Vector3) { return this.bones[B('Head')].o.getWorldPosition(o); }
  boneWorld(n: string, o: THREE.Vector3) { return this.bones[B(n)].o.getWorldPosition(o); }
}
void Z; void lerp;
