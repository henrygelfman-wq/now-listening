// Tiny geometry builder: piles coloured primitives into one mesh so a whole venue is a handful of draw calls.
import * as THREE from 'three';

const c = new THREE.Color();
export class Builder {
  pos: number[] = []; nor: number[] = []; col: number[] = []; glow: number[] = [];
  private ox = 0; private oy = 0; private oz = 0; private cs = 1; private sn = 0; private e = 0;
  at(x: number, y: number, z: number, yaw = 0) { this.ox = x; this.oy = y; this.oz = z; this.cs = Math.cos(yaw); this.sn = Math.sin(yaw); return this; }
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
export function sceneryMaterial(fade = true): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.uniforms.uNear = NEAR; s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float aGlow; varying float vGlow;\nvoid main() { vGlow = aGlow;');
    if (fade) s.fragmentShader = nearFrag(s.fragmentShader);
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vGlow;\nvoid main() {').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * vGlow * 2.2;');
  }; m.customProgramCacheKey = () => 'scenery' + fade; return m;
}
