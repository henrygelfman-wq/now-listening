import * as THREE from 'three';
/** Tyre tracks and footprints: a scrolling 48 m height mask around the player that slowly fills back in. */
const SIZE = 48, RES = 1024, CELL = 3, MAXQ = 96;
export class Trails {
  rt = new THREE.WebGLRenderTarget(RES, RES, { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
  uniforms = { uTrail: { value: this.rt.texture }, uTrailC: { value: new THREE.Vector2(1e6, 1e6) } };
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private pos = new Float32Array(MAXQ * 4 * 3); private q = new Float32Array(MAXQ * 4 * 3); private n = 0;
  private geo = new THREE.BufferGeometry(); private stamp: THREE.Mesh; private fill: THREE.Mesh; private clear: THREE.Mesh;
  private cx = 1e9; private cz = 1e9; private fillT = 0; private first = true;
  constructor() {
    const idx: number[] = []; for (let i = 0; i < MAXQ; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    this.geo.setIndex(idx);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('q', new THREE.BufferAttribute(this.q, 3).setUsage(THREE.DynamicDrawUsage));
    const vs = 'attribute vec3 q; varying vec3 vq; void main(){ vq=q; gl_Position=vec4(position.xy,0.,1.); }';
    const base = { depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide };
    this.stamp = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ ...base, vertexShader: vs, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      fragmentShader: `varying vec3 vq; void main(){ float d=abs(vq.x); // quad is 2.4x the tyre; r = groove, g = pushed-up edge
        float g=smoothstep(.46,.30,d); float e=smoothstep(.30,.48,d)*smoothstep(1.,.62,d); if(vq.y<0.){ d=length(vq.xy+vec2(0.,1.5)); g=smoothstep(.62,.4,length(vec2(vq.x*1.5,(vq.y+1.5)*1.1))); e=0.; }
        gl_FragColor=vec4(g*vq.z, e*vq.z*.8, 0., 1.); }` }));
    const quad = new THREE.PlaneGeometry(2, 2);
    this.fill = new THREE.Mesh(quad, new THREE.ShaderMaterial({ ...base, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'void main(){gl_FragColor=vec4(1./255.,1./255.,0.,0.);}',
      blending: THREE.CustomBlending, blendEquation: THREE.ReverseSubtractEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
    this.clear = new THREE.Mesh(quad.clone(), new THREE.ShaderMaterial({ ...base, transparent: false, blending: THREE.NoBlending, uniforms: { r: { value: new THREE.Vector4() } },
      vertexShader: 'uniform vec4 r; void main(){gl_Position=vec4(mix(r.xy,r.zw,position.xy*.5+.5)*2.-1.,0.,1.);}', fragmentShader: 'void main(){gl_FragColor=vec4(0.);}' }));
    for (const m of [this.stamp, this.fill, this.clear]) m.frustumCulled = false;
  }
  private quad(ax: number, az: number, bx: number, bz: number, w: number, depth: number, foot: boolean) {
    if (this.n >= MAXQ - 4) return;
    let dx = bx - ax, dz = bz - az; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const px = -dz * w, pz = dx * w;
    const c = [[ax - px, az - pz], [ax + px, az + pz], [bx - px, bz - pz], [bx + px, bz + pz]];
    const ox = Math.floor(ax / SIZE), oz = Math.floor(az / SIZE);
    const wrap = (i: number, o: number) => { let mn = 9, mx = -9; for (const p of c) { const v = p[i] / SIZE - o; mn = Math.min(mn, v); mx = Math.max(mx, v); } return mn < 0 ? [0, 1] : mx > 1 ? [0, -1] : [0]; };
    for (const sx of wrap(0, ox)) for (const sz of wrap(1, oz)) {
      const k = this.n++; if (k >= MAXQ) return;
      for (let i = 0; i < 4; i++) { const o = (k * 4 + i) * 3;
        this.pos[o] = (c[i][0] / SIZE - ox + sx) * 2 - 1; this.pos[o + 1] = (c[i][1] / SIZE - oz + sz) * 2 - 1;
        this.q[o] = i & 1 ? 1 : -1; this.q[o + 1] = foot ? (i < 2 ? -2.4 : -.6) : i >> 1; this.q[o + 2] = depth; }
    }
  }
  tyre(ax: number, az: number, bx: number, bz: number, width: number, depth: number) { this.quad(ax, az, bx, bz, width * 1.2, depth, false); }
  foot(x: number, z: number, yaw: number) { const s = Math.sin(yaw) * .16, c = Math.cos(yaw) * .16; this.quad(x - s, z - c, x + s, z + c, .12, .8, true); }
  render(r: THREE.WebGLRenderer, x: number, z: number, dt: number, snowing: number) {
    const old = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; r.setRenderTarget(this.rt);
    if (this.first) { r.setClearColor(0, 0); r.clearColor(); this.first = false; }
    const cx = Math.round(x / CELL), cz = Math.round(z / CELL), N = SIZE / CELL, u = (this.clear.material as THREE.ShaderMaterial).uniforms.r.value as THREE.Vector4;
    if (cx !== this.cx || cz !== this.cz) {
      const jump = Math.abs(cx - this.cx) >= N || Math.abs(cz - this.cz) >= N, md = (v: number) => ((v % N) + N) % N;
      if (jump) { u.set(0, 0, 1, 1); r.render(this.clear, this.cam); }
      else {
        for (let c = this.cx; c !== cx; c += Math.sign(cx - this.cx)) { const e = md(cx > this.cx ? c + N / 2 : c - N / 2 - 1); u.set(e / N, 0, (e + 1) / N, 1); r.render(this.clear, this.cam); }
        for (let c = this.cz; c !== cz; c += Math.sign(cz - this.cz)) { const e = md(cz > this.cz ? c + N / 2 : c - N / 2 - 1); u.set(0, e / N, 1, (e + 1) / N); r.render(this.clear, this.cam); }
      }
      this.cx = cx; this.cz = cz; this.uniforms.uTrailC.value.set(cx * CELL, cz * CELL);
    }
    this.fillT += dt * (.35 + snowing * 1.6); if (this.fillT > .3) { this.fillT = 0; r.render(this.fill, this.cam); }   // ~2 min to fill in light snow
    if (this.n) { this.geo.setDrawRange(0, Math.min(this.n, MAXQ) * 6); this.geo.attributes.position.needsUpdate = this.geo.attributes.q.needsUpdate = true; r.render(this.stamp, this.cam); this.n = 0; }
    r.setRenderTarget(old); r.autoClear = ac;
  }
}
export const TRAIL_SIZE = SIZE;
