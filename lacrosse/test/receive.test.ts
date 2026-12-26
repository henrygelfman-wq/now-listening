import { expect, it } from 'vitest';
import { SKILL } from '../src/config';
import { TEAMS } from '../src/data/teams';
import { Match } from '../src/sim/match';

// Control jumps to the receiver mid-pass, usually with the stick still held somewhere. That must not lose the ball.
it('a held stick does not run the receiver off a pass', () => {
  const rate = (dir: number | null) => {
    let ok = 0; const N = 24;
    for (let seed = 1; seed <= N; seed++) {
      const m = new Match({ home: TEAMS[0], away: TEAMS[1], seed, quarterLen: 600, weather: 'clear', skill: [SKILL[1], SKILL[1]] }), c = m.addCtrl(0), d = m.dir[0]; m.flow = 'play'; m.fo = null;
      for (const p of m.players) { m.setState(p, 'free', 0); if (p.team === 1) m.place(p, -d * 45, -20 + p.slot * 4); else m.place(p, p.slot < 6 ? d * (22 + p.slot * 3) : -d * 20, -16 + (p.slot % 6) * 7); }
      const a = m.bySlot(0, 3), b = m.bySlot(0, 1); m.place(a, d * 25, 8); m.place(b, d * 34, -8); m.gain(a, 'set'); c.pid = a.id; for (let i = 0; i < 20; i++) m.step();
      const L = c.input; if (dir !== null) { L.mx = Math.cos(dir); L.mz = Math.sin(dir); } L.slot = 1; L.act = 'pass';
      for (let i = 0; i < 240; i++) { m.step(); if (m.ball.holder === b.id) { ok++; break; } }
    }
    return ok / N;
  };
  expect(rate(null)).toBeGreaterThan(0.85); for (let k = 0; k < 8; k++) expect(rate((k * Math.PI) / 4), `held at ${k * 45}°`).toBeGreaterThan(0.8);
});
