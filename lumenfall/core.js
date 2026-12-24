// Lumenfall world core: block table, terrain generation, lighting and meshing.
// Both functions are self-contained so they can be stringified into a Web Worker.
function defs() {
  const B = [], H = 96;
  // shape: 0 cube, 1 cross, 2 box, 3 liquid, 4 ladder, 5 door
  const d = (id, n, t, o = {}) => {
    t = [].concat(t);
    if (t.length === 1) t = [t[0], t[0], t[0]];
    if (t.length === 2) t = [t[0], t[1], t[0]];
    const s = o.s || 0;
    B[id] = Object.assign({ id, n, t, s, solid: s === 0 || s === 2 || s === 5, op: s === 0 ? 15 : 0, l: 0, h: 1, tool: '', tier: 0, drop: id }, o);
    B[id].full = B[id].s === 0 && B[id].op === 15;
  };
  d(0, 'Air', 'soil', { solid: false, op: 0 }); B[0].full = false;
  d(1, 'Teal turf', ['turf', 'turfside', 'soil'], { h: .7, tool: 'shovel', drop: 2 });
  d(2, 'Plum soil', 'soil', { h: .6, tool: 'shovel' });
  d(3, 'Slate', 'slate', { h: 2.2, tool: 'pick', tier: 1, drop: 4 });
  d(4, 'Rubble', 'rubble', { h: 2.4, tool: 'pick', tier: 1 });
  d(5, 'Peach sand', 'sand', { h: .6, tool: 'shovel' });
  d(6, 'Frost turf', ['snow', 'snowside', 'soil'], { h: .7, tool: 'shovel', drop: 2 });
  d(7, 'Coralwood', ['logtop', 'log'], { h: 1.8, tool: 'axe' });
  d(8, 'Coral leaves', 'leaves', { h: .3, op: 1, drop: 0 });
  d(9, 'Planks', 'planks', { h: 1.6, tool: 'axe' });
  d(10, 'Glass', 'glass', { h: .4, op: 0 });
  d(11, 'Water', 'water', { s: 3, op: 2, h: 99, drop: 0 });
  d(12, 'Molten amber', 'amber', { s: 3, op: 0, l: 14, h: 99, drop: 0 });
  d(13, 'Keelstone', 'keel', { h: 1e9 });
  d(14, 'Charstone seam', 'orechar', { h: 2.6, tool: 'pick', tier: 1, drop: 102 });
  d(15, 'Copper seam', 'orecopper', { h: 3, tool: 'pick', tier: 2, drop: 103 });
  d(16, 'Starmetal seam', 'orestar', { h: 4, tool: 'pick', tier: 3, drop: 105, l: 4 });
  d(17, 'Glimmer crystal', 'glimmer', { s: 1, l: 9, h: .5, drop: 107 });
  d(18, 'Workbench', ['benchtop', 'benchside', 'planks'], { h: 1.6, tool: 'axe' });
  d(19, 'Kiln', ['slatebrick', 'kiln', 'slatebrick'], { h: 2.4, tool: 'pick', tier: 1, l: 6 });
  d(20, 'Trunk', ['trunktop', 'trunk', 'planks'], { h: 1.6, tool: 'axe' });
  d(21, 'Bedroll', ['bedroll', 'cloth'], { s: 2, box: [0, 0, 0, 16, 6, 16], h: .5 });
  d(22, 'Glowpost', ['posttop', 'post', 'post'], { s: 2, box: [6, 0, 6, 10, 11, 10], solid: false, l: 14, h: .1, sup: 1 });
  d(23, 'Glimmer lamp', 'lamp', { l: 15, h: .8 });
  d(24, 'Ladder', 'ladder', { s: 4, solid: false, h: .5, tool: 'axe', sup: 2 });
  d(25, 'Door', 'door', { s: 5, h: 1.4, tool: 'axe' });
  d(26, 'Open door', 'door', { s: 5, h: 1.4, tool: 'axe', drop: 25, solid: false });
  d(27, 'Lanternbell', 'flower', { s: 1, h: .1, l: 3, sup: 1 });
  d(28, 'Curlfern', 'fern', { s: 1, h: .1, drop: 0, sup: 1 });
  d(29, 'Sunroot sprout', 'crop0', { s: 1, h: .1, drop: 111, sup: 1 });
  d(30, 'Sunroot stalk', 'crop1', { s: 1, h: .1, drop: 111, sup: 1 });
  d(31, 'Ripe sunroot', 'crop2', { s: 1, h: .1, drop: 112, sup: 1 });
  d(32, 'Frostwood', ['flogtop', 'flog'], { h: 1.8, tool: 'axe' });
  d(33, 'Frost needles', 'fleaves', { h: .3, op: 1, drop: 0 });
  d(34, 'Glass spine', ['spinetop', 'spine'], { h: .6 });
  d(35, 'Lampcap', ['cap', 'cap', 'gills'], { h: .4, l: 5 });
  d(36, 'Lampcap stem', ['stemtop', 'stem'], { h: 1.2, tool: 'axe' });
  d(37, 'Ruin brick', 'ruin', { h: 5, tool: 'pick', tier: 1 });
  d(38, 'Carved ruin', ['ruin', 'carved'], { h: 5, tool: 'pick', tier: 1, l: 6 });
  d(39, 'Root seal', 'seal2', { h: 5, tool: 'pick', tier: 2, drop: 0, seal: 'a Slate pick' });
  d(40, 'Frost seal', 'seal3', { h: 6, tool: 'pick', tier: 3, drop: 0, seal: 'a Copper pick' });
  d(41, 'Deep seal', 'seal4', { h: 7, tool: 'pick', tier: 4, drop: 0, seal: 'a Starmetal pick' });
  d(42, 'Root ember', ['ember1', 'carved', 'ruin'], { h: 1e9, l: 14 });
  d(43, 'Frost ember', ['ember2', 'carved', 'ruin'], { h: 1e9, l: 14 });
  d(44, 'Deep ember', ['ember3', 'carved', 'ruin'], { h: 1e9, l: 14 });
  d(45, 'Empty pedestal', ['socket', 'carved', 'ruin'], { h: 1e9 });
  d(46, 'Ember socket', ['socket', 'carved', 'ruin'], { h: 1e9 });
  d(47, 'Lit socket', ['ember1', 'carved', 'ruin'], { h: 1e9, l: 14 });
  d(48, 'Rift', 'rift', { s: 2, box: [0, 0, 6, 16, 16, 10], solid: false, l: 15, h: 1e9 });
  d(49, 'Cold brazier', ['brazoff', 'brazside', 'ruin'], { h: 1e9 });
  d(50, 'Burning brazier', ['brazon', 'brazside', 'ruin'], { h: 1e9, l: 15 });
  d(51, 'Slate bricks', 'slatebrick', { h: 2.4, tool: 'pick', tier: 1 });
  d(52, 'Silk block', 'cloth', { h: .5 });
  d(53, 'Coral silk', 'clothred', { h: .5 });
  d(54, 'Indigo silk', 'clothblue', { h: .5 });
  d(55, 'Saffron silk', 'clothyel', { h: .5 });
  d(56, 'Lost satchel', ['satchel', 'satchel'], { s: 2, box: [2, 0, 2, 14, 10, 14], h: .3, drop: 0, l: 7 });
  d(57, 'Eclipse stone', 'eclipse', { h: 1e9 });
  d(58, 'Banded sandstone', 'sandstone', { h: 1.8, tool: 'pick', tier: 1 });
  d(59, 'Sapling', 'sapling', { s: 1, h: .1, sup: 1 });
  d(60, 'Marsh peat', ['peat', 'peatside', 'soil'], { h: .7, tool: 'shovel', drop: 2 });
  d(61, 'Slate step', 'slatebrick', { s: 2, box: [0, 0, 0, 16, 8, 16], h: 2, tool: 'pick', tier: 1 });
  d(62, 'Plank step', 'planks', { s: 2, box: [0, 0, 0, 16, 8, 16], h: 1.4, tool: 'axe' });
  const extra = ['white', 'crack0', 'crack1', 'crack2', 'crack3', 'gourd', 'gourdface', 'shell', 'snail', 'snailface', 'dusk', 'duskeye', 'scarab', 'scarabface', 'wing', 'fuzz', 'fuzzface', 'husk', 'huskface', 'husk2', 'huskface2', 'husk3', 'huskface3', 'qwing', 'qbody', 'qface', 'bolt', 'shot', 'flame', 'skin'];
  const T = [];
  for (const b of B) for (const n of b.t) if (!T.includes(n)) T.push(n);
  for (const n of extra) T.push(n);
  for (const b of B) b.ti = b.t.map(n => T.indexOf(n));
  return { B, T, H, SEA: 34, G: 42 };
}

function core(post, defs) {
  const { B, H, SEA, G } = defs();
  const MAXL = 15, P = 15, W = 16 + P * 2, WW = W * W, N = WW * H;
  let seed = 1, perm = new Uint8Array(512), sites = [], dim = 0, vx = 0, vz = 0, R = 6, ready = false, wg = 0;
  const chunks = new Map(), edits = new Map(), sent = new Set(), dirty = [];
  const key = (d, x, z) => d + ',' + x + ',' + z;
  const hash = (x, z, s = 0) => {
    let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(seed + s * 7919, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
  function setSeed(s) {
    seed = s | 0; let a = seed || 1;
    const rnd = () => { a = Math.imul(a ^ (a >>> 15), 1 | a); a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 7), 61 | a) ^ a; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const p = [...Array(256).keys()];
    for (let i = 255; i > 0; i--) { const j = rnd() * (i + 1) | 0;[p[i], p[j]] = [p[j], p[i]]; }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
    sites = siteList(seed);
  }
  const siteList = core.sites = s => {
    const a = (Math.abs(s) % 628) / 100, at = (r, o) => [Math.round(Math.cos(a + o) * r), Math.round(Math.sin(a + o) * r)];
    return [[0, 0], at(78, 0), at(125, 2.1), at(150, 4.2)];
  };
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const grad = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return (h & 1 ? -u : u) + (h & 2 ? -v : v); };
  function n3(x, y, z) {
    const X0 = Math.floor(x), Y0 = Math.floor(y), Z0 = Math.floor(z), X = X0 & 255, Y = Y0 & 255, Z = Z0 & 255;
    x -= X0; y -= Y0; z -= Z0;
    const u = fade(x), v = fade(y), w = fade(z), p = perm;
    const A = p[X] + Y, AA = p[A] + Z, AB = p[A + 1] + Z, C = p[X + 1] + Y, CA = p[C] + Z, CB = p[C + 1] + Z;
    const L = (t, a, b) => a + t * (b - a);
    return L(w, L(v, L(u, grad(p[AA], x, y, z), grad(p[CA], x - 1, y, z)), L(u, grad(p[AB], x, y - 1, z), grad(p[CB], x - 1, y - 1, z))),
      L(v, L(u, grad(p[AA + 1], x, y, z - 1), grad(p[CA + 1], x - 1, y, z - 1)), L(u, grad(p[AB + 1], x, y - 1, z - 1), grad(p[CB + 1], x - 1, y - 1, z - 1))));
  }
  const fbm = (x, z, o) => { let a = 1, s = 0, f = 1; for (let i = 0; i < o; i++) { s += a * n3(x * f, i * 9.7 + .5, z * f); a *= .5; f *= 2.03; } return s; };
  const near = (x, z, i) => Math.hypot(x - sites[i][0], z - sites[i][1]);
  function height(x, z) {
    let h = 41 + fbm(x / 160, z / 160, 3) * 14;
    const m = n3(x / 210, 40.5, z / 210);
    if (m > .05) { const r = 1 - Math.abs(n3(x / 60, 70.5, z / 60)); h += (m - .05) * r * r * 85; }
    h += n3(x / 18, 11.5, z / 18) * 2;
    h -= Math.max(0, n3(x / 55, 25.5, z / 55) - .16) * 46; // lake basins
    for (let i = 0; i < 4; i++) { const q = near(x, z, i); if (q < 36) { const t = Math.min(1, (36 - q) / 22); h += (G - h) * t * t * (3 - 2 * t); } }
    return Math.max(8, Math.min(H - 14, Math.round(h)));
  }
  // 0 meadow, 1 frost, 2 dunes, 3 lampcap marsh
  function biome(x, z) {
    let t = n3(x / 170, 3.5, z / 170), w = n3(x / 150, 90.5, z / 150);
    const pull = i => Math.max(0, 1 - near(x, z, i) / 75);
    t += -pull(2) * 1.4 + pull(3) * 1.4; const c = pull(0) + pull(1); t *= 1 - Math.min(1, c * 1.5); w *= 1 - Math.min(1, c * 1.5);
    return t < -.2 ? 1 : t > .22 ? 2 : w > .2 ? 3 : 0;
  }
  function gen(d, cx, cz) {
    const b = new Uint8Array(256 * H), ox = cx * 16, oz = cz * 16;
    const set = (x, y, z, id, soft) => { x -= ox; z -= oz; if (x < 0 || z < 0 || x > 15 || z > 15 || y < 0 || y >= H) return; const i = x + z * 16 + y * 256; if (soft && b[i]) return; b[i] = id; };
    if (d === 1) genEclipse(b, ox, oz, set); else genWorld(b, ox, oz, set);
    const e = edits.get(key(d, cx, cz)); if (e) for (const [i, id] of e) b[i] = id;
    return b;
  }
  function genEclipse(b, ox, oz, set) {
    for (let x = ox; x < ox + 16; x++) for (let z = oz; z < oz + 16; z++) {
      const r = Math.hypot(x, z), edge = 38 + n3(x / 9, 5.5, z / 9) * 7;
      if (r > edge) continue;
      const dep = Math.round((1 - r / edge) * 20 + 3 + n3(x / 6, 1.5, z / 6) * 4), top = 40 + (r > 29 ? Math.round(Math.max(0, n3(x / 5, 8.5, z / 5) * 7)) : 0);
      for (let y = 40 - dep; y <= top; y++) set(x, y, z, 57);
      if (r > 24 && hash(x, z, 5) < .03) set(x, top + 1, z, 17);
      if (r > 9 && r < 28 && Math.abs(x) > 5 && Math.abs(z) > 5 && x % 7 === 0 && z % 7 === 0 && hash(x, z, 6) < .5) for (let y = 41; y < 43 + hash(x, z, 7) * 4; y++) set(x, y, z, 37);
    }
    for (const [x, z] of [[18, 0], [-18, 0], [0, 18], [0, -18]]) { for (let i = -1; i < 2; i++) for (let k = -1; k < 2; k++) set(x + i, 40, z + k, 37); set(x, 41, z, 49); }
  }
  function genWorld(b, ox, oz, set) {
    const hs = new Int16Array(256), bs = new Uint8Array(256);
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) { hs[x + z * 16] = height(ox + x, oz + z); bs[x + z * 16] = biome(ox + x, oz + z); }
    const NY = H / 4 + 1, g1 = new Float32Array(25 * NY), g2 = new Float32Array(25 * NY);
    for (let y = 0; y < NY; y++) for (let z = 0; z < 5; z++) for (let x = 0; x < 5; x++) {
      const X = ox + x * 4, Y = y * 4, Z = oz + z * 4, i = x + z * 5 + y * 25;
      g1[i] = n3(X / 26, Y / 17, Z / 26); g2[i] = n3(X / 26 + 80.3, Y / 17 + 31.7, Z / 26 + 12.1);
    }
    const tri = (g, x, y, z) => {
      const i = (x >> 2) + (z >> 2) * 5 + (y >> 2) * 25, u = (x & 3) / 4, v = (y & 3) / 4, w = (z & 3) / 4;
      const a = g[i] + (g[i + 1] - g[i]) * u, c = g[i + 5] + (g[i + 6] - g[i + 5]) * u, e = g[i + 25] + (g[i + 26] - g[i + 25]) * u, f = g[i + 30] + (g[i + 31] - g[i + 30]) * u;
      const p = a + (c - a) * w, q = e + (f - e) * w; return p + (q - p) * v;
    };
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const h = hs[x + z * 16], bi = bs[x + z * 16], X = ox + x, Z = oz + z, wet = h <= SEA + 1;
      let site = false; for (let i = 0; i < 4; i++) if (near(X, Z, i) < 15) site = true;
      for (let y = 0; y <= Math.max(h, SEA); y++) {
        let id;
        if (y === 0 || (y === 1 && hash(X, Z, 3) < .5)) id = 13;
        else if (y > h) id = 11;
        else if (y === h) id = wet ? 5 : bi === 1 ? 6 : bi === 2 ? 5 : bi === 3 ? 60 : h > 74 ? 6 : 1;
        else if (y > h - 4) id = bi === 2 ? (y > h - 3 ? 5 : 58) : wet ? 5 : 2;
        else id = 3;
        if (id !== 13 && y <= h && !(wet && y > h - 6) && !(site && y > h - 8)) {
          const a = tri(g1, x, y, z), c = tri(g2, x, y, z), k = y < 30 ? .115 : .085;
          if ((a * a + c * c < k * k) || (y < 28 && a > .52)) id = y <= 7 ? 12 : 0;
        }
        b[x + z * 16 + y * 256] = id;
      }
      // plants
      const top = b[x + z * 16 + h * 256], r = hash(X, Z, 11);
      if (!wet && !site && top && h + 1 < H) {
        if (top === 1) { if (r < .09) set(X, h + 1, Z, 28); else if (r < .11) set(X, h + 1, Z, 27); }
        else if (top === 60 && r < .12) set(X, h + 1, Z, 28);
        else if (top === 5 && bi === 2 && r < .009) { const n = 2 + hash(X, Z, 12) * 4; for (let k = 1; k <= n; k++) set(X, h + k, Z, 34); }
      }
    }
    // seams: small deterministic blobs
    const vein = (id, tries, ymax, size, s) => {
      for (let i = 0; i < tries; i++) {
        let x = hash(ox + i, oz, s) * 16 | 0, y = 2 + (hash(ox, oz + i, s + 1) * ymax | 0), z = hash(ox + i, oz + i, s + 2) * 16 | 0;
        for (let k = 0; k < size; k++) {
          const q = x + z * 16 + y * 256; if (b[q] === 3) b[q] = id;
          const r = hash(ox + i * 31 + k, oz + k * 17, s + 3) * 6 | 0;
          if (r === 0) x = Math.min(15, x + 1); else if (r === 1) x = Math.max(0, x - 1); else if (r === 2) z = Math.min(15, z + 1); else if (r === 3) z = Math.max(0, z - 1); else if (r === 4) y = Math.min(H - 1, y + 1); else y = Math.max(1, y - 1);
        }
      }
    };
    vein(14, 14, 68, 10, 20); vein(15, 13, 46, 7, 30); vein(16, 6, 18, 5, 40);
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) for (let y = 3; y < Math.min(hs[x + z * 16] - 6, 60); y++) {
      const i = x + z * 16 + y * 256; if (!b[i] && b[i - 256] === 3 && hash(ox + x + y * 57, oz + z, 50) < .02) b[i] = 17;
    }
    // trees
    for (let z = oz - 4; z < oz + 20; z++) for (let x = ox - 4; x < ox + 20; x++) {
      const r = hash(x, z, 60); if (r > .014) continue;
      let ok = true; for (let i = 0; i < 4; i++) if (near(x, z, i) < 18) ok = false;
      if (!ok) continue;
      const bi = biome(x, z), h = height(x, z); if (h <= SEA + 1 || h > 72 || bi === 2) continue;
      if (r > (bi === 0 ? .009 : bi === 1 ? .012 : .008)) continue;
      const v = hash(x, z, 61);
      if (bi === 0) { // coralwood: flat stacked parasols
        const t = 5 + (v * 4 | 0); for (let k = 1; k <= t; k++) set(x, h + k, z, 7);
        const disc = (y, r) => { for (let i = -4; i < 5; i++) for (let k = -4; k < 5; k++) if (i * i + k * k <= r * r + .5) set(x + i, y, z + k, 8, 1); };
        disc(h + t, 3); disc(h + t + 1, 2); if (t > 6) disc(h + t - 3, 2);
      } else if (bi === 1) { // frostwood spire
        const t = 8 + (v * 5 | 0); for (let k = 1; k <= t; k++) set(x, h + k, z, 32);
        for (let k = 3; k <= t + 2; k++) { const r = k > t ? 0 : (t - k) % 3 === 0 ? 2 : 1; for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) if (Math.abs(i) + Math.abs(j) <= r) set(x + i, h + k, z + j, 33, 1); }
      } else { // lampcap
        const t = 4 + (v * 5 | 0); for (let k = 1; k <= t; k++) set(x, h + k, z, 36);
        for (let i = -3; i < 4; i++) for (let j = -3; j < 4; j++) { const q = Math.max(Math.abs(i), Math.abs(j)); if (Math.abs(i) + Math.abs(j) > 5) continue; set(x + i, h + t + (q === 3 ? 0 : 1), z + j, 35, 1); }
      }
    }
    // structures
    sites.forEach(([sx, sz], n) => {
      if (sx < ox - 18 || sx > ox + 34 || sz < oz - 18 || sz > oz + 34) return;
      const rad = n ? 7 : 10;
      for (let i = -rad; i <= rad; i++) for (let k = -rad; k <= rad; k++) { const r = Math.hypot(i, k); if (r > rad + .3) continue; if (hash(sx + i, sz + k, 70) < .88) set(sx + i, G, sz + k, 37); for (let y = 1; y < 9; y++) set(sx + i, G + y, sz + k, 0); }
      for (let a = 0; a < 8; a++) { const x = sx + Math.round(Math.cos((a + .5) * Math.PI / 4) * (rad - 1)), z = sz + Math.round(Math.sin((a + .5) * Math.PI / 4) * (rad - 1)), t = 2 + hash(x, z, 71) * (n ? 4 : 7); for (let y = 1; y <= t; y++) set(x, G + y, z, y === (t | 0) ? 38 : 37); }
      const cage = (y, seal, ped) => { for (let i = -1; i < 2; i++) for (let k = -1; k < 2; k++) for (let j = 0; j < 3; j++) set(sx + i, y + j, sz + k, seal); set(sx, y, sz, ped); set(sx, y + 1, sz, 0); };
      if (n === 0) {
        for (const s of [-1, 1]) for (let y = 1; y < 5; y++) set(sx + s, G + y, sz, 38);
        for (let i = -1; i < 2; i++) set(sx + i, G + 4, sz, 38);
        for (const [x, z] of [[4, 2], [-4, 2], [0, -4]]) set(sx + x, G + 1, sz + z, 46);
      } else if (n < 3) cage(G + 1, 38 + n, 41 + n);
      else {
        for (let i = -9; i < 10; i++) for (let k = -9; k < 10; k++) for (let y = 8; y < 20; y++) {
          const e = Math.max(Math.abs(i), Math.abs(k)), wall = e === 9 || y === 8 || y === 19;
          set(sx + i, y, sz + k, wall ? (e === 9 && y === 13 ? 38 : 37) : y === 9 ? (e === 6 && Math.abs(i) > 1 && Math.abs(k) > 1 ? 12 : 37) : 0);
        }
        cage(10, 41, 44);
        for (let y = 10; y <= G; y++) { // ladder shaft down from the surface
          for (let i = -1; i < 2; i++) for (let k = -1; k < 2; k++) if ((i || k) && y > 18) set(sx + 7 + i, y, sz + k, 37);
          set(sx + 7, y, sz, 24); if (y < 19) set(sx + 8, y, sz, 37);
        }
        for (const s of [-1, 1]) set(sx + 7, G + 1, sz + s * 2, 23);
      }
    });
  }
  const getChunk = (d, x, z) => { const k = key(d, x, z); let c = chunks.get(k); if (!c) chunks.set(k, c = gen(d, x, z)); return c; };

  // ---- lighting and meshing on a padded volume ----
  const vol = new Uint8Array(N), op = new Uint8Array(N), sky = new Uint8Array(N), blk = new Uint8Array(N), q = new Int32Array(N * 2), tops = new Int16Array(WW);
  const OP = Uint8Array.from({ length: 256 }, (_, i) => B[i] ? B[i].op : 0), LT = Uint8Array.from({ length: 256 }, (_, i) => B[i] ? B[i].l : 0), FULL = Uint8Array.from({ length: 256 }, (_, i) => B[i] && B[i].full ? 1 : 0);
  const DI = [1, -1, WW, -WW, W, -W];
  function flood(L, n) {
    let h = 0;
    while (h < n) {
      const i = q[h++], l = L[i];
      if (l < 2) continue;
      for (let k = 0; k < 6; k++) {
        const j = i + DI[k]; if (j < 0 || j >= N) continue;
        const o = op[j]; if (o === 15) continue;
        const m = l - (o > 1 ? o : 1); if (m > L[j]) { L[j] = m; if (n < q.length) q[n++] = j; }
      }
    }
  }
  const CAP = 60000, mk = () => { const a = new ArrayBuffer(CAP * 64); return { a, s: new Int16Array(a), u: new Uint8Array(a), n: 0 }; };
  const solidBuf = mk(), waterBuf = mk();
  const F = [
    { o: [1, 0, 1], u: [0, 0, -1], v: [0, 1, 0], n: [1, 0, 0], s: .72, t: 1 }, { o: [0, 0, 0], u: [0, 0, 1], v: [0, 1, 0], n: [-1, 0, 0], s: .72, t: 1 },
    { o: [0, 1, 1], u: [1, 0, 0], v: [0, 0, -1], n: [0, 1, 0], s: 1, t: 0 }, { o: [0, 0, 0], u: [1, 0, 0], v: [0, 0, 1], n: [0, -1, 0], s: .55, t: 2 },
    { o: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1], s: .86, t: 1 }, { o: [1, 0, 0], u: [-1, 0, 0], v: [0, 1, 0], n: [0, 0, -1], s: .86, t: 1 }];
  const ix = v => v[0] + v[1] * WW + v[2] * W;
  for (const f of F) { f.ni = ix(f.n); f.ui = ix(f.u); f.vi = ix(f.v); }
  const CA = [0, 1, 1, 0], CB = [0, 0, 1, 1];
  const vp = new Int16Array(12), vt = new Uint8Array(8), vs = new Uint8Array(4), vl = new Uint8Array(4), vb = new Uint8Array(4);
  function quad(o, layer, flag, flip, rev) {
    if (o.n >= CAP) return;
    for (let k = 0; k < 4; k++) {
      let c = flip ? (k + 1) & 3 : k; if (rev) c = 3 - c;
      const p = o.n * 64 + k * 16, s = p >> 1;
      o.s[s] = vp[c * 3]; o.s[s + 1] = vp[c * 3 + 1]; o.s[s + 2] = vp[c * 3 + 2]; o.s[s + 3] = layer;
      o.u[p + 8] = vt[c * 2]; o.u[p + 9] = vt[c * 2 + 1]; o.u[p + 10] = vl[c]; o.u[p + 11] = vb[c]; o.u[p + 12] = vs[c]; o.u[p + 13] = flag;
    }
    o.n++;
  }
  function boxAt(o, x, y, z, i, bx, ti, flag, dbl) {
    const S = sky[i] * 17, K = blk[i] * 17;
    for (let f = 0; f < 6; f++) {
      const g = F[f], full = f === 0 ? bx[3] === 16 : f === 1 ? bx[0] === 0 : f === 2 ? bx[4] === 16 : f === 3 ? bx[1] === 0 : f === 4 ? bx[5] === 16 : bx[2] === 0;
      if (full && FULL[vol[i + g.ni]]) continue;
      for (let c = 0; c < 4; c++) {
        const p = [0, 1, 2].map(a => { const t = g.o[a] + g.u[a] * CA[c] + g.v[a] * CB[c]; return t ? bx[a + 3] : bx[a]; });
        vp[c * 3] = x * 16 + p[0]; vp[c * 3 + 1] = y * 16 + p[1]; vp[c * 3 + 2] = z * 16 + p[2];
        const uu = f < 2 ? p[2] : p[0], vv = f === 2 || f === 3 ? p[2] : 16 - p[1];
        vt[c * 2] = uu; vt[c * 2 + 1] = vv; vl[c] = S; vb[c] = K; vs[c] = g.s * 255;
      }
      quad(o, ti[g.t], flag, 0, 0);
    }
  }
  function mesh(d, cx, cz) {
    let maxY = 0;
    for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) {
      const b = getChunk(d, cx + a, cz + c);
      if (!b.top) { let y = H - 1; for (; y > 0; y--) { let any = 0; for (let i = y * 256, e = i + 256; i < e; i++) if (b[i]) { any = 1; break; } if (any) break; } b.top = y; }
      maxY = Math.max(maxY, b.top);
      const x0 = Math.max(0, a * 16 + P), x1 = Math.min(W, a * 16 + P + 16), z0 = Math.max(0, c * 16 + P), z1 = Math.min(W, c * 16 + P + 16);
      for (let y = 0; y < H; y++) for (let z = z0; z < z1; z++) { const s = (x0 - a * 16 - P) + (z - c * 16 - P) * 16 + y * 256; vol.set(b.subarray(s, s + x1 - x0), x0 + z * W + y * WW); }
    }
    maxY = Math.min(H - 2, maxY + 1);
    sky.fill(0); blk.fill(0);
    for (let i = 0; i < N; i++) op[i] = OP[vol[i]];
    for (let y = 0; y < H; y++) for (let k = 0; k < W; k++) { const s = y * WW; op[s + k] = op[s + k + WW - W] = op[s + k * W] = op[s + k * W + W - 1] = 15; }
    let n = 0;
    for (let c = 0; c < WW; c++) {
      let l = 15, y = H - 1; tops[c] = 0;
      for (; y >= 0; y--) { const i = c + y * WW, o = op[i]; if (o === 15) break; if (o) l -= o; if (l < 1) break; sky[i] = l; if (l < 15 && !tops[c]) tops[c] = y + 1; }
      if (!tops[c]) tops[c] = y + 1;
    }
    for (let z = 1; z < W - 1; z++) for (let x = 1; x < W - 1; x++) {
      const c = x + z * W, m = Math.max(tops[c + 1], tops[c - 1], tops[c + W], tops[c - W], tops[c]);
      for (let y = Math.min(m, H - 1); y >= 0; y--) { const i = c + y * WW; if (!sky[i]) break; q[n++] = i; }
    }
    flood(sky, n); n = 0;
    for (let i = 0; i < N; i++) { const l = LT[vol[i]]; if (l) { blk[i] = l; q[n++] = i; } }
    flood(blk, n);
    solidBuf.n = waterBuf.n = 0;
    for (let y = 0; y <= maxY; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const i = x + P + (z + P) * W + y * WW, id = vol[i]; if (!id) continue;
      const b = B[id], s = b.s, glow = b.l > 11 ? 1 : 0;
      if (s === 0) {
        for (let f = 0; f < 6; f++) {
          const g = F[f], j = i + g.ni; if (j < 0) continue;
          const nb = j < N ? vol[j] : 0; if (FULL[nb] || (nb === id && !b.full)) continue;
          for (let c = 0; c < 4; c++) {
            const a = CA[c], e = CB[c], u = a ? g.ui : -g.ui, v = e ? g.vi : -g.vi;
            vp[c * 3] = (x + g.o[0] + g.u[0] * a + g.v[0] * e) * 16; vp[c * 3 + 1] = (y + g.o[1] + g.u[1] * a + g.v[1] * e) * 16; vp[c * 3 + 2] = (z + g.o[2] + g.u[2] * a + g.v[2] * e) * 16;
            vt[c * 2] = a * 16; vt[c * 2 + 1] = 16 - e * 16;
            const p1 = j + u, p2 = j + v, p3 = j + u + v, o1 = op[p1] === 15, o2 = op[p2] === 15, o3 = (o1 && o2) || op[p3] === 15;
            const ao = 3 - o1 - o2 - o3; let S = sky[j], K = blk[j], m = 1;
            if (!o1) { S += sky[p1]; K += blk[p1]; m++; } if (!o2) { S += sky[p2]; K += blk[p2]; m++; } if (!o3) { S += sky[p3]; K += blk[p3]; m++; }
            vl[c] = S / m * 17; vb[c] = K / m * 17; vs[c] = g.s * (.52 + ao * .16) * 255;
          }
          quad(solidBuf, b.ti[g.t], glow, vs[0] + vs[2] < vs[1] + vs[3], 0);
        }
      } else if (s === 1) {
        const S = sky[i] * 17, K = blk[i] * 17, jx = (hash(x + cx * 16, z + cz * 16, 8) * 5 | 0) - 2, jz = (hash(x + cx * 16, z + cz * 16, 9) * 5 | 0) - 2;
        for (let k = 0; k < 2; k++) {
          const ax = x * 16 + 2 + jx, bx = x * 16 + 14 + jx, az = z * 16 + (k ? 14 : 2) + jz, bz = z * 16 + (k ? 2 : 14) + jz;
          vp.set([ax, y * 16, az, bx, y * 16, bz, bx, y * 16 + 16, bz, ax, y * 16 + 16, az]); vt.set([0, 16, 16, 16, 16, 0, 0, 0]); vl.fill(S); vb.fill(K); vs.fill(235);
          quad(solidBuf, b.ti[0], 2, 0, 0); quad(solidBuf, b.ti[0], 2, 0, 1);
        }
      } else if (s === 3) {
        const o = id === 11 ? waterBuf : solidBuf, up = vol[i + WW] === id, t = up ? 16 : 14;
        for (let f = 0; f < 6; f++) {
          const g = F[f], j = i + g.ni; if (j < 0) continue; const nb = vol[j]; if (nb === id || (FULL[nb] && !(f === 2 && !up))) continue;
          for (let c = 0; c < 4; c++) {
            const a = CA[c], e = CB[c]; const Y = g.o[1] + g.u[1] * a + g.v[1] * e;
            vp[c * 3] = (x + g.o[0] + g.u[0] * a + g.v[0] * e) * 16; vp[c * 3 + 1] = y * 16 + (Y ? t : 0); vp[c * 3 + 2] = (z + g.o[2] + g.u[2] * a + g.v[2] * e) * 16;
            vt[c * 2] = a * 16; vt[c * 2 + 1] = 16 - e * 16; const w = FULL[nb] ? i : j; vl[c] = sky[w] * 17; vb[c] = blk[w] * 17; vs[c] = g.s * 255;
          }
          quad(o, b.ti[0], id === 11 ? 4 : 1, 0, 0); if (f === 2 && id === 11) quad(o, b.ti[0], 4, 0, 1);
        }
      } else {
        let bx = b.box;
        if (s === 4) bx = FULL[vol[i + 1]] ? [15, 0, 0, 16, 16, 16] : FULL[vol[i - 1]] ? [0, 0, 0, 1, 16, 16] : FULL[vol[i + W]] ? [0, 0, 15, 16, 16, 16] : [0, 0, 0, 16, 16, 1];
        if (s === 5) { const al = B[vol[i + 1]].solid && vol[i + 1] !== 25 || B[vol[i - 1]].solid && vol[i - 1] !== 25; bx = (id === 25) === !!al ? [0, 0, 0, 16, 16, 3] : [0, 0, 0, 3, 16, 16]; }
        boxAt(solidBuf, x, y, z, i, bx, b.ti, glow);
      }
    }
    const blocks = getChunk(d, cx, cz).slice(), light = new Uint8Array(256 * H);
    for (let y = 0; y < H; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) { const i = x + P + (z + P) * W + y * WW; light[x + z * 16 + y * 256] = sky[i] << 4 | Math.min(15, blk[i]); }
    const sv = solidBuf.a.slice(0, solidBuf.n * 64), wv = waterBuf.a.slice(0, waterBuf.n * 64);
    post({ g: wg, d, cx, cz, blocks, light, sv, wv, top: maxY + 1 }, [blocks.buffer, light.buffer, sv, wv]);
  }
  let busy = false;
  const kick = () => { if (!busy) { busy = true; setTimeout(step, 0); } };
  function step() {
    busy = false; if (!ready) return;
    const t0 = Date.now();
    while (Date.now() - t0 < 12) {
      let k = null, x, z;
      while (dirty.length) { const c = dirty.shift(); if (c[0] === dim && sent.has(key(...c))) { [, x, z] = c; k = 1; break; } }
      if (!k) {
        let best = 1e9;
        for (let a = -R; a <= R; a++) for (let c = -R; c <= R; c++) { const r = a * a + c * c; if (r < best && r <= R * R + 2 && !sent.has(key(dim, vx + a, vz + c))) { best = r; x = vx + a; z = vz + c; } }
        if (best === 1e9) return;
      }
      mesh(dim, x, z); sent.add(key(dim, x, z));
    }
    kick();
  }
  return m => {
    if (m.t === 'init') { wg = m.g; chunks.clear(); edits.clear(); sent.clear(); dirty.length = 0; setSeed(m.seed); for (const [k, e] of m.edits) edits.set(k, new Map(e)); ready = false; }
    else if (m.t === 'view') {
      if (m.d !== dim) { chunks.clear(); sent.clear(); dirty.length = 0; }
      dim = m.d; vx = m.x; vz = m.z; R = m.r; ready = true;
      const far = (k, r) => { const [, x, z] = k.split(',').map(Number); return Math.max(Math.abs(x - vx), Math.abs(z - vz)) > r; };
      for (const k of sent) if (far(k, R + 2)) sent.delete(k);
      for (const k of chunks.keys()) if (far(k, R + 4)) chunks.delete(k);
      kick();
    } else if (m.t === 'set') {
      const cx = m.x >> 4, cz = m.z >> 4, k = key(m.d, cx, cz), i = (m.x & 15) + (m.z & 15) * 16 + m.y * 256;
      if (!edits.has(k)) edits.set(k, new Map()); edits.get(k).set(i, m.id);
      const c = chunks.get(k); if (c) { c[i] = m.id; c.top = 0; }
      const add = (a, b) => { if (!dirty.some(q => q[1] === a && q[2] === b)) dirty.push([m.d, a, b]); };
      add(cx, cz); const lx = m.x & 15, lz = m.z & 15, ax = lx < 8 ? -1 : 1, az = lz < 8 ? -1 : 1;
      add(cx + ax, cz); add(cx, cz + az); add(cx + ax, cz + az);
      kick();
    }
  };
}
