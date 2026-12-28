// The lobby: a village square you ride around in, with a door to everything in the game.
import { Vector3 as V } from '../lib/three.module.min.js';
import { clamp, damp, lerp, smooth } from './util.js';
import { Sim, basisQ } from './physics.js';
import { LEVELS } from './levels.js';

export const SPOTS = [ // u = metres right, s = metres down the square
  { id: 'hill', name: 'All mountains', go: 'Pick a mountain', u: 0, s: 104 }, { id: 'big', name: 'Big Air', go: 'Enter Big Air', u: -12.5, s: 95 }, { id: 'park', name: 'Park Builder', go: 'Build a park', u: 12.5, s: 95 },
  { id: 'board', name: 'Board shop', go: 'Try boards on', u: -13, s: 42 }, { id: 'style', name: 'Style', go: 'Change your outfit', u: -13, s: 68 }, { id: 'lodge', name: 'Lodge', go: 'See your progress', u: 13.5, s: 46 }, { id: 'tour', name: 'World Tour', go: 'Open World Tour', u: 14, s: 72 },
  { id: 'jobs', name: 'Daily jobs', go: 'Read the board', u: 6.5, s: 32 }, { id: 'school', name: 'Ride School', go: 'Start Ride School', u: -6.5, s: 32 }];
const base = LEVELS.find(l => l.id === 'slush');
export const LOBBY = { ...base, id: 'lobby', name: 'Lobby', track: 'lofi', lobby: true, noFinish: true, noLetters: true, park: false, lift: false, length: 420, slope: 0.02, half: 31, wander: 0, roll: 0, rough: 0, groom: 0.35, bank: 0.55, treeline: 3, treeDensity: 0.5, seed: 58, spin: 0.4,
  sun: [-0.62, 0.4, 0.5], sunCol: 0xffb07c, sunI: 3.3, skyCol: 0x8a8fd0, gndCol: 0xa58fa6, hemiI: 1.35, exposure: 1.08, sky: { top: 0x23295f, mid: 0x8a6aa8, hor: 0xffa27a, cloud: 0.62 }, haze: 0xb793b4, hazeSun: 0xffa983, hazeD: 0.0007, sea: -150, snowfall: 0.25, goals: [],
  prof: s => s < 6 ? (6 - s) * 0.16 + Math.max(0, -s - 10) * 0.2 : s < 122 ? -(s - 6) * 0.012 : -1.4 - Math.min(40, s - 122) ** 2 * 0.004 - Math.max(0, s - 162) * 0.32,
  build: () => ({ jumps: [{ s: 82, u: -8, w: 4.4, len: 6.5, h: 1.5, gap: 4, land: 12, bump: 0.5 }, { s: 84, u: 9, w: 4.4, len: 5.5, h: 1.1, gap: 3, land: 10, bump: 0.4 }], rails: [], cliffs: [] }) };
const SOLID = [[-19.6, 42, 5.8], [-19.6, 68, 5.8], [21.5, 46, 6.8], [19.6, 72, 3.4], [0, 62, 2.0], [6.5, 33.6, 1.4], [-7, 113, 1], [7, 113, 1], [12.5, 98.4, 1.9], [-12.5, 99, 1.9]], n1 = new V(), d1 = new V();

export class Skater { // free riding on the flat; jumps and tricks use the real physics
  constructor(sim, u, s, face = 0) { this.sim = sim; sim.reset(); this.put(u, s, face); this.hold = false; this.dy = 0; }
  put(u, s, face) { const q = this.sim; q.p.set(u, q.c.height(u, s), -s); q.v.set(0, 0, 0); q.d.set(-Math.sin(face), 0, -Math.cos(face)); q.sw = 1; q.mode = 'ground'; this.set(); }
  set() { const q = this.sim; q.c.normal(q.p.x, -q.p.z, q.n); q.d.addScaledVector(q.n, -q.d.dot(q.n)).normalize(); basisQ(q.d, q.n, q.q); q.B.copy(q.q); }
  step(dt, wx, wz, hold) {
    const q = this.sim, p = q.p, v = q.v; q.flow = 0; if (q.mode !== 'ground') { q.step(dt); this.keep(); this.hold = hold; return; }
    q.t += dt; q.safeT += dt; q.airT = 0; q.imp = damp(q.imp, 0, 5, dt); const w = Math.hypot(wx, wz), k = w > 0.05 ? 2.3 : 1.1; v.x += (wx * 9.5 - v.x) * (1 - Math.exp(-k * dt)); v.z += (wz * 9.5 - v.z) * (1 - Math.exp(-k * dt)); const sp = Math.hypot(v.x, v.z);
    const ox = p.x, oz = p.z, oy = p.y; p.x += v.x * dt; p.z += v.z * dt; this.keep(); let y = q.c.height(p.x, -p.z); if (y - oy > 0.4) { p.x = ox; p.z = oz; v.x *= -0.2; v.z *= -0.2; y = q.c.height(ox, -oz); }
    if (sp > 0.35) { d1.set(v.x / sp, 0, v.z / sp).multiplyScalar(q.sw); const a = Math.atan2(q.d.z * d1.x - q.d.x * d1.z, q.d.x * d1.x + q.d.z * d1.z), r = clamp(a * 9, -5, 5); const c = Math.cos(r * dt), s = Math.sin(r * dt), x = q.d.x, z = q.d.z; q.d.set(x * c + z * s, 0, z * c - x * s); q.lean = damp(q.lean, clamp(-r * 0.42) + -clamp(r * 0.42), 6, dt); q.skid = damp(q.skid, clamp(Math.abs(a) * 0.9 + (w < 0.05 ? 0.12 : 0)) * clamp(sp / 6), 9, dt); } else { q.lean = damp(q.lean, 0, 6, dt); q.skid = 0; }
    if (hold) q.charge = Math.min(1, q.charge + dt * 2.4); const pop = this.hold && !hold; this.hold = hold; const dy = (y - oy) / dt;
    if (pop) { v.y = Math.max(0, this.dy) + 3.2 + q.charge * 2.8; p.y = y + 0.03; this.set(); q.takeoff(true); q.charge = 0; q.emit('pop', 1); return; }
    if (oy - y > 0.12 && this.dy > 0.8) { p.y = oy; v.y = this.dy * 1.25; q.takeoff(false); return; }
    this.dy = clamp(dy, -4, 6); p.y = y; v.y = 0; if (!hold) q.charge = damp(q.charge, 0, 14, dt); this.set();
  }
  keep() { // edges of the square and everything solid in it
    const { p, v } = this.sim; let s = -p.z; const X = 20, a = 9, b = 112; if (Math.abs(p.x) > X) { p.x = Math.sign(p.x) * X; v.x *= -0.2; } if (s < a) { p.z = -a; v.z = Math.min(0, v.z); } if (s > b) { p.z = -b; v.z = Math.max(0, v.z); }
    for (const [u, q, r] of SOLID) { const dx = p.x - u, dz = p.z + q, l = Math.hypot(dx, dz), R = r + 0.4; if (l < R && l > 0.01) { p.x = u + dx / l * R; p.z = -q + dz / l * R; const n = (v.x * dx + v.z * dz) / l; if (n < 0) { v.x -= n * dx / l; v.z -= n * dz / l; } } }
  }
}
const LINES = { moss: ['No rush. The snow is not going anywhere.', 'Try a butter between jumps. It keeps the combo alive.'], juno: ['Thirty rails at Slush Garden. I counted.', 'Tap Slides on a rail to switch your feet.'], tavi: ['Tuck. Then tuck more.', 'Sit behind me in a race. The slipstream is free speed.'], okapi: ['Let go of Jump right on the lip. You will feel it.', 'Pipe tricks land better if you spin once and stop.'], fern: ['Blackfir after a storm. Nothing else comes close.', 'Hold a grab longer and it gets tweaked. Judges love it.'], dutch: ['I came back for one more season. That was four seasons ago.', 'At Big Air, the same trick twice only counts once.'] };
export const says = id => LINES[id][Math.floor(Math.random() * LINES[id].length)];
const LOOP = [[-10, 24], [-8, 50], [-8, 70], [-8, 90], [2, 94], [8, 86], [8, 60], [9, 40], [1, 22]];
export class Lobby {
  constructor(sim, rivals, scene) { this.me = new Skater(sim, 0, 17); this.sim = sim; this.yaw = 0; this.npc = []; this.near = null; this.rivals = rivals; }
  end() { this.gone = true; for (const n of this.npc) n.P.rider.g.traverse(m => { if (m.isMesh && m.userData.sh !== undefined) m.castShadow = m.userData.sh; }); }
  async fill(list) { // rivals wander in one at a time so nothing stutters
    const spots = [[-2.9, 57.2, 2.5], [2.5, 57.0, 3.7]]; for (let i = 0; i < list.length; i++) { const P = await this.rivals.dress(i, list[i]); if (this.gone) return; const sim = new Sim(this.sim.c), sk = new Skater(sim, ...(i < 2 ? spots[i] : [LOOP[i * 3 % 9][0], LOOP[i * 3 % 9][1], 0])); sim.opts.bot = true; this.npc.push({ w: list[i], P, sk, i, k: (i * 3 + 1) % 9, still: i < 2, wait: 0 }); P.rider.g.visible = true; }
  }
  step(dt, time) {
    const I = this.sim.input, me = this.sim, f = this.yaw, sx = Math.sin(f), cx = Math.cos(f), m = Math.min(1, Math.hypot(I.x, I.y)); this.me.step(dt, (I.x * cx - I.y * sx) * (m > 0 ? 1 : 0), -I.x * sx - I.y * cx, I.hold);
    const sp = Math.hypot(me.v.x, me.v.z); if (sp > 1 && me.mode === 'ground' && I.y > -0.55) { const h = Math.atan2(-me.v.x, -me.v.z), a = Math.atan2(Math.sin(h - f), Math.cos(h - f)); this.yaw += a * (1 - Math.exp(-1.25 * dt)) * smooth(1, 5, sp); }
    for (const n of this.npc) { const q = n.sk.sim, p = q.p; if (n.still) { const a = Math.atan2(-(me.p.x - p.x), -(me.p.z - p.z)); n.sk.sim.t += dt; n.look = a; } else { const [u, s] = LOOP[n.k], dx = u - p.x, dz = -s - p.z, l = Math.hypot(dx, dz) || 1, near = Math.hypot(me.p.x - p.x, me.p.z - p.z) < 2.6; if (l < 3) n.k = (n.k + 1) % 9; const go = near ? 0 : 0.62 + n.i * 0.05; if (q.mode === 'air') { q.input.x = n.i % 2 ? 1 : -1; if (q.tland < 0.5) q.input.x = 0; } n.sk.step(dt, dx / l * go, dz / l * go, -p.z > 76 && -p.z < 81 && u === -8); }
      n.P.rider.update(q, Math.max(dt, 1e-4), { menu: n.still || Math.hypot(q.v.x, q.v.z) < 0.6 && q.mode === 'ground', time: time + n.i * 2.7 }); }
    if (this.npc.length && (this.tick = (this.tick || 0) + 1) % 20 === 0) { const n = this.npc[this.tick / 20 % this.npc.length], p = n.sk.sim.p, near = Math.hypot(me.p.x - p.x, me.p.z - p.z) < 22; if (n.sh !== near) { n.sh = near; n.P.rider.g.traverse(m => { if (m.isMesh) { m.userData.sh ??= m.castShadow; m.castShadow = near && m.userData.sh; } }); } }
    let best = null, bd = 9; for (const q of SPOTS) { const d = Math.hypot(me.p.x - q.u, -me.p.z - q.s); if (d < 3.4 && d < bd) { bd = d; best = q; } } for (const n of this.npc) { const d = Math.hypot(me.p.x - n.sk.sim.p.x, me.p.z - n.sk.sim.p.z); if (d < 2.9 && d < bd - 0.4) { bd = d; best = n; } } this.near = best;
  }
  tags(cam) { for (const n of this.npc) { const t = n.P.tag, p = n.sk.sim.p, d = cam.position.distanceTo(p), k = 0.03 * Math.max(d, 7); t.visible = true; t.position.copy(p); t.position.y += 2.25 + d * 0.012; t.scale.set(k * 4, k, 1); t.material.opacity = clamp((d - 2) / 2) * clamp((60 - d) / 15); } }
}
