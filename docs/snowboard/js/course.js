// Terrain as a pure function: the mesh, the physics and the props all read the same height().
import { clamp, lerp, smooth, noise, fbm, rng, hash } from './util.js';

const EMPTY = [], NONE = new Map();
export class Course {
  constructor(def) {
    this.def = def;
    const b = def.build();
    this.cliffs = b.cliffs; this.jumps = b.jumps; this.rails = b.rails;
    this.iC = this.index(this.cliffs, c => [c.s - 26, c.s + 60]); this.iJ = this.index(this.jumps, j => [j.s - 26, j.s + j.gap + j.land]); this.iK = NONE;
    this.gates = []; this.lamps = [];
    const p = this.path = s => def.powder && !def.avalanche && !def.open ? 13 * Math.sin(s / 47) + 6 * Math.sin(s / 19 + 1) : 0;
    for (const j of this.jumps) if (j.onPath) j.u = p(j.s);
    for (const r of this.rails) if (r.onPath) r.u = p(r.s0);
    if (def.gates) for (let s = 90, i = 0; s < def.length - 90; s += 72, i++) this.gates.push({ s, u: (i % 2 ? 1 : -1) * (5 + 5 * hash(i, 3)), hit: false });
    if (def.lamps) for (let s = 0; s < def.length + 60; s += 45) this.lamps.push(s);
    // small run-in ramps for rails
    this.ramps = this.rails.filter(r => r.type !== 'log' || r.h > 0.3).map(r => ({ s: r.s0 - 0.1, u: r.u, w: 2.6, len: 5, h: r.h + 0.04, small: true }));
    this.kickers = [...this.jumps, ...this.ramps].sort((a, b) => a.s - b.s);
    this.iK = this.index(this.kickers, k => [k.s - k.len, k.s]);
    for (const r of this.rails) {
      const n = r.type === 'rainbow' ? 12 : r.type === 'kink' ? 3 : 1;
      r.pts = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n, s = lerp(r.s0, r.s1, t), x = this.cx(r.s0) + r.u;
        let y = lerp(this.terrain(x, r.s0), this.terrain(this.cx(r.s1) + r.u, r.s1), t) + r.h;
        if (r.type === 'rainbow') y += Math.sin(t * Math.PI) * 1.5;
        if (r.type === 'kink') y += [0, 0.0, 0.75, 0][i];
        r.pts.push([x + (this.cx(r.s1) - this.cx(r.s0)) * t, y, -s]);
      }
    }
    this.letters = def.noLetters ? [] : this.placeLetters();
  }
  // six letters down the run: over jumps, along rails, on the pipe walls or out on the snow
  placeLetters() {
    const L = this.def.length, w = (L - 190) / 6, used = new Set();
    return [...'STEEZE'].map((ch, i) => {
      const a = 80 + i * w, b = a + w, mid = (a + b) / 2, near = (l, k) => l.filter(o => o[k] > a && o[k] < b && !used.has(o)).sort((x, y) => Math.abs(x[k] - mid) - Math.abs(y[k] - mid))[0]; let s = mid, x, y;
      if (this.def.pipe) { s = Math.min(s, this.def.pipe.s1 - 30); x = (i % 2 ? 1 : -1) * (this.def.pipe.flat + this.def.pipe.run - 1); y = this.height(x, s) + 2.4; return { ch, s, x, y, i }; }
      const j = near(this.jumps, 's'), r = near(this.rails, 's0');
      if (j && (i % 2 || !r)) { s = j.s + j.gap * 0.45; x = this.cx(s) + j.u; y = this.height(this.cx(j.s) + j.u, j.s - 0.05) + 2.6; }
      else if (r) { used.add(r); s = lerp(r.s0, r.s1, 0.6); const n = r.pts.length - 1, t = 0.6 * n, q = Math.floor(t); x = lerp(r.pts[q][0], r.pts[q + 1][0], t - q); y = lerp(r.pts[q][1], r.pts[q + 1][1], t - q) + 1.3; }
      else { x = this.cx(s) + this.path(s) + (this.def.treeline === 0 ? 0 : (hash(i, 5, this.def.seed) - 0.5) * this.def.half); y = this.height(x, s) + 1.3; }
      return { ch, s, x, y, i };
    });
  }
  index(l, f) { const m = new Map(); for (const o of l) { const [a, b] = f(o); for (let i = Math.floor(a / 40); i <= Math.floor(b / 40); i++) m.has(i) ? m.get(i).push(o) : m.set(i, [o]); } return m; } // what can matter near s
  cx(s) { const d = this.def; return d.wander * (Math.sin(s / 210 + d.seed) - Math.sin(d.seed)) * smooth(0, 160, s); }

  terrain(x, s) {
    const d = this.def, u = x - this.cx(s), au = Math.abs(u);
    const fin = smooth(d.length - 30, d.length + 90, s), st = smooth(14, -20, s);
    // fall line, flattening into the finish corral
    let y = d.prof ? d.prof(s) : -d.slope * s;
    if (d.floor !== undefined) y = lerp(y, Math.min(y, d.floor), Math.max(smooth(d.half + 1.2, d.half + 3.4, au), smooth(-7, -9.5, s)));
    if (d.prof) { /* built, not graded */ } else if (s > d.length - 30) { const k = s - d.length + 30; y += d.slope * (k < 120 ? k * k / 240 : k - 60) * 0.93;  if (k > 160) { const q = k - 160; y -= 0.6 * q * q / (q + 60); } }
    if (s < 12 && !d.prof) { const k = 12 - s; y -= d.slope * (k < 30 ? k * k / 60 : k - 15); }
    y += d.roll * (Math.sin(s / 17 + d.seed) * 0.42 + Math.sin(s / 41 + 1.7) * 1.1) * smooth(40, 120, s) * (1 - fin);
    if (d.rough) y += d.rough * (noise(x / 9, s / 9, d.seed) + 0.45 * noise(x / 3.6, s / 3.6, d.seed + 3)) * (1 - fin * 0.8) * (1 - st);
    // valley sides
    const e = Math.max(0, au - d.half);
    if (e > 0) {
      const side = u > 0 ? 1 : 0.86, big = smooth(20, 140, e);
      y += d.bank * side * (0.55 * e * e / (e + 26));
      y += big * 30 * d.bank * (0.5 + fbm(x / 110, s / 110, 3, d.seed + 9)) + big * 7 * fbm(x / 24, s / 24, 3, d.seed + 5);
      if (e > 60) y -= 0.3 * d.bank * (e - 60) * smooth(60, 260, e);
      y += Math.min(e, 6) / 6 * 0.5 * noise(x / 5, s / 5, 8);
    }
    const ib = Math.floor(s / 40); for (const c of this.iC.get(ib) || EMPTY) {
      const k = s - c.s; if (k < -26 || k > 60) continue;
      const wob = 3.5 * noise(x / 8, c.s, 4) + 1.2 * noise(x / 2.6, c.s, 5);
      const kk = k - wob, m = 1 - smooth(c.w * 0.7, c.w, au);
      const lift = smooth(-26, -1, kk) * c.d;
      y += m * (kk < 0 ? lift : kk < 1.8 ? lerp(c.d, c.d * 0.22, smooth(0, 1.8, kk)) : c.d * 0.22 * (1 - smooth(1.8, 40, kk)));
    }
    let hump = 0; for (const j of this.iJ.get(ib) || EMPTY) { // side-by-side jumps share one mound
      const k = s - j.s; if (k < -26 || k > j.gap + j.land) continue;
      const m = 1 - smooth(j.w * 0.5 + 5, j.w * 0.5 + 14, Math.abs(u - j.u)); if (!m) continue;
      hump = Math.max(hump, m * j.bump * (k < j.gap ? smooth(-26, j.gap, k) : 1 - smooth(j.gap, j.gap + j.land, k)));
    }
    y += hump;
    const p = d.pipe;
    if (p) {
      const m = smooth(p.s0 - 26, p.s0, s) * (1 - smooth(p.s1, p.s1 + 34, s));
      if (m) y += m * this.pipeY(au);
    }
    return y;
  }
  pipeY(au) {
    const p = this.def.pipe, t = clamp(au - p.flat, 0, p.run);
    return p.r - Math.sqrt(p.r * p.r - t * t) + (au > p.flat + p.run ? 0.02 : 0) - 1.8;
  }
  inPipe(s) { const p = this.def.pipe; return p && s > p.s0 && s < p.s1; }

  // height of a snow ramp above terrain, or 0
  rampAt(k, x, s, rampOnly) {
    const a = s - (k.s - k.len); if (a < 0 || a > k.len) return 0;
    const du = Math.abs(x - this.cx(k.s) - k.u); if (du > k.w / 2) return 0;
    const t = a / k.len;
    return k.h * Math.pow(t, k.small ? 1 : 1.85) * (rampOnly ? 1 : clamp((k.w / 2 - du) / 0.5));
  }
  height(x, s) {
    let y = this.terrain(x, s);
    for (const k of this.iK.get(Math.floor(s / 40)) || EMPTY) { if (k.s < s || k.s - k.len > s) continue; y += this.rampAt(k, x, s); }
    return y;
  }
  normal(x, s, o, e = 0.18) {
    const c = this.height(x, s), hR = this.height(x + e, s) - c, hL = c - this.height(x - e, s), hF = this.height(x, s + e) - c, hB = c - this.height(x, s - e);
    // Never sample across a ramp's lip or side: that drop is air, not slope
    const pipe = this.inPipe(s), pick = (a, b) => Math.abs(a - b) < 0.3 ? a + b : Math.abs(a) < Math.abs(b) ? 2 * a : 2 * b;
    const hx = pipe ? hR + hL : pick(hR, hL), hs = pick(hF, hB);
    // z = -s
    return o.set(-hx, 2 * e, hs).normalize();
  }

  // Trees and rocks for one 40 m strip
  scatter(i, size) {
    if (this.def.noScatter) return { trees: [], rocks: [] };
    const d = this.def, R = rng(d.seed * 1000 + i + 77), trees = [], rocks = [];
    const s0 = i * size;
    if (d.treeDensity) {
      const n = Math.floor(120 * d.treeDensity);
      for (let k = 0; k < n; k++) {
        const s = s0 + R() * size, inner = d.treeline === 0;
        const r = R(), sg = R() < 0.5 ? -1 : 1;
        let u = inner && k < 26 ? (R() - 0.5) * 2 * d.half : sg * (d.half + (inner ? 0 : d.treeline * 0.25) + Math.pow(r, 1.7) * 210);
        if (Math.abs(u) > 130 && R() < 0.4) continue;
        if (inner && Math.abs(u - this.path(s)) < 5.5) continue;
        if (Math.abs(u) < d.half + 3 && (s < 40 || s > d.length - 50)) continue;
        const clump = noise((u + this.cx(s)) / 26, s / 26, d.seed + 40);
        if (!inner && clump < -0.15) continue;
        const x = this.cx(s) + u;
        if (this.jumps.some(j => Math.abs(j.u - u) < j.w / 2 + 4 && s > j.s - 22 && s < j.s + 78)) continue;
        if (this.rails.some(j => Math.abs(j.u - u) < 4 && s > j.s0 - 16 && s < j.s1 + 14)) continue;
        if (d.lift && u > d.half + 9 && u < d.half + 25) continue;
        if (trees.some(t => (t.x - x) ** 2 + (t.s - s) ** 2 < (Math.abs(u) < d.half ? 14 : 5))) continue;
        const h = 6 + R() * 9 + (Math.abs(u) > d.half ? R() * 5 : 0);
        trees.push({ x, s, y: this.terrain(x, s) - 0.25, h, rot: R() * 6.28, tint: R(), u, v: k % 2 });
      }
    }
    const rn = d.rocks ? 9 : 4;
    for (let k = 0; k < rn; k++) {
      const s = s0 + R() * size, u = (R() < 0.5 ? -1 : 1) * (d.half + 2 + Math.pow(R(), 1.5) * 90), x = this.cx(s) + u;
      if (d.lift && u > 0 && u < d.half + 26) continue;
      const z = 0.7 + R() * R() * 5;
      rocks.push({ x, s, y: this.terrain(x, s) - z * 0.15, z, rot: R() * 6.28, u, v: R() });
    }
    for (const c of this.cliffs) if (c.s >= s0 && c.s < s0 + size) for (let k = 0; k < 14; k++) {
      const u = (R() - 0.5) * 2 * (d.half + 16), x = this.cx(c.s) + u, s = c.s + 1.4 + 3.5 * noise(x / 8, c.s, 4) + 1.2 * noise(x / 2.6, c.s, 5);
      const z = 0.7 + R() * 1.4; rocks.push({ x, s, y: this.terrain(x, s) - z * 0.5, z, rot: R() * 6.28, u, v: R(), deco: true });
    }
    return { trees, rocks };
  }
}
