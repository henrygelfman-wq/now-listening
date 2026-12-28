// Every mountain: its light, its snow, its terrain and what has been built on it.
// Distances are metres. s = distance down the hill, u = metres right of the course centre line.
import { rng } from './util.js';
import { BIG } from './bigair.js';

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
    goals: [{ t: 'score', n: 15000 }, { t: 'gates', n: 10 }, { t: 'air', n: 2.4 }, { t: 'trick', re: 'Method', label: 'Land a trick with a Method' }, { t: 'letters', n: 6 }],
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
    id: 'switchyard', track: 'drive', name: 'Switchyard Park', kind: 'Slopestyle park', time: '16:20, golden hour', temp: '-4°',
    blurb: 'Rails up top, then a five-pack of kickers that keeps getting bigger.',
    length: 1650, slope: 0.27, half: 20, wander: 8, roll: 0.3, rough: 0.03, groom: 1, bank: 0.8, treeline: 25, treeDensity: 0.6, seed: 23, spin: 2.1,
    sun: [-0.72, 0.3, -0.52], sunCol: 0xffcf98, sunI: 3.9, skyCol: 0x93b6dc, gndCol: 0xbcbec6, hemiI: 1.05, exposure: 0.98,
    sky: { top: 0x2a5f9c, mid: 0x8fb2cf, hor: 0xf6dcb4, cloud: 0.6 }, haze: 0xd5cfc6, hazeSun: 0xf8d8a8, hazeD: 0.0006, sea: -150, wind: 0, snowfall: 0,
    lift: true, park: true,
    goals: [{ t: 'score', n: 20000 }, { t: 'rails', n: 5 }, { t: 'spin', n: 720 }, { t: 'trick', re: 'Tailslide|Noseslide', label: 'Land a noseslide or tailslide' }, { t: 'letters', n: 6 }],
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
    id: 'blackfir', noRace: true, name: 'Blackfir Woods', kind: 'Backcountry trees', time: '14:05, storm day', temp: '-13°',
    blurb: 'Forty centimetres overnight. Thread the firs, hit pillows, ride fallen logs.',
    length: 1650, slope: 0.31, half: 30, wander: 40, roll: 1.5, rough: 0.55, groom: 0, bank: 0.8, treeline: 0, treeDensity: 1, seed: 37, spin: 3.6,
    sun: [0.62, 0.42, -0.5], sunCol: 0xfff0d8, sunI: 2.5, skyCol: 0xa9bccf, gndCol: 0x7f90a4, hemiI: 1.35, exposure: 1.02,
    sky: { top: 0x75879b, mid: 0xa3b1bf, hor: 0xcfd8e0, cloud: 0.3 }, haze: 0xb9c6d2, hazeSun: 0xf3ead9, hazeD: 0.0041, sea: -400, wind: 1, snowfall: 1,
    powder: true,
    goals: [{ t: 'score', n: 14000 }, { t: 'near', n: 8 }, { t: 'noCrash', n: 1 }, { t: 'trick', re: 'butter', label: 'Land a butter' }, { t: 'letters', n: 6 }],
    build() {
      const c = [], j = [], r = [], q = rng(5);
      for (let s = 210; s < 1500; s += 215) c.push({ s, d: 2.6 + q() * 2.6, u: 0, w: 60 });
      for (let s = 130; s < 1540; s += 215) j.push(jump(s, { onPath: true, h: 1.6 + q() * 0.7, len: 7, w: 5.5, gap: 7, land: 25, bump: 2 }));
      for (let s = 290; s < 1540; s += 215) r.push(rail(s, 13, { onPath: true, type: 'log', h: 0.5 }));
      return { cliffs: c, jumps: j, rails: r };
    },
  },
  {
    id: 'nightshift', track: 'synth', noRace: true, name: 'Nightshift Pipe', kind: 'Superpipe', time: '21:30, floodlit', temp: '-11°',
    blurb: 'A 22-foot superpipe under the lights. Pump the walls, boost, repeat.',
    length: 1000, slope: 0.3, half: 16, wander: 0, roll: 0, rough: 0, groom: 1, bank: 0.7, treeline: 30, treeDensity: 0.7, seed: 53, spin: 5.0,
    sun: [-0.4, 0.62, -0.5], sunCol: 0xa9c4f5, sunI: 0.55, skyCol: 0x34507e, gndCol: 0x2b3a56, hemiI: 0.75, exposure: 1.05,
    sky: { top: 0x02050e, mid: 0x081326, hor: 0x1a2c4a, cloud: 0.1, night: 0.6 }, haze: 0x122038, hazeSun: 0x2a3f63, hazeD: 0.0011, sea: -120, wind: 0, snowfall: 0.25,
    lamps: true, park: true, pipe: { s0: 48, s1: 850, flat: 4.2, r: 6.4, run: 6.0 },
    goals: [{ t: 'score', n: 50000 }, { t: 'pipe', n: 10 }, { t: 'spin', n: 720 }, { t: 'trick', re: 'McTwist|Crippler|Haakon', label: 'Land a McTwist or Crippler' }, { t: 'letters', n: 6 }],
    build() { return { jumps: [], rails: [], cliffs: [] }; },
  },
  {
    id: 'colossus', track: 'heavy', noRace: true, noDuel: true, name: 'Colossus Face', kind: 'Avalanche run', time: '07:15, first light', temp: '-19°',
    blurb: 'The whole face lets go behind you. Stay fast, stay up, stay ahead of it.',
    length: 2300, slope: 0.4, half: 34, wander: 46, roll: 2.6, rough: 0.35, groom: 0, bank: 1.5, treeline: 9999, treeDensity: 0, seed: 71, spin: 0.9,
    sun: [0.42, 0.27, -0.86], sunCol: 0xffc296, sunI: 4.0, skyCol: 0x8fb0da, gndCol: 0xb4bac6, hemiI: 1.15, exposure: 0.98,
    sky: { top: 0x2c5c98, mid: 0x9ab6d0, hor: 0xf5d3b2, cloud: 0.5 }, haze: 0xcbc9ca, hazeSun: 0xf6cfa8, hazeD: 0.0006, sea: -170, wind: 0.4, snowfall: 0.12,
    avalanche: true, powder: true, rocks: 1,
    goals: [{ t: 'survive', n: 1 }, { t: 'score', n: 20000 }, { t: 'speed', n: 110 }, { t: 'trick', re: 'Double|Triple|Quad', label: 'Land a double flip' }, { t: 'letters', n: 6 }],
    build() {
      const c = [], j = [], q = rng(9);
      for (let s = 260; s < 2150; s += 290) c.push({ s, d: 4 + q() * 5, u: 0, w: 80 });
      for (let s = 400; s < 2150; s += 290) j.push(jump(s, { u: (q() - 0.5) * 16, h: 2.4, len: 9, w: 9, gap: 11, land: 34, bump: 4 }));
      return { cliffs: c, jumps: j, rails: [] };
    },
  },
  {
    id: 'skyhook', track: 'drive', name: 'Skyhook Line', kind: 'Mega jump line', time: '11:30, high noon', temp: '-6°',
    blurb: 'Six huge jumps in a row, each one bigger. More air than anywhere else.',
    length: 1750, slope: 0.33, half: 19, wander: 5, roll: 0.15, rough: 0.02, groom: 1, bank: 1.2, treeline: 34, treeDensity: 0.35, seed: 91, spin: 1.4,
    sun: [-0.45, 0.72, -0.5], sunCol: 0xfff4e2, sunI: 3.6, skyCol: 0x8fbdf5, gndCol: 0xcad9ec, hemiI: 1.2, exposure: 0.98,
    sky: { top: 0x083a94, mid: 0x2f79d2, hor: 0xb8d9f4, cloud: 0.55 }, haze: 0xb3d0ec, hazeSun: 0xfdf3e0, hazeD: 0.0004, sea: -140, wind: 0.2, snowfall: 0,
    lift: true, park: true,
    goals: [{ t: 'score', n: 45000 }, { t: 'air', n: 3.4 }, { t: 'spin', n: 1080 }, { t: 'trick', re: 'Double|Triple|Quad', label: 'Land a double flip or bigger' }, { t: 'letters', n: 6 }],
    build() { return { cliffs: [], rails: [], jumps: [0, 1, 2, 3, 4, 5].map(i => jump(190 + i * 248, { h: 2.5 + i * 0.27, len: 10 + i * 0.7, w: 11, gap: 12 + i * 2, land: 40 + i * 4, bump: 5 + i * 1.1 })) }; },
  },
  {
    id: 'slush', track: 'sun', name: 'Slush Garden', kind: 'Spring rail park', time: '18:40, last lap', temp: '+5°',
    blurb: 'Soft spring snow and thirty rails. Link them without touching the ground.',
    length: 1500, slope: 0.24, half: 21, wander: 6, roll: 0.2, rough: 0.05, groom: 0.5, bank: 0.7, treeline: 24, treeDensity: 0.8, seed: 113, spin: 2.9,
    sun: [0.66, 0.24, -0.6], sunCol: 0xffce94, sunI: 3.8, skyCol: 0x9dbbdc, gndCol: 0xc4c2c0, hemiI: 1.15, exposure: 0.98,
    sky: { top: 0x2f6ba6, mid: 0x92b8d2, hor: 0xf6dfb6, cloud: 0.7 }, haze: 0xd6d0c4, hazeSun: 0xf7d9a8, hazeD: 0.0006, sea: -130, wind: 0, snowfall: 0,
    lift: true, park: true,
    goals: [{ t: 'score', n: 25000 }, { t: 'rails', n: 10 }, { t: 'combo', n: 6 }, { t: 'trick', re: 'blunt', label: 'Land any blunt slide' }, { t: 'letters', n: 6 }],
    build() {
      const R = [], J = [], T = ['rail', 'box', 'kink', 'rainbow']; let k = 0;
      for (let s = 90; s < 1400; s += 128) { // three lines of two linked features
        for (const u of [-9, 0, 9]) { const t = T[(k * 7 + (u + 9) / 9) % 4], n = u ? 15 : 19; R.push(rail(s, n, { u, type: t, h: 0.55 + (k % 3) * 0.12 })); if (u || k % 2) R.push(rail(s + n + 12, 14, { u, type: T[(k * 5 + 1 + (u + 9) / 9) % 3], h: 0.55 })); }
        k++;
      }
      for (const s of [720, 1230]) for (let i = R.length; i--;) if (R[i].s1 > s - 32 && R[i].s0 < s + 62) R.splice(i, 1);
      J.push(jump(720, { h: 2.4, len: 9, gap: 11, land: 34, bump: 4 }), jump(1230, { h: 2.9, len: 11, gap: 14, land: 38, bump: 6 }));
      return { jumps: J, rails: R, cliffs: [] };
    },
  },
  {
    id: 'moon', track: 'synth', name: 'Moonshadow', kind: 'Night backcountry', time: '23:50, full moon', temp: '-16°',
    blurb: 'Untouched powder under a full moon. Pillow drops, big cliffs, nobody else out.',
    length: 2000, slope: 0.35, half: 28, wander: 42, roll: 2.2, rough: 0.4, groom: 0, bank: 1.1, treeline: 14, treeDensity: 0.7, seed: 131, spin: 5.6,
    sun: [0.36, 0.55, -0.7], sunCol: 0xbcd4ff, sunI: 1.9, skyCol: 0x4a6aa5, gndCol: 0x42557e, hemiI: 0.95, exposure: 1.12,
    sky: { top: 0x040a1c, mid: 0x0e1f3e, hor: 0x2c4470, cloud: 0.2, night: 1 }, haze: 0x1f3358, hazeSun: 0x5877a8, hazeD: 0.0009, sea: -160, wind: 0.2, snowfall: 0.12,
    powder: true, open: true, rocks: 1,
    goals: [{ t: 'score', n: 25000 }, { t: 'air', n: 3 }, { t: 'noCrash', n: 1 }, { t: 'trick', re: 'Backflip|Frontflip|Rodeo|Misty|Cork|Underflip', label: 'Land any flip' }, { t: 'letters', n: 6 }],
    build() {
      const c = [], j = [], q = rng(21);
      for (let s = 240; s < 1850; s += 260) c.push({ s, d: 3 + q() * 4.5, u: 0, w: 60 });
      for (let s = 130; s < 1850; s += 260) j.push(jump(s, { u: (q() - 0.5) * 18, h: 1.9 + q() * 0.8, len: 8, w: 7, gap: 9, land: 30, bump: 3 }));
      return { cliffs: c, jumps: j, rails: [380, 900, 1420].map(s => rail(s, 15, { u: (q() - 0.5) * 14, type: 'log' })) };
    },
  },
  {
    id: 'backstreet', name: 'Backstreet', kind: 'City street, after hours', time: '01:15, fresh snow', temp: '-7°',
    blurb: 'The plows gave up. Handrails, ledges and rooftop-height kickers through the middle of town.',
    length: 1500, slope: 0.2, half: 11, wander: 0, roll: 0.12, rough: 0.05, groom: 0.35, bank: 0, treeline: 9999, treeDensity: 0, seed: 151, spin: 0.7,
    sun: [0.3, 0.7, -0.5], sunCol: 0xa9bbd6, sunI: 0.5, skyCol: 0x46546c, gndCol: 0x564e46, hemiI: 0.85, exposure: 1.12,
    sky: { top: 0x070b12, mid: 0x161e2a, hor: 0x4c4338, cloud: 0.5, night: 0.35 }, haze: 0x312f30, hazeSun: 0x453c32, hazeD: 0.0021, sea: -400, wind: 0.1, snowfall: 0.45,
    lamps: true, city: true, walls: true, park: true, noScatter: true, track: 'synth',
    goals: [{ t: 'score', n: 20000 }, { t: 'rails', n: 6 }, { t: 'combo', n: 5 }, { t: 'trick', re: 'Boardslide|Lipslide', label: 'Land a boardslide or lipslide' }, { t: 'letters', n: 6 }],
    build() {
      const R = [], J = []; let k = 0;
      for (let s = 95; s < 1390; s += 118) { k++;
        if (k % 4 === 0) { J.push(jump(s + 22, { h: 2.3 + k * 0.06, len: 9, w: 9, gap: 10 + k * 0.4, land: 34, bump: 4 })); continue; }
        if (k % 4 === 1) R.push(rail(s, 17, { u: -4.5, type: 'kink', h: 0.7 }), rail(s, 17, { u: 4.5, type: 'box', h: 0.6 }), rail(s + 34, 13, { u: 0, type: 'rail', h: 0.6 }));
        if (k % 4 === 2) R.push(rail(s, 24, { u: 0, type: 'rail', h: 0.85 }), rail(s + 6, 15, { u: 7, type: 'box' }), rail(s + 6, 15, { u: -7, type: 'box' }));
        if (k % 4 === 3) R.push(rail(s, 15, { u: 4.5, type: 'rainbow' }), rail(s, 15, { u: -4.5, type: 'rail' }), rail(s + 32, 13, { u: 0, type: 'box' }));
      }
      return { jumps: J, rails: R, cliffs: [] };
    },
  },
  {
    id: 'cinder', name: 'Cinder Cone', kind: 'Live volcano', time: '19:50, last glow', temp: '-3°',
    blurb: 'Snow on a volcano that has not finished yet. Big natural drops between rivers of lava.',
    length: 2000, slope: 0.36, half: 23, wander: 36, roll: 2, rough: 0.28, groom: 0.2, bank: 1.25, treeline: 9999, treeDensity: 0, seed: 173, spin: 3.1,
    sun: [-0.5, 0.2, -0.84], sunCol: 0xffb184, sunI: 2.0, skyCol: 0x8b9bb0, gndCol: 0x74716f, hemiI: 1.5, exposure: 1.0,
    sky: { top: 0x1d2a38, mid: 0x59626c, hor: 0xcf8758, cloud: 0.75 }, haze: 0x6c6764, hazeSun: 0xd58a5c, hazeD: 0.0006, sea: -170, wind: 0.35, snowfall: 0.35,
    lava: true, rocks: 1, track: 'heavy',
    goals: [{ t: 'score', n: 25000 }, { t: 'air', n: 3 }, { t: 'speed', n: 105 }, { t: 'trick', re: 'Superman|Helicopter|Iron Cross', label: 'Land a signature move' }, { t: 'letters', n: 6 }],
    build() {
      const c = [], j = [], q = rng(33);
      for (let s = 330; s < 1850; s += 300) c.push({ s, d: 4 + q() * 4.5, u: 0, w: 70 });
      for (let s = 170, i = 0; s < 1850; s += 300, i++) j.push(jump(s, { u: (q() - 0.5) * 12, h: 2.3 + i * 0.16, len: 9 + i * 0.4, w: 9, gap: 11 + i * 1.3, land: 36 + i * 2, bump: 4.5 + i * 0.5 }));
      return { cliffs: c, jumps: j, rails: [430, 1030, 1630].map((s, i) => rail(s, 16, { u: i % 2 ? 7 : -7, type: 'log' })) };
    },
  },
];

// Endless: twelve kilometres that change every run. The clock only refills at checkpoints and with tricks.
export function endlessLevel(seed) {
  const m = LEVELS.find(l => l.id === ['kestrel', 'switchyard', 'slush', 'skyhook'][seed % 4]);
  return { ...m, id: 'endless', name: 'Endless', kind: 'Beat the clock', time: 'any time', temp: '-9°', endless: true, noLetters: true, noDuel: true, blurb: 'A new mountain every run that never stops. Checkpoints and tricks add seconds.', length: 12000, slope: 0.29, half: 22, wander: 30, roll: 0.9, rough: 0.1, groom: 1, bank: 1, treeline: 26, treeDensity: 0.5, seed: 300 + seed % 700, gates: false, lift: false, park: false, rocks: 1, check: 450,
    goals: [{ t: 'dist', n: 1500 }, { t: 'dist', n: 3000 }, { t: 'dist', n: 6000 }, { t: 'score', n: 40000 }, { t: 'combo', n: 6 }],
    build() {
      const R = rng(seed + 5), c = [], j = [], r = [], T = ['rail', 'box', 'kink', 'rainbow', 'log']; let s = 120, last = '';
      while (s < this.length - 200) {
        const hard = Math.min(1, s / 6000), z = R(); let k = R() < 0.5 ? 'jump' : R() < 0.35 ? 'cliff' : 'rail'; if (k === last) k = k === 'jump' ? 'rail' : 'jump'; last = k;
        if (k === 'jump') { j.push(jump(s + 20, { u: (R() - 0.5) * 12, h: 2 + (z + hard) * 0.8, len: 9 + z * 2 + hard, w: 9, gap: 9 + (z + hard) * 5, land: 32 + z * 12, bump: 3 + (z + hard) * 2.6 })); s += 120 + z * 40; }
        else if (k === 'cliff') { c.push({ s: s + 28, d: 3 + z * 3 + hard, u: 0, w: 60 }); s += 125; }
        else { const o = (R() - 0.5) * 6; for (const u of z < 0.5 ? [-5, 5] : [-9, 0, 9]) r.push(rail(s, 13 + Math.floor(R() * 9), { u: u + o, type: T[Math.floor(R() * 5)] })); s += 78; }
      }
      return { cliffs: c, jumps: j, rails: r };
    } };
}
// Ride School: a gentle slope with a jump and a box in turn, as many times as it takes.
export const SCHOOL = { ...LEVELS[0], id: 'school', name: 'Ride School', noLetters: true, school: true, length: 9000, slope: 0.24, half: 20, wander: 10, roll: 0.1, rough: 0.03, gates: false, lift: false, seed: 19, treeDensity: 0.7, goals: [],
  build() { const j = [], r = []; for (let s = 330; s < 8800; s += 170) { j.push(jump(s, { h: 2.6, len: 10, w: 12, gap: 13, land: 38, bump: 5.5 })); r.push(rail(s + 88, 20, { type: 'box', h: 0.5 })); } return { jumps: j, rails: r, cliffs: [] }; } };

// A fresh line every calendar day: same for everyone, built from the date.
export function dailyLevel(day) {
  const q = rng(day * 7919 + 13), mood = LEVELS[[0, 1, 5, 6, 7][Math.floor(q() * 5)]], wild = q() < 0.4, f = v => Math.floor(q() * v), dt = String(day);
  return { ...mood, id: 'daily', date: day, name: 'Daily Line', kind: wild ? 'New today, freeride mix' : 'New today, park mix', blurb: 'A mountain built from today\'s date. It is gone tomorrow.', length: 1500 + f(4) * 100, slope: 0.27 + q() * 0.06, half: 22, wander: wild ? 34 : 14, roll: wild ? 1.6 : 0.4, rough: wild ? 0.3 : 0.04, groom: wild ? 0 : 1, treeline: 26, treeDensity: 0.4 + q() * 0.5, seed: 200 + day % 997, powder: false, open: false, gates: false, rocks: wild ? 1 : 0, park: !wild, lift: !wild,
    goals: [{ t: 'score', n: 20000 }, { t: 'combo', n: 4 }, { t: 'spin', n: 540 + f(3) * 180 }, { t: 'trick', re: ['Method', 'Tweaked', 'Rocket', 'Stalefish', 'Backflip'][f(5)], label: '' }, { t: 'letters', n: 6 }].map(g => g.t === 'trick' ? { ...g, label: `Land a trick with a ${g.re === 'Tweaked' ? 'tweaked grab' : g.re === 'Rocket' ? 'Rocket Air' : g.re}` } : g),
    build() {
      const R = rng(day), c = [], j = [], r = []; let s = 130, last = '';
      while (s < this.length - 150) {
        let k = R() < 0.5 ? 'jump' : wild && R() < 0.5 ? 'cliff' : 'rail'; if (k === last) k = k === 'jump' ? 'rail' : 'jump'; last = k; const z = R();
        if (k === 'jump') { j.push(jump(s + 20, { u: (R() - 0.5) * 8, h: 2 + z * 1.4, len: 9 + z * 3, w: 9, gap: 9 + z * 9, land: 30 + z * 16, bump: 3 + z * 5 })); s += 125 + z * 45; }
        else if (k === 'cliff') { c.push({ s: s + 28, d: 3 + z * 4, u: 0, w: 60 }); s += 125; }
        else { const T = ['rail', 'box', 'kink', 'rainbow']; for (const u of z < 0.5 ? [-6, 6] : [-9, 0, 9]) r.push(rail(s, 14 + Math.floor(R() * 9), { u, type: wild ? 'log' : T[Math.floor(R() * 4)] })); s += 78; }
      }
      return { cliffs: c, jumps: j, rails: r };
    } };
}
{ const d = new Date(); LEVELS.push(BIG, endlessLevel(1), dailyLevel(d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate())); }

export const goalText = g => ({
  score: `Score ${(g.n || 0).toLocaleString('en-US')}`, gates: `Pass ${g.n} gates`, air: `${g.n} s of air in one jump`, rails: `Slide ${g.n} rails or boxes`,
  spin: `Land a ${g.n} or bigger`, near: `Skim past ${g.n} trees`, noCrash: 'Reach the bottom without a crash', pipe: `Land ${g.n} pipe airs`,
  judge: `Get ${g.n} from the judges`, gold: 'Win a contest', survive: 'Outrun the avalanche', speed: `Hit ${g.n} km/h`, letters: 'Collect S-T-E-E-Z-E', combo: `Link ${g.n} tricks in one combo`, dist: `Ride ${(g.n / 1000).toLocaleString('en-US')} km`, sig: `Land ${g.n} signature moves`, trick: g.label,
})[g.t];
