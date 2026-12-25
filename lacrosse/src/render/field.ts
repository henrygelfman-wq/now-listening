// Turf, painted lines, crests on the grass, and the two goals with live nets.
import * as THREE from 'three';
import { FIELD } from '../config';
import type { TeamDef } from '../data/teams';
import { drawCrest } from './crests';

export interface Turf { a: string; b: string; out: string; line: string; track: string | null; snow: number; wear: string; wet: number }
let noiseTex: THREE.DataTexture | null = null;
export function noise(): THREE.DataTexture {
  if (noiseTex) return noiseTex; const N = 256, d = new Uint8Array(N * N * 4); let s = 77; const r = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const oct = (n: number) => { const g = Array.from({ length: n * n }, r); return (x: number, y: number) => { const u = (x / N) * n, v = (y / N) * n, i = Math.floor(u), j = Math.floor(v), f = u - i, h = v - j, a = f * f * (3 - 2 * f), b = h * h * (3 - 2 * h), G = (p: number, q: number) => g[(p % n) + (q % n) * n]; return (G(i, j) * (1 - a) + G(i + 1, j) * a) * (1 - b) + (G(i, j + 1) * (1 - a) + G(i + 1, j + 1) * a) * b; }; };
  const o = [8, 16, 32, 64, 128].map(oct); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; d[i] = 255 * (o[0](x, y) * 0.5 + o[1](x, y) * 0.3 + o[2](x, y) * 0.2); d[i + 1] = 255 * (o[2](x, y) * 0.4 + o[3](x, y) * 0.6); d[i + 2] = 255 * (o[4](x, y) * 0.5 + r() * 0.5); d[i + 3] = 255; }
  noiseTex = new THREE.DataTexture(d, N, N); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter; noiseTex.generateMipmaps = true; noiseTex.anisotropy = 4; noiseTex.needsUpdate = true; return noiseTex;
}
/** Left half: midfield crest. Right half: the school's name for the end zones. */
function paintTex(home: TeamDef): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const g = c.getContext('2d')!; drawCrest(g, home, 512, 512, 900);
  g.save(); g.translate(1536, 512); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; const t = home.mascot.toUpperCase(); let s = 420; g.font = `${s}px Graduate, serif`; const w = g.measureText(t).width; s *= Math.min(1, 980 / w); g.font = `${s}px Graduate, serif`; g.scale(1, Math.min(2.4, 620 / s)); g.fillText(t, 0, 8); g.restore();
  const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 8; return x;
}
export function makeField(home: TeamDef, turf: Turf): THREE.Mesh {
  const m = new THREE.MeshStandardMaterial({ roughness: 1 - turf.wet * 0.5, metalness: 0 }); const col = (h: string) => ({ value: new THREE.Color(h) });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uN: { value: noise() }, uP: { value: paintTex(home) }, uA: col(turf.a), uB: col(turf.b), uO: col(turf.out), uL: col(turf.line), uT: col(turf.track ?? '#000'), uW: col(turf.wear), uK: { value: new THREE.Vector4(turf.track ? 1 : 0, turf.snow, turf.wet, 0) } });
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vW;\nvoid main() { vW = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vW; uniform sampler2D uN, uP; uniform vec3 uA, uB, uO, uL, uT, uW; uniform vec4 uK;
      float gRough; float ln(float d, float w, float aa) { return 1. - smoothstep(w - aa, w + aa, abs(d)); }
      float seg(vec2 p, vec2 a, vec2 b, float w, float aa) { vec2 d = b - a; float t = clamp(dot(p - a, d) / dot(d, d), 0., 1.); return 1. - smoothstep(w - aa, w + aa, length(p - a - d * t)); }
      float rbox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
      void main() {`).replace('#include <color_fragment>', `
      vec2 p = vW.xz; float aa = max(length(fwidth(p)) * .7, .012); vec3 n1 = texture2D(uN, p / 47.).rgb, n2 = texture2D(uN, p / 9.3).rgb, n3 = texture2D(uN, p / 1.9).rgb;
      float inF = 1. - smoothstep(0., .5, rbox(p, vec2(58., 35.5), 2.));
      float st = smoothstep(-.12, .12, sin(p.x * 3.14159 / 5.) / max(.15, fwidth(p.x) * 2.)); float cross_ = smoothstep(-.12, .12, sin(p.y * 3.14159 / 5.) / .3);
      vec3 g = mix(uA, uB, clamp(st * .8 + cross_ * .2 + (n1.r - .5) * .7, 0., 1.)); vec3 c = mix(uO * (.82 + .4 * n1.r), g, inF);
      c *= .8 + .24 * n2.g + .2 * n3.b;
      float wr = max(1. - smoothstep(1.5, 5.5, length(vec2(abs(p.x) - 38.5, p.y * .8)) + n2.r * 3.2), 1. - smoothstep(.3, 3.4, length(p) + n2.r * 3.)); c = mix(c, uW * (.75 + .5 * n3.b), wr * .62 * step(uK.y, .5));
      if (uK.x > .5) { float t = rbox(p, vec2(74., 47.), 40.); float on = smoothstep(0., .1, t) * (1. - smoothstep(9., 9.1, t)); vec3 tc = uT * (.86 + .28 * n3.b); float lane = 0.; for (int i = 0; i <= 6; i++) lane = max(lane, ln(t - .12 - float(i) * 1.46, .05, aa)); c = mix(c, mix(tc, vec3(.85), lane * .8), on); }
      vec2 q = abs(p); float L = 0.; const float W = .07;
      if (q.x < 57. && q.y < 36.) {
        L = max(L, ln(max(q.x - 55., q.y - 30.), W, aa)); float ins = step(q.x, 55.) * step(q.y, 30.);
        L = max(L, ins * ln(p.x, W, aa)); L = max(L, ins * ln(q.x - 20., W, aa)); L = max(L, step(q.x, 10.) * ln(q.y - 20., W, aa));
        L = max(L, seg(vec2(q.x, p.y), vec2(20., -20.), vec2(55., -20.), .03, aa) * .0);
        vec2 gp = vec2(q.x - 40., p.y); L = max(L, ln(length(gp) - 3., W, aa)); L = max(L, seg(gp, vec2(0., -1.), vec2(0., 1.), .05, aa));
        L = max(L, seg(p, vec2(-.45, -.45), vec2(.45, .45), .06, aa)); L = max(L, seg(p, vec2(-.45, .45), vec2(.45, -.45), .06, aa));
        L = max(L, seg(vec2(q.x, p.y), vec2(5., 30.), vec2(5., 33.4), W, aa)); L = max(L, seg(vec2(q.x, p.y), vec2(5., 33.4), vec2(27., 33.4), W, aa) * step(.5, fract(q.x)));
        vec2 dx = p / 13. + .5; float on = 0.;
        if (dx.x > 0. && dx.x < 1. && dx.y > 0. && dx.y < 1.) { vec4 t = texture2D(uP, vec2((1. - dx.x) * .5, dx.y)); on = t.a * (.62 + .3 * n3.b); c = mix(c, t.rgb * .92, on * (1. - uK.y * .5)); }
        vec2 e = vec2((q.x - 45.2) / 7.4, sign(p.x) * p.y / 26. + .5); if (e.x > 0. && e.x < 1. && e.y > 0. && e.y < 1. && q.x > 43.) { vec4 t = texture2D(uP, vec2(.5 + (sign(p.x) > 0. ? e.x : e.x) * .5 * .98 + .005, e.y)); c = mix(c, uL * .95, t.a * (.42 + .3 * n3.b)); }
      }
      if (uK.y > .01) { float sn = smoothstep(.62 - uK.y * .5, .74 - uK.y * .5, n1.r * .55 + n2.r * .4 + (1. - inF) * .5 - n3.b * .1); vec3 sc = vec3(.86, .9, .97) * (.84 + .2 * n2.g + .1 * n3.b); float clear_ = clamp(L * 1.2, 0., 1.); c = mix(c, sc, sn * (1. - clear_ * .9) * .94); }
      c = mix(c, uL * (.8 + .22 * n3.b), clamp(L, 0., 1.) * (.9 - .22 * n2.r)); c *= 1. - .22 * uK.z;
      gRough = 1. - uK.z * (.35 + .4 * smoothstep(.45, .7, n1.r)); diffuseColor.rgb = c;`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;');
  };
  const M = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), m); M.rotation.x = -Math.PI / 2; M.receiveShadow = true; return M;
}

/** A goal: painted pipe, ground frame and a cord net that ripples and bulges. */
export class Goal {
  group = new THREE.Group(); private hit = { value: new THREE.Vector4(0, 0, 0, 99) }; private amp = { value: 0 }; private ball = { value: new THREE.Vector4(0, 0, 0, 0) }; side: number;
  constructor(side: number, net = '#ffffff') {
    this.side = side; const pipe = new THREE.MeshStandardMaterial({ color: '#ff5a10', roughness: 0.35 }), R = 0.055, bar = (a: THREE.Vector3, b: THREE.Vector3, r = R) => { const d = b.clone().sub(a), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length() + r, 10), pipe); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); m.castShadow = true; this.group.add(m); };
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), D = FIELD.goalDepth; bar(v(0, 0, -1), v(0, 2, -1)); bar(v(0, 0, 1), v(0, 2, 1)); bar(v(0, 2, -1), v(0, 2, 1)); bar(v(0, 0.03, -1), v(D, 0.03, 0), 0.035); bar(v(0, 0.03, 1), v(D, 0.03, 0), 0.035);
    const P: number[] = [], N: number[] = [], U: number[] = [], n = 18, frame = (s: number): [number, number] => (s < 1 / 3 ? [s * 3 * 2, -1] : s < 2 / 3 ? [2, -1 + (s - 1 / 3) * 6] : [2 - (s - 2 / 3) * 6, 1]);
    const pt = (s: number, t: number) => { const [y, z] = frame(s), sag = Math.sin(t * Math.PI) * 0.1; return [t * D, Math.max(0.02, y * (1 - t) - (y > 1.9 ? sag : 0)), z * (1 - t)]; };
    for (let i = 0; i < n * 3; i++) for (let j = 0; j < n; j++) { const s0 = i / (n * 3), s1 = (i + 1) / (n * 3), a = pt(s0, j / n), b = pt(s1, j / n), c = pt(s1, (j + 1) / n), d = pt(s0, (j + 1) / n), top = i >= n && i < 2 * n, nm = top ? [0.65, 0.75, 0] : i < n ? [0.4, 0, -0.9] : [0.4, 0, 0.9]; for (const q of [a, b, c, a, c, d]) { P.push(...q); N.push(...nm); U.push(q[0], top ? q[2] : q[1]); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    const m = new THREE.MeshLambertMaterial({ color: net, side: THREE.DoubleSide, transparent: true, depthWrite: false });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uHit: this.hit, uAmp: this.amp, uBall: this.ball }); s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec2 vU; uniform vec4 uHit, uBall; uniform float uAmp;\nvoid main() { vU = uv;').replace('#include <begin_vertex>', `vec3 transformed = position; float edge = smoothstep(0., .35, position.x) * (1. - smoothstep(1.9, 2.33, position.x) * .7);
        float dh = distance(position, uHit.xyz), tt = uHit.w; float w = uAmp * exp(-tt * 3.4) * exp(-dh * .75) * sin(dh * 5. - tt * 24. + 1.57) * edge; transformed += normal * w + vec3(1., 0., 0.) * abs(w) * .5;
        if (uBall.w > .5) { float db = distance(position, uBall.xyz); transformed += normal * .3 * exp(-db * db * 7.) * edge; }`);
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec2 vU;\nvoid main() {').replace('#include <color_fragment>', `vec2 q = vec2(vU.x + vU.y, vU.x - vU.y) / .165; vec2 f = fwidth(q); vec2 d = abs(fract(q) - .5); vec2 l = 1. - smoothstep(.07 - f * .6, .07 + f, .5 - d); float a = max(l.x, l.y); float far_ = clamp((max(f.x, f.y) - .25) * 2.2, 0., 1.); diffuseColor.a = mix(a * .95, .34, far_); if (diffuseColor.a < .02) discard;`);
    };
    const net3 = new THREE.Mesh(g, m); net3.renderOrder = 2; net3.frustumCulled = false; this.group.add(net3); this.group.position.set(side * FIELD.goalX, 0, 0); if (side < 0) this.group.rotation.y = Math.PI;
  }
  private local(x: number, z: number): [number, number] { return this.side > 0 ? [x - FIELD.goalX, z] : [-x - FIELD.goalX, -z]; }
  strike(x: number, y: number, z: number, v: number) { const [lx, lz] = this.local(x, z); this.hit.value.set(Math.min(2.1, lx + 0.9), y * 0.7, lz * 0.6, 0); this.amp.value = Math.min(0.55, 0.12 + v * 0.006); }
  update(dt: number, ball: { x: number; y: number; z: number } | null) { this.hit.value.w += dt; if (ball) { const [lx, lz] = this.local(ball.x, ball.z); this.ball.value.set(lx, ball.y, lz, 1); } else this.ball.value.w = 0; }
}
