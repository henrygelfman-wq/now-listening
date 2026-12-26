// The whole game with no graphics: players, ball, rules and clocks at a fixed 60 Hz.
import { CHECK, DODGE, DT, FACEOFF, FIELD, GOALIE, GROUND, MOVE, PASS, PHYS, RULES, SHOT, WEATHER, type WeatherDef } from '../config';
import { RNG, clamp, clamp01, dist, heading, hyp, lerp, segDist, smooth, wrap } from '../core/math';
import type { DodgeKind, Person, Ratings, TeamDef } from '../data/teams';
import { flyStep, launch, launchBounce } from './physics';
import { TeamAI, xgAt } from './ai';
import { newCmd, newHuman, newStat, type Act, type Ball, type Cmd, type Ev, type FaceoffState, type Flag, type Flow, type FoMove, type HumanInput, type MatchOpts, type PenaltyRec, type Player, type St, type Stat, type TeamIdx } from './types';

/** Rating 40..99 to 0..1. */
export const n01 = (r: number) => clamp01((r - 40) / 58);
export const LOCKED: Record<St, boolean> = { free: false, dodge: false, charge: false, shoot: true, pass: true, fake: true, check: true, scoop: true, stumble: true, down: true, dive: true, save: true, faceoff: true, celebrate: true, sulk: false, box: true };
const FOMOVES: FoMove[] = ['clamp', 'rake', 'jump'];
/** clamp smothers rake, rake sweeps under jump, jump beats the clamp to the ball. */
export const BEATS: Record<FoMove, FoMove> = { clamp: 'rake', rake: 'jump', jump: 'clamp' };

export interface Ctrl { team: TeamIdx; pid: number; input: HumanInput; manualGoalie: boolean; cmd: Cmd; sinceSwitch: number; lockPid: number; assist: boolean }

export class Match {
  opts: MatchOpts; rng: RNG; wx: WeatherDef;
  teams: [TeamDef, TeamDef];
  players: Player[] = [];
  ball: Ball;
  score: [number, number] = [0, 0];
  byQuarter: [number[], number[]] = [[0, 0, 0, 0], [0, 0, 0, 0]];
  quarter = 1; clock: number; shotClock = RULES.shotClock; clearT = RULES.clearClock; crossed = false;
  dir: [1 | -1, 1 | -1] = [1, -1];
  poss: number = -1; lastPoss: number = -1; possT = 0;
  flow: Flow = 'faceoff'; flowT = 0; tick = 0; time = 0; playT = 0;
  fo: FaceoffState | null = null;
  pens: PenaltyRec[] = []; flag: Flag | null = null;
  restart: { team: TeamIdx; x: number; z: number; taker: number; why: string } | null = null;
  shield = 0; offT: [number, number] = [0, 0];
  events: Ev[] = []; log: { q: number; clock: number; team: TeamIdx; text: string; score: [number, number] }[] = [];
  stats = new Map<string, Stat>();
  tstats: [Stat, Stat] = [newStat(), newStat()];
  clears: [number, number][] = [[0, 0], [0, 0]]; manup: [number, number][] = [[0, 0], [0, 0]]; possTime: [number, number] = [0, 0];
  bench = new Map<string, number>();
  ai: [TeamAI, TeamAI]; ctrls: Ctrl[] = [];
  practice: boolean; shotLive = false; hornPending = false; lastPass: { from: number; to: number; t: number } | null = null;
  lastShot: Ball['shot'] = null;
  winner: TeamIdx | -1 = -1; wantReset = false; dribbleT = 0;

  constructor(o: MatchOpts) {
    this.opts = o; this.rng = new RNG(o.seed); this.wx = WEATHER[o.weather]; this.teams = [o.home, o.away];
    this.clock = o.quarterLen; this.practice = o.kind === 'practice';
    for (const team of [0, 1] as TeamIdx[]) {
      const R = this.teams[team].roster, by = (p: string) => R.filter(x => x.pos === p);
      const [A, M, D, G] = [by('A'), by('M'), by('D'), by('G')];
      const line = [...A, M[0], M[1], M[2], ...D, G[0]];
      for (let s = 0; s < 10; s++) this.players.push(this.mk(team * 10 + s, team, s, line[s]));
      for (const p of R) { this.bench.set(p.id, 1); this.stats.set(p.id, newStat()); }
    }
    if (o.active) for (const p of this.players) p.off = !o.active[p.team].includes(p.slot);
    this.ball = { x: 0, y: PHYS.ballR, z: 0, vx: 0, vy: 0, vz: 0, px: 0, py: 0, pz: 0, mode: 'dead', holder: -1, lastTeam: 0, lastP: -1, t: 0, from: -1, to: -1, cx: 0, cz: 0, cT: 0, shot: null, rolled: 0 };
    this.ai = [new TeamAI(this, 0), new TeamAI(this, 1)];
    if (!this.practice) this.startFaceoff();
    else { this.flow = 'play'; }
  }

  private mk(id: number, team: TeamIdx, slot: number, person: Person): Player {
    return { id, team, slot, person, x: 0, z: 0, vx: 0, vz: 0, px: 0, pz: 0, pface: 0, face: team ? Math.PI : 0, hand: person.hand, stamina: 1, st: 'free', t: 0, dur: 0, sub: '', charge: 0, aimZ: 0, aimY: 1, style: 0,
      passTo: -1, lob: false, released: false, dirX: 1, dirZ: 0, buf: '', bufT: 0, bufCmd: newCmd(), quickShot: false, quickPass: -1, cool: 0, checkCool: 0, dodgeN: 0, dodgeT: 9, lastDodge: '', guard: false, sprinting: false,
      checkHit: false, hitT: 9, catchT: 9, scoopT: 9, off: false, penalty: 0, want: null, creaseT: 0, carryT: 0, hold: 0, gk: { l: 0, y: 1.1, vl: 0, vy: 0, tl: 0, ty: 1.1, react: -1, f: 0, bite: 0 } };
  }

  // ---- lookups ------------------------------------------------------------
  goalX(attackTeam: number) { return this.dir[attackTeam] * FIELD.goalX; }
  bySlot(team: number, slot: number): Player { for (let i = team * 10; i < team * 10 + 10; i++) if (this.players[i].slot === slot) return this.players[i]; return this.players[team * 10]; }
  goalie(team: number) { return this.bySlot(team, 9); }
  holder(): Player | null { return this.ball.holder >= 0 ? this.players[this.ball.holder] : null; }
  live(p: Player) { return !p.off && p.penalty <= 0; }
  st(p: Player): Stat { return this.stats.get(p.person.id)!; }
  isPole(p: Player) { return p.person.pos === 'D' || p.person.pos === 'LSM'; }
  emit(k: string, e: Partial<Ev> = {}) { this.events.push({ k, ...e }); }
  man(team: number) { return this.pens.filter(p => p.team === team && p.left > 0).length; }
  /** 0 (alone) to 1+ (smothered). */
  pressure(p: Player): number {
    let s = 0;
    for (let i = (1 - p.team) * 10, e = i + 10; i < e; i++) { const o = this.players[i]; if (!this.live(o) || o.slot === 9 || o.st === 'down') continue; const d = hyp(o.x - p.x, o.z - p.z); if (d < 3) s += clamp01(1 - (d - 0.9) / 2.1); }
    return s;
  }
  nearestOpp(p: { x: number; z: number; team: number }, skipGoalie = true): [Player | null, number] {
    let b: Player | null = null, bd = 99;
    for (let i = (1 - p.team) * 10, e = i + 10; i < e; i++) { const o = this.players[i]; if (!this.live(o) || (skipGoalie && o.slot === 9)) continue; const d = hyp(o.x - p.x, o.z - p.z); if (d < bd) { bd = d; b = o; } }
    return [b, bd];
  }
  topSpeed(p: Player, sprint: boolean, carrying: boolean): number {
    const r = p.person.r;
    let v = sprint ? lerp(MOVE.sprintMin, MOVE.sprintMax, n01(r.speed)) : MOVE.jog + n01(r.speed) * 0.5;
    if (p.stamina < MOVE.tiredAt) v *= 1 - MOVE.tiredSlow * (1 - p.stamina / MOVE.tiredAt);
    if (carrying) v *= MOVE.carrier;
    if (p.slot === 9) v *= MOVE.goalie; else if (this.isPole(p)) v *= MOVE.longPole;
    return v * lerp(1, this.wx.grip, 0.35);
  }

  // ---- setup --------------------------------------------------------------
  place(p: Player, x: number, z: number, face?: number) {
    p.x = p.px = x; p.z = p.pz = z; p.vx = p.vz = 0; if (face !== undefined) p.face = p.pface = face;
    p.st = 'free'; p.t = 0; p.charge = 0; p.buf = ''; p.quickShot = false; p.quickPass = -1; p.creaseT = 0;
  }
  setState(p: Player, st: St, dur: number, sub = '') { p.st = st; p.t = 0; p.dur = dur; p.sub = sub; p.released = false; p.checkHit = false; }

  startFaceoff() {
    this.flow = 'faceoff'; this.flowT = 0; this.restart = null; this.flag = null; this.poss = -1; this.crossed = false; this.shotLive = false;
    this.shotClock = RULES.shotClock;
    for (const t of [0, 1] as TeamIdx[]) {
      const d = this.dir[t], R = this.teams[t].roster;
      const swap = (slot: number, pos: string) => { const p = this.bySlot(t, slot); const per = R.find(x => x.pos === pos)!; if (!this.players.some(q => q.team === t && q.person === per) && p.penalty <= 0) this.subIn(p, per); };
      this.lineChange(t);
      swap(3, 'FO'); swap(5, 'LSM');
      const spots: [number, number][] = [[21.5, -13], [24, 0], [21.5, 13], [-0.62, 0], [-3.5, -20], [-3.5, 20], [-22, -13], [-25, 0], [-22, 13], [-38.7, 0]];
      for (let s = 0; s < 10; s++) {
        const p = this.bySlot(t, s); p.want = null;
        if (p.off) continue;
        if (p.penalty > 0) { this.place(p, t ? 2.2 : -2.2, FIELD.benchZ - 1.2, -Math.PI / 2); p.st = 'box'; continue; }
        const [sx, sz] = spots[s];
        this.place(p, d * sx, d * sz, d > 0 ? 0 : Math.PI);
        if (s === 4 || s === 5) p.face = p.pface = heading(-p.x, -p.z);
      }
    }
    const men: [number, number] = [this.foMan(0), this.foMan(1)];
    for (const t of [0, 1]) { const p = this.players[men[t]]; this.place(p, this.dir[t] * -0.62, 0, this.dir[t] > 0 ? 0 : Math.PI); this.setState(p, 'faceoff', 99); }
    const b = this.ball; Object.assign(b, { x: 0, y: PHYS.ballR, z: 0, px: 0, py: PHYS.ballR, pz: 0, vx: 0, vy: 0, vz: 0, mode: 'dead', holder: -1, shot: null, from: -1, to: -1 });
    const tell: [FoMove, FoMove] = ['clamp', 'clamp'], plan: [FoMove, number][] = [];
    for (const t of [0, 1] as TeamIdx[]) {
      const mv = this.rng.chance(0.42) ? 'clamp' : this.rng.chance(0.5) ? 'rake' : 'jump';
      const sk = this.opts.skill[t];
      plan.push([mv, Math.max(0.1, sk.faceoff + this.rng.gauss() * 0.05 - n01(this.players[men[t]].person.r.faceoff) * 0.04)]);
      tell[t] = this.rng.chance(FACEOFF.tellTruth) ? mv : this.rng.pick(FOMOVES);
    }
    this.fo = { phase: 'set', t: 0, whistle: this.rng.range(FACEOFF.setMin, FACEOFF.setMax) + 0.5, men, move: [null, null], at: [9, 9], tell, plan, winner: -1, clean: false, x: 0 };
    this.emit('faceoffSet');
    for (const c of this.ctrls) { c.pid = men[c.team]; c.sinceSwitch = 9; }
    for (const c of this.ctrls) if (this.ctrls.some(o => o !== c && o.team === c.team && o.pid === c.pid)) this.ctrls.filter(o => o.team === c.team)[1].pid = this.bySlot(c.team, 4).id;
    this.ai[0].reset(); this.ai[1].reset();
  }
  private foMan(t: number): number { for (const s of [3, 4, 5]) { const p = this.bySlot(t, s); if (this.live(p)) return p.id; } return this.bySlot(t, 0).id; }

  /** Rest tired midfielders: the fresher line goes out. */
  private lineChange(t: TeamIdx) {
    const M = this.teams[t].roster.filter(p => p.pos === 'M'); const on = new Set(this.players.filter(p => p.team === t).map(p => p.person));
    for (const s of [3, 4, 5]) {
      const p = this.bySlot(t, s); if (p.penalty > 0 || p.off) continue;
      const need = p.person.pos !== 'M' || p.stamina < 0.55;
      if (!need) continue;
      const best = M.filter(m => !on.has(m)).sort((a, b) => (this.bench.get(b.id)! * 30 + b.ovr) - (this.bench.get(a.id)! * 30 + a.ovr))[0];
      if (best && (p.person.pos !== 'M' || this.bench.get(best.id)! > p.stamina + 0.15)) { on.delete(p.person); this.subIn(p, best); on.add(best); }
    }
  }
  subIn(p: Player, per: Person) {
    this.bench.set(p.person.id, p.stamina); p.person = per; p.stamina = this.bench.get(per.id) ?? 1; p.hand = per.hand; p.want = null; p.lastDodge = ''; p.dodgeN = 0;
    this.emit('sub', { p: p.id, team: p.team });
  }

  // ---- main step ----------------------------------------------------------
  step() {
    this.events.length = 0; this.tick++; this.time += DT; this.flowT += DT;
    for (const p of this.players) { p.px = p.x; p.pz = p.z; p.pface = p.face; }
    const b = this.ball; b.px = b.x; b.py = b.y; b.pz = b.z;
    this.controls();
    this.ai[this.tick & 1].think();
    for (const p of this.players) {
      if (p.off) continue;
      const c = this.ctrls.find(q => q.pid === p.id);
      this.updatePlayer(p, c ? c.cmd : this.ai[p.team].drive(p));
    }
    this.collide();
    this.updateBall();
    this.flowStep();
  }

  // ---- human control ------------------------------------------------------
  addCtrl(team: TeamIdx, o: Partial<Ctrl> = {}): Ctrl {
    const c: Ctrl = { team, pid: this.fo ? this.fo.men[team] : this.bySlot(team, 0).id, input: newHuman(), manualGoalie: false, cmd: newCmd(), sinceSwitch: 9, lockPid: -1, assist: true, ...o };
    if (this.ctrls.some(x => x.pid === c.pid)) c.pid = this.bySlot(team, 4).id;
    this.ctrls.push(c); return c;
  }
  private taken(pid: number, c: Ctrl) { return this.ctrls.some(o => o !== c && o.pid === pid); }
  switchTo(c: Ctrl, pid: number) { if (pid < 0 || pid === c.pid || this.taken(pid, c) || this.players[pid].off) return; c.pid = pid; c.sinceSwitch = 0; this.emit('switch', { p: pid, team: c.team }); }
  /** The most useful defender to take over: close to the ball, preferably between it and the goal. */
  bestSwitch(c: Ctrl, exclude: number): number {
    const b = this.ball, gx = -this.goalX(c.team); let best = -1, bs = 1e9;
    for (let i = c.team * 10; i < c.team * 10 + 10; i++) {
      const p = this.players[i]; if (!this.live(p) || p.slot === 9 || i === exclude || this.taken(i, c)) continue;
      const [ex, ez] = b.mode === 'pass' ? [b.cx, b.cz] : [b.x + b.vx * 0.2, b.z + b.vz * 0.2];
      const d = hyp(p.x - ex, p.z - ez); const side = hyp(p.x - gx, p.z) > hyp(ex - gx, ez) + 1 ? 3 : 0;
      const s = d + side + (p.st === 'down' || p.st === 'stumble' ? 5 : 0); if (s < bs) { bs = s; best = i; }
    }
    return best;
  }
  private controls() {
    const b = this.ball, h = this.holder();
    for (const c of this.ctrls) {
      const I = c.input; c.sinceSwitch += DT;
      if (c.lockPid >= 0) c.pid = c.lockPid;
      else {
        const cur = this.players[c.pid];
        if (this.flow === 'dead' && this.restart?.team === c.team) this.switchTo(c, this.restart.taker);
        else if (h && h.team === c.team && h.id !== c.pid && !this.taken(h.id, c)) this.switchTo(c, h.id);
        else if (b.mode === 'pass' && b.to >= 0 && this.players[b.to].team === c.team && b.to !== c.pid && !this.taken(b.to, c)) this.switchTo(c, b.to);
        else if (I.switchP && !(h && h.id === c.pid)) this.switchTo(c, this.bestSwitch(c, c.pid));
        else if (!this.live(cur) || (cur.slot === 9 && b.holder !== cur.id && !(b.mode === 'loose' && dist(cur, b) < 4))) this.switchTo(c, this.bestSwitch(c, c.pid));
        else if (b.mode === 'loose' && this.flow === 'play' && c.sinceSwitch > 0.7) {
          const n = this.bestSwitch(c, -1);
          if (n >= 0 && n !== c.pid && dist(this.players[n], b) + 3.5 < dist(cur, b)) this.switchTo(c, n);
        }
      }
      if (I.pick) this.ai[c.team].callPick(c.pid);
      if (I.slide) this.ai[c.team].callSlide();
      this.humanCmd(c, I, c.cmd);
      I.act = ''; I.switchP = I.pick = I.slide = false; I.slot = -1;
    }
  }
  private humanCmd(c: Ctrl, I: HumanInput, o: Cmd) {
    const p = this.players[c.pid], b = this.ball, has = b.holder === p.id;
    o.mx = I.mx; o.mz = I.mz; o.sprint = I.sprint; o.guard = I.guard; o.face = null; o.shoot = I.shoot; o.aimZ = I.aimZ; o.aimY = I.aimY; o.style = I.style; o.act = I.act; o.lob = I.lob; o.target = -1;
    const moving = hyp(I.mx, I.mz) > 0.15;
    if (this.flow === 'faceoff' && this.fo) { if (I.fo) this.foInput(c.team, I.fo, p.id); if (!this.fo) return; if (p.id !== this.fo.men[c.team]) { const a = this.ai[c.team].drive(p); if (!moving) Object.assign(o, a); } return; }
    // Help the player to the ball when a pass or restart is on its way and the stick is neutral.
    if (this.flow === 'dead' || (b.mode === 'pass' && b.to === p.id)) {
      const a = this.ai[c.team].drive(p);
      if (!moving || this.flow === 'dead') { o.mx = a.mx; o.mz = a.mz; o.sprint = a.sprint; }
      else {
        // A stick still held from before the pass must not run the receiver off it: the less time to spare, the less it counts.
        const need = dist(p, { x: b.cx, z: b.cz }) / Math.max(0.12, b.cT - this.time), k = b.t < 0.3 ? 0 : 0.55 * clamp01(1 - (need - 1) / 4);
        o.mx = o.mx * k + a.mx * (1 - k); o.mz = o.mz * k + a.mz * (1 - k); if (a.sprint && k < 0.3) o.sprint = true;
      }
    } else if (b.mode === 'loose' && this.flow === 'play') {
      const d = dist(p, b);
      if (moving && d < 3.2 && (b.x - p.x) * I.mx + (b.z - p.z) * I.mz > 0) { const k = 0.55; o.mx = o.mx * (1 - k) + ((b.x + b.vx * 0.1 - p.x) / d) * k; o.mz = o.mz * (1 - k) + ((b.z + b.vz * 0.1 - p.z) / d) * k; }
      if (d < GROUND.reach * 0.72 && !o.act && !o.guard) o.act = 'scoop';
    }
    const def = b.holder >= 0 && this.players[b.holder].team !== p.team ? this.players[b.holder] : null;
    if (def && (o.guard || dist(p, def) < 3.4)) o.face = heading(def.x - p.x, def.z - p.z);
    if (has && o.act === 'pass') o.target = I.slot >= 0 && I.slot < 10 ? this.bySlot(p.team, I.slot).id : this.aimTarget(p, I.aim ?? (moving ? heading(I.mx, I.mz) : p.face));
    if (!has && (o.act === 'pass')) o.target = I.slot >= 0 && I.slot < 10 ? this.bySlot(p.team, I.slot).id : this.aimTarget(p, I.aim ?? (moving ? heading(I.mx, I.mz) : p.face));
    if (has && o.act === 'dodge' && I.slot >= 1000) o.target = I.slot;
    if (o.target === p.id) o.target = -1;
    if (c.assist && !has && this.poss >= 0) {
      // Stop at midfield instead of handing over a cheap offside.
      const d = this.dir[p.team], ahead = d * p.x;
      if (ahead < 0 && ahead > -1.6 && d * o.mx > 0 && this.countHalf(p.team, true) >= RULES.maxAttackHalf) o.mx = 0;
      if (ahead > 0 && ahead < 1.6 && d * o.mx < 0 && this.countHalf(p.team, false) >= RULES.maxDefenseHalf) o.mx = 0;
    }
  }
  /** Teammate best matching an aim direction: angle first, then distance and openness. */
  aimTarget(p: Player, ang: number): number {
    let best = -1, bs = 1e9;
    for (let i = p.team * 10; i < p.team * 10 + 10; i++) {
      const q = this.players[i]; if (q === p || !this.live(q)) continue;
      const dx = q.x + q.vx * 0.3 - p.x, dz = q.z + q.vz * 0.3 - p.z, d = hyp(dx, dz); const a = Math.abs(wrap(heading(dx, dz) - ang));
      const s = a * 9 + d * 0.09 + Math.max(0, d - 32) * 0.6 + this.pressure(q) * 0.8 + (q.slot === 9 ? 6 : 0);
      if (s < bs) { bs = s; best = i; }
    }
    return best;
  }

  countHalf(team: number, attack: boolean): number {
    let n = 0; const d = this.dir[team];
    for (let i = team * 10; i < team * 10 + 10; i++) { const p = this.players[i]; if (p.off) continue; if (p.penalty > 0) { if (!attack) n++; continue; } if ((d * p.x > 0) === attack) n++; }
    return n;
  }

  // ---- players ------------------------------------------------------------
  private updatePlayer(p: Player, c: Cmd) {
    const b = this.ball, has = b.holder === p.id;
    p.t += DT; p.cool = Math.max(0, p.cool - DT); p.checkCool = Math.max(0, p.checkCool - DT); p.dodgeT += DT; p.hitT += DT; p.catchT += DT; p.scoopT += DT;
    if (has) p.carryT += DT; else p.carryT = 0;
    if (p.penalty > 0) { this.walk(p, p.team ? 2.2 : -2.2, FIELD.benchZ - 1.2, 0.85); p.st = 'box'; return; }
    p.guard = c.guard && (p.st === 'free' || p.st === 'charge');

    // Buffered actions fire as soon as the body is free.
    if (c.act) { p.buf = c.act; p.bufT = 0.28; Object.assign(p.bufCmd, c); }
    if (p.bufT > 0) p.bufT -= DT; else p.buf = '';
    if (p.st !== 'free' && p.st !== 'faceoff' && p.t >= p.dur && p.st !== 'charge' && p.st !== 'sulk') { const was = p.st; this.setState(p, was === 'dive' ? 'down' : 'free', was === 'dive' ? 0.75 : 0); if (was === 'dive') p.dirX = Math.cos(p.face); }
    if (p.buf && this.tryAct(p, p.buf, p.bufCmd)) p.buf = '';

    // Shooting: hold to load, let go to rip.
    if (has) {
      if (p.quickShot) { p.quickShot = false; p.aimZ = c.aimZ; p.aimY = c.aimY; p.style = c.style; this.beginShot(p, true); }
      else if (c.shoot && (p.st === 'free' || (p.st === 'dodge' && p.t > p.dur * 0.55)) && this.flow === 'play' && this.shield <= 0.3) { this.setState(p, 'charge', 99); p.charge = 0; }
      if (p.st === 'charge') {
        p.charge += DT / SHOT.chargeTime; p.aimZ = c.aimZ; p.aimY = c.aimY; p.style = c.style;
        if ((!c.shoot && p.t >= SHOT.minWindup) || p.t > 2.2) this.beginShot(p, false, c.sprint);
      }
    } else {
      if (p.st === 'charge') this.setState(p, 'free', 0);
      p.quickShot = c.shoot && b.mode === 'pass' && b.to === p.id;
    }
    if (p.st === 'shoot' && !p.released && p.t >= SHOT.release) this.releaseShot(p);
    if (p.st === 'dive' && !p.released && p.t >= SHOT.release + 0.05) this.releaseShot(p);
    if (p.st === 'pass' && !p.released && p.t >= PASS.release) this.releasePass(p);
    if (p.st === 'check') this.checkStep(p);

    this.move(p, c, has);
  }

  private walk(p: Player, x: number, z: number, k: number) {
    const dx = x - p.x, dz = z - p.z, d = hyp(dx, dz), v = Math.min(d * 2, 6 * k);
    p.vx = d > 0.05 ? (dx / d) * v : 0; p.vz = d > 0.05 ? (dz / d) * v : 0; p.x += p.vx * DT; p.z += p.vz * DT;
    const f = d > 0.4 ? heading(dx, dz) : -Math.PI / 2; p.face += wrap(f - p.face) * 0.15;
  }

  private move(p: Player, c: Cmd, has: boolean) {
    const r = p.person.r; let mx = c.mx, mz = c.mz; const m = hyp(mx, mz); if (m > 1) { mx /= m; mz /= m; }
    const want = Math.min(1, m); let sprint = c.sprint && want > 0.5 && p.stamina > 0.02 && !c.guard; let ctl = 1, cap = 1;
    const grip = this.wx.grip;
    switch (p.st) {
      case 'charge': cap = MOVE.chargeMul; break;
      case 'shoot': cap = 0.6; ctl = 0.5; break;
      case 'pass': cap = 0.85; break;
      case 'fake': cap = 0.6; break;
      case 'check': { const C = CHECK[p.sub as 'poke'] as (typeof CHECK)['poke'] | undefined; cap = p.sub === 'body' ? 1.05 : !C ? 0.9 : p.t > C.wind + C.act ? 0.5 : 0.85; ctl = 0.6; break; }
      case 'scoop': cap = 0.88; break;
      case 'stumble': cap = 0.42; ctl = 0.4; break;
      case 'down': case 'celebrate': cap = p.st === 'celebrate' ? 0.55 : 0; ctl = 0.35; break;
      case 'dive': case 'faceoff': cap = 0; ctl = 0; break;
      case 'save': cap = 0.45; break;
    }
    if (p.st === 'dodge') {
      const D = DODGE[p.sub as DodgeKind], k = p.t / p.dur, ag = 0.88 + n01(r.agility) * 0.24;
      // Plant, then burst. The lateral part comes first and forward speed takes over.
      const lat = D.lat * ag * (k < 0.6 ? 1 : 1 - (k - 0.6) / 0.55), fwd = D.fwd * ag * (0.62 + 0.55 * k) * (p.sub === 'bull' ? 0.9 + 0.2 * n01(r.strength) : 1);
      const tx = p.dirX * fwd + p.gk.vl * lat, tz = p.dirZ * fwd + p.gk.vy * lat;
      const a = 0.24 * grip; p.vx += (tx - p.vx) * a; p.vz += (tz - p.vz) * a;
      if (want > 0.3) { p.vx += mx * 9 * DT; p.vz += mz * 9 * DT; }
    } else if (ctl > 0 || cap > 0) {
      let vmax = this.topSpeed(p, sprint, has) * cap;
      if (c.guard) vmax *= has ? 0.8 : MOVE.guard / 0.78;
      // Running backward or sideways is slower than running forward.
      if (want > 0.05) { const a = Math.abs(wrap(heading(mx, mz) - p.face)); vmax *= a > 2.1 ? MOVE.back : a > 1.05 ? MOVE.strafe : 1; }
      if (has && p.hitT < 0.3) vmax *= 0.72;
      const tx = mx * want * vmax, tz = mz * want * vmax; let ax = tx - p.vx, az = tz - p.vz; const al = hyp(ax, az);
      const accel = (want < 0.1 || tx * p.vx + tz * p.vz < 0 ? MOVE.brake : lerp(MOVE.accelMin, MOVE.accelMax, n01(r.accel)) * (c.guard && !has ? 1.35 : 1)) * ctl * grip * DT;
      if (al > accel) { ax *= accel / al; az *= accel / al; }
      p.vx += ax; p.vz += az;
    } else { const f = p.st === 'dive' ? 0.995 : 0.9; p.vx *= f; p.vz *= f; }

    const sp = hyp(p.vx, p.vz); p.sprinting = sprint && sp > 5.5;
    const rate = p.sprinting ? -MOVE.drain * (1.25 - 0.5 * n01(r.stamina)) : (sp < 1.5 ? MOVE.recoverIdle : MOVE.recover) * (0.75 + 0.5 * n01(r.stamina));
    if (this.flow === 'play' || rate > 0) p.stamina = clamp01(p.stamina + rate * DT);

    // Facing
    let f = p.face, turn = MOVE.turn;
    if (p.st === 'charge' || (p.st === 'shoot' && !p.released)) { f = heading(this.goalX(p.team) - p.x, -p.z); turn = 10; }
    else if (p.st === 'pass' && p.passTo >= 0) { f = heading(this.players[p.passTo].x - p.x, this.players[p.passTo].z - p.z); turn = 16; }
    else if (p.st === 'dodge' || p.st === 'dive' || p.st === 'down') { if (sp > 2 && p.sub !== 'roll') f = heading(p.vx, p.vz); turn = 6; }
    else if (c.face !== null) f = c.face;
    else if (has && c.guard) { const [o] = this.nearestOpp(p); if (o && dist(o, p) < 4) { f = heading(p.x - o.x, p.z - o.z) + p.hand * 0.55; turn = 8; } else if (want > 0.1) f = heading(mx, mz); }
    else if (want > 0.12) f = heading(mx, mz);
    if (p.st !== 'faceoff') p.face = wrap(p.face + clamp(wrap(f - p.face), -turn * DT, turn * DT));

    p.x += p.vx * DT; p.z += p.vz * DT;
    p.x = clamp(p.x, -FIELD.halfL - 2.5, FIELD.halfL + 2.5); p.z = clamp(p.z, -FIELD.halfW - 1.6, FIELD.benchZ - 1.5);
    // The goal frame and net are solid.
    for (const s of [-1, 1]) { const gx = s * (FIELD.goalX + 0.95), dx = p.x - gx, d = hyp(dx, p.z); if (d < 1.42) { const k = 1.42 / (d || 0.01); p.x = gx + dx * k; p.z *= k; } }
    if (this.flow === 'faceoff' && this.fo && this.fo.phase !== 'set' && p.slot !== 3) {
      const R = FIELD.restrain; if (p.slot < 3 || p.slot > 5) { const s = Math.sign(p.px) || 1; if (Math.abs(p.x) < R + 0.4) p.x = s * (R + 0.4); }
    }
  }

  private tryAct(p: Player, a: Act, c: Cmd): boolean {
    const b = this.ball, has = b.holder === p.id;
    const free = p.st === 'free' || p.st === 'charge' || (p.st === 'dodge' && p.t > p.dur * 0.5);
    if (this.flow !== 'play') return false;
    if (!has && a === 'pass' && b.mode === 'pass' && b.to === p.id) { p.quickPass = c.target; return true; }
    if (!free) return false;
    if (has) switch (a) {
      case 'pass': {
        const t = c.target; if (t < 0 || t === p.id || !this.live(this.players[t])) return true;
        this.setState(p, 'pass', PASS.dur); p.passTo = t; p.lob = c.lob; p.charge = 0; return true;
      }
      case 'dodge': return p.cool > 0 ? false : (this.dodge(p, c), true);
      case 'fake': this.setState(p, 'fake', 0.3); this.bite(p); this.emit('fake', { p: p.id }); return true;
      case 'hands': if (p.cool > 0) return false; p.hand = -p.hand as 1 | -1; p.cool = 0.22; this.emit('hands', { p: p.id }); return true;
      default: return true;
    }
    switch (a) {
      case 'poke': case 'slap': case 'body': case 'lift':
        if (p.checkCool > 0) return false;
        if (p.st !== 'free') return false;
        this.startCheck(p, a); return true;
      case 'scoop': return this.tryScoop(p, !!this.ctrls.find(q => q.pid === p.id && q.input.act === 'scoop'));
      case 'intercept': this.setState(p, 'check', 0.42, 'intercept'); p.dirX = Math.cos(p.face); p.dirZ = Math.sin(p.face); return true;
    }
    return true;
  }

  // ---- dodging ------------------------------------------------------------
  private dodge(p: Player, c: Cmd) {
    const m = hyp(c.mx, c.mz), f = p.face; let rel = m > 0.2 ? wrap(heading(c.mx, c.mz) - f) : 0;
    const speed = hyp(p.vx, p.vz);
    let kind: DodgeKind = Math.abs(rel) > 2.2 ? 'roll' : Math.abs(rel) > 0.6 ? 'split' : c.sprint && speed > 4 ? 'bull' : 'face';
    const code = c.target >= 1000 ? c.target - 1000 : -1; if (code >= 0) kind = (['split', 'roll', 'face', 'bull'] as DodgeKind[])[code % 10];
    const D = DODGE[kind];
    if (p.stamina < D.cost * 0.6) return;
    p.stamina = Math.max(0, p.stamina - D.cost);
    // Which way to go: the stick decides, else away from the nearest defender.
    const [o, od] = this.nearestOpp(p);
    let side = Math.abs(rel) > 0.3 && Math.abs(rel) < 2.9 ? Math.sign(rel) : o ? -Math.sign(wrap(heading(o.x - p.x, o.z - p.z) - f)) || p.hand : p.hand; if (code >= 10) side = code >= 20 ? -1 : 1;
    let base = f;
    if (kind === 'roll') base = m > 0.2 && Math.abs(rel) > 2.2 ? f + side * 0.35 : f;
    else if (kind === 'split' && m > 0.2) base = f + clamp(rel, -0.55, 0.55);
    p.dirX = Math.cos(base); p.dirZ = Math.sin(base);
    p.gk.vl = -Math.sin(f) * side; p.gk.vy = Math.cos(f) * side;   // lateral unit vector for the burst
    if (kind === p.lastDodge && p.dodgeT < DODGE.staleTime) p.dodgeN++; else p.dodgeN = p.dodgeT < DODGE.staleTime ? Math.max(0, p.dodgeN - 1) : 0;
    p.lastDodge = kind; p.dodgeT = 0; p.charge = 0;
    this.setState(p, 'dodge', D.dur, kind); p.cool = D.dur + DODGE.cooldown;
    if (kind === 'split' || kind === 'roll') p.hand = side as 1 | -1;
    this.emit('dodge', { p: p.id, s: kind });
    // Does it beat anyone?
    const lx = p.gk.vl, lz = p.gk.vy, R = p.person.r;
    for (let i = (1 - p.team) * 10, e = i + 10; i < e; i++) {
      const q = this.players[i]; if (!this.live(q) || q.slot === 9) continue; const d = dist(p, q); if (d > DODGE.range) continue;
      if (q.st === 'down' || q.st === 'stumble') continue;
      let s = D.power + 0.55 * (n01(kind === 'bull' ? R.strength : R.agility) - n01(kind === 'bull' ? q.person.r.strength : q.person.r.defense)) - p.dodgeN * DODGE.stale;
      const close = ((p.x - q.x) * q.vx + (p.z - q.z) * q.vz) / (d || 1);  // defender still charging in
      s += clamp(close, 0, 5) * 0.055; s -= clamp((q.vx * lx + q.vz * lz) * 0.05, -0.18, 0.18);
      if (q.st === 'check') s += kind === 'face' ? 0.42 : 0.3;
      if (q.guard) s -= 0.2;
      if (kind === 'roll' && d < 1.5) s += 0.12;
      if (kind === 'bull') s -= d > 1.6 ? 0.4 : 0;
      if (d > 1.9) s -= (d - 1.9) * 0.35;
      if (p.stamina < 0.25) s -= 0.1;
      if (this.rng.chance(clamp(s, 0.04, 0.9))) {
        const k = clamp01(s + this.rng.range(-0.2, 0.2)); this.setState(q, 'stumble', lerp(DODGE.beatMin, DODGE.beatMax, k), kind === 'bull' ? 'shove' : 'ankles');
        q.dirX = -lx; q.dirZ = -lz; if (kind !== 'bull') { q.vx = q.vx * 0.5 - lx * 2.2; q.vz = q.vz * 0.5 - lz * 2.2; } else { q.vx = p.dirX * 4; q.vz = p.dirZ * 4; }
        this.emit('beat', { p: p.id, q: q.id, s: kind, v: k });
      }
    }
  }
  private bite(p: Player) {
    const g = this.goalie(1 - p.team), gx = this.goalX(p.team);
    if (this.live(g) && hyp(p.x - gx, p.z) < 15 && this.rng.chance(0.62 - 0.45 * n01(g.person.r.goalie))) { g.gk.bite = 0.42; g.gk.tl = (this.rng.chance(0.5) ? 1 : -1) * 0.55; g.gk.ty = 0.5; this.emit('bite', { p: g.id }); }
    const [o, d] = this.nearestOpp(p);
    if (o && d < 3 && o.st === 'free' && this.rng.chance(0.42 - 0.35 * n01(o.person.r.defense))) { this.setState(o, 'stumble', 0.34, 'freeze'); this.emit('beat', { p: p.id, q: o.id, s: 'fake', v: 0.3 }); }
  }

  // ---- shooting -----------------------------------------------------------
  private beginShot(p: Player, quick: boolean, sprint = false) {
    const gx = this.goalX(p.team), d = hyp(p.x - gx, p.z), front = this.dir[p.team] * (gx - p.x);
    p.quickPass = quick ? -2 : -1;
    if (!quick && sprint && d < SHOT.diveRange && d > FIELD.crease - 0.3 && front > 0.2 && hyp(p.vx, p.vz) > 3.6) {
      this.setState(p, 'dive', 0.62); const a = heading(gx - p.x, -p.z * 0.4); p.dirX = Math.cos(a); p.dirZ = Math.sin(a);
      p.vx = p.dirX * 6.6 + p.vx * 0.3; p.vz = p.dirZ * 6.6 + p.vz * 0.3; this.emit('dive', { p: p.id });
    } else this.setState(p, 'shoot', SHOT.follow);
    this.emit('windup', { p: p.id });
  }
  /** Everything that spoils a shot, in one place. The HUD uses it to size the reticle. */
  shotSigma(p: Player, quick = false): number {
    const r = p.person.r, gx = this.goalX(p.team), d = hyp(gx - p.x, p.z), sp = hyp(p.vx, p.vz), pr = this.pressure(p);
    const set = sp < SHOT.setSpeed && pr < 0.18;
    let s = SHOT.sigma + SHOT.sigmaSkill * (1 - n01(r.shotAcc)) + SHOT.sigmaRun * clamp01((sp - 2) / 6) + SHOT.sigmaPressure * Math.min(1.4, pr) + SHOT.sigmaTired * clamp01(1 - p.stamina / 0.4) + SHOT.sigmaFar * Math.max(0, d - 10);
    s += SHOT.sigmaTurn * clamp01(Math.abs(wrap(heading(gx - p.x, -p.z) - p.face)) / 1.6);
    if (p.hand !== p.person.hand) s += SHOT.sigmaWeak * (1.3 - n01(r.offhand));
    if (quick) s += SHOT.quickSigma; else { if (p.charge < 0.5) s += 0.012 * (1 - p.charge * 2); if (p.charge > SHOT.overHold) s += SHOT.sigmaOver * Math.min(1.5, (p.charge - SHOT.overHold) * 1.6); }
    if (p.hitT < 0.4) s += 0.03;
    return set && !quick ? s * SHOT.setAcc : s;
  }
  private releaseShot(p: Player) {
    p.released = true; const b = this.ball; if (b.holder !== p.id) return;
    { const [o, od] = this.nearestOpp(p); if (o && od < SHOT.smotherR && o.st !== 'stumble' && this.shield <= 0 && this.rng.chance(SHOT.smother * (0.5 + n01(o.person.r.check)) * (1.5 - od / SHOT.smotherR) * (p.st === 'dive' ? 0.5 : 1))) { p.quickPass = -1; this.st(o).ct++; this.tstats[o.team].ct++; this.emit('strip', { p: o.id, q: p.id, x: p.x, z: p.z, s: 'smother' }); this.knock(p, Math.cos(p.face) * this.rng.range(1, 5), this.rng.range(-3, 3), 2); return; } }
    const quick = p.quickPass === -2; p.quickPass = -1; const r = p.person.r, gx = this.goalX(p.team), dv = this.dir[p.team];
    const d = hyp(gx - p.x, p.z), sp = hyp(p.vx, p.vz), set = sp < SHOT.setSpeed && this.pressure(p) < 0.18, bounce = p.aimY < 0, dive = p.st === 'dive';
    let v = lerp(SHOT.vMin, SHOT.vMax, clamp01(quick ? 0.75 : p.charge)) + SHOT.vPow * n01(r.shotPow) * clamp01(quick ? 0.7 : p.charge);
    v *= quick || dive ? SHOT.quickV : 1; v *= p.style === 1 ? SHOT.sideV : p.style === 2 ? SHOT.underV : 1; if (bounce) v *= SHOT.bounceV; if (set && !quick) v *= SHOT.setPow; v *= 0.9 + 0.1 * clamp01(p.stamina / 0.4);
    const s = this.shotSigma(p, quick) * d, tz = p.aimZ * FIELD.goalHalf + this.rng.gauss() * s, ty = p.aimY * FIELD.goalH + this.rng.gauss() * s * 0.72;
    const y0 = dive ? 1.1 : p.style === 1 ? 1.2 : p.style === 2 ? 0.5 : 2.15, sx = Math.cos(p.face), sz = Math.sin(p.face);
    const ox = p.x + sx * 0.45 - sz * 0.35 * p.hand, oz = p.z + sz * 0.45 + sx * 0.35 * p.hand;
    const L = bounce ? launchBounce(ox, y0, oz, gx, tz, clamp(1.1 + (1 + p.aimY) * 3.6 + this.rng.gauss() * s, 0.5, 6), v) : launch(ox, y0, oz, gx, Math.max(-0.3, ty), tz, v);
    b.x = b.px = ox; b.y = b.py = y0; b.z = b.pz = oz; b.vx = L[0]; b.vy = L[1]; b.vz = L[2];
    b.mode = 'shot'; b.holder = -1; b.t = 0; b.rolled = 0; b.lastTeam = p.team; b.lastP = p.id; b.from = p.id; b.to = -1;
    const g = this.goalie(1 - p.team), assist = this.lastPass && this.lastPass.to === p.id && this.time - this.lastPass.t < 5.5 ? this.lastPass.from : -1;
    b.shot = { by: p.id, team: p.team, x: p.x, z: p.z, speed: v, style: p.style, bounce, quick, dive, t: this.time, onGoal: false, touched: false, pipe: false, saved: false, xg: xgAt(this, p, p.x, p.z), dist: d, counted: false, assist };
    this.lastShot = b.shot; this.st(p).sh++; this.tstats[p.team].sh++; this.shotLive = true;
    this.emit('shot', { p: p.id, team: p.team, v: v * 2.045, x: ox, y: y0, z: oz, s: dive ? 'dive' : quick ? 'quick' : bounce ? 'bounce' : ['over', 'side', 'under'][p.style] });
    if (this.live(g)) this.readShot(g, p, bounce, quick);
    void dv;
  }
  /** Goalie sees the release, waits a human delay, then goes where he thinks it is headed. */
  private readShot(g: Player, p: Player, bounce: boolean, quick: boolean) {
    const b = this.ball, k = g.gk, sk = this.opts.skill[g.team], q = n01(g.person.r.goalie);
    k.f = heading(b.x - g.x, b.z - g.z);
    const s = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz }, fx = Math.cos(k.f), fz = Math.sin(k.f);
    let L = 0, Y = 1; for (let i = 0; i < 120; i++) { flyStep(s, this.wx.bounce, this.wx.roll); if ((s.x - g.x) * fx + (s.z - g.z) * fz <= 0.05) { L = -(s.x - g.x) * fz + (s.z - g.z) * fx; Y = s.y; break; } }
    let screens = 0; for (const o of this.players) if (o !== p && o !== g && this.live(o) && segDist(o.x, o.z, b.x, b.z, g.x, g.z)[0] < 0.55) screens++;
    const err = (0.24 - 0.13 * q) * (0.8 + 0.3 * sk.noise);
    k.tl = clamp(L + this.rng.gauss() * err * (bounce ? 1.5 : 1), -GOALIE.reach, GOALIE.reach); k.ty = clamp(Y + this.rng.gauss() * err * (bounce ? 1.6 : 0.9), 0.12, 2.05);
    k.react = Math.max(0.08, GOALIE.react - GOALIE.reactSkill * q + (sk.react - 0.23) * 0.13 + this.rng.gauss() * GOALIE.reactJit + (p.style === 1 ? SHOT.sideRead : p.style === 2 ? SHOT.underRead : 0) + (bounce ? SHOT.bounceRead : 0) + Math.min(2, screens) * GOALIE.screen + (quick ? 0.02 : 0) + (k.bite > 0 ? 0.12 : 0));
  }
  private goalieStick(g: Player) {
    const k = g.gk, b = this.ball, q = n01(g.person.r.goalie); k.bite = Math.max(0, k.bite - DT);
    let tl = 0, ty = 1.2, v = 5; const live = b.mode === 'shot' && b.shot!.team !== g.team;
    const c = this.ctrls.find(x => x.team === g.team && x.manualGoalie);
    if (live) {
      k.react -= DT;
      if (c) {
        // Manual saves: the stick goes where you point, as fast as the goalie's hands allow.
        const I = c.input, pushed = hyp(I.mx, I.mz) > 0.3 || I.shoot;
        if (pushed || Math.abs(I.aimZ) > 0.12 || Math.abs(I.aimY - 1) > 0.25) { const s = -Math.sin(k.f) * 0 + Math.cos(k.f); tl = clamp(I.aimZ * FIELD.goalHalf * Math.sign(s || 1) - (g.z * Math.sign(s || 1)), -GOALIE.reach, GOALIE.reach); ty = clamp(I.aimY * 2, 0.1, 2.05); v = GOALIE.stick + GOALIE.stickSkill * q; }
        else if (k.react < -0.09) { tl = k.tl; ty = k.ty; v = GOALIE.stick; }
      } else if (k.react <= 0) { tl = k.tl; ty = k.ty; v = GOALIE.stick + GOALIE.stickSkill * q; }
    } else if (k.bite > 0) { tl = k.tl; ty = k.ty; v = 7; }
    else k.f = wrap(k.f + clamp(wrap(heading(b.x - g.x, b.z - g.z) - k.f), -7 * DT, 7 * DT));
    const dl = tl - k.l, dy = ty - k.y, d = hyp(dl, dy), m = Math.min(d, v * DT); if (d > 1e-4) { k.l += (dl / d) * m; k.y += (dy / d) * m; }
    if (live && k.react <= 0 && Math.abs(k.tl) > 0.3) { // step to the ball
      const s = Math.sign(k.tl) * GOALIE.speed * 0.62 * DT; g.x += -Math.sin(k.f) * s; g.z += Math.cos(k.f) * s; k.l -= s; k.tl -= s;
    }
  }

  // ---- passing ------------------------------------------------------------
  private releasePass(p: Player) {
    p.released = true; const b = this.ball; if (b.holder !== p.id) return;
    const q = this.players[p.passTo], r = p.person.r, sx = Math.cos(p.face), sz = Math.sin(p.face);
    const ox = p.x + sx * 0.45 - sz * 0.3 * p.hand, oz = p.z + sz * 0.45 + sx * 0.3 * p.hand, y0 = 2.05;
    let tx = q.x, tz = q.z, T = 0, L: [number, number, number, number] = [0, 0, 0, 0]; const d0 = hyp(q.x - ox, q.z - oz);
    const v = p.lob ? Math.max(PASS.lobV, Math.sqrt(PHYS.g * d0) * 1.13) : clamp(PASS.vMin + d0 * 0.42, PASS.vMin, PASS.vMax);
    for (let i = 0; i < 4; i++) {
      const lead = clamp(T, 0, 1.3); tx = clamp(q.x + q.vx * lead * 0.92, -FIELD.halfL + 1, FIELD.halfL - 1); tz = clamp(q.z + q.vz * lead * 0.92, -FIELD.halfW + 1, FIELD.halfW - 1);
      L = launch(ox, y0, oz, tx, 1.75, tz, v); T = L[3];
    }
    const sp = hyp(p.vx, p.vz), s = PASS.sigma + PASS.sigmaSkill * (1 - n01(r.pass)) + PASS.sigmaPressure * Math.min(1.3, this.pressure(p)) + PASS.sigmaRun * clamp01(sp / 8) + this.wx.ballSlip * 0.3;
    const e = this.rng.gauss() * s * 0.8, c = Math.cos(e), n = Math.sin(e); [L[0], L[2]] = [L[0] * c - L[2] * n, L[0] * n + L[2] * c]; L[1] += this.rng.gauss() * s * v * 0.45;
    b.x = b.px = ox; b.y = b.py = y0; b.z = b.pz = oz; b.vx = L[0]; b.vy = L[1]; b.vz = L[2]; b.mode = 'pass'; b.holder = -1; b.t = 0; b.rolled = 0; b.from = p.id; b.to = q.id; b.lastTeam = p.team; b.lastP = p.id; b.shot = null;
    // Where it will really be catchable, errors included.
    const f = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz }; let bd = 99, bt = T;
    for (let i = 1; i < T * 60 + 20; i++) { flyStep(f, 1, 1); if (f.y < 2.5) { const dd = hyp(f.x - tx, f.z - tz); if (dd < bd) { bd = dd; b.cx = f.x; b.cz = f.z; bt = i * DT; } } if (f.y < 0.3) break; }
    b.cT = this.time + bt; this.lastPass = { from: p.id, to: q.id, t: this.time };
    this.st(p).ps++; this.tstats[p.team].ps++;
    this.emit('pass', { p: p.id, q: q.id, v, s: p.lob ? 'lob' : '' });
  }

  // ---- checks -------------------------------------------------------------
  private startCheck(p: Player, k: 'poke' | 'slap' | 'body' | 'lift') {
    const C = CHECK[k]; this.setState(p, 'check', C.wind + C.act + C.rec, k); p.checkCool = C.wind + C.act + C.rec + 0.12; p.stamina = Math.max(0, p.stamina - C.cost);
    const h = this.holder(), t = h && h.team !== p.team ? h : null;
    if (t) { const a = heading(t.x + t.vx * 0.1 - p.x, t.z + t.vz * 0.1 - p.z); if (Math.abs(wrap(a - p.face)) < 1.5) p.face = a; }
    p.dirX = Math.cos(p.face); p.dirZ = Math.sin(p.face);
    if (k === 'body') { const v = 8.2; p.vx = p.vx * 0.45 + p.dirX * v * 0.62; p.vz = p.vz * 0.45 + p.dirZ * v * 0.62; }
    this.emit('swing', { p: p.id, s: k });
  }
  private checkStep(p: Player) {
    if (p.sub === 'intercept' || p.checkHit) return;
    const k = p.sub as 'poke' | 'slap' | 'body' | 'lift', C = CHECK[k]; if (p.t < C.wind || p.t > C.wind + C.act || this.flow !== 'play') return;
    const b = this.ball, R = k === 'body' ? CHECK.reachBody : (this.isPole(p) ? CHECK.reachPole : CHECK.reachShort) + C.reach;
    const h = this.holder(); let t: Player | null = null;
    if (h && h.team !== p.team && dist(h, p) < R) t = h;
    else { // hitting a man near a loose ball, or a receiver as it arrives
      let bd = R; for (let i = (1 - p.team) * 10, e = i + 10; i < e; i++) { const o = this.players[i]; if (!this.live(o) || o.slot === 9) continue; const d = dist(o, p); if (d < bd && (k === 'body' || (b.to === o.id && dist(b, o) < 3))) { bd = d; t = o; } }
    }
    if (!t || Math.abs(wrap(heading(t.x - p.x, t.z - p.z) - p.face)) > 1.15) return;
    p.checkHit = true;
    if (t.slot === 9 && hyp(t.x - this.goalX(p.team), t.z) < FIELD.crease + 0.6) return;
    const has = t === h, r = p.person.r, q = t.person.r;
    const rel = Math.abs(wrap(heading(p.x - t.x, p.z - t.z) - t.face)); // 0 = he sees it, pi = from behind
    const behind = rel > 2.25, nearBall = has || (b.mode === 'loose' && hyp(b.x - p.x, b.z - p.z) < CHECK.looseRadius) || (b.to === t.id && hyp(b.x - t.x, b.z - t.z) < CHECK.looseRadius);
    if (this.shield > 0) return;
    // Which side is the stick on? A check on that side has far more to hit.
    const side = Math.sin(wrap(heading(p.x - t.x, p.z - t.z) - t.face)) * t.hand;
    let s = C.base * (0.62 + 0.9 * n01(r.check)) * (1.3 - 0.62 * n01(q.hands)) * (1 + 0.32 * clamp(side, -1, 1));
    if (t.guard) s *= CHECK.guardMul; if (t.st === 'charge') s *= CHECK.chargeMul; if (t.st === 'dodge') s *= CHECK.dodgeMul; if (t.catchT < 0.35) s *= CHECK.catchMul; if (t.sprinting) s *= 1.12; if (t.st === 'fake') s *= 1.3;
    const close = Math.max(0, (p.vx - t.vx) * p.dirX + (p.vz - t.vz) * p.dirZ);
    let foul = C.foul * (behind ? CHECK.behindFoul : 1) * (t.guard && k === 'slap' ? 1.5 : 1) * (0.8 + 0.5 * p.person.t.aggr);
    this.emit('check', { p: p.id, q: t.id, s: k, x: (p.x + t.x) / 2, z: (p.z + t.z) / 2, v: close }); t.hitT = 0;
    if (k === 'body') {
      const pow = (0.36 + close * 0.1) * (0.7 + 0.7 * n01(r.strength)) / (0.7 + 0.6 * n01(q.strength)) * (t.guard ? 0.8 : 1);
      if (!nearBall) foul = 0.75; else if (behind) foul = Math.max(foul, 0.5);
      const push = 2.5 + pow * 5; t.vx += p.dirX * push; t.vz += p.dirZ * push; p.vx *= 0.35; p.vz *= 0.35;
      if (pow > 0.58 && this.rng.chance(pow - 0.18)) { this.setState(t, 'down', lerp(0.75, 1.25, clamp01(pow - 0.5)), 'hit'); t.dirX = p.dirX; t.dirZ = p.dirZ; this.emit('knockdown', { p: p.id, q: t.id, v: pow, x: t.x, z: t.z }); s = Math.max(s, 0.6); }
      else if (this.rng.chance(pow)) this.setState(t, 'stumble', 0.3 + pow * 0.3, 'hit');
      s *= 0.55 + pow * 0.8;
    }
    const loose = has && this.rng.chance(clamp(s, 0, 0.85));
    if (this.rng.chance(foul * (loose ? 0.45 : 1))) this.foul(p, t, k === 'slap' ? 'slash' : k === 'poke' ? (behind ? 'trip' : 'slash') : k === 'lift' ? 'hold' : behind || !nearBall ? (this.rng.chance(0.55) ? 'push' : 'illegal body check') : 'illegal body check');
    if (loose) { this.st(p).ct++; this.tstats[p.team].ct++; const a = p.face + this.rng.range(-1.3, 1.3); this.knock(t, Math.cos(a) * this.rng.range(2, 6), Math.sin(a) * this.rng.range(2, 6), this.rng.range(0.5, 4)); this.emit('strip', { p: p.id, q: t.id, x: t.x, z: t.z }); }
  }
  knock(p: Player, vx: number, vz: number, vy: number) {
    const b = this.ball; if (b.holder !== p.id) return;
    this.turnover(p); b.holder = -1; b.mode = 'loose'; b.vx = vx + p.vx * 0.3; b.vz = vz + p.vz * 0.3; b.vy = vy; b.y = 1.4; b.x = p.x + Math.cos(p.face) * 0.4; b.z = p.z + Math.sin(p.face) * 0.4; b.t = 0; b.rolled = 0; b.lastTeam = p.team; b.lastP = p.id; b.shot = null; b.to = -1; p.cool = Math.max(p.cool, 0.35);
    if (this.flag && this.flag.team !== p.team) this.whistleFlag();
  }
  private pendingTO: number = -1;
  private turnover(p: Player) { this.pendingTO = p.id; }

  // ---- penalties ----------------------------------------------------------
  foul(p: Player, victim: Player | null, kind: string) {
    if (this.practice || this.opts.penalties === false || this.flow !== 'play' || this.flag) return;
    const tech = kind === 'push' || kind === 'hold' || kind === 'offside', off = (1 - p.team) as TeamIdx;
    this.emit('flag', { p: p.id, team: p.team, s: kind, x: p.x, z: p.z });
    if (this.poss === off || (this.ball.mode === 'pass' && this.ball.lastTeam === off)) this.flag = { team: p.team, pid: p.id, kind, t: 0, tech };
    else { // loose ball or the fouling team has it: whistle now
      if (!tech) this.assess(p, kind, tech); else this.emit('call', { team: p.team, p: p.id, s: kind });
      this.setRestart(off, victim ? victim.x : p.x, victim ? victim.z : p.z, kind);
    }
  }
  private whistleFlag(at?: { x: number; z: number }) {
    const f = this.flag; if (!f) return; this.flag = null; const p = this.players[f.pid]; this.assess(p, f.kind, f.tech);
    this.setRestart((1 - f.team) as TeamIdx, at ? at.x : this.ball.x, at ? at.z : this.ball.z, f.kind);
  }
  private assess(p: Player, kind: string, tech: boolean) {
    this.st(p).pen++; this.tstats[p.team].pen++; const total = tech ? RULES.technical : RULES.personal;
    this.emit('call', { team: p.team, p: p.id, s: kind, v: total });
    if (this.man(p.team) >= 2) return;
    this.st(p).pim += total; this.tstats[p.team].pim += total;
    // The short side always plays a man down on defense, so a midfielder's spot is the one left empty.
    if (p.slot < 3 || p.slot === 9) {
      const m = [5, 4, 3].map(s => this.bySlot(p.team, s)).find(q => this.live(q));
      if (m) { if (p.slot === 9) p = m; else { const s = p.slot; p.slot = m.slot; m.slot = s; } }
    }
    if (this.ball.holder === p.id) { this.ball.holder = -1; this.ball.mode = 'dead'; }
    p.penalty = total; this.setState(p, 'box', 0); this.pens.push({ team: p.team, pid: p.id, person: p.person, kind, left: total, total, tech });
    this.manup[1 - p.team][1]++; this.log.push({ q: this.quarter, clock: this.clock, team: p.team, text: `${p.person.name}: ${kind} (${total === 30 ? '0:30' : '1:00'})`, score: [...this.score] });
  }
  private release(r: PenaltyRec) { r.left = 0; const p = this.players[r.pid]; p.penalty = 0; this.setState(p, 'free', 0); this.emit('released', { team: r.team, p: r.pid }); }

  // ---- dead balls ---------------------------------------------------------
  setRestart(team: TeamIdx, x: number, z: number, why: string) {
    if (this.flow === 'final' || this.practice) { this.wantReset = true; return; }
    this.flow = 'dead'; this.flowT = 0; this.shotLive = false;
    const b = this.ball; x = clamp(x, -FIELD.halfL + 1.2, FIELD.halfL - 1.2); z = clamp(z, -FIELD.halfW + 1.2, FIELD.halfW - 1.2);
    for (const s of [-1, 1]) if (hyp(x - s * FIELD.goalX, z) < 9) { const k = z === 0 ? 1 : Math.sign(z); z = k * 11; x = s * Math.min(Math.abs(x), 38); }
    if (this.poss !== team) this.newPoss(team, x);
    b.mode = 'dead'; b.holder = -1; b.shot = null; b.to = -1; b.x = b.px = x; b.z = b.pz = z; b.y = b.py = PHYS.ballR; b.vx = b.vy = b.vz = 0;
    let taker = -1, bd = 1e9; for (let i = team * 10; i < team * 10 + 10; i++) { const p = this.players[i]; if (!this.live(p) || (p.slot === 9 && Math.abs(x - p.x) > 8)) continue; const d = hyp(p.x - x, p.z - z) + (p.slot === 9 ? 4 : 0); if (d < bd) { bd = d; taker = i; } }
    this.restart = { team, x, z, taker, why }; for (const p of this.players) if (p.st !== 'box' && p.st !== 'down') { if (p.st === 'charge' || p.st === 'pass' || p.st === 'shoot') this.setState(p, 'free', 0); p.buf = ''; }
    this.emit('whistle', { team, s: why, x, z });
  }
  private newPoss(team: TeamIdx, x: number) {
    if (this.pendingTO >= 0 || this.poss === 1 - team) {
      const q = this.pendingTO >= 0 ? this.players[this.pendingTO] : this.players[this.ball.lastP]; const wasShot = !!this.ball.shot;
      if (q && q.team !== team && !wasShot) { this.st(q).to++; this.tstats[q.team].to++; }
    }
    this.pendingTO = -1;
    this.poss = team; this.lastPoss = team; this.possT = 0; this.shotClock = RULES.shotClock; this.clearT = RULES.clearClock; this.crossed = this.dir[team] * x > 0;
    if (!this.crossed) this.clears[team][1]++;
    this.lastPass = null; this.emit('poss', { team });
    for (const c of this.ctrls) if (c.team !== team && c.lockPid < 0) { const n = this.bestSwitch(c, -1); if (n >= 0) this.switchTo(c, n); }
  }
  /** A player takes control of the ball. */
  gain(p: Player, how: 'catch' | 'scoop' | 'pick' | 'save' | 'faceoff' | 'restart' | 'set') {
    const b = this.ball, was = b.mode, shot = b.shot, t = p.team; b.holder = p.id; b.mode = 'held'; b.to = -1; b.vx = b.vy = b.vz = 0; b.rolled = 0;
    if (this.flag && this.flag.team === t) { this.whistleFlag(); return; }
    if (this.poss !== t) { if (how === 'pick') { this.pendingTO = b.from; this.st(p).ct++; this.tstats[t].ct++; } this.newPoss(t, p.x); }
    else if (shot && shot.team === t && (shot.touched || shot.pipe)) { if (this.shotClock < RULES.shotReset) { this.shotClock = RULES.shotReset; this.emit('reset60', { team: t }); } }
    if (how === 'scoop' && was === 'loose') { this.st(p).gb++; this.tstats[t].gb++; }
    this.pendingTO = -1; b.shot = null; b.lastTeam = t; b.lastP = p.id; this.shotLive = false; p.carryT = 0;
    this.stickHead(p);
    this.emit(how, { p: p.id, team: t });
  }
  private stickHead(p: Player) {
    const b = this.ball, c = Math.cos(p.face), s = Math.sin(p.face); const f = p.st === 'charge' ? -0.35 : 0.3, l = 0.42 * p.hand * (p.guard ? 1.1 : 1);
    b.x = p.x + c * f - s * l; b.z = p.z + s * f + c * l; b.y = p.st === 'charge' && p.style === 2 ? 0.8 : p.slot === 9 ? 1.4 : 1.85;
  }

  private tryScoop(p: Player, timed: boolean): boolean {
    const b = this.ball; if (b.mode !== 'loose' || p.cool > 0) return false;
    const d = hyp(b.x - p.x, b.z - p.z), sp = hyp(b.vx, b.vz); if (d > GROUND.reach || b.y > 2.4 || sp > GROUND.maxSpeed) return false;
    const r = p.person.r; let crowd = 0; for (let i = (1 - p.team) * 10, e = i + 10; i < e; i++) { const o = this.players[i]; if (this.live(o) && dist(o, p) < 1.7 && o.st !== 'down') crowd += o.guard ? 1.7 : 1; }
    let s = GROUND.base + GROUND.skill * n01(r.ground) - GROUND.crowd * crowd + (timed ? GROUND.timed : 0) - sp * 0.017 - this.wx.ballSlip; if (p.slot === 9) s = Math.max(s, 0.85); if (b.y > 0.6) s -= 0.15;
    p.cool = GROUND.retry; p.scoopT = 0;
    if (this.rng.chance(clamp(s, 0.08, 0.97))) { this.setState(p, 'scoop', 0.26); this.gain(p, 'scoop'); }
    else { b.vx += p.vx * 0.45 + this.rng.range(-2, 2); b.vz += p.vz * 0.45 + this.rng.range(-2, 2); if (b.y < 0.3) b.vy = this.rng.range(0, 2); p.cool = GROUND.retry * 1.4; b.lastTeam = p.team; b.lastP = p.id; this.emit('muff', { p: p.id, x: b.x, z: b.z }); }
    return true;
  }

  // ---- contact ------------------------------------------------------------
  private mass(p: Player) { const has = this.ball.holder === p.id; return (0.75 + 0.6 * n01(p.person.r.strength)) * (p.st === 'dodge' && p.sub === 'bull' ? 1.9 : 1) * (p.guard ? (has ? 1.2 : 1.35) : 1) * (p.slot === 9 ? 3 : 1) * (p.st === 'stumble' ? 0.6 : 1) * (hyp(p.vx, p.vz) < 0.8 && !has ? 1.35 : 1); }
  private collide() {
    const P = this.players, R = MOVE.radius * 2;
    for (let i = 0; i < 20; i++) {
      const a = P[i]; if (!this.live(a) || a.st === 'down' || a.st === 'dive') continue;
      for (let j = i + 1; j < 20; j++) {
        const c = P[j]; if (!this.live(c) || c.st === 'down' || c.st === 'dive') continue;
        const dx = c.x - a.x, dz = c.z - a.z, rr = a.team === c.team ? R * 0.85 : R; if (dx > rr || dx < -rr || dz > rr || dz < -rr) continue;
        if (a.st === 'faceoff' && c.st === 'faceoff') continue;
        const d = hyp(dx, dz); if (d >= rr) continue; const nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0, ov = rr - d, ma = this.mass(a), mc = this.mass(c), k = mc / (ma + mc);
        a.x -= nx * ov * k; a.z -= nz * ov * k; c.x += nx * ov * (1 - k); c.z += nz * ov * (1 - k);
        const rv = (c.vx - a.vx) * nx + (c.vz - a.vz) * nz;
        if (rv < 0) { a.vx += nx * rv * k; a.vz += nz * rv * k; c.vx -= nx * rv * (1 - k); c.vz -= nz * rv * (1 - k); if (rv < -4.5 && a.team !== c.team) this.emit('bump', { p: a.id, q: c.id, v: -rv, x: a.x, z: a.z }); }
      }
    }
    // A beaten defender hanging on to his man gets called for it.
    const h = this.holder();
    if (h && this.flow === 'play' && this.tick % 6 === 0 && h.slot !== 9) for (let i = (1 - h.team) * 10, e = i + 10; i < e; i++) {
      const o = P[i]; if (!this.live(o)) continue; const d = dist(o, h), back = d < 1.02 && Math.abs(wrap(heading(o.x - h.x, o.z - h.z) - h.face)) > 2.3 && hyp(h.vx, h.vz) > 3;
      o.hold = back ? o.hold + 0.1 : Math.max(0, o.hold - 0.05); if (o.hold > 0.75) { o.hold = 0; if (this.rng.chance(0.09 + 0.1 * o.person.t.aggr)) this.foul(o, h, this.rng.chance(0.5) ? 'hold' : 'push'); }
    }
  }

  // ---- ball ---------------------------------------------------------------
  private updateBall() {
    const b = this.ball; b.t += DT; this.shield = Math.max(0, this.shield - DT);
    for (const t of [0, 1]) { const g = this.goalie(t); if (this.live(g)) this.goalieStick(g); }
    if (b.mode === 'held') { const h = this.players[b.holder]; if (h.quickPass >= 0 && h.st === 'free') { const q = h.quickPass; h.quickPass = -1; this.setState(h, 'pass', PASS.dur); h.passTo = q; h.lob = false; } this.stickHead(h); return; }
    if (b.mode === 'dead') return;
    const n = b.mode === 'shot' ? 2 : 1; void n;
    const ox = b.x, oy = b.y, oz = b.z;
    const hit = flyStep(b, this.wx.bounce * (b.mode === 'loose' ? this.rng.range(0.8, 1.1) : 1), this.wx.roll);
    if (hit > 1.5) this.emit('bounce', { x: b.x, z: b.z, v: hit });
    if (b.mode === 'net') { // tangled in the cord
      const s = Math.sign(b.x), u = Math.abs(b.x) - FIELD.goalX, w = FIELD.goalHalf * (1 - clamp01(u / FIELD.goalDepth)) - 0.06, dm = 0.86; b.vx *= dm; b.vz *= dm;
      if (Math.abs(b.z) > Math.max(0.05, w)) { b.z = Math.sign(b.z) * Math.max(0.05, w); b.vz *= -0.2; b.vx *= 0.6; } if (u > FIELD.goalDepth - 0.25) { b.x = s * (FIELD.goalX + FIELD.goalDepth - 0.25); b.vx *= -0.15; } if (u < 0.12) b.x = s * (FIELD.goalX + 0.12);
      const top = FIELD.goalH * (1 - clamp01(u / FIELD.goalDepth)) + 0.1; if (b.y > top) { b.y = top; b.vy = Math.min(0, b.vy); } return;
    }
    if (this.flow !== 'play' && this.flow !== 'faceoff' && !this.hornPending) return;
    if (this.goalStuff(ox, oy, oz)) return;
    if (b.mode === 'shot') this.shotContact(ox, oz); else if (b.mode === 'pass') this.passContact(); else this.looseContact();
  }

  /** Pipes, net and the goal mouth. Returns true if it was a goal. */
  private goalStuff(ox: number, oy: number, oz: number): boolean {
    const b = this.ball, s = Math.sign(b.x) || 1, gx = s * FIELD.goalX; if (Math.abs(b.x) < 36) return false;
    const R = FIELD.pipeR + PHYS.ballR; const u0 = s * ox - FIELD.goalX, u1 = s * b.x - FIELD.goalX;
    const ping = (nx: number, ny: number, nz: number) => {
      const dn = b.vx * nx + b.vy * ny + b.vz * nz; if (dn >= -0.5) return false; const e = 1 + PHYS.pipeRestitution; b.vx -= e * dn * nx; b.vy -= e * dn * ny; b.vz -= e * dn * nz; b.x = ox; b.y = oy; b.z = oz;
      this.emit('pipe', { x: gx, y: b.y, z: b.z, v: -dn }); if (b.shot) { b.shot.pipe = true; } if (b.mode !== 'loose') { b.mode = 'loose'; b.rolled = 0; } return true;
    };
    // Closest approach tells us if it hits; stepping back to the first touch gives the true bounce angle.
    const back = (d: number, t: number, len: number) => Math.max(0, t - Math.sqrt(Math.max(0, R * R - d * d)) / (len || 1));
    if (Math.min(oy, b.y) < FIELD.goalH + R) for (const z of [-1, 1]) {
      const [d, t0] = segDist(gx, z, ox, oz, b.x, b.z); if (d >= R || lerp(oy, b.y, t0) > FIELD.goalH + 0.04) continue;
      const t = back(d, t0, hyp(b.x - ox, b.z - oz)), cx = lerp(ox, b.x, t), cz = lerp(oz, b.z, t), l = hyp(cx - gx, cz - z) || 1; if (ping((cx - gx) / l, 0, (cz - z) / l)) return false;
    }
    const [db, tb] = segDist(gx, FIELD.goalH, ox, oy, b.x, b.y);
    if (db < R && Math.abs(lerp(oz, b.z, tb)) < 1) { const t = back(db, tb, hyp(b.x - ox, b.y - oy)), cx = lerp(ox, b.x, t), cy = lerp(oy, b.y, t), l = hyp(cx - gx, cy - FIELD.goalH) || 1; if (ping((cx - gx) / l, (cy - FIELD.goalH) / l, 0)) return false; }
    if (u0 <= 0 && u1 > 0) { const t = -u0 / (u1 - u0), cz = lerp(oz, b.z, t), cy = lerp(oy, b.y, t); if (Math.abs(cz) < FIELD.goalHalf && cy < FIELD.goalH) { this.goal(s); return true; } }
    // Outside of the net: a triangle in plan, sloping down to the back.
    if (u1 > 0 && u1 < FIELD.goalDepth && u0 > 0) { const w = FIELD.goalHalf * (1 - u1 / FIELD.goalDepth), top = FIELD.goalH * (1 - u1 / FIELD.goalDepth) + 0.12; if (Math.abs(b.z) < w && b.y < top) { { const wo = FIELD.goalHalf * (1 - u1 / FIELD.goalDepth) + 0.08; b.z = Math.sign(b.z || 1) * wo; b.x += s * 0.03; } const sl = hyp(b.vx, b.vz); b.vx = b.vx * -0.18 + s * 0.4; b.vz = Math.sign(b.z || 1) * (0.5 + sl * 0.12); b.vy *= 0.3; if (b.mode !== 'loose') { b.mode = 'loose'; b.rolled = 0; } if (sl > 2) this.emit('sidenet', { x: b.x, y: b.y, z: b.z }); } }
    return false;
  }

  private shotContact(ox: number, oz: number) {
    const b = this.ball, S = b.shot!, g = this.goalie(1 - S.team);
    if (this.live(g) && !S.saved && g.st !== 'down') {
      const k = g.gk, fx = Math.cos(k.f), fz = Math.sin(k.f), a0 = (ox - g.x) * fx + (oz - g.z) * fz, a1 = (b.x - g.x) * fx + (b.z - g.z) * fz;
      if (a0 > 0.05 && a1 <= 0.05) {
        const L = -(b.x - g.x) * fz + (b.z - g.z) * fx, Y = b.y, ds = hyp(L - k.l, Y - k.y), sp = hyp(b.vx, b.vz), q = n01(g.person.r.goalie);
        const inOut = (v: number, a: number, z: number) => 1 - smooth((v - a) / (z - a));
        const stick = Y < 2.35 && this.rng.chance((0.9 + 0.07 * q) * (1 - GOALIE.heat * clamp01((S.speed - 37) / 13)) * inOut(ds, GOALIE.catchIn, GOALIE.catchOut)), body = Y < 1.95 && this.rng.chance((Y < 0.65 ? 0.68 : 0.9) * inOut(Math.abs(L), GOALIE.bodyIn, GOALIE.bodyOut));
        if (stick || body) {
          S.saved = S.touched = true;
          const on = this.wouldScore(); if (on) { this.st(g).sv++; this.tstats[g.team].sv++; S.onGoal = true; this.countOn(S); }
          this.setState(g, 'save', 0.4, body && !stick ? 'body' : 'stick');
          this.emit('save', { p: g.id, q: S.by, v: S.speed * 2.045, s: ds > 0.05 && Math.abs(k.l) > 0.55 ? 'huge' : body && !stick ? 'body' : 'stick', x: b.x, y: b.y, z: b.z });
          if (this.rng.chance((stick ? 0.6 : 0.3) + 0.25 * q - clamp01((sp - 32) / 25) * 0.35)) { this.gain(g, 'save'); return; }
          const a = k.f + this.rng.range(-1.25, 1.25), v = this.rng.range(3.5, 9); b.vx = Math.cos(a) * v; b.vz = Math.sin(a) * v; b.vy = this.rng.range(0, 4.5); b.mode = 'loose'; b.rolled = 0; b.t = 0; b.lastTeam = g.team; b.lastP = g.id; return;
        }
      }
    }
    for (const p of this.players) {
      if (p.id === S.by || p.slot === 9 || !this.live(p) || (b.rolled >> p.id) & 1 || b.t < 0.04) continue;
      const d = segDist(p.x, p.z, ox, oz, b.x, b.z)[0]; if (d > 0.85) continue; const opp = p.team !== S.team;
      const low = p.st === 'down' || p.st === 'dive';
      if (d < 0.33 && b.y < (low ? 0.4 : 1.95)) { b.rolled |= 1 << p.id; if (this.rng.chance(opp ? 0.42 : 0.1)) { this.block(p, 0.2); return; } }
      else if (opp && !low && b.y > 0.5 && b.y < 2.6 && this.isPole(p) && d > 0.33) { b.rolled |= 1 << p.id; if (this.rng.chance(0.075)) { this.block(p, 0.5); return; } }
    }
    this.outCheck();
    if (b.mode === 'shot' && (b.t > 2.6 || hyp(b.vx, b.vz) < 9)) { b.mode = 'loose'; b.rolled = 0; }
  }
  private countOn(S: NonNullable<Ball['shot']>) { if (S.counted) return; S.counted = true; const p = this.players[S.by]; this.st(p).sog++; this.tstats[S.team].sog++; }
  /** Was the ball heading between the pipes? */
  private wouldScore(): boolean {
    const b = this.ball, s = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz }, dir = Math.sign(b.vx) || 1;
    for (let i = 0; i < 40; i++) { const x0 = s.x; flyStep(s, 1, 1); if (dir * x0 <= FIELD.goalX && dir * s.x > FIELD.goalX) return Math.abs(s.z) < 1.06 && s.y < 2.08; } return false;
  }
  private block(p: Player, keep: number) {
    const b = this.ball; this.emit('block', { p: p.id, x: b.x, y: b.y, z: b.z }); const a = Math.atan2(b.vz, b.vx) + Math.PI + this.rng.range(-1.2, 1.2), v = hyp(b.vx, b.vz) * keep * this.rng.range(0.5, 1.1) + 1;
    b.vx = Math.cos(a) * v; b.vz = Math.sin(a) * v; b.vy = this.rng.range(0, 5); b.mode = 'loose'; b.rolled = 0; b.t = 0; b.lastTeam = p.team; b.lastP = p.id; p.hitT = 0;
  }

  private passContact() {
    const b = this.ball, q = this.players[b.to], from = this.players[b.from]; const d = hyp(b.x - q.x, b.z - q.z);
    // Defenders in the lane get one honest chance each.
    if (b.t > PASS.pickReact) for (let i = (1 - from.team) * 10, e = i + 10; i < e; i++) {
      const o = this.players[i]; if (!this.live(o) || (b.rolled >> i) & 1 || o.st === 'down' || o.st === 'stumble') continue;
      const up = o.st === 'check' && o.sub === 'intercept', R = (this.isPole(o) ? PASS.pickRPole : PASS.pickR) + (up ? 0.35 : 0), dd = hyp(b.x - o.x, b.z - o.z);
      if (dd > R || b.y > (up ? 2.95 : 2.55)) continue; if (d < 0.8 && dd > d) continue;
      b.rolled |= 1 << i; const s = (up ? PASS.pickAct : PASS.pickBase) * (0.55 + 0.8 * n01(o.person.r.defense)) * (1.1 - hyp(b.vx, b.vz) / 60) * (dd < 0.6 ? 1.35 : 1);
      if (this.rng.chance(s)) {
        if (this.rng.chance(0.34 + 0.35 * n01(o.person.r.hands) + (up ? 0.12 : 0))) { this.gain(o, 'pick'); return; }
        this.emit('tip', { p: o.id, x: b.x, y: b.y, z: b.z }); this.pendingTO = b.from; b.vx = b.vx * 0.3 + this.rng.range(-4, 4); b.vz = b.vz * 0.3 + this.rng.range(-4, 4); b.vy = this.rng.range(0, 4); b.mode = 'loose'; b.rolled = 0; b.t = 0; b.lastTeam = o.team; b.lastP = o.id; return;
      }
    }
    const human = this.ctrls.some(c => c.pid === q.id), R = PASS.catchR + (human ? PASS.humanCatchBonus : 0);
    if (this.live(q) && q.st !== 'down' && d < R && b.y < PASS.catchH && !((b.rolled >> q.id) & 1)) {
      const closing = (q.x - b.x) * (b.vx - q.vx) + (q.z - b.z) * (b.vz - q.vz);
      if (d < 0.5 || closing <= 0) {
        b.rolled |= 1 << q.id; const pr = this.pressure(q), sp = hyp(b.vx, b.vz);
        const s = PASS.catchBase - PASS.catchPressure * Math.min(1.3, pr) - (1 - n01(q.person.r.hands)) * PASS.catchSkill - Math.max(0, d - 0.7) * 0.16 - Math.max(0, sp - 24) * 0.006 - (q.st === 'stumble' ? 0.3 : 0) - this.wx.ballSlip;
        if (this.rng.chance(s)) { q.catchT = 0; this.gain(q, 'catch'); if (!q.quickShot && q.quickPass >= 0) q.catchT = 0; this.st(from).pa++; this.tstats[from.team].pa++; return; }
        this.pendingTO = q.id; b.vx = b.vx * 0.22 + this.rng.range(-2.5, 2.5); b.vz = b.vz * 0.22 + this.rng.range(-2.5, 2.5); b.vy = this.rng.range(-1, 2.5); b.mode = 'loose'; b.rolled = 0; b.t = 0; b.lastP = q.id; q.cool = 0.3; this.emit('drop', { p: q.id, x: b.x, z: b.z }); return;
      }
    }
    this.outCheck();
    if (b.mode === 'pass' && (b.y < 0.2 || this.time > b.cT + 0.5)) { b.mode = 'loose'; b.rolled = 0; this.pendingTO = b.from; }
  }
  private looseContact() {
    const b = this.ball;
    if (this.flag && b.t > 0.05) { this.whistleFlag(); return; }
    // Goalies cover anything that comes to rest near the crease.
    for (const t of [0, 1]) { const g = this.goalie(t); if (this.live(g) && dist(g, b) < 1.1 && g.st !== 'save' && b.y < 1.8 && hyp(b.vx, b.vz) < 12) { if (this.tryScoop(g, true)) return; } }
    this.outCheck();
  }
  private outCheck() {
    const b = this.ball; if (Math.abs(b.x) <= FIELD.halfL && Math.abs(b.z) <= FIELD.halfW) return;
    if (this.practice) { this.wantReset = true; b.mode = 'dead'; return; }
    const x = clamp(b.x, -FIELD.halfL, FIELD.halfL), z = clamp(b.z, -FIELD.halfW, FIELD.halfW), S = b.shot;
    if (this.flag) { this.whistleFlag({ x: S ? S.x : x, z: S ? S.z : z }); return; }
    if (S) { // backed-up shot: closest player to the spot wins it
      let bd = 1e9, t: TeamIdx = S.team; for (const p of this.players) if (this.live(p) && p.slot !== 9) { const d = hyp(p.x - x, p.z - z); if (d < bd) { bd = d; t = p.team; } }
      this.emit('out', { team: t, s: t === S.team ? 'backed up' : 'shot wide', x, z }); if (t === S.team && (S.touched || S.pipe)) this.shotClock = Math.max(this.shotClock, RULES.shotReset);
      this.setRestart(t, x, z, t === S.team ? 'backed up' : 'shot out');
    } else { const t = (1 - b.lastTeam) as TeamIdx; if (this.poss === b.lastTeam) this.turnover(this.players[b.lastP]); this.emit('out', { team: t, s: 'out of bounds', x, z }); this.setRestart(t, x, z, 'out of bounds'); }
  }

  private goal(side: number) {
    const b = this.ball; const t: TeamIdx = this.dir[0] === side ? 0 : 1, S = b.shot && b.shot.team === t ? b.shot : null; b.mode = 'net';
    if (this.practice) { this.emit('goal', { team: t, p: S?.by ?? b.lastP, v: (S?.speed ?? 10) * 2.045, x: b.x, y: b.y, z: b.z }); if (S) { this.st(this.players[S.by]).g++; this.countOn(S); } this.score[t]++; this.wantReset = true; return; }
    const by = S ? this.players[S.by] : this.players[b.lastP].team === t ? this.players[b.lastP] : this.bySlot(t, 0); const g = this.goalie(1 - t);
    this.score[t]++; this.byQuarter[t][Math.min(this.quarter, 5) - 1] = (this.byQuarter[t][Math.min(this.quarter, 5) - 1] || 0) + 1;
    this.st(by).g++; this.tstats[t].g++; if (S) this.countOn(S); else { this.st(by).sh++; this.tstats[t].sh++; this.st(by).sog++; this.tstats[t].sog++; }
    this.st(g).ga++; this.tstats[1 - t].ga++;
    const as = S && S.assist >= 0 && S.assist !== by.id && this.players[S.assist].team === t ? this.players[S.assist] : null; if (as) { this.st(as).a++; this.tstats[t].a++; }
    const mu = this.man(1 - t) > this.man(t);
    if (mu) this.manup[t][0]++;
    this.log.push({ q: this.quarter, clock: this.clock, team: t, text: `${by.person.name}${as ? ` from ${as.person.name.split(' ')[1]}` : ', unassisted'}${mu ? ' (man-up)' : ''}`, score: [...this.score] });
    this.emit('goal', { team: t, p: by.id, q: as ? as.id : -1, v: (S?.speed ?? 10) * 2.045, x: b.x, y: b.y, z: b.z, s: mu ? 'manup' : '' });
    if (this.flag && this.flag.team !== t) { const f = this.flag; this.flag = null; if (!f.tech) this.assess(this.players[f.pid], f.kind, false); else this.emit('waved', {}); }
    const pen = this.pens.filter(p => p.team !== t && p.left > 0).sort((a, c) => a.left - c.left)[0]; if (pen && mu) this.release(pen);
    this.flow = 'goal'; this.flowT = 0; this.poss = -1; this.shotLive = false; this.flag = null;
    for (const p of this.players) { if (!this.live(p) || p.st === 'down' || p.st === 'dive') continue; if (p.team === t && (p === by || dist(p, by) < 18)) this.setState(p, 'celebrate', RULES.goalPause, String(this.rng.int(0, 2))); else if (p.team !== t) this.setState(p, 'sulk', 0); }
  }

  // ---- faceoff ------------------------------------------------------------
  foInput(team: TeamIdx, mv: FoMove, pid: number) {
    const f = this.fo; if (!f || f.move[team] || f.men[team] !== pid) return;
    if (f.phase === 'set') { if (f.t < 0.55) return; this.emit('falseStart', { team, p: pid }); this.fo = null; for (const m of f.men) this.setState(this.players[m], 'free', 0); this.setRestart((1 - team) as TeamIdx, 0, 0, 'false start'); return; }
    if (f.phase === 'live') { f.move[team] = mv; f.at[team] = f.t; this.emit('foMove', { team, p: pid, s: mv }); }
  }
  private faceoffStep() {
    const f = this.fo!; f.t += DT; const A = this.players[f.men[0]], B = this.players[f.men[1]];
    if (f.phase === 'set') { if (f.t >= f.whistle) { f.phase = 'live'; f.t = 0; this.emit('whistle', { s: 'faceoff' }); } return; }
    if (f.phase === 'live') {
      for (const t of [0, 1] as TeamIdx[]) if (!f.move[t] && !this.ctrls.some(c => c.pid === f.men[t]) && f.t >= f.plan[t][1]) { f.move[t] = f.plan[t][0]; f.at[t] = f.t; this.emit('foMove', { team: t, p: f.men[t], s: f.move[t]! }); }
      const first = Math.min(f.at[0], f.at[1]);
      if ((f.move[0] && f.move[1]) || f.t > first + 0.32 || f.t > FACEOFF.window) {
        const sc = [0, 1].map(t => { const m = f.move[t], o = f.move[1 - t], r = this.players[f.men[t]].person.r; if (!m) return -1; return -f.at[t] * 1.0 + (o && BEATS[m] === o ? FACEOFF.counter : 0) + FACEOFF.rating * n01(r.faceoff) + 0.05 * n01(r.strength) + this.rng.gauss() * FACEOFF.noise; });
        f.winner = sc[0] === sc[1] ? (this.rng.int(0, 1) as TeamIdx) : sc[0] > sc[1] ? 0 : 1; f.clean = Math.abs(sc[0] - sc[1]) > FACEOFF.cleanMargin; f.phase = 'clamp'; f.t = 0;
        this.emit('foWin', { team: f.winner, p: f.men[f.winner], s: f.clean ? 'clean' : 'scrum', v: f.at[f.winner] });
      }
      return;
    }
    if (f.t < (f.clean ? FACEOFF.clampTime * 0.6 : FACEOFF.clampTime)) return;
    const w = f.winner as TeamIdx, W = this.players[f.men[w]], l = this.players[f.men[1 - w]], b = this.ball; this.setState(A, 'free', 0); this.setState(B, 'free', 0);
    this.st(W).fow++; this.tstats[w].fow++; this.st(l).fol++; this.tstats[1 - w].fol++;
    this.flow = 'play'; this.flowT = 0; this.fo = null; const c = this.ctrls.find(q => q.pid === W.id), I = c?.input;
    if (f.clean) { b.mode = 'loose'; this.gain(W, 'faceoff'); this.setState(l, 'stumble', 0.55, 'shove'); W.vx = -this.dir[w] * 3; }
    else { let a = I && hyp(I.mx, I.mz) > 0.3 ? heading(I.mx, I.mz) : heading(-this.dir[w] * this.rng.range(0.2, 1), this.rng.pick([-1, 1])); a += this.rng.gauss() * 0.35; const v = this.rng.range(5, 9); b.mode = 'loose'; b.t = 0; b.rolled = 0; b.vx = Math.cos(a) * v; b.vz = Math.sin(a) * v; b.vy = 1.5; b.lastTeam = w; b.lastP = W.id; A.cool = B.cool = 0.4; }
  }

  // ---- flow, clocks and whistles ------------------------------------------
  private flowStep() {
    if (this.practice) { if (this.shotClock < 80) this.shotClock = 80; return; }
    if (this.flow === 'faceoff') { this.faceoffStep(); if (this.fo && this.fo.phase !== 'set') this.runClock(false); return; }
    if (this.flow === 'goal') { if (this.flowT > RULES.goalPause) { if (this.quarter > 4) this.finish(); else if (this.clock <= 0) this.endQuarter(); else this.startFaceoff(); } return; }
    if (this.flow === 'break') { if (this.flowT > RULES.quarterPause) { this.quarter++; this.dir = [-this.dir[0] as 1 | -1, -this.dir[1] as 1 | -1]; this.clock = this.quarter > 4 ? Math.max(this.opts.quarterLen, 120) : this.opts.quarterLen; this.emit('quarterStart', { v: this.quarter }); this.startFaceoff(); } return; }
    if (this.flow === 'final') return;
    if (this.flow === 'dead') {
      const r = this.restart!, p = this.players[r.taker], d = hyp(p.x - r.x, p.z - r.z);
      if (this.flowT > RULES.deadBallMin && (d < 1 || this.flowT > RULES.deadBallMax)) { if (d >= 1 && this.flowT <= RULES.deadBallMax + 2 && d > 6) return; this.flow = 'play'; this.flowT = 0; this.restart = null; this.shield = 0.85; this.gain(p, 'restart'); this.emit('play', {}); }
      return;
    }
    this.runClock(true); if (this.flow !== 'play') return;
    this.playT += DT; const b = this.ball, h = this.holder();
    if (this.flag) { this.flag.t += DT; if (this.flag.t > RULES.flagMaxPlayOn && b.mode === 'held') { this.whistleFlag(); return; } }
    if (h) {
      const d = this.dir[h.team];
      if (Math.abs(h.x) > FIELD.halfL || Math.abs(h.z) > FIELD.halfW) { this.turnover(h); this.emit('out', { team: (1 - h.team) as TeamIdx, s: 'stepped out', x: h.x, z: h.z }); this.setRestart((1 - h.team) as TeamIdx, h.x, h.z, 'out of bounds'); return; }
      if (!this.crossed && d * h.x > 0.3) { this.crossed = true; this.clears[h.team][0]++; this.emit('cleared', { team: h.team }); }
      else if (this.crossed && d * h.x < -0.6 && this.possT > 1) { this.turnover(h); this.emit('violation', { team: h.team, s: 'over and back' }); this.setRestart((1 - h.team) as TeamIdx, h.x, h.z, 'over and back'); return; }
      const cr = hyp(h.x - this.goalX(h.team), h.z) < FIELD.crease && h.st !== 'dive' && h.slot !== 9; h.creaseT = cr ? h.creaseT + DT : 0;
      if (h.creaseT > RULES.creaseGrace) { h.creaseT = 0; this.turnover(h); this.emit('violation', { team: h.team, p: h.id, s: 'crease violation' }); this.setRestart((1 - h.team) as TeamIdx, h.x, h.z, 'crease violation'); return; }
    }
    if (this.tick % 3 === 0) this.offside();
  }
  private offside() {
    for (const t of [0, 1] as TeamIdx[]) {
      const bad = this.countHalf(t, true) > RULES.maxAttackHalf || this.countHalf(t, false) > RULES.maxDefenseHalf; this.offT[t] = bad ? this.offT[t] + DT * 3 : 0;
      if (this.offT[t] > RULES.offsideGrace) {
        this.offT[t] = 0; const atk = this.countHalf(t, true) > RULES.maxAttackHalf; let c: Player | null = null; for (const p of this.players) if (p.team === t && this.live(p) && (this.dir[t] * p.x > 0) === atk && p.slot !== 9 && (!c || Math.abs(p.x) < Math.abs(c.x))) c = p;
        if (!c) return; if (this.poss === t) { const h = this.holder(); if (h) this.turnover(h); this.emit('violation', { team: t, p: c.id, s: 'offside' }); this.setRestart((1 - t) as TeamIdx, this.ball.x, this.ball.z, 'offside'); } else this.foul(c, null, 'offside'); return;
      }
    }
  }
  private runClock(shot: boolean) {
    const b = this.ball; this.clock -= DT; this.possT += DT;
    if (this.poss >= 0) this.possTime[this.poss] += DT;
    for (const [id, s] of this.bench) if (s < 1 && this.tick % 30 === 0 && !this.players.some(p => p.person.id === id)) this.bench.set(id, Math.min(1, s + 0.012));
    for (const r of this.pens) if (r.left > 0) { r.left -= DT; this.players[r.pid].penalty = Math.max(0.001, r.left); if (r.left <= 0) this.release(r); }
    if (this.pens.length && this.pens.every(r => r.left <= 0)) this.pens.length = 0;
    if (this.clock <= 0) {
      this.clock = 0; if (b.mode === 'shot') { if (!this.hornPending) this.emit('horn', {}); this.hornPending = true; return; }
      if (!this.hornPending) this.emit('horn', {}); this.hornPending = false; this.endQuarter(); return;
    }
    if (!shot || this.poss < 0) return;
    if (b.mode !== 'shot') {
      const was = this.shotClock; this.shotClock -= DT; if (this.shotClock <= 0 && this.clock > 0) { this.shotClock = 0; const t = this.poss as TeamIdx; this.emit('violation', { team: t, s: 'shot clock' }); this.emit('buzzer', {}); this.setRestart((1 - t) as TeamIdx, b.x, b.z, 'shot clock'); return; }
      if (Math.ceil(was) !== Math.ceil(this.shotClock) && this.shotClock < 10) this.emit('tick', { v: Math.ceil(this.shotClock) });
    }
    if (!this.crossed) { this.clearT -= DT; if (this.dir[this.poss] * b.x > 0.3) { this.crossed = true; this.clears[this.poss][0]++; this.emit('cleared', { team: this.poss as TeamIdx }); } else if (this.clearT <= 0 && this.clock > 0) { const t = this.poss as TeamIdx; this.emit('violation', { team: t, s: 'failed to clear' }); this.setRestart((1 - t) as TeamIdx, b.x, b.z, 'failed clear'); } }
  }
  private endQuarter() {
    this.hornPending = false; if (this.flag) { const f = this.flag; this.flag = null; this.assess(this.players[f.pid], f.kind, f.tech); }
    if (this.quarter >= 4 && this.score[0] !== this.score[1]) { this.finish(); return; }
    if (this.quarter >= 12) { this.finish(); return; }
    this.flow = 'break'; this.flowT = 0; this.shotLive = false; this.ball.holder = -1; this.ball.mode = 'dead'; this.poss = -1; for (const p of this.players) if (p.st !== 'box') this.setState(p, 'free', 0); this.emit('quarterEnd', { v: this.quarter });
  }
  private finish() { this.flow = 'final'; this.flowT = 0; this.ball.mode = this.ball.mode === 'net' ? 'net' : 'dead'; this.ball.holder = -1; this.winner = this.score[0] === this.score[1] ? -1 : this.score[0] > this.score[1] ? 0 : 1; for (const p of this.players) if (p.st !== 'box') this.setState(p, p.team === this.winner ? 'celebrate' : 'sulk', 999, String(this.rng.int(0, 2))); this.emit('final', { team: this.winner as TeamIdx }); }
}
export type { Ratings };
