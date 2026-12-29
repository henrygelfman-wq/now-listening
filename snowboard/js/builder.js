// Park Builder: twelve rows of three lanes, packed into a short code that fits in a link.
import { LEVELS } from './levels.js';

export const ROWS = 12, STEP = 130, TOOLS = ['jump', 'rail', 'box', 'kink', 'rainbow', 'log', 'cliff'], NAMES = ['Jump', 'Rail', 'Box', 'Kink', 'Rainbow', 'Log', 'Cliff'], SIZES = ['S', 'M', 'L'];
export const SCENES = [['Bluebird', 'kestrel'], ['Golden hour', 'switchyard'], ['Storm', 'blackfir'], ['Floodlit', 'nightshift'], ['Moonlight', 'moon'], ['Sunset', 'slush'], ['Volcano', 'cinder']], SLOPES = ['Mellow', 'Steady', 'Steep'];
const LIGHT = ['sun', 'sunCol', 'sunI', 'skyCol', 'gndCol', 'hemiI', 'exposure', 'sky', 'haze', 'hazeSun', 'hazeD', 'sea', 'wind', 'snowfall', 'spin'], by = id => LEVELS.find(l => l.id === id);
const light = (id, o = {}) => ({ ...Object.fromEntries(LIGHT.map(k => [k, by(id)[k]])), ...o });

// the same mountain in other weather
export const MOODS = [['As it comes'], ['Sunset', 'slush'], ['Storm', 'blackfir', { hazeD: 0.0034 }], ['Moonlight', 'moon'], ['Bluebird', 'kestrel']];
export const moody = d => !(d.lava || d.city || d.avalanche || d.pipe || d.school || d.custom || d.big);
export function withMood(d, m) { if (!m || !moody(d) || !MOODS[m]) return d; const { spin, sea, ...l } = light(MOODS[m][1], MOODS[m][2]); return { ...d, ...l, sea: m === 2 ? sea : d.sea === -400 ? -165 : d.sea, time: MOODS[m][0].toLowerCase(), mood: m }; }

export const START = '01' + ['0d0', '010', 'a00', '050', '80b', '003', '500', '020'].join('').padEnd(36, '0');
export const okCode = c => /^[0-6][0-2][0-9a-l]{36}$/.test(c || ''), cleanName = n => String(n || '').replace(/[^\p{L}\p{N} '!?.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 22) || 'My park';
export const cellsOf = c => [...c.slice(2)].map(k => parseInt(k, 36)), codeOf = (scene, slope, cells) => '' + scene + slope + cells.map(k => k.toString(36)).join('');
export const pieces = c => cellsOf(c).filter(Boolean).length;
export function parkLevel(code, name) {
  const cells = cellsOf(code), sc = +code[0], sl = +code[1], n = pieces(code), last = cells.reduce((m, k, i) => k ? Math.floor(i / 3) : m, 1);
  return { ...by('switchyard'), ...light(SCENES[sc][1]), id: 'park', code, custom: true, name, kind: 'Your park', time: SCENES[sc][0].toLowerCase(), temp: `${n} piece${n === 1 ? '' : 's'}`, track: ['lofi', 'drive', 'lofi', 'synth', 'synth', 'sun', 'heavy'][sc], blurb: 'Built by hand. Change it, ride it, send it to a friend.', lava: sc === 6, lamps: sc === 3, lift: sc !== 6, treeline: sc === 6 ? 9999 : 25, treeDensity: sc === 6 ? 0 : 0.6, slope: [0.23, 0.28, 0.34][sl], length: 110 + (last + 1) * STEP + 190, half: 20, wander: 10, roll: 0.2, rough: 0.04, groom: 1, seed: 401 + sc * 7,
    goals: [{ t: 'score', n: Math.max(4000, n * 2500) }, { t: 'combo', n: 4 }, { t: 'noCrash', n: 1 }, { t: 'spin', n: 540 }, { t: 'letters', n: 6 }],
    build() {
      const jumps = [], rails = [], cliffs = [];
      for (let r = 0; r < ROWS; r++) { const row = cells.slice(r * 3, r * 3 + 3), s = 110 + r * STEP + 26, isJ = row.some(k => k && Math.floor((k - 1) / 3) === 0);
        row.forEach((k, i) => { if (!k) return; const t = Math.floor((k - 1) / 3), z = (k - 1) % 3, u = (i - 1) * 8;
          if (t === 0) jumps.push({ s, u, w: 7.5, ...[{ len: 8, h: 1.9, gap: 8, land: 28, bump: 3 }, { len: 10, h: 2.7, gap: 13, land: 36, bump: 5.5 }, { len: 13, h: 3.6, gap: 20, land: 50, bump: 8.5 }][z] });
          else if (t === 6) cliffs.push({ s, d: [3, 5, 7.5][z], u: 0, w: 60 });
          else { const a = isJ ? s + 72 : s; rails.push({ s0: a, s1: a + [10, 16, 24][z], u, h: [0.5, 0.6, 0.8][z], type: TOOLS[t] }); } }); }
      return { jumps, rails, cliffs };
    } };
}
// put a piece in a cell; the same tool again makes it bigger, then clears it
export function tap(cells, i, tool) {
  const c = [...cells], r = Math.floor(i / 3) * 3, k = c[i], t = k ? Math.floor((k - 1) / 3) : -1, z = k ? (k - 1) % 3 : 0, isCliff = q => q && Math.floor((q - 1) / 3) === 6;
  if (tool < 0) c[i] = 0; else if (t === tool) c[i] = z < 2 ? k + 1 : 0; else { if (tool === 6 || [0, 1, 2].some(j => isCliff(c[r + j]))) c[r] = c[r + 1] = c[r + 2] = 0; c[tool === 6 ? r + 1 : i] = 1 + tool * 3 + 1; }
  return c;
}
const P = { jump: 'M3 21h32V5C28 15 16 20 3 21z', rail: 'M3 9h34M9 9v12M31 9v12', box: 'M3 8h34v6H3zM8 14v7M32 14v7', kink: 'M3 14h12l8-7h14M8 14v7M32 7v14', rainbow: 'M3 21C8 4 32 4 37 21', log: 'M5 9h28a5 5 0 0 1 0 10H5M5 9a5 5 0 1 0 0 10 5 5 0 0 0 0-10', cliff: 'M1 7h18v14h20' };
export const icon = t => `<svg viewBox="0 0 40 26" aria-hidden="true"><path d="${P[TOOLS[t]]}" fill="${t ? 'none' : 'currentColor'}" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/></svg>`;
