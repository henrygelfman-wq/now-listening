// Tiny geometry builder: piles coloured primitives into one mesh so a whole venue is a handful of draw calls.
import * as THREE from 'three';
import { noise } from './field';

const c = new THREE.Color();
export class Builder {
  pos: number[] = []; nor: number[] = []; col: number[] = []; glow: number[] = [];
  private ox = 0; private oy = 0; private oz = 0; private cs = 1; private sn = 0; private e = 0;
  at(x: number, y: number, z: number, yaw = 0) { this.ox = x; this.oy = y; this.oz = z; this.cs = Math.cos(yaw); this.sn = Math.sin(yaw); return this; }
  /** Following pieces are made of: */
  mat(k: 'plain' | 'brick' | 'wood' | 'concrete' | 'shingle' | 'glass' | 'metal' | 'tower' | 'forest') { this.e = -['plain', 'brick', 'wood', 'concrete', 'shingle', 'glass', 'metal', 'tower', 'forest'].indexOf(k); return this; }
  /** Following pieces give off their own light (0..1). */
  lit(e: number) { this.e = e; return this; }
  private v(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
    this.pos.push(this.ox + x * this.cs + z * this.sn, this.oy + y, this.oz - x * this.sn + z * this.cs); this.nor.push(nx * this.cs + nz * this.sn, ny, -nx * this.sn + nz * this.cs); this.col.push(c.r, c.g, c.b); this.glow.push(this.e);
  }
  tri(a: number[], b: number[], d: number[], color: string) {
    c.set(color); const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const p of [a, b, d]) this.v(p[0], p[1], p[2], nx, ny, nz); return this;
  }
  quad(a: number[], b: number[], d: number[], e: number[], color: string) { this.tri(a, b, d, color); return this.tri(a, d, e, color); }
  /** Box sitting on y, centred on x and z. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, top = color) {
    const X0 = x - w / 2, X1 = x + w / 2, Y1 = y + h, Z0 = z - d / 2, Z1 = z + d / 2;
    this.quad([X0, y, Z1], [X1, y, Z1], [X1, Y1, Z1], [X0, Y1, Z1], color); this.quad([X1, y, Z0], [X0, y, Z0], [X0, Y1, Z0], [X1, Y1, Z0], color);
    this.quad([X1, y, Z1], [X1, y, Z0], [X1, Y1, Z0], [X1, Y1, Z1], color); this.quad([X0, y, Z0], [X0, y, Z1], [X0, Y1, Z1], [X0, Y1, Z0], color);
    return this.quad([X0, Y1, Z1], [X1, Y1, Z1], [X1, Y1, Z0], [X0, Y1, Z0], top);
  }
  /** Tapered tube; r1 = 0 makes a cone. */
  tube(x: number, y: number, z: number, r0: number, r1: number, h: number, color: string, n = 8, cap = true) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, A = [x + Math.cos(a) * r0, y, z + Math.sin(a) * r0], B = [x + Math.cos(b) * r0, y, z + Math.sin(b) * r0], C = [x + Math.cos(b) * r1, y + h, z + Math.sin(b) * r1], D = [x + Math.cos(a) * r1, y + h, z + Math.sin(a) * r1];
      this.tri(A, C, B, color); if (r1 > 0) { this.tri(A, D, C, color); if (cap) this.tri([x, y + h, z], C, D, color); }
    } return this;
  }
  roof(x: number, y: number, z: number, w: number, h: number, d: number, color: string, wall = color) {
    const X0 = x - w / 2, X1 = x + w / 2, Z0 = z - d / 2, Z1 = z + d / 2, Y = y + h; this.quad([X0, y, Z1], [X1, y, Z1], [X1, Y, z], [X0, Y, z], color); this.quad([X1, y, Z0], [X0, y, Z0], [X0, Y, z], [X1, Y, z], color);
    this.tri([X0, y, Z0], [X0, y, Z1], [X0, Y, z], wall); return this.tri([X1, y, Z1], [X1, y, Z0], [X1, Y, z], wall);
  }
  ball(x: number, y: number, z: number, r: number, color: string, sy = 1, detail = 0) {
    const g = new THREE.IcosahedronGeometry(r, detail), p = g.getAttribute('position'); for (let i = 0; i < p.count; i += 3) this.tri([x + p.getX(i), y + p.getY(i) * sy, z + p.getZ(i)], [x + p.getX(i + 1), y + p.getY(i + 1) * sy, z + p.getZ(i + 1)], [x + p.getX(i + 2), y + p.getY(i + 2) * sy, z + p.getZ(i + 2)], color); g.dispose(); return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('aGlow', new THREE.Float32BufferAttribute(this.glow, 1)); return g;
  }
}
/** Things closer to the lens than uNear dissolve, so scenery can never hide the play. */
export const NEAR = { value: 15 };
export const nearFrag = (s: string) => s.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  { float nd = length(vViewPosition); float dz = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))); if (nd < uNear * (.75 + .5 * dz)) discard; }`).replace('void main() {', 'uniform float uNear;\nvoid main() {');
export function sceneryMaterial(fade = true): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, metalness: 0, envMapIntensity: 0.6 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uNear: NEAR, uN: { value: noise() } }); s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float aGlow; varying float vGlow; varying vec3 vWp; varying vec3 vWn;\nvoid main() { vGlow = aGlow;').replace('#include <project_vertex>', '#include <project_vertex>\n vWp = (modelMatrix * vec4(transformed, 1.)).xyz; vWn = mat3(modelMatrix) * normal;');
    if (fade) s.fragmentShader = nearFrag(s.fragmentShader);
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vGlow; varying vec3 vWp; varying vec3 vWn; uniform sampler2D uN; float sRough; vec3 lamp;\nvoid main() {').replace('#include <color_fragment>', `#include <color_fragment>
      { int k = vGlow < -.5 ? int(-vGlow + .5) : 0; vec3 n = normalize(vWn); vec2 q = abs(n.y) > .7 ? vWp.xz : vec2(dot(vWp, normalize(cross(vec3(0., 1., 0.), n) + 1e-5)), vWp.y); vec3 a = texture2D(uN, q / 11.).rgb, b = texture2D(uN, q / 1.7).rgb; float px = length(fwidth(q)); sRough = .9; vec3 c = diffuseColor.rgb; lamp = vec3(0.); c *= .84 + .2 * a.r + .12 * b.g;
        if (k == 1) { vec2 br = q / vec2(.42, .16); br.x += .5 * floor(mod(br.y, 2.)); vec2 id = floor(br), f = fract(br); float mo = max(1. - smoothstep(.0, .07 + px * 2., min(f.x, 1. - f.x) * .9), 1. - smoothstep(.0, .13 + px * 5., min(f.y, 1. - f.y))); float r = fract(sin(dot(id, vec2(12.9, 78.2))) * 43758.); float d = 1. - smoothstep(.05, .22, px); c = mix(c, mix(c * (.72 + .56 * r), vec3(.55, .5, .45), mo * .7), d); }
        else if (k == 2) { float pl = q.y / .2, id = floor(pl), f = fract(pl); float d = 1. - smoothstep(.03, .14, px); float gr = texture2D(uN, vec2(q.x / 3.1, id * .37 + f * .05)).b; c *= mix(1., (.7 + .5 * gr) * (.86 + .28 * fract(sin(id * 91.7) * 4375.)) * (1. - .55 * (1. - smoothstep(.0, .09, min(f, 1. - f)))), d); }
        else if (k == 3) { vec2 f = abs(fract(q / 2.4) - .5); float j = smoothstep(.492, .498, max(f.x, f.y)); c *= (.86 + .2 * b.b) * (1. - .25 * j) * (1. - .22 * smoothstep(.55, .8, a.g)); }
        else if (k == 4) { vec2 sh = vec2(q.x / .5, vWp.y / .22); sh.x += .5 * floor(mod(sh.y, 2.)); vec2 f = fract(sh); float d = 1. - smoothstep(.04, .2, px); c *= mix(1., (.7 + .45 * fract(sin(dot(floor(sh), vec2(3.1, 71.7))) * 4375.5)) * (.7 + .4 * f.y), d); }
        else if (k == 5) { sRough = .05; float mu = smoothstep(.455, .47, abs(fract(q.x / 1.9) - .5)); c = mix(c * .45, vec3(.62, .64, .66), mu); sRough = mix(sRough, .6, mu); }
        else if (k == 8) { vec2 w = vec2(atan(vWp.z, vWp.x) * 190., vWp.y); w.x += w.y * .35; float big = texture2D(uN, w / 95.).r, cr = texture2D(uN, w / vec2(34., 26.)).g, lf = texture2D(uN, w / vec2(12., 9.)).g; float crown = smoothstep(.34, .72, cr * .7 + lf * .3); c *= (.42 + 1.0 * crown) * (.72 + .56 * big); c = mix(c, c * vec3(1.16, 1.04, .7), smoothstep(.5, .7, big) * .5); } else if (k == 6) { sRough = .4; } else if (k == 7) { vec2 w = q / vec2(1.5, 1.9), id = floor(w), f = fract(w); float r = fract(sin(dot(id, vec2(12.9, 78.2))) * 43758.5); float on = step(.12, f.x) * step(f.x, .88) * step(.22, f.y) * step(f.y, .84); lamp = on * step(.66, r) * mix(vec3(1., .72, .36), vec3(.7, .85, 1.), step(.93, r)) * (.35 + .8 * fract(r * 37.)); c *= 1. - on * .4; sRough = .5; }
        diffuseColor.rgb = c; }`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sRough;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * max(0., vGlow) * 2.6 + lamp * .8;');
  }; m.customProgramCacheKey = () => 'scenery' + fade; return m;
}
