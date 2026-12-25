// Fans: thousands of tiny instanced people who sit, stand, bounce and throw their arms up.
import * as THREE from 'three';
import { RNG } from '../core/math';
import { NEAR, nearFrag } from './build';

export interface Seat { x: number; y: number; z: number; yaw: number; side: 0 | 1 | 2; far: boolean }
const BODY = 0, HEAD = 1, ARM = 2, HAIR = 3;
function fanGeo(far: boolean) {
  const P: number[] = [], K: number[] = []; const q = (a: number[], b: number[], c: number[], d: number[], k: number) => { for (const v of [a, b, c, a, c, d]) { P.push(...v); K.push(k); } };
  const box = (w: number, y0: number, y1: number, d: number, k: number, w1 = w, zc = 0) => { const a = w / 2, b = w1 / 2, e = d / 2; q([-a, y0, zc + e], [a, y0, zc + e], [b, y1, zc + e], [-b, y1, zc + e], k); q([a, y0, zc + e], [a, y0, zc - e], [b, y1, zc - e], [b, y1, zc + e], k); q([-a, y0, zc - e], [-a, y0, zc + e], [-b, y1, zc + e], [-b, y1, zc - e], k); q([a, y0, zc - e], [-a, y0, zc - e], [-b, y1, zc - e], [b, y1, zc - e], k); q([-b, y1, zc + e], [b, y1, zc + e], [b, y1, zc - e], [-b, y1, zc - e], k); };
  const loft = (R: [number, number, number, number, number, number][], n: number) => { for (let r = 0; r < R.length - 1; r++) for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, A = R[r], C = R[r + 1], pt = (q: number[], t: number) => [q[0] + Math.cos(t) * q[3], q[1], q[2] + Math.sin(t) * q[4]]; q(pt(A, b), pt(A, a), pt(C, a), pt(C, b), A[5]); } };
  if (far) { box(0.46, 0, 0.6, 0.26, BODY, 0.5); box(0.48, 0.6, 0.76, 0.24, BODY, 0.2); box(0.2, 0.76, 0.97, 0.21, HEAD); box(0.24, 0.93, 1.07, 0.25, HAIR, 0.17, -0.015); for (const s of [-1, 1]) q([s * 0.3, 0.6, 0.02], [s * 0.2, 0.6, 0.02], [s * 0.27, 1.3, 0.06], [s * 0.35, 1.3, 0.06], ARM); }
  else {
    loft([[0, 0.02, 0.05, 0.21, 0.19, BODY], [0, 0.2, 0.0, 0.2, 0.15, BODY], [0, 0.45, 0, 0.235, 0.135, BODY], [0, 0.62, 0, 0.245, 0.115, BODY], [0, 0.71, -0.01, 0.15, 0.09, BODY], [0, 0.745, 0, 0.065, 0.065, BODY]], 8); loft([[0, 0.72, 0.005, 0.055, 0.055, HEAD], [0, 0.78, 0.015, 0.082, 0.088, HEAD], [0, 0.87, 0.012, 0.096, 0.108, HEAD], [0, 0.95, 0.0, 0.085, 0.095, HEAD]], 8); loft([[0, 0.9, -0.014, 0.106, 0.114, HAIR], [0, 0.965, -0.012, 0.1, 0.106, HAIR], [0, 1.01, -0.01, 0.065, 0.07, HAIR], [0, 1.025, -0.01, 0.0, 0.0, HAIR]], 8);
    for (const s of [-1, 1]) loft([[s * 0.235, 0.6, 0.0, 0.062, 0.062, ARM], [s * 0.285, 0.86, 0.03, 0.05, 0.05, ARM], [s * 0.3, 1.12, 0.05, 0.036, 0.036, ARM], [s * 0.305, 1.22, 0.055, 0.042, 0.03, ARM], [s * 0.305, 1.3, 0.055, 0.01, 0.01, ARM]], 6);
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(K, 1)); { const N: number[] = [], C = [0, 0.3, 0]; const f = new THREE.Vector3(); for (let i = 0; i < P.length; i += 3) { const k = K[i / 3], cy = k === HEAD || k === HAIR ? 0.87 : k === ARM ? P[i + 1] : Math.min(0.55, P[i + 1] * 0.9), cx = k === ARM ? Math.sign(P[i]) * (0.235 + Math.max(0, P[i + 1] - 0.6) * 0.1) : 0; f.set(P[i] - cx, (P[i + 1] - cy) * (k === ARM ? 0 : 1), P[i + 2] - (k === ARM ? 0.03 : 0)).normalize(); N.push(f.x, f.y, f.z); } void C; g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); } return g;
}
const SKIN = ['#f1c7a3', '#e0a87e', '#c68a5e', '#a06a42', '#7a4c2e', '#5a3622'], HAIRC = ['#2a1c14', '#4a2f1c', '#8a5a2c', '#c9a15a', '#15120f', '#777', '#fff'], NEUT = ['#e8e4d8', '#6b7280', '#39424e', '#9aa3ad', '#b9a27c', '#54616b', '#d8d2c4'];

export class Crowd {
  group = new THREE.Group(); count = 0; tris = 0; private u = { uT: { value: 0 }, uEx: { value: new THREE.Vector3() }, uWave: { value: -1 } }; ex = [0, 0]; want = [0, 0]; time = 0; private motion = 1;
  constructor(seats: Seat[], home: string[], away: string[], density: number, winter: boolean, seed: number, rich = true) {
    const R = new RNG(seed); const keep = seats.filter(() => R.chance(density));
    for (const far of [false, true]) {
      const S = keep.filter(s => (s.far || !rich) === far); if (!S.length) continue; const g = fanGeo(far), n = S.length, A = new Float32Array(n * 4), I = new Float32Array(n * 4), C = new Float32Array(n * 3), K = new Float32Array(n * 3), H = new Float32Array(n * 3), c = new THREE.Color();
      S.forEach((s, i) => {
        A.set([s.x + R.range(-0.1, 0.1), s.y, s.z + R.range(-0.06, 0.06), s.yaw + R.range(-0.25, 0.25)], i * 4); const side = s.side === 2 ? 2 : R.chance(0.93) ? s.side : 2; I.set([R.next(), side, R.range(0.92, 1.12), R.next()], i * 4);
        const team = side === 0 ? home : side === 1 ? away : NEUT; c.set(R.chance(side === 2 ? 1 : 0.76) ? R.pick(team) : R.pick(NEUT)); c.multiplyScalar(R.range(0.8, 1.08)); C.set([c.r, c.g, c.b], i * 3); c.set(R.pick(SKIN)); K.set([c.r, c.g, c.b], i * 3); c.set(R.chance(winter ? 0.75 : 0.28) ? R.pick(side === 1 ? away : home) : R.pick(HAIRC)); H.set([c.r, c.g, c.b], i * 3);
      });
      g.setAttribute('aPos', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(I, 4)); g.setAttribute('aShirt', new THREE.InstancedBufferAttribute(C, 3)); g.setAttribute('aSkin', new THREE.InstancedBufferAttribute(K, 3)); g.setAttribute('aHair', new THREE.InstancedBufferAttribute(H, 3)); g.instanceCount = n;
      const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = s => {
        Object.assign(s.uniforms, this.u, { uNear: NEAR }); s.vertexShader = s.vertexShader.replace('void main() {', `attribute float aPart; attribute vec4 aPos, aInfo; attribute vec3 aShirt, aSkin, aHair; varying vec3 vC; uniform float uT, uWave; uniform vec3 uEx;
          vec3 rotY(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); }
          void main() { vC = aPart < .5 ? aShirt : aPart < 1.5 ? aSkin : aPart < 2.5 ? mix(aShirt, aSkin, .75) : aHair; if (aPart < .5) vC *= .45 + .55 * smoothstep(0., .55, position.y);`)
          .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = rotY(normal, aPos.w);')
          .replace('#include <begin_vertex>', `float ex = aInfo.y < .5 ? uEx.x : aInfo.y < 1.5 ? uEx.y : max(uEx.x, uEx.y) * .55; float wv = exp(-pow((aPos.x - uWave) / 7., 2.)); ex = max(ex, wv);
            float up = smoothstep(aInfo.w * .75, aInfo.w * .75 + .22, ex), hop = up * ex * max(0., sin(uT * (8.5 + aInfo.x * 3.) + aInfo.x * 40.)) * .34; vec3 q = position * aInfo.z;
            if (aPart > 1.5 && aPart < 2.5) { float arm = up * smoothstep(.35, .7, ex + aInfo.x * .3); float k = max(0., position.y - .55); q.y = mix(.5 - k * .5, position.y, arm) * aInfo.z; q.z += (1. - arm) * .12; q.x += arm * sin(uT * 9. + aInfo.x * 30.) * .1 * k; }
            q.x += sin(uT * (.7 + aInfo.x) + aInfo.x * 20.) * .03 * position.y; q.y += hop + mix(-.12, .34, up); vec3 transformed = rotY(q, aPos.w) + aPos.xyz;`);
        s.fragmentShader = nearFrag(s.fragmentShader).replace('void main() {', 'varying vec3 vC;\nvoid main() {').replace('#include <color_fragment>', 'diffuseColor.rgb = vC;').replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;');
      }; const M = new THREE.Mesh(g, m); M.frustumCulled = false; this.group.add(M); this.count += n; this.tris += (g.getAttribute('position').count / 3) * n;
    }
  }
  /** team roars; the other side slumps. */
  cheer(team: number, amt: number) { this.want[team] = Math.max(this.want[team], amt); }
  calm(m: boolean) { this.motion = m ? 0.35 : 1; }
  wave() { this.u.uWave.value = -75; }
  update(dt: number) {
    this.time += dt; this.u.uT.value = this.time; for (const i of [0, 1]) { this.want[i] = Math.max(0.1, this.want[i] - dt * 0.2); this.ex[i] += (this.want[i] - this.ex[i]) * Math.min(1, dt * (this.want[i] > this.ex[i] ? 9 : 1.6)); }
    this.u.uEx.value.set(this.ex[0] * this.motion, this.ex[1] * this.motion, 0); if (this.u.uWave.value > -90) { this.u.uWave.value += dt * 24; if (this.u.uWave.value > 85) this.u.uWave.value = -100; }
  }
}
