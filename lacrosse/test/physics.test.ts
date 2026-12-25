import { describe, expect, it } from 'vitest';
import { DT, FIELD, PHYS, SKILL } from '../src/config';
import { TEAMS } from '../src/data/teams';
import { flightTime, flyStep, launch, launchBounce } from '../src/sim/physics';
import { Match } from '../src/sim/match';
const V = (x: number, y: number, z: number, vx: number, vy: number, vz: number) => ({ x, y, z, vx, vy, vz });
describe('ball', () => {
  it('reaches the point it was aimed at', () => { for (const [d, v] of [[8, 38], [14, 30], [25, 25]]) { const l = launch(0, 2, 0, d, 1, 0.6, v), b = V(0, 2, 0, ...l); while (b.x < d) flyStep(b, 1, 1); expect(Math.abs(b.y - 1)).toBeLessThan(0.15); expect(Math.abs(b.z - 0.6)).toBeLessThan(0.1); } });
  it('flight time matches the simulated flight', () => { const b = V(0, 5, 0, 30, 0, 0); let t = 0; while (b.x < 20) { flyStep(b, 1, 1); t += DT; } expect(Math.abs(t - flightTime(20, 30))).toBeLessThan(0.05); });
  it('bounces lose energy and the ball comes to rest', () => { const b = V(0, 3, 0, 4, 0, 0); let peak = 0, bounced = 0; for (let i = 0; i < 60 * 20; i++) { if (flyStep(b, 1, 1) > 0.5) bounced++; if (bounced === 1) peak = Math.max(peak, b.y); } expect(bounced).toBeGreaterThan(1); expect(peak).toBeLessThan(3 * PHYS.bounce); expect(Math.hypot(b.vx, b.vz)).toBeLessThan(0.05); expect(b.y).toBeCloseTo(PHYS.ballR, 2); });
  it('a bounce shot skips in short of the line and stays under the bar', () => { const l = launchBounce(0, 2.1, 0, 10, 0.5, 2.5, 35), b = V(0, 2.1, 0, ...l); let hit = 0; while (b.x < 10) if (flyStep(b, 1, 1)) hit ||= b.x; expect(hit).toBeGreaterThan(5); expect(hit).toBeLessThan(10); expect(b.y).toBeLessThan(FIELD.goalH); });
  it('comes back off the post on the side it was hit', () => {
    for (const dz of [-0.05, 0.05]) { const m = new Match({ home: TEAMS[0], away: TEAMS[1], seed: 1, quarterLen: 180, weather: 'clear', skill: [SKILL[2], SKILL[2]] }); m.flow = 'play'; m.fo = null; for (const p of m.players) m.place(p, 0, -28 + p.id); const s = m.dir[0]; Object.assign(m.ball, { mode: 'shot', holder: -1, x: s * 38, y: 1, z: 1 + dz, vx: s * 35, vy: 0, vz: 0, shot: { by: 0, team: 0, x: 0, z: 0, speed: 35, assist: -1, touched: false } }); let pipe = 0; for (let i = 0; i < 6 && !pipe; i++) { m.step(); if (m.events.some(e => e.k === 'pipe')) pipe = 1; } expect(pipe).toBe(1); expect(Math.sign(m.ball.vz)).toBe(Math.sign(dz)); }
  });
});
