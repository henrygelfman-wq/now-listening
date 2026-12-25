// A computed slow shutter. Video frames are lined up, then blended as light adds up on a sensor.
//   trails: everything moving becomes a streak while the still parts stay sharp
//   clean:  moving parts are taken from one frame only, and the rest is averaged to remove noise
import { Tracker } from './finder.js';
const mk = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const median = a => a.sort((x, y) => x - y)[a.length >> 1];
function grey(g, x, y, w, h) { const d = g.getImageData(x, y, w, h).data, o = new Uint8Array(w * h); for (let i = 0; i < o.length; i++) o[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11; return o; }
export class Stack {
  constructor(first, trails) {
    const w = this.w = first.width, h = this.h = first.height, g = first.getContext('2d', { willReadFrequently: true }); this.trails = trails; this.n = 0; this.moved = 0; this.at = [0, 0];
    this.sum = new Float32Array(w * h * 3); this.wt = trails ? null : new Float32Array(w * h); this.peak = trails ? new Uint8ClampedArray(w * h * 3) : null;
    this.first = first; this.ref = g.getImageData(0, 0, w, h).data; this.work = mk(w, h); this.wg = this.work.getContext('2d', { willReadFrequently: true });
    this.k = 200 / Math.max(w, h); this.small = mk(w * this.k, h * this.k); this.sg = this.small.getContext('2d', { willReadFrequently: true }); this.sg.drawImage(first, 0, 0, this.small.width, this.small.height);
    const sw = this.small.width, sh = this.small.height; this.area = { x: sw * .1, y: sh * .1, w: sw * .8, h: sh * .8 }; this.coarse = new Tracker(grey(this.sg, 0, 0, sw, sh), sw, sh, this.area);
    // detailed spots spread over the picture; the middle vote ignores any that sit on something moving
    const T = this.T = Math.min(160, w >> 2, h >> 2), spots = []; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = Math.round((w - T) * (.06 + .88 * i / 3)), y = Math.round((h - T) * (.06 + .88 * j / 3)), t = new Tracker(grey(g, x, y, T, T), T, T, { x: 12, y: 12, w: T - 24, h: T - 24 }); t.reach = 9; if (t.dev > 3) spots.push({ x, y, t }); }
    this.spots = spots.sort((a, b) => b.t.dev - a.t.dev).slice(0, 7); this.add(this.ref);
  }
  // draw(g, dx, dy) must paint the same view shifted by dx, dy. False means the hand moved too far to use the frame.
  frame(draw) {
    const { w, h, wg, T } = this; draw(wg, 0, 0); this.sg.drawImage(this.work, 0, 0, this.small.width, this.small.height);
    this.coarse.step(grey(this.sg, 0, 0, this.small.width, this.small.height), this.area); const lost = this.coarse.bad || this.coarse.dev < 4; // something big crossed the view, or there is little to follow: start from the last position
    let [dx, dy] = lost ? this.at : [this.coarse.dx / this.k, this.coarse.dy / this.k];
    if (Math.max(Math.abs(dx) / w, Math.abs(dy) / h) > .045) return false;
    const votes = []; for (const s of this.spots) { const x = Math.round(s.x + dx), y = Math.round(s.y + dy); if (x < 0 || y < 0 || x + T > w || y + T > h) continue; s.t.dx = s.t.dy = s.t.ox = s.t.oy = 0; s.t.bad = 0; s.t.step(grey(wg, x, y, T, T), { x: 1e9, y: 0, w: 0, h: 0 }); if (!s.t.bad && s.t.q < .6) votes.push([x - s.x + s.t.dx, y - s.y + s.t.dy]); }
    if (votes.length >= 2) { dx = median(votes.map(v => v[0])); dy = median(votes.map(v => v[1])); }
    const agree = votes.filter(v => Math.hypot(v[0] - dx, v[1] - dy) < 2).length; if (this.spots.length >= 3 ? agree < 2 : lost && this.coarse.dev >= 4) return false;
    this.at = [dx, dy];
    if (Math.hypot(dx, dy) > .15) { wg.drawImage(this.first, 0, 0); draw(wg, -dx, -dy); }
    this.add(wg.getImageData(0, 0, w, h).data); return true;
  }
  add(d) {
    const { sum, wt, peak, ref } = this, n = this.w * this.h; let moving = 0;
    for (let i = 0, a = 0, b = 0; i < n; i++, a += 3, b += 4) {
      const r = d[b], g = d[b + 1], c = d[b + 2], far = Math.abs(r - ref[b]) + Math.abs(g - ref[b + 1]) * 2 + Math.abs(c - ref[b + 2]); if (far > 110) moving++;
      if (peak) { sum[a] += r * r; sum[a + 1] += g * g; sum[a + 2] += c * c; if (r > peak[a]) peak[a] = r; if (g > peak[a + 1]) peak[a + 1] = g; if (c > peak[a + 2]) peak[a + 2] = c; }
      else { const k = far < 60 ? 1 : far > 130 ? 0 : (130 - far) / 70; wt[i] += k; sum[a] += k * r * r; sum[a + 1] += k * g * g; sum[a + 2] += k * c * c; }
    }
    this.n++; this.moved = Math.max(this.moved, moving / n);
  }
  done() {
    const { w, h, sum, wt, peak } = this, im = this.wg.createImageData(w, h), o = im.data;
    for (let i = 0, a = 0, b = 0; i < w * h; i++, a += 3, b += 4) {
      const k = 1 / (wt ? wt[i] : this.n); let r = Math.sqrt(sum[a] * k), g = Math.sqrt(sum[a + 1] * k), c = Math.sqrt(sum[a + 2] * k);
      if (peak) { // lights that swept past leave a brighter line than their average
        const p = Math.max(peak[a], peak[a + 1], peak[a + 2]), m = Math.max(r, g, c), t = p > 150 && p - m > 40 ? Math.min(1, (p - 150) / 80) * .55 : 0; r += (peak[a] - r) * t; g += (peak[a + 1] - g) * t; c += (peak[a + 2] - c) * t; }
      o[b] = r + .5; o[b + 1] = g + .5; o[b + 2] = c + .5; o[b + 3] = 255;
    }
    this.wg.putImageData(im, 0, 0); this.sum = this.wt = this.peak = this.ref = null; this.first.width = 0; return this.work;
  }
}
