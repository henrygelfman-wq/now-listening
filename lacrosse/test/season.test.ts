import { describe, expect, it } from 'vitest';
import { TEAMS } from '../src/data/teams';
import { Season, WEEKS } from '../src/game/season';
describe('season', () => {
  it('gives every team eight games, five in conference, one a week', () => { const S = Season.create('ashgrove', 180, 1, 5); for (const t of TEAMS) { const G = S.s.games.filter(g => g.h === t.id || g.a === t.id); expect(G.length).toBe(WEEKS); expect(G.filter(g => g.conf).length).toBe(5); expect(new Set(G.map(g => g.week)).size).toBe(8); expect(new Set(G.map(g => (g.h === t.id ? g.a : g.h))).size).toBe(8); } });
  it('always reaches a champion with sane scores', () => { const won: Record<string, number> = {}; for (let s = 0; s < 60; s++) { const S = Season.create(TEAMS[s % 12].id, 180, 1, s); let n = 0; while (!S.s.done && n++ < 20) S.advance(); expect(S.s.done).toBe(true); expect(n).toBe(12); won[S.s.champ] = (won[S.s.champ] ?? 0) + 1; for (const g of S.s.games) { expect(g.played).toBe(true); expect(g.hs).not.toBe(g.as); } for (const g of S.s.games.filter(x => x.stage !== 'reg')) expect(g.h).not.toBe(g.a); expect(S.awards().length).toBeGreaterThan(2); const T = S.table(); expect(T.reduce((a, r) => a + r.w, 0)).toBe(T.reduce((a, r) => a + r.l, 0)); } expect(Object.keys(won).length).toBeGreaterThan(3); });
  it('player goals add up to team goals', () => { const S = Season.create('calloway', 180, 1, 9); S.advance(); for (const r of S.table()) expect(r.t.roster.reduce((a, p) => a + (S.s.stats[p.id]?.g ?? 0), 0)).toBe(r.gf); });
});
