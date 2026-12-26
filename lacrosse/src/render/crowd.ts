// Fans. The same sculpted people as the sidelines are posed and photographed once when a venue loads;
// every seat then shows one of those photographs, dyed to its own shirt colour and lit by the ground's own lights.
import * as THREE from 'three';
import { RNG } from '../core/math';
import type { TeamDef } from '../data/teams';
import { nearFrag, NEAR } from './build';
import { baseView, Figures } from './figures';
import { PAL, NP } from './body';

/** y is the bench. up: a fan with no bench, always on their feet. */
export interface Seat { x: number; y: number; z: number; yaw: number; side: 0 | 1 | 2; far: boolean; up?: boolean }
const POSES = ['sit0', 'sit1', 'sit2', 'clap0', 'clap1', 'arms0', 'arms1', 'fist'], COLS = POSES.length, ROWS = 8, CELL_W = 1.45, CELL_H = 2.9;
const HAIRC = ['#2a1c14', '#5a3a22', '#17120f', '#8d6a3c'], PANTS = ['#26304a', '#8f8266', '#1d1f25', '#3d4d6b', '#6b6f77', '#2f3b57', '#a39777', '#24262c'], SKINS = [0, 3, 1, 5, 2, 0, 4, 1], NEUT = ['#e8e4d8', '#6b7280', '#39424e', '#9aa3ad', '#b9a27c', '#54616b', '#d8d2c4'];

/** Two sheets of the same photographs: everyone in black, and everyone in white. Their difference is where the dye goes. */
function photograph(r: THREE.WebGLRenderer, home: TeamDef, away: TeamDef, cell: number) {
  const W = cell * COLS, H = cell * 2 * ROWS, mk = () => new THREE.WebGLRenderTarget(W, H, { samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }), A = mk(), B = mk();
  const F = new Figures(1, home, away, 1), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-CELL_W / 2, CELL_W / 2, CELL_H, 0, 0.1, 20); cam.position.set(0, 0.35, 8); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); sc.add(F.group, new THREE.HemisphereLight('#ffffff', '#59606a', 1.7)); const key = new THREE.DirectionalLight('#ffffff', 2.3); key.position.set(-3, 7, 6); sc.add(key);
  const old = r.getRenderTarget(), tm = r.toneMapping, ac = r.autoClear, cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), sh = r.shadowMap.enabled; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = false; r.setClearColor(0, 0); r.autoClear = false;
  for (const t of [A, B]) { r.setRenderTarget(t); r.clear(); t.scissorTest = true; }
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    const v = { ...baseView(), st: 'fan' as const, sub: POSES[col], stick: false, height: 1.86 + ((row * 7) % 5) * 0.035, build: ((row * 3) % 5) * 0.4 - 0.6, face: Math.PI / 2 + ((row * 5 + col * 3) % 7 - 3) * 0.05, lz: 20, lx: ((row + col) % 3 - 1) * 5, ly: 0.5, seed: row }; F.anims[0].init = false; F.anims[0].time = row * 1.7;
    for (const [t, dye] of [[A, '#000000'], [B, '#ffffff']] as const) {
      const p: string[] = new Array(NP).fill('#202228'), cap = row < 4; p[PAL.jersey] = p[PAL.trim] = dye; p[PAL.shorts] = PANTS[row]; p[PAL.skin] = '@' + SKINS[row]; p[PAL.helmet] = cap ? [home.c1, home.c2, away.c1, away.c2][row] : HAIRC[row - 4]; p[PAL.hair] = HAIRC[row % 4]; p[PAL.shoe] = row % 2 ? '#d9d9d6' : '#2a2c31';
      F.palette(0, p, -1, cap ? 2 : 3, row > 1 ? 1 : 0); for (let i = 0; i < (t === A ? 40 : 1); i++) F.update(0, v as any, t === A ? 0.05 : 0, 1); F.commit(1, undefined, 40, 0);
      t.viewport.set(col * cell, row * cell * 2, cell, cell * 2); t.scissor.copy(t.viewport); r.setRenderTarget(t); r.render(sc, cam);
    }
  }
  r.setRenderTarget(old); r.toneMapping = tm; r.shadowMap.enabled = sh; r.autoClear = ac; r.setClearColor(cc, ca); F.dispose(); return [A, B] as const;
}

export class Crowd {
  group = new THREE.Group(); count = 0; tris = 0; private u = { uT: { value: 0 }, uEx: { value: new THREE.Vector3() }, uWave: { value: -1 } }; ex = [0, 0]; want = [0, 0]; time = 0; private motion = 1; private shots: readonly THREE.WebGLRenderTarget[] = [];
  constructor(r: THREE.WebGLRenderer, teams: [TeamDef, TeamDef], seats: Seat[], home: string[], away: string[], density: number, winter: boolean, seed: number, rich = true) {
    const R = new RNG(seed), S = seats.filter(() => R.chance(density)), n = S.length; if (!n) return; this.shots = photograph(r, ...teams, rich ? 160 : 96);
    const A = new Float32Array(n * 4), I = new Float32Array(n * 4), C = new Float32Array(n * 3), c = new THREE.Color();
    S.forEach((s, i) => {
      A.set([s.x + R.range(-0.1, 0.1), s.y - 0.34, s.z + R.range(-0.06, 0.06), s.yaw], i * 4); const side = s.side === 2 ? 2 : R.chance(0.93) ? s.side : 2, team = side === 0 ? home : side === 1 ? away : NEUT;
      const row = side < 2 && R.chance(0.45) ? side * 2 + (R.chance(0.7) ? 0 : 1) : 4 + R.int(0, 3); I.set([R.next(), side, row + (R.chance(0.5) ? 0.5 : 0), s.up ? -1 : R.next()], i * 4);
      c.set(R.chance(side === 2 ? 1 : 0.76) ? R.pick(team) : R.pick(NEUT)).multiplyScalar(R.range(0.75, 1.08) * (winter ? 0.8 : 1)); C.set([c.r, c.g, c.b], i * 3);
    });
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aPos', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(I, 4)); g.setAttribute('aShirt', new THREE.InstancedBufferAttribute(C, 3)); g.instanceCount = n;
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u, { uNear: NEAR, uA: { value: this.shots[0].texture }, uB: { value: this.shots[1].texture } });
      s.vertexShader = s.vertexShader.replace('void main() {', `attribute vec4 aPos, aInfo; attribute vec3 aShirt; varying vec3 vC; varying vec2 vQ; uniform float uT, uWave; uniform vec3 uEx;
        void main() { vC = aShirt; float ex = aInfo.y < .5 ? uEx.x : aInfo.y < 1.5 ? uEx.y : max(uEx.x, uEx.y) * .55; ex = max(ex, exp(-pow((aPos.x - uWave) / 7., 2.)));
          float th = max(0., aInfo.w) * .75, up = step(th + .1, ex), wild = up * step(.45, ex + aInfo.x * .35), h = fract(aInfo.x * 37.), beat = step(.5, fract(uT * (2.2 + h) + aInfo.x * 9.));
          float col = aInfo.w < 0. ? 4. : floor(fract(aInfo.x * 13. + floor(uT * .11 + aInfo.x * 5.) * .37) * 3.); if (up > .5) col = wild > .5 ? (h > .78 ? 7. : 5. + beat) : 3. + beat;
          float hop = wild * ex * max(0., sin(uT * (8.5 + aInfo.x * 3.) + aInfo.x * 40.)) * .26, fl = fract(aInfo.z) > .25 ? -1. : 1.;
          vQ = vec2((col + .5 + position.x * fl * .98) / ${COLS}., (floor(aInfo.z) + .004 + position.y * .992) / ${ROWS}.);
          vec3 toC = normalize(vec3(cameraPosition.x - aPos.x, 0., cameraPosition.z - aPos.z)), rt = vec3(toC.z, 0., -toC.x); float sway = sin(uT * (.7 + aInfo.x) + aInfo.x * 20.) * .035 * position.y;`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3(sin(aPos.w), .9, cos(aPos.w)) + toC * .4);')
        .replace('#include <begin_vertex>', `vec3 transformed = aPos.xyz + rt * (position.x * ${CELL_W} + sway) + vec3(0., position.y * ${CELL_H} + hop, 0.);`);
      s.fragmentShader = nearFrag(s.fragmentShader).replace('void main() {', 'varying vec3 vC; varying vec2 vQ; uniform sampler2D uA, uB;\nvoid main() {')
        .replace('#include <color_fragment>', 'vec4 a = texture2D(uA, vQ), b = texture2D(uB, vQ); if (a.a < .42) discard; vec3 lo = a.rgb / a.a, hi = max(b.rgb / max(b.a, .01) - lo, 0.); diffuseColor.rgb = lo * 1.05 + hi * vC * 1.1;').replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;');
    }; const M = new THREE.Mesh(g, m); M.frustumCulled = false; this.group.add(M); this.count = n; this.tris = n * 2;
  }
  dispose() { this.shots.forEach(t => t.dispose()); }
  /** team roars; the other side slumps. */
  cheer(team: number, amt: number) { this.want[team] = Math.max(this.want[team], amt); }
  calm(m: boolean) { this.motion = m ? 0.35 : 1; }
  wave() { this.u.uWave.value = -75; }
  update(dt: number) {
    this.time += dt; this.u.uT.value = this.time; for (const i of [0, 1]) { this.want[i] = Math.max(0.1, this.want[i] - dt * 0.2); this.ex[i] += (this.want[i] - this.ex[i]) * Math.min(1, dt * (this.want[i] > this.ex[i] ? 9 : 1.6)); }
    this.u.uEx.value.set(this.ex[0] * this.motion, this.ex[1] * this.motion, 0); if (this.u.uWave.value > -90) { this.u.uWave.value += dt * 24; if (this.u.uWave.value > 85) this.u.uWave.value = -100; }
  }
}
