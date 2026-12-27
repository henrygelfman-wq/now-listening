// Chooses a framing. No camera or page code here, so it can be tested alone.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const bell = (d, s) => Math.exp(-d * d / (2 * s * s));
const ANIMALS = 'bird cat dog horse sheep cow elephant bear zebra giraffe'.split(' ');
const FOOD = ['banana', 'apple', 'sandwich', 'orange', 'broccoli', 'carrot', 'hot dog', 'pizza', 'donut', 'cake', 'cup', 'wine glass', 'bowl'];
const DULL = ['chair', 'couch', 'bed', 'dining table', 'tv', 'refrigerator', 'sink', 'toilet', 'oven', 'microwave', 'traffic light', 'parking meter', 'tie', 'keyboard', 'mouse', 'remote'];
export const kind = n => n === 'person' ? n : ANIMALS.includes(n) ? 'animal' : 'subject'; // species guesses are often wrong
export const sort = n => FOOD.includes(n) ? 'food' : kind(n);
export const interest = n => n === 'person' ? 1 : ANIMALS.includes(n) ? .95 : FOOD.includes(n) ? .7 : DULL.includes(n) ? .22 : .5;

// Where detail and unusual colour sit, as running totals so any box can be summed at once.
export function saliency({ data, width: w, height: h }) {
  const n = w * h, L = new Float32Array(n), m = [0, 0, 0];
  for (let i = 0; i < n; i++) { const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2]; L[i] = .3 * r + .59 * g + .11 * b; m[0] += r / n; m[1] += g / n; m[2] += b / n; }
  let light = 0; const sum = new Float64Array((w + 1) * (h + 1)), rows = new Float32Array(h);
  for (let y = 0; y < h; y++) {
    let line = 0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x; light += L[i] / n;
      const gx = L[y * w + Math.min(w - 1, x + 1)] - L[y * w + Math.max(0, x - 1)], gy = L[Math.min(h - 1, y + 1) * w + x] - L[Math.max(0, y - 1) * w + x];
      rows[y] += gy / w;
      const c = Math.hypot(data[i * 4] - m[0], data[i * 4 + 1] - m[1], data[i * 4 + 2] - m[2]);
      line += Math.min(90, Math.hypot(gx, gy)) + .35 * c;
      sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + line;
    }
  }
  let horizon = -1, top = 9; // an edge that runs right across the picture
  for (let y = h * .12 | 0; y < h * .88; y++) if (Math.abs(rows[y]) > top) { top = Math.abs(rows[y]); horizon = y / h; }
  const total = sum[sum.length - 1] || 1;
  const at = (x, y) => sum[clamp(Math.round(y * h), 0, h) * (w + 1) + clamp(Math.round(x * w), 0, w)];
  return { light, horizon, part: (x0, y0, x1, y1) => (at(x1, y1) - at(x0, y1) - at(x1, y0) + at(x0, y0)) / total };
}

// subjects: [{name, score, x, y, w, h, face?:{x,y}}] in frame pixels. Returns crops, best first.
export function suggest(sal, subjects, W, H, aspect, count = 3, lens = 1) { // lens: how many times closer the camera itself can go
  const bw = Math.min(W, H * aspect), digital = clamp(bw / 460, 1.5, 4.5), maxZ = lens > 1.15 ? Math.max(digital, lens * 1.3) : digital, soft = Math.max(3, lens);
  const subs = subjects.map(s => {
    const x = clamp(s.x, 0, W), y = clamp(s.y, 0, H), w = clamp(s.x + s.w, 0, W) - x, h = clamp(s.y + s.h, 0, H) - y;
    const mid = 1 - .45 * Math.min(1, Math.hypot((x + w / 2) / W - .5, (y + h / 2) / H - .5) * 1.6);
    return { ...s, x, y, w, h, weight: interest(s.name) * s.score * mid * Math.pow(w * h / (W * H), .3) };
  }).filter(s => s.w * s.h > W * H * (s.chosen ? .00005 : lens > 2 ? .0008 : .002)).sort((a, b) => b.weight - a.weight);
  const alive = n => kind(n) !== 'subject', lead = subs[0]; // commit to people or animals over things nearby
  const main = subs.filter(s => s === lead || (s.weight > .6 * lead.weight && (!alive(lead.name) || kind(s.name) === kind(lead.name)))).slice(0, 5), all = main.reduce((a, s) => a + s.weight, 0);
  const near = subs.filter(s => !main.includes(s) && alive(s.name) && s.score > .4); // others who shouldn't be sliced by the edge
  const people = main.length && main[0].name === 'person';
  const sizes = []; for (let z = 1; z <= maxZ + .001; z *= 1.13) sizes.push(z);
  const out = [];
  const judge = (x, y, w, h, z) => {
    const inside = sal.part(x / W, y / H, (x + w) / W, (y + h) / H), e = .05;
    const core = sal.part((x + w * e) / W, (y + h * e) / H, (x + w * (1 - e)) / W, (y + h * (1 - e)) / H);
    const busyEdge = inside ? clamp((inside - core) / inside / .19 - 1, -.5, 1.5) : 0;
    if (!main.length) {
      const area = w * h / (W * H);
      // centre of interest, from the four quarters
      const q = (a, b) => sal.part((x + a * w / 3) / W, (y + b * h / 3) / H, (x + (a + 1) * w / 3) / W, (y + (b + 1) * h / 3) / H) / (inside || 1);
      let cx = 0, cy = 0; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { cx += q(a, b) * (a + .5) / 3; cy += q(a, b) * (b + .5) / 3; }
      let s = 2.4 * (inside - .82 * area) + .8 * bell(cx - .5, .1) + .4 * bell(cy - .54, .1) - .3 * busyEdge + .5 * Math.min(1, (z - 1) / .5) - .25 * Math.max(0, z - 2.1), hz = 0;
      if (sal.horizon > 0) { const r = (sal.horizon * H - y) / h; if (r > 0 && r < 1) { hz = Math.max(bell(r - 1 / 3, .05), bell(r - 2 / 3, .05)); s += .7 * hz; } }
      return { s, hz };
    }
    let keep = 0, fx = 0, fy = 0, u = [1e9, 1e9, -1e9, -1e9];
    for (const s of main) {
      const ix0 = Math.max(x, s.x), iy0 = Math.max(y, s.y), ix1 = Math.min(x + w, s.x + s.w), iy1 = Math.min(y + h, s.y + s.h);
      const part = Math.max(0, ix1 - ix0) * Math.max(0, iy1 - iy0) / (s.w * s.h);
      let g;
      if (part > .985) g = 1;
      else if (part < .02) g = -.7;
      else {
        g = -.4 - .9 * Math.min(part, 1 - part);
        const onlyBelow = s.name === 'person' && ix0 <= s.x + s.w * .04 && ix1 >= s.x + s.w * .96 && iy0 <= s.y + 1;
        if (onlyBelow && s.h > s.w * 1.2) g = part > .8 ? -.1 : part > .38 ? 1.05 : -.5; // waist-up is fine, cut ankles are not
      }
      keep += g * s.weight / all;
      const f = s.face || { x: s.x + s.w / 2, y: s.name === 'person' ? s.y + s.h * .12 : s.y + s.h / 2 };
      fx += f.x * s.weight / all; fy += f.y * s.weight / all;
      if (part > .02) u = [Math.min(u[0], ix0), Math.min(u[1], iy0), Math.max(u[2], ix1), Math.max(u[3], iy1)];
    }
    let sliced = 0;
    for (const s of near) { const part = Math.max(0, Math.min(x + w, s.x + s.w) - Math.max(x, s.x)) * Math.max(0, Math.min(y + h, s.y + s.h) - Math.max(y, s.y)) / (s.w * s.h); if (part > .04 && part < .96) sliced += .5 + Math.min(part, 1 - part); }
    const px = (fx - x) / w, py = (fy - y) / h, fill = Math.max((u[2] - u[0]) / w, (u[3] - u[1]) / h);
    const third = Math.max(bell(px - 1 / 3, .05), bell(px - 2 / 3, .05)), centre = bell(px - .5, .05);
    const one = main.length === 1, px1 = Math.max(third, (one ? .93 : 1.1) * centre), py1 = people ? bell(py - .36, .07) : bell(py - .54, .09);
    const head = (u[1] - y) / h; // breathing room above
    const s = 2.6 * keep + .8 * px1 + .7 * py1 + 1.5 * bell(fill - .78, .15) + .5 * Math.min(1, (z - 1) / .5) + .5 * inside - .25 * busyEdge - 1.1 * Math.min(1.5, sliced) - (head < .04 && u[1] > 2 ? .8 : 0) - .2 * Math.max(0, z - soft);
    return { s, third: third > centre, keep, on: px > .1 && px < .9 && py > .1 && py < .9 };
  };
  for (const z of sizes) {
    const w = bw / z, h = w / aspect, nx = Math.max(1, Math.ceil((W - w) / (w * .05))), ny = Math.max(1, Math.ceil((H - h) / (h * .05)));
    if (z > 3 && !main.length && z > digital) break;
    const cx = main.length ? main[0].x + main[0].w / 2 : 0, cy = main.length ? main[0].y + main[0].h / 2 : 0;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) {
      const x = (W - w) * i / nx, y = (H - h) * j / ny; if (z > 3 && main.length && (Math.abs(x + w / 2 - cx) > w * .6 || Math.abs(y + h / 2 - cy) > h * .6)) continue; // far in, only look around the subject
      out.push({ x, y, w, h, z, ...judge(x, y, w, h, z) });
    }
  }
  out.sort((a, b) => b.s - a.s);
  const picks = [], over = (a, b) => { const i = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)); return i / (a.w * a.h + b.w * b.h - i); };
  for (const c of out) { if (picks.length === count) break; if (picks.every(p => over(p, c) < .6)) picks.push(c); }
  const who = !main.length ? '' : main.length > 1 && main.every(s => s.name === 'person') ? 'everyone' : 'the ' + kind(main[0].name);
  for (const p of picks) p.why = p.z < 1.1 ? 'Wide works best here' : !main.length ? (p.hz > .6 ? 'Horizon on a third' : 'Closer on the detail') : !p.on ? 'A different angle' : people && p.keep < .97 ? `Closer on ${who}` : p.third ? `Off-centre on ${who}` : `Centred on ${who}`;
  // For comparing different views: a strong whole subject beats a weak or cut-off one.
  const cut = main.filter(s => s.x < W * .01 || s.x + s.w > W * .99 || s.y < H * .01 || (s.name !== 'person' && s.y + s.h > H * .99)).length;
  const rate = picks[0].s + (main.length ? 1.5 * Math.min(1, main[0].weight * 1.5) - 1.2 * cut / main.length : 0);
  return { picks, main, rate };
}

// Follows the chosen scene as the hand moves. Frames are small greyscale arrays.
export class Tracker {
  constructor(ref, w, h, crop) { this.w = w; this.h = h; this.dx = 0; this.dy = 0; this.bad = 0; this.reach = 12; this.take(ref, crop); }
  take(f, c) { // crop in small-frame pixels, already moved by dx, dy
    this.p = []; const n = 26;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = Math.round(c.x + c.w * (i + .5) / n), y = Math.round(c.y + c.h * (j + .5) / n);
      if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.p.push([x, y, f[y * this.w + x]]);
    }
    const mean = this.p.reduce((a, p) => a + p[2], 0) / this.p.length; let dev = 0;
    for (const p of this.p) { p[2] -= mean; dev += Math.abs(p[2]); }
    this.dev = dev / this.p.length; this.ox = this.dx; this.oy = this.dy;
  }
  cost(f, a, b) {
    let n = 0, s = 0; const { p, w, h } = this;
    for (const q of p) { const x = q[0] + a, y = q[1] + b; if (x >= 0 && y >= 0 && x < w && y < h) { s += f[y * w + x]; n++; } }
    if (n < p.length * .4) return 1e9; const m = s / n; let c = 0;
    for (const q of p) { const x = q[0] + a, y = q[1] + b; if (x >= 0 && y >= 0 && x < w && y < h) c += Math.abs(f[y * w + x] - m - q[2]); }
    return c / n;
  }
  step(f, crop) {
    if (this.dev < 4) return true; // too plain to follow, so stay put
    const a0 = Math.round(this.dx - this.ox), b0 = Math.round(this.dy - this.oy); let best = 1e9, A = a0, B = b0;
    const look = (r, d, ca, cb) => { for (let b = -r; b <= r; b += d) for (let a = -r; a <= r; a += d) { const c = this.cost(f, ca + a, cb + b) * (1 + .002 * (Math.abs(ca + a - a0) + Math.abs(cb + b - b0))); if (c < best) { best = c; A = ca + a; B = cb + b; } } };
    look(this.reach, 3, a0, b0); look(2, 1, A, B);
    const q = this.q = best / this.dev; if (q > .75) { this.bad++; return this.bad < 25; }
    this.bad = 0;
    const sub = (l, r) => { const d = l + r - 2 * best; return l < 1e8 && r < 1e8 && d > 0 ? clamp((l - r) / (2 * d), -.5, .5) : 0; };
    this.dx = this.ox + A + sub(this.cost(f, A - 1, B), this.cost(f, A + 1, B)); this.dy = this.oy + B + sub(this.cost(f, A, B - 1), this.cost(f, A, B + 1));
    if (q > .35 && q < .6) this.take(f, { ...crop, x: crop.x + this.dx, y: crop.y + this.dy });
    return true;
  }
}

// Follows the whole view while the phone sweeps, so spots seen earlier can be found again.
export class Motion extends Tracker {
  constructor(f, w, h) { super(f, w, h, { x: w * .15, y: h * .15, w: w * .7, h: h * .7 }); this.reach = 24; this.mid = { x: w * .15, y: h * .15, w: w * .7, h: h * .7 }; }
  follow(f) { // false when the view moved too fast to follow
    this.step(f, { ...this.mid, x: this.mid.x - this.dx, y: this.mid.y - this.dy });
    if (!this.bad && Math.max(Math.abs(this.dx - this.ox) / this.w, Math.abs(this.dy - this.oy) / this.h) > .12) this.take(f, this.mid);
    if (this.dev < 4) this.take(f, this.mid);
    return this.bad < 6;
  }
}
