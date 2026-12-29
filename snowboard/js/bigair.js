// Big Air: one enormous jump, three tries, best two count.
import { lerp, clamp, rng } from './util.js';
import { RIVALS } from './bots.js';

// slope of the tower, table, landing and stadium floor, summed into a height profile
const K = [[7, 0], [15, 0.7], [54, 0.7], [76, 0.02], [118, 0.02], [132, 0.62], [206, 0.62], [240, 0], [900, 0]], Y = [0];
{ let k = 0; for (let i = 1; i <= 1200; i++) { const s = i * 0.25; while (k < K.length - 2 && K[k + 1][0] < s) k++; const a = K[k], b = K[k + 1]; Y.push(Y[i - 1] - 0.25 * (s < 7 ? 0 : lerp(a[1], b[1], clamp((s - a[0]) / (b[0] - a[0]))))); } }
export const FLOOR = Y[1200], LIP = 94;
const prof = s => { const x = clamp(s * 4, 0, 1199.99), i = Math.floor(x); return lerp(Y[i], Y[i + 1], x - i); };
export const BIG = { id: 'bigair', track: 'synth', noRace: true, noDuel: true, big: true, name: 'Skyline Big Air', kind: 'Stadium contest', time: '20:00, floodlit', temp: '-5°', blurb: 'One enormous jump over a packed stadium. Three tries, and your best two count.',
  length: 296, slope: 0.36, prof, floor: FLOOR, half: 11, wander: 0, roll: 0, rough: 0, groom: 1, bank: 0, treeline: 9999, treeDensity: 0, seed: 77, spin: 1.2, walls: true, noScatter: true, noLetters: true, noFinish: true,
  sun: [-0.5, 0.78, 0.38], sunCol: 0xeaf0ff, sunI: 2.5, skyCol: 0x5a6fa8, gndCol: 0x6d7596, hemiI: 1.0, exposure: 1.06, sky: { top: 0x05090f, mid: 0x131f2c, hor: 0x3d4448, cloud: 0.4, night: 0.5 }, haze: 0x262e36, hazeSun: 0x3b4246, hazeD: 0.0011, sea: -400, wind: 0.05, snowfall: 0.3,
  goals: [{ t: 'judge', n: 60 }, { t: 'judge', n: 85 }, { t: 'spin', n: 1080 }, { t: 'trick', re: 'Double|Triple|Quad', label: 'Land a double or triple flip' }, { t: 'gold', n: 1 }],
  build: () => ({ jumps: [{ s: LIP, u: 0, w: 11, len: 18, h: 5.4, gap: 26, land: 60, bump: 0 }], rails: [], cliffs: [] }) };

const r1 = v => Math.round(v * 10) / 10, LINES = [['Backside 540 Indy', 'Frontside 720 Mute', 'Backflip Method', 'Frontside 540 Melon'], ['Cork 1080 Mute', 'Backside 1080 Indy', 'Double Backflip Tail grab', 'Cork 900 Japan'], ['Double Cork 1440 Mute', 'Triple Cork 1620 Melon', 'Backside 1620 Indy', 'Double Cork 1800 Nose grab']];
export const ROUNDS = ['Qualifier', 'Semi-final', 'Final'];
export const judge = (pts, crashed, R = Math.random) => crashed ? r1(8 + R() * 12) : r1(clamp(100 * (1 - Math.exp(-pts / 3300)) + (R() - 0.5) * 2, 6, 99.5));
export const panel = (v, R = Math.random) => { const p = [0, 1, 2, 3, 4].map(() => clamp(Math.round((v + (R() - 0.5) * 5) * 2) / 2, 1, 100)); return p; };
export function contest(heat) { // rivals' three tries are drawn up front and revealed one round at a time
  const R = Math.random, o = Math.floor(R() * 6), who = [0, 1, 2].map(i => RIVALS[(o + i * 2 + (i === 2 ? 1 : 0)) % 6]);
  return { heat, n: 0, you: [], riv: who.map((w, i) => ({ id: w.id, n: w.name, t: [0, 1, 2].map(() => { const fall = R() < 0.2 - heat * 0.05; return { v: fall ? r1(8 + R() * 14) : r1([36, 54, 70][heat] + R() * 17 - i * 3), name: fall ? 'Fell' : LINES[heat][Math.floor(R() * 4)] }; }) })) };
}
export const total = L => r1([...L].sort((a, b) => b.v - a.v).slice(0, 2).reduce((m, t) => m + t.v, 0));
export const counted = L => { const best = {}; for (const t of L) if (!best[t.name] || best[t.name].v < t.v) best[t.name] = t; return Object.values(best); }; // the same trick twice only counts once
export const board = c => [{ id: 'you', n: 'You', v: total(counted(c.you)) }, ...c.riv.map(r => ({ id: r.id, n: r.n, v: total(r.t.slice(0, c.n)) }))].sort((a, b) => b.v - a.v);
