// A season: eight weeks, two conference tournaments and a national championship weekend.
import { RNG, clamp } from '../core/math';
import { TEAMS, teamById, teamOvr, type Person, type TeamDef } from '../data/teams';
import type { Match } from '../sim/match';
import { newStat, type Stat } from '../sim/types';
import { store } from './settings';

export type Stage = 'reg' | 'csemi' | 'cfinal' | 'nsemi' | 'final';
export interface SGame { week: number; stage: Stage; h: string; a: string; hs: number; as: number; played: boolean; ot: boolean; conf: boolean; tag: string }
export interface SeasonState { v: 2; team: string; week: number; quarterLen: number; skill: number; seed: number; games: SGame[]; stats: Record<string, Stat & { gp: number }>; done: boolean; champ: string; titles: string[] }
export interface Row { t: TeamDef; w: number; l: number; cw: number; cl: number; gf: number; ga: number; streak: string }
export const WEEKS = 8;
export const STAGE_NAME: Record<Stage, string> = { reg: 'Regular season', csemi: 'Conference semifinal', cfinal: 'Conference championship', nsemi: 'National semifinal', final: 'National championship' };
const mean60 = 13;

export class Season {
  constructor(public s: SeasonState) {}
  static load(): Season | null { const s = store.get<SeasonState>('season'); return s && s.v === 2 && teamById(s.team) ? new Season(s) : null; }
  static create(team: string, quarterLen: number, skill: number, seed: number): Season {
    const rng = new RNG(seed), H = rng.shuffle(TEAMS.filter(t => t.conf === 'Harbor').map(t => t.id)), I = rng.shuffle(TEAMS.filter(t => t.conf === 'Highland').map(t => t.id)), games: SGame[] = []; const add = (week: number, x: string, y: string, conf: boolean) => { const f = rng.chance(0.5); games.push({ week, stage: 'reg', h: f ? x : y, a: f ? y : x, hs: 0, as: 0, played: false, ot: false, conf, tag: '' }); };
    const weeks = rng.shuffle([0, 1, 2, 3, 4]).map((r, i) => ({ r, w: [1, 3, 4, 6, 7][i] })), shift = rng.shuffle([0, 1, 2, 3, 4, 5]);
    for (const { r, w } of weeks) for (const L of [H, I]) { const R = [L[0], ...[0, 1, 2, 3, 4].map(i => L[1 + ((i + r) % 5)])]; for (let i = 0; i < 3; i++) add(w, R[i], R[5 - i], true); } [0, 2, 5].forEach((w, k) => { for (let i = 0; i < 6; i++) add(w, H[i], I[(i + shift[k]) % 6], false); });
    games.sort((a, b) => a.week - b.week); const s = new Season({ v: 2, team, week: 0, quarterLen, skill, seed, games, stats: {}, done: false, champ: '', titles: [] }); s.save(); return s;
  }
  save() { store.set('season', this.s); }
  drop() { store.del('season'); }
  get me() { return teamById(this.s.team); }
  weekGames(w = this.s.week) { return this.s.games.filter(g => g.week === w); }
  myGame(w = this.s.week) { return this.weekGames(w).find(g => g.h === this.s.team || g.a === this.s.team) ?? null; }
  table(conf?: string): Row[] {
    const R = new Map<string, Row>(TEAMS.filter(t => !conf || t.conf === conf).map(t => [t.id, { t, w: 0, l: 0, cw: 0, cl: 0, gf: 0, ga: 0, streak: '' }])), run = new Map<string, string[]>();
    for (const g of this.s.games) { if (!g.played) continue; for (const [id, f, a] of [[g.h, g.hs, g.as], [g.a, g.as, g.hs]] as [string, number, number][]) { const r = R.get(id); if (!r) continue; const won = f > a; if (won) r.w++; else r.l++; if (g.conf && g.stage === 'reg') { if (won) r.cw++; else r.cl++; } r.gf += f; r.ga += a; run.set(id, [...(run.get(id) ?? []), won ? 'W' : 'L']); } }
    for (const [id, L] of run) { const l = L[L.length - 1]; let n = 0; for (let i = L.length - 1; i >= 0 && L[i] === l; i--) n++; R.get(id)!.streak = l + n; }
    const pct = (w: number, l: number) => (w + l ? w / (w + l) : 0); return [...R.values()].sort((a, b) => (conf ? pct(b.cw, b.cl) - pct(a.cw, a.cl) || 0 : 0) || pct(b.w, b.l) - pct(a.w, a.l) || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf || a.t.school.localeCompare(b.t.school));
  }
  private rng(k: number) { return new RNG((this.s.seed * 7919 + k * 104729) >>> 0); }
  private st(p: Person) { return (this.s.stats[p.id] ??= { ...newStat(), gp: 0 }); }
  /** Work out a game nobody plays: scores from team strength, then hand the numbers to the players who would earn them. */
  simulate(g: SGame) {
    const H = teamById(g.h), A = teamById(g.a), R = this.rng(this.s.games.indexOf(g) + 1), scale = (this.s.quarterLen * 4) / 3600, edge = (teamOvr(H) - teamOvr(A)) * 0.021 + (g.stage === 'nsemi' || g.stage === 'final' ? 0 : 0.03), mk = (e: number) => { let n = 0; const mu = Math.max(1.4, mean60 * scale * Math.exp(e)); let p = Math.exp(-mu), c = p; const u = R.next(); while (u > c && n < 40) { n++; p *= mu / n; c += p; } return n; };
    g.hs = mk(edge); g.as = mk(-edge); g.ot = false; if (g.hs === g.as) { g.ot = true; if (R.chance(0.5 + edge * 1.5)) g.hs++; else g.as++; } g.played = true; this.credit(H, g.hs, g.as, R, scale); this.credit(A, g.as, g.hs, R, scale);
  }
  private credit(t: TeamDef, gf: number, ga: number, R: RNG, k: number) {
    const F = t.roster.filter(p => p.pos === 'A' || p.pos === 'M'), pick = (w: (p: Person) => number, L = F) => { const W = L.map(w); let u = R.next() * W.reduce((a, b) => a + b, 0); for (let i = 0; i < L.length; i++) if ((u -= W[i]) <= 0) return L[i]; return L[0]; };
    for (const p of t.roster) this.st(p).gp++; for (let i = 0; i < gf; i++) { const s = pick(p => Math.pow(p.ovr / 80, 6) * (p.pos === 'A' ? 2 : 0.8) * (0.5 + p.t.shoot)); this.st(s).g++; this.st(s).sh++; this.st(s).sog++; if (R.chance(0.58)) { const a = pick(p => (p === s ? 0 : Math.pow(p.r.pass / 80, 5) * (0.4 + p.t.feed) * (p.pos === 'A' ? 1.8 : 0.8))); this.st(a).a++; } }
    const sh = Math.round(gf * R.range(1.4, 2.4) + 1); for (let i = 0; i < sh; i++) { const s = this.st(pick(p => 0.4 + p.t.shoot)); s.sh++; if (R.chance(0.4)) s.sog++; } const G = t.roster.find(p => p.pos === 'G')!, g = this.st(G); g.ga += ga; g.sv += Math.max(0, Math.round((ga + 1) * R.range(0.7, 1.3) * (G.r.goalie / 80))); const n = Math.round(34 * k) + 1; for (let i = 0; i < n; i++) { const p = this.st(pick(q => Math.pow(q.r.ground / 80, 4) * (q.pos === 'G' ? 0.4 : 1), t.roster)); p.gb++; } for (let i = 0; i < Math.max(1, Math.round(8 * k)); i++) this.st(pick(q => (q.pos === 'D' || q.pos === 'LSM' ? 4 : 0.6) * Math.pow(q.r.check / 80, 4), t.roster)).ct++; const fo = t.roster.find(p => p.pos === 'FO')!, w = Math.round((gf + ga + 4) * clamp(0.5 + (fo.r.faceoff - 80) * 0.012 + R.range(-0.12, 0.12), 0.15, 0.85)); this.st(fo).fow += w; this.st(fo).fol += gf + ga + 4 - w;
  }
  /** Record the game the player just finished. */
  report(g: SGame, m: Match) { g.hs = m.score[0]; g.as = m.score[1]; if (g.hs === g.as) g.hs++; g.ot = m.quarter > 4; g.played = true; for (const t of m.teams) for (const p of t.roster) { const s = m.stats.get(p.id); if (!s) continue; const d = this.st(p); d.gp++; for (const k in s) (d as unknown as Record<string, number>)[k] += (s as unknown as Record<string, number>)[k]; } }
  /** Finish every other game this week, then set up whatever comes next. */
  advance() {
    const S = this.s; for (const g of this.weekGames()) if (!g.played) this.simulate(g); const W = this.weekGames(), win = (g: SGame) => (g.hs > g.as ? g.h : g.a), stage = W[0]?.stage ?? 'reg'; const nx = S.week + 1, add = (st: Stage, h: string, a: string, tag: string) => S.games.push({ week: nx, stage: st, h, a, hs: 0, as: 0, played: false, ot: false, conf: st === 'csemi' || st === 'cfinal', tag });
    if (stage === 'reg' && nx >= WEEKS) for (const c of ['Harbor', 'Highland']) { const T = this.table(c).map(r => r.t.id); add('csemi', T[0], T[3], c); add('csemi', T[1], T[2], c); }
    else if (stage === 'csemi') for (const c of ['Harbor', 'Highland']) { const [x, y] = W.filter(g => g.tag === c).map(win), o = this.table(c).map(r => r.t.id); add('cfinal', o.indexOf(x) < o.indexOf(y) ? x : y, o.indexOf(x) < o.indexOf(y) ? y : x, c); }
    else if (stage === 'cfinal') { const ch = W.map(win); for (const g of W) if (win(g) === S.team) S.titles.push(`${g.tag} Conference champions`); const rest = this.table().map(r => r.t.id).filter(t => !ch.includes(t)).slice(0, 2), all = this.table().map(r => r.t.id).filter(t => ch.includes(t) || rest.includes(t)); add('nsemi', all[0], all[3], ''); add('nsemi', all[1], all[2], ''); }
    else if (stage === 'nsemi') { const [x, y] = W.map(win); add('final', x, y, ''); } else if (stage === 'final') { S.champ = win(W[0]); if (S.champ === S.team) S.titles.push('National champions'); S.done = true; }
    if (!S.done) S.week = nx; this.save();
  }
  /** Is there still a game ahead for this team? */
  alive() { return !this.s.done && (!!this.myGame() || (this.weekGames()[0]?.stage === 'cfinal' && this.table().slice(0, 3).some(r => r.t.id === this.s.team))); }
  leaders(k: (s: Stat & { gp: number }, p: Person) => number, pos?: (p: Person) => boolean, n = 5) { const L: { p: Person; t: TeamDef; v: number; s: Stat & { gp: number } }[] = []; for (const t of TEAMS) for (const p of t.roster) { const s = this.s.stats[p.id]; if (!s || !s.gp || (pos && !pos(p))) continue; L.push({ p, t, s, v: k(s, p) }); } return L.sort((a, b) => b.v - a.v).slice(0, n); }
  awards() { const bonus = (t: TeamDef) => { const r = this.table().findIndex(q => q.t === t); return (12 - r) * 0.12; }; const one = (name: string, k: (s: Stat & { gp: number }, p: Person) => number, pos: (p: Person) => boolean, line: (s: Stat & { gp: number }) => string) => { const L = this.leaders(k, pos, 8).sort((a, b) => b.v + bonus(b.t) - a.v - bonus(a.t))[0]; return L ? { name, ...L, line: line(L.s) } : null; }; return [one('Player of the year', s => s.g + s.a, () => true, s => `${s.g} goals, ${s.a} assists`), one('Goalie of the year', s => (s.sv / Math.max(1, s.sv + s.ga)) * 30, p => p.pos === 'G', s => `${((100 * s.sv) / Math.max(1, s.sv + s.ga)).toFixed(0)}% saves, ${s.sv} in all`), one('Defender of the year', s => s.ct * 1.6 + s.gb * 0.5, p => p.pos === 'D' || p.pos === 'LSM', s => `${s.ct} caused turnovers, ${s.gb} ground balls`), one('Faceoff specialist', s => (s.fow / Math.max(1, s.fow + s.fol)) * 30, p => p.pos === 'FO', s => `${s.fow} of ${s.fow + s.fol} won`)].filter(x => !!x); }
}
