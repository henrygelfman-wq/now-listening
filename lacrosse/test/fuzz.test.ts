import { expect, it } from 'vitest';
import { SKILL } from '../src/config';
import { TEAMS } from '../src/data/teams';
import { Match } from '../src/sim/match';
import type { Act } from '../src/sim/types';

// A person mashing every control at random must never break the match or produce a number that is not a number.
it('survives random input on both sides', () => {
  const ACTS: Act[] = ['', '', '', '', 'pass', 'dodge', 'fake', 'hands', 'poke', 'slap', 'body', 'lift', 'scoop'];
  for (let seed = 1; seed <= 4; seed++) {
    const m = new Match({ home: TEAMS[seed], away: TEAMS[seed + 7], seed, quarterLen: 120, weather: 'clear', skill: [SKILL[1], SKILL[1]] }), r = m.rng;
    const cs = [m.addCtrl(0), m.addCtrl(1)];
    for (let i = 0; i < 60 * 240 && m.flow !== 'final'; i++) {
      if (i % 7 === 0) for (const c of cs) { const I = c.input, a = r.next() * 7, go = r.next() < 0.85 ? 1 : 0; I.mx = Math.cos(a) * go; I.mz = Math.sin(a) * go; I.sprint = r.next() < 0.5; I.guard = r.next() < 0.3; I.shoot = r.next() < 0.35; I.style = Math.floor(r.next() * 3) as 0; I.act = ACTS[Math.floor(r.next() * ACTS.length)]; I.lob = r.next() < 0.3; I.aimZ = r.next() * 2 - 1; I.aimY = r.next() * 2 - 0.6; I.aim = r.next() < 0.5 ? null : a; I.slot = r.next() < 0.2 ? Math.floor(r.next() * 10) : -1; I.pick = r.next() < 0.05; I.slide = r.next() < 0.05; I.switchP = r.next() < 0.1; I.fo = r.next() < 0.3 ? (['clamp', 'rake', 'jump'] as const)[Math.floor(r.next() * 3)] : I.fo; }
      m.step();
      if (![m.ball.x, m.ball.y, m.ball.z, m.ball.vx, m.clock].every(Number.isFinite)) throw new Error(`bad ball at ${i} seed ${seed}`);
      for (const p of m.players) if (![p.x, p.z, p.vx, p.vz, p.face].every(Number.isFinite)) throw new Error(`bad player ${p.id} ${p.st}/${p.sub} at ${i} seed ${seed}`);
      for (const e of m.events) if (e.v !== undefined && !Number.isFinite(e.v)) throw new Error(`bad event ${e.k} at ${i} seed ${seed}`);
    }
  }
  expect(true).toBe(true);
}, 60000);
