// Team and player AI. Each team thinks ten times a second, then steers every tick
// through the same Cmd a person uses. Difficulty changes delay and judgement only.
import { AI, CHECK, DODGE, DT, FIELD, GROUND, RULES, SHOT, type Skill } from '../config';
import { clamp, clamp01, dist, heading, hyp, lerp, segDist, wrap } from '../core/math';
import type { Match } from './match';
import { n01 } from './match';
import { newCmd, type Act, type Cmd, type Player, type ShotStyle, type TeamIdx } from './types';

export type Phase = 'faceoff' | 'settled' | 'fastbreak' | 'clear' | 'manup' | 'defend' | 'mandown' | 'ride' | 'recover' | 'idle';
interface Spot { gx: number; v: number }
const S = (gx: number, v: number): Spot => ({ gx, v });
/** Formations as distance in front of the goal line and width, for the team attacking it. */
export const FORMS: Record<string, Spot[]> = {
  '231': [S(-5.5, 0), S(4.2, -1), S(6.5, 13), S(15, -7), S(15, 7.5), S(6.5, -13)],
  '141': [S(-5.5, 0), S(4, -2.8), S(5.2, 3), S(16.5, 0), S(9, 13.5), S(9, -13.5)],
  '222': [S(-4, -9), S(-4, 9), S(4.5, 2.5), S(15.5, -8), S(15.5, 8), S(6, -3)],
  up: [S(2.5, -9.5), S(4.6, 0), S(2.5, 9.5), S(13, -10.5), S(14.5, 0), S(13, 10.5)],
};
const ZONE: Spot[] = [S(11, 0), S(8.5, -7), S(8.5, 7), S(3.2, -5.5), S(4, 0), S(3.2, 5.5)];
const CLEAR: Spot[] = [S(16, -15), S(11, 3), S(16, 15), S(44, 3), S(56, -23), S(56, 23), S(78, -19), S(70, -5), S(78, 19)];

interface Intent { x: number; z: number; sprint: boolean; mode: string; guard: boolean; face: number | null; hold: boolean; k: number }
interface Brain {
  dec: number; mode: '' | 'hold' | 'drive' | 'shoot' | 'back'; modeT: number; side: number; shootT: number; aimZ: number; aimY: number; style: ShotStyle;
  act: Act; target: number; lob: boolean; dodge: number; task: '' | 'cut' | 'pick' | 'roll' | 'sub'; taskT: number; tx: number; tz: number; ox: number; oz: number; oT: number; stuck: number; lx: number; lz: number; wob: number; quick: boolean; since: number;
}
const newBrain = (): Brain => ({ dec: 0, mode: '', modeT: 0, side: 1, shootT: 0, aimZ: 0, aimY: 1, style: 0, act: '', target: -1, lob: false, dodge: 0, task: '', taskT: 0, tx: 0, tz: 0, ox: 0, oz: 0, oT: 0, stuck: 0, lx: 0, lz: 0, wob: 0, quick: false, since: 0 });

/** Honest estimate of how likely a shot from here is to score, using only what a player could see. */
export function xgAt(m: Match, p: Player, x: number, z: number, look = true): number {
  const gx = m.goalX(p.team), front = Math.abs(gx) - Math.abs(x) * Math.sign(x * gx || 1), d = Math.max(1, hyp(gx - x, z)); if (front < 0.4) return 0.01;
  const cos = front / d; let q = 0.72 * Math.exp(-Math.max(0, d - 3.2) / 9.5) * (0.12 + 0.88 * Math.pow(cos, 1.15)); q *= 0.72 + 0.5 * n01(p.person.r.shotAcc) * 0.6 + 0.14 * n01(p.person.r.shotPow);
  if (!look) return clamp(q, 0.005, 0.9);
  const g = m.goalie(1 - p.team); let block = 1, pr = 0;
  for (let i = (1 - p.team) * 10, e = i + 10; i < e; i++) {
    const o = m.players[i]; if (!m.live(o) || o.slot === 9 || o.st === 'down') continue; const dd = hyp(o.x - x, o.z - z); if (dd < 3) pr += clamp01(1 - (dd - 0.9) / 2.1);
    const [s, t] = segDist(o.x, o.z, x, z, gx, 0); if (t > 0.08 && s < 0.9) block *= s < 0.45 ? 0.55 : 0.8;
  }
  q *= block * (1 - 0.42 * Math.min(1.2, pr));
  if (m.live(g)) { // goalie caught on the wrong side
    const a = Math.abs(wrap(heading(x - gx, z) - heading(g.x - gx, g.z))); q *= 1 + clamp01((a - 0.25) / 0.9) * 0.75;
  } else q = Math.max(q, 0.85 * block);
  return clamp(q, 0.005, 0.93);
}

export class TeamAI {
  m: Match; t: TeamIdx; phase: Phase = 'idle'; it: Intent[]; br: Brain[]; cmd: Cmd[]; sk: Skill;
  mark: number[] = new Array(10).fill(-1);       // by player index: the opponent he has
  spots: number[] = [0, 1, 2, 3, 4, 5];          // spot index by slot
  form = '231'; n = 0; chase: number[] = []; seen = -1; seenNext = -1; seenT = 0; slideT = 0; slideLock = 0; lastCut = 0; lastPick = 0; remark = true; zone = false; lastPhase: Phase = 'idle';
  slider = -1; forceSlide = 0; pickFor = -1; lastDrive = 0; subT = 0; note = '';

  constructor(m: Match, t: TeamIdx) { this.m = m; this.t = t; this.sk = m.opts.skill[t]; this.it = Array.from({ length: 10 }, () => ({ x: 0, z: 0, sprint: false, mode: '', guard: false, face: null, hold: false, k: 1 })); this.br = Array.from({ length: 10 }, newBrain); this.cmd = Array.from({ length: 10 }, newCmd); }
  reset() { for (let i = 0; i < 10; i++) { Object.assign(this.br[i], newBrain()); const p = this.m.players[this.t * 10 + i]; Object.assign(this.it[i], { x: p.x, z: p.z, sprint: false, mode: 'reset', guard: false, face: null, hold: false, k: 1 }); } this.remark = true; this.chase.length = 0; this.slideT = this.slideLock = 0; this.seen = -1; this.lastDrive = this.lastCut = this.m.time; }

  // ---- helpers ------------------------------------------------------------
  private ps(): Player[] { return this.m.players.slice(this.t * 10, this.t * 10 + 10); }
  private opp(): Player[] { const o = (1 - this.t) * 10; return this.m.players.slice(o, o + 10); }
  private i(p: Player) { return p.id - this.t * 10; }
  /** Spot in front of the goal we attack (att) or defend, to world. */
  private w(s: Spot, att = true): [number, number] { const d = this.m.dir[this.t] * (att ? 1 : -1); return [d * (FIELD.goalX - s.gx), s.v * d]; }
  private set(p: Player, x: number, z: number, mode: string, sprint = false, k = 1, guard = false, face: number | null = null) { const t = this.it[this.i(p)]; t.x = clamp(x, -FIELD.halfL + 1, FIELD.halfL - 1); t.z = clamp(z, -FIELD.halfW + 1, FIELD.halfW - 1); t.mode = mode; t.sprint = sprint; t.k = k; t.guard = guard; t.face = face; }
  private human(p: Player) { return this.m.ctrls.some(c => c.pid === p.id); }

  callPick(pid: number) { this.pickFor = pid; }
  callSlide() { this.forceSlide = 1.2; }

  // ---- plan ---------------------------------------------------------------
  think() {
    if (this.n++ % (AI.thinkEvery / 2) !== 0) return; const m = this.m, b = m.ball, dt = AI.thinkEvery * DT; if (m.practice && !m.ai) return;
    // The team only knows about a new ball carrier after its reaction time.
    const now = b.holder >= 0 ? b.holder : b.mode === 'pass' ? b.to : -1; if (now !== this.seenNext) { this.seenNext = now; this.seenT = this.sk.react * 0.75; } this.seenT -= dt; if (this.seenT <= 0) this.seen = this.seenNext;
    this.slideLock = Math.max(0, this.slideLock - dt); this.forceSlide = Math.max(0, this.forceSlide - dt);
    for (const br of this.br) { br.taskT -= dt; br.modeT += dt; br.since += dt; if (br.task && br.taskT <= 0) br.task = ''; }
    const u = m.dir[this.t] * b.x, us = m.poss === this.t, them = m.poss === 1 - this.t;
    if (m.flow === 'faceoff') this.phase = 'faceoff'; else if (m.flow === 'goal' || m.flow === 'final' || m.flow === 'break') this.phase = 'idle';
    else if (us) { const up = m.man(1 - this.t) > m.man(this.t); if (!m.crossed || u < -0.5) this.phase = 'clear'; else if (up && u > 8) this.phase = 'manup'; else if (this.numbers() && m.possT < 14) this.phase = 'fastbreak'; else this.phase = 'settled'; }
    else if (them) { if (u > 1) this.phase = 'ride'; else if (m.man(this.t) > m.man(1 - this.t)) this.phase = 'mandown'; else this.phase = 'defend'; }
    else this.phase = 'recover';
    if (this.phase !== this.lastPhase) { this.lastPhase = this.phase; this.remark = true; for (const br of this.br) { if (br.task !== 'sub') br.task = ''; if (br.mode !== 'shoot') br.mode = ''; } if (this.phase === 'settled') { this.pickForm(); this.lastDrive = m.time - 2; } if (this.phase === 'defend') this.zone = !m.practice && m.rng.chance(m.teams[this.t].style.zone); }
    switch (this.phase) {
      case 'faceoff': this.planFaceoff(); break; case 'idle': this.planIdle(); break;
      case 'settled': case 'fastbreak': case 'manup': this.planOffense(); break;
      case 'clear': this.planClear(); break; case 'ride': this.planRide(); break; default: this.planDefense();
    }
    this.planGoalie(); if (b.mode === 'loose' && (m.flow === 'play')) this.planLoose(); else this.chase.length = 0;
    if (b.mode === 'pass' && b.to >= 0 && m.players[b.to].team === this.t) { const q = m.players[b.to]; this.set(q, b.cx, b.cz, 'receive', true); }
    if (m.flow === 'dead' && m.restart) this.planDead();
    this.planSubs(dt);
  }
  private pickForm() { const s = this.m.teams[this.t].style; this.form = this.m.rng.chance(0.72) ? s.form : this.m.rng.pick(['231', '141', '222']); this.spots = [0, 1, 2, 3, 4, 5]; }
  /** Do we have more attackers near the goal than they have defenders back? */
  private numbers(): boolean { const m = this.m, d = m.dir[this.t]; let a = 0, o = 0; const bx = d * m.ball.x; for (const p of m.players) { if (!m.live(p) || p.slot === 9) continue; const u = d * p.x; if (p.team === this.t) { if (u > Math.min(bx - 3, 20)) a++; } else if (u > Math.min(bx - 1, 22)) o++; } return a > o && o < 6; }

  private planIdle() { for (const p of this.ps()) { const t = this.it[this.i(p)]; t.mode = 'idle'; t.sprint = false; t.k = 0.4; t.x = p.x; t.z = p.z; if (this.m.flow === 'goal' && p.st === 'celebrate') { const s = this.m.players[this.m.ball.lastP]; if (s && s.team === p.team) { t.x = s === p ? p.x - this.m.dir[this.t] * 5 : s.x; t.z = s === p ? p.z * 0.7 : s.z; } } } }
  private planFaceoff() {
    const m = this.m, f = m.fo, d = m.dir[this.t]; const go = f && f.phase !== 'set';
    for (const p of this.ps()) { if (!m.live(p) || p.st === 'faceoff') continue; if (go && p.slot >= 3 && p.slot <= 5) { const s = Math.sign(p.z) || 1; const def = p.slot === 5; this.set(p, -d * (def ? 3.4 : 1.2), s * (def ? 3 : 2.2), 'wing', true); } else this.set(p, p.x, p.z, 'hold', false, 1, false, heading(-p.x, -p.z)); }
  }
  private planDead() {
    const m = this.m, r = m.restart!; for (const p of this.ps()) { if (p.id === r.taker) { this.set(p, r.x, r.z, 'restart', true); continue; } if (this.t === r.team) continue; const t = this.it[this.i(p)], dx = t.x - r.x, dz = t.z - r.z, d = hyp(dx, dz), R = RULES.restartGap + 0.6; if (d < R && p.slot !== 9) { const gx = -m.goalX(this.t), a = d > 0.5 ? heading(dx, dz) : heading(gx - r.x, -r.z); t.x = r.x + Math.cos(a) * R; t.z = r.z + Math.sin(a) * R; } }
  }

  private planSubs(dt: number) {
    const m = this.m; if (m.practice || m.opts.active || m.flow !== 'play') { return; } this.subT -= dt; if (this.subT > 0) return; this.subT = 0.5;
    const us = m.poss === this.t, R = m.teams[this.t].roster, d = m.dir[this.t], u = d * m.ball.x; const on = m.players.filter(p => p.team === this.t).map(p => p.person);
    for (const p of this.ps()) { // cancel subs that no longer make sense
      const br = this.br[this.i(p)]; if (br.task === 'sub' && (!p.want || m.ball.holder === p.id || (!us && u < -4))) { br.task = ''; p.want = null; } }
    if (this.br.some(b => b.task === 'sub')) return;
    const fresh = () => R.filter(x => x.pos === 'M' && !on.includes(x)).sort((a, b) => (m.bench.get(b.id)! * 25 + b.ovr) - (m.bench.get(a.id)! * 25 + a.ovr))[0];
    for (const s of [3, 5, 4]) {
      const p = m.bySlot(this.t, s); if (!m.live(p) || this.human(p) || m.ball.holder === p.id || dist(p, m.ball) < 9) continue; const pos = p.person.pos; let w = null;
      if (us && m.crossed && m.possT > 1.5 && pos !== 'M') w = fresh(); else if (!us && u > 14 && s === 5 && pos === 'M') { const l = R.find(x => x.pos === 'LSM')!; if (!on.includes(l)) w = l; } else if (!us && u > 14 && pos === 'FO') w = fresh();
      else if (us && m.crossed && pos === 'M' && p.stamina < 0.3 && m.possT > 3) { const f = fresh(); if (f && m.bench.get(f.id)! > 0.7) w = f; }
      if (w && Math.abs(p.x) < 38) { p.want = w; const br = this.br[this.i(p)]; br.task = 'sub'; br.taskT = 9; return; }
    }
  }

  // ---- loose balls ---------------------------------------------------------
  private eta(p: Player): [number, number, number] {
    const b = this.m.ball, v = this.m.topSpeed(p, true, false) * 0.92; let x = b.x, z = b.z, t = 0; for (let k = 0; k < 4; k++) { const f = Math.min(t, 1.1); x = b.x + b.vx * f * 0.72; z = b.z + b.vz * f * 0.72; t = Math.max(0, hyp(x - p.x, z - p.z) - 0.6) / v; } return [t + (p.st === 'down' ? 0.9 : p.st === 'stumble' ? 0.4 : 0), clamp(x, -FIELD.halfL, FIELD.halfL), clamp(z, -FIELD.halfW, FIELD.halfW)];
  }
  private planLoose() {
    const m = this.m, b = m.ball, d = m.dir[this.t], u = d * b.x; const c: [number, Player, number, number][] = [];
    for (const p of this.ps()) { if (!m.live(p) || (p.slot === 9 && hyp(b.x + d * FIELD.goalX, b.z) > 6)) continue; if (p.slot < 3 && u < -1.5) continue; if (p.slot >= 6 && p.slot < 9 && u > 1.5) continue; const [t, x, z] = this.eta(p); c.push([t + (this.chase[0] === p.id ? -0.25 : 0), p, x, z]); }
    c.sort((a, e) => a[0] - e[0]); this.chase = c.slice(0, 2).map(e => e[1].id); if (!c.length) return;
    const [, p, x, z] = c[0]; this.br[this.i(p)].task = ''; this.set(p, x, z, 'groundball', true, 1.3);
    if (c[1] && c[1][0] < 2.6) { // the second man in screens off the nearest opponent instead of piling on
      const q = c[1][1]; const [o] = m.nearestOpp({ x: b.x, z: b.z, team: this.t }); const ox = o && dist(o, b) < 7 ? (o.x + b.x) / 2 : b.x - d * 2.5, oz = o && dist(o, b) < 7 ? (o.z + b.z) / 2 : b.z; this.set(q, ox, oz, 'support', true, 1, o ? dist(q, o) < 2 : false);
    }
  }

  // ---- goalie --------------------------------------------------------------
  private planGoalie() {
    const m = this.m, g = m.goalie(this.t); if (!m.live(g)) return; const b = m.ball, d = -m.dir[this.t], gx = d * FIELD.goalX; if (b.holder === g.id) return; // d points at his own goal
    let bx = b.x, bz = b.z; if (b.mode === 'pass') { const k = clamp01((b.t - this.sk.react * 0.4) / 0.2); bx = lerp(m.players[b.from].x, lerp(b.x, b.cx, 0.6), k); bz = lerp(m.players[b.from].z, lerp(b.z, b.cz, 0.6), k); }
    const out = d * (gx - bx), far = hyp(gx - bx, bz); let a = heading(bx - gx, bz); let arc = 1.25 + clamp((far - 8) / 40, 0, 0.6);
    if (far > 45) arc = 3;
    if (out < 0.8) { const s = Math.sign(bz) || 1; this.set(g, gx - d * 0.75, s * clamp(Math.abs(bz) * 0.25, 0.1, 0.72), 'goalie', false, 0.85, false, heading(bx - g.x, bz - g.z)); return; }
    const x = gx + Math.cos(a) * arc, z = Math.sin(a) * arc * 0.92; this.set(g, d * (gx - x) < 0.4 ? gx - d * 0.4 : x, z, 'goalie', false, 0.9, false, heading(bx - g.x, bz - g.z));
  }

  // ---- offense -------------------------------------------------------------
  private planOffense() {
    const m = this.m, b = m.ball, d = m.dir[this.t], P = this.ps(), style = m.teams[this.t].style; const h = b.holder >= 0 && m.players[b.holder].team === this.t ? m.players[b.holder] : b.mode === 'pass' && b.to >= 0 && m.players[b.to].team === this.t ? m.players[b.to] : null;
    const six: Player[] = P.filter(p => p.slot < 6 && m.live(p)); const over = P.filter(p => p.slot >= 6 && p.slot < 9 && m.live(p) && d * p.x > -0.5 && (p === h || d * p.x > 0.5));
    // If a pole carried it over, a midfielder stays home until he gets off.
    let stay: Player | null = null; if (over.length) { const mids = six.filter(p => p.slot >= 3 && p !== h).sort((a, c) => d * a.x - d * c.x); stay = mids[0] ?? null; }
    for (const p of P) { if (p.slot < 6 || p.slot === 9 || !m.live(p)) continue; if (p === h) continue; const v = [-11, 0, 11][p.slot - 6]; this.set(p, d * -4.5, v * d, 'stayhome', over.includes(p), over.includes(p) ? 1 : 0.7); }
    const F = this.phase === 'manup' ? FORMS.up : FORMS[this.form]; const act = six.filter(p => p !== stay); if (stay) this.set(stay, d * -2.2, stay.z * 0.8, 'stayhome');
    // Assign spots with pairwise swaps so nobody trades places without a reason.
    const cost = (p: Player, s: number) => { const [x, z] = this.w(F[s]); const role = p.slot < 3 ? Math.max(0, F[s].gx - 6) * 0.35 : Math.max(0, 6 - F[s].gx) * 0.35; return hyp(p.x - x, p.z - z) * (p === h ? 2.2 : 1) + role; };
    for (let i = 0; i < act.length; i++) for (let j = i + 1; j < act.length; j++) { const a = act[i], c = act[j], sa = this.spots[a.slot], sc = this.spots[c.slot]; if (this.br[this.i(a)].task === 'cut' || this.br[this.i(c)].task === 'cut') continue; if (cost(a, sc) + cost(c, sa) + 3.5 < cost(a, sa) + cost(c, sc)) { this.spots[a.slot] = sc; this.spots[c.slot] = sa; } }
    const bx = h ? h.x + h.vx * 0.5 : b.x, bz = h ? h.z + h.vz * 0.5 : b.z, gx = m.goalX(this.t); const driving = !!h && (this.br[this.i(h)].mode === 'drive' || (this.human(h) && hyp(h.vx, h.vz) > 4 && hyp(gx - h.x, h.z) < 17));
    this.startTasks(act, h, driving, gx, style.crease);
    for (const p of act) {
      if (p === h) { this.carrier(p, gx); continue; } const br = this.br[this.i(p)];
      if (br.task === 'sub' && p.want) { this.set(p, d * 1.5, 30.4, 'sub', true); continue; }
      if (br.task === 'cut' || br.task === 'roll') { this.set(p, br.tx, br.tz, br.task, true, 1.2); if (hyp(p.x - br.tx, p.z - br.tz) < 0.9) br.taskT = Math.min(br.taskT, 0.35); continue; }
      if (br.task === 'pick' && h) { this.planPick(p, h, br, gx); continue; }
      let [x, z] = this.w(F[this.spots[p.slot]]);
      // Slide to wherever the ball can actually reach you.
      br.oT -= AI.thinkEvery * DT; if (br.oT <= 0) { br.oT = 0.45 + m.rng.next() * 0.3; let bs = this.openScore(p, x + br.ox, z + br.oz, bx, bz) + 0.5, box = br.ox, boz = br.oz; for (let k = 0; k < 6; k++) { const a = m.rng.next() * 6.283, r = m.rng.range(0.6, 3.4), ox = Math.cos(a) * r, oz = Math.sin(a) * r, s = this.openScore(p, x + ox, z + oz, bx, bz); if (s > bs) { bs = s; box = ox; boz = oz; } } br.ox = box; br.oz = boz; }
      x += br.ox; z += br.oz;
      // Give the dodger room, and trail to the space he leaves behind.
      const dx = x - bx, dz = z - bz, dd = hyp(dx, dz), need = driving ? 8 : AI.minSpacing + 1; if (dd < need && dd > 0.01) { x += (dx / dd) * (need - dd); z += (dz / dd) * (need - dd); }
      // Someone is always behind the goal to back up a shot.
      const late = this.phase === 'fastbreak' || hyp(p.x - x, p.z - z) > 7; this.set(p, x, z, 'space', late, late ? 1.1 : 0.85, false, heading(b.x - p.x, b.z - p.z)); this.avoidCrease(p, gx);
    }
    for (const p of P) if (over.includes(p) && p === h && !act.includes(p)) this.carrier(p, gx);
    if (b.mode === 'shot' && b.shot?.team === this.t) this.backUp(act);
  }
  /** On a shot the two players nearest the end line race it out. */
  private backUp(act: Player[]) { const m = this.m, b = m.ball, d = m.dir[this.t]; const ex = d * (FIELD.halfL - 1.5), s = hyp(b.vx, b.vz) > 1 ? (ex - b.x) / (b.vx || 1) : 0; const ez = clamp(b.z + b.vz * Math.max(0, s), -FIELD.halfW + 2, FIELD.halfW - 2); const c = act.filter(p => p.id !== b.shot!.by).sort((a, e) => hyp(a.x - ex, a.z - ez) - hyp(e.x - ex, e.z - ez)); if (c[0]) this.set(c[0], ex, ez, 'backup', true); }
  private openScore(p: Player, x: number, z: number, bx: number, bz: number): number {
    const m = this.m; let near = 9, lane = 1; for (const o of this.opp()) { if (!m.live(o) || o.slot === 9) continue; const d = hyp(o.x - x, o.z - z); if (d < near) near = d; const [s, t] = segDist(o.x, o.z, bx, bz, x, z); if (t > 0.12 && t < 0.92 && s < 1.6) lane -= 0.45 * (1 - s / 1.6); }
    for (const q of this.ps()) if (q !== p && m.live(q) && q.slot < 6) { const d = hyp(q.x - x, q.z - z); if (d < AI.minSpacing) near -= (AI.minSpacing - d) * 1.1; } const gx = m.goalX(this.t); if (hyp(x - gx, z) < FIELD.crease + 0.7) return -5;
    return Math.min(near, 5) * 0.55 + lane * 2.2 + xgAt(m, p, x, z, false) * 2;
  }
  private startTasks(act: Player[], h: Player | null, driving: boolean, gx: number, creaseLove: number) {
    const m = this.m, d = m.dir[this.t]; if (!h || m.flow !== 'play') return;
    if (this.pickFor >= 0) { const c = m.players[this.pickFor]; this.pickFor = -1; if (c.team === this.t && m.ball.holder === c.id) { const q = act.filter(p => p !== c && !this.human(p)).sort((a, e) => dist(a, c) - dist(e, c))[0]; if (q) { const br = this.br[this.i(q)]; br.task = 'pick'; br.taskT = 4; m.emit('pickCall', { p: q.id }); this.note = 'pick called'; } } }
    const busy = act.some(p => { const t = this.br[this.i(p)].task; return t === 'cut' || t === 'pick' || t === 'roll'; });
    const hx = Math.abs(gx) - d * h.x; // how far out the ball is
    if (!busy && !(this.phase === 'settled' && 80 - m.shotClock < 6) && m.time - this.lastCut > (this.phase === 'fastbreak' ? 0.8 : 5 - creaseLove * 2.5) && m.rng.chance(driving ? 0.14 : 0.07)) {
      let best: Player | null = null, bs = 0.25, bx = 0, bz = 0; for (const p of act) { if (p === h || this.human(p) || p.st !== 'free' || this.br[this.i(p)].task) continue; const pd = hyp(p.x - gx, p.z); if (pd < 4 || pd > 19) continue; const [o, od] = m.nearestOpp(p); const s0 = Math.sign(h.z - 0.01) || 1; const tx = gx - d * m.rng.range(3.7, 5.5), tz = (hx < 1 ? s0 * 1 : -s0 * 1) * m.rng.range(0.5, 2.6); let sc = Math.min(4, od) * 0.2 + m.rng.next() * 0.4; if (o && Math.abs(wrap(heading(h.x - o.x, h.z - o.z) - o.face)) < 0.8 && Math.abs(wrap(heading(p.x - o.x, p.z - o.z) - o.face)) > 1.5) sc += 0.6; if (sc > bs) { bs = sc; best = p; bx = tx; bz = tz; } }
      if (best) { const br = this.br[this.i(best)]; br.task = 'cut'; br.taskT = 2.1; br.tx = bx; br.tz = bz; this.lastCut = m.time; const crease = act.find(p => p !== best && p !== h && hyp(p.x - gx, p.z) < 6.5); if (crease) { const s = this.spots[crease.slot]; this.spots[crease.slot] = this.spots[best.slot]; this.spots[best.slot] = s; } }
    }
    if (!busy && !driving && this.phase === 'settled' && !this.human(h) && m.time - this.lastPick > 9 && m.possT > 5 && m.rng.chance(0.025)) { const q = act.filter(p => p !== h && !this.human(p) && dist(p, h) < 14).sort((a, e) => dist(a, h) - dist(e, h))[0]; if (q) { const br = this.br[this.i(q)]; br.task = 'pick'; br.taskT = 3.4; this.lastPick = m.time; } }
  }
  private planPick(p: Player, h: Player, br: Brain, gx: number) {
    const m = this.m, [o, od] = m.nearestOpp(h); if (!o || m.ball.holder !== h.id || (od > 6 && !this.human(h))) { br.task = ''; return; } const gdx = gx - h.x, gdz = -h.z, gd = hyp(gdx, gdz) || 1, side = Math.sign((p.x - h.x) * -gdz + (p.z - h.z) * gdx) || 1;
    // A called pick with the defender sagging: come across and wait beside the ball rather than ignoring the call.
    if (od > 6) { this.set(p, h.x + gdx / gd * 2.6 - gdz / gd * side * 1.6, h.z + gdz / gd * 2.6 + gdx / gd * side * 1.6, 'pick', dist(p, h) > 5, 1); return; } const lx = -gdz / gd * side, lz = gdx / gd * side;
    const x = o.x + lx * 0.95 + gdx / gd * 0.1, z = o.z + lz * 0.95 + gdz / gd * 0.1; this.set(p, x, z, 'pick', hyp(p.x - x, p.z - z) > 3, 1, false, heading(o.x - p.x, o.z - p.z)); if (hyp(p.x - gx, p.z) < FIELD.crease + 0.6) { br.task = ''; return; }
    if (hyp(p.x - x, p.z - z) < 0.8) { // set: the dodger runs his man into it, then the picker rolls
      const hb = this.br[this.i(h)]; if (!this.human(h) && hb.mode !== 'shoot') { hb.mode = 'drive'; hb.modeT = 0; hb.side = side * m.dir[this.t]; } if (br.taskT > 0.9) br.taskT = 0.9; if (br.taskT < 0.2) { br.task = 'roll'; br.taskT = 1.4; br.tx = gx - m.dir[this.t] * 4.4; br.tz = clamp(p.z * 0.35, -2.5, 2.5); } }
  }
  private avoidCrease(p: Player, gx: number) { const t = this.it[this.i(p)], dx = t.x - gx, d = hyp(dx, t.z), R = FIELD.crease + 0.75; if (d < R) { const k = R / (d || 0.1); t.x = gx + dx * k; t.z *= k; } }

  /** Chance a pass gets there, from where defenders are now and how long it takes. */
  passSafety(p: Player, q: Player, lob: boolean): number {
    const m = this.m, d = dist(p, q), T = d / (lob ? 12 : 23), qx = q.x + q.vx * T * 0.9, qz = q.z + q.vz * T * 0.9; let s = 1; for (const o of this.opp()) {
      if (!m.live(o) || o.slot === 9 || o.st === 'down') continue; const [e, t] = segDist(o.x + o.vx * T * 0.4, o.z + o.vz * T * 0.4, p.x, p.z, qx, qz); const R = m.isPole(o) ? 1.7 : 1.35; if (e < R && t > 0.06) { if (lob && t > 0.2 && t < 0.72) s *= 0.96; else s *= 1 - 0.34 * (1 - e / R * 0.6); } const dq = hyp(o.x - qx, o.z - qz) - T * 1.2; if (dq < 2.2) s *= 1 - 0.36 * (1 - clamp01(dq / 2.2)); }
    return s * (1 - Math.max(0, d - 22) * 0.012);
  }

  private carrier(p: Player, gx: number) {
    const m = this.m, br = this.br[this.i(p)], it = this.it[this.i(p)], d = m.dir[this.t]; if (m.ball.holder !== p.id) return; const sk = this.sk, per = p.person, tm = m.teams[this.t];
    const out = Math.abs(gx) - d * p.x, D = hyp(gx - p.x, p.z), [o, od] = m.nearestOpp(p); if (p.carryT < 0.09) { br.mode = 'hold'; br.modeT = 0; br.dec = m.time + 0.06 + sk.react * (0.35 + m.rng.next() * 0.5); br.act = ''; br.since = 0; }
    const clk = Math.min(m.shotClock, m.quarter >= 4 && m.score[this.t] <= m.score[1 - this.t] ? m.clock : m.clock + 6), lead = m.score[this.t] - m.score[1 - this.t], protect = m.quarter >= 4 && lead > 0 && m.clock < 45 + 25 * lead && m.shotClock > 11, chase = m.quarter >= 4 && lead < 0 && m.clock < 90;
    if (m.time >= br.dec && br.mode !== 'shoot') {
      br.dec = m.time + 0.13 + sk.react * 0.35 * m.rng.next(); const eye = () => 1 + m.rng.gauss() * 0.16 * sk.noise;
      const xg = xgAt(m, p, p.x, p.z) * eye(); let want = lerp(AI.shootAtLate, AI.shootAt, clamp01((clk - 2) / 32)) * sk.patience * (1.14 - 0.28 * per.t.shoot); if (this.phase === 'fastbreak') want *= 1.08; if (this.phase === 'manup') want *= 1.12; if (protect) want = Math.max(want, 0.42); if (chase) want *= 0.85; if (this.isDef(p)) want *= 1.5; want *= 1.12 - 0.2 * tm.style.tempo;
      const early = this.phase === 'settled' && 80 - m.shotClock < 9 && m.shotClock > 30 && m.clock > 15; let best: Player | null = null, bv = -1, bs = 0, bl = false; for (const q of this.ps()) { if (q === p || !m.live(q) || q.st === 'down' || q.slot === 9 || br.target === q.id && m.time < br.taskT) continue; const dq = dist(p, q); if (dq < 3.2 || dq > 34 || d * q.x < 0.5) continue; if (m.rng.next() > sk.vision && dq > 9) continue; if (this.br[this.i(q)].task === 'sub' || this.isDef(q)) continue;
        const T = dq / 23, qx = q.x + q.vx * T, qz = q.z + q.vz * T; let s = this.passSafety(p, q, false), lob = false; if (s < 0.75 && dq > 9) { const l = this.passSafety(p, q, true) * 0.8; if (l > s) { s = l; lob = true; } }
        let v = xgAt(m, q, qx, qz) * eye(); if (v > 0.22 && s > 0.6) v *= 1.12; if (early && hyp(qx - gx, qz) < 9 && v < 0.42) v *= 0.45; const v1 = v * Math.pow(s, 2) - (1 - s) * 0.5; if (v1 > bv) { bv = v1; best = q; bs = s; bl = lob; } }
      const help = this.helpers(p, 4.2), beat = o ? (o.st === 'stumble' || hyp(o.x - gx, o.z) > D - 0.2) : true;
      const mine = br.mode === 'drive' ? xg + (beat && help < 2 ? 0.09 : 0) + (D > 6 && beat ? 0.05 : 0) : xg;
      if (xg > want && (out > 0.9) && (xg + 0.05 > bv || clk < 2.5) && D < 19) { this.shoot(p, br, xg, od, gx); return; }
      if (clk < 1.6 && out > 0.5 && D < 26) { this.shoot(p, br, xg, od, gx); return; }
      const heldT = br.since, limit = lerp(6.2, 3.4, tm.style.tempo) * (protect ? 1.5 : 1), press = od < 1.5 && br.mode !== 'drive';
      const go = best && bs > 0.55 && ((bv > mine + AI.passMargin * (br.mode === 'drive' ? 1.6 : 1) && bv > want * 0.95) || (br.mode === 'drive' && help >= 2 && bs > 0.7) || (br.mode !== 'drive' && heldT > limit && bs > 0.8 && m.rng.chance(0.3 + 0.3 * per.t.feed)) || (press && heldT > 1 && bs > 0.85 && m.rng.chance(0.2)));
      if (go) { br.act = 'pass'; br.target = best!.id; br.lob = bl; br.mode = 'hold'; return; }
      if (br.mode !== 'drive') {
        const mis = o ? (n01(per.r.agility) + n01(per.r.speed) - n01(o.person.r.defense) - n01(o.person.r.speed)) * 0.5 : 0.5; const rate = (0.05 + 0.13 * per.t.dodgeRate + 0.12 * mis) * (this.phase === 'fastbreak' ? 6 : this.phase === 'manup' ? 0.35 : 1) * (protect ? 0.05 : 1) * (clk < 26 ? 2.6 : 1) * (early ? 0.25 : 1) * (m.time - this.lastDrive > 1.6 ? 1 : 0.15);
        if (!this.isDef(p) && p.stamina > 0.2 && (m.rng.chance(rate) || (this.phase === 'fastbreak' && od > 3.5) || (od > 4.5 && D > 7))) { br.mode = 'drive'; br.modeT = 0; this.lastDrive = m.time; br.side = this.lane(p, o, gx); }
      } else if (br.modeT > 3.4 || (help >= 3 && D < 9) || (out < 0.6 && Math.abs(p.z) < 5 && br.modeT > 2.2)) { br.mode = 'back'; br.modeT = 0; }
      if (br.mode === 'back' && br.modeT > 1.2) br.mode = 'hold';
    }
    // Movement
    const s = br.side; if (br.mode === 'drive') {
      let tx: number, tz: number; if (out < 1.8) { const v = s * 5.2; tx = gx - d * 2.7; tz = v * d; if (Math.abs(p.z) > 3.6 && Math.sign(p.z * d) === s && out > -1.2) { tx = gx - d * 4.2; tz = s * d * 4; } } else { const w = D > 10 ? 6.2 : 3; tx = gx - d * (D > 10 ? 6.5 : 4.2); tz = s * d * w; if (D < 6.2 && out > 2) { tx = gx - d * 4; tz = p.z * 0.35; } }
      this.set(p, tx, tz, 'drive', p.stamina > 0.08, 1.2); this.avoidCrease(p, gx);
      if (o && od < 2.3 && p.cool <= 0 && p.stamina > 0.12 && m.time > br.dodge) { const a = heading(tx - p.x, tz - p.z), ao = heading(o.x - p.x, o.z - p.z); if (Math.abs(wrap(a - ao)) < 0.95 || o.st === 'check') { br.act = 'dodge'; br.target = 1000 + this.pickDodge(p, o); br.dodge = m.time + 1.1 + m.rng.next() * 1.7; if (m.rng.chance(0.35)) br.side = -s; } }
    } else if (br.mode === 'shoot') { const t = this.it[this.i(p)]; if (od > 3.2) { t.x = p.x; t.z = p.z; t.hold = true; } }
    else { // probe the perimeter: keep moving, keep the body between him and the ball
      const [hx, hz] = this.w(this.phase === 'manup' ? FORMS.up[this.spots[p.slot] ?? 0] : FORMS[this.form][this.spots[p.slot] ?? 0]); br.wob += 0.1; let x = p.slot < 6 ? hx : p.x, z = p.slot < 6 ? hz : p.z * 0.9; if (D < 8.5 && out > 0) { const k = 11 / D; x = gx + (p.x - gx) * k; z = p.z * k; } if (D > 24) { x = gx - d * 15; z = p.z * 0.75; } x += Math.cos(br.wob * 1.1 + p.id) * 1.3; z += Math.sin(br.wob * 0.8 + p.id) * 2.6;
      if (o && od < 2.8) { const k = (2.8 - od) * 1.1; x += (p.x - o.x) / od * k; z += (p.z - o.z) / od * k; } if (protect) { x = clamp(d * x, 14, 34) * d; } if (d * x < 2.5) x = d * 2.5;
      this.set(p, x, z, br.mode === 'back' ? 'retreat' : 'probe', D > 26 || (this.phase === 'fastbreak' && od > 3), D > 26 ? 1.1 : 0.72, od < 2.6); this.avoidCrease(p, gx); }
    void it;
  }
  private isDef(p: Player) { return p.slot >= 6 || p.person.pos === 'LSM' || p.person.pos === 'D'; }
  private helpers(p: Player, r: number) { let n = 0; for (const o of this.opp()) if (this.m.live(o) && o.slot !== 9 && dist(o, p) < r && o.st !== 'down') n++; return n; }
  private lane(p: Player, o: Player | null, gx: number): number {
    const m = this.m, d = m.dir[this.t]; let bs = -1e9, b = 1; for (const s of [-1, 1]) { const tz = s * d * 5, tx = gx - d * 4; let c = m.rng.next() * 1.1; for (const q of this.opp()) { if (!m.live(q) || q.slot === 9) continue; const [e, t] = segDist(q.x, q.z, p.x, p.z, tx, tz); if (e < 2.4 && t > 0.05) c -= (2.4 - e) * 0.8; } if (s * d === -Math.sign(d) * p.hand * -1) c += 0.7; if (Math.sign(p.z) === s * d) c += Math.abs(p.z) * 0.08; if (o) c += (((p.z - o.z) * s * d) > 0 ? 0.6 : 0); if (c > bs) { bs = c; b = s; } } return b;
  }
  private pickDodge(p: Player, o: Player): number { const m = this.m, K = ['split', 'roll', 'face', 'bull']; if (o.st === 'check' && m.rng.chance(0.7)) return 2; if (m.rng.chance(0.58)) return K.indexOf(p.person.t.dodge); if (dist(p, o) < 1.4) return m.rng.chance(0.6) ? 1 : 3; return m.rng.chance(0.6) ? 0 : 2; }

  private shoot(p: Player, br: Brain, xg: number, od: number, gx: number) {
    const m = this.m, g = m.goalie(1 - this.t), sk = this.sk; br.mode = 'shoot'; br.modeT = 0; const room = od > 3.4; br.shootT = m.time + (room ? m.rng.range(0.42, 0.62) : m.rng.range(0.2, 0.42)); br.style = m.rng.chance(0.62) ? p.person.t.style : m.rng.pick([0, 0, 1, 2]);
    let bs = -1; for (const z of [-0.66, 0.66]) for (const y of [0.15, 0.5, 0.8, -0.45]) { // attack the space the goalie is not covering
      const [off] = segDist(g.x, g.z, p.x, p.z, gx, z); const hi = y < 0 ? 0.35 : y * 2; let s = hyp(off, (hi - 1.15) * 0.62) + m.rng.next() * 0.32 * sk.noise; if (y < 0) s += (p.person.t.bounce - 0.3) * 0.5; if (s > bs) { bs = s; br.aimZ = z; br.aimY = y; } } this.set(p, p.x + p.vx * 0.5, p.z + p.vz * 0.5, 'shoot', false, 1); this.avoidCrease(p, gx); void xg;
  }

  // ---- clearing ------------------------------------------------------------
  private planClear() {
    const m = this.m, b = m.ball, d = m.dir[this.t], P = this.ps(); const h = b.holder >= 0 && m.players[b.holder].team === this.t ? m.players[b.holder] : b.mode === 'pass' && b.to >= 0 ? m.players[b.to] : null; const u = h ? d * h.x : d * b.x;
    for (const p of P) { if (!m.live(p) || p.slot === 9) continue; if (p === h) continue; const br = this.br[this.i(p)]; if (br.task === 'sub' && p.want) { this.set(p, d * (d * p.x > 0 ? 1.5 : -1.5), 30.4, 'sub', true); continue; }
      let x: number, z: number, sp = false; if (p.slot < 3) { const v = [-15, 0, 15][p.slot]; x = d * (u > -14 && p.slot === 1 ? 9 : 22); z = v * d; } else { const s = CLEAR[p.slot < 6 ? [3, 4, 5].indexOf(p.slot) + 3 : p.slot - 6]; let uu = p.slot < 6 ? [-1.5, -17, -17][p.slot - 3] : -40 + s.gx * 0.8; if (p.slot < 6) uu = Math.max(uu, Math.min(u + (p.slot === 3 ? 16 : 11), 14)); else uu = Math.max(uu, Math.min(u - 3, -5)); const over = h && h.slot >= 6 && u > -9 && p.slot === 3; if (over) uu = -3; x = d * uu; z = (p.slot === 3 ? s.v : Math.sign(s.v) * 23) * d; if (p.slot === 7) z = 0; sp = hyp(p.x - x, p.z - z) > 6; }
      br.oT -= AI.thinkEvery * DT; if (br.oT <= 0) { br.oT = 0.5; let bs = this.outlet(p, x + br.ox, z + br.oz, b.x, b.z) + 0.4; let ox = br.ox, oz = br.oz; for (let k = 0; k < 5; k++) { const ax = m.rng.range(-4, 4), az = m.rng.range(-4, 4), s = this.outlet(p, x + ax, z + az, b.x, b.z); if (s > bs) { bs = s; ox = ax; oz = az; } } br.ox = ox; br.oz = oz; } x += br.ox; z += br.oz; if (p.slot < 3) x = d * Math.max(1.5, d * x); if (p.slot >= 6) x = d * Math.min(-1.5, d * x);
      this.set(p, x, z, 'outlet', sp, sp ? 1 : 0.85, false, heading(b.x - p.x, b.z - p.z)); }
    if (h && b.holder === h.id) this.clearCarrier(h);
  }
  private outlet(p: Player, x: number, z: number, bx: number, bz: number) { let near = 8, lane = 0; if (Math.abs(z) > 28.5) return -4; for (const o of this.opp()) { if (!this.m.live(o) || o.slot === 9) continue; near = Math.min(near, hyp(o.x - x, o.z - z)); const [s, t] = segDist(o.x, o.z, bx, bz, x, z); if (t > 0.1 && t < 0.95 && s < 2) lane -= 2 - s; } void p; return near * 0.6 + lane; }
  private clearCarrier(p: Player) {
    const m = this.m, br = this.br[this.i(p)], d = m.dir[this.t], [o, od] = m.nearestOpp(p), u = d * p.x, gk = p.slot === 9; if (p.carryT < 0.09) { br.mode = 'hold'; br.modeT = 0; br.since = 0; br.dec = m.time + 0.2 + this.sk.react * m.rng.next(); br.act = ''; }
    if (m.time >= br.dec) { br.dec = m.time + 0.18 + this.sk.react * 0.4 * m.rng.next(); let best: Player | null = null, bv = 0, bl = false; for (const q of this.ps()) { if (q === p || !m.live(q) || q.st === 'down' || this.br[this.i(q)].task === 'sub') continue; const dq = dist(p, q); if (dq < 5 || dq > 38 || Math.abs(q.z) > 28) continue; let s = this.passSafety(p, q, false), lob = false; if (s < 0.85 && dq > 13) { const l = this.passSafety(p, q, true) * 0.86; if (l > s) { s = l; lob = true; } } const [, qo] = m.nearestOpp(q); const gain = d * q.x - u; const v = gain * 0.022 + Math.min(6, qo) * 0.09 - Math.pow(1 - s, 1) * 2.6 - (q.slot === 9 ? 0.5 : 0) + (d * q.x > 0 ? 0.12 : 0); if (v > bv) { bv = v; best = q; bl = lob; } }
      const urgent = m.clearT < 7, press = od < 3.2; const need = gk ? (br.since > 0.7 ? 0.12 : 0.5) : press ? 0.22 : urgent ? 0.4 : 0.62; if (best && bv > need && (gk || press || d * best.x - u > 7)) { br.act = 'pass'; br.target = best.id; br.lob = bl; return; } }
    if (gk) { if (br.since > 3 || od < 2) this.set(p, p.x + d * 6, p.z + (Math.sign(p.z) || 1) * 5, 'outlet-run', true); else this.set(p, p.x, p.z, 'survey', false, 0.5, false, d > 0 ? 0 : Math.PI); return; }
    let x = p.x + d * 9, z = p.z; if (o && od < 7) { const side = Math.sign(p.z - o.z) || (p.z > 0 ? -1 : 1), k = (7 - od) * 1.3; z += side * k; if (Math.abs(z) > 26) z = Math.sign(z) * 26; if (od < 2 && p.cool <= 0 && d * (o.x - p.x) > 0 && m.rng.chance(0.2)) { br.act = 'dodge'; br.target = 1000 + this.pickDodge(p, o); } }
    if (Math.abs(p.z) > 25) z = p.z * 0.9; const gx = -m.goalX(this.t); if (hyp(p.x - gx, p.z) < 5 && Math.abs(p.z) < 3) z = (Math.sign(p.z) || 1) * 6; this.set(p, x, z, 'carry', od < 7 || m.clearT < 12, 1.1, od < 1.8);
  }

  // ---- riding --------------------------------------------------------------
  private planRide() {
    const m = this.m, b = m.ball, d = m.dir[this.t], P = this.ps(), O = this.opp(), st = m.teams[this.t].style; const h = b.holder >= 0 ? m.players[b.holder] : b.mode === 'pass' && b.to >= 0 ? m.players[b.to] : null; const gx = -m.goalX(this.t); const late = m.quarter >= 4 && m.score[this.t] < m.score[1 - this.t] && m.clock < 75; const ride = late ? 1 : st.ride;
    let pr: Player | null = null, bd = 1e9; if (h) for (const p of P) { if (!m.live(p) || p.slot > 5 || this.br[this.i(p)].task === 'sub') continue; const e = dist(p, h) + (p.slot >= 3 ? 5 : 0) - (this.mark[this.i(p)] === h.id ? 2 : 0); if (e < bd) { bd = e; pr = p; } }
    for (const p of P) {
      if (!m.live(p) || p.slot === 9) continue; const br = this.br[this.i(p)]; if (br.task === 'sub' && p.want) { this.set(p, d * (d * p.x > 0 ? 1.5 : -1.5), 30.4, 'sub', true); continue; }
      if (p === pr && h) { this.mark[this.i(p)] = h.id; const crease = h.slot === 9 && hyp(h.x - m.goalX(this.t), h.z) < 4; const c = crease ? 6 : lerp(3.2, 1.5, ride); if (dist(p, h) < 14 + ride * 12 || late) this.onBall(p, h, gx, c, 'press'); else { this.set(p, lerp(h.x, 0, 0.45), h.z * 0.7, 'wait', false, 0.8, false, heading(h.x - p.x, h.z - p.z)); } continue; }
      const grp = p.slot < 3 ? [6, 7, 8] : p.slot < 6 ? [3, 4, 5] : [0, 1, 2]; let q: Player | null = null; const cur = this.mark[this.i(p)]; if (cur >= 0 && grp.includes(m.players[cur].slot) && m.live(m.players[cur])) q = m.players[cur]; else { let e = 1e9; for (const o of O) if (grp.includes(o.slot) && m.live(o) && !P.some(k => k !== p && this.mark[this.i(k)] === o.id)) { const k = dist(p, o); if (k < e) { e = k; q = o; } } this.mark[this.i(p)] = q ? q.id : -1; }
      if (!q) { this.set(p, d * (p.slot < 3 ? 14 : -10), p.z * 0.7, 'ride'); continue; }
      const sag = p.slot < 3 ? lerp(0.35, 0.12, ride) : p.slot < 6 ? 0.16 : 0.12; let x = lerp(q.x, gx, sag), z = lerp(q.z, b.z * 0.3, sag); if (p.slot < 3) x = d * Math.max(1.2, d * x); if (p.slot >= 6) x = d * Math.min(-3, d * x); if (p.slot >= 3 && p.slot < 6 && d * x > 24) x = d * 24; this.set(p, x, z, 'ride', hyp(p.x - x, p.z - z) > 6, 1, false, heading(b.x - p.x, b.z - p.z));
    }
    if (pr && h && this.br[this.i(pr)]) this.checks(pr, h);
  }

  // ---- defense -------------------------------------------------------------
  private onBall(p: Player, h: Player, gx: number, c: number, mode = 'on-ball') {
    const m = this.m, ox = gx - Math.sign(gx) * 0.6; let dx = ox - h.x, dz = -h.z * 1; const D = hyp(dx, dz) || 1; dx /= D; dz /= D; const lead = 0.2 + 0.12 * n01(p.person.r.defense); let x = h.x + h.vx * lead + dx * c, z = h.z + h.vz * lead + dz * c;
    // Shade him toward his weak hand.
    x += -dz * -h.hand * 0.25; z += dx * -h.hand * 0.25; const e = hyp(p.x - x, p.z - z), close = dist(p, h); this.set(p, x, z, mode, e > 1.6 || hyp(h.vx, h.vz) > 5.2, 1.4, e < 1.4 && hyp(h.vx, h.vz) < 5.2 && close < 4, heading(h.x - p.x, h.z - p.z)); void m;
  }
  private planDefense() {
    const m = this.m, b = m.ball, P = this.ps(), O = this.opp(), gx = -m.goalX(this.t), sg = Math.sign(gx), st = m.teams[this.t].style; const D = P.filter(p => p.slot >= 3 && p.slot < 9 && m.live(p)); for (const p of P) if (p.slot < 3 && m.live(p)) { const v = [-14, 0, 14][p.slot]; this.set(p, m.dir[this.t] * (p.slot === 1 ? 4 : 9), v, 'wait', false, 0.6, false, heading(b.x - p.x, b.z - p.z)); }
    const ho = b.holder >= 0 && m.players[b.holder].team !== this.t ? b.holder : b.mode === 'pass' && b.to >= 0 && m.players[b.to].team !== this.t ? b.to : -1; let ball = this.seen >= 0 && m.players[this.seen].team !== this.t ? m.players[this.seen] : ho >= 0 && this.seen < 0 ? m.players[ho] : null;
    const A = O.filter(o => m.live(o) && o.slot !== 9 && (o.slot < 6 || o === ball)).sort((a, c) => (a === ball ? -1 : c === ball ? 1 : hyp(a.x - gx, a.z) - hyp(c.x - gx, c.z))).slice(0, 7);
    this.matchUp(D, A, ball, gx); if (ball) this.slides(D, ball, gx);
    const lead = m.score[this.t] - m.score[1 - this.t], desperate = m.quarter >= 4 && lead < 0 && m.clock < 50; const bd = hyp(b.x - gx, b.z);
    if ((this.zone || this.phase === 'mandown') && ball && !desperate) { this.planZone(D, A, ball, gx, sg); return; }
    for (const p of D) {
      const k = this.i(p), br = this.br[k]; if (br.task === 'sub') { br.task = ''; p.want = null; } const q = this.mark[k] >= 0 ? m.players[this.mark[k]] : null; if (!q) { this.set(p, gx - sg * 5, clamp(b.z * 0.3, -3, 3), 'hole', dist(p, { x: gx, z: 0 }) > 14); continue; }
      const qd = hyp(q.x - gx, q.z); if (q === ball) { const c = qd > 24 ? 5 : qd > 16 ? lerp(3.4, 1.7, st.press) : lerp(1.75, 1.05, st.press) + (sg * q.x > 40 ? 0.7 : 0); this.onBall(p, q, gx, desperate ? 1 : c); if (qd < 20 || desperate) this.checks(p, q); continue; }
      // Off the ball: between man and goal, eyes on both, tighter one pass away.
      const bq = ball ? dist(ball, q) : 12, adj = clamp01(1 - (bq - 7) / 12); let sag = clamp(lerp(0.52, 0.24, adj) - (qd < 7 ? 0.2 : 0) + (qd > 17 ? 0.18 : 0), 0.1, 0.7); if (desperate) sag = 0.12; const hx = gx - sg * 2.6; let x = lerp(q.x + q.vx * 0.2, hx, sag), z = lerp(q.z + q.vz * 0.2, 0, sag); if (ball) { x += clamp((ball.x - x) * 0.09, -1.4, 1.4); z += clamp((ball.z - z) * 0.09, -1.4, 1.4); } { const w = hyp(x - gx, z), lim = 13.5; if (w > lim) { x = gx + (x - gx) * lim / w; z *= lim / w; } } if (sg * q.x > 40.5) { x = gx - sg * 2.4; z = clamp(q.z * 0.5, -3.2, 3.2); }
      const e = hyp(p.x - x, p.z - z); if (e < 0.8 && qd < 24) { x = p.x * 0.5 + x * 0.5; z = p.z * 0.5 + z * 0.5; } const fa = heading((ball ? ball.x : b.x) - p.x, (ball ? ball.z : b.z) - p.z), fm = heading(q.x - p.x, q.z - p.z); this.set(p, x, z, qd < 8 ? 'crease' : adj > 0.5 ? 'adjacent' : 'help', e > 3.2 || bd > 30, 1, false, fa + wrap(fm - fa) * 0.42);
      // Break on a pass you can reach.
      if (b.mode === 'pass' && b.t > this.sk.react * 0.8 && b.to === q.id && p.st === 'free' && dist(p, { x: b.cx, z: b.cz }) < 3.2) { this.set(p, b.cx, b.cz, 'jump lane', true); if (dist(p, b) < 3.4 && m.rng.chance(0.2 * this.sk.checkRate * n01(p.person.r.defense) + 0.04)) br.act = 'intercept'; }
    }
  }
  private matchUp(D: Player[], A: Player[], ball: Player | null, gx: number) {
    const m = this.m, mk = (p: Player) => this.mark[this.i(p)]; for (const p of this.ps()) if (!D.includes(p)) this.mark[this.i(p)] = -1; const ids = A.map(a => a.id); const cost = (p: Player, a: number) => { if (a < 0) return 0; const q = m.players[a]; const role = (p.slot >= 6) === (q.slot < 3) ? 0 : 3.2; const hx = lerp(q.x, gx, 0.12), hz = q.z * 0.88; return hyp(p.x - hx, p.z - hz) * (q === ball ? 1.35 : 1) + role + (p.st === 'down' ? 6 : 0); };
    if (this.remark) { this.remark = false; const free = [...D]; for (const p of D) this.mark[this.i(p)] = -1; for (const a of A) { let b: Player | null = null, bs = 1e9; for (const p of free) { const c = cost(p, a.id); if (c < bs) { bs = c; b = p; } } if (b) { this.mark[this.i(b)] = a.id; free.splice(free.indexOf(b), 1); } } }
    const used = new Set<number>(); for (const p of D) { const a = mk(p); if (a >= 0 && (!ids.includes(a) || used.has(a))) this.mark[this.i(p)] = -1; else if (a >= 0) used.add(a); }
    for (const a of A) if (!used.has(a.id)) { let b: Player | null = null, bs = 1e9; for (const p of D) if (mk(p) < 0) { const c = cost(p, a.id); if (c < bs) { bs = c; b = p; } } if (!b && a === ball) { for (const p of D) { const c = cost(p, a.id) + xgAt(m, m.players[mk(p)], m.players[mk(p)].x, m.players[mk(p)].z, false) * 12; if (c < bs) { bs = c; b = p; } } } if (b) { this.mark[this.i(b)] = a.id; used.add(a.id); } }
    if (this.slideLock <= 0) for (let i = 0; i < D.length; i++) for (let j = i + 1; j < D.length; j++) { const a = mk(D[i]), c = mk(D[j]); if (cost(D[i], c) + cost(D[j], a) + 4 < cost(D[i], a) + cost(D[j], c)) { this.mark[this.i(D[i])] = c; this.mark[this.i(D[j])] = a; } }
  }
  /** Is the ball carrier past his man and dangerous? Then help goes, and someone fills behind the help. */
  private slides(D: Player[], ball: Player, gx: number) {
    const m = this.m, on = D.find(p => this.mark[this.i(p)] === ball.id), sg = Math.sign(gx), qd = hyp(ball.x - gx, ball.z); if (this.slideLock > 0 || m.ball.holder !== ball.id) { this.slideT = 0; return; } const tow = ((gx - ball.x) * ball.vx - ball.z * ball.vz) / (qd || 1), out = sg * (gx - ball.x);
    let beat = false; if (on) { const a = Math.abs(wrap(heading(gx - ball.x, -ball.z) - heading(on.x - ball.x, on.z - ball.z))), dd = dist(on, ball); beat = on.st === 'stumble' || on.st === 'down' || (a > 1.25 && tow > 1.5) || (dd > 3.4 && tow > 2); } else beat = true;
    if (!(beat && qd < 13 && out > -2.5) && this.forceSlide <= 0) { this.slideT = Math.max(0, this.slideT - 0.1); return; } this.slideT += 0.1; if (this.slideT < this.sk.slide + 0.08 && this.forceSlide <= 0) return;
    const ix = lerp(ball.x + ball.vx * 0.45, gx, 0.22), iz = lerp(ball.z + ball.vz * 0.45, 0, 0.22); let s: Player | null = null, bs = 1e9; for (const p of D) { if (p === on || this.human(p) || p.st === 'down' || p.st === 'stumble') continue; const q = this.mark[this.i(p)] >= 0 ? m.players[this.mark[this.i(p)]] : null; const c = hyp(p.x - ix, p.z - iz) + (q ? xgAt(m, q, q.x, q.z, false) * 7 : 0); if (c < bs) { bs = c; s = p; } } if (!s || bs > 13) return;
    const left = this.mark[this.i(s)]; this.mark[this.i(s)] = ball.id; this.slider = s.id; let sec: Player | null = null; if (left >= 0) { const L = m.players[left]; if (hyp(L.x - gx, L.z) < 11) { bs = 7.5; for (const p of D) { if (p === on || p === s || this.human(p)) continue; const c = dist(p, L); if (c < bs) { bs = c; sec = p; } } } }
    if (sec) { const l2 = this.mark[this.i(sec)]; this.mark[this.i(sec)] = left; if (on) this.mark[this.i(on)] = l2; } else if (on) this.mark[this.i(on)] = left; this.slideLock = 1.5; this.slideT = 0; this.forceSlide = 0; m.emit('slide', { p: s.id, q: ball.id, team: this.t });
  }
  private planZone(D: Player[], A: Player[], ball: Player, gx: number, sg: number) {
    const m = this.m, five = D.length < 6; const Z = five ? [S(10, -4.5), S(10, 4.5), S(4, -5.5), S(3.6, 0), S(4, 5.5)] : ZONE; const cx = clamp((sg * (gx - ball.x) - 6) * 0.22, -1.5, 2.5), cv = clamp(ball.z * -sg * 0.32, -4.5, 4.5); const list = [...D].sort((a, b) => a.slot - b.slot); const at = list.map((_, i) => { const s = Z[Math.min(i, Z.length - 1)]; return [gx - sg * Math.max(1.2, s.gx + cx), -sg * (s.v + cv)] as [number, number]; });
    // cheapest zone spots, then the nearest one steps to the ball
    const idx = list.map((_, i) => i); for (let i = 0; i < idx.length; i++) for (let j = i + 1; j < idx.length; j++) { const c = (p: Player, k: number) => hyp(p.x - at[k][0], p.z - at[k][1]); if (c(list[i], idx[j]) + c(list[j], idx[i]) + 1 < c(list[i], idx[i]) + c(list[j], idx[j])) { const t = idx[i]; idx[i] = idx[j]; idx[j] = t; } }
    let on: Player | null = null, bd = 1e9; const qd = hyp(ball.x - gx, ball.z); list.forEach((p, i) => { const c = dist(p, ball) + hyp(at[idx[i]][0] - ball.x, at[idx[i]][1] - ball.z) * 0.6 - (this.mark[this.i(p)] === ball.id ? 1.5 : 0) + (p.st === 'stumble' || p.st === 'down' ? 5 : 0); if (c < bd) { bd = c; on = p; } });
    list.forEach((p, i) => { this.mark[this.i(p)] = -1; if (p === on && qd < 17 && (sg * ball.x < 41 || qd < 5)) { this.mark[this.i(p)] = ball.id; this.onBall(p, ball, gx, five ? 1.7 : 1.4, 'zone-ball'); this.checks(p, ball); return; } let [x, z] = at[idx[i]]; let q: Player | null = null, e = 6.5; for (const a of A) { if (a === ball || list.some(o => o !== p && this.mark[this.i(o)] === a.id)) continue; const k = hyp(a.x - x, a.z - z); if (k < e) { e = k; q = a; } } if (q) { this.mark[this.i(p)] = q.id; x = lerp(x, lerp(q.x, gx, 0.2), 0.5); z = lerp(z, q.z * 0.8, 0.5); } const w = hyp(p.x - x, p.z - z); this.set(p, x, z, 'zone', w > 3, 1, false, heading(ball.x - p.x, ball.z - p.z)); });
  }
  private checks(p: Player, h: Player) {
    const m = this.m, br = this.br[this.i(p)]; if (this.human(p) || p.st !== 'free' || p.checkCool > 0 || m.ball.holder !== h.id || m.shield > 0) return; if (h.slot === 9 && hyp(h.x - m.goalX(this.t), h.z) < 4.2) return; const d = dist(p, h), R = m.isPole(p) ? CHECK.reachPole : CHECK.reachShort; if (d > R + 0.1) return; const behind = Math.abs(wrap(heading(p.x - h.x, p.z - h.z) - h.face)) > 2.2; let rate = 0.42 * this.sk.checkRate * (0.4 + 1.1 * p.person.t.aggr) * (m.isPole(p) ? 1.35 : 1); if (h.st === 'charge') rate *= 3.2; if (h.catchT < 0.4) rate *= 1.8; if (h.guard) rate *= 0.7; if (behind) rate *= 0.4 - 0.3 * clamp01(this.sk.checkRate - 0.4); if (p.stamina < 0.2) rate *= 0.4;
    if (!m.rng.chance(rate * AI.thinkEvery * DT)) return; const cl = -((h.x - p.x) * (h.vx - p.vx) + (h.z - p.z) * (h.vz - p.vz)) / (d || 1); if (!behind && d < 1.7 && (cl > 1.6 || h.catchT < 0.45) && m.rng.chance(0.6 + 0.4 * (n01(p.person.r.strength) - 0.5))) br.act = 'body'; else br.act = m.rng.chance(m.isPole(p) ? 0.4 : 0.22) && !behind ? 'slap' : 'poke';
  }

  // ---- per tick steering ---------------------------------------------------
  drive(p: Player): Cmd {
    const m = this.m, k = this.i(p), t = this.it[k], br = this.br[k], c = this.cmd[k], b = m.ball, has = b.holder === p.id; c.act = ''; c.shoot = false; c.sprint = t.sprint; c.guard = t.guard; c.face = t.face; c.lob = br.lob; c.target = br.target; c.style = br.style; c.aimZ = br.aimZ; c.aimY = br.aimY;
    if (m.practice && m.ball.mode === 'dead') { c.mx = c.mz = 0; return c; }
    let tx = t.x, tz = t.z; const gx0 = Math.sign(p.x || 1) * FIELD.goalX;
    if (t.mode === 'groundball' && b.mode === 'loose') { const d = dist(p, b); if (d < 5) { const f = clamp(d / 9, 0, 0.5); tx = b.x + b.vx * f; tz = b.z + b.vz * f; } if (d < GROUND.reach * 0.85) c.act = 'scoop'; }
    if (t.mode === 'on-ball' || t.mode === 'press' || t.mode === 'zone-ball') { const q = this.mark[k] >= 0 ? m.players[this.mark[k]] : null; if (q) { tx += q.vx * 0.05; tz += q.vz * 0.05; } }
    if (t.mode === 'sub' && p.want && Math.abs(p.z - 30.4) < 1.3 && Math.abs(p.x) < 6) { m.subIn(p, p.want); br.task = ''; }
    let dx = tx - p.x, dz = tz - p.z, d = hyp(dx, dz);
    // Go around the goal and crease, not through them.
    const R = p.slot === 9 || p.team !== (Math.sign(gx0) === m.dir[0] ? 0 : 1) ? 1.75 : FIELD.crease + 0.55; const cx = gx0 + (R < 2 ? Math.sign(gx0) * 0.95 : 0); if (d > 0.6 && p.slot !== 9) { const ex = p.x - cx, ez = p.z, e = hyp(ex, ez); if (e < R + 6) { const [s, u] = segDist(cx, 0, p.x, p.z, tx, tz); if (s < R && u > 0 && e > 0.1) { const side = Math.sign(ex * dz - ez * dx) || 1; const base = heading(-ex, -ez), off = Math.asin(clamp(R / Math.max(e, R + 0.01), 0, 1)) + (e < R + 0.3 ? 0.25 : 0.05); const a = base - side * off; dx = Math.cos(a) * d; dz = Math.sin(a) * d; } } }
    // Stand still when close enough; start again only when clearly out of place.
    if (t.hold && d < 0.9) d = 0; if (d < 0.35) t.hold = true; else if (d >= 0.9 || t.mode === 'groundball') t.hold = false;
    let v = d === 0 || (t.hold && t.mode !== 'groundball' && t.mode !== 'receive') ? 0 : clamp(d / (t.sprint ? 0.55 : 1.15), 0.18, 1) * Math.min(1, t.k); if (t.k > 1 && d > 0.35) v = Math.max(v, clamp(d * t.k, 0.3, 1)); if (d < 2.2 && t.mode !== 'groundball' && t.mode !== 'receive' && t.mode !== 'drive' && t.mode !== 'on-ball' && t.mode !== 'restart') c.sprint = false;
    let mx = d > 0 ? (dx / d) * v : 0, mz = d > 0 ? (dz / d) * v : 0;
    // Personal space between teammates.
    if (v > 0 && t.mode !== 'pick') for (let i = this.t * 10, e = i + 10; i < e; i++) { const q = m.players[i]; if (q === p || !m.live(q)) continue; const ax = p.x - q.x, az = p.z - q.z, a = ax * ax + az * az; if (a < 5 && a > 0.01) { const f = (1 - Math.sqrt(a) / 2.24) * 0.6 / Math.sqrt(a); mx += ax * f; mz += az * f; } }
    // Stay in bounds and onside.
    if (has || t.mode !== 'sub') { if (p.z > 28.6) mz = Math.min(mz, -0.3); if (p.z < -28.6) mz = Math.max(mz, 0.3); if (p.x > 53.6) mx = Math.min(mx, -0.3); if (p.x < -53.6) mx = Math.max(mx, 0.3); }
    const dr = m.dir[this.t], u = dr * p.x; if (!has && p.slot !== 9 && m.flow !== 'faceoff') { if (u < 0 && u > -1.3 && dr * mx > 0 && (p.slot >= 6 || m.countHalf(this.t, true) >= RULES.maxAttackHalf)) mx = 0; if (u > 0 && u < 1.3 && dr * mx < 0 && (p.slot < 3 || m.countHalf(this.t, false) >= RULES.maxDefenseHalf)) mx = 0; } else if (has && m.crossed && u < 3 && u > 0) { if (dr * mx < 0) mx = dr * 0.4; }
    else if (has && !m.crossed && u > -1.5 && u < 0 && m.countHalf(this.t, true) >= RULES.maxAttackHalf) mx = 0;
    c.mx = mx; c.mz = mz; if (has) c.face = null;
    if (br.act) { c.act = br.act; br.act = ''; if (c.act === 'dodge') { const s = br.side * dr, g = m.goalX(this.t); const a = heading(g - p.x, -p.z); if (c.target === 1000) { c.mx = Math.cos(p.face) * 0.6 - Math.sin(p.face) * s; c.mz = Math.sin(p.face) * 0.6 + Math.cos(p.face) * s; } void a; } }
    if (has && br.mode === 'shoot') { c.shoot = m.time < br.shootT; if (!c.shoot && p.st !== 'charge') br.mode = 'hold'; if (br.modeT > 2) br.mode = 'hold'; const gx = m.goalX(this.t); if (hyp(gx - p.x, p.z) < SHOT.diveRange && p.stamina > 0.3) c.sprint = c.sprint || hyp(p.vx, p.vz) > 6.5; }
    if (!has && b.mode === 'pass' && b.to === p.id && !br.quick && b.cT - m.time < 0.2) { br.quick = true; const gx = m.goalX(this.t), D = hyp(gx - b.cx, b.cz); if (D < 7.5 && xgAt(m, p, b.cx, b.cz) > AI.shootAt && m.rng.chance(0.75 * this.sk.vision)) { this.shoot(p, br, 0.4, 1, gx); br.mode = 'hold'; br.lx = 1; } else br.lx = 0; }
    if (b.mode !== 'pass') br.quick = false; if (!has && b.mode === 'pass' && b.to === p.id && br.lx === 1) { c.shoot = true; }
    return c;
  }
}
void DODGE;
