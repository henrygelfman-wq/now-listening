// Rival riders: who they are, and the brain that presses the same buttons you do.
import { clamp, PI } from './util.js';

// look = [top, pants, headwear, lens] as indexes into the wardrobe; board likewise
export const RIVALS = [
  { id: 'moss', name: 'Moss', bio: 'Rides slow, never falls', look: [15, 4, 3, 2], board: 7, line: -4 },
  { id: 'juno', name: 'Juno', bio: 'Rails before breakfast', look: [12, 0, 7, 3], board: 6, line: 4 },
  { id: 'tavi', name: 'Tavi', bio: 'Straight lines only', look: [10, 6, 5, 1], board: 21, line: 0 },
  { id: 'okapi', name: 'Okapi', bio: 'Pipe kid, big hair', look: [11, 12, 9, 4], board: 5, line: -5 },
  { id: 'fern', name: 'Fern', bio: 'Knows every cliff out here', look: [9, 11, 8, 2], board: 22, line: 5 },
  { id: 'dutch', name: 'Dutch', bio: 'Went pro, came back', look: [13, 7, 4, 0], board: 11, line: 0 },
];
const HOME = { kestrel: 0, switchyard: 1, blackfir: 4, nightshift: 3, skyhook: 5, slush: 1, moon: 4, backstreet: 2, cinder: 5, daily: 3 };
export const duelist = def => RIVALS[HOME[def.id] ?? 0], racers = def => { const h = HOME[def.id] ?? 0; return [1, 2, 3].map(i => RIVALS[(h + i) % 6]); };
export const HEATS = [{ name: 'Heat 1', skill: 0.3 }, { name: 'Heat 2', skill: 0.6 }, { name: 'Final', skill: 0.92 }];

export class Brain {
  constructor(sim, o) { this.s = sim; this.skill = o.skill; this.race = o.race; this.line = o.line || 0; this.plan = null; this.dir = 1; this.rail = null; }
  think() {
    const s = this.s, c = s.c, I = s.input, S = s.s, k = this.skill, L = c.def; I.x = I.y = I.gx = I.gy = 0; I.hold = I.sty = I.sig = false; if (s.done) return;
    if (s.mode === 'ground') {
      this.plan = null; this.rail = null;
      if (L.pipe && c.inPipe(S)) { const x = s.p.x; if (Math.abs(x) < 4) this.dir = Math.sign(s.v.x) || 1; if (Math.abs(x) < 5.5) I.x = clamp((0.71 * this.dir - s.d.x * s.sw) * 3, -1, 1); I.hold = Math.abs(x) < 9.4 && Math.abs(x) > 4; return; }
      let tu = c.path(S + 12) + (L.powder && !L.open && !L.avalanche ? 0 : clamp(this.line, 1.5 - L.half, L.half - 1.5)); const near = (l, key, d) => l.reduce((m, o) => { const g = o[key] - S; return g > 0 && g < d && (!m || Math.abs(o.u - this.line) + g * 0.2 < Math.abs(m.u - this.line) + (m[key] - S) * 0.2) ? o : m; }, null);
      const j = near(c.jumps, 's', 70), r = near(c.rails, 's0', 45); if (j && (!this.race || Math.abs(j.u - this.line) < 6)) tu = j.u + clamp(this.line * 0.35, -j.w * 0.28, j.w * 0.28); if (r && !(j && j.s < r.s0) && !this.race) tu = r.u;
      const x = s.p.x - c.cx(S), h = s.d.x * s.sw / Math.max(0.2, -s.d.z * s.sw); I.x = clamp(((tu - x) * 0.06 + s.cxd(S) - h) * 2.5, -1, 1);
      const lip = j && j.s - S; if (j && lip < 13) I.hold = lip > (k > 0.5 ? 1.7 : 3.4); if (this.race && !(j && lip < 24) && Math.abs(I.x) < 0.5) I.y = 1;
    } else if (s.mode === 'air') {
      if (!this.plan) { const T = s.tland, R = Math.random, n = Math.floor((T - 0.35) * (this.race ? 0.8 : 1 + k * 2.1)); this.plan = { dx: R() < 0.5 ? 1 : -1, dy: R() < 0.5 ? 1 : -1, sp: Math.max(0, n - (R() < 0.4 ? 1 : 0)), fl: !this.race && T > 1.25 && R() < k * 0.75 ? (T > 2.3 && k > 0.8 ? 2 : 1) : 0, g: R() * 8 | 0, sty: R() < k * 0.6 }; }
      const p = this.plan; if (s.airT < 0.05) return; if (Math.abs(s.spinT) < p.sp) I.x = p.dx; if (Math.abs(s.flipT) < p.fl) I.y = p.dy;
      if (s.airT > 0.25 && s.tland > 0.45 && !this.race) { I[p.sty ? 'sty' : 'hold'] = true; I.gx = Math.sin(p.g * PI / 4); I.gy = Math.cos(p.g * PI / 4); }
    } else if (s.mode === 'rail') { this.rail ||= { x: Math.random() < 0.3 + k * 0.6 ? (Math.random() < 0.5 ? 1 : -1) : 0, y: Math.random() < k * 0.5 ? (Math.random() < 0.5 ? 0.8 : -0.8) : 0 }; if (s.railT > 0.15) { I.x = this.rail.x; I.y = this.rail.x ? this.rail.y : 0; } }
  }
}
