export interface Buttons { throttle: boolean; brake: boolean; pull: boolean; kick: boolean; use: boolean; run: boolean; trick: boolean; fire: boolean; swap: boolean }
interface Finger { x: number; y: number; role: string; at: number; gas?: boolean }
const R = 56, ROLL = ['throttle', 'pull', 'brake', 'fire'], MOUSE = -99;
/** Touch, tilt and keys.
 *  Fingers are read from the browser's full list of what is on the glass every time it changes, so a lost
 *  "finger up" (rotation, notification, edge swipe) can never leave the steering stuck or dead. */
export class Input {
  steer = 0; mx = 0; my = 0; pressed = new Set<string>(); keys = new Set<string>(); tilt = false; tiltSens = 1; tiltSeen = -1e9; onfoot = false; usedTouch = false;
  held: Buttons = { throttle: false, brake: false, pull: false, kick: false, use: false, run: false, trick: false, fire: false, swap: false };
  private tiltV = 0; private fingers = new Map<number, Finger>(); private stick = { on: false, id: 0, x: 0, y: 0, dx: 0, dy: 0 }; private btn: { el: HTMLElement; k: string }[] = [];
  get stickX() { return this.stick.on ? this.stick.dx : this.steer; }
  get stickY() { return this.stick.dy; }
  constructor(private pad: HTMLElement, private nub: HTMLElement, private ring: HTMLElement, private area: HTMLElement) {
    area.querySelectorAll<HTMLElement>('[data-k]').forEach(el => this.btn.push({ el, k: el.dataset.k! }));
    const mine = (t: EventTarget | null) => t instanceof Node && (pad.contains(t) || area.contains(t));
    const sync = (e: TouchEvent) => {
      const live = new Set<number>(); for (const t of Array.from(e.touches)) { if (!mine(t.target)) continue; live.add(t.identifier); if (this.fingers.has(t.identifier)) this.moved(t.identifier, t.clientX, t.clientY); else this.landed(t.identifier, t.clientX, t.clientY, pad.contains(t.target as Node)); }
      for (const id of [...this.fingers.keys()]) if (id !== MOUSE && !live.has(id)) this.lifted(id);
      if (mine(e.target) && e.cancelable) e.preventDefault(); };
    for (const n of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) addEventListener(n, sync, { passive: false, capture: true });
    addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && mine(e.target)) { e.preventDefault(); this.landed(MOUSE, e.clientX, e.clientY, pad.contains(e.target as Node)); } });
    addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && this.fingers.has(MOUSE)) { if (e.buttons) this.moved(MOUSE, e.clientX, e.clientY); else this.lifted(MOUSE); } }); addEventListener('pointerup', e => { if (e.pointerType === 'mouse') this.lifted(MOUSE); });
    addEventListener('keydown', e => { if ((e.target as HTMLElement).tagName === 'INPUT') return; if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return; } this.keys.add(e.code); const m = KEY[e.code]; if (m) { this.pressed.add(m); e.preventDefault(); } this.sync(); }); addEventListener('keyup', e => { this.keys.delete(e.code); this.sync(); });
    addEventListener('blur', () => this.release()); document.addEventListener('visibilitychange', () => document.hidden && this.release());
    addEventListener('deviceorientation', e => { if (e.beta == null || e.gamma == null) return; this.tiltSeen = performance.now(); if (!this.tilt) return; const a = (screen.orientation?.angle ?? (window as any).orientation ?? 90); const rad = Math.PI / 180, gx = -Math.cos(e.beta * rad) * Math.sin(e.gamma * rad), gy = Math.sin(e.beta * rad); // gravity across the long edge
      const s = a === 90 ? gy : a === 270 || a === -90 ? -gy : -gx; const w = Math.max(-1, Math.min(1, s * 2.1 * this.tiltSens)); this.tiltV += (w - this.tiltV) * (Math.abs(w - this.tiltV) > .25 ? .6 : .28); });
  }
  // ---- fingers
  private landed(id: number, x: number, y: number, left: boolean) { this.usedTouch = true; if (left) { this.fingers.set(id, { x, y, role: 'stick', at: performance.now() }); this.grab(id, x, y); return; } // newest thumb steers
    const k = this.hit(x, y, 1.3); this.fingers.set(id, { x, y, role: k, at: performance.now() }); if (k) this.pressed.add(k); this.sync(); }
  private moved(id: number, x: number, y: number) { const f = this.fingers.get(id)!; f.x = x; f.y = y;
    if (f.role === 'stick') { if (!this.stick.on) this.grab(id, x, y); if (this.stick.id === id) this.drag(x, y); return; }
    if (f.role && !ROLL.includes(f.role)) return; const k = this.hit(x, y, f.role ? 1.45 : 1.1); if (k && k !== f.role && (!f.role || ROLL.includes(k))) { f.gas = k === 'fire' && (f.role === 'throttle' || f.role === 'pull'); f.role = k; this.pressed.add(k); this.sync(); navigator.vibrate?.(8); } }
  private lifted(id: number) { const f = this.fingers.get(id); if (!f) return; this.fingers.delete(id); if (f.role !== 'stick') { this.sync(); return; } if (this.stick.id !== id) return; const o = [...this.fingers].reverse().find(q => q[1].role === 'stick'); if (o) this.grab(o[0], o[1].x, o[1].y); else this.drop(); }
  private grab(id: number, x: number, y: number) { this.stick = { on: true, id, x, y, dx: 0, dy: 0 }; this.ring.classList.add('on'); this.place(); this.drawStick(); }
  private drop() { this.stick.on = false; this.stick.dx = this.stick.dy = 0; this.ring.classList.remove('on'); this.ring.style.left = this.ring.style.top = ''; this.drawStick(); }
  private place() { this.ring.style.left = this.stick.x + 'px'; this.ring.style.top = this.stick.y + 'px'; }
  /** how far the thumb can go before full lock; shorter when it landed near the edge of the glass */
  private room() { return Math.max(20, Math.min(R, (this.stick.x - this.pad.getBoundingClientRect().left - 8) * .92)); }
  private drag(x: number, y: number) { const s = this.stick; const l = this.room(), lim = (d: number, r: number) => Math.abs(d) > r * 1.3 ? d - Math.sign(d) * r * 1.3 : 0; const kx = lim(x - s.x, x < s.x ? l : R), ky = lim(y - s.y, R); if (kx || ky) { s.x += kx; s.y += ky; this.place(); } const dx = x - s.x, dy = y - s.y; s.dx = Math.max(-1, Math.min(1, dx / (dx < 0 ? this.room() : R))); s.dy = Math.max(-1, Math.min(1, dy / R)); this.drawStick(); }
  release() { this.keys.clear(); this.fingers.clear(); this.drop(); this.sync(); }
  private hit(x: number, y: number, pad: number) { let best = '', bd = 9; for (const { el, k } of this.btn) { if (el.offsetParent === null) continue; const r = el.getBoundingClientRect(), d = Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2) / (r.width / 2); if (d < pad && d < bd) { bd = d; best = k; } } return best; }
  private drawStick() { this.nub.style.transform = `translate(${this.stick.dx * 44}px, ${this.stick.dy * (this.onfoot ? 44 : 16)}px)`; }
  private sync() { const t = [...this.fingers.values()].map(f => f.role), K = (...c: string[]) => c.some(k => this.keys.has(k)); const h = this.held; h.pull = t.includes('pull') || K('Space'); // the wheelie button is pull + throttle, so one thumb is enough
    h.throttle = t.includes('throttle') || t.includes('pull') || (!this.onfoot && [...this.fingers.values()].some(f => f.gas)) || K('KeyW', 'ArrowUp'); h.brake = t.includes('brake') || K('KeyS', 'ArrowDown'); h.kick = t.includes('kick') || K('KeyK', 'KeyF'); h.run = t.includes('throttle') || K('ShiftLeft', 'ShiftRight'); h.trick = t.includes('trick') || K('KeyT'); h.use = t.includes('use') || K('KeyE'); h.fire = t.includes('fire') || K('KeyJ', 'Enter'); h.swap = t.includes('swap') || K('KeyQ');
    for (const { el, k } of this.btn) el.classList.toggle('on', t.includes(k) || !!(h as any)[k]); }
  update() { const K = (a: string, b: string) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0); const kx = K('KeyD', 'ArrowRight') - K('KeyA', 'ArrowLeft'), ky = K('KeyS', 'ArrowDown') - K('KeyW', 'ArrowUp'); const curve = (v: number) => Math.sign(v) * Math.pow(Math.max(0, Math.abs(v) - .025) / .975, 1.22); this.steer = kx || (this.stick.on ? curve(this.stick.dx) : this.tilt ? curve(this.tiltV) : 0); this.mx = kx || this.stick.dx; this.my = ky || this.stick.dy; }
  take(k: string) { return this.pressed.delete(k); }
}
const KEY: Record<string, string> = { KeyE: 'use', KeyK: 'kick', KeyT: 'trick', Digit1: 't1', Digit2: 't2', Digit3: 't3', Digit4: 't4', KeyF: 'kick', Space: 'pull', KeyR: 'reset', Escape: 'pause', KeyP: 'pause', KeyW: 'throttle', KeyS: 'brake', KeyJ: 'fire', Enter: 'fire', KeyQ: 'swap' };
