// Rider simulation: edge grip, take-offs, air rotation, rails, landings and trick scoring. No rendering here.
import { Vector3 as V, Quaternion as Q, Matrix4 } from '../lib/three.module.min.js';
import { clamp, lerp, damp, smooth, PI, TAU } from './util.js';

const G = 11.5, UP = new V(0, 1, 0), X = new V(1, 0, 0);
const t1 = new V(), t2 = new V(), t3 = new V(), q1 = new Q(), m1 = new Matrix4();
export const GRABS = ['Nose grab', 'Mute', 'Indy', 'Stalefish', 'Tail grab', 'Japan', 'Melon', 'Method', // Grab button, clockwise from up
  'Rocket Air', 'Crail', 'Truckdriver', 'Roast Beef', 'Bloody Dracula', 'Stiffy', 'Seatbelt', 'Cannonball', 'Shifty']; // Style button, clockwise from up; Shifty with no direction
// stick to clean directions: sideways, up/down, or both on the diagonal
export const SIGS = ['Superman', 'Helicopter', 'Iron Cross'], SIGT = 1.0; // signature moves: need a full Flow bar and a big jump
const dirs = (x, y) => { if (Math.hypot(x, y) < 0.42) return [0, 0]; const a = Math.atan2(Math.abs(y), Math.abs(x)); return [a < 1.1 ? Math.sign(x) : 0, a > 0.47 ? Math.sign(y) : 0]; };

export function basisQ(d, n, out) { // board forward d (-Z), up n
  t1.crossVectors(d, n).normalize(); t2.copy(n); t3.crossVectors(t1, t2).normalize();
  m1.makeBasis(t1, t2, t3); return out.setFromRotationMatrix(m1);
}

export class Sim {
  constructor(course, emit) { this.c = course; this.emit = emit || (() => {}); this.input = { x: 0, y: 0, hold: false, sty: false, gx: 0, gy: 0 }; this.opts = { assist: true, goofy: false, st: [3, 3, 3, 3], drag: 1, lane: 0, hz: 150, bot: false }; this.reset(); }

  reset() {
    const c = this.c; this.p = new V(c.cx(6) + this.opts.lane, 0, -6); this.p.y = c.height(this.p.x, 6);
    this.v = new V(0, 0, -0.01); this.d = new V(0, 0, -1); this.n = new V(0, 1, 0); this.q = new Q(); this.B = new Q();
    this.sw = 1; this.mode = 'ground'; this.t = 0; this.airT = 0; this.spin = 0; this.flip = 0; this.sv = 0; this.fv = 0;
    this.charge = 0; this.wasHold = false; this.lean = 0; this.skid = 0; this.brake = 0; this.tuck = 0; this.rail = null; this.railYaw = 0; this.press = 0;
    this.grab = -1; this.grabT = 0; this.grabs = {}; this.imp = 0; this.crashT = 0; this.safeT = 0; this.landN = new V(0, 1, 0); this.tland = 9; this.contact = 1;
    this.score = 0; this.combo = []; this.comboPts = 0; this.comboT = 0; this.flow = 0; this.done = false; this.log = []; this.predT = 0; this.pipeAir = 0;
    this.stat = { gates: 0, air: 0, rails: 0, spin: 0, near: 0, letters: 0, sig: 0, flips: 0, tricks: 0, dist: 0, combo: 0, crashes: 0, pipe: 0, speed: 0, best: 0, bestName: '', survive: 0 };
    this.aval = this.c.def.avalanche ? -70 : null; this.nearDone = new Set(); this.takeSw = 1; this.lockN = 0;
    this.spinT = this.flipT = this.spinD = this.flipD = 0; this.arm = false; this.nollie = false; this.railSpin = 0; this.railOff = 0; this.blunt = 0;
    this.butter = 0; this.bEnd = 1; this.bT = 0; this.bYaw = 0; this.bv = 0; this.bTgt = 0; this.bD = 0; this.styOk = true; this.wasSty = false;
    this.sigK = -1; this.sigT = 0; this.sigs = []; this.sigHeld = false; this.draft = false; this.h = 1 / 150;
    if (!this.opts.bot) { for (const g of this.c.gates) g.hit = false; for (const l of this.c.letters) l.got = false; } this.takeT = 0;
    basisQ(this.d, this.c.normal(this.p.x, 6, this.n), this.q); this.B.copy(this.q);
  }
  get s() { return -this.p.z; }
  get speed() { return this.v.length(); }

  step(dt) {
    this.t += dt; const N = Math.max(1, Math.ceil(dt * this.opts.hz)), h = this.h = dt / N;
    for (let i = 0; i < N; i++) this.sub(h);
    this.scoreStep(dt);
    this.stat.speed = Math.max(this.stat.speed, this.speed * 3.6);
    this.imp = damp(this.imp, 0, 5, dt);
    if (this.aval !== null && !this.done && this.t > 0.5) {
      const gap = this.s - this.aval, target = clamp(this.speed * 0.9 + (gap - 45) * 0.12, 15, 34);
      const easy = this.mode === 'crash' || (this.stat.crashes && this.mode === 'ground' && this.safeT < 2.2 && this.speed < 20);
      this.avalV = damp(this.avalV || 10, easy ? 7 : Math.min(target, 12 + this.t * 2), easy ? 3 : 1, dt); this.aval += this.avalV * dt;
      if (gap < 3 && this.mode !== 'buried') { this.mode = 'buried'; this.done = true; this.dropCombo(); this.emit('buried'); }
    }
    if (!this.done && this.s > this.c.def.length) {
      if (this.mode === 'ground') { this.bank(); this.done = true; this.stat.survive = 1; this.emit('finish'); }
    }
  }

  sub(dt) {
    const { c, p, v, d, n } = this, I = this.input;
    if (this.mode === 'buried') return;
    if (this.mode === 'crash') return this.crashStep(dt);
    if (this.mode === 'rail') return this.railStep(dt);
    if (this.mode === 'air') return this.airStep(dt);

    // --- on snow
    this.airT = 0; this.safeT += dt;
    const sp = v.length(), pressing = this.butterStep(dt, sp), ix = this.done || pressing ? 0 : I.x, iy = pressing ? 0 : I.y;
    c.normal(p.x, -p.z, n);
    d.addScaledVector(n, -d.dot(n)).normalize();
    this.brake = damp(this.brake, this.done ? 1 : clamp(-iy * 1.4 - 0.35), 8, dt); this.tuck = damp(this.tuck, this.done ? 0 : clamp(iy * 1.3 - 0.2), 6, dt);
    const turn = lerp(2.7, 1.45, smooth(6, 27, sp)) * (1 - 0.35 * this.tuck) * smooth(0.2, 3, sp + 1) * (0.88 + this.opts.st[3] * 0.04);
    let w = -ix * turn; this.lean = damp(this.lean, ix, 7, dt);
    // travel direction of the board, then settle toward where we are actually moving
    const tr = t1.copy(d).multiplyScalar(this.sw);
    if (Math.abs(ix) < 0.15) {
      t2.copy(v).addScaledVector(n, -v.dot(n));
      if (this.c.inPipe(-p.z)) { t2.normalize(); t2.z -= 0.25; } else { t2.normalize(); t2.z -= 0.55; t2.x += (this.cxd(-p.z)) * 0.55; }
      t2.addScaledVector(n, -t2.dot(n)).normalize();
      w += clamp(t3.crossVectors(tr, t2).dot(n) * 3, -1.4, 1.4);
    } else if (!c.inPipe(-p.z) && tr.z > -0.15 && ix * tr.x > 0) w *= 0.12; // never turns back up the hill
    d.applyQuaternion(q1.setFromAxisAngle(n, w * dt)); tr.copy(d).multiplyScalar(this.sw);

    v.y -= G * dt; const vn = v.dot(n); v.addScaledVector(n, -vn);
    const along = v.dot(tr); t2.copy(v).addScaledVector(tr, -along); const lat = t2.length();
    const grip = lerp(4.6 + this.opts.st[3] * 0.3, 2.4, this.brake), k = Math.exp(-grip * dt), keep = Math.sqrt(along * along + 0.86 * lat * lat * (1 - k * k));
    this.skid = damp(this.skid, clamp(lat / 6) + this.brake * clamp(sp / 8), 12, dt);
    v.copy(tr).multiplyScalar(keep * Math.sign(along || 1)).addScaledVector(t2, k);
    const cd = lerp(0.0046, 0.0028, this.tuck) * (c.def.powder ? 1.05 : 1) * (1.21 - this.opts.st[0] * 0.07) * (this.flow >= 1 ? 0.75 : 1) * this.opts.drag * (this.draft ? 0.7 : 1);
    let fr = 0.035 * G + cd * sp * sp + this.brake * 9 + (this.done ? 5 : 0) + Math.max(0, sp - 33) * 0.8 + (c.inPipe(-p.z) ? Math.max(0, sp - 15) * 0.7 : 0);
    if (sp > 0.05) v.multiplyScalar(Math.max(0, 1 - fr * dt / sp));
    if (sp < 5 && !this.done && this.brake < 0.4) v.addScaledVector(tr, 5 * dt);
    // keep riders on the run
    const u = p.x - c.cx(-p.z), lim = c.def.half + (c.def.walls ? -1.5 : c.def.pipe ? 0 : 14);
    if (Math.abs(u) > lim) { const o = Math.abs(u) - lim, sg = Math.sign(u); v.x -= sg * o * 2.2 * dt; d.x -= sg * this.sw * o * 0.06 * dt; d.normalize(); }
    // pumping the halfpipe
    if (c.inPipe(-p.z)) {
      const au = Math.abs(p.x), out = v.x * Math.sign(p.x);
      if (au > 4 && out > 1.5 && v.y > 0) { const want = 8.6 + this.charge * 1.5 + this.flow * 0.8, vl = Math.hypot(v.x, v.y); if (vl < want + 4) { const f = 1 + Math.min(0.9, (want + 4 - vl) * 0.2) * dt; v.x *= f; v.y *= f; } }
    }
    // jump preload and pop
    if (I.hold && !this.done) this.charge = Math.min(1, this.charge + dt * 2.2);
    let popped = false;
    if (this.wasHold && !I.hold && !this.done) {
      const pop = 2.6 + this.charge * (2.3 + this.opts.st[2] * 0.3) + (this.flow >= 1 ? 0.8 : 0);
      v.addScaledVector(c.inPipe(-p.z) ? n : t2.copy(n).lerp(UP, 0.6).normalize(), c.inPipe(-p.z) && Math.abs(p.x) > 6 ? 0.4 : pop);
      if (c.inPipe(-p.z) && Math.abs(p.x) > 6) v.y += pop * 0.45;
      const lip = c.inPipe(-p.z) ? null : [...c.jumps, ...c.cliffs].find(j => { const g = j.s + p.z; return g > -0.5 && g < Math.max(2.6, sp * 0.16); });
      if (lip && this.charge > 0.5) { v.y += 1.1; this.flow = clamp(this.flow + 0.07); this.emit('perfect'); } // let go right at the lip
      popped = true; this.emit('pop', this.charge);
    }
    this.wasHold = I.hold; if (!I.hold) this.charge = damp(this.charge, 0, 14, dt);

    const ox = p.x, oh = p.y, spd = v.length();
    p.addScaledVector(v, dt); this.wall();
    let h = c.height(p.x, -p.z);
    if (h - p.y > 0.3 && !c.inPipe(-p.z)) { // side of a ramp: slide along it
      const h2 = c.height(ox, -p.z);
      if (h - h2 > 0.25) { p.x = ox; v.x *= -0.15; h = h2; }
    }
    const gap = p.y - h;
    if (popped || gap > 0.012 + spd * 0.0016) {
      const onLip = c.inPipe(-p.z) ? false : true;
      if (popped || gap > 0.05 || !onLip) return this.takeoff(popped);
      p.y = h;
    } else if (gap > 0) { p.y = h; }
    else {
      p.y = h; c.normal(p.x, -p.z, n); const into = v.dot(n);
      if (into < 0) { v.addScaledVector(n, -into); const s2 = v.length(); if (s2 > 0.1 && into > -spd * 0.5) v.multiplyScalar(lerp(1, spd / s2, 0.96)); }
    }
    basisQ(d, n, this.q); this.B.copy(this.q); if (this.bYaw) this.q.multiply(q1.setFromAxisAngle(UP, this.bYaw));
    this.tryRail(true); this.hazards();
  }
  // butters: weight on one end of the board, flat spins, keeps a combo alive between jumps
  butterStep(dt, sp) {
    const I = this.input; if (!I.sty) this.styOk = true;
    const on = I.sty && this.styOk && !this.done && sp > 4 && !this.c.inPipe(-this.p.z);
    if (on) {
      const [x, y] = dirs(Math.abs(I.x) > 0.4 ? I.x : I.gx, Math.abs(I.y) > 0.4 ? I.y : I.gy);
      if (!this.butter) { this.butter = y < 0 ? -1 : 1; this.bEnd = this.butter * this.sw; this.bT = 0; this.bTgt = 0; this.bD = 0; } else if (y && !this.bTgt) { this.butter = y; this.bEnd = y * this.sw; }
      this.bT += dt; if (x) { if (x !== this.bD || (this.bTgt * PI - this.bYaw) * -x < 1.1) this.bTgt -= x; } this.bD = x;
    }
    if (this.butter) {
      const left = this.bTgt * PI - this.bYaw; this.bv = damp(this.bv, clamp(left * 7, -6.4, 6.4), 14, dt); this.bYaw += this.bv * dt;
      if (!on && Math.abs(left) < 0.12) this.endButter();
    }
    return on;
  }
  endButter() {
    const k = Math.round(this.bYaw / PI), n = Math.abs(k), T = this.bT; if (k & 1) { this.d.negate(); this.sw = -this.sw; }
    if (T > 0.4 || n) this.addTrick(`${this.butter > 0 ? 'Nose' : 'Tail'} butter${n ? ' ' + n * 180 : ''}`, 60 + Math.min(T, 3) * 110 + n * 100);
    this.nollie = this.butter > 0; this.butter = 0; this.bYaw -= k * PI; this.bv = 0; const y = this.bYaw; this.bYaw = 0; return y;
  }
  wall() { const c = this.c; if (!c.def.walls) return; const x = c.cx(-this.p.z), u = this.p.x - x, L = c.def.half + 0.3; if (Math.abs(u) > L) { this.p.x = x + Math.sign(u) * L; if (this.v.x * u > 0) this.v.x *= -0.25; } } // buildings
  cxd(s) { return clamp((this.c.cx(s + 4) - this.c.cx(s)) / 4, -0.6, 0.6); }

  takeoff(popped) {
    const I = this.input, s = -this.p.z; let yaw = 0; this.nollie = false; if (this.butter) yaw = this.endButter();
    if (!popped && I.hold && this.charge > 0.25 && !this.c.inPipe(s) && [...this.c.jumps, ...this.c.cliffs].some(j => Math.abs(s - j.s) < 2.5)) { this.v.y += (2.6 + this.charge * 2.3) * 0.6; this.emit('pop', this.charge); } // held right through the lip: still jumps
    this.mode = 'air'; this.airT = 0; this.spin = 0; this.flip = 0; this.grabs = {}; this.grab = -1; this.takeSw = this.sw; this.wasHold = this.input.hold;
    this.sv = this.fv = 0; this.spin = yaw; this.spinT = Math.round(yaw / PI); this.flipT = this.spinD = this.flipD = 0; this.arm = popped; this.styOk = false; this.sigK = -1; this.sigs = []; this.sigHeld = this.input.sig; this.pipeAir = this.c.inPipe(-this.p.z) && Math.abs(this.p.x) > 6.5 ? Math.sign(this.p.x) : 0;
    if (this.pipeAir) { this.v.x = -this.pipeAir * 0.35; this.sv = 0; if (this.v.y > 1) this.v.y = clamp(this.v.y, 6.6, 9.6); }
    basisQ(this.d, this.n, this.q); this.B.copy(this.q); this.predict(); this.freshHold = false; this.emit('takeoff');
  }
  predict() {
    const { c } = this; let x = this.p.x, y = this.p.y, s = -this.p.z, vy = this.v.y, t = 0; const h = 0.06;
    while (t < 5) { x += this.v.x * h; s -= this.v.z * h; vy -= G * h; y += vy * h; t += h; if (y < c.height(x, s)) break; }
    this.tland = t; if (this.pipeAir) { const w = c.def.pipe.flat + c.def.pipe.run - 0.75; t = 0; vy = this.v.y; y = this.p.y; s = -this.p.z; x = this.pipeAir * w; while (t < 5) { s -= this.v.z * h; vy -= G * h; y += vy * h; t += h; if (y < c.height(x, s)) break; } this.tland = t; } c.normal(x, s, this.landN);
  }
  airStep(dt) {
    const { c, p, v } = this, I = this.input;
    this.airT += dt; v.y -= G * dt; v.multiplyScalar(1 - 0.0022 * v.length() * dt); p.addScaledVector(v, dt); this.wall(); this.tland -= dt;
    if ((this.predT += dt) > 0.12) { this.predT = 0; this.predict(); }
    v.x += I.x * 0.5 * dt * (this.pipeAir ? 0 : 1);
    if (this.pipeAir) { const want = this.pipeAir * (c.def.pipe.flat + c.def.pipe.run - 0.75); v.x += ((want - p.x) * 5 - v.x * 3) * dt; }
    // rotation: a flick is one 180 or one flip, holding keeps going. A stick still carving at the lip waits for a fresh push.
    const boost = (this.flow >= 1 ? 1.15 : 1) * (0.82 + this.opts.st[1] * 0.06) * (this.grab >= 0 ? 1.08 : 1), [dx, dy] = this.sigK >= 0 ? [0, 0] : dirs(I.x, I.y);
    if (this.sigK >= 0) { this.sigT += dt; if (this.sigT >= SIGT) { this.sigs.push(SIGS[this.sigK]); this.sigK = -1; } }
    else if (I.sig && !this.sigHeld && this.flow >= 1 && this.tland > SIGT + 0.22) { this.sigK = Math.abs(I.x) > 0.5 ? 1 : Math.abs(I.y) > 0.5 ? 2 : 0; this.sigT = 0; this.flow = 0.15; this.flowT = 0; this.spinT = Math.round(this.spin / PI); this.flipT = Math.round(this.flip / TAU); this.emit('sig', SIGS[this.sigK]); } this.sigHeld = I.sig;
    if (!this.arm && ((!dx && !dy) || this.airT > 0.3)) this.arm = true;
    this.rotate('spin', 'sv', PI, this.arm ? -dx : 0, 7.4 * boost, dt); this.rotate('flip', 'fv', TAU, this.arm ? -dy : 0, 5.9 * boost, dt);
    this.spin += this.sv * dt; this.flip += this.fv * dt;
    // grabs
    const mag = Math.hypot(I.gx, I.gy); let g = -1; const dir8 = ((Math.round(Math.atan2(I.gx, I.gy) / (PI / 4)) % 8) + 8) % 8;
    if (this.sigK >= 0) g = -1; else if (I.sty) g = mag > 0.35 ? 8 + dir8 : this.airT > 0.15 ? 16 : -1; else if (I.hold && (mag > 0.35 || I.keyGrab)) g = dir8; else if (I.hold && this.airT > 0.22) g = 2;
    if (g >= 0) { if (g !== this.grab) { this.grab = g; this.grabT = 0; } this.grabT += dt; if (this.grabT > 0.08) this.grabs[g] = (this.grabs[g] || 0) + dt; } else this.grab = -1;
    // body frame eases toward the landing
    t1.set(0, 1, 0).applyQuaternion(this.B); const k = clamp(dt * (this.tland < 0.5 ? 6 : 1.6));
    t2.copy(t1).lerp(this.landN, k).normalize(); this.B.premultiply(q1.setFromUnitVectors(t1, t2)); this.B.normalize();
    // swing the reference toward where we are travelling
    const ax0 = this.pipeAir ? this.landN : UP; t1.set(0, 0, -this.takeSw).applyQuaternion(this.B); t2.copy(v); if (this.pipeAir) { t2.y -= G * Math.max(0, this.tland); t2.x = 0; }
    t1.addScaledVector(ax0, -t1.dot(ax0)); t2.addScaledVector(ax0, -t2.dot(ax0));
    if (t2.lengthSq() > 1 && t1.lengthSq() > 0.01) { t1.normalize(); t2.normalize(); const a = Math.atan2(t3.crossVectors(t1, t2).dot(ax0), t1.dot(t2)); this.B.premultiply(q1.setFromAxisAngle(ax0, a * clamp(this.pipeAir ? dt * 1.6 / Math.max(this.tland, 0.12) : dt * 2.5))); }
    this.q.copy(this.B).multiply(q1.setFromAxisAngle(X, this.flip * this.takeSw)).multiply(q1.setFromAxisAngle(UP, this.spin));
    if (this.tryRail(false)) return;
    const h = c.height(p.x, -p.z);
    if (p.y <= h) { p.y = h; this.land(); } else this.hazards();
  }
  rotate(a, b, u, dir, vm, dt) {
    const T = a + 'T', D = a + 'D', ang = this[a];
    if (!this.opts.assist) { this[b] = dir ? damp(this[b], dir * vm, 5.5, dt) : damp(this[b], 0, 1.2, dt); return; }
    let left = this[T] * u - ang;
    if (dir && (dir !== this[D] || left * dir < (u > 4 ? 1.5 : 1.25))) {
      const n = left * dir < -0.3 ? (dir > 0 ? Math.ceil(ang / u) : Math.floor(ang / u)) : this[T] + dir;
      if (Math.abs(n * u - ang) / (vm * 1.35) + 0.14 < this.tland) this[T] = n; // only if there is air left to finish it
    }
    this[D] = dir; if (u < 4 && this.tland < 0.2 && Math.abs(this[T] * u - ang) > PI / 2) this[T] = Math.round(ang / u);
    left = this[T] * u - ang; const V = Math.min(vm * 1.7, Math.max(vm, Math.abs(left) / Math.max(0.06, this.tland - 0.12)));
    this[b] = damp(this[b], clamp(left * 8, -V, V), 14, dt);
  }
  land() {
    const { v, n, d } = this; this.c.normal(this.p.x, -this.p.z, n);
    t1.set(0, 1, 0).applyQuaternion(this.q); const upDot = t1.dot(n);
    d.set(0, 0, -1).applyQuaternion(this.q); d.addScaledVector(n, -d.dot(n)); const flat = d.length(); d.normalize();
    const into = -v.dot(n); v.addScaledVector(n, into); t2.copy(v); const sp = t2.length(); t2.normalize();
    const al = d.dot(t2), off = sp < 3 ? 0 : Math.acos(clamp(Math.abs(al), 0, 1)) * 57.3;
    this.sw = al < 0 ? -1 : 1; this.imp = clamp(into / 13); const T = this.airT;
    if (this.sigK >= 0) { this.sigK = -1; this.n.copy(n); return this.crash('Board was not back yet'); }
    if (T > 0.35 && (upDot < 0.5 || flat < 0.3 || off > 66 || into > 26)) { this.n.copy(n); return this.crash(upDot < 0.5 ? 'Under-rotated' : into > 26 ? 'Too flat' : 'Caught an edge'); }
    this.mode = 'ground'; this.charge = 0; this.wasHold = false; const q = off < 14 ? 2 : off < 36 ? 1 : 0;
    if (q === 0) v.multiplyScalar(0.8); if (q === 2 && T > 0.7) v.multiplyScalar(1.04);
    basisQ(d, n, this.q); this.B.copy(this.q); this.stat.air = Math.max(this.stat.air, T);
    this.emit('land', { q, into, T }); if (T > 0.45) this.scoreAir(T, q); this.grab = -1; this.safeT = 0;
  }

  // --- rails
  tryRail(ground) {
    if (this.lockN > 0) { this.lockN -= this.h; return false; }
    const { p, v } = this, s = -p.z;
    for (const r of this.c.rails) {
      if (s < r.s0 - 0.3 || s > r.s1 - 1.2) continue;
      const a = this.railAt(r, s), dx = p.x - a.x, dy = p.y - a.y;
      if (!ground && v.y < 1 && dy < 3 && Math.abs(dx) < 1.7 && Math.abs(dx) > 0.05) v.x -= dx * 0.06;
      if (Math.abs(dx) < (this.opts.assist ? 1.0 : 0.55) && dy < (s < r.s0 + 2 ? 0.45 : 0.22) && dy > -0.55 && (v.y < 1.5 || ground)) {
        const T = this.airT; this.rail = r; this.mode = 'rail'; this.railV = v.length(); this.railT = 0; this.railYaw = 0; this.press = 0; this.railSpin = 0; this.railOff = 0; this.blunt = 0; this.wasSty = this.input.sty; if (this.butter) this.endButter(); this.airOn = Math.round(Math.abs(this.spin) / PI) * 180;
        { t1.set(0, 0, -1).applyQuaternion(this.q); this.sw = t1.z > 0 ? -1 : 1; }
        this.railSw = this.sw; this.slid = {}; this.wasHold = this.input.hold; this.charge = 0; this.stat.rails++;
        if (T > 0.6 && this.airOn >= 180) this.addTrick(`${this.airOn} on`, this.airOn * 1.1); this.emit('rail', r); return true;
      }
    }
    return false;
  }
  railAt(r, s) {
    const n = r.pts.length - 1, t = clamp((s - r.s0) / (r.s1 - r.s0)) * n, i = Math.min(n - 1, Math.floor(t)), f = t - i, a = r.pts[i], b = r.pts[i + 1];
    return { x: lerp(a[0], b[0], f), y: lerp(a[1], b[1], f), dir: t3.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize() };
  }
  railStep(dt) {
    const { p, v, n, d } = this, I = this.input, r = this.rail; this.railT += dt; this.airT = 0;
    const a = this.railAt(r, -p.z), dir = a.dir.clone();
    this.railV = Math.max(5, this.railV + (-dir.y * G - 0.02 * G - 0.004 * this.railV ** 2) * dt); v.copy(dir).multiplyScalar(this.railV); p.addScaledVector(v, dt);
    this.letterCheck(); const b = this.railAt(r, -p.z); p.x = damp(p.x, b.x, 18, dt); p.y = damp(p.y, b.y + 0.03, 40, dt);
    const [dx, dy] = dirs(Math.abs(I.x) > 0.4 || !I.sty ? I.x : I.gx, Math.abs(I.y) > 0.4 || !I.sty ? I.y : I.gy), bl = I.sty && dy ? dy : 0;
    if (I.sty && !this.wasSty && !dy) { this.sw = -this.sw; this.railSpin -= PI; this.slid['Switch-up'] = (this.slid['Switch-up'] || 0) + 0.5; this.emit('rail', r); } this.wasSty = I.sty;
    this.railSpin = damp(this.railSpin, 0, 8, dt); this.blunt = damp(this.blunt, bl, 9, dt);
    this.railYaw = damp(this.railYaw, bl ? (dx > 0 ? -1 : 1) * PI / 2 : dx ? -dx * PI / 2 : 0, 9, dt); this.press = damp(this.press, dy && !dx && !bl ? dy : 0, 8, dt); this.railOff = damp(this.railOff, dx || bl ? -dy * 0.5 : 0, 9, dt);
    const side = Math.abs(this.railYaw) > 1, k = side && this.blunt > 0.5 ? 'Nosebluntslide' : side && this.blunt < -0.5 ? 'Bluntslide' : side && this.railOff < -0.25 ? 'Noseslide' : side && this.railOff > 0.25 ? 'Tailslide' : side ? (this.railYaw > 0 ? 'Boardslide' : 'Lipslide') : this.press > 0.5 ? 'Nose press' : this.press < -0.5 ? 'Tail press' : '50-50';
    this.slid[k] = (this.slid[k] || 0) + dt;
    d.copy(dir).multiplyScalar(this.sw); n.set(0, 1, 0).addScaledVector(dir, -dir.y).normalize(); basisQ(d, n, this.q);
    this.q.multiply(q1.setFromAxisAngle(UP, this.railYaw + this.railSpin)).multiply(q1.setFromAxisAngle(X, -this.press * this.sw * 0.2 - this.blunt * this.sw * 0.42)); this.B.copy(this.q);
    if (I.hold) this.charge = Math.min(1, this.charge + dt * 2.4);
    const off = -p.z > r.s1 - 0.05, pop = this.wasHold && !I.hold; this.wasHold = I.hold;
    if (off || pop) {
      if (pop) { v.y += 2.6 + this.charge * 2.8; this.emit('pop', this.charge); } else v.y += 1.2;
      const names = Object.entries(this.slid).filter(e => e[1] > 0.12).sort((x, y) => y[1] - x[1]).slice(0, 3).map(e => e[0]);
      this.addTrick(names.join(' to ') || '50-50', 180 + this.railT * 260 + (names.length - 1) * 200 + names.reduce((m, k) => Math.max(m, /blunt/i.test(k) ? 380 : /Noses|Tails/.test(k) ? 280 : k !== '50-50' ? 180 : 0), 0));
      const yaw = this.railYaw + this.railSpin; this.n.copy(n); d.copy(dir).multiplyScalar(this.sw); this.rail = null; this.lockN = 0.5; p.y += 0.05; this.takeoff(pop); this.spin = yaw; this.spinT = Math.round(yaw / PI); this.charge = 0;
    }
  }

  // --- obstacles
  letterCheck() { if (this.opts.bot) return; const { c, p } = this, s = -p.z; for (const l of c.letters) if (!l.got && Math.abs(l.s - s) < 2.4 && Math.abs(l.x - p.x) < 2.7 && Math.abs(l.y - p.y - 0.9) < 3.2) { l.got = true; this.stat.letters++; this.score += 500; this.emit('letter', l); } }
  hazards() {
    if (this.mode === 'crash' || this.done) return; const { c, p, v } = this, s = -p.z, i = Math.floor(s / 40);
    for (let k = i - (s % 40 < 3 ? 1 : 0); k <= i + (s % 40 > 37 ? 1 : 0); k++) {
      const sc = this.scat(k);
      for (const t of sc.trees) {
        const dx = t.x - p.x, ds = t.s - s, q = dx * dx + ds * ds; if (q > 6) continue;
        const top = t.y + t.h - 1.5; if (p.y > top) continue;
        if (q < 0.38) { if (v.length() > 5) { this.crash('Hugged a tree'); v.multiplyScalar(-0.12); } return; }
        if (q < 4.4 && v.length() > 10 && !this.nearDone.has(t) && ds < 0) { this.nearDone.add(t); this.stat.near++; this.addTrick('Tree skim', 120, true); }
      }
      for (const r of sc.rocks) { if (r.deco || r.z < 0.8) continue; const dx = r.x - p.x, ds = r.s - s; if (dx * dx + ds * ds < (r.z * 0.6) ** 2 && p.y < r.y + r.z * 0.6 && v.length() > 5) { this.crash('Hit rock'); v.multiplyScalar(-0.1); return; } }
    }
    this.letterCheck();
    if (!this.opts.bot) for (const g of c.gates) if (!g.hit && s > g.s) { g.hit = true; if (s < g.s + 3 && Math.abs(p.x - c.cx(g.s) - g.u) < 3.4) { g.ok = true; this.stat.gates++; this.addTrick('Gate', 150, true); if (this.mode === 'ground') v.multiplyScalar(1.05); this.emit('gate'); } else g.ok = false; }
  }
  scat(k) { this.sc ||= new Map(); let v = this.sc.get(k); if (!v) { v = this.c.scatter(k, 40); this.sc.set(k, v); } return v; }

  crash(why) { this.mode = 'crash'; this.sigK = -1; this.butter = 0; this.bYaw = this.bv = 0; this.crashT = 0; this.stat.crashes++; this.dropCombo(); this.flow = 0; this.grab = -1; this.rv = new V((Math.random() - 0.5) * 6 - 5, (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 6); this.emit('crash', why); }
  crashStep(dt) {
    const { p, v, c, n } = this; this.crashT += dt; v.y -= G * dt; p.addScaledVector(v, dt); const h = c.height(p.x, -p.z);
    if (p.y < h) { p.y = h; c.normal(p.x, -p.z, n); const i = v.dot(n); if (i < 0) v.addScaledVector(n, -i * 1.25); v.multiplyScalar(Math.exp(-1.7 * dt)); }
    const w = this.rv, a = w.length(); if (a > 0.01) this.q.multiply(q1.setFromAxisAngle(t1.copy(w).normalize(), a * dt)); w.multiplyScalar(Math.exp(-1.5 * dt));
    if (this.crashT > 1.45) {
      const s = -p.z, cx = c.cx(s), pu = c.path(s); this.mode = 'ground'; this.sw = 1; this.safeT = 0;
      const u = p.x - cx; if (c.def.id === 'blackfir') p.x = cx + pu; else p.x = cx + clamp(u, -c.def.half * 0.7, c.def.half * 0.7);
      if (c.inPipe(s)) p.x = 0;
      p.y = c.height(p.x, s); this.d.set(this.cxd(s), 0, -1).normalize(); this.v.copy(this.d).multiplyScalar(7); c.normal(p.x, s, n); this.charge = 0; this.wasHold = false; this.spin = this.flip = 0;
      this.d.addScaledVector(n, -this.d.dot(n)).normalize(); basisQ(this.d, n, this.q); this.emit('respawn');
    }
  }

  // --- scoring
  held() { return Object.entries(this.grabs).filter(e => e[1] > 0.05).sort((a, b) => b[1] - a[1]).slice(0, 2); } // the two grabs held longest count
  airName() { // what this jump is so far; also drives the live read-out
    const sp = Math.round(Math.abs(this.spin) / PI) * 180, fl = Math.round(Math.abs(this.flip) / TAU), names = [], back = this.flip > 0, tot = sp + fl * 360, pipe = this.pipeAir;
    const side = (this.spin > 0) === !this.opts.goofy ? 'Frontside' : 'Backside', mult = ['', '', 'Double ', 'Triple ', 'Quad '][Math.min(fl, 4)];
    if (this.takeSw < 0) names.push('Switch'); if (this.nollie) names.push('Nollie');
    if (fl) names.push(sp < 180 ? mult + (back ? 'Backflip' : 'Frontflip') : pipe && fl === 1 && sp === 180 ? (back ? 'Crippler' : 'McTwist') : pipe && fl === 1 && sp === 360 && this.takeSw < 0 ? 'Haakon Flip' : `${mult}${sp === 180 ? (back ? 'Rodeo' : 'Misty') : back ? 'Cork' : 'Underflip'} ${tot}`);
    else if (sp) names.push(pipe && this.spin * pipe < 0 && sp < 540 ? `Alley-oop ${sp}` : `${side} ${sp}`);
    for (const [g, t] of this.held()) names.push((t > 0.75 && g < 16 ? 'Tweaked ' : '') + GRABS[g]);
    names.push(...this.sigs);
    return { sp, fl, tot, names, real: names.length > (this.takeSw < 0 ? 1 : 0) + (this.nollie ? 1 : 0) };
  }
  scoreAir(T, q) {
    const { sp, fl, tot, names, real } = this.airName(); let pts = T * T * 60 + 420 * fl * (0.7 + fl * 0.3) + sp / 180 * 110 * (1 + sp / 900);
    for (const [g, t] of this.held()) pts += (g > 7 && g < 16 ? 190 : 120) + t * 260 + (t > 0.75 ? 120 : 0);
    pts += this.sigs.length * 2500; this.stat.sig += this.sigs.length; this.stat.flips += fl;
    if (real && this.takeSw < 0) pts *= 1.2; if (real && this.nollie) pts *= 1.1;
    if (this.pipeAir) { this.stat.pipe++; pts += 150; if (!real) names.push('Pipe air'); }
    else if (!real) { if (T < 0.95) return; names.push(T > 2 ? 'Huge air' : 'Straight air'); }
    if (sp) this.stat.spin = Math.max(this.stat.spin, tot); else if (fl) this.stat.spin = Math.max(this.stat.spin, fl * 360);
    pts *= [0.6, 1, 1.3][q]; this.addTrick(names.join(' '), pts, false, ['Sketchy', 'Clean', 'Stomped'][q]);
    this.flow = clamp(this.flow + pts / 2600);
  }
  addTrick(name, pts, minor, grade) {
    pts = Math.round(pts / 10) * 10; const rep = minor ? 0 : this.log.filter(l => l.name === name).length; if (rep) pts = Math.round(pts * Math.max(0.4, 1 - rep * 0.2) / 10) * 10;
    this.combo.push(name); this.comboPts += pts; this.comboT = 0; if (!minor) { this.log.push({ name, pts }); this.stat.tricks++; }
    if (pts > this.stat.best && !minor) { this.stat.best = pts; this.stat.bestName = name; }
    this.stat.combo = Math.max(this.stat.combo, this.combo.length); this.emit('trick', { name, pts, minor, grade, mult: this.mult });
  }
  get mult() { return Math.min(8, 1 + (this.combo.length - 1) * 0.5); }
  scoreStep(dt) { if (this.combo.length && this.mode === 'ground' && !(this.butter && this.bT < 3.5)) { this.comboT += dt; if (this.comboT > 2.6) this.bank(); } this.flow = clamp(this.flow - dt * (this.flow >= 1 ? 0.0 : 0.012)); if (this.flow >= 1) { this.flowT = (this.flowT || 0) + dt; if (this.flowT > 14) { this.flow = 0.2; this.flowT = 0; } } }
  bank() { if (!this.combo.length) return; const pts = Math.round(this.comboPts * this.mult / 10) * 10; this.score += pts; this.emit('bank', { pts, n: this.combo.length }); this.combo = []; this.comboPts = 0; }
  dropCombo() { if (this.combo.length) this.emit('drop'); this.combo = []; this.comboPts = 0; }
}
