/** Bike dynamics. No rendering or engine imports, so it can be tested headless.
 *  Pitch is an inverted pendulum pivoting on the rear tyre: throttle pushes it back, rear brake pulls it down. */
export interface Surface { grip: number; drag: number; ice: number; snow: number; wet: number }
export interface Terrain { height(x: number, z: number): number; surface(x: number, z: number): Surface }
export interface Controls { throttle: number; brake: number; steer: number; pull: number; oneHand: boolean }
export interface BikeSpec { name: string; accel: number; power: number; drag: number; tyre: number; pitchK: number; stud?: number; slick?: number }

export const DEG = Math.PI / 180;
export const WHEELBASE = 1.26, WHEEL_R = 0.33, G = 9.81;
/** Angle at which rider + bike balance on the back wheel. */
export const BALANCE = 48 * DEG, SWEET = 10 * DEG, LOOP = 86 * DEG;
export const NAG_3000: BikeSpec = { name: 'HOOF Nag 3000', accel: 7.4, power: 66, drag: 0.0064, tyre: 1, pitchK: 0.52 };

const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export type CrashKind = 'loop' | 'lowside' | 'impact' | 'tip';

export class BikeSim {
  x = 0; y = 0; z = 0; vy = 0;
  yaw = 0; yawRate = 0;
  v = 0; u = 0;                 // speed along / across the bike
  pitch = 0; pitchRate = 0;
  lean = 0; leanRate = 0;
  thr = 0; brk = 0; back = 0; steer = 0;
  accel = 0; spin = 0;          // spin = rear wheel overspeed, m/s
  air = false; airTime = 0; frontUp = false; rearLocked = false;
  frontGap = 0;
  susF = 0; susR = 0; susFv = 0; susRv = 0;
  wheelF = 0; wheelR = 0;
  slide = 0; slideTime = 0; stun = 0;
  assist = 1;                   // 0 raw .. 1 normal .. 1.6 easy
  crash: CrashKind | null = null;
  // tricks: flip turns about the rider's middle, nose about the front tyre, twist is a flat spin in the air
  flip = 0; flipRate = 0; private flipDir = 0; nose = 0; private noseRate = 0; stoppie = false; private brkT = 0; private holdStop = false; twist = 0; private twistRate = 0; private rev = 0;
  /** what the last landing amounted to; the game reads and clears it */
  landed: { flips: number; spin: number; time: number } | null = null;
  landing = 0;                  // front-wheel slap this step, for sound
  surf: Surface = { grip: 1, drag: 0, ice: 0, snow: 0, wet: 0 };
  private t = Math.random() * 100;
  spec: BikeSpec; terrain: Terrain;
  constructor(spec: BikeSpec, terrain: Terrain) { this.spec = spec; this.terrain = terrain; }

  reset(x: number, z: number, yaw: number) {
    Object.assign(this, { x, z, yaw, y: this.terrain.height(x, z), vy: 0, v: 0, u: 0, yawRate: 0, pitch: 0, pitchRate: 0, lean: 0, leanRate: 0,
      thr: 0, brk: 0, back: 0, steer: 0, accel: 0, spin: 0, air: false, airTime: 0, slide: 0, slideTime: 0, stun: 0, crash: null, flip: 0, flipRate: 0, flipDir: 0, nose: 0, noseRate: 0, stoppie: false, brkT: 0, twist: 0, twistRate: 0, rev: 0, landed: null, upTime: 0, susF: 0, susR: 0, susFv: 0, susRv: 0 });
  }
  get speed() { return Math.hypot(this.v, this.u); }
  get sinYaw() { return Math.sin(this.yaw); } get cosYaw() { return Math.cos(this.yaw); }
  get worldVx() { return this.sinYaw * this.v + this.cosYaw * this.u; }
  get worldVz() { return this.cosYaw * this.v - this.sinYaw * this.u; }
  /** Feed back a velocity changed by a collision. */
  setWorldVelocity(vx: number, vz: number) { this.v = vx * this.sinYaw + vz * this.cosYaw; this.u = vx * this.cosYaw - vz * this.sinYaw; }
  /** Where the balance point sits for the rider's current weight shift. */
  get balance() { return BALANCE - this.back * 7 * DEG; }

  /** bunny hop off both wheels */
  hop() { if (this.air || this.crash) return false; this.vy = 3.7; this.y += .05; this.air = true; this.airTime = 0; this.susRv -= 1; this.susFv -= 1; return true; }
  /** 1 = backflip, -1 = front flip */
  startFlip(d: number) { if (this.air && !this.flipDir) this.flipDir = d; }
  startStoppie() { if (this.air || this.stoppie || this.v < 3.5 || this.pitch > .15) return false; this.stoppie = true; this.noseRate = 1.9; return true; }
  /** turn the bike without turning its momentum */
  private pivot(a: number) { const c = Math.cos(a), s = Math.sin(a), v = this.v, u = this.u; this.yaw += a; this.v = v * c + u * s; this.u = u * c - v * s; }
  get grip() { const g = this.surf.grip, S = this.spec, loose = clamp((.86 - g) / .3, 0, 1); return g * S.tyre + (S.stud ?? 0) * (loose * (1 - g) * .55 - (1 - loose) * .06) + (S.slick ?? 0) * ((1 - loose) * .16 - loose * .10); }

  step(dt: number, c: Controls) {
    this.landing = 0;
    const n = 4, h = dt / n;
    for (let i = 0; i < n && !this.crash; i++) this.sub(h, c);
  }

  private sub(dt: number, c: Controls) {
    const T = this.terrain, S = this.spec; this.t += dt;
    const ap = (cur: number, to: number, up: number, down: number) => cur + clamp(to - cur, -down * dt, up * dt);
    this.thr = ap(this.thr, c.throttle, 6.5, 9);
    if (c.brake < .5) this.holdStop = false;   // let go before you can reverse
    this.brk = ap(this.brk, c.brake, 7, 12);
    this.back = ap(this.back, c.pull, 6, 3.2);
    this.steer = ap(this.steer, clamp(c.steer, -1, 1), c.steer * this.steer < 0 || Math.abs(c.steer) < Math.abs(this.steer) ? 15 : 10, Math.abs(c.steer) < .02 ? 13 : 15);
    const sf = this.surf = T.surface(this.x, this.z);
    const wheelie = this.pitch > 7 * DEG && !this.air;
    const mu = Math.max(.12, this.grip) * G;

    // --- drive and brakes -------------------------------------------------
    let a = 0; const v = this.v, av = Math.abs(v);
    if (!this.air) {
      const load = wheelie ? 1 : 0.68 + 0.18 * this.back;
      const want = this.thr * Math.min(S.accel, S.power / Math.max(av, 1));
      const lim = mu * load;
      const drive = Math.min(want, this.spin > .6 ? lim * .88 : lim);
      this.spin = clamp(this.spin + ((want - lim) * 2.4 - this.spin * 3) * dt, 0, 9);
      a += drive;
      const bl = wheelie ? Math.min(5.2, mu * .9) : Math.min(8.2, mu * .95);
      this.rearLocked = this.brk > .8 && bl < (wheelie ? 5 : 6.5);
      const roll = .12 + S.drag * v * v + sf.drag * Math.min(1, av / 3) + (1 - this.thr) * .45;
      const dec = roll + this.brk * bl;
      if (av > .25) a -= Math.sign(v) * dec; else if (this.thr < .02) { this.v *= 1 - 8 * dt; a = this.brk > .5 && !wheelie ? 0 : a; }
      // holding the brake at a standstill paddles backwards
      if (this.stoppie) { if (v < .4) { this.v = Math.max(0, v); a = Math.min(a, 0) * (v > .05 ? 1 : 0); } } else if (this.brk > .5 && this.thr < .02 && !wheelie && v < .3 && v > -1.7 && !this.holdStop) a = -2.2;
    }
    this.accel = lerp(this.accel, a, 1 - Math.exp(-dt * 30));

    // --- steering, lean, slip --------------------------------------------
    const auth = (wheelie ? .5 : 1) * (c.oneHand ? .75 : 1) * (this.air ? .15 : 1);
    const aLat = 9.2 * auth, yawLow = av / 2.1;
    const yawWant = this.steer * Math.min(yawLow, aLat / Math.max(av, .5)) * Math.sign(v || 1);
    let leanWant = Math.atan(yawWant * v / G);
    const wob = (Math.sin(this.t * 2.3) + Math.sin(this.t * 3.7 + 1.3) * .6) * (wheelie ? 1 : 0);
    leanWant += wob * (.02 + Math.min(1, this.upTime / 22) * .025 + (1 - sf.grip) * .05 + sf.ice * .04 + (c.oneHand ? .025 : 0)) / Math.max(.6, this.assist);
    this.leanRate += ((leanWant - this.lean) * 150 - this.leanRate * 23) * dt;
    this.lean += this.leanRate * dt;
    // yaw follows the lean, which is what gives the bike its weight
    const yLean = av > .5 ? G * Math.tan(this.lean) / v : 0;
    const mix = clamp((av - 2) / 3, 0, 1) * .45;       // mostly the bars, part the lean: quick to answer, still heavy
    let yr = lerp(yawWant, clamp(yLean, -yawLow, yawLow), mix);
    const lat = Math.sqrt(Math.max(0.1, mu * mu - Math.min(a * a, mu * mu * .72)));
    if (!this.air) {
      const beta = Math.atan2(this.u, Math.max(av, 1.5));
      yr += beta * 2.6 * clamp(av / 4, 0, 1) * Math.sign(v || 1);        // self-aligning
      yr -= this.spin * .02 * Math.sign(this.u || wob || 1) * (sf.grip < .7 ? 1 : .3);
      const F = this.rev ? 0 : clamp(-this.u * 14, -lat, lat);
      this.u += (F - v * this.yawRate) * dt;
      this.slide = this.rev ? 0 : beta;
      if (!this.rev && Math.abs(beta) > 48 * DEG && av + Math.abs(this.u) > 6) this.slideTime += dt; else this.slideTime = Math.max(0, this.slideTime - dt * 3);
      if (this.slideTime > .4) this.crash = 'lowside';
    }
    this.yawRate += (yr - this.yawRate) * (1 - Math.exp(-dt * (this.air ? 3 : 22)));
    this.yaw += this.yawRate * dt;
    if (this.air) { const w = Math.abs(c.steer) > .45 && this.airTime > .05 ? c.steer * 7.4 : 0; this.twistRate += (w - this.twistRate) * (1 - Math.exp(-dt * (w ? 11 : 7))); const a = this.twistRate * dt; this.twist += a; this.pivot(a); }
    else if (this.rev) { const a = clamp(this.rev, -12 * dt, 12 * dt); this.rev = Math.abs(this.rev) < 1e-3 ? 0 : this.rev - a; this.pivot(a); this.u *= 1; }
    this.v += (a + this.u * this.yawRate) * dt;
    if (wheelie && Math.abs(this.lean) > 47 * DEG) this.crash = 'tip';

    // --- move -------------------------------------------------------------
    const h0 = T.height(this.x, this.z); this.x += this.worldVx * dt; this.z += this.worldVz * dt;
    const hr = T.height(this.x, this.z);
    this.vy -= G * 1.15 * dt; this.y += this.vy * dt;
    if (this.y <= hr) {
      const rise = clamp((this.air ? hr - h0 : hr - this.y) / dt, 0, 9);   // a landing doesn't bounce, only the slope throws you
      if (this.air && this.airTime > .12) { this.susRv += Math.min(1.6, -this.vy * .22); this.landing = Math.max(this.landing, clamp(-this.vy / 6, 0, 1)); }
      // kerbs are climbed over a few centimetres of travel, ramps launch
      this.y = hr; this.vy = Math.min(rise, Math.abs(this.v) * .55);
      if (this.air) this.touchDown();
      this.air = false; this.airTime = 0;
    } else if (this.y - hr > .04) { this.air = true; this.airTime += dt; }

    // --- flips and stoppies --------------------------------------------------
    if (this.air) {
      const T2 = Math.PI * 2, hold = this.flipDir > 0 ? c.pull : c.brake, left = this.flipDir ? T2 - Math.abs(this.flip) % T2 : 0;
      // keep the button down to keep turning; let go and it finishes the turn it's on, slower
      const w = this.flipDir * (hold || (Math.abs(this.flip) > .6 && left > .12 && left < T2 - .2) ? (hold ? 7.6 : 5.6) : 0);
      if (this.flipDir) { this.flipRate += (w - this.flipRate) * (1 - Math.exp(-dt * 13)); this.flip += this.flipRate * dt; if (!hold && left < .14) { this.flip = Math.round(this.flip / T2) * T2; this.flipRate = 0; } }
    }
    // brake hard with the front wheel down and the back comes up by itself: a dab is just braking, a squeeze is a stoppie
    if (!this.air && !this.stoppie && c.brake > .5 && !this.frontUp && this.pitch < .1 && v > 5) { this.brkT += dt; if (this.brkT > .3 && mu > 4 && Math.abs(this.steer) < .5) { this.stoppie = true; this.noseRate = .9; } } else if (c.brake < .5 || this.air || this.frontUp) this.brkT = 0;
    if (this.stoppie) {
      const mu2 = Math.min(1, mu / 6); this.noseRate += (c.brake * 7.2 * mu2 - 4.6 * Math.cos(this.nose) + Math.sin(this.nose) * 5.2 - this.noseRate * 1.1 - (this.assist > .7 ? Math.max(0, this.nose - 36 * DEG) * 46 + (this.nose > 36 * DEG ? this.noseRate * 7 : 0) : 0)) * dt; this.nose += this.noseRate * dt;
      if (this.nose > 64 * DEG) this.crash = 'impact'; if (this.nose <= 0 || this.air) { this.landing = Math.max(this.landing, .35); this.susRv += .8; this.nose = this.noseRate = 0; this.stoppie = false; } else if (av < .9) this.noseRate -= 14 * dt; if (this.stoppie) this.holdStop = true;
    }

    // --- pitch: the wheelie ------------------------------------------------
    const ex = this.x + this.sinYaw * WHEELBASE, ez = this.z + this.cosYaw * WHEELBASE;
    const hf = T.height(ex, ez), floor = Math.asin(clamp((hf - this.y) / WHEELBASE, -.8, .8));
    if (this.air) {
      const ctl = this.flipDir ? -this.pitch * 6 : (c.pull - this.brk) * 3.0 + (this.thr - .3) * 1.1;
      this.pitchRate += (ctl - this.pitchRate * 1.6) * dt;
    } else {
      const bal = this.balance, e = this.pitch - bal, K = 4.3;
      let q = K * Math.sin(e);
      // near the balance point gravity goes light: that floaty feeling is the fun bit
      const zone = Math.exp(-((e / (15 * DEG)) ** 2)) * Math.min(1.5, this.assist);
      q *= 1 - .55 * Math.min(1, zone);
      const net = this.accel;
      q += net > 0 ? net * S.pitchK * Math.cos(this.pitch) * (1 - .3 * Math.min(1, zone)) * (1 - .45 * Math.min(1, this.assist) * clamp(e / (14 * DEG) + .3, 0, 1)) : net * .30;
      if (wheelie) {
        // nothing stays easy: gusts and a loose tyre unsettle it more the longer you hold it
        const nerve = (.35 + Math.min(1, this.upTime / 22) * .75) * (1 + (1 - sf.grip) * 1.7) / Math.max(.5, this.assist);
        q += (Math.sin(this.t * 1.7) + Math.sin(this.t * 2.9 + 2) * .8) * nerve * .8 - this.spin * .22;
        this.upTime += dt;
      } else this.upTime = 0;
      if (wheelie) q -= this.brk * Math.min(1, mu / 5) * 5.6;
      // the pull itself: a heave when the weight moves back, then a smaller steady lever
      const heave = c.pull > this.back ? 1 : 0;
      const lowSpeed = clamp(av / 2.5, .25, 1);
      q += (heave * 6.5 + this.back * 1.15 * Math.max(0, Math.cos(this.pitch * 1.7))) * lowSpeed;
      const damp = 1.6 + zone * 2.3 + Math.max(0, this.assist - 1) * 2.2;
      q -= this.pitchRate * damp;
      this.pitchRate += q * dt;
    }
    this.pitch += this.pitchRate * dt;
    if (this.pitch <= floor) {
      if (this.frontUp && this.pitchRate < -.35) {
        const hit = -this.pitchRate; this.landing = Math.max(this.landing, clamp(hit / 3, .1, 1)); this.susFv += Math.min(2.4, hit * .75);
        // putting the front down crossed-up on ice hurts
        if (hit > 1.2) this.leanRate += this.steer * hit * .8 * (1.1 - sf.grip);
      }
      // front wheel meets a kerb
      const step = (floor - this.pitch) / dt;
      if (!this.air && step > 5 && av > 5) { this.susFv += .9; this.v *= .985; this.pitchRate = Math.min(1.1, step * .03); }
      else this.pitchRate = Math.max(0, this.air ? 0 : Math.min(this.pitchRate, 0) * -.08);
      this.pitch = floor; this.frontUp = false; this.frontGap = 0;
    } else { this.frontGap = this.pitch - floor; this.frontUp = this.frontGap > 1.5 * DEG; }
    if (this.pitch > LOOP) this.crash = 'loop';
    if (this.air && this.pitch < -70 * DEG) this.crash = 'impact';

    // --- suspension and wheels (visual, but driven by the same loads) ------
    const loadF = this.frontUp || this.air ? -.03 : clamp(-this.accel * .0042, -.03, .055) + this.brk * .012;
    const loadR = this.air ? -.03 : clamp(this.accel * .003, -.02, .03) + (wheelie ? .028 : 0);
    this.susFv += ((loadF - this.susF) * 260 - this.susFv * 17) * dt; this.susF = clamp(this.susF + this.susFv * dt, -.04, .1);
    this.susRv += ((loadR - this.susR) * 260 - this.susRv * 17) * dt; this.susR = clamp(this.susR + this.susRv * dt, -.04, .09);
    const locked = this.rearLocked && this.brk > .8;
    this.wheelR += (locked ? 0 : (this.v + this.spin) / WHEEL_R) * dt;
    const wf = this.frontUp || this.air ? this.fw *= 1 - .25 * dt : this.fw = this.v;
    this.wheelF += wf / WHEEL_R * dt;
  }
  private touchDown() {
    const T2 = Math.PI * 2, fl = Math.round(this.flip / T2), off = Math.abs(this.flip - fl * T2), half = Math.round(this.twist / Math.PI), over = this.twist - half * Math.PI;
    this.landed = { flips: fl, spin: half, time: this.airTime };
    if (off > 52 * DEG) this.crash = this.flip > 0 ? 'loop' : 'impact'; else if (Math.abs(over) > 58 * DEG && this.speed > 3) this.crash = 'lowside';
    else { this.pitchRate += (this.flip - fl * T2) * .8; this.rev = half % 2 ? (this.twist > 0 ? Math.PI : -Math.PI) - over : -over; }
    this.flip = this.flipRate = this.flipDir = this.twist = this.twistRate = 0;
  }
  private fw = 0; upTime = 0;
}
