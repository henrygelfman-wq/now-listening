// Clothing and boards: what you can pick, and the fabric textures (knits are drawn stitch by stitch).
import * as T from '../lib/three.module.min.js';
import { noise, clamp, rng } from './util.js';
import { lidTexture } from './anatomy.js';

export const TOPS = [
  { name: 'Grey hoodie', kind: 'hoodie', pat: 'blank', c: ['#918b82'] },
  { name: 'Plain black hoodie', kind: 'hoodie', pat: 'blank', c: ['#1c1d20'] },
  { name: 'Cream hoodie', kind: 'hoodie', pat: 'blank', c: ['#e2d3b4'] },
  { name: 'Navy crewneck', kind: 'crew', pat: 'blank', c: ['#273042'] },
  { name: 'Grey crewneck', kind: 'crew', pat: 'blank', c: ['#7b766e'] },
  { name: 'Forest crewneck', kind: 'crew', pat: 'blank', c: ['#38493a'] },
  { name: 'White long sleeve', kind: 'crew', pat: 'blank', c: ['#efe9dd'] },
  { name: 'Black shell', kind: 'shell', pat: 'blank', c: ['#202226'] },
  { name: 'Olive shell', kind: 'shell', pat: 'blank', c: ['#5b5f45'] },
  { name: 'Fjord knit', kind: 'knit', pat: 'nordic', c: ['#1d2f4a', '#efe8d8', '#c23b2a'] },
  { name: 'Rugby stripe', kind: 'knit', pat: 'stripe', c: ['#1f5a41', '#f2e9d2', '#e2912b'] },
  { name: 'Grandpa argyle', kind: 'knit', pat: 'argyle', c: ['#6d2437', '#d9b98a', '#2a3b4f'] },
  { name: 'Checkmate', kind: 'knit', pat: 'check', c: ['#15171a', '#ece7dc', '#ece7dc'] },
  { name: 'Peak sweater', kind: 'knit', pat: 'peak', c: ['#dfe3e4', '#2b5f9e', '#f0792b'] },
  { name: 'Cream cable', kind: 'knit', pat: 'cable', c: ['#e9dfc9', '#e9dfc9', '#e9dfc9'] },
  { name: 'Moss hoodie', kind: 'hoodie', pat: 'sun', c: ['#5d6a45', '#f0e4c4', '#e98a35'] },
  { name: 'Black hoodie', kind: 'hoodie', pat: 'bolt', c: ['#1a1b1d', '#e9e7e1', '#e9e7e1'] },
  { name: 'Lilac hoodie', kind: 'hoodie', pat: 'plain', c: ['#a594c4', '#a594c4', '#a594c4'] },
  { name: 'Rust puffer', kind: 'puffer', c: ['#c4491d', '#23272b', '#0e0f10'] },
  { name: 'Aurora knit', kind: 'knit', pat: 'peak', c: ['#14203a', '#37c9a0', '#b07cff'], lv: 3 },
  { name: 'Bumblebee', kind: 'knit', pat: 'stripe', c: ['#1b1b1d', '#f0b929', '#1b1b1d'], lv: 5 },
  { name: 'Candy check', kind: 'knit', pat: 'check', c: ['#f28fb1', '#fff1e4', '#fff1e4'], lv: 7 },
  { name: 'Gold puffer', kind: 'puffer', c: ['#d29a2a', '#1c1a16', '#0e0f10'], lv: 9 },
  { name: 'Moss wool', kind: 'knit', pat: 'nordic', c: ['#4a5a34', '#efe3c4', '#d98a35'], by: 'moss' },
  { name: 'Juno stripes', kind: 'knit', pat: 'stripe', c: ['#d8336b', '#fbeee2', '#2c2f6b'], by: 'juno' },
  { name: 'Tavi racer', kind: 'shell', pat: 'blank', c: ['#e8431f'], by: 'tavi' },
  { name: 'Okapi check', kind: 'knit', pat: 'check', c: ['#3b2417', '#e8c79a', '#e8c79a'], by: 'okapi' },
  { name: 'Fern sun hoodie', kind: 'hoodie', pat: 'sun', c: ['#1f4d3f', '#f4e6c0', '#f2a03d'], by: 'fern' },
  { name: 'Dutch argyle', kind: 'knit', pat: 'argyle', c: ['#16365c', '#ff7a2a', '#e9e2d0'], by: 'dutch' },
  { name: 'Tour gold', kind: 'shell', pat: 'blank', c: ['#d8a72c'], cup: 1 },
  { name: 'Champion check', kind: 'knit', pat: 'check', c: ['#d8a72c', '#14110a', '#14110a'], cup: 2 },
  { name: 'Black crewneck', kind: 'crew', pat: 'blank', c: ['#1d1e21'], basic: 1 },
  { name: 'White hoodie', kind: 'hoodie', pat: 'blank', c: ['#ece8df'], basic: 1 },
  { name: 'Navy hoodie', kind: 'hoodie', pat: 'blank', c: ['#26304a'], basic: 1 },
  { name: 'Brown hoodie', kind: 'hoodie', pat: 'blank', c: ['#6a4c36'], basic: 1 },
  { name: 'Forest hoodie', kind: 'hoodie', pat: 'blank', c: ['#2f4636'], basic: 1 },
  { name: 'Burgundy hoodie', kind: 'hoodie', pat: 'blank', c: ['#5c2530'], basic: 1 },
  { name: 'Light blue crewneck', kind: 'crew', pat: 'blank', c: ['#8fa9c2'], basic: 1 },
  { name: 'Sand crewneck', kind: 'crew', pat: 'blank', c: ['#c7b08a'], basic: 1 },
  { name: 'Burgundy crewneck', kind: 'crew', pat: 'blank', c: ['#5e2731'], basic: 1 },
  { name: 'Grey shell', kind: 'shell', pat: 'blank', c: ['#7d8288'], basic: 1 },
  { name: 'Navy shell', kind: 'shell', pat: 'blank', c: ['#222c44'], basic: 1 },
  { name: 'Sand shell', kind: 'shell', pat: 'blank', c: ['#bca57c'], basic: 1 },
  { name: 'White shell', kind: 'shell', pat: 'blank', c: ['#e8e7e2'], basic: 1 },
  { name: 'No shirt', kind: 'bare', pat: 'blank', c: ['#c08a6c'] },
];
export const PANTS = [
  { name: 'Plain black', pat: 'twill', c: ['#202124'] }, { name: 'Charcoal', pat: 'twill', c: ['#4c4945'] }, { name: 'Light grey', pat: 'twill', c: ['#b0a99d'] }, { name: 'Khaki', pat: 'twill', c: ['#a8946f'] },
  { name: 'Olive', pat: 'twill', c: ['#585b43'] }, { name: 'Navy', pat: 'twill', c: ['#2a303e'] }, { name: 'Light wash', pat: 'denim', c: ['#7590ab', '#a5bace'] }, { name: 'Black denim', pat: 'denim', c: ['#25272b', '#3f434a'] },
  { name: 'Washed denim', pat: 'denim', c: ['#38536f', '#6d8ba8'] }, { name: 'Sand cargo', pat: 'twill', c: ['#b39a6e', '#a48b60'] }, { name: 'Black XXL', pat: 'twill', c: ['#1d1e21', '#191a1c'] },
  { name: 'Woodland', pat: 'camo', c: ['#6d7049', '#3b3f2b', '#a2946a', '#23231d'] }, { name: 'Brown cord', pat: 'cord', c: ['#7a4f2e', '#5e3b21'] }, { name: 'Snow white', pat: 'twill', c: ['#e6e4de', '#d9d6cf'] }, { name: 'Tartan', pat: 'tartan', c: ['#8e2324', '#1c2a22', '#e2c35a'] },
  { name: 'Stone', pat: 'twill', c: ['#c9c1af'], basic: 1 }, { name: 'Brown', pat: 'twill', c: ['#5a4231'], basic: 1 }, { name: 'Forest', pat: 'twill', c: ['#2f4034'], basic: 1 }, { name: 'Slate', pat: 'twill', c: ['#59636e'], basic: 1 }, { name: 'Grey denim', pat: 'denim', c: ['#6b6f75', '#92979d'], basic: 1 }, { name: 'Raw denim', pat: 'denim', c: ['#1f2b40', '#34466a'], basic: 1 },
  { name: 'No pants', pat: 'none', c: ['#e9e0c8'], bones: 1 },
];
export const HEADS = [
  { name: 'Grey beanie', kind: 'beanie', c: '#8a857d' }, { name: 'Navy beanie', kind: 'beanie', c: '#24314c' }, { name: 'Cream beanie', kind: 'beanie', c: '#ddd3bd' }, { name: 'Olive beanie', kind: 'beanie', c: '#555a3f' }, { name: 'Black cap', kind: 'cap', c: '#1b1c1f' }, { name: 'Tan cap', kind: 'cap', c: '#a88d63' },
  { name: 'Slouch beanie', kind: 'beanie', c: '#d9772b' }, { name: 'Black beanie', kind: 'beanie', c: '#1b1c1f' }, { name: 'Pom beanie', kind: 'pom', c: '#b52f2f', c2: '#f0e8d8' }, { name: 'Cream pom', kind: 'pom', c: '#e6dcc6', c2: '#2a4a6b' }, { name: 'Gloss black park', kind: 'park', c: ['#17191c'] }, { name: 'Gloss white park', kind: 'park', c: ['#eeece6'] },
  { name: 'White beanie', kind: 'beanie', c: '#eae7df', basic: 1 }, { name: 'Brown beanie', kind: 'beanie', c: '#5d4433', basic: 1 }, { name: 'Forest beanie', kind: 'beanie', c: '#2f4636', basic: 1 }, { name: 'Navy cap', kind: 'cap', c: '#222c44', basic: 1 }, { name: 'White cap', kind: 'cap', c: '#e6e3da', basic: 1 }, { name: 'Olive cap', kind: 'cap', c: '#565b41', basic: 1 },
  { name: 'Nothing', kind: 'none', c: '#5a3b22', basic: 1 }, { name: 'Matte black park', kind: 'park', c: ['#1b1d20'], matte: 1, basic: 1 }, { name: 'Bone white park', kind: 'park', c: ['#e6e2d6'], matte: 1, basic: 1 }, { name: 'Slate park', kind: 'park', c: ['#56616b'], matte: 1, basic: 1 },
  { name: 'Racing stripe', kind: 'park', pat: 'stripe', c: ['#0a4f9e', '#f3efe4', '#ffd11a'] }, { name: 'Woodland park', kind: 'park', pat: 'camo', c: ['#6d7049', '#3b3f2b', '#a2946a'], matte: 1 }, { name: 'Hot rod', kind: 'park', pat: 'flame', c: ['#17181a', '#e2571e', '#ffc933'] },
  { name: 'Black skate', kind: 'skate', c: ['#17181a'], basic: 1 }, { name: 'Paint splat skate', kind: 'skate', pat: 'speck', c: ['#ece8dd', '#17181a', '#d8391e'] }, { name: 'Checker skate', kind: 'skate', pat: 'check', c: ['#17181a', '#ece8dd'] }, { name: 'Half and half skate', kind: 'skate', pat: 'split', c: ['#d9a22b', '#20344f'] },
  { name: 'Black visor', kind: 'visor', c: ['#1b1d20'], matte: 1, basic: 1 }, { name: 'White visor', kind: 'visor', pat: 'stripe', c: ['#eceae4', '#1b1d20', '#1b1d20'] }, { name: 'Forest visor', kind: 'visor', c: ['#2c4434'], matte: 1 },
  { name: 'Black full face', kind: 'full', c: ['#1a1c1f'], matte: 1, basic: 1 }, { name: 'Red full face', kind: 'full', pat: 'stripe', c: ['#b3261e', '#f3efe4', '#17181a'] }, { name: 'Splat full face', kind: 'full', pat: 'speck', c: ['#f0ece2', '#0a4f9e', '#ffd11a'] },
  { name: 'Brown bear', kind: 'bear', c: ['#6e4a2e'] }, { name: 'Polar bear', kind: 'bear', c: ['#efeae0'] }, { name: 'Black bucket', kind: 'bucket', c: ['#1d1e21'], basic: 1 }, { name: 'Sand bucket', kind: 'bucket', c: ['#b79f74'], basic: 1 }, { name: 'Checker bucket', kind: 'bucket', pat: 'check', c: ['#17181a', '#ece8dd'] },
];
export const LENSES = [{ name: 'Ember', c: '#ff7a2a' }, { name: 'Ice', c: '#5a9cff' }, { name: 'Mint', c: '#4fd0a8' }, { name: 'Rose', c: '#ff5a9d' }, { name: 'Gold', c: '#ffc933' }, { name: 'Smoke', c: '#77818c' }, { name: 'No goggles', c: 'none', bones: 1 }];
export const BODIES = [
  { name: 'Tan', skin: '#c08a6c' }, { name: 'Fair', skin: '#e3b798' }, { name: 'Brown', skin: '#8a5a3e' }, { name: 'Deep', skin: '#52342a' },
  { name: 'Skeleton', bone: '#dfcfa8' }, { name: 'Black bones', bone: '#34353a', rough: 0.35 }, { name: 'Glow bones', bone: '#9fe8b0', glow: '#2fd06a' }, { name: 'Gold bones', bone: '#e2ae42', metal: 1, rough: 0.28 },
  { name: 'Pumpkin head', look: 'pumpkin', bone: '#dfcfa8' }, { name: 'Zombie', look: 'zombie' }, { name: 'Alien', look: 'alien' }, { name: 'Robot', look: 'robot' }, { name: 'Yeti', look: 'yeti' }, { name: 'Snowman', look: 'snowman' }, { name: 'Lava', look: 'lava' }, { name: 'Ice', look: 'ice' },
];
const FACE = { // menu icons: skin, eye, then anything drawn on top
  pumpkin: ['#d9701a', 0, g => { g.fillStyle = '#5b6b34'; g.fillRect(63, 4, 13, 20); g.fillStyle = '#ffd84a'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(70 + s * 22, 44); g.lineTo(70 + s * 36, 66); g.lineTo(70 + s * 10, 66); g.fill(); } g.beginPath(); g.moveTo(30, 80); g.quadraticCurveTo(70, 100, 110, 80); g.quadraticCurveTo(70, 128, 30, 80); g.fill(); }],
  zombie: ['#7f9368', '#efe9c4', g => { g.fillStyle = '#25261e'; g.fillRect(30, 14, 80, 17); g.fillStyle = '#2a0d0b'; g.fillRect(48, 94, 44, 11); g.fillStyle = '#cfc59a'; for (let i = 0; i < 4; i++) g.fillRect(51 + i * 11, 94, 5, 5); }],
  alien: ['#9fb98a', 0, g => { g.fillStyle = '#08080b'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(70 + s * 23, 64, 20, 12, s * -0.55, 0, 7); g.fill(); } g.fillStyle = '#39472f'; g.fillRect(60, 100, 20, 3); }],
  robot: ['#dba21a', 0, g => { g.fillStyle = '#0c0f12'; g.fillRect(32, 42, 76, 36); g.fillStyle = '#53e6ee'; for (const s of [-1, 1]) { g.beginPath(); g.arc(70 + s * 18, 60, 9, 0, 7); g.fill(); } g.fillStyle = '#2a2d31'; for (let i = 0; i < 6; i++) g.fillRect(45 + i * 9, 92, 5, 14); }],
  yeti: ['#e4eaee', 0, g => { g.fillStyle = '#5f7f9a'; g.beginPath(); g.ellipse(70, 74, 32, 34, 0, 0, 7); g.fill(); g.fillStyle = '#f1d36a'; for (const s of [-1, 1]) { g.beginPath(); g.arc(70 + s * 14, 66, 6, 0, 7); g.fill(); } g.fillStyle = '#1d2731'; g.fillRect(52, 90, 36, 5); g.fillStyle = '#f3efdf'; g.fillRect(56, 84, 5, 9); g.fillRect(79, 84, 5, 9); g.fillStyle = '#7d6f58'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(70 + s * 26, 24); g.lineTo(70 + s * 50, 2); g.lineTo(70 + s * 42, 36); g.fill(); } }],
  snowman: ['#eef3f8', '#17181a', g => { g.fillStyle = '#e0701c'; g.beginPath(); g.moveTo(64, 68); g.lineTo(112, 80); g.lineTo(64, 82); g.fill(); g.fillStyle = '#b3261e'; g.fillRect(30, 110, 80, 16); }],
  lava: ['#231e1d', '#ffb028', g => { g.strokeStyle = '#ff6a12'; g.lineWidth = 5; g.beginPath(); g.moveTo(40, 26); g.lineTo(58, 40); g.lineTo(52, 54); g.moveTo(96, 22); g.lineTo(88, 40); g.lineTo(104, 50); g.moveTo(36, 90); g.lineTo(58, 98); g.lineTo(84, 92); g.lineTo(102, 102); g.stroke(); }],
  ice: ['#8fd0ee', '#1f6f9c', g => { g.fillStyle = '#d5f1fd'; g.beginPath(); for (const [x, y] of [[34, 34], [40, 8], [54, 24], [68, 0], [82, 24], [100, 8], [106, 34]]) g.lineTo(x, y); g.fill(); g.beginPath(); g.moveTo(30, 60); g.lineTo(56, 40); g.lineTo(48, 100); g.fill(); }],
};

// stats 1-5: speed, spin, pop, edge hold. len/wid scale the shape; tail 1 = swallowtail
export const BOARDS = [
  { name: 'Ember 156', type: 'All-mountain twin', st: [3, 3, 3, 3], len: 1, wid: 1, a: '#e8431f', b: '#15181c', c: '#f6efe3', pat: 0 },
  { name: 'Static 152', type: 'Park twin', st: [2, 5, 4, 2], len: 0.96, wid: 1, a: '#121212', b: '#f4f4f4', c: '#e3ff3b', pat: 3 },
  { name: 'Glacier 164', type: 'Freeride, fast', st: [5, 2, 3, 4], len: 1.07, wid: 0.98, nose: 1, a: '#0f6fb8', b: '#e9f3f7', c: '#0b2440', pat: 1 },
  { name: 'Koi 150', type: 'Powder swallowtail', st: [4, 3, 2, 4], len: 0.98, wid: 1.13, nose: 1, tail: 1, a: '#f6f1e8', b: '#d8391e', c: '#1b2733', pat: 4 },
  { name: 'Topo 158', type: 'Carver', st: [4, 2, 2, 5], len: 1.02, wid: 0.96, a: '#f1ede2', b: '#23372f', c: '#d6733a', pat: 2 },
  { name: 'Sundown 154', type: 'Big-air twin', st: [3, 4, 5, 2], len: 0.98, wid: 1, a: '#f3dcb0', b: '#d8512c', c: '#7d2a4a', pat: 5 },
  { name: 'Ska 149', type: 'Jib stick', st: [1, 5, 5, 2], len: 0.93, wid: 1.03, a: '#f2efe8', b: '#141414', c: '#d92b2b', pat: 6 },
  { name: 'Cedar 160', type: 'Retro surf shape', st: [4, 3, 3, 4], len: 1.03, wid: 1.07, nose: 1, tail: 1, a: '#b9824c', b: '#2a5f5a', c: '#f2e3c4', pat: 7 },
  { name: 'Borealis 157', type: 'Quick all-rounder', st: [4, 4, 3, 3], len: 1, wid: 1, a: '#0e1630', b: '#35d0a5', c: '#a77bff', pat: 1, lv: 2 },
  { name: 'Obsidian 153', type: 'Pro park twin', st: [3, 5, 4, 3], len: 0.97, wid: 1, a: '#0d0e10', b: '#3a3e45', c: '#ff4a1c', pat: 2, lv: 4 },
  { name: 'Blossom 155', type: 'Soft butter board', st: [3, 5, 5, 3], len: 0.98, wid: 1.02, a: '#f7c6d2', b: '#e0567e', c: '#fffaf2', pat: 4, lv: 6 },
  { name: 'Gold Rush 160', type: 'Does everything', st: [5, 4, 5, 4], len: 1.02, wid: 1, a: '#d9a22b', b: '#1a1712', c: '#fff3cf', pat: 0, lv: 8 },
  { name: 'Plain Black 154', type: 'Simple park twin', st: [3, 4, 3, 3], len: 0.98, wid: 1, a: '#17181b', b: '#25272b', c: '#8d9298', pat: 8, basic: 1 },
  { name: 'Plain White 155', type: 'Simple all-rounder', st: [3, 3, 4, 3], len: 0.99, wid: 1, a: '#eceae4', b: '#dcdad3', c: '#4a4f56', pat: 8, basic: 1 },
  { name: 'Plain Navy 158', type: 'Steady and quick', st: [4, 3, 2, 4], len: 1.01, wid: 1, a: '#1f2b45', b: '#2b3a5c', c: '#c9d3e4', pat: 8, basic: 1 },
  { name: 'Plain Olive 156', type: 'Simple freerider', st: [3, 2, 3, 5], len: 1, wid: 1.03, a: '#4f553c', b: '#3d422f', c: '#d8d2b8', pat: 8, basic: 1 },
  { name: 'Two Tone 152', type: 'Light and poppy', st: [2, 4, 5, 2], len: 0.96, wid: 1, a: '#d9d2c2', b: '#8a3b2c', c: '#8a3b2c', pat: 9, basic: 1 },
  { name: 'Podium 157', type: 'World Tour prize, quick everywhere', st: [5, 5, 4, 4], len: 1, wid: 1, a: '#f4f1e8', b: '#c4951f', c: '#14110a', pat: 5, cup: 1 },
  { name: 'Piste Red 172', type: 'All-mountain twin tips', st: [3, 3, 3, 3], ski: 1, len: 1.1, wid: 0.37, a: '#d92f22', b: '#f7f3ea', c: '#15181c', pat: 0 },
  { name: 'Plain Black 170', type: 'Simple park skis', st: [2, 4, 4, 3], ski: 1, len: 1.08, wid: 0.36, a: '#17181b', b: '#25272b', c: '#8d9298', pat: 8, basic: 1 },
  { name: 'Plain White 174', type: 'Simple all-rounder', st: [3, 3, 4, 3], ski: 1, len: 1.12, wid: 0.37, a: '#eceae4', b: '#dcdad3', c: '#4a4f56', pat: 8, basic: 1 },
  { name: 'Downhill 190', type: 'Race skis, very fast', st: [5, 2, 3, 4], ski: 1, len: 1.22, wid: 0.33, a: '#f2c414', b: '#14171b', c: '#c3261d', pat: 6 },
  { name: 'Deep End 182', type: 'Fat powder skis', st: [4, 3, 2, 4], ski: 1, len: 1.15, wid: 0.5, a: '#f1ede2', b: '#0f6fb8', c: '#0b2440', pat: 4 },
  { name: 'Confetti 168', type: 'Park and rail skis', st: [2, 5, 4, 2], ski: 1, len: 1.06, wid: 0.37, a: '#101114', b: '#f4f4f4', c: '#e3ff3b', pat: 3 },
  { name: 'Timberline 176', type: 'Wood-topped cruisers', st: [4, 2, 3, 4], ski: 1, len: 1.13, wid: 0.4, a: '#b9824c', b: '#2a5f5a', c: '#f2e3c4', pat: 7 },
  { name: 'Sunset 171', type: 'Big-air twin tips', st: [3, 4, 5, 2], ski: 1, len: 1.09, wid: 0.38, a: '#f3dcb0', b: '#d8512c', c: '#7d2a4a', pat: 5 },
  { name: 'Northern 178', type: 'Quick all-rounder', st: [4, 4, 3, 3], ski: 1, len: 1.13, wid: 0.38, a: '#0e1630', b: '#35d0a5', c: '#a77bff', pat: 1, lv: 3 },
  { name: 'Obsidian 172', type: 'Pro park skis', st: [3, 5, 4, 3], ski: 1, len: 1.1, wid: 0.37, a: '#0d0e10', b: '#3a3e45', c: '#ff4a1c', pat: 2, lv: 5 },
];

const tex = (c, rep) => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; return t; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16), f = v => Math.round(clamp(v * k, 0, 255)); return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`; };

// x: stitches from the centre, y: rows from the hem (0) to the collar (75)
const KNIT = {
  nordic(x, y, c) { const a = Math.abs(x), m = ((x % 12) + 12) % 12, d = Math.abs(m - 6); if (y < 6) return c[y % 2 ? 0 : 1];
    if (y > 44 && y < 64) { const r = y - 54, q = Math.abs(r); if (q === 9) return c[2]; if (q === 8 || q === 7) return (x & 1) ^ (r & 1) ? c[1] : c[0]; const s = Math.abs(((x % 16) + 16) % 16 - 8); return q + s === 6 || (q === s && q < 5) || (q === 0 && s < 6) || (s === 0 && q < 6) ? c[1] : c[0]; }
    if (y > 14 && y < 24) { const q = Math.abs(y - 19); return q === 4 ? c[2] : q + d === 3 || q + d === 1 ? c[1] : c[0]; } return y % 5 === 2 && ((x + (y % 10 === 2 ? 0 : 3)) % 6 + 6) % 6 === 0 ? c[1] : c[0]; },
  stripe(x, y, c) { const s = Math.floor(y / 9) % 3; return y < 5 || y > 70 ? c[1] : s === 0 ? c[0] : s === 1 ? c[1] : (y % 9 < 2 || y % 9 > 6 ? c[1] : c[2]); },
  argyle(x, y, c) { const m = Math.abs(((x % 20) + 20) % 20 - 10), n = Math.abs(((y % 28) + 28) % 28 - 14), v = m / 10 + n / 14; const l = Math.abs(((x + y * 20 / 28 + 10) % 20 + 20) % 20 - 10) < 0.6 || Math.abs(((x - y * 20 / 28 + 10) % 20 + 20) % 20 - 10) < 0.6; return y < 5 ? c[2] : l ? '#efe6d2' : v < 1 ? (Math.floor((x + 10) / 20) & 1 ? c[1] : c[2]) : c[0]; },
  check(x, y, c) { return y < 5 ? c[0] : (Math.floor(x / 7) + Math.floor(y / 7)) & 1 ? c[1] : c[0]; },
  peak(x, y, c) { const a = Math.abs(x); if (y < 5 || y > 69) return c[1]; const h = y - 26, r = 24 - Math.max(Math.abs(x + 4) * 1.15, 0), r2 = 16 - Math.abs(x - 11) * 1.1; if (h > 0 && h < Math.max(r, r2)) return h > Math.max(r, r2) - 6 + (x & 1) * 2 || Math.max(r, r2) < 6 ? '#ffffff' : c[1]; if ((x - 13) ** 2 + (h - 26) ** 2 < 28) return c[2]; if (h === 0 || h === -3) return c[1]; if (h === -6) return c[2]; return c[0]; },
  cable(x, y, c) { return c[0]; },
};
export function topTexture(t) {
  const [c, g] = canvas(1024, 1200), S = 16, W = 64, H = 75, R = rng(3), col = t.c;
  if (t.kind === 'knit') { for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = i - 32, y = H - 1 - j, base = KNIT[t.pat](x, y, col), px = i * S, py = j * S; let k = 0.9 + R() * 0.14; if (t.pat === 'cable') { const m = ((x % 16) + 16) % 16, w = Math.sin(y * 0.52) * 3.2; k *= Math.abs(m - 8 - w) < 1.8 || Math.abs(m - 8 + w) < 1.8 ? 1.12 : Math.abs(m - 8) < 5 ? 0.74 : m < 1 ? 0.7 : 0.94; } if (y < 6 || y > 70) k *= x & 1 ? 0.72 : 1.04;
      g.fillStyle = shade(base, k * 0.56); g.fillRect(px, py, S, S); g.lineCap = 'round'; g.lineWidth = 6.4; g.strokeStyle = shade(base, k * 1.04); g.beginPath(); g.moveTo(px + 3, py - 1); g.lineTo(px + 7.2, py + 13); g.moveTo(px + 13, py - 1); g.lineTo(px + 8.8, py + 13); g.stroke(); } }
  else if (t.kind !== 'puffer') { g.fillStyle = col[0]; g.fillRect(0, 0, 1024, 1200); const X = v => 512 + v * 1600, Y = v => 1200 - (v - 0.75) * 1600; g.strokeStyle = shade(col[0], 0.62); g.lineWidth = 5; // kangaroo pocket
    if (t.kind === 'hoodie' && t.pat !== 'blank') { g.beginPath(); g.moveTo(X(-0.15), Y(0.87)); g.lineTo(X(-0.15), Y(0.94)); g.lineTo(X(-0.09), Y(1.03)); g.lineTo(X(0.09), Y(1.03)); g.lineTo(X(0.15), Y(0.94)); g.lineTo(X(0.15), Y(0.87)); g.stroke(); }
    if (t.pat === 'sun') { for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? col[1] : col[2]; g.beginPath(); g.arc(X(0), Y(1.17), 150 - i * 30, Math.PI, 0); g.fill(); } g.fillStyle = col[1]; for (let i = 0; i < 3; i++) g.fillRect(X(0) - 150 + i * 22, Y(1.16) + i * 17, 300 - i * 44, 8); }
    if (t.pat === 'bolt') { g.fillStyle = col[1]; g.beginPath(); for (const [x, y] of [[0.02, 1.34], [-0.065, 1.2], [-0.005, 1.2], [-0.03, 1.08], [0.07, 1.235], [0.008, 1.235]]) g.lineTo(X(x), Y(y)); g.fill(); g.strokeStyle = col[1]; g.lineWidth = 7; g.beginPath(); g.arc(X(0), Y(1.21), 205, 0, 7); g.stroke(); }
    g.strokeStyle = '#f3efe4'; g.lineWidth = 9; if (t.kind === 'hoodie' && t.pat !== 'blank') for (const s of [-1, 1]) { g.beginPath(); g.moveTo(X(s * 0.035), Y(1.46)); g.lineTo(X(s * 0.045), Y(1.27)); g.stroke(); } for (let y = 1118; y < 1200; y += 1) if (y > 1120) for (let x = 0; x < 1024; x += 14) { g.fillStyle = 'rgba(0,0,0,.035)'; g.fillRect(x, y, 7, 1); }
    for (let i = 0; i < 16000; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},.07)`; g.fillRect(R() * 1024, R() * 1200, 3, 3); } }
  else { g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 1200); }
  return tex(c);
}
export function pantsTexture(p) { // 0.6 m square, repeats
  const n = 512, [c, g] = canvas(n, n), im = g.createImageData(n, n), P = p.c.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let a = P[0], k = 0.94 + 0.06 * (((x + y) >> 1) & 1); const f = (s, q, o = 0) => noise(x / n * q, y / n * q, s, q) + 0.5 * noise(x / n * q * 2, y / n * q * 2, s + 1, q * 2) + o;
    if (p.pat === 'denim') { const t = clamp(0.5 + 0.55 * f(3, 4)); a = P[0].map((v, i) => v + (P[1][i] - v) * t); k = 0.86 + 0.16 * (((x + y * 2) % 5) / 4) + 0.05 * noise(x / n * 128, y / n * 32, 5, 32); }
    if (p.pat === 'camo') { a = f(1, 5) > 0.35 ? P[1] : f(9, 5) > 0.4 ? P[2] : f(15, 7) > 0.55 ? P[3] : P[0]; }
    if (p.pat === 'cord') { k = 0.62 + 0.42 * Math.pow(Math.abs(Math.sin(x / n * Math.PI * 64)), 0.7); }
    if (p.pat === 'tartan') { const s = v => { v = (v % 128) / 128; return v < 0.36 ? 1 : v > 0.44 && v < 0.48 ? 2 : v > 0.64 && v < 0.7 ? 1 : 0; }, u = s(x), w = s(y); a = ((x + y) >> 2) & 1 ? P[u] : P[w]; }
    const i = (y * n + x) * 4; for (let j = 0; j < 3; j++) im.data[i + j] = a[j] * k; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); return tex(c, true);
}
export function swatch(kind, o) { // small preview for the menu
  const t = kind === 'top' ? (o.kind === 'puffer' || o.kind === 'bare' ? null : topTexture(o)) : kind === 'pants' && o.pat !== 'none' ? pantsTexture(o) : null, [c, g] = canvas(140, 140);
  if (o.look) { const [sk, ey, more] = FACE[o.look]; g.fillStyle = sk; g.beginPath(); o.look === 'robot' ? g.roundRect(22, 20, 96, 96, 18) : g.ellipse(70, 68, o.look === 'pumpkin' || o.look === 'yeti' ? 55 : 45, 52, 0, 0, 7); g.fill(); if (ey) { g.fillStyle = ey; for (const s of [-1, 1]) { g.beginPath(); g.arc(70 + s * 18, 58, 9, 0, 7); g.fill(); } } more(g); return c; }
  if (kind === 'body') { const f = o.bone || o.skin; g.fillStyle = f; if (o.bone) { g.beginPath(); g.ellipse(70, 58, 45, 44, 0, 0, 7); g.fill(); g.beginPath(); g.roundRect(43, 78, 54, 38, 9); g.fill(); g.fillStyle = f === '#34353a' ? '#0c0c0e' : '#1c1712'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(70 + s * 19, 63, 12.5, 12, s * 0.2, 0, 7); g.fill(); } g.beginPath(); g.moveTo(70, 76); g.lineTo(77, 90); g.lineTo(63, 90); g.fill(); g.fillRect(46, 101, 48, 3); for (let i = 0; i < 6; i++) g.fillRect(49 + i * 8, 95, 2, 15); } else { g.beginPath(); g.ellipse(70, 60, 33, 42, 0, 0, 7); g.fill(); g.fillRect(56, 90, 28, 26); g.beginPath(); g.ellipse(70, 134, 56, 26, 0, Math.PI, 0); g.fill(); g.fillStyle = '#5a3b22'; g.beginPath(); g.ellipse(70, 47, 36, 34, 0, Math.PI, 0); g.fill(); } return c; }
  if (o.kind === 'bare' || o.pat === 'none' || o.c === 'none' || o.kind === 'none') { g.strokeStyle = '#8b9196'; g.lineWidth = 7; g.beginPath(); g.arc(70, 70, 40, 0, 7); g.moveTo(42, 98); g.lineTo(98, 42); g.stroke(); return c; }
  if (kind === 'head' && Array.isArray(o.c)) { const m = lidTexture(o), k = o.kind, cv = m.image; g.save(); g.beginPath(); if (k === 'bucket') { g.moveTo(40, 38); g.quadraticCurveTo(70, 26, 100, 38); g.lineTo(108, 78); g.lineTo(130, 104); g.quadraticCurveTo(70, 122, 10, 104); g.lineTo(32, 78); } else { if (k === 'bear') { g.arc(34, 34, 17, 0, 7); g.moveTo(106, 34); g.arc(106, 34, 17, 0, 7); } g.moveTo(16, 84); g.bezierCurveTo(10, 14, 130, 6, 128, 74); g.lineTo(k === 'skate' ? 128 : 134, 80); g.lineTo(76, 82); if (k === 'full') { g.lineTo(76, 104); g.lineTo(132, 100); g.lineTo(126, 128); g.lineTo(44, 128); g.quadraticCurveTo(18, 118, 16, 84); } else { g.lineTo(62, 96); g.lineTo(26, 112); } } g.clip(); g.drawImage(cv, 0, 80, 512, 432, 4, 8, 134, 124); if (k === 'bucket') { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, 76, 140, 5); } g.restore(); if (k !== 'bucket' && k !== 'full') { g.fillStyle = '#26282b'; g.beginPath(); g.ellipse(50, 106, 17, 20, 0.15, 0, 7); g.fill(); } if (k === 'visor') { g.fillStyle = '#5d6b78'; g.beginPath(); g.moveTo(70, 72); g.lineTo(131, 68); g.quadraticCurveTo(136, 100, 120, 114); g.quadraticCurveTo(92, 116, 74, 100); g.fill(); } m.dispose(); return c; }
  if (kind === 'top') { g.beginPath(); for (const [x, y] of [[48, 10], [92, 10], [132, 40], [116, 74], [104, 62], [104, 132], [36, 132], [36, 62], [24, 74], [8, 40]]) g.lineTo(x, y); g.clip(); if (t) { g.drawImage(t.image, 130, 0, 764, 1200, 6, -14, 128, 156); } else { for (let i = 0; i < 9; i++) { g.fillStyle = i < 3 ? o.c[1] : o.c[0]; g.fillRect(0, 10 + i * 14, 140, 13); } } }
  else if (kind === 'pants') { g.beginPath(); for (const [x, y] of [[40, 6], [100, 6], [124, 134], [76, 134], [70, 54], [64, 134], [16, 134]]) g.lineTo(x, y); g.clip(); g.drawImage(t.image, 0, 0, 140, 140); }
  else if (kind === 'head' && o.kind === 'cap') { g.fillStyle = o.c; g.beginPath(); g.ellipse(76, 84, 46, 50, 0, Math.PI, 0); g.fill(); g.fillStyle = shade(o.c, 0.75); g.beginPath(); g.ellipse(34, 86, 32, 9, -0.12, 0, 7); g.fill(); }
  else if (kind === 'head') { g.fillStyle = o.c; g.beginPath(); g.ellipse(70, 84, 46, 58, 0, Math.PI, 0); g.fill(); g.fillStyle = o.c2 || shade(o.c, 0.8); g.fillRect(20, 78, 100, 26); if (o.kind === 'pom') { g.fillStyle = o.c2; g.beginPath(); g.arc(70, 24, 19, 0, 7); g.fill(); } }
  else { const q = g.createLinearGradient(0, 40, 140, 100); q.addColorStop(0, o.c); q.addColorStop(0.5, shade(o.c, 1.35)); q.addColorStop(1, shade(o.c, 0.45)); g.fillStyle = '#15171a'; g.beginPath(); g.roundRect ? g.roundRect(8, 38, 124, 66, 30) : g.rect(8, 38, 124, 66); g.fill(); g.fillStyle = q; g.beginPath(); g.roundRect ? g.roundRect(17, 46, 106, 50, 23) : g.rect(17, 46, 106, 50); g.fill(); }
  t?.dispose(); return c;
}
