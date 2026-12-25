import { RNG, hash, clamp } from '../core/math';

export type Pos = 'A' | 'M' | 'D' | 'LSM' | 'FO' | 'G';
export interface Ratings {
  speed: number; accel: number; agility: number; strength: number; shotPow: number; shotAcc: number;
  pass: number; hands: number; check: number; defense: number; ground: number; stamina: number;
  goalie: number; faceoff: number; offhand: number;
}
export type DodgeKind = 'split' | 'roll' | 'face' | 'bull';
export interface Person {
  id: string; name: string; num: number; pos: Pos; year: string; r: Ratings; ovr: number;
  hand: 1 | -1; height: number; build: number; skin: number;
  /** Tendencies show up as visible habits: who dodges, who feeds, who shoots low. */
  t: { shoot: number; feed: number; dodge: DodgeKind; dodgeRate: number; style: 0 | 1 | 2; bounce: number; aggr: number; tag: string };
}
export interface Style {
  form: '231' | '141' | '222'; tempo: number; press: number; zone: number; crease: number; ride: number; blurb: string;
}
export interface TeamDef {
  id: string; school: string; mascot: string; abbr: string; conf: 'Harbor' | 'Highland';
  c1: string; c2: string; c3: string; helmet: string; crest: string;
  base: { atk: number; mid: number; def: number; goal: number; fo: number }; style: Style; venue: string; roster: Person[];
}

const FIRST = 'Cole Mason Tucker Owen Beckett Luca Grady Emmett Theo Jonah Silas Reid Wyatt Declan Malik Andre Kofi Mateo Rafael Kenji Dev Ibrahim Tariq Soren Felix Hugo Miles Jasper Nolan Quinn Rory Teague Bodhi Ezra Caleb Desmond Marcus Isaiah Koa Tane Levi August Finn Gage Harlan Knox Pierce Rhys Shane Trevor Vance Wes Zane Amos Bram Cyrus Dax Elio Ford Gideon'.split(' ');
const LAST = 'Abernathy Okafor Brandt Calder Devereaux Ellery Fontaine Greaves Halloran Ibarra Jessup Kowalczyk Lindqvist Marchetti Nakamura Oduya Pruitt Quarles Rosario Sandoval Thackeray Underhill Vasquez Whitlock Yates Zielinski Ashworth Birdsong Castellan Dunleavy Eastman Fairbanks Galloway Hatcher Ivers Jamison Kincaid Lockhart Merriweather Novak Oakes Penhallow Rutledge Stroud Tolliver Vickers Wainwright Mbeki Tran Haddad Reyes Kapoor Sorensen Boateng Moreau Drummond Hale Corrigan Baptiste Sato'.split(' ');
const YEARS = ['Fr', 'So', 'Jr', 'Sr'];

const T = (id: string, school: string, mascot: string, abbr: string, conf: 'Harbor' | 'Highland', c1: string, c2: string, c3: string, helmet: string, crest: string,
  base: [number, number, number, number, number], style: Style, venue: string): TeamDef =>
  ({ id, school, mascot, abbr, conf, c1, c2, c3, helmet, crest, base: { atk: base[0], mid: base[1], def: base[2], goal: base[3], fo: base[4] }, style, venue, roster: [] });

export const TEAMS: TeamDef[] = [
  T('ashgrove', 'Ashgrove', 'Foxes', 'ASH', 'Highland', '#d9541e', '#fff3dc', '#3a1c12', '#fff3dc', 'fox', [84, 82, 74, 76, 78],
    { form: '231', tempo: 0.95, press: 0.7, zone: 0.05, crease: 0.4, ride: 0.85, blurb: 'Run and gun. They push every clear and ride like it is late in the fourth.' }, 'woods'),
  T('calloway', 'Calloway', 'Kingfishers', 'CAL', 'Harbor', '#0f7f86', '#ffffff', '#f28a2e', '#0f7f86', 'kingfisher', [82, 77, 78, 80, 74],
    { form: '141', tempo: 0.55, press: 0.5, zone: 0.15, crease: 0.7, ride: 0.4, blurb: 'Two on the crease and a feeder at X. Lose your man inside and it is over.' }, 'coast'),
  T('dunmore', 'Dunmore', 'Stags', 'DUN', 'Highland', '#1d5a38', '#e9c65a', '#0e2c1c', '#e9c65a', 'stag', [74, 78, 87, 82, 76],
    { form: '222', tempo: 0.35, press: 0.8, zone: 0.0, crease: 0.35, ride: 0.5, blurb: 'Heavy poles and slow, hard possessions. Protect your stick.' }, 'woods'),
  T('eastwick', 'Eastwick', 'Lanterns', 'EWK', 'Harbor', '#23242b', '#ffc531', '#ffffff', '#23242b', 'lantern', [80, 84, 77, 78, 86],
    { form: '231', tempo: 0.7, press: 0.6, zone: 0.1, crease: 0.45, ride: 0.6, blurb: 'Best faceoff unit in the country and midfielders who shoot from anywhere.' }, 'night'),
  T('fairhaven', 'Fairhaven', 'Gulls', 'FHV', 'Harbor', '#6fb7e6', '#ffffff', '#16305c', '#ffffff', 'gull', [78, 76, 76, 86, 72],
    { form: '222', tempo: 0.5, press: 0.35, zone: 0.55, crease: 0.5, ride: 0.35, blurb: 'Zone defense in front of a brilliant goalie. Move the ball or eat the clock.' }, 'coast'),
  T('graniteford', 'Graniteford', 'Rams', 'GRF', 'Highland', '#7d8794', '#a4192b', '#ffffff', '#a4192b', 'ram', [75, 79, 83, 76, 80],
    { form: '222', tempo: 0.45, press: 0.9, zone: 0.0, crease: 0.4, ride: 0.7, blurb: 'Bull dodges and body checks. They will take a penalty to make a point.' }, 'campus'),
  T('hollis', 'Hollis Tech', 'Smiths', 'HOL', 'Highland', '#c8102e', '#1f2933', '#d6dde3', '#1f2933', 'anvil', [79, 75, 80, 75, 71],
    { form: '141', tempo: 0.5, press: 0.6, zone: 0.25, crease: 0.65, ride: 0.45, blurb: 'Engineered man-up unit. Stay out of the box.' }, 'campus'),
  T('northmoor', 'Northmoor', 'Moose', 'NMR', 'Highland', '#6b1f3a', '#cfe6f2', '#ffffff', '#cfe6f2', 'moose', [73, 77, 80, 79, 82],
    { form: '222', tempo: 0.3, press: 0.55, zone: 0.2, crease: 0.5, ride: 0.3, blurb: 'Built for February. Big bodies, ground balls, no hurry at all.' }, 'snow'),
  T('pembrook', 'Pembrook', 'Owls', 'PEM', 'Harbor', '#54318c', '#d9d9e6', '#ffffff', '#d9d9e6', 'owl', [86, 78, 75, 77, 73],
    { form: '231', tempo: 0.5, press: 0.45, zone: 0.2, crease: 0.55, ride: 0.4, blurb: 'The smartest attack around. One slide and the ball is already gone.' }, 'night'),
  T('redcliff', 'Redcliff', 'Bison', 'RED', 'Highland', '#ffffff', '#b3202a', '#2b2b2b', '#b3202a', 'bison', [85, 85, 83, 81, 81],
    { form: '231', tempo: 0.65, press: 0.65, zone: 0.05, crease: 0.45, ride: 0.6, blurb: 'Last year’s champions. No weak spot and they know it.' }, 'championship'),
  T('saltmarsh', 'Saltmarsh', 'Crabs', 'SMC', 'Harbor', '#1c3f94', '#ff5a3c', '#ffffff', '#ff5a3c', 'crab', [81, 80, 72, 73, 77],
    { form: '141', tempo: 0.85, press: 0.75, zone: 0.05, crease: 0.6, ride: 0.95, blurb: 'Ten-man ride, sidearm rips, zero fear. Goals at both ends.' }, 'coast'),
  T('thornbury', 'Thornbury', 'Hornets', 'THB', 'Harbor', '#f2c200', '#17171c', '#ffffff', '#17171c', 'hornet', [77, 82, 81, 79, 75],
    { form: '231', tempo: 0.8, press: 0.85, zone: 0.0, crease: 0.4, ride: 0.75, blurb: 'Quick-footed swarm. They throw more checks than anyone.' }, 'campus'),
];

const DODGES: DodgeKind[] = ['split', 'roll', 'face', 'bull'];
function makePerson(team: TeamDef, pos: Pos, idx: number, num: number, used: Set<string>, rng: RNG): Person {
  const base = pos === 'A' ? team.base.atk : pos === 'M' ? team.base.mid : pos === 'G' ? team.base.goal : pos === 'FO' ? team.base.fo : team.base.def;
  const lvl = 78 + (base - 78) * 1.6 + (idx === 0 ? 5 : idx === 1 ? 1 : idx >= 3 ? -6 : -3);
  const v = (d: number, spread = 5) => Math.round(clamp(lvl + d + rng.gauss() * spread, 38, 99));
  let name = '';
  do { name = rng.pick(FIRST) + ' ' + rng.pick(LAST); } while (used.has(name.split(' ')[1]));
  used.add(name.split(' ')[1]);
  const O = pos === 'A' ? 0 : pos === 'M' ? -3 : pos === 'FO' ? -12 : -26;
  const D = pos === 'D' ? 2 : pos === 'LSM' ? 0 : pos === 'M' ? -8 : pos === 'A' ? -20 : -12;
  const r: Ratings = {
    speed: v(pos === 'M' || pos === 'LSM' ? 3 : pos === 'G' ? -14 : 0), accel: v(0), agility: v(pos === 'A' ? 3 : pos === 'D' ? -4 : 0),
    strength: v(pos === 'D' ? 4 : pos === 'FO' ? 5 : -2, 7), shotPow: v(O + 1, 7), shotAcc: v(O, 6), pass: v(pos === 'A' ? 1 : pos === 'G' ? -4 : -4, 6),
    hands: v(pos === 'D' ? -8 : 0), check: v(D), defense: v(D), ground: v(pos === 'LSM' || pos === 'FO' ? 5 : -2),
    stamina: v(pos === 'M' ? 5 : 0), goalie: pos === 'G' ? v(0, 2) : 40, faceoff: pos === 'FO' ? v(0, 3) : 45, offhand: v(O - 8, 10),
  };
  const key: (keyof Ratings)[] = pos === 'G' ? ['goalie', 'goalie', 'goalie', 'pass'] : pos === 'D' || pos === 'LSM' ? ['defense', 'check', 'strength', 'speed']
    : pos === 'FO' ? ['faceoff', 'faceoff', 'ground', 'strength'] : ['shotAcc', 'shotPow', 'agility', 'speed', 'pass', 'hands'];
  const ovr = Math.round(key.reduce((s, k) => s + r[k], 0) / key.length);
  const dodge = team.id === 'graniteford' && rng.chance(0.5) ? 'bull' : rng.pick(DODGES);
  const shoot = clamp(0.5 + rng.gauss() * 0.25 + (pos === 'M' ? 0.1 : 0), 0, 1), feed = clamp(1 - shoot + rng.gauss() * 0.2, 0, 1);
  const style = (team.id === 'saltmarsh' ? rng.pick([1, 1, 0]) : rng.pick([0, 0, 0, 1, 1, 2])) as 0 | 1 | 2;
  const dodgeRate = clamp(0.5 + rng.gauss() * 0.3 + (idx === 0 ? 0.25 : 0), 0.05, 1);
  const bounce = clamp(rng.next() * 0.55, 0, 1);
  const tag = pos === 'G' ? (r.goalie > 84 ? 'Brick wall' : 'Shot stopper') : pos === 'FO' ? 'Faceoff specialist' : pos === 'LSM' ? 'Ground ball hound'
    : pos === 'D' ? (r.check > r.defense + 3 ? 'Takeaway artist' : r.strength > 88 ? 'Bruiser' : 'Lockdown') 
    : shoot > 0.68 && r.shotPow >= lvl ? 'Cannon' : feed > 0.66 ? 'Feeder' : dodgeRate > 0.75 ? (dodge === 'bull' ? 'Bull dodger' : dodge === 'roll' ? 'Roll artist' : dodge === 'face' ? 'Face dodger' : 'Ankle breaker') : r.hands > lvl + 4 ? 'Crease finisher' : 'Two-way';
  return {
    id: `${team.id}-${num}`, name, num, pos, year: YEARS[rng.int(0, 3)], r, ovr, hand: rng.chance(0.7) ? 1 : -1,
    height: 1.96 + rng.range(-0.08, 0.13) + (pos === 'D' ? 0.05 : 0), build: rng.range(-0.5, 0.6) + (pos === 'D' ? 0.35 : 0), skin: rng.int(0, 5),
    t: { shoot, feed, dodge, dodgeRate, style, bounce, aggr: clamp(team.style.press + rng.gauss() * 0.2, 0, 1), tag },
  };
}
for (const t of TEAMS) {
  const rng = new RNG(hash(t.id + '-roster-2')), used = new Set<string>();
  const nums = rng.shuffle(Array.from({ length: 49 }, (_, i) => i + 1));
  const add = (pos: Pos, n: number) => { for (let i = 0; i < n; i++) t.roster.push(makePerson(t, pos, i, pos === 'A' && i === 0 ? 22 : nums.filter(x => x !== 22)[t.roster.length], used, rng)); };
  add('A', 3); add('M', 6); add('D', 3); add('G', 1); add('LSM', 1); add('FO', 1);
}
export const teamById = (id: string) => TEAMS.find(t => t.id === id)!;
export const teamOvr = (t: TeamDef) => Math.round(78 + ((t.base.atk + t.base.mid + t.base.def + t.base.goal * 0.8 + t.base.fo * 0.3) / 4.1 - 78) * 1.6);
