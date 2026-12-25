/** Plays the wheelie with simulated thumbs: on/off buttons and human reaction time. */
import { BikeSim, NAG_3000, DEG, BALANCE } from '../src/sim.ts';
import type { Controls, Surface } from '../src/sim.ts';
const surf = (grip: number, ice = 0, snow = 0): Surface => ({ grip, drag: snow * .6, ice, snow, wet: 0 });
const SURF = { tarmac: surf(1), slush: surf(.68), packed: surf(.5, .1, .6), ice: surf(.2, 1) };
const mk = (s: Surface, v = 0) => { const b = new BikeSim(NAG_3000, { height: () => 0, surface: () => s }); b.reset(0, 0, 0); b.v = v; return b; };
const C = (o: Partial<Controls>): Controls => ({ throttle: 0, brake: 0, steer: 0, pull: 0, oneHand: false, ...o });
let bad = 0; const ok = (n: string, c: boolean, x = '') => { console.log((c ? 'ok   ' : 'FAIL ') + n + '  ' + x); if (!c) bad++; };
const dt = 1 / 60;

function trace(s: Surface, v0: number, f: (t: number, b: BikeSim) => Controls, T = 6) {
  const b = mk(s, v0); let t = 0, lift = -1, peak = 0;
  for (; t < T && !b.crash; t += dt) { b.step(dt, f(t, b)); if (lift < 0 && b.pitch > 10 * DEG) lift = t; peak = Math.max(peak, b.pitch); }
  return { b, t, lift, peak: peak / DEG };
}
/** thumb that sees the bike `delay` seconds late and can only press or release */
function human(delay: number, noise = 4) {
  const q: [number, number][] = []; let mode: 'lift' | 'hold' = 'lift', last = C({}), next = 0;
  return (t: number, b: BikeSim) => {
    q.push([b.pitch, b.pitchRate]); const [p, r] = q[Math.max(0, q.length - 1 - Math.round(delay / dt))];
    if (mode === 'lift') { if (p > BALANCE - 22 * DEG) mode = 'hold'; return last = C({ throttle: 1, pull: 1 }); }
    if (t < next) return last; next = t + .09;                       // thumbs aren't 60 Hz
    const e = p + r * .3 - BALANCE + (Math.random() - .5) * noise * DEG;
    return last = e < -3 * DEG ? C({ throttle: 1, pull: e < -14 * DEG ? 1 : 0 }) : e > 7 * DEG ? C({ brake: 1 }) : C({});
  };
}
const sustain = (s: Surface, d: number, assist = 1, n = 40) => { const a = Array.from({ length: n }, () => {
  const h = human(d); const b = mk(s, 5); b.assist = assist; let t = 0, up = 0; for (; t < 40 && !b.crash; t += dt) { b.step(dt, h(t, b)); if (b.pitch > 15 * DEG) up += dt; else if (up > .5) break; } return up; }).sort((x, y) => x - y); return { med: a[n >> 1], p10: a[n / 10 | 0] }; };

for (const [n, s] of Object.entries(SURF)) {
  const r = trace(s, 5, () => C({ throttle: 1, pull: 1 })); console.log(n.padEnd(8), 'hold everything: lift', r.lift.toFixed(2), 'peak', r.peak.toFixed(0), r.b.crash, 'at', r.t.toFixed(2));
}
const full = trace(SURF.tarmac, 5, () => C({ throttle: 1, pull: 1 }));
ok('front lifts quickly', full.lift > .1 && full.lift < .5, full.lift.toFixed(2) + 's');
ok('holding everything loops out, but not instantly', full.b.crash === 'loop' && full.t > 1.1 && full.t < 2.6, full.t.toFixed(2) + 's');
const thr = trace(SURF.tarmac, 3, () => C({ throttle: 1 })); ok('throttle alone keeps the front down', thr.peak < 12, thr.peak.toFixed(0) + 'deg');
const drop = trace(SURF.tarmac, 6, t => t < .55 ? C({ throttle: 1, pull: 1 }) : C({})); ok('letting go drops the front gently', !drop.b.crash && drop.b.pitch < 1 * DEG, 'peak ' + drop.peak.toFixed(0));
const save = trace(SURF.tarmac, 6, (t, b) => (b as any).s || b.pitch > 68 * DEG ? ((b as any).s = 1, C({ brake: 1 })) : C({ throttle: 1, pull: 1 }), 5); ok('rear brake saves a 68deg wheelie', !save.b.crash, 'peak ' + save.peak.toFixed(0));
const top = trace(SURF.tarmac, 0, () => C({ throttle: 1 }), 25); ok('top speed 65-80 km/h', top.b.v * 3.6 > 65 && top.b.v * 3.6 < 80, (top.b.v * 3.6).toFixed(0));
const t30 = (() => { const b = mk(SURF.tarmac); let t = 0; while (b.v < 13.9) { b.step(dt, C({ throttle: 1 })); t += dt; } return t; })(); console.log('0-50km/h', t30.toFixed(1));
for (const [n, s] of Object.entries(SURF)) for (const d of [.2, .28, .36]) { const r = sustain(s, d); console.log(`${n.padEnd(8)} thumb delay ${d}s: median ${r.med.toFixed(1)}s  worst-10% ${r.p10.toFixed(1)}s`); }
ok('practised thumb holds 12s+ on tarmac', sustain(SURF.tarmac, .22).med > 12);
ok('normal-speed thumb gets 8s+', sustain(SURF.tarmac, .28).med > 8);
for (const a of [.4, 1, 1.7]) { const r = sustain(SURF.tarmac, .36, a), f = sustain(SURF.tarmac, .24, a); console.log(`assist ${a}: slow thumb ${r.med.toFixed(1)}s, quick thumb ${f.med.toFixed(1)}s`); }
ok('easy assist rescues a slow thumb', sustain(SURF.tarmac, .36, 1.7).med > 5);
// cornering
for (const [n, s] of Object.entries(SURF)) { const b = mk(s, 12); let sl = 0; for (let t = 0; t < 2.5 && !b.crash; t += dt) { b.step(dt, C({ steer: 1, throttle: .5 })); sl = Math.max(sl, Math.abs(b.slide)); } console.log(n.padEnd(8), 'full lock at 43km/h: turned', (b.yaw / DEG).toFixed(0), 'slide', (sl / DEG).toFixed(0), 'lean', (b.lean / DEG).toFixed(0), b.crash); }
{ const b = mk(SURF.tarmac, 12); let s = 0; for (let t = 0; t < 2 && !b.crash; t += dt) { b.step(dt, C({ steer: 1 })); s = Math.max(s, Math.abs(b.slide)); } ok('tarmac corner grips', s < 12 * DEG && !b.crash); }
{ const b = mk(SURF.ice, 12); let s = 0; for (let t = 0; t < 2 && !b.crash; t += dt) { b.step(dt, C({ steer: 1 })); s = Math.max(s, Math.abs(b.slide)); } ok('ice corner slides', s > 12 * DEG); }
// stoppies come from the brake alone
const stop = (surface: Surface, v: number, hold: number, assist = 1) => { const b = mk(surface, v); b.assist = assist; let pk = 0, up = 0; for (let t = 0; t < 4 && !b.crash; t += dt) { b.step(dt, C({ brake: t < hold && b.v > .5 ? 1 : 0 })); pk = Math.max(pk, b.nose / DEG); if (b.stoppie) up += dt; } return { b, pk, up }; };
{ const a = stop(SURF.tarmac, 11, 3), d = stop(SURF.tarmac, 11, .2), i = stop(SURF.ice, 11, 3), w = stop(SURF.tarmac, 13, 3, .4), l = stop(SURF.slush, 11, 3); ok('hard braking lifts the back wheel', a.pk > 15 && !a.b.crash && a.up > .5, `${a.pk.toFixed(0)}deg for ${a.up.toFixed(1)}s, slush ${l.pk.toFixed(0)}deg`); ok('back wheel comes down again', a.b.nose === 0 && !a.b.stoppie); ok('a dab of brake does not', d.pk === 0); ok('no stoppies on ice', i.pk === 0); console.log('raw, never letting go:', w.pk.toFixed(0) + 'deg', w.b.crash); }
{ const b = mk(SURF.tarmac, 8); b.hop(); for (let t = 0; t < 1.2; t += dt) b.step(dt, C({})); ok('bunny hop lands clean', !b.crash && !b.air); }
process.exit(bad ? 1 : 0);
