// Practice drills and the tutorial. Both place players, watch what happens and reset.
import { FIELD } from '../config';
import { RNG, dist, heading, hyp } from '../core/math';
import type { Player } from '../sim/types';
import type { Match } from '../sim/match';
import { snd } from './audio';
import type { Game, Script } from './game';
import { store } from './settings';
import type { Action } from './settings';

const G0: [number, number] = [38.7, 0];
/** Put exactly these players on the field. Spots are for the team attacking +x. */
function setUp(m: Match, us: [number, number, number][], them: [number, number, number][]) {
  for (const p of m.players) { p.off = true; p.penalty = 0; } const put = (t: number, L: [number, number, number][]) => { for (const [s, x, z] of L) { const p = m.bySlot(t, s); p.off = false; m.place(p, x, z, t ? Math.PI : 0); p.stamina = 1; p.cool = 0; p.checkCool = 0; } }; put(0, us); put(1, them);
  const b = m.ball; b.mode = 'dead'; b.holder = -1; b.shot = null; b.x = b.px = 0; b.z = b.pz = 0; b.y = b.py = 0.04; b.vx = b.vy = b.vz = 0; m.dir[0] = 1; m.dir[1] = -1; m.flow = 'play'; m.wantReset = false; m.crossed = true; m.ai[0].reset(); m.ai[1].reset();
}
const give = (g: Game, slot: number) => { const p = g.m.bySlot(0, slot); g.m.gain(p, 'set'); g.seats[0].ctrl.pid = p.id; g.seats[0].ctrl.lockPid = -1; g.v.cut = true; return p; };
const roll = (m: Match, x: number, z: number, vx: number, vz: number) => { const b = m.ball; b.x = b.px = x; b.z = b.pz = z; b.y = b.py = 0.4; b.vx = vx; b.vz = vz; b.vy = 1; b.mode = 'loose'; b.holder = -1; b.t = 0; b.rolled = 0; };

export type DrillId = 'shooting' | 'dodging' | 'faceoffs' | 'free';
export const DRILLS: { id: DrillId; name: string; blurb: string; goal: string }[] = [
  { id: 'shooting', name: 'Shooting', blurb: 'You, a goalie and a new spot after every shot. Build a streak.', goal: 'Best streak' }, { id: 'dodging', name: 'Dodging', blurb: 'One defender between you and the cage. Ten seconds to beat them.', goal: 'Goals in a row' },
  { id: 'faceoffs', name: 'Faceoffs', blurb: 'Draw after draw against a rated specialist. Read the lean, beat the whistle.', goal: 'Wins in a row' }, { id: 'free', name: 'Free play', blurb: 'Settled six on six with no clock. Run your offense.', goal: 'Goals' },
];
export class Drill implements Script {
  private rng = new RNG(Date.now() >>> 0); private wait = 0; private made = 0; private tries = 0; private streak = 0; best = 0; private clock = 0; private over = true; private spot = 0; private msg = '';
  constructor(public id: DrillId) { this.best = store.get<number>('best.' + id) ?? 0; }
  start(g: Game) { g.hud.showBug = false; g.v.staffOn = false; if (this.id === 'faceoffs') { g.m.clock = 9999; } else this.reset(g); this.hud(g); }
  private reset(g: Game) {
    const m = g.m; this.over = false; this.clock = 0;
    if (this.id === 'shooting') { const S: [number, number][] = [[28, 0], [30, -9], [30, 9], [33, -11], [33, 11], [26, -5], [26, 6], [36, -7], [36, 8]]; this.spot = (this.spot + this.rng.int(1, S.length - 1)) % S.length; const [x, z] = S[this.spot]; setUp(m, [[4, x, z]], [[9, ...G0]]); give(g, 4); }
    else if (this.id === 'dodging') { const z = this.rng.range(-13, 13), x = this.rng.range(20, 26); setUp(m, [[3, x, z]], [[7, x + 4, z * 0.8], [9, ...G0]]); give(g, 3); }
    else { setUp(m, [[0, 43, -9], [1, 36, 0], [2, 32, 13], [3, 26, 0], [4, 28, -12], [5, 29, 13]], [[3, 30, 0], [4, 31, -9], [5, 32, 10], [6, 41, -6.5], [7, 37, 1], [8, 34, 10.5], [9, ...G0]]); give(g, 3); }
  }
  private done(g: Game, ok: boolean, why: string) { if (this.over) return; this.over = true; this.tries++; this.msg = why; if (ok) { this.made++; this.streak++; } else if (this.id !== 'free') this.streak = 0; const v = this.id === 'free' ? this.made : this.streak; if (v > this.best) { this.best = v; store.set('best.' + this.id, v); } this.wait = ok ? 1.5 : 1.15; g.hud.announce(why, this.streak > 2 ? `${this.streak} straight` : '', ok ? '#1f7a4d' : '#7a2f1f', 1.1); this.hud(g); }
  step(g: Game) {
    const m = g.m; if (this.id === 'faceoffs') { for (const e of m.events) if (e.k === 'foWin') this.done(g, e.team === 0, e.team === 0 ? (e.s === 'clean' ? 'Clean win' : 'Won the scrap') : 'Lost it'); else if (e.k === 'falseStart' && e.team === 0) this.done(g, false, 'Left early'); m.clock = 9999; if (this.over && m.flow !== 'faceoff') { this.wait -= 1 / 60; if (this.wait <= 0) { this.over = false; for (const p of m.players) m.setState(p, 'free', 0); m.startFaceoff(); } } return; }
    this.clock += 1 / 60; for (const e of m.events) { if (e.k === 'goal') this.done(g, true, `${Math.round(e.v!)} mph`); else if (e.k === 'save') this.done(g, false, 'Saved'); else if (e.k === 'pipe') this.msg = 'Pipe'; else if ((e.k === 'scoop' || e.k === 'pick') && m.players[e.p!].team === 1) this.done(g, false, e.k === 'pick' ? 'Picked off' : 'They have it'); }
    if (m.wantReset && !this.over) this.done(g, false, 'Wide'); if (this.id === 'dodging' && this.clock > 10 && m.ball.mode === 'held') this.done(g, false, 'Out of time'); if (this.id === 'shooting' && !this.over && m.ball.mode === 'loose' && m.ball.t > 1.6) this.done(g, false, 'Missed'); if (this.over && (this.wait -= 1 / 60) <= 0) { this.reset(g); this.hud(g); }
  }
  private hud(g: Game) { const D = DRILLS.find(d => d.id === this.id)!; g.hud.setObjective(`<h3>${D.name}</h3><dl><div><dt>${this.id === 'faceoffs' ? 'Won' : 'Goals'}</dt><dd>${this.made}<small>/${this.tries}</small></dd></div>${this.id === 'free' ? '' : `<div><dt>Streak</dt><dd>${this.streak}</dd></div>`}<div><dt>Best</dt><dd>${this.best}</dd></div>${this.id === 'dodging' ? `<div><dt>Time</dt><dd data-t>${Math.max(0, 10 - this.clock).toFixed(0)}</dd></div>` : ''}</dl>`); }
  frame(g: Game) { if (this.id === 'dodging' && !this.over) { const e = g.hud.objective.querySelector('[data-t]'); if (e) e.textContent = Math.max(0, Math.ceil(10 - this.clock)).toString(); } }
}

interface Step { title: string; text: (k: (a: Action) => string, g: Game) => string; need: number; begin: (g: Game) => void; on?: (g: Game, k: string, e: { p?: number; q?: number; team?: number; s?: string }) => number; tick?: (g: Game, dt: number) => number; retry?: (g: Game) => boolean; faceoff?: boolean }
const isMe = (g: Game, i?: number) => i !== undefined && g.m.players[i]?.team === 0;
const MARKS: [number, number][] = [[16, -8], [24, 7], [30, -6], [22, -14]];
export const STEPS: Step[] = [
  { title: 'Get moving', need: 4, text: (k, g) => (g.hub.device === 'pad' ? 'Run with the left stick.' : g.hub.device === 'touch' ? 'Drag on the left side to run.' : `Run with ${k('up')}${k('left')}${k('down')}${k('right')}.`) + ' Reach each ring.', begin: g => { setUp(g.m, [[4, 10, 0]], []); give(g, 4); g.v.marks = [{ x: MARKS[0][0], z: MARKS[0][1], r: 1.6, c: '#f2a33a' }]; }, tick: g => { const p = g.m.players[g.seats[0].ctrl.pid], q = g.v.marks[0]; if (q && hyp(p.x - q.x, p.z - q.z) < 1.8) { const n = MARKS.findIndex(k => k[0] === q.x) + 1; g.v.marks = n < MARKS.length ? [{ x: MARKS[n][0], z: MARKS[n][1], r: 1.6, c: '#f2a33a' }] : []; return 1; } return 0; } },
  { title: 'Sprint', need: 1, text: k => `${k('sprint')} to sprint. It burns the bar on your name plate, and tired players shoot badly. Cover some ground.`, begin: g => { setUp(g.m, [[4, 6, 0]], []); give(g, 4); g.v.marks = [{ x: 33, z: 8, r: 2.2, c: '#f2a33a' }]; }, tick: g => { const p = g.m.players[g.seats[0].ctrl.pid], q = g.v.marks[0]; return p.sprinting && q && hyp(p.x - q.x, p.z - q.z) < 3 ? 1 : 0; } },
  { title: 'Pass', need: 3, text: (k, g) => `Point at a teammate${g.hub.device === 'kb' ? ' with the mouse or by running toward them' : ''} and press ${k('pass')}. The dashed ring shows who gets it. ${k('lob')} throws it over a defender.`, begin: g => { setUp(g.m, [[0, 42, -10], [2, 33, 13], [3, 25, 0], [4, 28, -13], [5, 27, 13]], []); give(g, 3); }, on: (g, k, e) => (k === 'catch' && isMe(g, e.p) ? 1 : 0), retry: g => g.m.wantReset || (g.m.ball.mode === 'loose' && g.m.ball.t > 3) },
  { title: 'Shoot', need: 2, text: k => `Hold ${k('shoot')} to load, steer the ring to a corner, and let go when it turns green. Stand still for a harder, truer shot. Score twice.`, begin: g => { setUp(g.m, [[4, 29, -4]], [[9, ...G0]]); const q = g.m.bySlot(1, 9), was = q.person.r.goalie; q.person = { ...q.person, r: { ...q.person.r, goalie: was > 45 ? 45 : Math.max(5, was - 10) } }; give(g, 4); }, on: (_g, k) => (k === 'goal' ? 1 : 0), retry: g => g.m.wantReset || g.m.ball.holder >= 10 || (g.m.ball.mode === 'loose' && g.m.ball.t > 1.3) },
  { title: 'Beat your defender', need: 2, text: k => `Press ${k('dodge')} with a direction: across for a split, backward for a roll, forward for a face dodge, and sprinting forward to bull through. Go when they are close.`, begin: g => { setUp(g.m, [[3, 21, 0]], [[7, 25.5, 0]]); give(g, 3); }, on: (g, k, e) => (k === 'beat' && isMe(g, e.p) ? 1 : 0), retry: g => g.m.wantReset || g.m.ball.holder >= 10 || g.m.ball.mode === 'loose' || g.m.players[g.seats[0].ctrl.pid].x > 42 },
  { title: 'Ground ball', need: 2, text: k => `Run through a loose ball. Tap ${k('shoot')} as you reach it for a cleaner scoop, and hold ${k('protect')} to box out.`, begin: g => { setUp(g.m, [[4, 16, -6]], [[7, 30, 6]]); give(g, 4); g.m.ball.holder = -1; roll(g.m, 22, -4 + Math.random() * 8, 1.5, (Math.random() - 0.5) * 3); }, on: (g, k, e) => (k === 'scoop' && isMe(g, e.p) ? 1 : 0), retry: g => g.m.ball.mode === 'held' || g.m.wantReset },
  { title: 'Take it away', need: 1, text: k => `Stay between them and the goal. Hold ${k('protect')} to break down, then ${k('shoot')} to poke, ${k('pass')} to slap or ${k('body')} to body check. Slaps from behind draw flags. Knock it loose.`, begin: g => { setUp(g.m, [[7, -28, 0], [9, -38.7, 0]], [[4, -21, 1]]); g.m.gain(g.m.bySlot(1, 4), 'set'); g.seats[0].ctrl.pid = g.m.bySlot(0, 7).id; g.v.cut = true; }, on: (g, k, e) => ((k === 'strip' || k === 'pick' || k === 'scoop' || k === 'save') && isMe(g, e.p) ? 1 : 0), retry: g => g.m.wantReset || (g.m.ball.mode === 'loose' && g.m.ball.t > 4) || g.m.ball.holder === g.m.bySlot(0, 9).id },
  { title: 'Move it, then finish', need: 1, text: (k, g) => `Five on three. Draw a defender, find the open player, and finish. Hold ${k('shoot')} while a pass is coming for a quick stick.${g.hub.device === 'kb' ? ` ${k('icon1')} to ${k('icon6')} pass straight to a numbered player.` : ''}`, begin: g => { setUp(g.m, [[0, 43, -8], [1, 36, 2], [2, 34, 12], [3, 25, 0], [4, 28, -12]], [[6, 40, -5], [7, 35, 0], [8, 32, 8], [9, ...G0]]); give(g, 3); }, on: (_g, k) => (k === 'goal' ? 1 : 0), retry: g => g.m.wantReset || g.m.ball.holder >= 10 },
];
export class Tutorial implements Script {
  i = -1; n = 0; private wait = 0; private stuck = 0; private keep: Player['person'] | null = null; onDone: (() => void) | null = null; finished = false;
  start(g: Game) { g.hud.showBug = false; g.v.staffOn = false; this.keep = g.m.bySlot(1, 9).person; this.next(g); }
  next(g: Game) { this.i++; this.n = 0; g.v.marks = []; if (this.keep) g.m.bySlot(1, 9).person = this.keep; if (this.i >= STEPS.length) { this.finished = true; this.onDone?.(); return; } STEPS[this.i].begin(g); g.seats[0].ctrl.input.act = ''; this.wait = 0; this.stuck = 0; }
  skip(g: Game) { if (!this.finished) this.next(g); }
  step(g: Game) {
    if (this.finished) return; const S = STEPS[this.i]; if (this.wait > 0) { this.wait -= 1 / 60; if (this.wait <= 0) { if (this.n >= S.need) this.next(g); else S.begin(g); } return; }
    let k = S.tick?.(g, 1 / 60) ?? 0; if (S.on) for (const e of g.m.events) k += S.on(g, e.k, e); if (k) { this.n += k; snd.good(); if (this.n >= S.need) { g.hud.announce('Nice', S.title, '#1f7a4d', 1.1); this.wait = 1.2; return; } if (S.title === 'Shoot' || S.title === 'Ground ball') this.wait = 1.1; } if (S.retry?.(g)) { this.stuck += 1 / 60; if (this.stuck > 0.7) { this.stuck = 0; S.begin(g); } } else this.stuck = 0; if (S.title === 'Get moving' || S.title === 'Sprint') g.m.wantReset = false;
  }
  frame(g: Game) { if (this.finished) return; const S = STEPS[this.i], pips = Array.from({ length: S.need }, (_, i) => `<i class="${i < this.n ? 'on' : ''}"></i>`).join(''); g.hud.setObjective(`<h3>${S.title}<span class="pips">${pips}</span></h3><p>${S.text(a => g.hud.key(a, g.seats[0]), g)}</p><footer><small>Lesson ${this.i + 1} of ${STEPS.length}</small><button data-act="tut-skip">Skip lesson</button></footer>`); }
}
void FIELD; void dist; void heading;
