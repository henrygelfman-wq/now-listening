// Turns keyboard, mouse, gamepads and touch into HumanInput. One Seat per person playing.
import { clamp, damp, heading, hyp, wrap } from '../core/math';
import type { Ctrl, Match } from '../sim/match';
import type { FoMove, ShotStyle } from '../sim/types';
import { settings, type Action } from './settings';

export type Device = 'kb' | 'pad' | 'touch';
const NICE: Record<string, string> = { Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB', Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R Shift', Escape: 'Esc', Backquote: '`', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Tab: 'Tab', Enter: 'Enter', Minus: '-', Equal: '=', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'" };
export const keyName = (c: string) => NICE[c] ?? c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
export const PADNAME = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS', 'D-pad ↑', 'D-pad ↓', 'D-pad ←', 'D-pad →', 'Home'];
export const TOUCHNAME: Partial<Record<Action, string>> = { shoot: 'Shoot', pass: 'Pass', lob: 'Lob', dodge: 'Dodge', sprint: 'push the stick to the edge', protect: 'Protect', body: 'Body', switch: 'Switch', lift: 'Lift', fake: 'Fake', pick: 'Pick', slide: 'Slide', style: 'Style', hands: 'Hands' };

export class Hub {
  held = new Set<string>(); private pressed = new Set<string>(); private released = new Set<string>(); device: Device = 'kb'; mouse = { x: -1, y: -1, dx: 0, dy: 0, t: -9, used: false }; time = 0; touch = { x: 0, y: 0, held: new Set<Action>(), hit: new Set<Action>(), aimX: 0, aimY: 0, sprint: false, on: false };
  private padWas: boolean[][] = []; padNow: boolean[][] = []; axes: number[][] = []; onAny: (() => void) | null = null; capture: ((code: string | number, pad: boolean) => boolean) | null = null; onDevice: ((d: Device) => void) | null = null; enabled = false;
  constructor(public el: HTMLElement) {
    const typing = (e: Event) => { const t = e.target as HTMLElement; return !!t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA'); };
    addEventListener('keydown', e => { if (e.repeat) { if (this.enabled) e.preventDefault(); return; } if (this.capture) { if (this.capture(e.code, false)) { e.preventDefault(); e.stopPropagation(); return; } } if (typing(e)) return; this.setDevice('kb'); this.down(e.code); if (this.enabled && !e.metaKey && !e.ctrlKey && !/^F\d/.test(e.code)) e.preventDefault(); this.onAny?.(); });
    addEventListener('keyup', e => this.up(e.code)); addEventListener('blur', () => this.clear());
    el.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { this.setDevice('touch'); return; } this.setDevice('kb'); this.down('Mouse' + e.button); e.preventDefault(); });
    addEventListener('pointerup', e => { if (e.pointerType !== 'touch') this.up('Mouse' + e.button); });
    addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; const m = this.mouse; if (m.x >= 0) { m.dx += e.clientX - m.x; m.dy += e.clientY - m.y; } if (Math.abs(e.clientX - m.x) + Math.abs(e.clientY - m.y) > 1) m.t = this.time; m.x = e.clientX; m.y = e.clientY; });
    addEventListener('contextmenu', e => { if (this.enabled) e.preventDefault(); }); addEventListener('mousedown', e => { if (this.enabled && e.button === 1) e.preventDefault(); });
  }
  setDevice(d: Device) { if (d === this.device) return; this.device = d; this.onDevice?.(d); }
  private down(c: string) { if (!this.held.has(c)) this.pressed.add(c); this.held.add(c); }
  private up(c: string) { if (this.held.delete(c)) this.released.add(c); }
  clear() { for (const c of this.held) this.released.add(c); this.held.clear(); this.pressed.clear(); this.touch.held.clear(); this.touch.hit.clear(); this.touch.x = this.touch.y = 0; }
  /** Read gamepads. Call once per frame, before anything asks for input. */
  poll(dt: number) {
    this.time += dt; let L: (Gamepad | null)[] = []; try { L = Array.from(navigator.getGamepads?.() ?? []); } catch { /* blocked in some frames */ } const G = L.filter((g): g is Gamepad => !!g && g.connected); this.padWas = this.padNow; this.padNow = G.map(g => g.buttons.map(b => b.pressed || b.value > 0.4)); this.axes = G.map(g => [...g.axes]);
    for (let i = 0; i < this.padNow.length; i++) { for (let b = 0; b < this.padNow[i].length; b++) if (this.padNow[i][b] && !this.padWas[i]?.[b]) { if (this.capture && this.capture(b, true)) return; this.setDevice('pad'); this.onAny?.(); } if (Math.hypot(this.axes[i][0] ?? 0, this.axes[i][1] ?? 0) > 0.5) this.setDevice('pad'); }
  }
  pads() { return this.padNow.length; }
  padHit(i: number, b: number) { return !!this.padNow[i]?.[b] && !this.padWas[i]?.[b]; }
  /** Forget one-shot presses. Call at the end of each frame that consumed them. */
  flush() { this.pressed.clear(); this.released.clear(); this.touch.hit.clear(); this.mouse.dx = this.mouse.dy = 0; }
  isDown(a: Action, seat: Seat): boolean { if (seat.kb && settings.keys[a].some(k => this.held.has(k))) return true; if (seat.pad >= 0 && settings.pads[a].some(b => this.padNow[seat.pad]?.[b])) return true; return seat.touch && this.touch.held.has(a); }
  hit(a: Action, seat: Seat): boolean { if (seat.kb && settings.keys[a].some(k => this.pressed.has(k))) return true; if (seat.pad >= 0 && settings.pads[a].some(b => this.padHit(seat.pad, b))) return true; return seat.touch && this.touch.hit.has(a); }
  via(a: Action, seat: Seat): 'mouse' | 'key' | 'pad' | 'touch' | '' { if (seat.kb) for (const k of settings.keys[a]) if (this.held.has(k)) return k.startsWith('Mouse') ? 'mouse' : 'key'; if (seat.pad >= 0 && settings.pads[a].some(b => this.padNow[seat.pad]?.[b])) return 'pad'; return seat.touch && this.touch.held.has(a) ? 'touch' : ''; }
  /** What to print on screen for an action, for the device in use. */
  label(a: Action, seat?: Seat): string { const d = seat && !seat.solo ? (seat.kb ? 'kb' : 'pad') : this.device; if (d === 'pad') return settings.pads[a].map(b => PADNAME[b] ?? 'B' + b)[0] ?? '–'; if (d === 'touch') return TOUCHNAME[a] ?? a; return settings.keys[a].map(keyName)[0] ?? '–'; }
}

export const STYLES = ['Overhand', 'Sidearm', 'Underhand', 'Bounce'] as const;
export interface Eye { fx: number; fz: number; groundAt(x: number, y: number): { x: number; z: number } | null }
export class Seat {
  kb: boolean; pad: number; touch: boolean; solo: boolean; ctrl!: Ctrl; aimX = 0.7; aimY = 0.3; style = 0; charging = false; private lagFace = 0; private rs = 0; private rsX = 0; private rsY = 0; icons = false; private lastPid = -1; lastDodge = ''; moved = 0; passAim: number | null = null; private consumed = new Set<Action>(); 
  constructor(o: { kb: boolean; pad: number; touch: boolean; solo: boolean }) { this.kb = o.kb; this.pad = o.pad; this.touch = o.touch; this.solo = o.solo; }
  /** Fill in this seat's HumanInput for the coming sim steps. */
  read(hub: Hub, m: Match, eye: Eye, dt: number) {
    const I = this.ctrl.input, p = m.players[this.ctrl.pid], b = m.ball, has = b.holder === p.id, d = m.dir[p.team]; if (this.solo && hub.pads() && this.pad < 0) this.pad = 0; if (this.lastPid !== p.id) { this.lastPid = p.id; this.lagFace = p.face; }
    let x = 0, y = 0; if (hub.isDown('left', this)) x--; if (hub.isDown('right', this)) x++; if (hub.isDown('up', this)) y++; if (hub.isDown('down', this)) y--; const kl = Math.hypot(x, y); if (kl > 1) { x /= kl; y /= kl; }
    if (this.pad >= 0 && hub.axes[this.pad]) { const A = hub.axes[this.pad], l = Math.hypot(A[0], A[1]); if (l > 0.18) { const k = Math.min(1, (l - 0.18) / 0.72) / l; x += A[0] * k; y -= A[1] * k; } } if (this.touch) { x += hub.touch.x; y -= hub.touch.y; } x = clamp(x, -1, 1); y = clamp(y, -1, 1);
    this.moved = Math.hypot(x, y); I.mx = eye.fx * y - eye.fz * x; I.mz = eye.fz * y + eye.fx * x; { const l = hyp(I.mx, I.mz); if (l > 1) { I.mx /= l; I.mz /= l; } }
    I.sprint = hub.isDown('sprint', this) || (this.touch && hub.touch.sprint); I.guard = hub.isDown('protect', this); const moving = this.moved > 0.2, mh = heading(I.mx, I.mz);
    this.lagFace += wrap(p.face - this.lagFace) * (1 - Math.exp(-dt * 5.5));
    // Pass aim: the mouse pointer if it was moved lately, the right stick, else where you are heading.
    const rx = hub.axes[this.pad]?.[2] ?? 0, ry = hub.axes[this.pad]?.[3] ?? 0, rl = Math.hypot(rx, ry); this.passAim = null; const mouseLive = this.kb && hub.device === 'kb' && hub.time - hub.mouse.t < 2.5 && hub.mouse.x >= 0; if (mouseLive) { const g = eye.groundAt(hub.mouse.x, hub.mouse.y); if (g && Math.hypot(g.x - p.x, g.z - p.z) > 1.2) this.passAim = heading(g.x - p.x, g.z - p.z); } I.aim = this.passAim;
    const act = (a: Action) => hub.hit(a, this);
    if (m.flow === 'faceoff' && m.fo && m.fo.men[p.team] === p.id) { const mv: FoMove | null = act('shoot') ? 'clamp' : act('pass') ? 'rake' : act('dodge') || act('body') ? 'jump' : null; if (mv) I.fo = mv; I.shoot = false; this.charging = false; this.block(hub, 'shoot'); return; }
    const gk = m.goalie(p.team), manual = this.ctrl.manualGoalie && b.mode === 'shot' && b.shot?.team !== p.team && m.live(gk);
    if (act('style')) this.style = (this.style + 1) % 4;
    // Shooting. A press that began as something else (a poke, a scoop) must be let go first.
    if (act('shoot')) this.consumed.delete('shoot'); const incoming = b.mode === 'pass' && b.to === p.id, sh = hub.isDown('shoot', this) && !this.consumed.has('shoot'); I.shoot = sh && (has || incoming);
    if ((has || incoming) && sh && !this.charging) { this.charging = true; const g = m.goalie(1 - p.team), gz = m.live(g) ? g.z : 0; this.aimX = gz * d > 0.02 ? -0.74 : gz * d < -0.02 ? 0.74 : p.z * d > 0 ? -0.74 : 0.74; this.aimY = 0.3; hub.mouse.dx = hub.mouse.dy = 0; } if (!sh) this.charging = false;
    if (this.charging || manual) {
      const s = settings.aimSpeed, via = hub.via('shoot', this); if (this.kb && hub.device === 'kb') { this.aimX += hub.mouse.dx * 0.0062 * s; this.aimY -= hub.mouse.dy * 0.0042 * s; }
      if (rl > 0.25) { this.aimX = damp(this.aimX, rx * 1.05, 14, dt); this.aimY = damp(this.aimY, 0.5 - ry * 0.52, 14, dt); } else if ((via === 'key' || via === 'pad' || via === 'touch' || manual) && moving && !(via === 'mouse')) { this.aimX += x * dt * 2.6 * s; this.aimY += y * dt * 1.9 * s; }
      if (this.touch && (hub.touch.aimX || hub.touch.aimY)) { this.aimX = clamp(hub.touch.aimX, -1, 1); this.aimY = clamp(0.5 - hub.touch.aimY * 0.5, 0, 1); }
      this.aimX = clamp(this.aimX, -0.98, 0.98); this.aimY = clamp(this.aimY, 0.06, 0.97);
    } else if (this.ctrl.manualGoalie) { this.aimX *= 0.9; this.aimY += (0.55 - this.aimY) * 0.1; }
    if (manual) { I.aimZ = this.aimX * -d; I.aimY = this.aimY; I.style = 0; } else { I.aimZ = this.aimX * d; I.style = (this.style === 3 ? 0 : this.style) as ShotStyle; I.aimY = this.style === 3 ? -0.12 - 0.8 * (1 - this.aimY) : this.aimY; }
    // Icons: hold RB on a pad and press a face button, or the number row.
    this.icons = this.pad >= 0 && !!hub.padNow[this.pad]?.[5]; if (this.icons) { [0, 1, 2, 3, 12, 13].forEach((bt, k) => { if (hub.padHit(this.pad, bt)) { I.act = 'pass'; I.slot = [1, 2, 0, 4, 3, 5][k]; I.lob = false; } }); I.shoot = false; return; }
    for (let k = 0; k < 6; k++) if (act(('icon' + (k + 1)) as Action)) { I.act = 'pass'; I.slot = k; I.lob = false; }
    if (has || incoming) {
      if (act('pass')) { I.act = 'pass'; I.lob = false; } else if (act('lob')) { I.act = 'pass'; I.lob = true; } if (!has) return;
      if (act('dodge')) { const rel = moving ? wrap(mh - this.lagFace) : 0, a = Math.abs(rel), kind = !moving ? (hyp(p.vx, p.vz) > 1 ? 2 : 0) : a > 2.15 ? 1 : a > 0.42 ? 0 : I.sprint ? 3 : 2; this.lastDodge = ['split', 'roll', 'face', 'bull'][kind]; I.act = 'dodge'; I.slot = 1000 + kind + (kind < 2 && moving && a > 0.42 && a < 2.95 ? (rel > 0 ? 10 : 20) : 0); }
      // Right-stick flicks dodge directly, unless the stick is busy aiming a shot.
      if (!this.charging && this.pad >= 0) { if (rl > 0.75 && this.rs < 0.5) { const wx = eye.fx * -ry - eye.fz * rx, wz = eye.fz * -ry + eye.fx * rx, r = wrap(heading(wx, wz) - p.face), k = Math.abs(r) > 2.3 ? 1 : Math.abs(r) > 0.7 ? 0 : I.sprint ? 3 : 2; I.act = 'dodge'; I.slot = 1000 + k + (k < 2 ? (r > 0 ? 10 : 20) : 0); } } this.rs = rl;
      if (act('fake')) I.act = 'fake'; if (act('hands')) I.act = 'hands'; if (act('pick')) I.pick = true; return;
    }
    const theirs = b.holder >= 0 && m.players[b.holder].team !== p.team, ours = b.holder >= 0 && !theirs; if (act('switch') && !ours) I.switchP = true;
    if (theirs) { if (act('shoot')) { I.act = 'poke'; this.block(hub, 'shoot'); } if (act('pass')) I.act = 'slap'; if (act('body')) I.act = 'body'; if (act('lift')) I.act = 'lift'; if (act('slide')) I.slide = true; }
    else if (b.mode === 'pass') { if (act('shoot') || act('body')) { I.act = 'intercept'; this.block(hub, 'shoot'); } }
    else if (b.mode === 'loose') { if (act('shoot')) { I.act = 'scoop'; this.block(hub, 'shoot'); } if (act('body')) I.act = 'body'; if (act('pass')) I.act = 'poke'; }
    else if (ours && act('shoot')) this.block(hub, 'shoot'); void this.rsX; void this.rsY;
  }
  /** Ignore the rest of the current press, so holding a poke does not turn into a shot. */
  private block(hub: Hub, a: Action) { if (hub.isDown(a, this)) this.consumed.add(a); }
}
