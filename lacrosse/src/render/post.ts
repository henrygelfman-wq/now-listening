// Final picture: HDR scene, soft bloom, colour grade, vignette, tone map.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
const V = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
export interface Grade { lift: string; gain: string; sat: number; contrast: number; bloom: number; vig: number }
export class Post {
  rt: THREE.WebGLRenderTarget; private mips: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget][] = []; private q = new FullScreenQuad(); private down: THREE.ShaderMaterial; private blur: THREE.ShaderMaterial; private out: THREE.ShaderMaterial; bloom = true;
  constructor(samples: number, bloom: boolean) {
    this.bloom = bloom; this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples, depthBuffer: true }); const T = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); if (bloom) for (let i = 0; i < 4; i++) this.mips.push([T(), T()]);
    const M = (u: Record<string, THREE.IUniform>, f: string) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: V, fragmentShader: 'varying vec2 vUv;' + f, depthTest: false, depthWrite: false, toneMapped: false });
    this.down = M({ t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } }, 'uniform sampler2D t; uniform vec2 px; uniform float th; void main() { vec3 c = (texture2D(t, vUv + px * vec2(-1., -1.)).rgb + texture2D(t, vUv + px * vec2(1., -1.)).rgb + texture2D(t, vUv + px * vec2(-1., 1.)).rgb + texture2D(t, vUv + px).rgb) * .25; c = min(c, vec3(12.)); if (th > 0.) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(th, th * 1.9, l); } gl_FragColor = vec4(c, 1.); }');
    this.blur = M({ t: { value: null }, d: { value: new THREE.Vector2() } }, 'uniform sampler2D t; uniform vec2 d; void main() { vec3 c = texture2D(t, vUv).rgb * .227; c += (texture2D(t, vUv + d * 1.385).rgb + texture2D(t, vUv - d * 1.385).rgb) * .316; c += (texture2D(t, vUv + d * 3.231).rgb + texture2D(t, vUv - d * 3.231).rgb) * .07; gl_FragColor = vec4(c, 1.); }');
    this.out = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, b0: { value: null }, b1: { value: null }, b2: { value: null }, b3: { value: null }, uLift: { value: new THREE.Color(0, 0, 0) }, uGain: { value: new THREE.Color(1, 1, 1) }, k: { value: new THREE.Vector4(1, 1, 0.5, 0.3) }, px: { value: new THREE.Vector2() }, uFlash: { value: 0 }, uSat: { value: 1 } }, vertexShader: V, depthTest: false, depthWrite: false,
      fragmentShader: `varying vec2 vUv; uniform sampler2D t, b0, b1, b2, b3; uniform vec3 uLift, uGain; uniform vec4 k; uniform vec2 px; uniform float uFlash, uSat; void main() { vec3 c = texture2D(t, vUv).rgb; vec3 n = (texture2D(t, vUv + vec2(px.x, 0.)).rgb + texture2D(t, vUv - vec2(px.x, 0.)).rgb + texture2D(t, vUv + vec2(0., px.y)).rgb + texture2D(t, vUv - vec2(0., px.y)).rgb) * .25; c = max(vec3(0.), c + clamp(c - n, -.12, .12) * .35);
        c += (texture2D(b0, vUv).rgb * .4 + texture2D(b1, vUv).rgb * .3 + texture2D(b2, vUv).rgb * .22 + texture2D(b3, vUv).rgb * .18) * k.z; float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, k.x * uSat * 0.98); c = c * uGain + uLift * (1. - smoothstep(0., .5, l)); c = pow(max(c, 0.) / .18, vec3(k.y * 1.1)) * .18; vec2 v = vUv - .5; c *= 1. - k.w * smoothstep(.12, .62, dot(v, v) * 1.6); c += uFlash;
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.; }` });
  }
  grade(g: Grade) { this.out.uniforms.uLift.value.setStyle(g.lift, THREE.LinearSRGBColorSpace); this.out.uniforms.uGain.value.setStyle(g.gain, THREE.LinearSRGBColorSpace); this.out.uniforms.k.value.set(g.sat, g.contrast, this.bloom ? g.bloom : 0, g.vig); }
  set flash(v: number) { this.out.uniforms.uFlash.value = v; }
  set sat(v: number) { this.out.uniforms.uSat.value = v; }
  size(w: number, h: number) { this.rt.setSize(w, h); this.out.uniforms.px.value.set(1 / w, 1 / h); this.mips.forEach(([a, b], i) => { const s = 2 ** (i + 1); a.setSize(Math.max(2, w / s | 0), Math.max(2, h / s | 0)); b.setSize(Math.max(2, w / s | 0), Math.max(2, h / s | 0)); }); }
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera) {
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam); const info = { calls: r.info.render.calls, tris: r.info.render.triangles };
    if (this.bloom) { let src: THREE.Texture = this.rt.texture, w = this.rt.width, h = this.rt.height; this.mips.forEach(([a, b], i) => { this.q.material = this.down; this.down.uniforms.t.value = src; this.down.uniforms.px.value.set(0.5 / w, 0.5 / h); this.down.uniforms.th.value = i ? 0 : 1.35; r.setRenderTarget(a); this.q.render(r); this.q.material = this.blur; w = a.width; h = a.height; this.blur.uniforms.t.value = a.texture; this.blur.uniforms.d.value.set(1 / w, 0); r.setRenderTarget(b); this.q.render(r); this.blur.uniforms.t.value = b.texture; this.blur.uniforms.d.value.set(0, 1 / h); r.setRenderTarget(a); this.q.render(r); this.out.uniforms['b' + i].value = a.texture; src = a.texture; }); }
    r.setRenderTarget(null); this.q.material = this.out; this.out.uniforms.t.value = this.rt.texture; this.q.render(r); return info;
  }
  dispose() { this.rt.dispose(); this.mips.flat().forEach(t => t.dispose()); this.q.dispose(); this.down.dispose(); this.blur.dispose(); this.out.dispose(); }
}
