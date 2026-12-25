import { describe, expect, it } from 'vitest';
import { DT, FIELD, RULES, SKILL } from '../src/config';
import { TEAMS } from '../src/data/teams';
import { Match } from '../src/sim/match';
import type { Ev, TeamIdx } from '../src/sim/types';

const mk = (o: object = {}) => new Match({ home: TEAMS[0], away: TEAMS[1], seed: 3, quarterLen: 180, weather: 'clear', skill: [SKILL[2], SKILL[2]], ...o });
/** Step until an event of kind k (and subtype s) or n ticks. Every event seen comes back too. */
const until = (m: Match, k: string, s?: string, n = 1200) => { const seen: Ev[] = []; for (let i = 0; i < n; i++) { m.step(); for (const e of m.events) { seen.push(e); if (e.k === k && (s === undefined || e.s === s)) return { e, seen }; } } return { e: null as Ev | null, seen }; };
/** Live play with the ball in the stick of this team's attackman, everyone else out of the way and nobody thinking. */
const live = (team: TeamIdx = 0, x = 25, z = 10) => {
  const m = mk(); m.flow = 'play'; m.fo = null; for (const p of m.players) m.setState(p, 'free', 0); const d = m.dir[team]; let i = 0;
  for (const p of m.players) if (p.team === team) { const s = p.slot; m.place(p, s === 9 ? -d * 38 : s < 6 ? d * (6 + i++ * 2) : -d * (10 + s), -24 + s * 2); } else { const s = p.slot; m.place(p, s === 9 ? d * 38.7 : s >= 6 ? d * (30 + s) : s < 3 ? -d * (20 + s) : d * (3 + s), 28 - s * 0.6); }
  const h = m.bySlot(team, 0); m.place(h, d * x, z); m.gain(h, 'set'); const stop = { think() {}, drive: () => ({ mx: 0, mz: 0, sprint: false, guard: false, face: null, shoot: false, aimZ: 0, aimY: 1, style: 0, act: '', target: -1, lob: false }) }; Object.assign(m.ai[0], stop); Object.assign(m.ai[1], stop); m.step(); return { m, h, d };
};

describe('field', () => { it('uses real college dimensions in yards', () => { expect([FIELD.halfL * 2, FIELD.halfW * 2, FIELD.goalX * 2, FIELD.goalHalf * 2, FIELD.goalH, FIELD.crease]).toEqual([110, 60, 80, 2, 2, 3]); }); });
describe('clocks', () => {
  it('starts an 80 second shot clock on a new possession and turns the ball over at zero', () => { const { m } = live(); expect(m.shotClock).toBeGreaterThan(79.9); m.shotClock = 0.5; const { e } = until(m, 'violation', 'shot clock', 60); expect(e?.team).toBe(0); expect(m.restart?.team).toBe(1); expect(m.poss).toBe(1); expect(m.shotClock).toBe(80); });
  it('gives 20 seconds to clear', () => { const { m, d } = live(0, -20); expect(m.crossed).toBe(false); expect(d * m.ball.x).toBeLessThan(0); m.clearT = 0.3; const { e } = until(m, 'violation', 'failed to clear', 60); expect(e?.team).toBe(0); expect(m.poss).toBe(1); });
  it('runs the game clock at one second per second', () => { const { m } = live(); const c = m.clock; for (let i = 0; i < 60; i++) m.step(); expect(c - m.clock).toBeCloseTo(1, 5); });
  it('resets to 60 when the offence recovers a saved shot, but never adds time above 60', () => { const { m, h } = live(); for (const [before, after] of [[20, 60], [70, 70]]) { m.shotClock = before; m.ball.holder = -1; m.ball.mode = 'loose'; m.ball.shot = { by: h.id, team: 0, touched: true } as never; m.gain(h, 'scoop'); expect(m.shotClock).toBe(after); } });
  it('counts a shot already in the air at the horn', () => { const { m, d } = live(0, 34, 0); m.clock = 0.05; const g = m.goalie(1); m.place(g, d * 38, 20); Object.assign(m.ball, { mode: 'shot', holder: -1, x: d * 36, y: 1, z: 0, vx: d * 30, vy: 0.5, vz: 0, shot: { by: 0, team: 0, x: d * 36, z: 0, speed: 30, assist: -1, touched: false } }); const { e } = until(m, 'goal', undefined, 60); expect(e).toBeTruthy(); expect(m.score[0]).toBe(1); expect(m.clock).toBe(0); });
});
describe('scoring', () => {
  it('a ball fully through the mouth is a goal and the next thing is a faceoff', () => { const { m, d } = live(); m.place(m.goalie(1), d * 38, 20); Object.assign(m.ball, { mode: 'loose', holder: -1, x: d * 39, y: 1, z: 0.5, vx: d * 20, vy: 0, vz: 0 }); expect(until(m, 'goal', undefined, 30).e?.team).toBe(0); expect(until(m, 'faceoffSet', undefined, 400).e).toBeTruthy(); });
  it('a ball over the bar is not', () => { const { m, d } = live(); m.place(m.goalie(1), d * 38, 20); Object.assign(m.ball, { mode: 'loose', holder: -1, x: d * 39, y: 2.4, z: 0, vx: d * 25, vy: 1, vz: 0 }); expect(until(m, 'goal', undefined, 60).e).toBeNull(); });
  it('a ball entering from behind the net is not', () => { const { m, d } = live(); m.place(m.goalie(1), d * 36, 20); Object.assign(m.ball, { mode: 'loose', holder: -1, x: d * 45, y: 0.5, z: 0, vx: -d * 18, vy: 0, vz: 0 }); expect(until(m, 'goal', undefined, 90).e).toBeNull(); });
  it('overtime ends on the first goal', () => { const { m, d } = live(); m.quarter = 5; m.place(m.goalie(1), d * 38, 20); Object.assign(m.ball, { mode: 'loose', holder: -1, x: d * 39, y: 1, z: 0, vx: d * 20, vy: 0, vz: 0 }); until(m, 'final', undefined, 400); expect(m.flow).toBe('final'); expect(m.winner).toBe(0); });
  it('four quarters level means overtime', () => { const { m } = live(); m.quarter = 4; m.clock = 0.02; until(m, 'quarterStart', undefined, 400); expect(m.quarter).toBe(5); expect(m.flow).toBe('faceoff'); });
});
describe('violations', () => {
  it('stepping out of bounds with the ball gives it away', () => { const { m, h } = live(); m.place(h, h.x, FIELD.halfW + 0.2); expect(until(m, 'out', 'stepped out', 5).e?.team).toBe(1); expect(m.poss).toBe(1); });
  it('stepping in the crease with the ball gives it away', () => { const { m, h, d } = live(); m.place(h, d * 39, 2); expect(until(m, 'violation', 'crease violation', 30).e?.team).toBe(0); });
  it('over and back', () => { const { m, h, d } = live(); for (let i = 0; i < 70; i++) m.step(); m.place(h, -d * 2, 0); expect(until(m, 'violation', 'over and back', 5).e?.team).toBe(0); });
  it('a seventh attacker over midfield is offside', () => { const { m, d } = live(); m.place(m.bySlot(0, 7), d * 5, 0); expect(until(m, 'violation', 'offside', 60).e?.team).toBe(0); });
  it('a wide shot belongs to whoever is closest to where it went out', () => { for (const near of [0, 1] as TeamIdx[]) { const { m, h, d } = live(); const p = near ? m.bySlot(1, 7) : m.bySlot(0, 1); m.place(p, d * 53.5, 12); Object.assign(m.ball, { mode: 'shot', holder: -1, x: d * 50, y: 1, z: 12.6, vx: d * 30, vy: 2, vz: 3, shot: { by: h.id, team: 0, x: d * 30, z: 0, speed: 30, assist: -1, touched: false } }); expect(until(m, 'out', undefined, 60).e?.team).toBe(near); } });
});
describe('penalties', () => {
  it('a personal foul on the defence is a flag, then a minute, then man-up', () => { const { m, h } = live(); const f = m.bySlot(1, 7); m.foul(f, h, 'slash'); expect(m.flag).toBeTruthy(); expect(m.flow).toBe('play'); const { e } = until(m, 'call', 'slash', 700); expect(e?.v).toBe(RULES.personal); expect(m.man(1)).toBe(1); expect(m.poss).toBe(0); });
  it('technical fouls are 30 seconds and run only while the clock does', () => { const { m, h } = live(); m.foul(m.bySlot(1, 7), h, 'push'); until(m, 'call', 'push', 700); const r = m.pens[0]; expect(r.total).toBe(30); const a = r.left; for (let i = 0; i < 20; i++) m.step(); expect(m.flow).toBe('dead'); expect(r.left).toBe(a); });
  it('a man-up goal lets the penalised player out', () => { const { m, h, d } = live(); m.foul(m.bySlot(1, 7), h, 'slash'); until(m, 'play', undefined, 1000); expect(m.man(1)).toBe(1); m.place(m.goalie(1), d * 38, 20); Object.assign(m.ball, { mode: 'loose', holder: -1, x: d * 39, y: 1, z: 0, vx: d * 20, vy: 0, vz: 0, lastTeam: 0, lastP: h.id }); expect(until(m, 'goal', 'manup', 30).e).toBeTruthy(); expect(m.man(1)).toBe(0); });
});
describe('faceoff', () => {
  it('moving before the whistle loses the ball', () => { const m = mk(); const c = m.addCtrl(0); for (let i = 0; i < 40; i++) m.step(); expect(m.fo?.phase).toBe('set'); m.foInput(0, 'clamp', c.pid); expect(until(m, 'whistle', 'false start', 3).seen.length + (m.poss === 1 ? 1 : 0)).toBeGreaterThan(0); expect(m.poss).toBe(1); });
  it('the counter wins far more often than it loses at equal timing', () => { let w = 0; for (let s = 0; s < 200; s++) { const m = mk({ seed: s }); while (m.fo?.phase === 'set') m.step(); const f = m.fo!; f.plan = [['clamp', 0.2], ['rake', 0.2]]; until(m, 'foWin', undefined, 90); if (f.winner === 0) w++; } expect(w).toBeGreaterThan(130); });
});
describe('possession', () => {
  it('has exactly one owner at every tick of a whole game', () => { const m = mk({ seed: 11, quarterLen: 120 }); let n = 0; while (m.flow !== 'final' && n++ < 200000) { m.step(); const b = m.ball; if (b.mode === 'held') { expect(b.holder).toBeGreaterThanOrEqual(0); if (m.flow === 'play') expect(m.poss).toBe(m.players[b.holder].team); } else expect(b.holder).toBe(-1); } expect(m.flow).toBe('final'); const T = m.tstats; expect(T[0].g + T[1].g).toBe(m.score[0] + m.score[1]); for (const t of [0, 1]) { expect(m.byQuarter[t].reduce((a, b) => a + (b || 0), 0)).toBe(m.score[t]); expect(T[t].sog).toBeLessThanOrEqual(T[t].sh); expect(T[1 - t].sv + T[1 - t].ga).toBe(T[t].sog); } });
  it('same seed, same game', () => { const run = () => { const m = mk({ seed: 21 }); for (let i = 0; i < 9000; i++) m.step(); return [m.score, m.ball.x, m.players.map(p => p.x)]; }; expect(run()).toEqual(run()); });
  it('no player ends up inside another for long', () => { const m = mk({ seed: 5 }); let bad = 0, n = 0; for (let i = 0; i < 6000; i++) { m.step(); if (m.flow !== 'play') continue; for (let a = 0; a < 20; a++) for (let b = a + 1; b < 20; b++) { const p = m.players[a], q = m.players[b]; if (p.st === 'down' || q.st === 'down' || !m.live(p) || !m.live(q)) continue; n++; if (Math.hypot(p.x - q.x, p.z - q.z) < 0.55) bad++; } } expect(bad / n).toBeLessThan(0.001); });
});
void DT;
