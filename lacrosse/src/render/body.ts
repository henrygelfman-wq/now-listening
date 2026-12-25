// One stylized player, built in code and skinned on the GPU. Every body in the
// scene (players, refs, benches, coaches) is an instance of this single mesh.
import * as THREE from 'three';

/** Bind-pose joints, in yards, facing +Z with arms and legs hanging straight down. +X is the player's left. */
export const J = {
  pelvis: [0, 1.0, 0], chest: [0, 1.2, 0], neck: [0, 1.665, 0],
  shoulder: [0.245, 1.565, 0], elbow: [0.245, 1.25, 0], wrist: [0.245, 0.965, 0],
  hip: [0.112, 0.965, 0], knee: [0.112, 0.525, 0], ankle: [0.112, 0.085, 0],
} as const;
export const LEN = { uArm: 0.315, fArm: 0.285, thigh: 0.44, shin: 0.44, foot: 0.085 };
export const B = { pelvis: 0, chest: 1, head: 2, uaL: 3, faL: 4, haL: 5, uaR: 6, faR: 7, haR: 8, thL: 9, shL: 10, ftL: 11, thR: 12, shR: 13, ftR: 14, shaft: 15, shead: 16 };
export const NB = 17;
export const SHAFT_LEN = 1; // the shaft bone scales this to the real stick
export const PAL = { jersey: 0, trim: 1, shorts: 2, stripe: 3, helmet: 4, helmet2: 5, mask: 6, glove: 7, glove2: 8, skin: 9, sock: 10, shoe: 11, shaft: 12, plastic: 13, net: 14, dark: 15, num: 16, numOut: 17 };
export const NP = 18;
export const TEX_W = NB * 3 + NP + 1;

type Ring = { y: number; rx: number; rz: number; x?: number; z?: number; b: [number, number, number]; p: number; e?: number; gap?: boolean };

class Geo {
  pos: number[] = []; idx: number[] = []; si: number[] = []; sw: number[] = []; part: number[] = []; num: number[] = [];
  vert(x: number, y: number, z: number, b0: number, b1: number, w: number, part: number, u = 9, v = 9, f = 0) { this.pos.push(x, y, z); this.si.push(b0, b1); this.sw.push(w); this.part.push(part); this.num.push(u, v, f); return this.pos.length / 3 - 1; }
  /** Stack of superellipse rings. A ring's part colours the band above it. */
  loft(rings: Ring[], seg: number, cap = true, numbers = false) {
    let prev: number[] | null = null;
    for (let r = 0; r < rings.length; r++) {
      const R = rings[r]; const make = (part: number) => { const row: number[] = []; for (let s = 0; s < seg; s++) { const a = (s / seg) * Math.PI * 2, c = Math.cos(a), n = Math.sin(a), e = 2 / (R.e ?? 2.3); const x = (R.x ?? 0) + Math.sign(c) * Math.pow(Math.abs(c), e) * R.rx, z = (R.z ?? 0) + Math.sign(n) * Math.pow(Math.abs(n), e) * R.rz; const u = numbers ? (z >= 0 ? x : -x) / 0.4 + 0.5 : 9, v = numbers ? (R.y - 1.235) / 0.3 : 9; row.push(this.vert(x, R.y, z, R.b[0], R.b[1], R.b[2], part, u, v, numbers ? (z >= 0 ? 1 : 2) : 0)); } return row; };
      if (prev) { const top = make(rings[r - 1].p); for (let s = 0; s < seg; s++) { const a = prev[s], b = prev[(s + 1) % seg], c = top[s], d = top[(s + 1) % seg]; this.idx.push(a, c, b, b, c, d); } }
      if ((r === 0 || r === rings.length - 1) && cap) { const row = make(R.p), c = this.vert(R.x ?? 0, R.y, R.z ?? 0, R.b[0], R.b[1], R.b[2], R.p); for (let s = 0; s < seg; s++) { const a = row[s], b = row[(s + 1) % seg]; if (r === 0) this.idx.push(c, a, b); else this.idx.push(c, b, a); } }
      prev = make(R.p);
    }
  }
  /** Thin bar between two points, for facemasks, stick sidewalls and the like. */
  bar(a: number[], b: number[], r: number, bone: number, part: number, n = 4) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = new THREE.Vector3(0, 1, 0); if (Math.abs(d.y) > 0.9) u.set(1, 0, 0); const x = u.clone().cross(d).normalize(), y = d.clone().cross(x); const rows = [a, b].map(c => { const o: number[] = []; for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2 + 0.78; o.push(this.vert(c[0] + (x.x * Math.cos(t) + y.x * Math.sin(t)) * r, c[1] + (x.y * Math.cos(t) + y.y * Math.sin(t)) * r, c[2] + (x.z * Math.cos(t) + y.z * Math.sin(t)) * r, bone, bone, 0, part)); } return o; }); for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.idx.push(rows[0][i], rows[0][j], rows[1][i], rows[0][j], rows[1][j], rows[1][i]); }
  }
  /** A bent sheet with its own uv, used for stick mesh. */
  sheet(fn: (u: number, v: number) => number[], nu: number, nv: number, bone: number, part: number, su: number, sv: number) { const base = this.pos.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = fn(i / nu, j / nv); this.vert(q[0], q[1], q[2], bone, bone, 0, part, (i / nu) * su, (j / nv) * sv, 3); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i; this.idx.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); } }
  build() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('aBone', new THREE.Float32BufferAttribute(this.si, 2)); g.setAttribute('aW', new THREE.Float32BufferAttribute(this.sw, 1)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(this.part, 1)); g.setAttribute('aNum', new THREE.Float32BufferAttribute(this.num, 3)); g.setIndex(this.idx); g.computeVertexNormals();
    // Weld normals across colour seams so bands do not show as creases.
    const N = g.attributes.normal as THREE.BufferAttribute, m = new Map<string, number[]>(); for (let i = 0; i < N.count; i++) { const k = `${this.pos[i * 3].toFixed(3)},${this.pos[i * 3 + 1].toFixed(3)},${this.pos[i * 3 + 2].toFixed(3)},${this.si[i * 2]}`; const v = m.get(k); if (v) v.push(i); else m.set(k, [i]); }
    for (const l of m.values()) { if (l.length < 2) continue; let x = 0, y = 0, z = 0; for (const i of l) { x += N.getX(i); y += N.getY(i); z += N.getZ(i); } const s = Math.hypot(x, y, z) || 1; for (const i of l) N.setXYZ(i, x / s, y / s, z / s); }
    return g;
  }
}

export function buildBody(detail: number): THREE.InstancedBufferGeometry {
  const g = new Geo(), S = detail > 0 ? 14 : 9, A = detail > 0 ? 9 : 6; const c = (b: number): [number, number, number] => [b, b, 0], mix = (a: number, b: number, w: number): [number, number, number] => [a, b, w];
  // Torso: jersey over shoulder pads, wide on top and narrow at the waist
  g.loft([
    { y: 0.93, rx: 0.205, rz: 0.155, b: c(B.pelvis), p: PAL.trim }, { y: 0.965, rx: 0.212, rz: 0.16, b: c(B.pelvis), p: PAL.jersey }, { y: 1.07, rx: 0.198, rz: 0.148, b: mix(B.pelvis, B.chest, 0.4), p: PAL.jersey },
    { y: 1.18, rx: 0.202, rz: 0.15, b: mix(B.pelvis, B.chest, 0.8), p: PAL.jersey }, { y: 1.29, rx: 0.226, rz: 0.166, b: c(B.chest), p: PAL.jersey }, { y: 1.41, rx: 0.256, rz: 0.184, z: 0.006, b: c(B.chest), p: PAL.jersey },
    { y: 1.51, rx: 0.284, rz: 0.186, b: c(B.chest), p: PAL.jersey }, { y: 1.575, rx: 0.282, rz: 0.168, b: c(B.chest), p: PAL.trim }, { y: 1.625, rx: 0.216, rz: 0.138, b: c(B.chest), p: PAL.trim }, { y: 1.66, rx: 0.118, rz: 0.108, b: c(B.chest), p: PAL.trim },
  ], S, true, true);
  g.loft([{ y: 1.63, rx: 0.075, rz: 0.08, b: c(B.chest), p: PAL.skin }, { y: 1.72, rx: 0.072, rz: 0.078, b: c(B.head), p: PAL.skin }], 8, false);
  // Shorts: one hip block, then a loose leg on each side
  g.loft([{ y: 0.86, rx: 0.2, rz: 0.158, b: c(B.pelvis), p: PAL.shorts }, { y: 0.93, rx: 0.196, rz: 0.15, b: c(B.pelvis), p: PAL.shorts }, { y: 0.98, rx: 0.17, rz: 0.13, b: c(B.pelvis), p: PAL.shorts }], S);
  for (const s of [1, -1]) {
    const L = s > 0, th = L ? B.thL : B.thR, sh = L ? B.shL : B.shR, ft = L ? B.ftL : B.ftR, ua = L ? B.uaL : B.uaR, fa = L ? B.faL : B.faR, ha = L ? B.haL : B.haR; const hx = s * J.hip[0], ax = s * J.shoulder[0];
    g.loft([{ y: 0.5, x: hx, rx: 0.128, rz: 0.136, b: mix(th, sh, 0.18), p: PAL.stripe }, { y: 0.545, x: hx, rx: 0.13, rz: 0.138, b: mix(th, sh, 0.08), p: PAL.shorts }, { y: 0.72, x: hx, rx: 0.128, rz: 0.142, b: c(th), p: PAL.shorts }, { y: 0.86, x: hx * 0.93, rx: 0.114, rz: 0.142, b: mix(th, B.pelvis, 0.35), p: PAL.shorts }, { y: 0.94, x: hx * 0.8, rx: 0.095, rz: 0.12, b: mix(th, B.pelvis, 0.7), p: PAL.shorts }], A);
    g.loft([{ y: 0.1, x: hx, rx: 0.046, rz: 0.052, b: c(sh), p: PAL.sock }, { y: 0.2, x: hx, z: -0.008, rx: 0.052, rz: 0.06, b: c(sh), p: PAL.sock }, { y: 0.31, x: hx, z: -0.018, rx: 0.066, rz: 0.076, b: c(sh), p: PAL.stripe }, { y: 0.335, x: hx, z: -0.018, rx: 0.067, rz: 0.077, b: c(sh), p: PAL.skin }, { y: 0.4, x: hx, z: -0.014, rx: 0.064, rz: 0.074, b: c(sh), p: PAL.skin }, { y: 0.48, x: hx, rx: 0.062, rz: 0.069, b: mix(sh, th, 0.25), p: PAL.skin }, { y: 0.525, x: hx, z: 0.008, rx: 0.065, rz: 0.071, b: mix(sh, th, 0.5), p: PAL.skin }, { y: 0.6, x: hx, rx: 0.075, rz: 0.08, b: mix(th, sh, 0.1), p: PAL.skin }, { y: 0.7, x: hx, rx: 0.09, rz: 0.095, b: c(th), p: PAL.skin }], A);
    // Cleats
    g.loft([{ y: 0.0, x: hx, z: 0.058, rx: 0.052, rz: 0.142, e: 2.8, b: c(ft), p: PAL.dark }, { y: 0.022, x: hx, z: 0.058, rx: 0.056, rz: 0.148, e: 2.8, b: c(ft), p: PAL.shoe }, { y: 0.06, x: hx, z: 0.046, rx: 0.052, rz: 0.128, b: c(ft), p: PAL.shoe }, { y: 0.1, x: hx, z: 0.008, rx: 0.046, rz: 0.078, b: c(ft), p: PAL.shoe }, { y: 0.135, x: hx, z: -0.004, rx: 0.048, rz: 0.056, b: c(ft), p: PAL.shoe }], A);
    // Arms: short sleeve over a shoulder cap, elbow pad, big glove
    g.loft([{ y: 1.36, x: ax, rx: 0.076, rz: 0.084, b: c(ua), p: PAL.trim }, { y: 1.385, x: ax, rx: 0.08, rz: 0.089, b: c(ua), p: PAL.jersey }, { y: 1.47, x: ax, rx: 0.091, rz: 0.102, b: c(ua), p: PAL.jersey }, { y: 1.56, x: ax - s * 0.004, rx: 0.1, rz: 0.113, b: mix(ua, B.chest, 0.12), p: PAL.jersey }, { y: 1.625, x: ax - s * 0.02, rx: 0.082, rz: 0.094, b: mix(ua, B.chest, 0.3), p: PAL.jersey }, { y: 1.655, x: ax - s * 0.03, rx: 0.036, rz: 0.044, b: mix(ua, B.chest, 0.4), p: PAL.jersey }], A);
    g.loft([{ y: 1.05, x: ax, rx: 0.044, rz: 0.047, b: c(fa), p: PAL.skin }, { y: 1.13, x: ax, rx: 0.052, rz: 0.055, b: c(fa), p: PAL.glove2 }, { y: 1.18, x: ax, rx: 0.062, rz: 0.066, b: c(fa), p: PAL.glove2 }, { y: 1.25, x: ax, rx: 0.066, rz: 0.071, z: -0.008, b: mix(fa, ua, 0.5), p: PAL.glove2 }, { y: 1.32, x: ax, rx: 0.059, rz: 0.063, b: c(ua), p: PAL.skin }, { y: 1.4, x: ax, rx: 0.061, rz: 0.065, b: c(ua), p: PAL.skin }], A);
    g.loft([{ y: 0.855, x: ax, rx: 0.044, rz: 0.05, e: 3, b: c(ha), p: PAL.glove }, { y: 0.885, x: ax, z: 0.006, rx: 0.062, rz: 0.066, e: 3, b: c(ha), p: PAL.glove }, { y: 0.93, x: ax, z: 0.006, rx: 0.066, rz: 0.07, e: 3, b: c(ha), p: PAL.glove2 }, { y: 0.95, x: ax, rx: 0.062, rz: 0.066, e: 3, b: c(ha), p: PAL.glove }, { y: 0.99, x: ax, rx: 0.064, rz: 0.068, b: mix(ha, fa, 0.5), p: PAL.glove }, { y: 1.065, x: ax, rx: 0.068, rz: 0.072, b: c(fa), p: PAL.glove }], A);
    g.loft([{ y: 0.89, x: ax - s * 0.05, z: 0.045, rx: 0.024, rz: 0.03, b: c(ha), p: PAL.glove }, { y: 0.95, x: ax - s * 0.045, z: 0.045, rx: 0.026, rz: 0.03, b: c(ha), p: PAL.glove }], 6);
  }
  // Head: face, helmet shell with a crown stripe, visor and a four-bar mask
  const hb = c(B.head);
  g.loft([{ y: 1.69, rx: 0.06, rz: 0.07, z: 0.025, b: hb, p: PAL.skin }, { y: 1.74, rx: 0.082, rz: 0.098, z: 0.025, b: hb, p: PAL.skin }, { y: 1.83, rx: 0.09, rz: 0.106, z: 0.018, b: hb, p: PAL.skin }, { y: 1.9, rx: 0.085, rz: 0.1, z: 0.01, b: hb, p: PAL.skin }], 10);
  const HS = detail > 0 ? 18 : 12, rows: number[][] = []; const shell = (lat: number, lon: number) => { const cl = Math.cos(lat), y = 1.86 + Math.sin(lat) * 0.158, x = Math.sin(lon) * cl * 0.132, z = -0.004 + Math.cos(lon) * cl * 0.166; return [x, y, z]; };
  const NL = detail > 0 ? 9 : 6; for (let i = 0; i <= NL; i++) { const row: number[] = []; for (let k = 0; k <= HS; k++) { const lon = (k / HS) * Math.PI * 2; const front = Math.max(0, Math.cos(lon)); const lo = -0.95 + 0.98 * Math.pow(front, 0.55) * (front > 0.25 ? 1 : front * 4); const lat = lo + (Math.PI / 2 - lo) * (i / NL), q = shell(lat, lon); const st = Math.abs(Math.sin(lon) * Math.cos(lat)) < 0.2 && i > 1; row.push(g.vert(q[0], q[1], q[2], B.head, B.head, 0, st ? PAL.helmet2 : PAL.helmet)); } rows.push(row); }
  for (let i = 0; i < NL; i++) for (let k = 0; k < HS; k++) { const a = rows[i][k], b = rows[i][k + 1], d = rows[i + 1][k], e = rows[i + 1][k + 1]; g.idx.push(a, b, d, b, e, d); }
  g.loft([{ y: 1.845, rx: 0.12, rz: 0.03, z: 0.142, b: hb, p: PAL.helmet2 }, { y: 1.872, rx: 0.126, rz: 0.042, z: 0.138, b: hb, p: PAL.helmet2 }, { y: 1.888, rx: 0.118, rz: 0.028, z: 0.132, b: hb, p: PAL.helmet2 }], 10); // brim
  g.loft([{ y: 1.678, rx: 0.062, rz: 0.036, z: 0.112, b: hb, p: PAL.helmet }, { y: 1.712, rx: 0.078, rz: 0.048, z: 0.114, b: hb, p: PAL.helmet }, { y: 1.732, rx: 0.07, rz: 0.03, z: 0.118, b: hb, p: PAL.helmet }], 10); // chin
  const maskRow = (y: number, w: number, z: number) => { const pts = [-1, -0.55, 0, 0.55, 1].map(t => [Math.sin(t * 1.25) * w, y, 0.03 + Math.cos(t * 1.25) * z]); for (let i = 0; i < 4; i++) g.bar(pts[i], pts[i + 1], 0.0085, B.head, PAL.mask); };
  maskRow(1.835, 0.132, 0.148); maskRow(1.795, 0.134, 0.156); maskRow(1.757, 0.124, 0.15); for (const x of [-0.038, 0.038]) g.bar([x, 1.86, 0.166], [x, 1.722, 0.158], 0.0085, B.head, PAL.mask); for (const s of [-1, 1]) g.bar([s * 0.128, 1.84, 0.07], [s * 0.07, 1.72, 0.115], 0.0085, B.head, PAL.mask);
  // Stick: butt at the origin, head pointing +Y, pocket opening toward +Z
  g.loft([{ y: 0, rx: 0.021, rz: 0.021, b: c(B.shaft), p: PAL.dark }, { y: 0.035, rx: 0.021, rz: 0.021, b: c(B.shaft), p: PAL.shaft }, { y: 0.5, rx: 0.0165, rz: 0.0165, b: c(B.shaft), p: PAL.shaft }, { y: 1, rx: 0.0165, rz: 0.0165, b: c(B.shaft), p: PAL.shaft }], 6);
  const H = 0.36, W = 0.118, edge = (t: number): [number, number] => { const w = t < 0.12 ? 0.022 + t * 0.32 : 0.06 + (W - 0.06) * Math.sin(Math.min(1, (t - 0.12) / 0.62) * Math.PI / 2); return [t > 0.86 ? w * Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.86) / 0.14, 2))) : w, t * H]; };
  g.loft([{ y: -0.05, rx: 0.026, rz: 0.026, b: c(B.shead), p: PAL.plastic }, { y: 0.045, rx: 0.028, rz: 0.028, b: c(B.shead), p: PAL.plastic }], 6);
  const NE = detail > 0 ? 11 : 7; for (const s of [1, -1]) for (let i = 0; i < NE; i++) { const a = edge(i / NE), b = edge((i + 1) / NE); g.bar([a[0] * s, a[1], 0.012], [b[0] * s, b[1], 0.012 + ((i + 1) / NE) * 0.018], 0.0145, B.shead, PAL.plastic, 5); }
  g.sheet((u, v) => { const [w, y] = edge(0.06 + v * 0.92), x = (u * 2 - 1) * w, bag = (1 - Math.pow(u * 2 - 1, 2)) * Math.sin(Math.PI * Math.min(1, v * 1.05)) * 0.085; return [x, y, 0.006 - bag]; }, 6, 9, B.shead, PAL.net, 7, 12);
  return g.build();
}

/** Digits 0-9 in a row: red is the fill, green the outline. */
export function digitTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 1280; c.height = 160; const x = c.getContext('2d')!; x.fillStyle = '#000'; x.fillRect(0, 0, 1280, 160); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 148px "Graduate", "Rockwell", serif'; x.lineJoin = 'round'; x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 10; i++) { x.strokeStyle = '#0f0'; x.lineWidth = 26; x.strokeText(String(i), i * 128 + 64, 86, 96); x.fillStyle = '#f00'; x.fillText(String(i), i * 128 + 64, 86, 96); x.strokeStyle = '#f00'; x.lineWidth = 7; x.strokeText(String(i), i * 128 + 64, 86, 96); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

const VERT_HEAD = /* glsl */`
uniform highp sampler2D uData; attribute vec2 aBone; attribute float aW; attribute float aPart; attribute vec3 aNum; attribute float aInst;
varying vec3 vPal; varying vec3 vNumUv; varying vec4 vMisc; varying vec3 vNumCol; varying vec3 vNumOut; varying float vPart;
mat4 boneAt(float b){ int y=int(aInst+.5); int x=int(b+.5)*3; vec4 r0=texelFetch(uData,ivec2(x,y),0),r1=texelFetch(uData,ivec2(x+1,y),0),r2=texelFetch(uData,ivec2(x+2,y),0); return mat4(r0.x,r1.x,r2.x,0., r0.y,r1.y,r2.y,0., r0.z,r1.z,r2.z,0., r0.w,r1.w,r2.w,1.); }
vec3 palAt(float p){ return texelFetch(uData, ivec2(${NB * 3}+int(p+.5), int(aInst+.5)), 0).rgb; }
`;
const FRAG_HEAD = /* glsl */`
uniform sampler2D uDigits; varying vec3 vPal; varying vec3 vNumUv; varying vec4 vMisc; varying vec3 vNumCol; varying vec3 vNumOut; varying float vPart;
vec2 digit(float d, vec2 uv){ if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.) return vec2(0.); return texture2D(uDigits, vec2((d+.14+uv.x*.72)/10., uv.y)).rg; }
`;
const FRAG_BODY = /* glsl */`
vec3 pc = vPal;
if (vNumUv.z > 2.5) { vec2 q = vNumUv.xy; vec2 g = abs(fract(vec2(q.x+q.y, q.x-q.y)*.5)-.5); if (max(g.x,g.y) < .38) discard; }
else if (vNumUv.z > .5 && vNumUv.z < 2.5) {
  vec2 q = vNumUv.xy;
  if (vMisc.y > .5) { if (vMisc.y < 1.5) pc = mix(vec3(.93), vec3(.05), step(.5, fract(q.x*3.4+.25))); }
  else if (vMisc.x > -.5 && q.x > -.1 && q.x < 1.1 && q.y > -.05 && q.y < 1.05) {
    float n = floor(vMisc.x+.5); vec2 m; if (n < 10.) m = digit(n, vec2((q.x-.5)*1.75+.5, q.y)); else { float t = floor(n/10.), o = n-t*10.; m = max(digit(t, vec2(q.x*2.0-.06, q.y)), digit(o, vec2(q.x*2.0-.94, q.y))); }
    pc = mix(pc, vNumOut, smoothstep(.3,.6,m.g)); pc = mix(pc, vNumCol, smoothstep(.35,.65,m.r));
  }
}
diffuseColor.rgb *= pc;
`;

export interface BodyMat { mat: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial; rim: { value: THREE.Color }; }
export function bodyMaterial(data: THREE.DataTexture, digits: THREE.Texture): BodyMat {
  const rim = { value: new THREE.Color(0.35, 0.4, 0.5) };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.02, side: THREE.DoubleSide });
  const skin = `mat4 bm = boneAt(aBone.x)*(1.-aW) + boneAt(aBone.y)*aW;`;
  mat.onBeforeCompile = s => {
    s.uniforms.uData = { value: data }; s.uniforms.uDigits = { value: digits }; s.uniforms.uRim = rim;
    s.vertexShader = VERT_HEAD + s.vertexShader.replace('#include <beginnormal_vertex>', `${skin} vec3 objectNormal = normalize(mat3(bm)*normal);`).replace('#include <begin_vertex>', `vec3 transformed = (bm*vec4(position,1.)).xyz; vPart=aPart; vPal=palAt(aPart); vNumUv=aNum; vMisc=texelFetch(uData, ivec2(${NB * 3 + NP}, int(aInst+.5)),0); vNumCol=palAt(${PAL.num}.); vNumOut=palAt(${PAL.numOut}.);`);
    s.fragmentShader = 'uniform vec3 uRim;\n' + FRAG_HEAD + s.fragmentShader.replace('#include <color_fragment>', FRAG_BODY).replace('#include <opaque_fragment>', `float rf = pow(1.-saturate(abs(dot(normalize(vNormal), normalize(vViewPosition)))), 3.); outgoingLight += uRim*rf*(.35+.65*pc); if (vMisc.z>.01) outgoingLight += vec3(1.,.95,.7)*vMisc.z*rf*1.2;\n#include <opaque_fragment>`);
  };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = s => { s.uniforms.uData = { value: data }; s.vertexShader = VERT_HEAD + s.vertexShader.replace('#include <begin_vertex>', `${skin} vec3 transformed = (bm*vec4(position,1.)).xyz; vPart=aPart; vPal=vec3(0.); vNumUv=aNum; vMisc=vec4(0.); vNumCol=vec3(0.); vNumOut=vec3(0.);`); };
  return { mat, depth, rim };
}
