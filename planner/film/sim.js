// Moves players and the ball. Attackers follow the play; defenders find their own spots unless told otherwise.
import { clamp, lerp, hyp } from './engine.js';
const NUM = { a1: 7, a2: 22, a3: 4, a4: 19, a5: 1, a6: 9, d1: 14, d2: 28, d3: 5, d4: 33, d5: 2, d6: 6, g: 30 };
export const SETS = { '231': { a1: [-9, 16], a2: [9, 16], a3: [-14, 3], a4: [0, 5], a5: [14, 3], a6: [0, -6] }, '141': { a1: [0, 17], a2: [14, 9], a3: [-14, 9], a4: [-2.2, 5], a5: [2.4, 5.5], a6: [0, -6] } };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export class Sim {
  constructor(cast, { ball, you, fx } = {}) { this.p = {}; this.t = 0; this.q = []; this.fx = fx || (() => { }); this.you = you; this.done = null; for (const k in cast) this.p[k] = this.make(k, ...cast[k]); this.ball = { x: 0, y: 1, z: 0, holder: null }; this.last = null; if (ball) this.give(ball); for (const k in this.p) { const p = this.p[k]; if (p.def && k !== 'g') this.place(p); this.face(p, 1); } this.settle(); }
  make(k, x = 0, z = 0) { const def = k[0] === 'd' || k === 'g'; return { k, x, z, tx: x, tz: z, vx: 0, vz: 0, yaw: 0, ph: Math.random() * 6, stance: def ? .7 : .15, kit: k === 'g' ? 'gk' : k === this.you ? 'you' : def ? 'def' : 'atk', no: NUM[k] || 11, def, pole: def && k !== 'g' && k !== 'd2', check: 0, swing: 0, mode: def ? 'auto' : 'hold', man: def && k !== 'g' ? 'a' + k[1] : null, max: 7.4, d: 1.5 }; }
  settle() { for (const k in this.p) { const p = this.p[k]; if (p.def) { this.think(p); p.x = p.tx; p.z = p.tz; } p.vx = p.vz = 0; this.face(p, 1); } }
  place(p) { const m = this.p[p.man]; if (m && !p.x && !p.z) { p.x = m.x * .8; p.z = m.z * .8; } }
  give(k) { const p = this.p[k]; for (const i in this.p) this.p[i].has = false; p.has = true; this.ball.holder = p; this.ball.fly = null; this.ball.loose = false; this.last = k; }
  add(list) { for (const e of list) this.q.push({ t: this.t + e[0], a: e.slice(1) }); this.q.sort((a, b) => a.t - b.t); }
  get bp() { const b = this.ball; return b.fly ? { x: b.fly.x1, z: b.fly.z1 } : b.holder || b; }
  do([k, op, ...a]) {
    const B = this.ball, p = this.p[k];
    if ((op === 'pass' || op === 'shot') && B.fly && B.holder !== p) { const d = B.fly.d - B.fly.t + .2; for (const e of this.q) e.t += d; this.q.unshift({ t: this.t + d, a: [k, op, ...a] }); return; } // wait for the catch
    if (k === 'end') { this.done = op; this.fx('end', op); return; } if (k === 'say') { this.fx('say', op, a[0]); return; } if (!p) return;
    if (op === 'to') { p.mode = 'to'; p.sx = p.x; p.sz = p.z; p.ex = a[0]; p.ez = a[1]; p.t0 = this.t; p.dur = Math.max(a[2] || .3, hyp(a[0] - p.x, a[1] - p.z) / 7); }
    else if (op === 'mark' || op === 'trail' || op === 'body') { p.mode = op; p.on = a[0]; p.d = a[1] ?? 1.3; }
    else if (op === 'auto') { p.mode = 'auto'; if (a[0]) p.man = a[0]; }
    else if (op === 'hold') { p.mode = 'to'; p.sx = p.ex = p.x; p.sz = p.ez = p.z; p.t0 = this.t; p.dur = .1; }
    else if (op === 'pass') { const r = this.p[a[0]]; if (!B.holder) return; p.swing = 1; const L = hyp(r.x - B.x, r.z - B.z), d = Math.max(.28, L / 25); const f = this.lead(r, d); this.fly(f.x, 1.7, f.z, d, L * .045, () => { this.give(a[0]); this.fx('catch'); }, 'pass'); }
    else if (op === 'shot') { p.swing = 1; const res = a[0], s = a[1] ?? (p.x > 0 ? -1 : 1), g = this.p.g, L = hyp(B.x, B.z), d = Math.max(.2, L / 38); if (res === 'goal') { this.fly(s * .72, .5, -.5, d, 0, () => { this.fx('goal'); this.net = { x: s * .72, z: -1.4 }; this.fly(s * .72, .1, -1.5, .3, 0, () => { }); }, 'shot'); } else if (res === 'save') { if (g) { g.mode = 'to'; g.sx = g.x; g.sz = g.z; g.ex = s * .5; g.ez = .5; g.t0 = this.t; g.dur = d; g.reach = s * .8; } this.fly(s * .62, 1.2, .55, d, 0, () => { this.give('g'); this.fx('save'); }, 'shot'); } else this.fly(s * 2.1, 1.6, -3, d * 1.1, 0, () => { this.fx('wide'); this.fly(s * 4, .1, -14, .6, 0, () => { }); }, 'shot'); }
    else if (op === 'loose') { this.fx('loose'); this.fly(a[0], .1, a[1], .5, 1, () => { B.loose = true; }, 'loose'); }
    else if (op === 'pick') { this.give(k); p.scoop = 0; this.fx('scoop'); if (p.def) p.kit = p.k === this.you ? 'you' : p.kit; }
    else if (op === 'scoop') p.scoop = 1; else if (op === 'check') { p.check = 1; this.fx('check'); } else if (op === 'max') p.max = a[0];
  }
  lead(r, d) { if (r.mode === 'to') { const k = clamp((this.t + d - r.t0) / r.dur, 0, 1); return { x: lerp(r.sx, r.ex, k), z: lerp(r.sz, r.ez, k) }; } return { x: r.tx, z: r.tz }; }
  fly(x1, y1, z1, d, arc, end, kind) { const B = this.ball; for (const i in this.p) this.p[i].has = false; B.holder = null; B.loose = false; B.fly = { x0: B.x, y0: B.y, z0: B.z, x1, y1, z1, t: 0, d, arc, end }; if (kind) this.fx(kind); }
  think(p) { // where a defender wants to be
    const b = this.bp, g = this.p[p.on || p.man];
    if (p.k === 'g') { if (p.mode === 'to') return; const a = Math.atan2(b.x, Math.max(b.z, -1.5)), r = b.z < -1 ? .7 : 1.15; p.tx = Math.sin(a) * r; p.tz = b.z < -1 ? .45 : Math.max(.35, Math.cos(a) * r); return; }
    if (p.mode === 'to' || !g) return; const dx = g.x, dz = g.z - (g.z < 0 ? -.2 : .3), L = hyp(dx, dz) || 1;
    if (p.mode === 'trail') { p.tx = g.x + dx / L * p.d - g.vx * .1; p.tz = g.z + dz / L * p.d - g.vz * .1; return; }
    if (p.mode === 'mark' || p.mode === 'body') { p.tx = g.x + g.vx * .12 - dx / L * p.d; p.tz = g.z + g.vz * .12 - dz / L * p.d; this.crease(p); return; }
    const has = this.ball.holder === g || (this.ball.fly && hyp(b.x - g.x, b.z - g.z) < 1.5), v = hyp(b.x - g.x, b.z - g.z);
    if (has) { const d = g.z < -2 ? 2.4 : 1.6; p.tx = g.x - dx / L * d; p.tz = g.z - dz / L * d; if (g.z < -2) { p.tz = Math.max(p.tz, g.z * .55); } }
    else { const cr = L < 7, s = cr ? 1.15 : clamp((v - 4) * .30, 1.4, 6.2), gx = -dx / L, gz = -(dz - 3) / hyp(dx, dz - 3), bx = (b.x - g.x) / (v || 1), bz = (b.z - g.z) / (v || 1), q = cr ? .75 : .3; let ux = lerp(gx, bx, q), uz = lerp(gz, bz, q); const n = hyp(ux, uz) || 1; p.tx = g.x + ux / n * s; p.tz = g.z + uz / n * s; }
    this.crease(p);
  }
  crease(p) { const r = hyp(p.tx, p.tz); if (r < 3.2) { const k = 3.2 / (r || 1); p.tx = (p.tx || .1) * k; p.tz *= k; } }
  face(p, k) { const b = this.ball, g = this.p[p.on || p.man], sp = hyp(p.vx, p.vz); let y, look; const to = o => Math.atan2(o.x - p.x, o.z - p.z), bq = b.fly || b.holder || b.loose ? b : { x: 0, z: 0 };
    if (p.k === 'g') y = to(bq); else if (p.def) { const on = p.mode !== 'to' && g && hyp(g.x - p.x, g.z - p.z) < 3.4 && g.has; const T = on ? g : bq; y = to(T); if (sp > 5) { const m = Math.atan2(p.vx, p.vz); y += wrap(m - y) * .5; } look = to(bq); p.aim = on || (g && hyp(g.x - p.x, g.z - p.z) < 3) ? g : bq; } else { y = p.has ? (sp > 1.2 ? Math.atan2(p.vx, p.vz) : Math.atan2(-p.x, -p.z)) : sp > 2.5 ? Math.atan2(p.vx, p.vz) : to(bq); if (p.swing > 0) y = b.fly ? Math.atan2(b.fly.x1 - p.x, b.fly.z1 - p.z) : y; look = p.has ? Math.atan2(-p.x, -p.z) : to(bq); }
    p.yaw += wrap(y - p.yaw) * k; if (look !== undefined) p.look = p.yaw + clamp(wrap(look - p.yaw), -1.25, 1.25); }
  step(dt) {
    this.t += dt; while (this.q.length && this.q[0].t <= this.t) this.do(this.q.shift().a);
    for (const i in this.p) { const p = this.p[i]; if (p.ctl) { this.after(p, dt); continue; } if (p.mode === 'to') { const k = clamp((this.t - p.t0) / p.dur, 0, 1), e = k * k * (3 - 2 * k) * .35 + k * .65; p.tx = lerp(p.sx, p.ex, e); p.tz = lerp(p.sz, p.ez, e); if (p.k === 'g' && k >= 1 && !p.reach) p.mode = 'auto'; } else if (p.def) this.think(p);
      const w = p.mode === 'to' ? 11 : 6.5; let ax = (p.tx - p.x) * w * w - p.vx * 2 * w, az = (p.tz - p.z) * w * w - p.vz * 2 * w; const A = hyp(ax, az), AM = p.mode === 'to' ? 90 : 34; if (A > AM) { ax *= AM / A; az *= AM / A; } p.vx += ax * dt; p.vz += az * dt; const s = hyp(p.vx, p.vz), mx = p.mode === 'to' ? 8.6 : p.max; if (s > mx) { p.vx *= mx / s; p.vz *= mx / s; } p.x += p.vx * dt; p.z += p.vz * dt; this.after(p, dt); }
    const L = Object.values(this.p); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j], dx = b.x - a.x, dz = b.z - a.z, d = hyp(dx, dz); if (d < .72 && d > .001) { const m = (.72 - d) / 2 / d; a.x -= dx * m; a.z -= dz * m; b.x += dx * m; b.z += dz * m; } }
    const B = this.ball, f = B.fly; if (f) { f.t += dt; const k = Math.min(1, f.t / f.d); B.x = lerp(f.x0, f.x1, k); B.z = lerp(f.z0, f.z1, k); B.y = lerp(f.y0, f.y1, k) + Math.sin(k * Math.PI) * f.arc; if (k >= 1) { B.fly = null; f.end(); } }
  }
  after(p, dt) { const s = hyp(p.vx, p.vz); p.ph += dt * (s > .25 ? 3.2 + s * 1.35 : 0); const st = p.def ? (p.k === 'g' ? .75 : clamp(1.15 - s / 7, .15, 1)) : p.has && s < 1 ? .25 : .1; p.stance += (st - p.stance) * Math.min(1, dt * 7); this.face(p, Math.min(1, dt * 9)); if (p.check > 0) p.check = Math.max(0, p.check - dt * 3); if (p.swing > 0) p.swing = Math.max(0, p.swing - dt * 3.2); if (p.k !== 'g') p.hand = p.def ? 1 : p.hand || (p.x > 0 ? 1 : -1); }
  view() { return { players: Object.values(this.p), ball: this.ball, you: this.you && this.p[this.you] }; }
}
