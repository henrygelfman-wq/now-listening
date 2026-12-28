// World Tour: six stops against the whole field, points at each, a trophy at the end.
import { rng } from './util.js';
import { RIVALS } from './bots.js';
import { LEVELS } from './levels.js';

const POOL = { race: ['kestrel', 'cinder', 'moon', 'backstreet', 'switchyard', 'skyhook'], duel: ['switchyard', 'slush', 'skyhook', 'nightshift', 'blackfir', 'backstreet', 'kestrel'] };
const FIRST = [['switchyard', 'duel'], ['kestrel', 'race'], ['slush', 'duel'], ['cinder', 'race'], ['backstreet', 'duel'], ['skyhook', 'duel']];
export const POINTS = [10, 8, 6, 5, 4, 3, 2], STOPS = 6;
export const fresh = n => ({ n, i: 0, pts: Object.fromEntries(['you', ...RIVALS.map(r => r.id)].map(k => [k, 0])), res: [], pend: null, tries: 0 });
export function stops(n) { // season one is fixed, later ones are drawn from the season number
  if (n < 2) return FIRST; const R = rng(n * 131 + 7), out = [], used = new Set(); for (let i = 0; i < STOPS; i++) { const k = i % 2 ? 'race' : 'duel', L = POOL[k].filter(l => !used.has(l)), l = L[Math.floor(R() * L.length)]; used.add(l); out.push([l, k]); } return out;
}
export const heat = t => Math.min(2, [0, 0, 0, 1, 1, 1][t.i] + (t.n > 1) + (t.n > 3)), strength = t => Math.min(2.4, [0.35, 0.4, 0.4, 0.5, 0.55, 0.62][t.i] + 0.24 * (t.n - 1)), level = t => LEVELS.findIndex(l => l.id === stops(t.n)[t.i][0]), kind = t => stops(t.n)[t.i][1];
export const table = t => [{ id: 'you', n: 'You' }, ...RIVALS.map(r => ({ id: r.id, n: r.name }))].map(r => ({ ...r, p: t.pts[r.id] || 0 })).sort((a, b) => b.p - a.p || (a.id === 'you' ? -1 : b.id === 'you' ? 1 : 0));
// who lines up beside you: the rivals ahead in the standings
export function field(t) { const k = kind(t) === 'race' ? 3 : 1, L = table(t).filter(r => r.id !== 'you').map(r => RIVALS.find(q => q.id === r.id)); if (!t.i) { const s = (t.n - 1) % 6; L.push(...L.splice(0, s)); } return L.slice(0, k); }
// full result: the riders on the hill are real, the rest of the field posts believable numbers
export function results(t, you, on) { // on = [{id, v}], v = seconds for a race, points for a battle
  const race = kind(t) === 'race', R = rng(t.n * 977 + t.i * 31 + 3), mean = on.reduce((m, r) => m + r.v, 0) / on.length, rows = [{ id: 'you', n: 'You', v: you }];
  for (const r of RIVALS) { const o = on.find(q => q.id === r.id), a = R(); rows.push({ id: r.id, n: r.name, v: o ? o.v : race ? mean + 0.6 + a * 6 : Math.round(mean * (0.45 + a * 0.75) / 10) * 10 }); }
  return rows.sort((a, b) => race ? a.v - b.v : b.v - a.v).map((r, i) => ({ ...r, p: (POINTS[i] || 0) * (t.i === STOPS - 1 ? 2 : 1) }));
}
export function bank(t) { for (const r of t.pend) t.pts[r.id] += r.p; t.res.push(t.pend.findIndex(r => r.id === 'you') + 1); t.pend = null; t.tries = 0; t.i++; }
