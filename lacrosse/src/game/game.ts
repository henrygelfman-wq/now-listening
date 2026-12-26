// One session on the field: steps the sim, feeds it input, and turns events into picture and sound.
import { DT, FIELD, SKILL, type WeatherId } from '../config';
import { clamp, clamp01, hyp } from '../core/math';
import type { TeamDef } from '../data/teams';
import type { Stage } from '../render/stage';
import { VENUES } from '../render/venues';
import { MatchView } from '../render/view';
import { Match } from '../sim/match';
import type { Ev, TeamIdx } from '../sim/types';
import { snd } from './audio';
import { Hud, esc } from './hud';
import { Seat, type Hub } from './input';
import { settings } from './settings';

export interface Setup { home: TeamDef; away: TeamDef; venue: string; weather: WeatherId; skill: number; mate?: number; quarterLen: number; seed: number; seats: { team: TeamIdx; kb: boolean; pad: number; touch: boolean }[]; stakes?: string; final?: boolean; kind?: 'match' | 'practice'; active?: [number[], number[]] }
/** Something that runs on top of a session: practice drills and the tutorial. */
export interface Script { start(g: Game): void; step(g: Game): void; frame(g: Game, dt: number): void }
const CALLS: Record<string, string> = { 'shot clock': 'Shot clock violation', 'crease violation': 'In the crease', offside: 'Offside', 'over and back': 'Over and back', 'failed to clear': 'Failed clear' };

export class Game {
  m: Match; v: MatchView; hud: Hud; seats: Seat[] = []; paused = false; private acc = 0; phase: 'intro' | 'play' | 'replay' | 'done' = 'intro'; private t = 0; slow = 0; private rT = 0; private rA = 0; private rFirst = true; private replayed = false; private finalT = 0; onEnd: (() => void) | null = null; onPause: ((why?: string) => void) | null = null; simMs = 0; frameMs = 0; fps = 0; steps = 0; speed = 1; script: Script | null = null; ended = false; private stepD: number[] = new Array(20).fill(0); private pan = 0; auto = false;
  constructor(public stage: Stage, public hub: Hub, parent: HTMLElement, public s: Setup, script: Script | null = null) {
    this.script = script; const sk = SKILL[s.skill], hu = [0, 1].map(t => s.seats.some(q => q.team === t)); this.m = new Match({ home: s.home, away: s.away, seed: s.seed, quarterLen: s.quarterLen, weather: s.weather, skill: [hu[0] ? SKILL[s.mate ?? 2] : sk, hu[1] ? SKILL[s.mate ?? 2] : sk], kind: s.kind, active: s.active });
    const solo = s.seats.length < 2; for (const q of s.seats) { const seat = new Seat({ kb: q.kb, pad: q.pad, touch: q.touch, solo }); seat.ctrl = this.m.addCtrl(q.team, { manualGoalie: settings.manualGoalie, assist: settings.assist }); this.seats.push(seat); }
    this.v = new MatchView(stage, this.m, s.venue, s.weather, { reduced: settings.reduced, shake: settings.shake, colorSafe: settings.colorSafe, zoom: settings.zoom, mode: settings.camera, focusPid: -1 }); this.hud = new Hud(parent, this.m, this.v, hub, this.seats); snd.venue(VENUES[s.venue].reverb, VENUES[s.venue].seats); stage.crowd.calm(settings.reduced); hub.flush(); hub.enabled = true;
    if (s.kind === 'practice' || !s.seats.length) { this.phase = 'play'; } else { this.v.shot = 'orbit'; this.v.benchOn = true; this.hud.announce(`${esc(s.away.school)} at ${esc(s.home.school)}`, `${VENUES[s.venue].name}${s.stakes ? ' · ' + esc(s.stakes) : ''}`, this.v.kits[0].ui, 3.2); } if (script) script.start(this);
  }
  destroy() { this.hud.destroy(); this.hub.enabled = false; for (const k of [...this.stage.me, ...this.stage.mark, this.stage.spot]) k.hide(); }
  applySettings() { const o = this.v.opts; o.reduced = settings.reduced; o.shake = settings.shake; o.zoom = settings.zoom; if (o.mode !== settings.camera) { o.mode = settings.camera; this.v.cut = true; } this.stage.crowd.calm(settings.reduced); for (const c of this.m.ctrls) { c.manualGoalie = settings.manualGoalie; c.assist = settings.assist; } this.hud.root.style.setProperty('--hs', String(settings.hudScale)); }
  private any() { const a = this.seats.some(s => (['shoot', 'pass', 'dodge', 'pause'] as const).some(k => this.hub.hit(k, s))); return a; }
  /** Advance the sim by exactly n steps, with no drawing. Used by tests as well as the frame loop. */
  step(n = 1) { for (let i = 0; i < n; i++) { this.m.step(); this.steps++; for (const e of this.m.events) this.event(e); this.script?.step(this); for (const s of this.seats) s.ctrl.input.fo = null; } }

  frame(real: number) {
    const hub = this.hub, m = this.m, t0 = performance.now(); real = Math.min(real, 0.1); this.fps += (1 / Math.max(real, 1e-3) - this.fps) * 0.05; for (const s of this.seats) if (hub.hit('debug', s)) this.hud.debug = !this.hud.debug;
    if (this.paused) { this.v.update(1, 0, 0); this.stage.render(0); this.hud.frame(0, false); return; }
    for (const s of this.seats) { if (hub.hit('camera', s) && this.phase !== 'replay') { settings.camera = settings.camera === 'broadcast' ? 'behind' : 'broadcast'; this.applySettings(); this.hud.feed(settings.camera === 'behind' ? 'Player camera' : 'Broadcast camera'); } }
    if (this.seats.some(s => hub.hit('pause', s)) && this.phase !== 'replay' && !this.ended) { hub.flush(); this.onPause?.(); return; }
    this.t += real; let dt = real * this.speed;
    if (this.phase === 'intro') { this.hud.setSkip('Any button to start'); if (this.t > 3.4 || (this.t > 0.4 && this.any())) { this.phase = 'play'; this.v.shot = 'game'; this.v.cut = true; this.hud.setSkip(''); hub.flush(); } else { this.v.update(1, dt, real); this.marks(); this.stage.render(dt, 34); this.hud.frame(real, false); hub.flush(); this.sound(real); return; } }
    if (this.phase === 'replay') { this.runReplay(real); hub.flush(); this.sound(real); return; }
    if (this.slow > 0) { this.slow -= real; dt *= 0.32; }
    for (const s of this.seats) s.read(hub, m, { fx: this.v.eye.fx, fz: this.v.eye.fz, groundAt: (x, y) => this.v.groundAt(x, y) }, real);
    this.acc += dt; let n = 0; const s0 = performance.now(); while (this.acc >= DT && n < 8) { this.step(); this.acc -= DT; n++; if (this.phase !== 'play' || this.ended) break; } if (n >= 8) this.acc = 0; if (n) this.simMs += ((performance.now() - s0) / n - this.simMs) * 0.05;
    this.v.opts.focusPid = this.seats[0]?.ctrl.pid ?? -1; this.goalFlow(); this.script?.frame(this, real); this.v.update(clamp01(this.acc / DT), dt, real); this.feet(); this.marks(); this.stage.render(dt, this.v.opts.mode === 'behind' ? 22 : 27); const f = performance.now() - t0; this.frameMs += (f - this.frameMs) * 0.05; const I = this.stage.info;
    this.hud.frame(real, !this.ended && m.flow !== 'final', { dbg: this.hud.debug ? `sim ${this.simMs.toFixed(2)} ms/step   frame ${this.frameMs.toFixed(1)} ms   ${this.fps.toFixed(0)} fps\n${I.calls} calls   ${(I.tris / 1000).toFixed(0)}k triangles   ${this.stage.r.info.memory.geometries} geometries   ${this.stage.r.info.memory.textures} textures` : '' }); hub.flush(); this.sound(real);
    if (m.flow === 'final' && this.phase === 'play') { this.finalT += real; if (this.finalT > 1 && this.v.shot === 'game') { const w = m.winner < 0 ? 0 : m.winner; let best = w * 10, bg = -1; for (let i = w * 10; i < w * 10 + 9; i++) { const g = m.st(m.players[i]).g; if (m.live(m.players[i]) && g > bg) { bg = g; best = i; } } this.v.shot = 'hero'; this.v.hero = best; this.v.heroT = 0; } if (this.finalT > 1.2) this.hud.setSkip('Any button for the box score'); if ((this.finalT > 1.2 && this.any()) || this.finalT > 8) this.end(); }
  }
  end() { if (this.ended) return; this.ended = true; this.hud.setSkip(''); this.onEnd?.(); }
  private goalFlow() {
    const m = this.m, v = this.v; if (m.flow !== 'goal') { if (v.shot === 'hero' && m.flow !== 'final') { v.shot = 'game'; v.cut = true; } this.replayed = false; if (m.flow !== 'final' && !this.script) this.hud.setSkip(''); return; }
    if (m.flowT > 0.85 && v.shot === 'game' && v.hero >= 0) { v.shot = 'hero'; v.heroT = 0; v.cut = true; } if (m.flowT > 0.5) this.hud.setSkip('Skip'); if (m.flowT > 0.5 && this.any()) { this.skipGoal(); return; }
    if (m.flowT > 2.9 && !this.replayed) { this.replayed = true; if (settings.replays && v.canReplay && !this.auto) { this.phase = 'replay'; this.rT = -2.6; this.rA = (m.score[0] + m.score[1]) % 3; this.rFirst = true; this.hud.root.classList.add('wipe', 'rp'); setTimeout(() => this.hud.root.classList.remove('wipe'), 520); } }
  }
  private skipGoal() { this.replayed = true; this.m.flowT = 99; this.v.shot = 'game'; this.v.cut = true; this.slow = 0; this.hud.setSkip(''); this.v.clearReplay(); this.hub.flush(); }
  private runReplay(real: number) { const sp = this.rT < -0.75 ? 0.9 : this.rT < 0.35 ? (settings.reduced ? 0.6 : 0.3) : 0.6, dt = real * sp; this.rT += dt; const pre = this.rT - dt; if (pre < 0 && this.rT >= 0) { const b = this.m.ball; this.stage.goals[b.x > 0 ? 1 : 0].strike(b.x, b.y, b.z, 30); snd.net(); } this.hud.setSkip('Skip replay'); if (!this.v.replay(this.rT, this.rA, real, dt, this.rFirst) || this.rT > 1.1 || (!this.rFirst && this.any())) { this.phase = 'play'; this.hud.root.classList.remove('rp'); this.skipGoal(); } this.rFirst = false; this.marks(false); this.stage.render(dt, 16); this.hud.frame(real, false); }

  private marks(on = true) {
    const S = this.stage, m = this.m, v = this.v, show = on && this.phase === 'play' && m.flow !== 'final' && m.flow !== 'goal' && v.shot === 'game'; S.me.forEach((k, i) => { const q = this.seats[i]; if (!show || !q) { k.hide(); return; } const V = v.views[q.ctrl.pid]; k.set(V.x, V.z, v.kits[q.ctrl.team].ui === '#23242b' ? '#ffc531' : v.kits[q.ctrl.team].ui, m.players[q.ctrl.pid].stamina); });
    S.mark.forEach((k, i) => { const q = this.seats[i], p = q && m.players[q.ctrl.pid]; if (!show || !q || m.ball.holder !== p.id || m.flow !== 'play') { k.hide(); return; } const t = m.aimTarget(p, q.passAim ?? (q.moved > 0.2 ? Math.atan2(q.ctrl.input.mz, q.ctrl.input.mx) : p.face)); if (t < 0) { k.hide(); return; } const V = v.views[t]; k.set(V.x, V.z, '#ffffff', 1, 1, this.t); });
    const b = m.ball; if (show && b.mode === 'pass' && b.cT > m.time + 0.12) S.spot.set(b.cx, b.cz, '#f2a33a', 1, 2, 0, 0.8); else if (show && v.marks.length) { const q = v.marks[0]; S.spot.r = q.r; S.spot.mesh.scale.setScalar(q.r + Math.sin(this.t * 5) * 0.08); S.spot.set(q.x, q.z, q.c, 1, 2); } else S.spot.hide();
  }
  private feet() { for (let i = 0; i < 20; i++) { const a = this.stage.fig.anims[i], p = this.m.players[i]; if (p.off) continue; const k = Math.floor(a.phase * 2); if (k !== this.stepD[i]) { this.stepD[i] = k; const sp = hyp(p.vx, p.vz); if (sp > 5 && hyp(p.x - this.stage.focus.x, p.z - this.stage.focus.z) < 16) snd.step(this.panOf(p.x, p.z)); if (sp > 7 && Math.random() < 0.3) this.stage.puff(p.x, p.z, 1, 1.4); } } }
  private panOf(x: number, z: number) { const s = this.stage.project(x, 1, z); return clamp((s.x / this.stage.w) * 2 - 1, -1, 1) * 0.6; }
  private sound(dt: number) { const m = this.m; if (!this.script && !m.practice) { const late = m.quarter >= 4 && Math.abs(m.score[0] - m.score[1]) < 3 ? 0.14 : 0, near = m.poss >= 0 ? clamp01((m.dir[m.poss] * m.ball.x - 8) / 26) * 0.16 : 0; snd.mood(0.2 + late + near + (this.s.final ? 0.08 : 0)); } else snd.mood(0.06); snd.frame(dt); for (const i of [0, 1]) this.v.loud[i] = this.stage.crowd.ex[i]; }
  private rumble(team: number, a: number, ms: number) { for (const s of this.seats) if (s.ctrl.team === team && s.pad >= 0 && this.hub.device === 'pad') { try { const g = navigator.getGamepads()[s.pad] as (Gamepad & { vibrationActuator?: { playEffect(t: string, o: object): Promise<unknown> } }) | null; g?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: a, weakMagnitude: a * 0.7 })?.catch(() => {}); } catch { /* not supported */ } } }

  private event(e: Ev) {
    const m = this.m, v = this.v, H = this.hud, S = this.stage, nm = (i?: number) => (i !== undefined && i >= 0 ? esc(m.players[i].person.name.split(' ').slice(1).join(' ')) : ''), at = e.p !== undefined ? m.players[e.p] : m.ball, pan = (this.pan = this.panOf(e.x ?? at.x, e.z ?? at.z)), ui = (t?: number) => (t === undefined || t < 0 ? '' : v.kits[t].ui); const mine = (i?: number) => i !== undefined && this.seats.some(s => s.ctrl.pid === i), team = (t: number) => esc(m.teams[t].school); const quiet = !!this.script;
    switch (e.k) {
      case 'whistle': if (e.s === 'faceoff') { snd.whistle(1); v.signal(0, 'whistle', 0.6); } else snd.whistle(2); break;
      case 'shot': snd.shot(e.v!, pan); if (e.v! > 97) this.hud.feed(`${nm(e.p)}, ${Math.round(e.v! || 0)} mph`); this.rumble(m.players[e.p!].team, 0.5, 90); break;
      case 'pass': snd.whoosh(e.s === 'lob' ? 0.35 : 0.7, pan); break; case 'catch': snd.catch(pan); break; case 'scoop': snd.scoop(pan); S.puff(at.x, at.z, 4, 1.6); break; case 'pick': snd.catch(pan); if (!quiet) H.announce('Picked off', nm(e.p), ui(m.players[e.p!].team), 1.2); S.crowd.cheer(m.players[e.p!].team, 0.5); snd.swell(0.5); break;
      case 'dodge': snd.whoosh(0.4, pan); S.puff(at.x, at.z, 5, 2); break; case 'beat': if (e.v! > 0.5 && e.s !== 'fake') { S.crowd.cheer(m.players[e.p!].team, 0.4); if (!quiet) snd.ooh(); if (mine(e.p) && !quiet) H.feed(`${{ split: 'Split dodge', roll: 'Roll dodge', face: 'Face dodge', bull: 'Bull dodge' }[e.s!]} beats ${nm(e.q)}`); } break;
      case 'strip': snd.clack(1, pan); snd.thud(0.5, pan); v.shake(0.3); if (!quiet) H.feed(`${nm(e.p)} knocks it loose`); this.rumble(m.players[e.q!].team, 0.8, 160); break; case 'swing': snd.whoosh(0.35, pan); break; case 'check': snd.clack(0.55, pan); break; case 'knockdown': snd.thud(1, pan); v.shake(0.55); S.puff(at.x, at.z, 9, 2.6); if (!quiet) snd.ooh(); this.rumble(m.players[e.q ?? e.p!].team, 1, 240); break; case 'bump': snd.thud(0.25, pan); break;
      case 'tip': case 'block': case 'drop': case 'muff': snd.clack(0.5, pan); break; case 'bounce': snd.bounce(clamp01(e.v! / 12), pan); S.puff(e.x!, e.z!, 3, 1.2); break; case 'sidenet': snd.net(); break;
      case 'pipe': snd.pipe(e.v ?? 20, pan); v.shake(0.4); if (!quiet) snd.ooh(); S.goals[e.x! > 0 ? 1 : 0].strike(e.x!, e.y!, e.z!, 6); if ((e.v ?? 0) > 8 && !quiet) H.announce('Off the pipe', '', '#b3401a', 1.1); break;
      case 'save': snd.save(e.s === 'huge' ? 1 : 0.6, pan); v.shake(e.s === 'huge' ? 0.4 : 0.2); { const t = m.players[e.p!].team; S.crowd.cheer(t, e.s === 'huge' ? 0.85 : 0.55); if (!quiet) { if (e.s === 'huge') snd.swell(0.8); else snd.ooh(); H.announce(e.s === 'huge' ? 'Huge save' : 'Save', `${nm(e.p)} · ${Math.round(e.v! || 0)} mph`, ui(t), 1.3); } } break;
      case 'goal': { S.goals[e.x! > 0 ? 1 : 0].strike(e.x!, e.y!, e.z!, e.v! / 2); snd.net(); v.shake(0.8); if (quiet) { snd.good(); break; } const t = e.team!; v.markGoal(); v.hero = m.live(m.players[e.p!]) ? e.p! : -1; if (!settings.reduced && !this.auto) this.slow = 0.85; snd.horn(1.5); S.crowd.cheer(t, 1); snd.swell(this.crowdFor(t) ? 1 : 0.6); if (m.quarter === 4 || (this.crowdFor(t) && Math.abs(m.score[0] - m.score[1]) < 2)) S.crowd.wave(); v.signal(0, 'goal', 3); v.signal(1, 'goal', 2.4); const st = m.st(m.players[e.p!]); H.announce(e.s === 'manup' ? 'Man-up goal' : 'Goal', `${nm(e.p)}${st.g > 1 ? ` (${st.g})` : ''}${e.q! >= 0 ? ` from ${nm(e.q)}` : ''} · ${Math.round(e.v! || 0)} mph`, ui(t), 2.6); if (m.quarter > 4) S.confetti([ui(t), '#ffffff']); this.rumble(t, 1, 400); break; }
      case 'flag': if (quiet) break; H.announce('Flag down', `${e.s} on ${nm(e.p)}`, '#b98a00', 1.3); v.signal(1, 'flag', 2); break;
      case 'call': if (quiet) break; snd.whistle(2); H.announce(`${e.s![0].toUpperCase()}${e.s!.slice(1)}`, `${e.team !== undefined ? team(e.team) + ' · ' : ''}${nm(e.p)}`, '#b98a00', 2); v.signal(0, 'hold', 2.2); break;
      case 'violation': if (quiet) break; snd.whistle(1); H.announce(CALLS[e.s!] ?? e.s!, e.team !== undefined ? `${team(1 - e.team)} ball` : '', '', 1.7); v.signal(1, 'point', 2); break; case 'falseStart': snd.whistle(2); if (!quiet) H.announce('Left early', `${team(1 - e.team!)} ball`, '', 1.7); break;
      case 'out': if (quiet) break; snd.whistle(1); H.feed(e.s === 'backed up' ? `Backed up. ${team(e.team!)} keep it` : `Out of bounds. ${team(e.team!)} ball`); v.signal(1, 'point', 1.8); break;
      case 'foMove': snd.clack(0.4); break; case 'foWin': snd.clack(0.9); if (!quiet) H.feed(`${nm(e.p)} wins the ${e.s === 'clean' ? 'faceoff clean' : 'draw'}`); break; case 'horn': snd.horn(1.8); break; case 'buzzer': snd.buzzer(); break; case 'tick': snd.tick(e.v! <= 3); break;
      case 'quarterEnd': H.announce(e.v === 2 ? 'Halftime' : e.v! >= 4 ? 'Overtime' : `End of ${['the first', 'the second', 'the third'][e.v! - 1]}`, `${m.teams[0].abbr} ${m.score[0]}, ${m.teams[1].abbr} ${m.score[1]}${e.v! >= 4 ? ' · next goal wins' : ''}`, '', 2.4); snd.swell(0.5); break; case 'quarterStart': v.cut = true; v.clearReplay(); break; case 'faceoffSet': v.cut = true; v.clearReplay(); break;
      case 'final': { const w = m.winner as 0 | 1, tie = (w as number) < 0; snd.horn(2.4); snd.swell(1); S.crowd.cheer(tie ? 0 : w, 1); H.announce('Final', tie ? 'All square' : `${team(w)} win ${m.score[w]}–${m.score[1 - w]}`, ui(w), 6); if (!tie && (this.s.final || this.crowdFor(w))) S.confetti([ui(w), v.kits[w].trim, '#ffffff'], this.s.final ? 420 : 200); break; }
    }
  }
  private crowdFor(t: number) { return t === 0 || this.s.venue === 'championship'; }
}
void FIELD;
