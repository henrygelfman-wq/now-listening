// Everything beyond a plain run: rival riders, Ride School lessons, trophies.
import * as T from '../lib/three.module.min.js';
import { clamp, rng } from './util.js';
import { skiWords } from './skis.js';
import { TOPS, PANTS, HEADS, LENSES, BOARDS } from './wardrobe.js';
import { Sim } from './physics.js';
import { Rider } from './rider.js';
import { Brain, HEATS, duelist, racers } from './bots.js';

const PACE = [2.3, 1.5, 1.0]; // rival drag per heat
const rest = () => new Promise(r => setTimeout(r, 0));
export class Rivals {
  constructor(scene) { this.scene = scene; this.pool = []; this.on = []; }
  clear() { for (const r of this.pool) r.rider.g.visible = r.tag.visible = false; this.on = []; this.kind = ''; }
  async dress(i, w) { // puts a rival's clothes and board on rider number i
    const P = this.pool[i] ||= { rider: new Rider(this.scene), tag: tag(this.scene) };
    if (P.id !== w.id) { P.id = w.id; P.rider.setOutfit({ top: TOPS[w.look[0]], pants: PANTS[w.look[1]], head: HEADS[w.look[2]], lens: LENSES[w.look[3]] }); await rest(); P.rider.setBoard(BOARDS[w.board]); name(P.tag, w.name); await rest(); } return P;
  }
  async start(course, kind, heat, say, line, strength) {
    this.clear(); this.kind = kind; this.heat = heat; this.say = say; const def = course.def, who = line || (kind === 'race' ? racers(def) : [duelist(def)]), { skill } = HEATS[heat];
    for (let i = 0; i < who.length; i++) {
      const w = who[i], P = await this.dress(i, w);
      const lane = kind === 'race' ? [-3.4, 3.4, 6.4][i] : 3.2, sim = new Sim(course, (e, d) => this.event(r, e, d)), r = { ...w, P, lane, scale: 1, at: 0, st: BOARDS[w.board].st }; r.sim = sim; Object.assign(sim.opts, { bot: true, hz: 90, lane, st: r.st }); sim.reset(); r.brain = new Brain(sim, { skill, race: kind === 'race', line: w.line }); r.base = PACE[heat] + i * 0.12; this.on.push(r);
    }
    if (kind === 'duel') { // practice laps set how many points a normal run is worth here, so every mountain is a fair fight
      const g = (def.goals.find(q => q.t === 'score') || { n: 20000 }).n * (strength || [0.45, 1, 2][heat]), r = this.on[0]; let sum = 0; for (let k = 0; k < 3; k++) { const s = new Sim(course); Object.assign(s.opts, r.sim.opts); s.reset(); const b = new Brain(s, { skill, line: r.line }); while (!s.done && s.t < 200) { b.think(); s.step(1 / 30); } sum += s.score; await rest(); } r.scale = g / Math.max(1, sum / 3);
    }
  }
  event(r, e, d) { if (e === 'finish') r.at = r.sim.t; if (this.quiet) return; if (e === 'trick' && this.kind === 'duel' && !d.minor && d.pts * r.scale > 700) this.say(`${r.name}: ${BOARDS[r.board].ski ? skiWords(d.name) : d.name}`); if (e === 'crash') this.say(`${r.name} went down`); }
  score(r) { return Math.round(r.sim.score * r.scale / 10) * 10; }
  step(dt, you) {
    you.draft = false; for (const r of this.on) { const s = r.sim; if (!s.done) r.brain.think(); const gap = s.s - you.s;
      if (this.kind === 'race') s.opts.drag = r.base * (1 + clamp(gap / 60, -0.3, 1.6) * (1 - this.heat * 0.25)); else s.opts.drag = 1 + clamp(gap / 60, -0.4, 1.2); // a duel stays side by side
      s.step(dt); if (you.done) continue; const dx = s.p.x - you.p.x; if (gap > 1.4 && gap < 15 && Math.abs(dx) < 1.7 && you.speed > 8) you.draft = true;
      if (Math.abs(dx) < 0.85 && Math.abs(gap) < 1.5 && Math.abs(s.p.y - you.p.y) < 1 && s.mode === 'ground' && you.mode === 'ground') { const k = (dx < 0 ? 1 : -1) * 14 * dt; you.v.x += k; s.v.x -= k * 1.3; } }
  }
  draw(dt, cam) { for (const r of this.on) { r.P.rider.update(r.sim, dt, {}); const d = cam.position.distanceTo(r.sim.p), v = r.sim.s < r.sim.c.def.length + 80 && d < 260; r.P.rider.g.visible = v; const t = r.P.tag; t.visible = v && d > 3; t.position.copy(r.sim.p); t.position.y += 2.35 + d * 0.012; const k = 0.028 * Math.max(d, 7); t.scale.set(k * 4, k, 1); t.material.opacity = clamp((d - 3) / 3) * clamp((200 - d) / 60); } }
  place(you) { return 1 + this.on.filter(r => r.at ? !you.done || r.at < you.t : !you.done && r.sim.s > you.s).length; }
  settle() { this.quiet = true; for (const r of this.on) while (!r.sim.done && r.sim.t < 240) { r.brain.think(); r.sim.step(1 / 30); } this.quiet = false; }
}
function tag(scene) { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const s = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false })); s.renderOrder = 6; s.visible = false; scene.add(s); return s; }
function name(s, n) { const t = s.material.map, g = t.image.getContext('2d'); g.clearRect(0, 0, 256, 64); g.font = '900 50px Sign,sans-serif'; g.textAlign = 'center'; g.lineWidth = 9; g.lineJoin = 'round'; g.strokeStyle = 'rgba(12,20,28,.75)'; g.strokeText(n, 128, 50); g.fillStyle = '#fff'; g.fillText(n, 128, 50); t.needsUpdate = true; }

// --- Ride School: [touch text, keyboard text, praise, test(event, data, sim, lesson state, dt)]
const air = (e, s) => e === 'trick' && s.mode === 'ground' && !s.butter;
export const LESSONS = [
  ['Slide your left thumb left, then right, to carve', 'Press the left and right arrows to carve', 'Smooth', (e, d, s, m, dt) => { if (!e) { if (s.lean < -0.5) m.l = (m.l || 0) + dt; if (s.lean > 0.5) m.r = (m.r || 0) + dt; } return m.l > 0.45 && m.r > 0.45; }],
  ['Push your left thumb up to tuck and go faster', 'Hold the up arrow to tuck and go faster', 'Quick', (e, d, s, m, dt) => { if (!e && s.tuck > 0.55) m.k = (m.k || 0) + dt; return m.k > 0.9; }],
  ['Hold Jump on the way up a ramp. Let go right at the edge', 'Hold Space on the way up a ramp. Let go right at the edge', 'That is a pop', (e, d, s, m) => { if (e === 'pop') m.p = 1; if (e === 'takeoff' && !m.p) m.p = 0; const ok = e === 'land' && m.p && d.T > 0.8; if (e === 'land') m.p = 0; return ok; }],
  ['In the air, flick your left thumb sideways: one flick is a 180', 'In the air, tap left or right: one tap is a 180', 'Clean spin', (e, d, s) => air(e, s) && /\d{3}/.test(d.name)],
  ['In the air, flick your left thumb up or down to flip', 'In the air, tap up or down to flip', 'Upside down and back', (e, d, s) => air(e, s) && Math.abs(Math.round(s.flip / 6.283)) > 0],
  ['In the air, hold Grab and slide your right thumb to pick a grab', 'In the air, hold W, A, S or D to grab', 'Good grab', (e, d, s) => air(e, s) && Object.keys(s.grabs).some(k => k < 8 && s.grabs[k] > 0.05)],
  ['In the air, hold Style and slide for the fancier grabs', 'In the air, hold Shift with W, A, S or D for style grabs', 'Stylish', (e, d, s) => air(e, s) && Object.keys(s.grabs).some(k => k > 7 && s.grabs[k] > 0.05)],
  ['On the snow, hold Butter. Slide sideways to spin it', 'On the snow, hold Shift. Add left or right to spin it', 'Buttery', (e, d) => e === 'trick' && /butter/.test(d.name)],
  ['Ride onto the box, then push your left thumb sideways to slide it', 'Ride onto the box, then hold left or right to slide it', 'Locked in', (e, d) => e === 'trick' && /slide/i.test(d.name)],
  ['Your Flow bar is full. In a jump, tap Signature', 'Your Flow bar is full. In a jump, press E', 'Now that is a signature', (e, d, s) => { if (s.sigK < 0 && !s.sigs.length && s.mode !== 'crash') { s.flow = 1; s.flowT = 0; } return e === 'trick' && /Superman|Helicopter|Iron Cross/.test(d.name); }],
];

// --- trophies: [id, name, how, test(save, last run)]
const wins = (o, n) => Object.entries(o || {}).filter(([k, v]) => v >= n).length, L = s => s.life || {};
export const TROPHIES = [
  ['school', 'Class of today', 'Finish Ride School', s => s.school], ['first', 'First tracks', 'Reach the bottom of any mountain', s => L(s).fin > 0], ['clean', 'Not a scratch', 'Finish with 10 tricks and no crash', (s, r) => r && r.fin && r.stat.tricks >= 10 && !r.stat.crashes],
  ['spin7', 'Dizzy', 'Land a 720', (s, r) => r && r.stat.spin >= 720], ['spin12', 'Lost count', 'Land a 1260', (s, r) => r && r.stat.spin >= 1260], ['dbl', 'Twice over', 'Land a double flip', (s, r) => r && r.log.some(l => /Double|Triple|Quad/.test(l.name))], ['air', 'Frequent flyer', 'Stay up for 4 seconds', (s, r) => r && r.stat.air >= 4],
  ['sig', 'Signed it', 'Land a signature move', s => L(s).sig > 0], ['sig10', 'Autograph session', 'Land 25 signature moves', s => L(s).sig >= 25], ['combo8', 'Chain reaction', 'Link 8 tricks in one combo', (s, r) => r && r.stat.combo >= 8], ['big', 'Big one', 'Score 5,000 with a single trick', (s, r) => r && r.stat.best >= 5000],
  ['s50', 'Fifty thousand', 'Score 50,000 in a run', (s, r) => r && r.score >= 50000], ['s100', 'Six figures', 'Score 100,000 in a run', (s, r) => r && r.score >= 100000], ['fast', 'Speed trap', 'Hit 120 km/h', (s, r) => r && r.stat.speed >= 120], ['race1', 'Podium', 'Win a race', s => wins(s.won.race, 1) > 0], ['race5', 'Race team', 'Win the final on 4 mountains', s => wins(s.won.race, 3) >= 4],
  ['duel1', 'Called out', 'Win a battle', s => wins(s.won.duel, 1) > 0], ['duel6', 'Nobody left', 'Beat all six rivals in a final', s => Object.keys(s.beat || {}).length >= 6], ['far', 'Still going', 'Ride 3 km in Endless', s => s.far >= 3000], ['farther', 'Never coming back', 'Ride 8 km in Endless', s => s.far >= 8000],
  ['aval', 'Outran it', 'Survive Colossus Face', s => (s.goals.colossus || [])[0]], ['steeze', 'Full steeze', 'Collect S-T-E-E-Z-E on 5 mountains', s => Object.entries(s.goals).filter(([k, g]) => !k.startsWith('daily') && k !== 'endless' && !k.startsWith('park') && g[4]).length >= 5], ['tour', 'World champion', 'Win a World Tour season', s => s.cups > 0], ['tour3', 'Dynasty', 'Win three World Tour seasons', s => s.cups >= 3], ['park', 'Architect', 'Ride a park you built with 8 pieces or more', (s, r) => r && r.fin && r.custom >= 8], ['j90', 'Ninety plus', 'Get 90 from the Big Air judges', (s, r) => r && r.stat.judge >= 90], ['gold', 'Center stage', 'Win the Big Air final', s => wins(s.won.big, 3) > 0], ['jobs', 'Good worker', 'Finish 15 daily jobs', s => (s.jobN || 0) >= 15], ['km', 'Marathon', 'Ride 42 km in total', s => L(s).dist >= 42000], ['legend', 'Legend', 'Reach the top rank', (s, r, n) => n >= 9],
];

// --- daily jobs: three small targets that change at midnight. r = { stat, log, score, fin, def, mode, won }
const has = re => r => r.log.some(l => re.test(l.name)), GR = /Nose grab|Mute|Indy|Stalefish|Tail grab|Japan|Melon|Method|Rocket Air|Crail|Truckdriver|Roast Beef|Bloody Dracula|Stiffy|Seatbelt|Cannonball/g;
const JOBS = [['Score 15,000 in one run', r => r.score >= 15000 && !r.def.big], ['Land a 720', r => r.stat.spin >= 720], ['Slide 5 rails or boxes in one run', r => r.stat.rails >= 5], ['Win a race', r => r.mode === 'race' && r.won], ['Win a trick battle', r => r.mode === 'duel' && r.won], ['Finish with 5 tricks and no crash', r => r.fin && r.stat.tricks >= 5 && !r.stat.crashes], ['Get 65 from the Big Air judges', r => r.stat.judge >= 65], ['Land a flip with a Method', r => r.log.some(l => /Method/.test(l.name) && /flip|Cork|Rodeo|Misty/i.test(l.name))], ['Land a butter', has(/butter/)], ['Link 5 tricks in one combo', r => r.stat.combo >= 5], ['Hit 100 km/h', r => r.stat.speed >= 100], ['Stay up for 2.5 seconds', r => r.stat.air >= 2.5], ['Land a trick riding switch', has(/^Switch/)], ['Land 4 different grabs in one run', r => new Set(r.log.flatMap(l => l.name.match(GR) || [])).size >= 4], ['Ride 1 km in Endless', r => r.def.endless && r.stat.dist >= 1000], ['Land a board slide or lipslide', has(/Boardslide|Lipslide/)]];
export const today = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
export function jobsFor(day) { const R = rng(day * 31 + 7), L = JOBS.map((j, i) => i), o = []; while (o.length < 3) o.push(...L.splice(Math.floor(R() * L.length), 1)); return o.map(i => JOBS[i]); }
