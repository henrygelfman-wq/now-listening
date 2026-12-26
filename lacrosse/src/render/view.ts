// Follows a Match and puts it on the Stage: bodies, ball, officials, sidelines, cameras and replays.
import * as THREE from 'three';
import { DT, FIELD, type WeatherId } from '../config';
import { RNG, angLerp, clamp, clamp01, damp, heading, hyp, lerp, smooth, wrap } from '../core/math';
import type { Person } from '../data/teams';
import type { Match } from '../sim/match';
import type { View } from './anim';
import { NB, NP, TEX_W } from './body';
import { baseView, coachPalette, cutOf, kits, playerPalette, refPalette, stickFor, type Kit } from './figures';
import { MAXFIG, type Stage } from './stage';

const REF0 = 20, NREF = 3, COACH0 = 23, BENCH0 = 25, NBENCH = 12, LIVE = REF0 + NREF, ROW = NB * 12;
export interface CamState { x: number; y: number; z: number; lx: number; ly: number; lz: number; fov: number }
interface Snap { t: number; bones: Float32Array; ball: [number, number, number, number]; xz: Float32Array }
export interface ViewOpts { reduced: boolean; shake: number; colorSafe: boolean; zoom: number; mode: 'broadcast' | 'behind'; focusPid: number }

export class MatchView {
  kits: [Kit, Kit]; views: View[] = []; private who: (Person | null)[] = []; private refs: { x: number; z: number; vx: number; vz: number; face: number; sig: string; sigT: number }[] = []; private rng = new RNG(5); private sidePhase = 0;
  cam: CamState = { x: 0, y: 14, z: -30, lx: 0, ly: 0, lz: 0, fov: 34 }; private yaw = 0; private dist = 28; private fx = 0; private fz = 0; private ang = 0; private bpx = 0; private bpz = 0; shakeA = 0; private shakeT = 0; cut = true; right = { x: 0, z: 0 }; eye = { fx: 0, fz: 1 };
  shot: 'game' | 'hero' | 'orbit' | 'goal' = 'game'; hero = -1; heroT = 0; private snaps: Snap[] = []; private snapT = 0; private lastClock = ''; bx = 0; by = 0; bz = 0; private raw = new THREE.Vector3(); private hx = 0; private hy = 0; private hz = 0; private holdK = 1; private lastHold = -1; goalT = -1; loud = [0.15, 0.15]; benchOn = true; staffOn = true; markers = true; marks: { x: number; z: number; r: number; c: string }[] = [];
  constructor(public stage: Stage, public m: Match, venue: string, weather: WeatherId, public opts: ViewOpts) {
    const [h, a] = m.teams; this.kits = kits(h, a, opts.colorSafe); const C = (k: Kit) => [k.jersey, k.trim, k.ui, k.jersey]; stage.load({ venue, weather, home: h, away: a, colors: [C(this.kits[0]), C(this.kits[1])] });
    for (let i = 0; i < MAXFIG; i++) { this.views.push(baseView()); this.who.push(null); }
    for (let i = 0; i < NREF; i++) { stage.fig.palette(REF0 + i, refPalette([1, 4, 2][i]), -1, 1); this.refs.push({ x: [0, 12, -12][i], z: [-4, 16, -17][i], vx: 0, vz: 0, face: 0, sig: '', sigT: 0 }); }
    for (let i = 0; i < 2; i++) stage.fig.palette(COACH0 + i, coachPalette(this.kits[i], [1, 3][i], i === 0), -1, 2, i);
    for (let i = 0; i < NBENCH; i++) { const t = i < 6 ? 0 : 1, R = m.teams[t].roster, p = R[R.length - 1 - (i % 6)]; stage.fig.palette(BENCH0 + i, playerPalette(this.kits[t], p, i % 3 === 2 ? 'pole' : 'mid'), p.num, 0, t, p.name.split(' ').slice(1).join(' '), cutOf(m.teams[t]), stickFor(this.kits[t], p, i % 3 === 2 ? 'pole' : 'mid').head); }
    this.cut = true;
  }
  private person(i: number) { const p = this.m.players[i]; if (this.who[i] === p.person) return; this.who[i] = p.person; const role = p.slot === 9 ? 'goalie' : this.m.isPole(p) ? 'pole' : p.slot < 3 ? 'attack' : 'mid', K = this.kits[p.team]; this.stage.fig.palette(i, playerPalette(K, p.person, role), p.person.num, 0, p.team, p.person.name.split(' ').slice(1).join(' '), cutOf(this.m.teams[p.team]), stickFor(K, p.person, role).head); }
  signal(i: number, s: string, t = 2) { this.refs[i].sig = s; this.refs[i].sigT = t; }
  shake(v: number) { this.shakeA = Math.min(1, Math.max(this.shakeA, v * this.opts.shake)); }

  /** Position everything for this frame. a: how far we are between two sim steps. dt: game seconds since the last frame. */
  update(a: number, dt: number, real: number) {
    const m = this.m, b = m.ball, F = this.stage.fig, L = (p: number, q: number) => p + (q - p) * a;
    let hold = -1; const bx = L(b.px, b.x), by = L(b.py, b.y), bz = L(b.pz, b.z);
    for (let i = 0; i < 20; i++) {
      const p = m.players[i], v = this.views[i]; if (p.off) { F.hide(i); continue; } this.person(i); const has = b.holder === i; if (has) hold = i;
      const inc = b.mode === 'pass' && b.to === i ? clamp01(1 - (b.cT - m.time) / 0.55) : 0; Object.assign(v, { x: L(p.px, p.x), z: L(p.pz, p.z), face: angLerp(p.pface, p.face, a), vx: p.vx, vz: p.vz, st: p.st, t: p.t + a * DT, dur: p.dur, sub: p.sub, hand: p.hand, charge: p.charge, style: p.style, has, sprint: p.sprinting, goalie: p.slot === 9, pole: m.isPole(p), def: m.poss === 1 - p.team && p.slot !== 9, lx: this.bx, ly: this.by, lz: this.bz, hitT: p.hitT, catchT: p.catchT, scoopT: p.scoopT, gl: p.gk.l, gy: p.gk.y, gf: p.gk.f, dx: p.dirX, dz: p.dirZ, incoming: inc, height: p.person.height, build: p.person.build, seed: i, tired: clamp01(1 - p.stamina * 2.4), released: p.released, stick: true });
      v.guard = p.guard || (v.def && b.holder >= 0 && hyp(b.x - p.x, b.z - p.z) < 4.5 && hyp(p.vx, p.vz) < 5); F.update(i, v, dt, v.pole ? 1.63 : p.slot === 9 ? 1.02 : 0.86, p.slot === 9 ? 1.25 : 1);
    }
    if (this.staffOn) this.officials(dt); else for (let i = REF0; i < BENCH0 + NBENCH; i++) F.hide(i); if (this.staffOn) this.sideline(dt);
    // The carried ball rides in the stick; when it leaves, blend from the pocket to the true path.
    let hot = 0; if (hold >= 0) { const h = F.anims[hold].head; if (this.lastHold !== hold) this.holdK = 0; this.holdK = Math.min(1, this.holdK + dt / 0.07); this.bx = lerp(this.hx, h.x, this.holdK); this.by = lerp(this.hy, h.y, this.holdK); this.bz = lerp(this.hz, h.z, this.holdK); if (this.holdK >= 1) { this.hx = h.x; this.hy = h.y; this.hz = h.z; } } else { if (this.lastHold >= 0) this.holdK = 0; this.holdK = Math.min(1, this.holdK + dt / 0.1); if (this.holdK < 1) { this.bx = lerp(this.hx + (bx - this.hx) * this.holdK, bx, this.holdK); this.by = lerp(this.hy, by, this.holdK); this.bz = lerp(this.hz, bz, this.holdK); } else { this.bx = bx; this.by = by; this.bz = bz; this.hx = bx; this.hy = by; this.hz = bz; } hot = b.mode === 'shot' ? 1 : b.mode === 'pass' ? 0.6 : b.mode === 'loose' && hyp(b.vx, b.vz) > 3 ? 0.3 : 0.001; }
    this.lastHold = hold; this.raw.set(this.bx, this.by, this.bz); this.stage.setBall(this.bx, this.by, this.bz, hot, this.cut);
    for (const g of this.stage.goals) g.update(dt, b.mode === 'net' && Math.sign(b.x) === g.side ? { x: this.bx, y: this.by, z: this.bz } : null);
    this.blobs(); this.record(dt); this.camera(real); this.board(); this.stage.fig.commit(this.benchOn && this.staffOn ? BENCH0 + NBENCH : LIVE, this.stage.cam.position, this.cam.fov, dt); this.cut = false;
  }
  private blobs() { const A = this.stage.fig.anims, m = this.m; this.stage.setBlobs(LIVE, i => (i < 20 && m.players[i].off) || (i >= 20 && !this.staffOn) ? [0, 0, 0, -1] : [A[i].chest.x, A[i].chest.z, 1.25, 0]); }
  private officials(dt: number) {
    const m = this.m, b = m.ball, d = m.poss >= 0 ? m.dir[m.poss] : Math.sign(b.x) || 1, F = this.stage.fig; const deep = d * b.x > 8; const T: [number, number][] = m.flow === 'faceoff' ? [[1.6, -3.6], [10, 17], [-10, -17]] : deep ? [[d * 41.5, b.z > 0 ? -9.5 : 9.5], [d * 27, -17.5], [d * 9, 15]] : [[b.x + d * 11, -15], [b.x - d * 6, 16.5], [d * 30, 8]];
    this.refs.forEach((r, i) => { let [tx, tz] = T[i]; for (const p of [b, ...m.players]) { const dx = r.x - p.x, dz = r.z - p.z, q = hyp(dx, dz); if (q < 2.2) { tx += (dx / (q || 1)) * (2.6 - q) * 2.4; tz += (dz / (q || 1)) * (2.6 - q) * 2.4; } } tz = clamp(tz, -28.5, 29); const dx = tx - r.x, dz = tz - r.z, q = hyp(dx, dz), v = q < 0.9 ? 0 : Math.min(7, q * 1.3); r.vx = damp(r.vx, (dx / (q || 1)) * v, 5, dt); r.vz = damp(r.vz, (dz / (q || 1)) * v, 5, dt); r.x += r.vx * dt; r.z += r.vz * dt; const sp = hyp(r.vx, r.vz), fa = sp > 3.4 ? heading(r.vx, r.vz) : heading(this.bx - r.x, this.bz - r.z); r.face = wrap(r.face + clamp(wrap(fa - r.face), -5 * dt, 5 * dt)); r.sigT -= dt; if (r.sigT < 0) r.sig = ''; const V = this.views[REF0 + i]; Object.assign(V, { x: r.x, z: r.z, face: r.face, vx: r.vx, vz: r.vz, st: 'ref', signal: r.sig || (m.flow === 'faceoff' && m.fo?.phase === 'set' && i === 0 ? 'set' : ''), stick: false, height: 1.95, build: [0.1, -0.1, 0.4][i], seed: i + 30, lx: this.bx, ly: this.by, lz: this.bz }); F.update(REF0 + i, V, dt); });
  }
  private sideline(dt: number) {
    const F = this.stage.fig, m = this.m; this.sidePhase++; for (let i = 0; i < 2; i++) { const V = this.views[COACH0 + i], s = i ? 1 : -1, tx = s * 14 + clamp(this.bx - s * 14, -7, 7) * 0.7; const vx = clamp((tx - V.x) * 0.8, -1.6, 1.6); V.vx = damp(V.vx, Math.abs(tx - V.x) > 1.2 ? vx : 0, 4, dt); V.x += V.vx * dt; if (this.cut) V.x = tx; Object.assign(V, { z: 32.6, vz: 0, face: heading(this.bx - V.x, this.bz - 32.6), st: 'coach', stick: false, height: 1.93, build: 0.5, seed: 40 + i, lx: this.bx, ly: 1, lz: this.bz }); F.update(COACH0 + i, V, dt); }
    for (let i = 0; i < NBENCH; i++) { if (!this.benchOn) { F.hide(BENCH0 + i); continue; } if ((this.sidePhase + i) % 3 && !this.cut) continue; const t = i < 6 ? 0 : 1, V = this.views[BENCH0 + i], k = i % 6, up = this.loud[t] > 0.55; Object.assign(V, { x: (t ? 1 : -1) * (7.2 + k * 3 + ((k * 37) % 10) * 0.07), z: 35.2 + ((k * 53) % 10) * 0.06, face: heading(this.bx - V.x, this.bz - 35), vx: 0, vz: 0, st: up ? 'cheer' : 'idle', stick: true, height: 1.9 + ((k * 7) % 5) * 0.03, build: 0, seed: i * 1.7, lx: this.bx, ly: 1, lz: this.bz }); F.update(BENCH0 + i, V, dt * 3, 0.88); }
  }
  private board() { const m = this.m, c = clockText(m.clock), q = m.flow === 'final' ? 'FINAL' : m.quarter > 4 ? 'OT' : ['1ST', '2ND', '3RD', '4TH'][m.quarter - 1], note = m.poss >= 0 && !m.practice ? String(Math.ceil(m.shotClock)) : '', k = c + q + m.score + note; if (k === this.lastClock) return; this.lastClock = k; this.stage.scenery.board({ h: m.score[0], a: m.score[1], q, clock: c, note }); }

  // ---- cameras ------------------------------------------------------------
  private camera(dt: number) {
    const m = this.m, b = m.ball, C = this.cam, o = this.opts, asp = this.stage.cam.aspect; let T: CamState, rate = 5; const me = o.focusPid >= 0 ? this.views[o.focusPid] : null;
    const team = m.poss >= 0 ? m.poss : m.lastPoss >= 0 ? m.lastPoss : 0, d = m.flow === 'faceoff' ? 0 : m.dir[team], gx = d * FIELD.goalX;
    if (this.shot === 'hero' && this.hero >= 0) { this.heroT += dt; const p = this.views[this.hero], an = p.face + Math.PI * 0 + 0.55 + this.heroT * 0.16, R = 4.6; T = { x: p.x + Math.cos(an) * R, y: 1.9, z: clamp(p.z + Math.sin(an) * R, -28, 28), lx: p.x, ly: 1.45, lz: p.z, fov: 34 }; rate = 3.2; }
    else if (this.shot === 'orbit') { this.heroT += dt; const an = -1.9 + Math.sin(this.heroT * 0.05) * 0.5; T = { x: Math.cos(an) * 34, y: 11, z: Math.sin(an) * 34, lx: 0, ly: 3, lz: 6, fov: 40 }; rate = 1.5; }
    else if (o.mode === 'behind' && me) {
      const mine = m.players[o.focusPid], has = b.holder === o.focusPid, off = m.poss === mine.team || m.poss < 0, tx = off && !(b.mode === 'loose') ? m.goalX(mine.team) : this.bx, tz = off && !(b.mode === 'loose') ? 0 : this.bz; const near = hyp(tx - me.x, tz - me.z); if (near > 1.6) this.ang = this.cut ? heading(tx - me.x, tz - me.z) : angLerp(this.ang, heading(tx - me.x, tz - me.z), 1 - Math.exp(-dt * (has ? 3.2 : 2.6))); const ca = Math.cos(this.ang), sa = Math.sin(this.ang), R = 6.6 * o.zoom;
      const bd = hyp(this.bx - me.x, this.bz - me.z), k = has ? 0 : clamp01(bd / 30) * 0.35; T = { x: me.x - ca * R, y: 3.3 * o.zoom, z: me.z - sa * R, lx: lerp(me.x + ca * 7, this.bx, k), ly: 1.1, lz: lerp(me.z + sa * 7, this.bz, k), fov: asp < 1 ? 74 : 56 }; const lim = 41; T.z = clamp(T.z, -lim, 33); rate = 9;
    } else {
      const inAtt = smooth((d * this.bx + 6) / 26), wantYaw = d * 0.66 * inAtt; this.yaw = this.cut ? wantYaw : damp(this.yaw, wantYaw, 1.5, dt); const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), rx = -cy, rz = sy; // screen right on the ground
      const near = d ? smooth((30 - Math.abs(gx - this.bx)) / 14) : 0, P: [number, number, number][] = [[this.bx, this.bz, 1]]; if (me) P.push([me.x, me.z, 0.8]); if (near > 0.01) P.push([gx, 0, 0.75 * near]); if (b.mode === 'pass') P.push([b.cx, b.cz, 0.8]); if (m.flow === 'dead' && m.restart) P.push([m.restart.x, m.restart.z, 0.8]);
      let w = 0, X = 0, Z = 0; for (const [x, z, k] of P) { X += x * k; Z += z * k; w += k; } X = X / w + d * 4.5 * inAtt * (1 - near * 0.7); Z = Z / w; const kf = this.cut ? 1 : 1 - Math.exp(-dt * (b.mode === 'shot' ? 5 : 3.1)); this.fx += (X - this.fx) * kf; this.fz += (Z - this.fz) * kf;
      const V = 32, tv = Math.tan((V * Math.PI) / 360), th = tv * asp, pit = 0.365, cp = Math.cos(pit), sp = Math.sin(pit); let D = asp < 1 ? 23 : 18.5; for (const [x, z, k] of P) { if (k < 0.3) continue; const dx = x - this.fx, dz = z - this.fz, r = dx * rx + dz * rz, f = dx * sy + dz * cy; D = Math.max(D, (Math.abs(r) + 1.5) / (0.92 * th) - f * cp, (Math.abs(f) * sp + 1.4) / (0.8 * tv) - f * cp); } D = Math.min(D, asp < 1 ? 58 : 44) * o.zoom; this.dist = this.cut ? D : damp(this.dist, D, D > this.dist ? 3.4 : 1.1, dt);
      T = { x: this.fx - sy * cp * this.dist, y: sp * this.dist + 0.8, z: this.fz - cy * cp * this.dist, lx: this.fx, ly: 1.5, lz: this.fz, fov: V }; rate = 14;
    }
    this.apply(T, this.cut ? 1 : 1 - Math.exp(-dt * rate), dt);
  }
  /** Ease toward a camera state and hand it to the renderer. */
  apply(T: CamState, k: number, dt: number) {
    const C = this.cam; for (const q of ['x', 'y', 'z', 'lx', 'ly', 'lz', 'fov'] as const) C[q] += (T[q] - C[q]) * k; const c = this.stage.cam; this.shakeA = Math.max(0, this.shakeA - dt * 2.2); this.shakeT += dt; const s = this.opts.reduced ? 0 : this.shakeA * this.shakeA * 0.34, t = this.shakeT * 38; c.position.set(C.x + Math.sin(t * 1.1) * s, Math.max(0.5, C.y + Math.sin(t * 1.7 + 1) * s), C.z + Math.sin(t * 1.3 + 2) * s); if (c.fov !== C.fov) { c.fov = C.fov; c.updateProjectionMatrix(); } c.lookAt(C.lx, C.ly, C.lz); c.updateMatrixWorld(); const l = hyp(C.lx - C.x, C.lz - C.z) || 1; this.eye.fx = (C.lx - C.x) / l; this.eye.fz = (C.lz - C.z) / l; this.stage.focus.set(lerp(C.lx, this.bx, 0.35), 0, lerp(C.lz, this.bz, 0.35));
  }
  private ray = new THREE.Raycaster(); private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1); private hit = new THREE.Vector3();
  groundAt(x: number, y: number) { this.ray.setFromCamera(new THREE.Vector2((x / this.stage.w) * 2 - 1, 1 - (y / this.stage.h) * 2), this.stage.cam); const h = this.ray.ray.intersectPlane(this.plane, this.hit); return h ? { x: h.x, z: h.z } : null; }

  // ---- replay -------------------------------------------------------------
  private record(dt: number) {
    if (dt <= 0) return; this.snapT += dt; const now = (this.snaps[this.snaps.length - 1]?.t ?? 0) + this.snapT; if (this.snapT < 1 / 40 && this.snaps.length) return; const old = this.snaps.length > 230 ? this.snaps.shift()! : null, F = this.stage.fig, s: Snap = old ?? { t: 0, bones: new Float32Array(LIVE * ROW), ball: [0, 0, 0, 0], xz: new Float32Array(LIVE * 2) };
    s.t = now; for (let i = 0; i < LIVE; i++) { const o = i * TEX_W * 4; s.bones.set(F.data.subarray(o, o + ROW), i * ROW); s.xz[i * 2] = F.X[i]; s.xz[i * 2 + 1] = F.Z[i]; } s.ball = [this.bx, this.by, this.bz, this.m.ball.mode === 'held' ? 0 : 1]; this.snaps.push(s); this.snapT = 0;
  }
  markGoal() { this.goalT = this.snaps[this.snaps.length - 1]?.t ?? 0; }
  clearReplay() { this.snaps.length = 0; this.goalT = -1; }
  get canReplay() { return this.goalT > 0 && this.snaps.length > 40 && this.snaps[0].t < this.goalT - 1.2; }
  /** Draw the moment s seconds after the goal. Returns false once the tape runs out. */
  replay(s: number, angle: number, real: number, dtGame: number, first: boolean): boolean {
    const t = this.goalT + s, S = this.snaps, last = S[S.length - 1]; if (t >= last.t) return false; let i = S.length - 2; while (i > 0 && S[i].t > t) i--; const A = S[i], B = S[i + 1], k = clamp01((t - A.t) / (B.t - A.t || 1)), F = this.stage.fig;
    for (let f = 0; f < LIVE; f++) { if (f < 20 && this.m.players[f].off) continue; const o = f * TEX_W * 4, q = f * ROW, jump = Math.abs(A.xz[f * 2] - B.xz[f * 2]) > 1.5; for (let j = 0; j < ROW; j++) F.data[o + j] = jump ? A.bones[q + j] : A.bones[q + j] + (B.bones[q + j] - A.bones[q + j]) * k; F.X[f] = A.xz[f * 2]; F.Z[f] = A.xz[f * 2 + 1]; }
    const X = lerp(A.ball[0], B.ball[0], k), Y = lerp(A.ball[1], B.ball[1], k), Z = lerp(A.ball[2], B.ball[2], k); this.stage.setBall(X, Y, Z, A.ball[3], first); this.stage.setBlobs(LIVE, f => [F.X[f], F.Z[f], f < 20 && this.m.players[f].off ? 0 : 1.25, 0]);
    const sd = Math.sign(last.ball[0]) || 1, g = this.stage.goals[sd > 0 ? 1 : 0], inNet = s > 0; g.update(dtGame, inNet ? { x: X, y: Y, z: Z } : null); const G = sd * FIELD.goalX; let T: CamState; const side = Z >= 0 ? 1 : -1;
    if (angle === 0) T = { x: G + sd * 5.2, y: 2.5, z: -side * 2.6, lx: lerp(X, G, 0.35), ly: 1.15, lz: Z * 0.7, fov: 44 }; else if (angle === 1) T = { x: G - sd * 9, y: 1.7, z: -14, lx: lerp(X, G, 0.45), ly: 1.2, lz: Z * 0.65, fov: 34 }; else { const x0 = clamp(X * sd, 20, 36) * sd; T = { x: x0 - sd * 7.5, y: 3, z: Z * 0.9 - 1.5, lx: lerp(X, G, 0.6), ly: 1.1, lz: Z * 0.4, fov: 40 }; }
    this.apply(T, first ? 1 : 1 - Math.exp(-real * 7), real); this.stage.focus.set(lerp(X, G, 0.3), 0, Z * 0.7); F.commit(LIVE, this.stage.cam.position, this.cam.fov, dtGame); return true;
  }
}
export const clockText = (c: number) => { c = Math.max(0, c); if (c < 10) return c.toFixed(1); const s = Math.ceil(c - 0.001); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
void NP;
