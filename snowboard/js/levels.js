// Every mountain: its light, its snow, its terrain and what has been built on it.
// Distances are metres. s = distance down the hill, u = metres right of the course centre line.
import { rng } from './util.js';

const jump = (s, o = {}) => ({ s, u: 0, w: 8, len: 10, h: 2.7, gap: 13, land: 34, bump: 5, ...o });
const rail = (s, len, o = {}) => ({ s0: s, s1: s + len, u: 0, h: 0.55, type: 'rail', ...o });

export const LEVELS = [
  {
    id: 'kestrel', name: 'Kestrel Peak', kind: 'Big mountain', time: '10:40, bluebird', temp: '-8°',
    blurb: 'Two kilometres of open groomer with rollers, side hits and three natural drops.',
    length: 2000, slope: 0.29, half: 24, wander: 34, roll: 1.7, rough: 0.12, groom: 1, bank: 1, treeline: 30, treeDensity: 0.55, seed: 11, spin: 0.4,
    sun: [0.62, 0.62, -0.48], sunCol: 0xfff1dc, sunI: 3.5, skyCol: 0x9cc4f2, gndCol: 0xc9d8ea, hemiI: 1.25, exposure: 1.0,
    sky: { top: 0x0d47a0, mid: 0x3f86d6, hor: 0xc4def3, cloud: 0.42 }, haze: 0xbdd5ec, hazeSun: 0xfdf3e0, hazeD: 0.00042, sea: -165, wind: 0, snowfall: 0,
    lift: true, gates: true,
    goals: [{ t: 'score', n: 15000 }, { t: 'gates', n: 10 }, { t: 'air', n: 2.4 }],
    build() {
      return {
        cliffs: [{ s: 420, d: 3.6, u: 0, w: 60 }, { s: 960, d: 5, u: 0, w: 60 }, { s: 1540, d: 6.5, u: 0, w: 60 }],
        jumps: [jump(180, { u: -9, h: 1.7, len: 7, w: 5, gap: 6, land: 24, bump: 1.5 }), jump(290, { u: 10, h: 1.9, len: 8, w: 5, gap: 8, land: 26, bump: 2 }),
          jump(620, { u: 0, h: 2.3, len: 9, w: 7, gap: 10, land: 30, bump: 3 }), jump(790, { u: -10, h: 2, len: 8, w: 5, gap: 8, land: 26, bump: 2 }),
          jump(1160, { u: 6, h: 2.4, len: 9, w: 7, gap: 11, land: 32, bump: 3.5 }), jump(1370, { u: -6, h: 2.5, len: 9, w: 7, gap: 11, land: 32, bump: 3.5 }),
          jump(1780, { u: 0, h: 3, len: 11, w: 10, gap: 15, land: 40, bump: 6 })],
        rails: [rail(530, 13, { u: 9, type: 'log' }), rail(1070, 14, { u: -9, type: 'log' }), rail(1270, 15, { u: 8, type: 'log' }), rail(1660, 14, { u: -8, type: 'log' })],
      };
    },
  },
  {
    id: 'switchyard', name: 'Switchyard Park', kind: 'Slopestyle park', time: '16:20, golden hour', temp: '-4°',
    blurb: 'Rails up top, then a five-pack of kickers that keeps getting bigger.',
    length: 1650, slope: 0.27, half: 20, wander: 8, roll: 0.3, rough: 0.03, groom: 1, bank: 0.8, treeline: 25, treeDensity: 0.6, seed: 23, spin: 2.1,
    sun: [-0.72, 0.3, -0.52], sunCol: 0xffc07a, sunI: 3.9, skyCol: 0x8fb0dd, gndCol: 0xb7b4c6, hemiI: 1.05, exposure: 0.98,
    sky: { top: 0x1d4a8a, mid: 0x7fa3c9, hor: 0xffcf95, cloud: 0.6 }, haze: 0xd9c3b4, hazeSun: 0xffc98a, hazeD: 0.0006, sea: -150, wind: 0, snowfall: 0,
    lift: true, park: true,
    goals: [{ t: 'score', n: 20000 }, { t: 'rails', n: 5 }, { t: 'spin', n: 720 }],
    build() {
      const R = [], J = [];
      R.push(rail(110, 15, { u: -6, type: 'box' }), rail(110, 15, { u: 6, type: 'rail' }));
      R.push(rail(205, 20, { u: 0, type: 'kink', h: 0.7 }), rail(205, 16, { u: -9, type: 'box' }), rail(205, 16, { u: 9, type: 'rainbow' }));
      R.push(rail(305, 24, { u: -5, type: 'rail', h: 0.8 }), rail(305, 24, { u: 5, type: 'box', h: 0.7 }));
      J.push(jump(430, { h: 2.1, len: 9, gap: 9, land: 30, bump: 3.5 }), jump(585, { h: 2.6, len: 10, gap: 12, land: 34, bump: 5 }));
      R.push(rail(690, 18, { u: -6, type: 'kink' }), rail(690, 18, { u: 6, type: 'rainbow', h: 0.6 }));
      J.push(jump(830, { h: 2.9, len: 11, gap: 14, land: 38, bump: 6 }), jump(1000, { h: 3.2, len: 12, gap: 16, land: 42, bump: 7 }));
      R.push(rail(1130, 26, { u: 0, type: 'rail', h: 0.8 }), rail(1130, 20, { u: 9, type: 'box' }), rail(1130, 20, { u: -9, type: 'box' }));
      R.push(rail(1225, 18, { u: -5, type: 'rainbow' }), rail(1225, 18, { u: 5, type: 'kink' }));
      J.push(jump(1410, { h: 3.8, len: 13, w: 11, gap: 20, land: 50, bump: 9 }));
      return { jumps: J, rails: R, cliffs: [] };
    },
  },
  {
    id: 'blackfir', name: 'Blackfir Woods', kind: 'Backcountry trees', time: '14:05, storm day', temp: '-13°',
    blurb: 'Forty centimetres overnight. Thread the firs, hit pillows, ride fallen logs.',
    length: 1650, slope: 0.31, half: 30, wander: 40, roll: 1.5, rough: 0.55, groom: 0, bank: 0.8, treeline: 0, treeDensity: 1, seed: 37, spin: 3.6,
    sun: [0.3, 0.75, -0.55], sunCol: 0xf2f4f6, sunI: 2.0, skyCol: 0xc3ced9, gndCol: 0x8f9dab, hemiI: 1.75, exposure: 1.06,
    sky: { top: 0x8d9aa8, mid: 0xb0bbc6, hor: 0xd3dae1, cloud: 0.15 }, haze: 0xc8d0d8, hazeSun: 0xe0e6eb, hazeD: 0.0046, sea: -400, wind: 1, snowfall: 1,
    powder: true,
    goals: [{ t: 'score', n: 14000 }, { t: 'near', n: 8 }, { t: 'noCrash', n: 1 }],
    build() {
      const c = [], j = [], r = [], q = rng(5);
      for (let s = 210; s < 1500; s += 215) c.push({ s, d: 2.6 + q() * 2.6, u: 0, w: 60 });
      for (let s = 130; s < 1540; s += 215) j.push(jump(s, { onPath: true, h: 1.6 + q() * 0.7, len: 7, w: 5.5, gap: 7, land: 25, bump: 2 }));
      for (let s = 290; s < 1540; s += 215) r.push(rail(s, 13, { onPath: true, type: 'log', h: 0.5 }));
      return { cliffs: c, jumps: j, rails: r };
    },
  },
  {
    id: 'nightshift', name: 'Nightshift Pipe', kind: 'Superpipe', time: '21:30, floodlit', temp: '-11°',
    blurb: 'A 22-foot superpipe under the lights. Pump the walls, boost, repeat.',
    length: 1000, slope: 0.3, half: 16, wander: 0, roll: 0, rough: 0, groom: 1, bank: 0.7, treeline: 30, treeDensity: 0.7, seed: 53, spin: 5.0,
    sun: [-0.4, 0.62, -0.5], sunCol: 0xa9c4f5, sunI: 0.55, skyCol: 0x34507e, gndCol: 0x2b3a56, hemiI: 0.75, exposure: 1.05,
    sky: { top: 0x02050e, mid: 0x081326, hor: 0x1a2c4a, cloud: 0.1, night: 1 }, haze: 0x122038, hazeSun: 0x2a3f63, hazeD: 0.0011, sea: -120, wind: 0, snowfall: 0.25,
    lamps: true, park: true, pipe: { s0: 48, s1: 850, flat: 4.2, r: 6.4, run: 6.0 },
    goals: [{ t: 'score', n: 50000 }, { t: 'pipe', n: 10 }, { t: 'spin', n: 720 }],
    build() { return { jumps: [], rails: [], cliffs: [] }; },
  },
  {
    id: 'colossus', name: 'Colossus Face', kind: 'Avalanche run', time: '07:15, first light', temp: '-19°',
    blurb: 'The whole face lets go behind you. Stay fast, stay up, stay ahead of it.',
    length: 2300, slope: 0.4, half: 34, wander: 46, roll: 2.6, rough: 0.35, groom: 0, bank: 1.5, treeline: 9999, treeDensity: 0, seed: 71, spin: 0.9,
    sun: [0.42, 0.27, -0.86], sunCol: 0xff9a68, sunI: 4.0, skyCol: 0x8fa3d6, gndCol: 0xa79fbe, hemiI: 1.15, exposure: 0.98,
    sky: { top: 0x24468c, mid: 0x8d95c4, hor: 0xffb596, cloud: 0.5 }, haze: 0xc9b0be, hazeSun: 0xffb58c, hazeD: 0.0006, sea: -170, wind: 0.4, snowfall: 0.12,
    avalanche: true, powder: true, rocks: 1,
    goals: [{ t: 'survive', n: 1 }, { t: 'score', n: 20000 }, { t: 'speed', n: 110 }],
    build() {
      const c = [], j = [], q = rng(9);
      for (let s = 260; s < 2150; s += 290) c.push({ s, d: 4 + q() * 5, u: 0, w: 80 });
      for (let s = 400; s < 2150; s += 290) j.push(jump(s, { u: (q() - 0.5) * 16, h: 2.4, len: 9, w: 9, gap: 11, land: 34, bump: 4 }));
      return { cliffs: c, jumps: j, rails: [] };
    },
  },
];

export const goalText = g => ({
  score: `Score ${g.n.toLocaleString('en-US')}`, gates: `Pass ${g.n} gates`, air: `${g.n} s of air in one jump`, rails: `Slide ${g.n} rails or boxes`,
  spin: `Land a ${g.n} or bigger`, near: `Skim past ${g.n} trees`, noCrash: 'Reach the bottom without a crash', pipe: `Land ${g.n} pipe airs`,
  survive: 'Outrun the avalanche', speed: `Hit ${g.n} km/h`,
})[g.t];
