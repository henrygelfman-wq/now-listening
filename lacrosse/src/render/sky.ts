import * as THREE from 'three';
import { noise } from './field';
export interface SkyDef { top: string; mid: string; low: string; ground: string; sun: [number, number, number]; sunCol: string; glow: number; cloud: number; cloudCol: string; stars: number }
export function makeSky(d: SkyDef): THREE.Mesh {
  const C = (h: string) => ({ value: new THREE.Color(h) });
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uTop: C(d.top), uMid: C(d.mid), uLow: C(d.low), uGr: C(d.ground), uSun: { value: new THREE.Vector3(...d.sun).normalize() }, uSC: C(d.sunCol), uCC: C(d.cloudCol), uK: { value: new THREE.Vector4(d.glow, d.cloud, d.stars, 0) }, uN: { value: noise() }, uT: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform vec3 uTop, uMid, uLow, uGr, uSun, uSC, uCC; uniform vec4 uK; uniform sampler2D uN; uniform float uT;
      void main() { vec3 d = normalize(vD); float h = d.y; vec3 c = h > 0. ? mix(uLow, uMid, smoothstep(0., .16, h)) : mix(uLow, uGr, smoothstep(0., -.06, h)); c = mix(c, uTop, smoothstep(.1, .65, h));
        float s = max(dot(d, uSun), 0.); c += uSC * (pow(s, 6.) * .22 + pow(s, 48.) * .5) * uK.x + uSC * smoothstep(.9992, .9996, s) * 3. * uK.x;
        if (h > .01) { vec2 p = d.xz / (h + .16); float n = texture2D(uN, p * .055 + uT * .0006).r * .55 + texture2D(uN, p * .17 + uT * .0012).g * .3 + texture2D(uN, p * .5).b * .12; float k = smoothstep(.66 - uK.y * .42, .82 - uK.y * .26, n) * smoothstep(.01, .14, h); vec3 cc = uCC * (.78 + .5 * n) + uSC * pow(s, 8.) * .35 * uK.x; c = mix(c, cc, k * min(1., uK.y * 1.7));
          if (uK.z > .01) { vec2 g = d.xz / (1. + h) * 190.; vec2 id = floor(g); float r = fract(sin(dot(id, vec2(12.9, 78.2))) * 43758.5); float st = step(.988, r) * smoothstep(.45, .0, length(fract(g) - .5)) * smoothstep(.05, .35, h); c += vec3(.8, .88, 1.) * st * uK.z * (1. - k) * (.6 + .4 * sin(uT * 2. + r * 900.)); } }
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const M = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), m); M.frustumCulled = false; M.renderOrder = -10; return M;
}
/** Rain streaks or snowflakes in a box that travels with the camera. */
export class Precip {
  obj: THREE.Object3D; private u = { uT: { value: 0 }, uC: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3(56, 26, 56) } };
  constructor(kind: 'rain' | 'snow', n: number) {
    const rain = kind === 'rain', P = new Float32Array((rain ? 2 : 1) * n * 3), E = new Float32Array((rain ? 2 : 1) * n); for (let i = 0; i < n; i++) { const a = [Math.random(), Math.random(), Math.random()]; if (rain) { P.set(a, i * 6); P.set(a, i * 6 + 3); E[i * 2 + 1] = 1; } else { P.set(a, i * 3); E[i] = Math.random(); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aE', new THREE.BufferAttribute(E, 1));
    const vs = `attribute float aE; uniform float uT; uniform vec3 uC, uB; varying float vA; void main() { vec3 v = ${rain ? 'vec3(2.5, -27., 1.)' : 'vec3(1.6, -2.4, .8) * (.7 + .6 * aE)'}; vec3 p = position * uB + v * uT; ${rain ? '' : 'p.x += sin(uT * 1.3 + aE * 40.) * .5;'} p = mod(p - uC, uB) - uB * .5 + uC; ${rain ? 'p -= v * .022 * aE;' : ''} vec4 mv = viewMatrix * vec4(p, 1.); float d = -mv.z; vA = smoothstep(1.5, 6., d) * (1. - smoothstep(34., 50., d)) * step(0., p.y); gl_Position = projectionMatrix * mv; ${rain ? '' : 'gl_PointSize = clamp((26. + 30. * aE) / d, 1.2, 9.);'} }`;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: vs, fragmentShader: rain ? 'varying float vA; void main() { gl_FragColor = vec4(.78, .85, .92, vA * .3); }' : 'varying float vA; void main() { float r = length(gl_PointCoord - .5); gl_FragColor = vec4(1., 1., 1., vA * smoothstep(.5, .2, r) * .92); }' });
    this.obj = rain ? new THREE.LineSegments(g, m) : new THREE.Points(g, m); this.obj.frustumCulled = false; this.obj.renderOrder = 8;
  }
  update(t: number, cam: THREE.Vector3) { this.u.uT.value = t; this.u.uC.value.copy(cam); }
}
