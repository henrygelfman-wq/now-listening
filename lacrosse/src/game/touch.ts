// On-screen controls for phones: a floating stick on the left and buttons that change with the situation.
import { clamp } from '../core/math';
import type { Game } from './game';
import { h } from './hud';
import type { Hub } from './input';
import type { Action } from './settings';
type Btn = [Action, string, string]; // action, label, position class
const SETS: Record<string, Btn[]> = {
  has: [['shoot', 'Shoot', 'big'], ['pass', 'Pass', 'b1'], ['dodge', 'Dodge', 'b2'], ['protect', 'Protect', 'b3'], ['lob', 'Lob', 'b4'], ['style', 'Style', 'b5']], def: [['shoot', 'Poke', 'big'], ['pass', 'Slap', 'b1'], ['body', 'Body', 'b2'], ['protect', 'Ready', 'b3'], ['switch', 'Switch', 'b4'], ['slide', 'Slide', 'b5']],
  loose: [['shoot', 'Scoop', 'big'], ['protect', 'Box out', 'b1'], ['body', 'Body', 'b2'], ['switch', 'Switch', 'b4']], inc: [['shoot', 'Quick stick', 'big'], ['pass', 'One more', 'b1'], ['protect', 'Protect', 'b3']], pass: [['body', 'Pick off', 'big'], ['switch', 'Switch', 'b4']], fo: [['shoot', 'Clamp', 'b1'], ['pass', 'Rake', 'big'], ['dodge', 'Jump', 'b2']], none: [],
};
export class Touch {
  root = h('div', 'touch'); private stick = h('div', 'stick', '<i></i>'); private pad = h('div', 'btns'); private id = -1; private ox = 0; private oy = 0; private set = ''; private zone = h('div', 'zone'); private pause = h('button', 'pausebtn');
  constructor(parent: HTMLElement, public hub: Hub, public g: () => Game | null) {
    this.root.append(this.zone, this.stick, this.pad); this.pause.setAttribute('aria-label', 'Pause'); this.pause.tabIndex = -1; this.pause.onclick = () => this.g()?.onPause?.(); parent.append(this.root, this.pause); const T = hub.touch, R = 56;
    this.zone.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; hub.setDevice('touch'); if (this.id >= 0) return; this.id = e.pointerId; try { this.zone.setPointerCapture(e.pointerId); } catch { /* fine */ } this.ox = e.clientX; this.oy = e.clientY; this.stick.style.left = this.ox + 'px'; this.stick.style.top = this.oy + 'px'; this.stick.classList.add('on'); e.preventDefault(); });
    const end = (e: PointerEvent) => { if (e.pointerId !== this.id) return; this.id = -1; T.x = T.y = 0; T.sprint = false; this.stick.classList.remove('on'); (this.stick.firstElementChild as HTMLElement).style.transform = ''; };
    this.zone.addEventListener('pointermove', e => { if (e.pointerId !== this.id) return; let x = (e.clientX - this.ox) / R, y = (e.clientY - this.oy) / R; const l = Math.hypot(x, y); T.sprint = l > 0.98; if (l > 1) { x /= l; y /= l; } T.x = x; T.y = y; (this.stick.firstElementChild as HTMLElement).style.transform = `translate(${x * R}px,${y * R}px)`; }); this.zone.addEventListener('pointerup', end); this.zone.addEventListener('pointercancel', end);
  }
  frame() {
    const g = this.g(), on = !!g && this.hub.device === 'touch' && !g.paused && !g.ended; this.root.classList.toggle('on', on); this.pause.classList.toggle('on', on); if (!on || !g) return; const m = g.m, b = m.ball, s = g.seats[0]; if (!s) return; const p = m.players[s.ctrl.pid]; const k = g.phase !== 'play' || m.flow === 'goal' || m.flow === 'final' ? 'none' : m.flow === 'faceoff' ? (m.fo && m.fo.men[p.team] === p.id ? 'fo' : 'none') : b.holder === p.id ? 'has' : b.mode === 'pass' ? (b.to === p.id ? 'inc' : m.players[b.to]?.team === p.team ? 'none' : 'pass') : b.holder >= 0 ? (m.players[b.holder].team !== p.team ? 'def' : 'none') : 'loose'; if (k === this.set) return; this.set = k; this.build(SETS[k]);
  }
  private build(L: Btn[]) {
    const T = this.hub.touch; T.held.clear(); T.aimX = T.aimY = 0; this.pad.innerHTML = '';
    for (const [a, t, c] of L) { const e = h('button', c, t); let sx = 0, sy = 0; e.addEventListener('pointerdown', ev => { this.hub.setDevice('touch'); ev.preventDefault(); try { e.setPointerCapture(ev.pointerId); } catch { /* fine */ } sx = ev.clientX; sy = ev.clientY; if (!T.held.has(a)) T.hit.add(a); T.held.add(a); e.classList.add('on'); }); e.addEventListener('pointermove', ev => { if (a !== 'shoot' || !T.held.has(a)) return; const x = (ev.clientX - sx) / 60, y = (ev.clientY - sy) / 60; if (Math.hypot(x, y) > 0.2) { T.aimX = clamp(x, -1, 1); T.aimY = clamp(y, -1, 1) || 0.001; } }); const up = () => { T.held.delete(a); e.classList.remove('on'); setTimeout(() => { if (!T.held.has('shoot')) T.aimX = T.aimY = 0; }, 80); }; e.addEventListener('pointerup', up); e.addEventListener('pointercancel', up); this.pad.append(e); }
  }
}
