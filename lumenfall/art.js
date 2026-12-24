// Every texture and icon is painted here, pixel by pixel, at load. No image files.
function makeArt(D) {
  const S = 16, tiles = {};
  let r0 = 7; const R = () => (r0 = (r0 * 16807) % 2147483647) / 2147483647;
  const mk = (name, f) => {
    r0 = 7; for (const c of name) r0 = (r0 * 31 + c.charCodeAt(0)) % 2147483646 + 1;
    const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true });
    const g = {
      p: (a, b, col) => { if (a < 0 || b < 0 || a > 15 || b > 15) return; x.fillStyle = col; x.clearRect(a | 0, b | 0, 1, 1); x.fillRect(a | 0, b | 0, 1, 1); },
      r: (a, b, w, h, col) => { for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) g.p(a + i, b + j, col); },
      // clumped dabs give a hand-painted grain
      dab: (base, cols, n) => { g.r(0, 0, 16, 16, base); for (let i = 0; i < n; i++) { const a = R() * 16 | 0, b = R() * 16 | 0, w = 1 + R() * 3 | 0, col = cols[R() * cols.length | 0]; for (let k = 0; k < w; k++) g.p((a + k) % 16, b, col); } },
      l: (x0, y0, x1, y1, col, w = 1) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1; for (let i = 0; i <= n; i++) g.r(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), w, w, col); },
      c: (cx, cy, r, col) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) if ((i - cx) ** 2 + (j - cy) ** 2 <= r * r) g.p(i, j, col); }
    };
    f(g); return c;
  };
  const t = (n, f) => tiles[n] = mk(n, f);
  const soil = g => { g.dab('#5b3350', ['#6b3e5b', '#4c2944', '#7a4a63', '#532e4a'], 60); for (let i = 0; i < 4; i++) { const a = R() * 14 | 0, b = R() * 14 | 0; g.r(a, b, 2, 1, '#9a6a77'); g.p(a, b + 1, '#3f2139'); } };
  const turf = (g, b, c) => { g.dab(b, c, 70); };
  const fringe = (g, cols) => { soil(g); for (let x = 0; x < 16; x++) { const h = 3 + ((x * 5) % 7 < 3 ? 2 : 0) + (x % 4 === 1 ? 1 : 0); for (let y = 0; y < h; y++) g.p(x, y, cols[y === h - 1 ? 2 : (x + y) % 3 ? 0 : 1]); } };
  t('soil', soil);
  t('turf', g => { turf(g, '#2fae9b', ['#3cc2a8', '#279a8d', '#57d3b0', '#238a85']); for (let i = 0; i < 7; i++) { const a = R() * 15 | 0, b = 1 + R() * 14 | 0; g.p(a, b, '#8bebc0'); g.p(a + 1, b - 1, '#8bebc0'); } });
  t('turfside', g => fringe(g, ['#2fae9b', '#57d3b0', '#1f7f7c']));
  t('snow', g => turf(g, '#e6e2fa', ['#f7f4ff', '#d3cdf0', '#eee9ff', '#c5c0ea']));
  t('snowside', g => fringe(g, ['#e6e2fa', '#ffffff', '#b5aee0']));
  t('peat', g => { turf(g, '#5c4a7c', ['#6b5890', '#4d3d6b', '#7c69a4', '#8f5f9a']); for (let i = 0; i < 6; i++) g.p(R() * 16 | 0, R() * 16 | 0, '#d9f06a'); });
  t('peatside', g => fringe(g, ['#5c4a7c', '#7c69a4', '#3d2f58']));
  t('sand', g => { g.dab('#f3bd95', ['#f9cda9', '#e9ad86', '#f6c49d'], 46); for (let y = 2; y < 16; y += 5) for (let x = 0; x < 16; x++) if ((x + y) % 8 < 6) g.p(x, y + (Math.sin((x + y) / 2.5) > 0 ? 1 : 0), '#dd9d7c'); });
  t('sandstone', g => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) g.p(x, y, ['#e9ad86', '#e2a07b', '#f3bd95', '#cf8a6d'][((y + (Math.sin(x / 3) > .3 ? 1 : 0)) >> 1) % 4]); });
  const slate = g => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const k = (x + y * 2 + (R() < .2 ? 1 : 0)) & 15; g.p(x, y, k < 1 ? '#4d4f7d' : k < 7 ? '#6d70a0' : k < 9 ? '#8488b8' : '#626695'); } for (let i = 0; i < 5; i++) { const a = R() * 13 | 0; g.r(a, R() * 16 | 0, 3, 1, '#565985'); } };
  t('slate', slate);
  t('rubble', g => { g.r(0, 0, 16, 16, '#41426c'); for (const [x, y, w, h] of [[0, 0, 5, 4], [6, 0, 6, 5], [13, 1, 3, 4], [1, 5, 4, 5], [6, 6, 4, 4], [11, 6, 5, 5], [0, 11, 6, 4], [7, 11, 4, 5], [12, 12, 4, 3]]) { g.r(x, y, w, h, '#6d70a0'); g.r(x, y, w, 1, '#8f93c2'); g.r(x, y + h - 1, w, 1, '#575a88'); g.p(x, y, '#6d70a0'); } });
  t('slatebrick', g => { g.r(0, 0, 16, 16, '#41426c'); for (let r = 0; r < 4; r++) for (let k = -1; k < 3; k++) { const x = k * 8 + (r & 1 ? 4 : 0); g.r(x, r * 4, 7, 3, k & 1 ? '#7478a8' : '#6a6d9c'); g.r(x, r * 4, 7, 1, '#8d91c0'); } });
  t('keel', g => g.dab('#1c1530', ['#2d2347', '#120c22', '#3c2f5c'], 60));
  const ore = (a, b, c) => g => { slate(g); for (const [x, y] of [[2, 2], [10, 1], [6, 6], [12, 8], [2, 10], [8, 12]]) { g.p(x + 1, y, b); g.r(x, y + 1, 3, 1, a); g.p(x, y + 1, c); g.p(x + 1, y + 2, a); } };
  t('orechar', ore('#1c1526', '#3d3150', '#120c1a')); t('orecopper', ore('#ef7b45', '#ffc08a', '#b9482f')); t('orestar', ore('#7af0ff', '#ffffff', '#3aa7e0'));
  const log = (a, b, c, d) => g => { for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) g.p(x, y, [a, b, a, c][(x + (y % 8 > 5 && x % 3 === 0 ? 1 : 0)) % 4]); for (let y = 3; y < 16; y += 6) g.r((y * 5) % 11, y, 4, 1, d); };
  const top = (a, b, c) => g => { g.r(0, 0, 16, 16, c); g.r(1, 1, 14, 14, a); for (let k = 3; k < 8; k += 2) { g.r(k, k, 16 - 2 * k, 16 - 2 * k, b); g.r(k + 1, k + 1, 14 - 2 * k, 14 - 2 * k, a); } };
  t('log', log('#efdcc8', '#dfc6b2', '#c7a698', '#8a5a62')); t('logtop', top('#f0b79a', '#d98c7a', '#dfc6b2'));
  t('flog', log('#4b5f92', '#3f5082', '#5d73a8', '#a9c6ee')); t('flogtop', top('#9fb6de', '#7089bd', '#3f5082'));
  const leaf = (a, b, c, d) => g => { g.dab(a, [b, c, a], 60); for (let i = 0; i < 9; i++) { const x = R() * 15 | 0, y = R() * 15 | 0; g.r(x, y, 2, 1, d); g.p(x, y + 1, b); } for (let i = 0; i < 22; i++) { const x = R() * 16 | 0, y = R() * 16 | 0; g.p(x, y, 'rgba(0,0,0,0)'); } };
  t('leaves', leaf('#ee6a6f', '#d44d66', '#b83a5e', '#ffa08a')); t('fleaves', leaf('#5aa5d8', '#3f86c4', '#2f6aa8', '#bfe8ff'));
  t('planks', g => { for (let r = 0; r < 4; r++) { g.r(0, r * 4, 16, 4, r & 1 ? '#e2a183' : '#eaac8c'); g.r(0, r * 4 + 3, 16, 1, '#a8665c'); for (let i = 0; i < 3; i++) g.r(R() * 12 | 0, r * 4 + (R() * 3 | 0), 4, 1, '#d18f76'); g.r((r * 7 + 3) % 16, r * 4, 1, 3, '#a8665c'); } });
  t('glass', g => { for (let i = 0; i < 16; i++) { g.p(i, 0, '#d6fbff'); g.p(i, 15, '#8fd0e0'); g.p(0, i, '#d6fbff'); g.p(15, i, '#8fd0e0'); } g.l(3, 7, 7, 3, '#f2ffff'); g.l(4, 9, 9, 4, '#f2ffff'); });
  t('water', g => { g.dab('#1f9c93', ['#2bb0a2', '#178a88', '#43c5b0'], 40); g.r(3, 4, 5, 1, '#8af0d2'); g.r(10, 11, 4, 1, '#8af0d2'); });
  t('amber', g => { g.dab('#ff9b21', ['#ffb63b', '#f47a12', '#ffd765', '#e55f12'], 70); g.r(3, 5, 6, 2, '#fff0a0'); g.r(9, 11, 5, 1, '#fff0a0'); });
  t('glimmer', g => { const s = (x, y, h, a, b) => { for (let k = 0; k < h; k++) { const w = k < 2 ? 1 : 3; g.r(x - (w >> 1), y - h + 1 + k, w, 1, a); g.p(x + (w >> 1), y - h + 1 + k, b); } }; s(4, 15, 7, '#d6a8ff', '#9a5df0'); s(8, 15, 12, '#f0dcff', '#b07cff'); s(12, 15, 6, '#d6a8ff', '#9a5df0'); });
  t('benchtop', g => { g.r(0, 0, 16, 16, '#a8665c'); g.r(1, 1, 14, 14, '#f0bd9c'); g.l(4, 12, 12, 4, '#2fae9b'); g.r(3, 3, 5, 1, '#8d91c0'); g.r(3, 3, 1, 4, '#8d91c0'); g.r(10, 10, 3, 3, '#ee6a6f'); });
  t('benchside', g => { g.r(0, 0, 16, 16, '#d18f76'); g.r(0, 0, 16, 3, '#f0bd9c'); g.r(0, 3, 16, 1, '#8a5a62'); g.r(0, 4, 3, 12, '#b9776a'); g.r(13, 4, 3, 12, '#b9776a'); g.r(5, 6, 1, 7, '#7a4a63'); g.r(4, 6, 3, 2, '#8d91c0'); g.r(9, 6, 2, 6, '#8d91c0'); });
  t('kiln', g => { g.r(0, 0, 16, 16, '#6a6d9c'); g.r(0, 0, 16, 1, '#8d91c0'); for (let y = 4; y < 14; y++) { const w = Math.min(5, 2 + (y - 4)); g.r(8 - w, y, w * 2, 1, '#2a1838'); } g.r(5, 10, 6, 4, '#f47a12'); g.r(6, 8, 2, 3, '#ffb63b'); g.r(9, 9, 1, 2, '#ffb63b'); g.r(7, 11, 2, 3, '#fff0a0'); });
  t('trunktop', g => { g.r(0, 0, 16, 16, '#7a3f6b'); g.r(1, 1, 14, 14, '#98527f'); g.r(4, 0, 2, 16, '#ffc65c'); g.r(10, 0, 2, 16, '#ffc65c'); });
  t('trunk', g => { g.r(0, 0, 16, 16, '#7a3f6b'); g.r(1, 1, 14, 14, '#98527f'); g.r(0, 6, 16, 1, '#4c2944'); g.r(4, 0, 2, 16, '#ffc65c'); g.r(10, 0, 2, 16, '#ffc65c'); g.c(7.5, 7.5, 2, '#2fae9b'); });
  const cloth = (a, b, c) => g => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) g.p(x, y, (x + y) % 4 === 0 ? b : (x - y + 16) % 4 === 0 ? c : a); };
  t('cloth', cloth('#f4ebe6', '#ffffff', '#dccfd6')); t('clothred', cloth('#ee6a6f', '#ff8b85', '#d44d66')); t('clothblue', cloth('#4f56b8', '#6a72d6', '#3e449a')); t('clothyel', cloth('#ffc65c', '#ffda85', '#eda93c'));
  t('bedroll', g => { cloth('#ee6a6f', '#ff8b85', '#d44d66')(g); g.r(0, 0, 16, 5, '#f4ebe6'); g.r(2, 1, 12, 3, '#ffffff'); g.r(0, 9, 16, 1, '#ffc65c'); });
  t('post', g => { g.r(0, 0, 16, 16, '#7a4a63'); g.r(6, 5, 4, 5, '#ffd765'); g.r(7, 5, 2, 3, '#fff8d0'); g.r(6, 10, 1, 6, '#9a6a77'); }); t('posttop', g => g.r(0, 0, 16, 16, '#ffe9a0'));
  t('lamp', g => { g.r(0, 0, 16, 16, '#7a4a63'); g.r(1, 1, 14, 14, '#ffd9f2'); g.r(3, 3, 10, 10, '#fff4ff'); g.r(7, 0, 2, 16, '#c99be8'); g.r(0, 7, 16, 2, '#c99be8'); });
  t('ladder', g => { for (const x of [2, 12]) { g.r(x, 0, 2, 16, '#d18f76'); g.r(x, 0, 1, 16, '#f0bd9c'); } for (let y = 1; y < 16; y += 5) { g.r(1, y, 14, 2, '#eaac8c'); g.r(1, y + 1, 14, 1, '#a8665c'); } });
  t('door', g => { g.r(0, 0, 16, 16, '#98527f'); g.r(0, 0, 1, 16, '#7a3f6b'); g.r(15, 0, 1, 16, '#7a3f6b'); g.r(5, 0, 1, 16, '#7a3f6b'); g.r(10, 0, 1, 16, '#7a3f6b'); g.r(0, 2, 16, 2, '#ffc65c'); g.r(12, 8, 2, 2, '#ffc65c'); });
  t('flower', g => { g.l(8, 15, 8, 6, '#238a85'); g.l(8, 6, 5, 4, '#238a85'); g.l(8, 9, 11, 7, '#238a85'); g.r(3, 4, 4, 4, '#ffc65c'); g.r(4, 8, 2, 1, '#fff0a0'); g.r(10, 7, 4, 3, '#ff8b85'); g.r(11, 10, 2, 1, '#fff0a0'); });
  t('fern', g => { for (const [x, y, k] of [[4, 5, -1], [8, 2, 1], [11, 6, 1]]) { g.l(8, 15, x, y, '#279a8d'); g.p(x + k, y, '#57d3b0'); g.p(x + 2 * k, y + 1, '#57d3b0'); g.p(x + k, y + 2, '#57d3b0'); } });
  t('crop0', g => { for (const x of [3, 8, 13]) { g.r(x, 12, 1, 4, '#57d3b0'); g.p(x + 1, 12, '#8bebc0'); } });
  t('crop1', g => { for (const x of [3, 8, 13]) { g.r(x, 7, 1, 9, '#279a8d'); g.r(x - 1, 8, 1, 2, '#57d3b0'); g.r(x + 1, 11, 1, 2, '#57d3b0'); } });
  t('crop2', g => { for (const x of [3, 8, 13]) { g.r(x, 6, 1, 10, '#279a8d'); g.r(x - 2, 3, 4, 4, '#ff9b21'); g.r(x - 1, 2, 2, 3, '#ffd765'); g.p(x + 1, 10, '#57d3b0'); } });
  t('sapling', g => { g.l(8, 15, 8, 8, '#dfc6b2'); g.r(4, 7, 9, 2, '#ee6a6f'); g.r(6, 5, 5, 2, '#ffa08a'); });
  t('spine', g => { for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) g.p(x, y, x % 5 === 0 ? '#ffd4e4' : x % 5 < 3 ? '#e58bb4' : '#c96c9d'); for (let y = 2; y < 16; y += 5) for (let x = 2; x < 16; x += 5) g.p(x, y, '#fff'); }); t('spinetop', top('#e58bb4', '#ffd4e4', '#c96c9d'));
  t('cap', g => { g.dab('#d7ec5b', ['#e8f782', '#bfd644', '#c9e04e'], 50); for (const [x, y] of [[3, 3], [11, 6], [5, 11]]) g.c(x, y, 1.6, '#fbffd0'); }); t('gills', g => { for (let x = 0; x < 16; x++) g.r(x, 0, 1, 16, x & 1 ? '#fbffd0' : '#c0b36a'); });
  t('stem', log('#e8dff2', '#d6c9e6', '#c2b2d8', '#a593c2')); t('stemtop', top('#e8dff2', '#c2b2d8', '#a593c2'));
  const ruin = g => { g.r(0, 0, 16, 16, '#7d5f55'); const f = ['#cdb39a', '#c2a68e', '#d8c0a8']; for (const [x, y, w, h, k] of [[0, 0, 9, 7, 0], [10, 0, 6, 7, 1], [0, 8, 5, 7, 2], [6, 8, 10, 7, 0]]) { g.r(x, y, w, h, f[k]); g.r(x, y, w, 1, '#ead6c0'); } for (let i = 0; i < 6; i++) g.r(R() * 14 | 0, R() * 16 | 0, 2, 1, '#a88c78'); };
  t('ruin', ruin); t('carved', g => { ruin(g); g.r(2, 2, 12, 12, '#a88c78'); g.r(3, 3, 10, 1, '#ffc65c'); g.r(3, 12, 10, 1, '#ffc65c'); g.r(7, 5, 2, 6, '#ffe9a0'); g.r(5, 7, 6, 2, '#ffe9a0'); });
  const seal = (a, b, c) => g => { g.dab(a, [b, a], 40); for (let i = 0; i < 16; i++) { g.p(i, 0, c); g.p(0, i, c); g.p(i, 15, c); g.p(15, i, c); } g.l(3, 8, 8, 3, c); g.l(8, 3, 12, 8, c); g.l(12, 8, 8, 12, c); g.l(8, 12, 3, 8, c); g.r(7, 7, 2, 2, '#fff'); };
  t('seal2', seal('#1f7f7c', '#279a8d', '#8bebc0')); t('seal3', seal('#4a6cb8', '#5a80cc', '#d6f0ff')); t('seal4', seal('#4a1f4c', '#5e2a5c', '#ff9b21'));
  const emb = (a, b) => g => { ruin(g); g.c(7.5, 7.5, 6, a); g.c(7.5, 7.5, 4, b); g.c(7.5, 7.5, 2, '#ffffff'); };
  t('ember1', emb('#2fae9b', '#b8ffd0')); t('ember2', emb('#5aa5d8', '#d6f0ff')); t('ember3', emb('#f47a12', '#ffd765')); t('socket', g => { ruin(g); g.c(7.5, 7.5, 6, '#7d5f55'); g.c(7.5, 7.5, 4.5, '#2a1838'); });
  t('rift', g => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) g.p(x, y, ['#ff8b85', '#ffc65c', '#ffe9a0', '#d44d66', '#98527f'][Math.floor((Math.sin(x / 2.5 + y / 4) + Math.sin(y / 2.2 - x / 5) + 2) * 1.24)]); });
  t('brazside', g => { ruin(g); g.r(0, 0, 16, 4, '#b9482f'); g.r(0, 0, 16, 1, '#ef7b45'); g.r(0, 3, 16, 1, '#7a2f2a'); }); t('brazoff', g => { g.r(0, 0, 16, 16, '#b9482f'); g.r(2, 2, 12, 12, '#2a1838'); g.r(4, 6, 8, 2, '#5b3350'); }); t('brazon', g => { g.r(0, 0, 16, 16, '#b9482f'); g.r(2, 2, 12, 12, '#ff9b21'); g.r(4, 4, 8, 8, '#ffd765'); g.r(6, 6, 4, 4, '#fff'); });
  t('satchel', g => { g.r(0, 0, 16, 16, '#c98a4b'); g.r(0, 0, 16, 5, '#e0a565'); g.r(6, 4, 4, 4, '#ffd765'); });
  t('eclipse', g => { g.dab('#33224f', ['#3f2c60', '#281a40', '#4c3674'], 60); g.l(2, 13, 7, 9, '#7a4fb0'); g.l(10, 5, 14, 2, '#7a4fb0'); });
  t('white', g => g.r(0, 0, 16, 16, '#fff')); t('flame', g => g.r(0, 0, 16, 16, '#ffd765')); t('skin', g => { g.dab('#3b7f8c', ['#478f9b', '#306f7e'], 30); g.r(0, 0, 16, 4, '#ffc65c'); });
  for (let k = 0; k < 4; k++) t('crack' + k, g => { r0 = 99; for (let i = 0; i < 3 + k * 4; i++) { let x = 8, y = 8; const a = R() * 6.28; for (let s = 0; s < 3 + k * 2; s++) { g.p(x, y, '#1c1026'); x += Math.cos(a + R() - .5); y += Math.sin(a + R() - .5); } } });
  // creatures
  t('gourd', g => { for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) g.p(x, y, x % 4 === 0 ? '#d98a2e' : x % 4 === 2 ? '#ffd27a' : '#f7b24d'); });
  t('gourdface', g => { for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) g.p(x, y, x % 4 === 0 ? '#d98a2e' : '#f7b24d'); g.r(3, 6, 3, 4, '#2a1838'); g.r(10, 6, 3, 4, '#2a1838'); g.p(4, 7, '#fff'); g.p(11, 7, '#fff'); g.r(6, 11, 4, 1, '#8a4a2a'); g.r(1, 10, 2, 2, '#ff8b85'); g.r(13, 10, 2, 2, '#ff8b85'); });
  t('shell', g => { g.r(0, 0, 16, 16, '#7d6ad0'); for (let k = 0; k < 4; k++) { const a = k * 2, w = 16 - 2 * a; g.r(a, a, w, w, k & 1 ? '#7d6ad0' : '#c6b8ff'); } g.r(7, 7, 2, 2, '#ffc65c'); });
  t('snail', g => g.dab('#f0b8c8', ['#f8cbd6', '#e0a0b6'], 40)); t('snailface', g => { g.dab('#f0b8c8', ['#f8cbd6'], 20); g.r(3, 4, 3, 3, '#2a1838'); g.r(10, 4, 3, 3, '#2a1838'); g.r(6, 11, 4, 1, '#a85a78'); });
  t('dusk', g => g.dab('#2b2148', ['#372b5c', '#201838', '#43366e'], 60)); t('duskeye', g => { g.dab('#2b2148', ['#372b5c', '#201838'], 40); g.c(7.5, 7, 5, '#ffefc0'); g.c(7.5, 7, 3, '#ff6a4d'); g.r(7, 5, 2, 5, '#201838'); g.r(3, 13, 10, 1, '#ff6a4d'); });
  t('scarab', g => { g.dab('#b8405f', ['#cf5673', '#952c4c'], 50); g.r(7, 0, 2, 16, '#5e1a38'); g.r(2, 3, 2, 2, '#ffc65c'); g.r(12, 9, 2, 2, '#ffc65c'); }); t('scarabface', g => { g.dab('#5e1a38', ['#741f45'], 20); g.r(2, 5, 4, 2, '#ffc65c'); g.r(10, 5, 4, 2, '#ffc65c'); g.r(4, 11, 2, 5, '#f4ebe6'); g.r(10, 11, 2, 5, '#f4ebe6'); });
  const wing = (a, b, c) => g => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const e = Math.hypot(x - 1, (y - 7) * 1.15); if (e < 14) g.p(x, y, e > 12 ? c : (x + y) % 5 === 0 ? b : a); } g.c(9, 6, 2.6, c); g.c(9, 6, 1.4, '#fff3c8'); };
  t('wing', wing('#b9a0ea', '#d8c6ff', '#6a4fb0')); t('qwing', wing('#5a2350', '#7a3568', '#ff9b4d'));
  t('fuzz', g => g.dab('#efe2ff', ['#fff', '#d8c6ff'], 60)); t('fuzzface', g => { g.dab('#efe2ff', ['#fff', '#d8c6ff'], 40); g.r(2, 5, 4, 5, '#ff4d7a'); g.r(10, 5, 4, 5, '#ff4d7a'); });
  const husk = c => g => { g.dab(c[0], [c[1], c[2]], 50); g.l(2, 2, 6, 9, c[3]); g.l(6, 9, 13, 13, c[3]); }, hf = c => g => { g.dab(c[0], [c[1], c[2]], 40); g.r(2, 5, 12, 4, '#1c1026'); g.r(4, 6, 3, 2, c[3]); g.r(9, 6, 3, 2, c[3]); g.r(5, 12, 6, 2, '#1c1026'); };
  [['', ['#a88c78', '#c2a68e', '#7d5f55', '#8bebc0']], ['2', ['#8fa8d8', '#b5ccf0', '#6a82b8', '#ffffff']], ['3', ['#4a2a44', '#5e3856', '#341c32', '#ff9b21']]].forEach(([s, c]) => { t('husk' + s, husk(c)); t('huskface' + s, hf(c)); });
  t('qbody', g => { for (let y = 0; y < 16; y++) g.r(0, y, 16, 1, y % 4 < 2 ? '#3a1638' : '#ff9b4d'); }); t('qface', g => { g.dab('#3a1638', ['#4c1f48'], 30); g.r(1, 4, 5, 6, '#ffe9a0'); g.r(10, 4, 5, 6, '#ffe9a0'); g.r(3, 5, 2, 4, '#ff4d7a'); g.r(11, 5, 2, 4, '#ff4d7a'); g.r(6, 1, 4, 2, '#ffc65c'); g.r(7, 12, 2, 4, '#ff9b4d'); });
  t('bolt', g => { g.c(7.5, 7.5, 7, '#ff4d7a'); g.c(7.5, 7.5, 4, '#ffd0dc'); }); t('shot', g => { g.c(7.5, 7.5, 7, '#ffc65c'); g.c(7.5, 7.5, 4, '#fffbe0'); });

  // items
  const items = {}, it = (id, f) => items[id] = mk('i' + id, f), wood = '#8a5a62', woodL = '#d18f76';
  it(101, g => { g.l(3, 13, 12, 3, woodL, 2); g.l(3, 14, 12, 4, wood); });
  it(102, g => { g.c(8, 9, 5, '#241a30'); g.r(5, 6, 4, 2, '#5a4a70'); g.r(9, 10, 2, 1, '#ff9b21'); });
  const raw = (a, b, c) => g => { g.c(6, 9, 4, a); g.c(11, 10, 3, c); g.r(4, 6, 3, 2, b); g.p(11, 8, b); };
  const bar = (a, b, c) => g => { for (let k = 0; k < 5; k++) g.r(3 - (k >> 1) + 1, 6 + k, 9 + k, 1, k ? a : b); g.r(2, 11, 12, 2, c); };
  it(103, raw('#ef7b45', '#ffc08a', '#b9482f')); it(104, bar('#ef7b45', '#ffc08a', '#b9482f')); it(105, raw('#7af0ff', '#fff', '#3aa7e0')); it(106, bar('#7af0ff', '#fff', '#3aa7e0'));
  it(107, g => { g.l(5, 12, 10, 3, '#b07cff', 3); g.l(6, 11, 10, 4, '#f0dcff'); });
  it(108, g => { g.c(8, 8, 6, '#dccfd6'); for (let k = 3; k < 13; k += 3) g.l(3, k + 1, 12, k - 1, '#fff'); });
  it(109, g => { g.c(8, 9, 5, '#f7b24d'); g.r(5, 6, 3, 2, '#ffd27a'); g.r(7, 2, 2, 3, '#279a8d'); }); it(110, g => { g.c(8, 9, 5, '#a8562a'); g.r(5, 6, 4, 2, '#e08a45'); g.r(6, 1, 1, 2, '#fff'); g.r(9, 2, 1, 2, '#fff'); });
  it(111, g => { for (const [x, y] of [[4, 5], [9, 4], [6, 9], [11, 10], [4, 12]]) { g.r(x, y, 2, 3, '#ffd765'); g.p(x, y, '#ff9b21'); } });
  it(112, g => { g.r(5, 5, 6, 6, '#ff9b21'); g.r(6, 11, 4, 2, '#f47a12'); g.p(8, 14, '#f47a12'); g.r(6, 6, 2, 3, '#ffd765'); g.l(8, 4, 5, 1, '#279a8d'); g.l(8, 4, 11, 1, '#57d3b0'); });
  it(113, g => { g.c(8, 9, 5.5, '#e08a45'); g.r(4, 6, 8, 2, '#ffc08a'); g.l(5, 10, 8, 6, '#fff0a0'); g.l(8, 11, 11, 7, '#fff0a0'); });
  it(114, g => { for (let i = 0; i < 30; i++) g.p(3 + R() * 10 | 0, 5 + R() * 8 | 0, ['#43366e', '#7a4fb0', '#ff6a4d'][R() * 3 | 0]); });
  const M = [['#d18f76', '#f0bd9c', '#8a5a62'], ['#7478a8', '#a5a9d6', '#41426c'], ['#ef7b45', '#ffc08a', '#b9482f'], ['#7af0ff', '#ffffff', '#3aa7e0']];
  M.forEach((m, i) => {
    const hd = (g, a = 2, b = 14) => { g.l(a, b - 1, 10, 5, woodL, 2); g.l(a, b, 10, 6, wood); };
    it(120 + i, g => { hd(g); g.l(3, 3, 9, 3, m[0], 2); g.l(9, 3, 12, 7, m[0], 2); g.l(12, 7, 12, 12, m[0], 2); g.l(3, 3, 10, 3, m[1]); g.p(12, 13, m[2]); });
    it(124 + i, g => { hd(g); g.c(10, 5, 4, m[0]); g.l(6, 4, 9, 1, m[1]); g.r(11, 6, 3, 3, m[2]); });
    it(128 + i, g => { g.l(5, 10, 12, 2, m[0], 3); g.l(5, 10, 12, 2, m[1]); g.l(3, 8, 8, 13, '#ffc65c', 2); g.l(2, 14, 4, 12, wood, 2); });
    it(132 + i, g => { hd(g); g.c(11, 4, 3.5, m[0]); g.l(9, 3, 11, 1, m[1]); g.l(13, 5, 11, 7, m[2]); });
  });
  it(136, g => { g.l(4, 14, 8, 8, wood, 2); g.l(8, 8, 5, 3, woodL, 2); g.l(8, 8, 13, 4, woodL, 2); g.l(5, 2, 13, 3, '#fff'); });
  const vest = m => g => { g.r(3, 3, 10, 10, m[0]); g.r(1, 3, 3, 4, m[2]); g.r(12, 3, 3, 4, m[2]); g.r(6, 3, 4, 2, 'rgba(0,0,0,0)'); g.r(4, 5, 2, 6, m[1]); g.r(7, 7, 2, 3, '#ffd765'); };
  it(137, vest(['#dccfd6', '#fff', '#b5a4b4'])); it(138, vest(M[2])); it(139, vest(M[3]));
  const orb = (a, b) => g => { g.c(7.5, 8, 6, a); g.c(7.5, 8, 4, b); g.c(7, 7, 2, '#fff'); };
  it(140, orb('#2fae9b', '#b8ffd0')); it(141, orb('#5aa5d8', '#d6f0ff')); it(142, orb('#f47a12', '#ffd765'));
  it(143, g => { for (const s of [-1, 1]) for (let k = 0; k < 7; k++) g.r(s < 0 ? 7 - k : 8 + k, 3 + (k >> 1), 1, 9 - k, k & 1 ? '#ffd765' : '#ff9b4d'); });
  it(144, g => { g.r(4, 6, 8, 8, '#c6f4e4'); g.r(5, 8, 6, 5, '#ee6a6f'); g.r(5, 4, 6, 2, woodL); g.r(5, 7, 1, 5, '#fff'); });
  it(145, g => { g.c(6, 9, 3, '#d44d66'); g.c(11, 10, 3, '#ee6a6f'); g.p(5, 8, '#fff'); g.p(10, 9, '#fff'); g.l(6, 5, 9, 2, '#279a8d'); g.l(11, 6, 9, 2, '#279a8d'); });
  it(146, g => { g.c(5, 11, 2.5, '#ffc65c'); g.c(11, 6, 2.5, '#ffc65c'); g.p(5, 10, '#fff'); g.p(11, 5, '#fff'); });

  const icon = id => {
    const c = document.createElement('canvas'); c.width = c.height = 48; const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    const b = D.B[id];
    if (!b || b.s === 1 || b.s === 4 || b.s === 5) x.drawImage(b ? tiles[b.t[1]] : items[id], 0, 0, 48, 48);
    else {
      const bx = b.box || [0, 0, 0, 16, 16, 16], w = (bx[3] - bx[0]) / 16, h = (bx[4] - bx[1]) / 16, top = 24 - h * 11;
      const face = (n, a, b, c, d, e, f, dark, sh) => { x.setTransform(a, b, c, d, e, f); x.drawImage(tiles[n], 0, (1 - sh) * 16, 16, 16 * sh, 0, 0, 16, 16 * sh); if (dark) { x.fillStyle = `rgba(28,16,38,${dark})`; x.fillRect(0, 0, 16, 16 * sh); } };
      const k = 21 * w / 16, j = 11 * w / 16;
      face(b.t[0], k, j, -k, j, 24, top + 11 - 11 * w, 0, 1);
      face(b.t[1], k, j, 0, 22 / 16, 24 - 21 * w, top + 11, .2, h); face(b.t[1], k, -j, 0, 22 / 16, 24, top + 11 + 11 * w, .42, h);
    }
    return c.toDataURL();
  };
  return { tiles, items, icon };
}
