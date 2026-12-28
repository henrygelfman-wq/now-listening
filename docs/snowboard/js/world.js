// Builds everything standing on the mountain and streams it past the rider.
import * as T from '../lib/three.module.min.js';
import { clamp, lerp, smooth, noise, fbm, rng, hash, TAU } from './util.js';
import { U, patch, snowMaterial, rockMaterial } from './shade.js';

// trees dissolve when they come between the camera and the rider
const FADE = 'if(fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.00584))))>smoothstep(4.2,8.5,distance(vWP,cameraPosition))) discard;';
const SIZE = 40, M = new T.Matrix4(), P = new T.Vector3(), Qt = new T.Quaternion(), S3 = new T.Vector3(), UP = new T.Vector3(0, 1, 0), HID = new T.Matrix4().makeScale(0, 0, 0);
export const lam = (c, o = {}) => patch(new T.MeshLambertMaterial({ color: c, ...o }), { key: 'lam' });
export const std = (c, r = 0.5, m = 0, o = {}) => patch(new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o }), { key: 'std' });
export function merge(list) { // [geometry, color]
  const pos = [], nor = [], col = [], c = new T.Color(); for (let [g, k] of list) { g = g.index ? g.toNonIndexed() : g; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); c.set(k); for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b); }
  const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); o.setAttribute('color', new T.Float32BufferAttribute(col, 3)); return o; }
const box = (w, h, d, x = 0, y = 0, z = 0, rx = 0, rz = 0) => new T.BoxGeometry(w, h, d).rotateX(rx).rotateZ(rz).translate(x, y, z);
const cyl = (r, h, x = 0, y = 0, z = 0, n = 8, r2 = r) => new T.CylinderGeometry(r2, r, h, n).translate(x, y, z);

// --- fir trees -------------------------------------------------------------
function branchTexture() {
  const w = 256, h = 512, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), R = rng(8); g.lineCap = 'round';
  const twig = (x, y, a, len, dep) => { const ex = x + Math.sin(a) * len, ey = y - Math.cos(a) * len; g.strokeStyle = '#3a2f24'; g.lineWidth = dep ? 1.6 : 4; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke();
    for (let i = 0; i < len / (dep ? 1.5 : 2.4); i++) { const t = R(), px = lerp(x, ex, t), py = lerp(y, ey, t), sd = R() < 0.5 ? -1 : 1, na = a + sd * (0.5 + R() * 0.6), l = 9 + R() * 11, v = R(); g.strokeStyle = `rgb(${20 + v * 34},${38 + v * 42},${29 + v * 22})`; g.lineWidth = 1.7; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.sin(na) * l, py - Math.cos(na) * l); g.stroke(); } return [ex, ey]; };
  twig(w / 2, h - 2, 0, h - 40, 0); const tips = [];
  for (let y = h - 30; y > 50; y -= 15) for (const sd of [-1, 1]) { const len = 112 * Math.pow(1 - Math.abs((h - y) / h - 0.42) * 1.25, 0.8) * (0.75 + R() * 0.3); if (!(len > 8)) continue; const a = sd * (0.85 + R() * 0.25), x = w / 2; const e = twig(x, y, a, len, 1); tips.push([x, y, a, len]); }
  for (const [x, y, a, len] of tips) for (let i = 0; i < 9; i++) { if (R() < 0.3) continue; const t = R() * 0.95, px = x + Math.sin(a) * len * t, py = y - Math.cos(a) * len * t, r = (4 + R() * 9) * (1 - t * 0.35); const v = 214 + R() * 38; const q = g.createRadialGradient(px, py, 0, px, py, r); q.addColorStop(0, `rgba(${v},${v + 3},255,.98)`); q.addColorStop(0.65, `rgba(${v - 14},${v - 7},${v + 3},.9)`); q.addColorStop(1, `rgba(${v - 25},${v - 14},${v},0)`); g.fillStyle = q; g.beginPath(); g.ellipse(px, py, r * 1.35, r * 0.85, a, 0, TAU); g.fill(); }
  for (let i = 0; i < 46; i++) { const y = h - 20 - R() * (h - 70), r = 6 + R() * 8, x = w / 2 + (R() - 0.5) * 12, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(246,249,255,.98)'); q.addColorStop(1, 'rgba(225,234,248,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
function treeGeometry(seed) { // unit height
  const R = rng(seed), pos = [], nor = [], uv = [], col = [], idx = []; const add = (x, y, z, nx, ny, nz, u, v, c) => { pos.push(x, y, z); const l = Math.hypot(nx, ny, nz); nor.push(nx / l, ny / l, nz / l); uv.push(u, v); col.push(c, c, c); return pos.length / 3 - 1; };
  const W = 26;
  for (let k = 0; k < W; k++) { const t = k / (W - 1), y = lerp(0.1, 0.955, Math.pow(t, 0.92)), len = lerp(0.205, 0.034, Math.pow(t, 0.9)) * (0.85 + R() * 0.3), n = k > W - 6 ? 5 : 6, o = R() * TAU;
    for (let b = 0; b < n; b++) { const a = o + b / n * TAU + (R() - 0.5) * 0.4, l = len * (0.8 + R() * 0.4), ca = Math.cos(a), sa = Math.sin(a), droop = lerp(0.5, -0.1, t) - Math.pow(t, 5) * 1.5 + (R() - 0.5) * 0.18, wd = l * 0.62 + 0.008, base = pos.length / 3;
      for (let i = 0; i <= 2; i++) { const f = i / 2, r = f * l, dy = -droop * r - f * f * l * 0.22 + (i === 2 ? l * 0.08 : 0); for (let j = -1; j <= 1; j++) { const w = j * wd * 0.62 * (i ? 1 : 0.7), sag = -Math.abs(j) * wd * 0.3; add(ca * r - sa * w, y + dy + sag, sa * r + ca * w, ca * 0.75 * (0.4 + f) - sa * j * 0.3, 0.85, sa * 0.75 * (0.4 + f) + ca * j * 0.3, 0.5 + j * 0.5, f * 0.98 + 0.01, lerp(0.55, 1.05, f) * lerp(0.82, 1.05, t)); } }
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const q = base + i * 3 + j; idx.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); } } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
function coreGeometry() { return merge([[cyl(0.0125, 0.94, 0, 0.47, 0, 6, 0.002), 0x2c221b], [new T.ConeGeometry(0.088, 0.84, 8, 1, true).translate(0, 0.5, 0), 0x1b2822]]); }

export class World {
  constructor(renderer, scene, tier) {
    this.r = renderer; this.scene = scene; this.tier = tier; this.snow = snowMaterial(); this.snow.shadowSide = T.FrontSide; this.rock = rockMaterial(); this.chunks = new Map(); this.group = new T.Group(); scene.add(this.group);
    const bt = branchTexture(); this.branchT = bt; this.treeMat = patch(new T.MeshLambertMaterial({ map: bt, vertexColors: true, alphaTest: 0.42, side: T.DoubleSide }), { key: 'tree', vert: '#ifdef USE_INSTANCING\n float ph=instanceMatrix[3].x; transformed.x+=sin(uTime*1.3+ph+position.y*3.)*.006*position.y*uFlut; #endif'.replace('; #endif', ';\n#endif'), frag: FADE + 'normal=normalize(normal+(viewMatrix*vec4(0.,.35,0.,0.)).xyz);' });
    this.coreMat = patch(new T.MeshLambertMaterial({ vertexColors: true }), { key: 'core', frag: FADE }); const NT = this.NT = tier ? 70 : 46, FT = this.FT = 1500;
    this.near = [0, 1].map(k => { const g = treeGeometry(k * 7 + 3), m = new T.InstancedMesh(g, this.treeMat, NT), c = new T.InstancedMesh(coreGeometry(), this.coreMat, NT); m.customDepthMaterial = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: bt, alphaTest: 0.42 }); m.castShadow = c.castShadow = true; m.receiveShadow = true; for (const q of [m, c]) { q.frustumCulled = false; q.count = 0; this.group.add(q); } return [m, c, g]; });
    this.far = this.near.map(([m, c, g]) => { const f = new T.InstancedMesh(new T.PlaneGeometry(0.62, 1.04).translate(0, 0.5, 0), this.impostor(g, c.geometry), FT); f.frustumCulled = false; f.count = 0; this.group.add(f); return f; });
    this.rocks = [0, 1, 2].map(k => { const g = new T.IcosahedronGeometry(1, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { P.fromBufferAttribute(p, i).normalize(); let d = 0.74 + 0.36 * noise(P.x * 1.4 + k * 9, P.y * 1.4 + P.z * 1.7, k) + 0.16 * noise(P.x * 3.3 + P.z * 2, P.y * 3.3 + k, k + 4); for (let q = 0; q < 6; q++) { const a = new T.Vector3(hash(q, k, 1) - 0.5, hash(q, k, 2) - 0.5, hash(q, k, 3) - 0.5).normalize(), e = P.dot(a) * d; if (e > 0.62) d *= 0.62 / e; } P.multiplyScalar(d); p.setXYZ(i, P.x, P.y * 0.85, P.z); } g.computeVertexNormals();
      const m = new T.InstancedMesh(g, this.rock, 60); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; this.group.add(m); return m; });
    this.props = new T.Group(); this.group.add(this.props);
  }
  impostor(g, core) {
    const rt = new T.WebGLRenderTarget(256, 432, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, colorSpace: T.SRGBColorSpace }), s = new T.Scene(), cam = new T.OrthographicCamera(-0.31, 0.31, 1.02, -0.02, 0.1, 10); cam.position.z = 5;
    s.add(new T.Mesh(g, new T.MeshBasicMaterial({ map: this.branchT, vertexColors: true, alphaTest: 0.4, side: T.DoubleSide })), new T.Mesh(core, new T.MeshBasicMaterial({ vertexColors: true })));
    const tm = this.r.toneMapping; this.r.toneMapping = T.NoToneMapping; this.r.setRenderTarget(rt); this.r.setClearColor(0x55645f, 0); this.r.clear(); this.r.render(s, cam); this.r.setRenderTarget(null); this.r.toneMapping = tm;
    return patch(new T.MeshLambertMaterial({ map: rt.texture, alphaTest: 0.33, side: T.DoubleSide }), { key: 'imp', vert: 'vec3 ip=(modelMatrix*instanceMatrix[3]).xyz; vec2 cd=normalize(cameraPosition.xz-ip.xz); transformed=vec3(cd.y*position.x,position.y,-cd.x*position.x);', frag: 'vec3 hn=normalize(vec3((vMapUv.x-.5)*1.7,.62,0.)); normal=normalize(vec3(hn.x,0.,.55)+(viewMatrix*vec4(0.,.75,0.,0.)).xyz); diffuseColor.rgb*=.92;' });
  }

  load(course) {
    this.course = course; const d = course.def; this.scat = new Map(); for (const c of this.chunks.values()) this.kill(c); this.chunks.clear(); this.lastFill = 1e9;
    this.props.traverse(o => { if (o.geometry) o.geometry.dispose(); }); this.props.clear(); this.anim = [];
    const us = []; const fine = d.pipe ? 11.6 : 0, st = this.tier ? 0.8 : 1; let u = 0, step = st; while (u < 440) { us.push(u); if (u > d.half + 5) step = Math.min(34, step * 1.16); else step = u < fine ? 0.36 : st; u += step; } this.us = [...us.slice(1).reverse().map(x => -x), ...us];
    this.i1 = Math.ceil((d.length + 420) / SIZE); this.buildFeatures(course); this.buildProps(course);
  }
  kill(c) { this.group.remove(c.mesh); c.mesh.geometry.dispose(); }
  chunk(i, ds) {
    const c = this.course, us = this.us, n = us.length, rows = SIZE / ds, H = new Float32Array(n * (rows + 3)), pos = new Float32Array(n * (rows + 1) * 3), nor = new Float32Array(pos.length), col = new Float32Array(pos.length), au = new Float32Array(n * (rows + 1) * 2), d = c.def, cx = [];
    for (let r = -1; r <= rows + 1; r++) { const s = i * SIZE + r * ds; cx[r + 1] = c.cx(s); for (let k = 0; k < n; k++) H[(r + 1) * n + k] = c.terrain(cx[r + 1] + us[k], s); }
    const lip = d.pipe ? d.pipe.flat + d.pipe.run : -1;
    for (let r = 0; r <= rows; r++) { const s = i * SIZE + r * ds, sh = (cx[r + 2] - cx[r]) / (2 * ds); for (let k = 0; k < n; k++) { const q = r * n + k, h = (r + 1) * n + k, a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1), hx = (H[(r + 1) * n + b] - H[(r + 1) * n + a]) / (us[b] - us[a]), hs = (H[h + n] - H[h - n]) / (2 * ds) - hx * sh, l = 1 / Math.hypot(hx, 1, hs);
      pos[q * 3] = cx[r + 1] + us[k]; pos[q * 3 + 1] = H[h]; pos[q * 3 + 2] = -s; nor[q * 3] = -hx * l; nor[q * 3 + 1] = l; nor[q * 3 + 2] = hs * l;
      let R = 1, G = 1, B = 1; if (lip > 0 && c.inPipe(s) && Math.abs(Math.abs(us[k]) - lip) < 0.3) { R = 0.12; G = 0.42; B = 0.95; } col[q * 3] = R; col[q * 3 + 1] = G; col[q * 3 + 2] = B; au[q * 2] = us[k]; au[q * 2 + 1] = d.pipe && Math.abs(us[k]) < d.half + 2 ? 0 : 1; } }
    const idx = new Uint16Array((n - 1) * rows * 6); let w = 0; for (let r = 0; r < rows; r++) for (let k = 0; k < n - 1; k++) { const q = r * n + k; idx[w++] = q; idx[w++] = q + 1; idx[w++] = q + n; idx[w++] = q + 1; idx[w++] = q + n + 1; idx[w++] = q + n; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('aU', new T.BufferAttribute(au, 2)); g.setIndex(new T.BufferAttribute(idx, 1)); g.computeBoundingSphere();
    const m = new T.Mesh(g, this.snow); m.receiveShadow = true; if (d.pipe || d.sun[1] < 0.35) m.castShadow = ds === 1; m.material.shadowSide = T.FrontSide; this.group.add(m); return { mesh: m, ds };
  }
  update(s, cam, all) {
    const i = Math.floor(s / SIZE), a = i - (all ? 6 : 2), b = Math.min(this.i1, i + (this.course.def.hazeD > 0.004 ? 9 : 17)); let budget = all ? 99 : 1;
    for (const [k, c] of this.chunks) if (k < a || k > b) { this.kill(c); this.chunks.delete(k); }
    for (let k = a; k <= b; k++) { const ds = k - i < 7 ? 1 : 4, c = this.chunks.get(k); if (c && c.ds <= ds) continue; if (budget-- <= 0) break; if (c) this.kill(c); this.chunks.set(k, this.chunk(k, ds)); }
    if (Math.abs(s - this.lastFill) > 9 || all) { this.lastFill = s; this.fill(s, a, b); }
    for (const f of this.anim) f(U.uTime.value);
  }
  sc(k) { let v = this.scat.get(k); if (!v) { v = this.course.scatter(k, SIZE); this.scat.set(k, v); } return v; }
  fill(s, a, b) {
    const near = [], n = [0, 0], f = [0, 0], rk = [0, 0, 0], col = new T.Color(), cx = this.course.cx(s), ru = this.course.path(s);
    for (let k = Math.max(a, -4); k <= b; k++) for (const t of this.sc(k).trees) { const ds = t.s - s, dx = t.x - cx - ru; if (ds < -30) continue; t.d = ds * ds * (ds < 0 ? 3 : 0.7) + dx * dx; near.push(t); }
    near.sort((x, y) => x.d - y.d);
    for (const t of near) { const v = t.v, w = t.h * (0.86 + t.tint * 0.3); col.setRGB(1, 1, 1).multiplyScalar(0.78 + t.tint * 0.3);
      if (n[v] < this.NT && t.d < 6400) { M.compose(P.set(t.x, t.y, -t.s), Qt.setFromAxisAngle(UP, t.rot), S3.set(w, t.h, w)); const [m, c] = this.near[v]; m.setMatrixAt(n[v], M); c.setMatrixAt(n[v], M); m.setColorAt(n[v], col); n[v]++; }
      else if (f[v] < this.FT) { M.makeScale(w * 1.02, t.h, w); M.setPosition(t.x, t.y, -t.s); this.far[v].setMatrixAt(f[v], M); this.far[v].setColorAt(f[v], col); f[v]++; } }
    for (const v of [0, 1]) { for (const m of [this.near[v][0], this.near[v][1]]) { m.count = n[v]; m.instanceMatrix.needsUpdate = true; } this.far[v].count = f[v]; this.far[v].instanceMatrix.needsUpdate = true; for (const m of [this.near[v][0], this.far[v]]) if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    for (let k = Math.max(a, -4); k <= b; k++) for (const t of this.sc(k).rocks) { const v = Math.floor(t.v * 2.99); if (rk[v] >= 60) continue; M.compose(P.set(t.x, t.y, -t.s), Qt.setFromAxisAngle(UP, t.rot), S3.setScalar(t.z)); this.rocks[v].setMatrixAt(rk[v]++, M); }
    this.rocks.forEach((m, v) => { m.count = rk[v]; m.instanceMatrix.needsUpdate = true; });
  }

  // --- kickers, rails, boxes, logs
  buildFeatures(c) {
    const add = m => { m.castShadow = m.receiveShadow = true; this.props.add(m); return m; };
    for (const k of c.kickers) { const nx = k.small ? 8 : 20, ns = k.small ? 14 : 26, pos = [], col = [], au = [], idx = [], cx = c.cx(k.s) + k.u;
      const row = (s, fn, dye) => { for (let i = 0; i <= nx; i++) { const x = cx + (i / nx - 0.5) * k.w; pos.push(x, fn(x, s, i), -s); const q = dye; col.push(...(q ? [0.1, 0.4, 0.95] : [0.98, 0.98, 0.99])); au.push(0, 0); } };
      const top = (x, s, i) => { const flare = 1 + (i === 0 || i === nx ? 0 : 0); return c.terrain(x, s) + c.rampAt(k, x * 0.9999 + cx * 0.0001, s, true) * flare + 0.012; };
      for (let j = 0; j <= ns; j++) row(lerp(k.s - k.len, k.s - 0.001, j / ns), top, !k.small && j === ns - 1);
      const tri = (a, b, d) => idx.push(a, b, d); const W = nx + 1; for (let j = 0; j < ns; j++) for (let i = 0; i < nx; i++) { const a = j * W + i; tri(a, a + 1, a + W); tri(a + 1, a + W + 1, a + W); }
      const wall = (pts, flip) => { const b0 = pos.length / 3; for (const [x, y, z, ox, oz] of pts) { pos.push(x, y, z, x + ox, c.terrain(x + ox, -z - oz) - 0.15, z + oz); col.push(0.96, 0.97, 0.99, 0.9, 0.93, 0.97); au.push(0, 0, 0, 0); } for (let i = 0; i < pts.length - 1; i++) { const a = b0 + i * 2; flip ? idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3) : idx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); } };
      const sl = k.small ? 0.12 : 0.55; for (const e of [0, nx]) { const pts = []; for (let j = 0; j <= ns; j++) { const a = (j * W + e) * 3, hh = c.rampAt(k, cx, -pos[a + 2], true); pts.push([pos[a], pos[a + 1], pos[a + 2], (e ? 1 : -1) * sl * Math.min(1, hh / 1.5), 0]); } wall(pts, !e); }
      { const pts = []; for (let i = 0; i <= nx; i++) { const a = (ns * W + i) * 3; pts.push([pos[a], pos[a + 1], pos[a + 2], 0, -0.25]); } wall(pts, false); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setAttribute('aU', new T.Float32BufferAttribute(au, 2)); g.setIndex(idx); g.computeVertexNormals(); add(new T.Mesh(g, this.snow)); }
    const steel = std(0xb9c0c6, 0.28, 0.95), dark = std(0x23272b, 0.6, 0.3), cols = [0xd8431f, 0x1673b8, 0xf0c22b, 0x2b9c79]; const bark = this.barkMat ||= patch(new T.MeshLambertMaterial({ color: 0xffffff }), { key: 'bark', fpars: 'uniform sampler2D uSnow;', frag: 'vec4 bk=texture2D(uSnow,vec2(vWP.x+vWP.y*2.,vWP.z*.25)*.6); float sc=smoothstep(.45,.8,vWN.y+(texture2D(uSnow,vWP.xz*.5).w-.5)*1.3); diffuseColor.rgb=mix(mix(vec3(.05,.035,.025),vec3(.2,.145,.1),bk.w),vec3(.92,.94,.97),sc*.8); normal=normalize(normal+(viewMatrix*vec4(bk.x-.5,0.,bk.y-.5,0.)).xyz*.9);' });
    c.rails.forEach((r, ri) => { const v = r.pts.map(p => new T.Vector3(...p)), curve = new T.CurvePath(); for (let i = 0; i < v.length - 1; i++) curve.add(new T.LineCurve3(v[i], v[i + 1]));
      if (r.type === 'log') { const a = v[0].clone(), b = v[1].clone(), L = a.distanceTo(b); const g = new T.CylinderGeometry(0.2, 0.27, L + 1.6, 12, 8); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 + 0.12 * noise(p.getY(i), p.getZ(i) * 5, ri))); g.computeVertexNormals(); const m = add(new T.Mesh(g, bark)); m.position.copy(a).lerp(b, 0.5); m.position.y -= 0.21; m.quaternion.setFromUnitVectors(UP, b.sub(a).normalize()); return; }
      const c0 = cols[ri % 4], wide = r.type === 'box' || r.type === 'rainbow' ? 0.46 : 0.13;
      for (let i = 0; i < v.length - 1; i++) { const L = v[i].distanceTo(v[i + 1]), o = new T.Object3D(); o.position.copy(v[i]).lerp(v[i + 1], 0.5); o.lookAt(v[i + 1]); this.props.add(o); const mk = (g, m) => { const q = new T.Mesh(g, m); q.castShadow = q.receiveShadow = true; o.add(q); };
        if (wide > 0.3) { mk(new T.BoxGeometry(wide, 0.05, L + 0.02).translate(0, -0.03, 0), std(c0, 0.35)); for (const sx of [-1, 1]) mk(new T.CylinderGeometry(0.03, 0.03, L + 0.02, 8).rotateX(Math.PI / 2).translate(sx * wide / 2, -0.022, 0), steel); mk(new T.BoxGeometry(wide * 0.8, 0.22, L).translate(0, -0.17, 0), dark); }
        else mk(new T.CylinderGeometry(0.055, 0.055, L + 0.04, 12).rotateX(Math.PI / 2).translate(0, -0.05, 0), std(c0, 0.3, 0.6)); }
      for (let i = 0, n = Math.max(2, Math.round((r.s1 - r.s0) / 4)); i <= n; i++) { const p = curve.getPoint(clamp(i / n, 0.03, 0.97)), g = c.terrain(p.x, -p.z); const h = p.y - g + 0.3; const m = add(new T.Mesh(new T.BoxGeometry(0.09, h, 0.09), dark)); m.position.set(p.x, p.y - h / 2 - 0.08, p.z); } });
  }

  buildProps(c) {
    const d = c.def, vc = patch(new T.MeshLambertMaterial({ vertexColors: true }), { key: 'lamvc' }), inst = (g, m, n, sh = true) => { const q = new T.InstancedMesh(g, m, n); q.frustumCulled = false; q.castShadow = sh; this.props.add(q); return q; }, at = (s, u, y = 0) => { const x = c.cx(s) + u; return P.set(x, c.terrain(x, s) + y, -s); }, I = Qt.identity().clone(), one = new T.Vector3(1, 1, 1);
    if (!d.powder) { // piste markers
      const n = Math.floor(d.length / 34) * 2, g = merge([[cyl(0.022, 1.9, 0, 0.85, 0, 6), 0xd9542a], [cyl(0.024, 0.4, 0, 1.75, 0, 6), 0x222222], [cyl(0.17, 0.02, 0, 0, 0, 14).rotateX(Math.PI / 2).translate(0, 1.55, 0.03), 0x1d5fae]]), m = inst(g, vc, n); for (let i = 0; i < n; i++) m.setMatrixAt(i, M.compose(at(20 + (i >> 1) * 34, (i % 2 ? 1 : -1) * (d.half + 0.5)), I, one)); }
    if (c.gates.length) { const n = c.gates.length * 2; [0, 1].forEach(k => { const g = merge([[cyl(0.024, 2.2, -0.42, 1.0, 0, 6), k ? 0x1668c9 : 0xe23a1c], [cyl(0.024, 2.2, 0.42, 1.0, 0, 6), k ? 0x1668c9 : 0xe23a1c], [box(0.84, 0.55, 0.012, 0, 1.55, 0), k ? 0x1668c9 : 0xe23a1c], [box(0.84, 0.1, 0.016, 0, 1.55, 0), 0xf4f4f4]]), m = inst(g, vc, n); let j = 0; c.gates.forEach((q, i) => { if (i % 2 === k) for (const s of [-1, 1]) m.setMatrixAt(j++, M.compose(at(q.s, q.u + s * 3.4), I, one)); }); m.count = j; }); }
    if (d.lift) { const u = d.half + 17, n = Math.ceil(d.length / 72) + 1, tow = [], hy = 11.5; const g = merge([[cyl(0.36, 12, 0, 6, 0, 12, 0.24), 0x8d979f], [box(5.2, 0.22, 0.3, 0, 11.7, 0), 0x5f6a72], [box(0.35, 0.35, 2.4, -2.5, 11.6, 0), 0x2a2f33], [box(0.35, 0.35, 2.4, 2.5, 11.6, 0), 0x2a2f33], [cyl(0.8, 0.8, 0, 0.1, 0, 12), 0x9a9a97]]), m = inst(g, vc, n);
      for (let i = 0; i < n; i++) { at(i * 72 - 10, u); tow.push(P.clone()); m.setMatrixAt(i, M.compose(P, I, one)); } const wire = lam(0x15181a);
      for (const sx of [-2.5, 2.5]) { const pts = tow.map(p => new T.Vector3(p.x + sx, p.y + hy, p.z)); const cu = new T.CatmullRomCurve3(pts), tg = new T.TubeGeometry(cu, n * 4, 0.03, 4); this.props.add(new T.Mesh(tg, wire)); }
      const chair = merge([[cyl(0.03, 2.3, 0, -1.15, 0, 6), 0x363c40], [box(2.1, 0.09, 0.5, 0, -2.45, 0.1), 0x20262a], [box(2.1, 0.6, 0.07, 0, -2.1, -0.18), 0x20262a], [box(2.15, 0.05, 0.05, 0, -1.72, 0.45), 0xaab2b7], [box(0.05, 0.8, 0.05, 1.03, -2.0, 0.0), 0xaab2b7], [box(0.05, 0.8, 0.05, -1.03, -2.0, 0.0), 0xaab2b7]]), cn = 46, cm = inst(chair, vc, cn), L = tow.length - 1;
      this.anim.push(t => { for (let i = 0; i < cn; i++) { const up = i % 2, f = (((i / cn * L + (up ? -1 : 1) * t * 0.055) % L) + L) % L, k = Math.min(L - 1, f | 0), a = tow[k], b = tow[k + 1], q = f - k; P.set(lerp(a.x, b.x, q) + (up ? -2.5 : 2.5), lerp(a.y, b.y, q) + hy - 0.35 * Math.sin(q * Math.PI), lerp(a.z, b.z, q)); cm.setMatrixAt(i, M.compose(P, Qt.setFromAxisAngle(UP, up ? 0 : Math.PI), one)); } cm.instanceMatrix.needsUpdate = true; }); }
    if (d.lamps) { const n = c.lamps.length * 2, m = inst(merge([[cyl(0.16, 13, 0, 6.2, 0, 8, 0.09), 0x4c555d], [box(1.9, 0.6, 0.25, 0, 12.7, 0), 0x23282c]]), vc, n), h = inst(new T.BoxGeometry(1.7, 0.46, 0.05).translate(0, 12.7, 0), new T.MeshBasicMaterial({ color: new T.Color(6, 5.7, 5.1) }), n * 2, false), gl = this.glow ||= glowTexture(), gm = new T.PointsMaterial({ map: gl, size: 11, transparent: true, depthWrite: false, blending: T.AdditiveBlending, color: 0xbfb49c, opacity: 0.75 }), pts = [];
      c.lamps.forEach((s, i) => [-1, 1].forEach((sd, j) => { at(s, sd * (d.half + 6)); P.y = -d.slope * s; m.setMatrixAt(i * 2 + j, M.compose(P, Qt.setFromAxisAngle(UP, sd * -1.1), one)); const N = new T.Vector3(-sd * 0.9, 0, 0.42).normalize().multiplyScalar(0.16); pts.push(P.x + N.x, P.y + 12.7, P.z + N.z); const p = P.clone(); h.setMatrixAt((i * 2 + j) * 2, M.compose(P.copy(p).add(N), Qt, one)); h.setMatrixAt((i * 2 + j) * 2 + 1, M.compose(P.copy(p).sub(N), Qt, one)); }));
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts, 3)); const p = new T.Points(g, gm); p.frustumCulled = false; this.props.add(p); }
    if (d.park) { // feature flags and feather banners by each kicker
      const fl = c.jumps.length ? c.jumps : [90, 280, 460, 640, 820].map(s => ({ s, u: 0, w: 27, len: 4 })), g = banner(), mt = patch(new T.MeshLambertMaterial({ map: bannerTex(), side: T.DoubleSide }), { key: 'flag', vert: 'transformed.z+=sin(uTime*5.+position.x*4.+position.y)*.08*uv.x;' }), m = inst(g, mt, fl.length * 2), pl = inst(cyl(0.025, 3.9, 0, 1.9, 0, 6), vc.clone().constructor === 0 ? vc : lam(0x20262a), fl.length * 2); fl.forEach((j, i) => [-1, 1].forEach((sd, k) => { M.compose(at(j.s - 1, j.u + sd * (j.w / 2 + 1.6)), I, one); m.setMatrixAt(i * 2 + k, M); pl.setMatrixAt(i * 2 + k, M); })); }
    this.finish(c, at);
  }
  finish(c, at) {
    const d = c.def, s = d.length, g = new T.Group(); at(s, 0); g.position.copy(P); this.props.add(g); const y = u => c.terrain(c.cx(s) + u, s) - P.y;
    const add = (geo, mat, x, yy, z) => { const m = new T.Mesh(geo, mat); m.position.set(x, yy, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    add(new T.TorusGeometry(9, 0.85, 14, 40, Math.PI).scale(1, 0.72, 1), std(0xe8431f, 0.45), 0, -0.4, 0); const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 160; const q = cv.getContext('2d'); q.fillStyle = '#f5f3ee'; q.fillRect(0, 0, 1024, 160); q.fillStyle = '#14181b'; q.font = '800 italic 118px "Barlow Condensed",Impact,sans-serif'; q.textAlign = 'center'; q.fillText('WHITEFALL  FINISH', 512, 122); const tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 4;
    const bm = patch(new T.MeshLambertMaterial({ map: tx }), { key: 'ban' }); add(new T.PlaneGeometry(9.6, 1.5), bm, 0, 4.3, 0.2);
    const net = document.createElement('canvas'); net.width = net.height = 64; const n = net.getContext('2d'); n.strokeStyle = '#ff6a1f'; n.lineWidth = 7; for (let i = 0; i < 64; i += 16) { n.beginPath(); n.moveTo(i + 8, 0); n.lineTo(i + 8, 64); n.moveTo(0, i + 8); n.lineTo(64, i + 8); n.stroke(); } const nt = new T.CanvasTexture(net); nt.wrapS = nt.wrapT = T.RepeatWrapping; nt.colorSpace = T.SRGBColorSpace; const nm = patch(new T.MeshLambertMaterial({ map: nt, alphaTest: 0.3, side: T.DoubleSide }), { key: 'net' });
    for (const sd of [-1, 1]) for (let i = 0; i < 12; i++) { const s2 = s - 20 + i * 6, x = c.cx(s2) + sd * (d.half * 0.8), gg = new T.PlaneGeometry(6, 1.25); gg.attributes.uv.array.forEach((v, k, a) => a[k] = v * (k % 2 ? 3 : 14)); const m = new T.Mesh(gg, nm); m.position.set(x, c.terrain(x, s2) + 0.6, -s2); m.rotation.set(0, Math.PI / 2, 0); m.castShadow = true; this.props.add(m); }
    // lodge
    const wood = lam(0x4a3222), stone = lam(0x5d5a57), snow = lam(0xf1f5fa), win = new T.MeshBasicMaterial({ color: new T.Color(2.2, 1.35, 0.6) }); for (const [sd, ss, w, h, dd] of [[-1, 62, 15, 6, 10], [1, 74, 11, 5, 9]]) { const x = c.cx(s + ss) + sd * (d.half * 0.62), o = new T.Group(); o.position.set(x, c.terrain(x, s + ss), -(s + ss)); o.rotation.y = -sd * 0.35; this.props.add(o); const a = (ge, m, X, Y, Z, rz = 0) => { const k = new T.Mesh(ge, m); k.position.set(X, Y, Z); k.rotation.z = rz; k.castShadow = k.receiveShadow = true; o.add(k); };
      a(new T.BoxGeometry(w, 1.6, dd), stone, 0, 0.5, 0); a(new T.BoxGeometry(w * 0.97, h, dd * 0.97), wood, 0, h / 2 + 0.8, 0); const L = w * 0.62, an = 0.5; for (const r of [-1, 1]) { a(new T.BoxGeometry(L, 0.22, dd * 1.25), wood, r * L * 0.44, h + 2.05, 0, -r * an); a(new T.BoxGeometry(L * 1.02, 0.55, dd * 1.27), snow, r * L * 0.44, h + 2.42, 0, -r * an); } a(new T.CylinderGeometry(0.01, w * 0.485, w * 0.27, 3, 1), wood, 0, h + 1.6, 0);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) a(new T.PlaneGeometry(w * 0.15, 1.25), win, (i - 1.5) * w * 0.22, 2.4 + j * 2.4, dd * 0.49); a(new T.BoxGeometry(w * 1.1, 0.25, 3.4), wood, 0, 1.3, dd * 0.62); }
  }
}
export function glowTexture() { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.08, 'rgba(255,250,240,.6)'); q.addColorStop(0.3, 'rgba(255,245,230,.13)'); q.addColorStop(1, 'rgba(255,240,220,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); }
function banner() { const g = new T.PlaneGeometry(0.8, 3, 6, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = (p.getY(i) + 1.5) / 3; p.setX(i, (p.getX(i) + 0.4) * (v > 0.75 ? 1 - Math.pow((v - 0.75) / 0.25, 2) * 0.75 : 1)); p.setY(i, p.getY(i) + 2.35); } g.computeVertexNormals(); return g; }
function bannerTex() { const c = document.createElement('canvas'); c.width = 128; c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#e8431f'; g.fillRect(0, 0, 128, 512); g.fillStyle = '#14181b'; g.fillRect(0, 400, 128, 112); g.save(); g.translate(92, 385); g.rotate(-Math.PI / 2); g.fillStyle = '#fff'; g.font = '800 italic 84px "Barlow Condensed",Impact,sans-serif'; g.fillText('WHITEFALL', 0, 0, 330); g.restore(); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; }
