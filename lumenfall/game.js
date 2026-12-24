'use strict';
{
const $ = i => document.getElementById(i), D = defs(), { B, T, H, SEA, G } = D, ART = makeArt(D);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, rnd = (a = 1, b = 0) => b + Math.random() * (a - b), fl = Math.floor, TAU = Math.PI * 2;
const store = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }, del: k => { try { localStorage.removeItem(k); } catch { } } };
const opt = Object.assign({ view: 6, sens: 1, autojump: true, sound: true, music: true, buttons: true }, store.get('lf-opt'));

/* ---------- items and recipes ---------- */
const I = {}; for (const b of B) I[b.id] = { n: b.n, max: 60 };
const item = (id, n, o = {}) => I[id] = Object.assign({ n, max: 60 }, o);
item(101, 'Dowel', { fuel: 4 }); item(102, 'Charstone', { fuel: 64 }); item(103, 'Raw copper'); item(104, 'Copper ingot'); item(105, 'Raw starmetal'); item(106, 'Starmetal ingot'); item(107, 'Glimmer shard'); item(108, 'Loom silk');
item(109, 'Gourd flesh', { food: 12 }); item(110, 'Roast gourd', { food: 40 }); item(111, 'Sunroot seed', { plant: 29 }); item(112, 'Sunroot', { food: 20 }); item(113, 'Sunroot loaf', { food: 55 }); item(114, 'Shade dust');
const TN = ['Timber', 'Slate', 'Copper', 'Starmetal'], SP = [2.4, 4, 6.5, 10], DUR = [60, 140, 320, 1100];
TN.forEach((n, i) => { const o = { max: 1, tier: i + 1, dur: DUR[i], sp: SP[i] }; item(120 + i, n + ' pick', { ...o, tool: 'pick', dmg: 3 + i }); item(124 + i, n + ' axe', { ...o, tool: 'axe', dmg: 4 + i }); item(128 + i, n + ' blade', { ...o, tool: 'blade', dmg: [5, 7, 9, 13][i] }); item(132 + i, n + ' spade', { ...o, tool: 'shovel', dmg: 2 + i }); });
item(136, 'Sling', { max: 1, dur: 300 }); item(137, 'Silk coat', { max: 1, arm: .2, dur: 120 }); item(138, 'Copper coat', { max: 1, arm: .4, dur: 260 }); item(139, 'Starmetal coat', { max: 1, arm: .62, dur: 800 });
item(140, 'Root ember', { max: 1 }); item(141, 'Frost ember', { max: 1 }); item(142, 'Deep ember', { max: 1 }); item(143, 'Dawnwing', { max: 1 }); item(144, 'Lampbell salve', { heal: 45 }); item(145, 'Coral berries', { food: 9 }); item(146, 'Lightshot');
for (const b of [7, 9, 18, 20, 25, 32, 36, 62]) I[b].fuel = b === 9 ? 10 : 16;
const GROUP = { log: [7, 32, 36], silk: [52, 53, 54, 55] }, GN = { log: 'Any log', silk: 'Any silk block' };
const REC = []; const rec = (out, n, inp, bench) => REC.push({ out, n, inp, bench });
rec(9, 4, [['log', 1]]); rec(101, 4, [[9, 2]]); rec(18, 1, [[9, 4]]); rec(22, 4, [[101, 1], [102, 1]]); rec(22, 2, [[101, 1], [107, 1]]);
rec(120, 1, [[9, 3], [101, 2]], 1); rec(124, 1, [[9, 3], [101, 2]], 1); rec(128, 1, [[9, 2], [101, 1]], 1); rec(132, 1, [[9, 1], [101, 2]], 1);
rec(121, 1, [[4, 3], [101, 2]], 1); rec(125, 1, [[4, 3], [101, 2]], 1); rec(129, 1, [[4, 2], [101, 1]], 1); rec(133, 1, [[4, 1], [101, 2]], 1);
rec(19, 1, [[4, 8]], 1); rec(20, 1, [[9, 8]], 1); rec(21, 1, [['silk', 2], [9, 3]], 1); rec(52, 1, [[108, 3]]);
rec(122, 1, [[104, 3], [101, 2]], 1); rec(126, 1, [[104, 3], [101, 2]], 1); rec(130, 1, [[104, 2], [101, 1]], 1); rec(134, 1, [[104, 1], [101, 2]], 1);
rec(123, 1, [[106, 3], [101, 2]], 1); rec(127, 1, [[106, 3], [101, 2]], 1); rec(131, 1, [[106, 2], [101, 1]], 1); rec(135, 1, [[106, 1], [101, 2]], 1);
rec(136, 1, [[101, 3], [108, 2]], 1); rec(146, 6, [[107, 1], [101, 1]]); rec(146, 4, [[114, 1], [4, 1]]);
rec(137, 1, [[108, 7]], 1); rec(138, 1, [[104, 7]], 1); rec(139, 1, [[106, 7]], 1);
rec(113, 1, [[112, 3]]); rec(144, 1, [[27, 2], [145, 2]]);
rec(23, 1, [[107, 4]], 1); rec(24, 4, [[101, 5]], 1); rec(25, 2, [[9, 5]], 1); rec(51, 4, [[3, 4]], 1); rec(61, 4, [[4, 2]], 1); rec(62, 4, [[9, 2]], 1); rec(58, 2, [[5, 4]]);
rec(53, 2, [[52, 2], [145, 1]]); rec(54, 2, [[52, 2], [114, 1]]); rec(55, 2, [[52, 2], [27, 1]]);
const SMELT = { 103: 104, 105: 106, 109: 110, 5: 10, 4: 3 }, SMT = 5;

/* ---------- state ---------- */
let S = null, slot = 0, running = false, paused = false, wk = null, chunks = new Map(), mobs = [], drops = [], shots = [], parts = [], boss = null, ui = null, held = 0, sel = null, loading = false, deadLock = false;
const P = { p: [0, 0, 0], v: [0, 0, 0], w: .3, h: 1.8, g: false, fall: 0, air: 100, cd: 0, eat: 0, bob: 0, swing: 0, hurt: 0, fly: false };
const newState = (seed, mode, diff) => ({ v: 1, seed, mode, diff, time: .06, day: 1, play: 0, dim: 0, pos: [.5, G + 1.01, 12.5], yaw: 0, pitch: -.05, hp: 100, food: 100, inv: Array(36).fill(null), arm: null, spawn: null, have: {}, sock: 0, be: {}, crops: {}, wd: {}, won: false, sat: null, stats: { dug: 0, built: 0, slain: 0, falls: 0 }, edits: {} });
const ck = (d, x, z) => d + ',' + x + ',' + z, bk = (x, y, z) => S.dim + ',' + x + ',' + y + ',' + z;
const chunkAt = (x, z) => chunks.get(ck(S.dim, x >> 4, z >> 4));
function getB(x, y, z) { if (y < 0) return S.dim ? 0 : 13; if (y >= H) return 0; const c = chunkAt(x, z); return c ? c.blocks[(x & 15) + (z & 15) * 16 + y * 256] : 13; }
function lightAt(x, y, z) { x = fl(x); y = fl(y); z = fl(z); if (y >= H) return [15, 0]; const c = chunkAt(x, z); if (!c || y < 0) return [15, 0]; const l = c.light[(x & 15) + (z & 15) * 16 + y * 256]; return [l >> 4, l & 15]; }
function setB(x, y, z, id) {
  if (y < 0 || y >= H) return; const c = chunkAt(x, z), i = (x & 15) + (z & 15) * 16 + y * 256; if (!c) return;
  c.blocks[i] = id; const k = ck(S.dim, x >> 4, z >> 4); (S.edits[k] || (S.edits[k] = {}))[i] = id;
  wk.postMessage({ t: 'set', d: S.dim, x, y, z, id });
}
const sites = () => { const s = Math.abs(S.seed) % 628 / 100, at = (r, o) => [Math.round(Math.cos(s + o) * r), Math.round(Math.sin(s + o) * r)]; return [[0, 0], at(78, 0), at(125, 2.1), at(150, 4.2)]; };
const builder = () => S.mode === 'build';

/* ---------- saving ---------- */
function save() { if (!S || deadLock) return true; S.pos = P.p.map(v => +v.toFixed(2)); return store.set('lf-w' + slot, S); }
addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); clearInput(); if (running && !ui) openUI('pause'); } });
window.claude?.hot?.snapshot(() => { save(); return {}; });

/* ---------- sound ---------- */
let AC = null, nz = null;
function audio() { if (AC) { if (AC.state !== 'running') AC.resume().catch(() => { }); return; } try { AC = new (window.AudioContext || window.webkitAudioContext)(); nz = AC.createBuffer(1, AC.sampleRate * .5, AC.sampleRate); const d = nz.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } catch { AC = null; } }
function noise(f, t, v, q = 1) { if (!AC || !opt.sound) return; const s = AC.createBufferSource(), b = AC.createBiquadFilter(), g = AC.createGain(), n = AC.currentTime; s.buffer = nz; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.001, n + t); s.connect(b).connect(g).connect(AC.destination); s.start(n, Math.random() * .2, t); }
function tone(f, f2, t, v, type = 'square', at = 0) { if (!AC || !opt.sound && type !== 'sine') return; const o = AC.createOscillator(), g = AC.createGain(), n = AC.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), n + t); g.gain.setValueAtTime(.0001, n); g.gain.linearRampToValueAtTime(v, n + Math.min(.03, t / 4)); g.gain.exponentialRampToValueAtTime(.0001, n + t); o.connect(g).connect(AC.destination); o.start(n); o.stop(n + t + .02); }
const snd = { dig: b => noise(b && b.tool === 'pick' ? 1500 : b && b.tool === 'axe' ? 700 : 380, .1, .35), brk: b => { noise(b.tool === 'pick' ? 1100 : 450, .22, .6); }, put: () => { noise(520, .1, .5); tone(170, 110, .08, .12); }, hit: () => { noise(800, .1, .4); tone(220, 90, .12, .15); }, ouch: () => tone(320, 110, .22, .2, 'sawtooth'), pop: () => tone(500, 900, .08, .1), eat: () => { noise(900, .08, .4); setTimeout(() => noise(700, .08, .4), 130); }, make: () => { tone(440, 440, .1, .1, 'triangle'); tone(660, 660, .16, .1, 'triangle', .09); }, big: () => [262, 330, 392, 523].forEach((f, i) => tone(f, f, .5, .14, 'triangle', i * .13)), roar: () => { tone(150, 45, .9, .3, 'sawtooth'); noise(250, .8, .5); }, zap: () => tone(880, 260, .16, .1) };
let musT = 12;
function music(dt) { if (!AC || !opt.music) return; if ((musT -= dt) > 0) return; const sc = S.dim ? [110, 131, 147, 175, 196] : isNight() ? [147, 175, 220, 262, 294] : [220, 262, 294, 392, 440, 523]; let t = 0; const n = S.dim ? 10 : 7; for (let i = 0; i < n; i++) { const f = sc[Math.random() * sc.length | 0]; tone(f, f, 2.8, .055, 'sine', t); tone(f * 2, f * 2, 1.4, .016, 'sine', t + .02); t += [.6, .9, 1.2][Math.random() * 3 | 0]; } musT = t + (S.dim ? 2 : rnd(26, 12)); }

/* ---------- renderer ---------- */
const cv = $('gl'), gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
if (!gl) $('menu').innerHTML = '<h1>Lumenfall</h1><p>This browser has no WebGL 2, which the game needs. It runs in Safari on any iPhone with iOS 15 or later.</p>';
let prT, prD, prS, tex, quadIdx, dynVB, dynVAO, emptyVAO, scale = Math.min(devicePixelRatio || 1, 2);
const layerOf = {}; T.forEach((n, i) => layerOf[n] = i); const itemLayer = {}; let nL = T.length; for (const id in ART.items) itemLayer[id] = nL++;
function prog(vs, fs) { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2DArray;\n' + s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i).name; u[a] = gl.getUniformLocation(p, a); } return { p, u }; }
function initGL() {
  const lightFn = 'vec3 lit(float s,float b,float d,float t){float k=s*s*.75+s*.25;vec3 sun=mix(vec3(.20,.22,.42),vec3(1.,.97,.92),d)*k;vec3 bl=vec3(1.05,.82,.58)*(b*b*.8+b*.2)*(1.+.03*sin(t*7.));return max(sun,bl)+vec3(.045,.04,.07);}';
  prT = prog(`layout(location=0)in vec4 a;layout(location=1)in vec4 b;layout(location=2)in vec4 c;uniform mat4 M;uniform vec3 O,E;uniform float D,Ti,K;out vec3 uv;out vec3 L;out float F;${lightFn}
  void main(){vec3 p=a.xyz/16.+O;float fl=c.y*255.;if(fl>1.5&&fl<2.5&&b.y<.03)p.xz+=.05*sin(Ti*1.7+p.xz*2.);if(fl>3.5&&fract(p.y)>.5)p.y+=.05*sin(Ti*1.5+p.x+p.z)-.03;uv=vec3(b.xy*255./16.,a.w);L=fl>.5&&fl<1.5?vec3(1.05):lit(b.z,b.w,D,Ti)*c.x;L+=K;F=distance(p,E);gl_Position=M*vec4(p,1.);}`,
    'in vec3 uv;in vec3 L;in float F;uniform sampler2DArray X;uniform vec3 fog;uniform vec2 fr;uniform float A,Ti;out vec4 o;void main(){vec2 q=uv.xy;if(A<1.)q+=vec2(0.,floor(Ti*3.)/16.);vec4 t=texture(X,vec3(q,uv.z));if(t.a<.5)discard;o=vec4(mix(t.rgb*L,fog,smoothstep(fr.x,fr.y,F)),mix(A,1.,smoothstep(fr.x,fr.y,F)));}');
  prD = prog('layout(location=0)in vec3 a;layout(location=1)in vec3 b;layout(location=2)in vec3 c;uniform mat4 M;uniform vec3 E;out vec3 uv,L;out float F;void main(){uv=b;L=c;F=distance(a,E);gl_Position=M*vec4(a,1.);}',
    'in vec3 uv,L;in float F;uniform sampler2DArray X;uniform vec3 fog;uniform vec2 fr;out vec4 o;void main(){vec4 t=texture(X,uv);if(t.a<.5)discard;o=vec4(mix(t.rgb*L,fog,smoothstep(fr.x,fr.y,F)),1.);}');
  prS = prog('out vec2 q;void main(){q=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(q,.9999,1.);}',
    `in vec2 q;uniform vec3 R,U,V,sun,top,hor;uniform vec2 tn;uniform float D,Ti,dim;out vec4 o;float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.54);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){vec3 d=normalize(V+R*q.x*tn.x+U*q.y*tn.y);float y=d.y;vec3 c=mix(hor,top,smoothstep(0.,.55,y));
    vec3 a=normalize(cross(vec3(0,0,1),sun)),b=cross(sun,a);vec2 s=vec2(dot(d,a),dot(d,b));float f=dot(d,sun);
    if(f>0.){vec2 g=floor(s*90.)/90.;float m=abs(g.x)+abs(g.y);float e=dim>.5?1.6:1.;m/=e;if(m<.15&&m>.095)c=dim>.5?vec3(1.,.42,.35):vec3(1.,.93,.66);else if(m<.055)c=dim>.5?vec3(.1,.03,.14):vec3(1.,.98,.86);else c+=vec3(1.,.55,.3)*.28*exp(-length(s)*5.)*max(D,dim);}
    if(f<0.){vec2 g=floor(s*90.)/90.;if(max(abs(g.x),abs(g.y))<.07&&max(abs(g.x-.035),abs(g.y-.035))>.06)c=mix(c,vec3(.86,.82,1.),1.-D);}
    if(y>0.){vec2 g=floor(d.xz/(y+.12)*60.);if(h(g)>.9965)c+=vec3(.8,.8,1.)*(1.-D)*(.6+.4*sin(Ti+g.x));
    if(dim<.5&&y>.03){vec2 w=floor((d.xz/y*3.+Ti*.02)*5.)/5.;float k=n(w*.7)*.7+n(w*1.9)*.3;c=mix(c,mix(hor,vec3(1.),.55*D+.05),step(.6,k)*smoothstep(.03,.2,y)*.7);}}
    o=vec4(c,1.);}`);
  tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 5, gl.RGBA8, 16, 16, nL);
  const put = (c, l) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, l, 16, 16, 1, gl.RGBA, gl.UNSIGNED_BYTE, c.getContext('2d').getImageData(0, 0, 16, 16));
  for (const n of T) put(ART.tiles[n], layerOf[n]); for (const id in itemLayer) put(ART.items[id], itemLayer[id]);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAX_LOD, 3);
  const n = 60000, ix = new Uint32Array(n * 6); for (let i = 0; i < n; i++) ix.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
  quadIdx = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, quadIdx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
  emptyVAO = gl.createVertexArray(); dynVAO = gl.createVertexArray(); gl.bindVertexArray(dynVAO); dynVB = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, dynVB);
  for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12); } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, quadIdx); gl.bindVertexArray(null);
}
function mkMesh(buf) {
  if (!buf.byteLength) return null; const va = gl.createVertexArray(), vb = gl.createBuffer(); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.SHORT, false, 16, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 16, 8); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 16, 12);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, quadIdx); gl.bindVertexArray(null); return { va, vb, n: buf.byteLength / 64 * 6 };
}
const freeMesh = m => { if (m) { gl.deleteVertexArray(m.va); gl.deleteBuffer(m.vb); } };
const dropChunk = (k, c) => { freeMesh(c.m); freeMesh(c.wm); chunks.delete(k); };
function onChunk(m) {
  if (!S || m.g !== wgen || m.d !== S.dim) return; const far = Math.max(Math.abs(m.cx - vcx), Math.abs(m.cz - vcz)); if (far > vr + 2) return;
  const k = ck(m.d, m.cx, m.cz); let c = chunks.get(k);
  if (c) { freeMesh(c.m); freeMesh(c.wm); } // keep c.blocks: the main copy already holds newer edits
  else { chunks.set(k, c = { cx: m.cx, cz: m.cz, blocks: m.blocks }); const e = S.edits[k]; if (e) for (const i in e) c.blocks[i] = e[i]; }
  c.light = m.light; c.m = mkMesh(m.sv); c.wm = mkMesh(m.wv); c.top = m.top;
}
let vcx = 1e9, vcz = 1e9, vr = 0, vd = -1;
function view(force) {
  const x = fl(P.p[0]) >> 4, z = fl(P.p[2]) >> 4; if (!force && x === vcx && z === vcz && vr === opt.view && vd === S.dim) return;
  if (vd !== S.dim) for (const [k, c] of chunks) dropChunk(k, c);
  vcx = x; vcz = z; vr = opt.view; vd = S.dim;
  for (const [k, c] of chunks) if (Math.max(Math.abs(c.cx - x), Math.abs(c.cz - z)) > vr + 2) dropChunk(k, c);
  wk.postMessage({ t: 'view', d: S.dim, x, z, r: vr });
}
function startWorker() {
  if (wk) return;
  const local = () => { const h = core(m => onChunk(m), defs); wk = { postMessage: m => h(m) }; };
  try {
    const src = defs + ';' + core + ';const h=core((m,t)=>postMessage(m,t),defs);onmessage=e=>h(e.data)', w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    w.onmessage = e => onChunk(e.data); w.onerror = () => { if (wk !== w) return; local(); if (S) { sendInit(); vd = -1; view(1); } }; wk = w;
  } catch { local(); }
}
let wgen = 0; const sendInit = () => wk.postMessage({ t: 'init', g: ++wgen, seed: S.seed, edits: Object.entries(S.edits).map(([k, e]) => [k, Object.entries(e).map(([i, v]) => [+i, v])]) });

/* dynamic geometry: creatures, drops, particles, held item */
let dy = new Float32Array(36 * 9000), dn = 0;
const PV = [[1, 0, 1, 0, 0, -1, 0, 1, 0, .72], [0, 0, 0, 0, 0, 1, 0, 1, 0, .72], [0, 1, 1, 1, 0, 0, 0, 0, -1, 1], [0, 0, 0, 1, 0, 0, 0, 0, 1, .55], [0, 0, 1, 1, 0, 0, 0, 1, 0, .86], [1, 0, 0, -1, 0, 0, 0, 1, 0, .86]];
const vtx = (x, y, z, u, v, l, c, s) => { if (dn + 9 > dy.length) return; dy[dn++] = x; dy[dn++] = y; dy[dn++] = z; dy[dn++] = u; dy[dn++] = v; dy[dn++] = l; dy[dn++] = c[0] * s; dy[dn++] = c[1] * s; dy[dn++] = c[2] * s; };
// m = row-major 3x4 affine
const I34 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const mul = (a, b) => { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o.push(a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0)); return o; };
const mT = (m, x, y, z) => mul(m, [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]), mY = (m, a) => { const c = Math.cos(a), s = Math.sin(a); return mul(m, [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]); }, mX = (m, a) => { const c = Math.cos(a), s = Math.sin(a); return mul(m, [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]); }, mZ = (m, a) => { const c = Math.cos(a), s = Math.sin(a); return mul(m, [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]); }, mS = (m, k, j = k, l = k) => mul(m, [k, 0, 0, 0, 0, j, 0, 0, 0, 0, l, 0]);
function box(m, x0, y0, z0, x1, y1, z1, tl, col, front) {
  for (let f = 0; f < 6; f++) { const q = PV[f], l = f === 4 && front !== undefined ? front : Array.isArray(tl) ? tl[f === 2 ? 0 : f === 3 ? 2 : 1] : tl; for (let c = 0; c < 4; c++) { const a = c === 1 || c === 2 ? 1 : 0, b = c > 1 ? 1 : 0, x = q[0] + q[3] * a + q[6] * b ? x1 : x0, y = q[1] + q[4] * a + q[7] * b ? y1 : y0, z = q[2] + q[5] * a + q[8] * b ? z1 : z0; vtx(m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11], a, 1 - b, l, col, q[9]); } }
}
function plate(m, w, h, l, col) { for (const [x, y, u, v] of [[0, -h / 2, 0, 1], [w, -h / 2, 1, 1], [w, h / 2, 1, 0], [0, h / 2, 0, 0]]) vtx(m[0] * x + m[1] * y + m[3], m[4] * x + m[5] * y + m[7], m[8] * x + m[9] * y + m[11], u, v, l, col, 1); }
function drawItem(m, id, s, col) { const b = B[id]; if (b && b.s !== 1 && b.s !== 4 && b.s !== 5) { const x = b.box || [0, 0, 0, 16, 16, 16]; box(mS(m, s / 16), x[0] - 8, x[1] - 8, x[2] - 8, x[3] - 8, x[4] - 8, x[5] - 8, b.ti, col); } else { const l = b ? b.ti[1] : itemLayer[id]; for (let k = -1; k < 2; k++) plate(mT(m, -s * .7, 0, k * s * .035), s * 1.4, s * 1.4, l, col.map(c => c * (k ? 1 : .75))); } }

let mats = {}, fovK = 1;
function camera(fov, asp, nr, fr) {
  const cy = Math.cos(S.yaw), sy = Math.sin(S.yaw), cp = Math.cos(S.pitch), sp = Math.sin(S.pitch), f = [-sy * cp, sp, -cy * cp], r = [cy, 0, -sy], u = [sy * sp, cp, cy * sp], t = Math.tan(fov / 2), e = eye();
  const a = 1 / (t * asp), b = 1 / t, c = (fr + nr) / (nr - fr), d = 2 * fr * nr / (nr - fr), dt = v => -(v[0] * e[0] + v[1] * e[1] + v[2] * e[2]);
  const V = [r, u, f.map(v => -v)], tr = [dt(r), dt(u), -dt(f)], M = new Float32Array(16);
  for (let i = 0; i < 3; i++) { M[i * 4] = V[0][i] * a; M[i * 4 + 1] = V[1][i] * b; M[i * 4 + 2] = V[2][i] * c; M[i * 4 + 3] = -V[2][i]; } M[12] = tr[0] * a; M[13] = tr[1] * b; M[14] = tr[2] * c + d; M[15] = -tr[2];
  const N = new Float32Array(16); N[0] = a; N[5] = b; N[10] = c; N[11] = -1; N[14] = d;
  mats = { M, N, f, r, u, e, tx: t * asp, ty: t };
}
const eye = () => [P.p[0], P.p[1] + (sneak ? 1.42 : 1.62) + Math.sin(P.bob * 2) * .035, P.p[2]];
const sunAng = () => S.time < .6 ? S.time / .6 * Math.PI : Math.PI + (S.time - .6) / .4 * Math.PI, dayK = () => S.dim ? .55 : clamp((Math.sin(sunAng()) + .12) / .34, 0, 1), isNight = () => !S.dim && dayK() < .25;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
let flash = 0, T0 = 0;
function render(dt) {
  const w = cv.clientWidth, h = cv.clientHeight, W = Math.round(w * scale), Hh = Math.round(h * scale); if (cv.width !== W || cv.height !== Hh) { cv.width = W; cv.height = Hh; }
  gl.viewport(0, 0, W, Hh); const asp = w / h, base = asp < 1 ? 1.32 : 1.13; fovK += ((sprint ? 1.09 : 1) - fovK) * Math.min(1, dt * 8);
  camera(base * fovK, asp, .06, 420);
  const d = dayK(), sa = sunAng(), dusk = S.dim ? 0 : clamp(1 - Math.abs(Math.sin(sa)) * 3.2, 0, 1), sun = S.dim ? [0, .5, -.866] : [Math.cos(sa), Math.sin(sa), .18]; const sl = Math.hypot(...sun); for (let i = 0; i < 3; i++)sun[i] /= sl;
  let top = mix([.05, .04, .14], [.42, .5, .86], d), hor = mix([.13, .1, .27], [.86, .8, .93], d); hor = mix(hor, [1, .58, .45], dusk * .8); top = mix(top, [.45, .3, .6], dusk * .5); if (S.dim) { top = [.09, .03, .15]; hor = [.36, .11, .27]; }
  const e = mats.e, inn = getB(fl(e[0]), fl(e[1]), fl(e[2])), far = opt.view * 16; let fog = hor, fr = [far * .6, far * .98]; if (S.dim) fr = [50, 130]; if (inn === 11) { fog = mix([.02, .12, .16], [.08, .42, .44], d); fr = [0, 22]; } if (inn === 12) { fog = [1, .5, .1]; fr = [0, 3]; }
  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.useProgram(prS.p); let u = prS.u; gl.uniform3fv(u.R, mats.r); gl.uniform3fv(u.U, mats.u); gl.uniform3fv(u.V, mats.f); gl.uniform3fv(u.sun, sun); gl.uniform3fv(u.top, inn === 11 ? fog : top); gl.uniform3fv(u.hor, fog); gl.uniform2f(u.tn, mats.tx, mats.ty); gl.uniform1f(u.D, d); gl.uniform1f(u.Ti, T0); gl.uniform1f(u.dim, S.dim); gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.CULL_FACE); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
  gl.useProgram(prT.p); u = prT.u; gl.uniformMatrix4fv(u.M, false, mats.M); gl.uniform3fv(u.E, e); gl.uniform1f(u.D, S.dim ? .5 : d); gl.uniform1f(u.Ti, T0); gl.uniform1f(u.K, flash); gl.uniform3fv(u.fog, fog); gl.uniform2fv(u.fr, fr); gl.uniform1f(u.A, 1);
  const vis = [];
  for (const c of chunks.values()) { const x = c.cx * 16 + 8 - e[0], z = c.cz * 16 + 8 - e[2], y = c.top / 2 - e[1], rad = 11.5 + c.top / 2, z1 = x * mats.f[0] + y * mats.f[1] + z * mats.f[2], x1 = x * mats.r[0] + z * mats.r[2]; if (z1 < -rad) continue; if (Math.abs(x1) > z1 * mats.tx + rad * Math.hypot(1, mats.tx)) continue; c.q = x * x + z * z; vis.push(c); }
  vis.sort((a, b) => a.q - b.q);
  for (const c of vis) if (c.m) { gl.uniform3f(u.O, c.cx * 16, 0, c.cz * 16); gl.bindVertexArray(c.m.va); gl.drawElements(gl.TRIANGLES, c.m.n, gl.UNSIGNED_INT, 0); }
  dn = 0; buildDyn(d); const dd = () => { gl.bindVertexArray(dynVAO); gl.bindBuffer(gl.ARRAY_BUFFER, dynVB); gl.bufferData(gl.ARRAY_BUFFER, dy.subarray(0, dn), gl.DYNAMIC_DRAW); gl.drawElements(gl.TRIANGLES, dn / 36 * 6, gl.UNSIGNED_INT, 0); };
  gl.disable(gl.CULL_FACE); gl.useProgram(prD.p); u = prD.u; gl.uniformMatrix4fv(u.M, false, mats.M); gl.uniform3fv(u.E, e); gl.uniform3fv(u.fog, fog); gl.uniform2fv(u.fr, fr); if (dn) dd();
  gl.enable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.useProgram(prT.p); gl.uniform1f(prT.u.A, .72);
  for (let i = vis.length - 1; i >= 0; i--) { const c = vis[i]; if (c.wm) { gl.uniform3f(prT.u.O, c.cx * 16, 0, c.cz * 16); gl.bindVertexArray(c.wm.va); gl.drawElements(gl.TRIANGLES, c.wm.n, gl.UNSIGNED_INT, 0); } }
  gl.disable(gl.BLEND); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.CULL_FACE); gl.useProgram(prD.p); gl.uniformMatrix4fv(prD.u.M, false, mats.N); gl.uniform3f(prD.u.E, 0, 0, 0); gl.uniform2f(prD.u.fr, 90, 99);
  dn = 0; const it = S.inv[held], sw = Math.sin(P.swing * Math.PI), col = shade(e, d), bx = Math.min(.42, mats.tx * .55); let m = mT(I34, bx - sw * .16, -.42 + Math.sin(P.bob) * .012 + sw * .12, -.8 - sw * .12);
  if (it) { const flat = !B[it.id] || B[it.id].s === 1; m = mY(m, flat ? -.9 : .6); m = mX(m, -sw * 1.1); if (flat) m = mZ(m, .15); drawItem(m, it.id, flat ? .3 : .26, col); } else { m = mX(mY(m, .35), -.5 - sw); box(m, -.07, -.09, -.35, .07, .05, .32, layerOf.skin, col); } dd(); gl.bindVertexArray(null);
}
function shade(p, d) { const [s, b] = lightAt(p[0], p[1], p[2]), k = s / 15, j = b / 15, a = mix([.2, .22, .42], [1, .97, .92], S.dim ? .5 : d), q = k * k * .75 + k * .25, r = j * j * .8 + j * .2; return [Math.max(a[0] * q, 1.05 * r) + .06 + flash, Math.max(a[1] * q, .82 * r) + .055 + flash, Math.max(a[2] * q, .58 * r) + .08 + flash]; }

/* ---------- physics ---------- */
const bh = b => b.box ? b.box[4] / 16 : 1;
function hits(x, y, z, w, h) { for (let i = fl(x - w); i <= fl(x + w); i++) for (let k = fl(z - w); k <= fl(z + w); k++) for (let j = fl(y); j <= fl(y + h); j++) { const b = B[getB(i, j, k)]; if (b && b.solid && y < j + bh(b) && y + h > j) return true; } return false; }
function slide(e, ax, d) {
  const p = e.p, t = p.slice(); t[ax] += d; if (!hits(t[0], t[1], t[2], e.w, e.h)) { p[ax] = t[ax]; return false; }
  if (ax !== 1 && e.g && !hits(t[0], t[1] + .55, t[2], e.w, e.h)) { p[ax] = t[ax]; p[1] += .55; for (let i = 0; i < 11 && !hits(p[0], p[1] - .05, p[2], e.w, e.h); i++) p[1] -= .05; return false; }
  let a = 0, b = 1; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; t[ax] = p[ax] + d * m; if (hits(t[0], t[1], t[2], e.w, e.h)) b = m; else a = m; } p[ax] += d * a; return true;
}
function phys(e, dt) { const n = Math.ceil(Math.max(Math.abs(e.v[0]), Math.abs(e.v[1]), Math.abs(e.v[2])) * dt / .4) || 1; let wall = false, g = false; for (let i = 0; i < n; i++) { if (slide(e, 0, e.v[0] * dt / n)) wall = true; if (slide(e, 2, e.v[2] * dt / n)) wall = true; if (slide(e, 1, e.v[1] * dt / n)) { if (e.v[1] < 0) g = true; e.v[1] = 0; } } e.g = g; return wall; }
const inB = e => getB(fl(e.p[0]), fl(e.p[1] + .4), fl(e.p[2]));
function ray(o, d, max, test) { let [x, y, z] = o.map(fl); const st = d.map(Math.sign), td = d.map(v => v ? Math.abs(1 / v) : 1e9), t = d.map((v, i) => v ? ((v > 0 ? [x, y, z][i] + 1 - o[i] : o[i] - [x, y, z][i]) * td[i]) : 1e9); let n = [0, 0, 0], q = 0; for (let i = 0; i < 90; i++) { const id = getB(x, y, z); if (test(id, x, y, z, q)) return { x, y, z, id, n, t: q }; const a = t[0] < t[1] ? (t[0] < t[2] ? 0 : 2) : (t[1] < t[2] ? 1 : 2); q = t[a]; if (q > max) return null; n = [0, 0, 0]; n[a] = -st[a]; if (a === 0) x += st[0]; else if (a === 1) y += st[1]; else z += st[2]; t[a] += td[a]; } return null; }
const pickRay = d => { const o = eye(); return ray(o, d, 5, (id, x, y, z) => { const b = B[id]; if (!id || b.s === 3) return false; if (b.box && b.s === 2) { const t = [0, 1, 2].map(i => { const q = [x, y, z][i], a = (q + b.box[i] / 16 - o[i]) / (d[i] || 1e-9), c = (q + b.box[i + 3] / 16 - o[i]) / (d[i] || 1e-9); return [Math.min(a, c), Math.max(a, c)]; }); return Math.max(t[0][0], t[1][0], t[2][0]) <= Math.min(t[0][1], t[1][1], t[2][1]); } return true; }); };
const dirAt = pt => { if (!pt) return mats.f; const x = pt[0] / cv.clientWidth * 2 - 1, y = 1 - pt[1] / cv.clientHeight * 2, d = [0, 1, 2].map(i => mats.f[i] + mats.r[i] * x * mats.tx + mats.u[i] * y * mats.ty), l = Math.hypot(...d); return d.map(v => v / l); };
function pickMob(d, max) { const o = eye(); let best = null, bt = max; for (const m of boss ? [...mobs, boss] : mobs) { const pad = .15, a = [m.p[0] - m.w - pad - o[0], m.p[1] - o[1], m.p[2] - m.w - pad - o[2]], b = [m.p[0] + m.w + pad - o[0], m.p[1] + m.h + pad - o[1], m.p[2] + m.w + pad - o[2]]; let t0 = 0, t1 = bt; for (let i = 0; i < 3; i++) { const q = d[i] || 1e-9, u = a[i] / q, v = b[i] / q; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); } if (t0 <= t1) { best = m; bt = t0; } } return best && { m: best, t: bt }; }

/* ---------- inventory ---------- */
const count = id => { const g = GROUP[id] || [id]; return S.inv.reduce((n, s) => n + (s && g.includes(s.id) ? s.n : 0), 0); };
function give(id, n = 1, d, arr = S.inv) { if (arr === S.inv) S.have[id] = 1; const mx = I[id].max; for (const s of arr) if (n && s && s.id === id && s.n < mx && mx > 1) { const k = Math.min(n, mx - s.n); s.n += k; n -= k; } for (let i = 0; i < arr.length && n; i++) if (!arr[i]) { const k = Math.min(n, mx); arr[i] = { id, n: k }; if (I[id].dur) arr[i].d = d ?? I[id].dur; n -= k; } hot(); return n; }
function take(id, n) { const g = GROUP[id] || [id]; for (let i = 35; i >= 0 && n; i--) { const s = S.inv[i]; if (s && g.includes(s.id)) { const k = Math.min(n, s.n); s.n -= k; n -= k; if (!s.n) S.inv[i] = null; } } hot(); }
const useOne = () => { if (builder()) return; const s = S.inv[held]; if (s && --s.n <= 0) S.inv[held] = null; hot(); };
function wear(n = 1) { const s = S.inv[held]; if (!s || s.d === undefined || builder()) return; s.d -= n; if (s.d <= 0) { toast(I[s.id].n + ' broke'); S.inv[held] = null; noise(1800, .2, .5); } hot(); }
function spill(id, n, x, y, z, d) { drops.push({ id, n, d, p: [x, y, z], v: [rnd(1.5, -1.5), 3, rnd(1.5, -1.5)], w: .12, h: .25, t: 0 }); }

/* ---------- blocks: dig, place, use ---------- */
function burst(x, y, z, l, n = 10) { for (let i = 0; i < n && parts.length < 160; i++) parts.push({ p: [x + rnd(), y + rnd(), z + rnd()], v: [rnd(2, -2), rnd(4, 1), rnd(2, -2)], l, t: rnd(.7, .3), u: rnd(.8), k: rnd(.8), s: rnd(.12, .06) }); }
function dig(x, y, z, free) {
  const id = getB(x, y, z), b = B[id], it = S.inv[held] && I[S.inv[held].id], tool = it && it.tool, tier = it && it.tier || 0; if (!id) return;
  snd.brk(b); burst(x, y, z, b.ti[1], 14); S.stats.dug++;
  const key = bk(x, y, z), e = S.be[key];
  if (e) { for (const s of [...(e.inv || []), e.in, e.out]) if (s) spill(s.id, s.n, x + .5, y + .5, z + .5, s.d); delete S.be[key]; if (id === 56) S.sat = null; } delete S.crops[key];
  let to = 0; for (const [i, j, k] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]]) if (y <= SEA && getB(x + i, y + j, z + k) === 11 && !S.dim) to = 11;
  setB(x, y, z, to);
  if (!free && !builder() && (!b.tier || (tool === 'pick' && tier >= b.tier))) {
    let q = b.drop, n = 1; if (id === 17) n = 2 + (Math.random() * 2 | 0); if (id === 31) { spill(111, 1 + (Math.random() * 3 | 0), x + .5, y + .4, z + .5); n = 2; } if (id === 8 || id === 33 || id === 35) { q = Math.random() < .1 ? 59 : Math.random() < .13 ? 145 : id === 35 ? 35 : 0; } if (id === 28) q = Math.random() < .45 ? 111 : 0;
    if (q) spill(q, n, x + .5, y + .4, z + .5);
  }
  if (id === 25 || id === 26) for (const j of [-1, 1]) if ([25, 26].includes(getB(x, y + j, z))) setB(x, y + j, z, 0);
  const a = B[getB(x, y + 1, z)]; if (a.sup === 1) dig(x, y + 1, z);
  for (const [i, k] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (getB(x + i, y, z + k) === 24 && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(q => B[getB(x + i + q[0], y, z + k + q[1])].full)) dig(x + i, y, z + k);
  for (let j = y; getB(x, j + 1, z) === 5; j++) { let t = j; while (t > 0 && [0, 11].includes(getB(x, t - 1, z))) t--; setB(x, j + 1, z, 0); setB(x, t, z, 5); }
}
const digTime = b => { if (builder()) return .12; if (b.h > 1e6) return Infinity; const it = S.inv[held] && I[S.inv[held].id], ok = it && it.tool === b.tool, tier = it && it.tier || 0; if (b.seal && !(ok && tier >= b.tier)) return Infinity; return b.h / (ok ? it.sp : 1) * (b.tier && !(ok && tier >= b.tier) ? 2.5 : 1); };
let mine = null;
function mineAt(d, dt) {
  const mb = pickMob(d, 4); if (mb) { mine = null; const wall = pickRay(d); if (!wall || wall.t > mb.t) { strike(mb.m); return; } }
  const h = pickRay(d); if (!h) { mine = null; return; } const b = B[h.id];
  if (!mine || mine.x !== h.x || mine.y !== h.y || mine.z !== h.z) mine = { x: h.x, y: h.y, z: h.z, t: 0, s: 0 };
  const T = digTime(b); if (T === Infinity) { if (b.seal) toast('This seal only yields to ' + b.seal); else if (!mine.s) toast(b.n + ' will not budge'); mine.s = 1; return; }
  mine.t += dt / T; mine.s -= dt; P.swing = P.swing > 0 ? P.swing : 1; if (mine.s <= 0) { mine.s = .22; snd.dig(b); burst(h.x + h.n[0] * .5, h.y + h.n[1] * .5, h.z + h.n[2] * .5, b.ti[1], 2); }
  if (mine.t >= 1) { dig(h.x, h.y, h.z); const it = S.inv[held]; if (it && I[it.id].tool && b.h > .15) wear(); mine = null; P.food2 = (P.food2 || 0) + .05; }
}
function strike(m) {
  if (P.cd > 0) return; P.cd = .42; P.swing = 1; const it = S.inv[held] && I[S.inv[held].id]; let d = it && it.dmg || 2; if (P.v[1] < -1 && !P.g) { d *= 1.4; burst(m.p[0] - .5, m.p[1] + 1, m.p[2] - .5, layerOf.flame, 6); } if (it && it.dmg) wear(it.tool === 'blade' ? 1 : 2); damage(m, d, mats.f);
}
function useAt(d) {
  if (P.cd > 0 || !d) return; const s = S.inv[held], it = s && I[s.id]; P.cd = .22;
  const mb = pickMob(d, 4), h = pickRay(d);
  if (mb && (!h || h.t > mb.t)) { if (mb.m.k === 'snail' && !(mb.m.comb > S.play)) { mb.m.comb = S.play + 90; spill(108, 2, mb.m.p[0], mb.m.p[1] + 1, mb.m.p[2]); snd.pop(); toast('The loomsnail shares its silk'); P.swing = 1; return; } P.cd = 0; strike(mb.m); return; }
  if (h && !sneak && interact(h)) { P.swing = 1; return; }
  if (it && it.food) { if (S.food >= 99 && !builder()) return toast('You are full'); S.food = Math.min(100, S.food + it.food); useOne(); snd.eat(); P.cd = .8; P.swing = 1; return; }
  if (it && it.heal) { if (S.hp >= 100) return toast('You feel fine already'); S.hp = Math.min(100, S.hp + it.heal); useOne(); snd.make(); P.cd = .8; return; }
  if (it && it.arm) { const o = S.arm; S.arm = s; S.inv[held] = o; hot(); snd.put(); toast(it.n + ' on'); return; }
  if (s && s.id === 136) { const am = count(146) ? 146 : count(4) ? 4 : 0; if (!am && !builder()) return toast('Craft Lightshot, or carry rubble to sling'); if (!builder()) take(am, 1); wear(); P.cd = .5; P.swing = 1; snd.zap(); const o = eye(); shots.push({ p: o.map((v, i) => v + d[i] * .5), v: d.map((v, i) => v * 34 + (i === 1 ? 1 : 0)), mine: 1, dmg: am === 4 ? 5 : 11, l: am === 4 ? layerOf.rubble : layerOf.shot, t: 4, g: 9 }); return; }
  if (!h || !s) return;
  let id = B[s.id] ? s.id : it.plant; if (!id) return; const tgt = B[h.id], repl = tgt.s === 1; let [x, y, z] = [h.x, h.y, h.z]; if (!repl) { x += h.n[0]; y += h.n[1]; z += h.n[2]; }
  const cur = getB(x, y, z), nb = B[id]; if (y < 1 || y >= H - 1 || (cur && B[cur].s !== 3 && B[cur].s !== 1)) return;
  const under = B[getB(x, y - 1, z)]; if (S.dim === 0 && Math.hypot(x, z) < 3.5 && y > G && y < G + 6) return toast('The lantern arch must stay clear');
  if (nb.s === 1 && ![1, 2, 6, 60].includes(under.id)) return toast('That needs soil or turf beneath it');
  if (nb.sup === 1 && !under.solid) return toast('That needs solid ground beneath it');
  if (id === 24 && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(q => B[getB(x + q[0], y, z + q[1])].full)) return toast('A ladder needs a wall');
  if (nb.solid) { const o = e => e.p[0] + e.w > x && e.p[0] - e.w < x + 1 && e.p[2] + e.w > z && e.p[2] - e.w < z + 1 && e.p[1] < y + bh(nb) && e.p[1] + e.h > y; if (o(P) || mobs.some(o)) return; }
  if (id === 25) { if (getB(x, y + 1, z) || !under.solid) return toast('A door needs a floor and two free blocks'); setB(x, y + 1, z, 25); }
  setB(x, y, z, id); if (id === 5) { let t = y; while (t > 0 && [0, 11].includes(getB(x, t - 1, z))) t--; if (t !== y) { setB(x, y, z, 0); setB(x, t, z, 5); } }
  if (id === 20) S.be[bk(x, y, z)] = { inv: Array(27).fill(null) }; if (id === 19) S.be[bk(x, y, z)] = { in: null, out: null, fuel: 0, t: 0 }; if (id === 29 || id === 59) S.crops[bk(x, y, z)] = S.play;
  S.stats.built++; S.have['p' + id] = 1; useOne(); snd.put(); P.swing = 1;
}
function interact(h) {
  const { x, y, z, id } = h, k = bk(x, y, z);
  if (id === 18) { openUI('craft'); return 1; }
  if (id === 20 || id === 56) { S.be[k] ||= { inv: Array(27).fill(null) }; openUI('chest', k); return 1; }
  if (id === 19) { S.be[k] ||= { in: null, out: null, fuel: 0, t: 0 }; openUI('kiln', k); return 1; }
  if (id === 25 || id === 26) { const n = 51 - id; setB(x, y, z, n); for (const j of [-1, 1]) if (getB(x, y + j, z) === id) setB(x, y + j, z, n); noise(300, .15, .5); return 1; }
  if (id === 21) { S.spawn = [x + .5, y + .5, z + .5]; if (!isNight()) toast('You will wake here if you fall. Sleep comes at night.'); else if (mobs.some(m => m.foe && dist(m.p, P.p) < 12)) toast('Something is prowling too close to sleep'); else { S.time = .03; S.day++; S.hp = Math.min(100, S.hp + 30); S.food = Math.max(5, S.food - 10); mobs = mobs.filter(m => !m.foe || m.k === 'husk'); flash = 1; toast('Day ' + S.day); save(); } return 1; }
  if (id === 31) { dig(x, y, z); setB(x, y, z, 29); S.crops[k] = S.play; return 1; }
  if (id >= 42 && id <= 44) { const n = id - 41; if (!S.wd[n]) { toast('The husk guardian still holds this ember'); return 1; } setB(x, y, z, 45); give(98 + id, 1); snd.big(); flash = .6; toast(I[98 + id].n + ' claimed. Carry it to the Great Lantern.'); save(); return 1; }
  if (id === 46) { const e = [140, 141, 142].find(count); if (!e) { toast('An ember belongs here'); return 1; } take(e, 1); setB(x, y, z, 47); S.sock++; snd.big(); flash = .5; if (S.sock >= 3) { for (let j = 1; j < 4; j++) setB(0, G + j, 0, 48); toast('The Great Lantern opens a rift. Step through when you are ready.'); snd.roar(); } else toast(`${S.sock} of 3 embers lit`); save(); return 1; }
  if (id === 49 && boss && boss.lure) { toast('She is already drawn to a flame'); return 1; }
  if (id === 49) { setB(x, y, z, 50); noise(400, .5, .6); burst(x, y + 1, z, layerOf.flame, 16); if (boss) boss.lure = [x + .5, y + 1, z + .5]; return 1; }
  return 0;
}

/* ---------- creatures ---------- */
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const KIND = { gourd: { n: 'Hopgourd', w: .4, h: .85, hp: 10, sp: 2 }, snail: { n: 'Loomsnail', w: .55, h: 1.05, hp: 14, sp: .7 }, dusk: { n: 'Duskling', w: .35, h: 1.6, hp: 20, sp: 3.2, foe: 1, dmg: 10 }, scarab: { n: 'Thornback', w: .55, h: .75, hp: 26, sp: 2.4, foe: 1, dmg: 14 }, moth: { n: 'Wispmoth', w: .35, h: .6, hp: 12, sp: 3, foe: 1, dmg: 7, fly: 1 }, husk: { n: 'Husk guardian', w: .75, h: 2.7, hp: 80, sp: 2, foe: 1, dmg: 20 } };
function spawn(k, x, y, z, o = {}) { const m = { k, ...KIND[k], p: [x, y, z], v: [0, 0, 0], yaw: rnd(TAU), t: rnd(5), a: 0, cd: 1, st: 0, hurt: 0, ...o }; m.max = m.hp; mobs.push(m); return m; }
function damage(m, d, dir) {
  if (m === boss) { if (boss.st === 'dead') return; if (boss.st !== 'down') d *= .35; boss.hp -= d; boss.hurt = .2; snd.hit(); if (boss.hp <= 0) killBoss(); return; }
  m.hp -= d; m.hurt = .25; m.mad = 8; snd.hit(); if (dir && m.k !== 'husk') { m.v[0] += dir[0] * 7; m.v[2] += dir[2] * 7; m.v[1] = 4.5; }
  if (m.hp > 0) return; mobs.splice(mobs.indexOf(m), 1); burst(m.p[0] - .5, m.p[1] + .2, m.p[2] - .5, layerOf[{ gourd: 'gourd', snail: 'shell', dusk: 'dusk', scarab: 'scarab', moth: 'fuzz', husk: 'husk' }[m.k]], 24); S.stats.slain++;
  const q = (id, n) => n && spill(id, n, m.p[0], m.p[1] + .5, m.p[2]), r = n => Math.random() * n | 0;
  if (m.k === 'gourd') { q(109, 1 + r(2)); if (r(3) === 0) q(111, 1); } if (m.k === 'snail') q(108, 2 + r(2)); if (m.k === 'dusk') q(114, 1 + r(2)); if (m.k === 'scarab') { q(102, 1 + r(2)); if (r(3) === 0) q(103, 1); } if (m.k === 'moth') q(107, 1 + r(2));
  if (m.k === 'husk') { S.wd[m.n0] = 1; q(107, 6); q(110, 2); snd.big(); toast('The guardian crumbles. The ember is yours to take.'); $('boss').hidden = true; save(); }
}
function bolt(m, dmg, sp = 13, tgt = eye(), sprd = 0) { const o = [m.p[0], m.p[1] + m.h * .7, m.p[2]], d = tgt.map((v, i) => v - o[i] + rnd(sprd, -sprd)), l = Math.hypot(...d); shots.push({ p: o, v: d.map(v => v / l * sp), dmg, l: layerOf.bolt, t: 5, g: 0 }); snd.zap(); }
function mobTick(m, dt) {
  m.t += dt; m.cd -= dt; m.hurt -= dt; m.mad = (m.mad || 0) - dt; const dx = P.p[0] - m.p[0], dz = P.p[2] - m.p[2], dyy = P.p[1] - m.p[1], r = Math.hypot(dx, dz), hunt = m.foe && !builder() && !deadLock && r < (m.k === 'husk' ? 22 : 18) && Math.abs(dyy) < 12, wet = inB(m) === 11; if (inB(m) === 12) damage(m, 40 * dt);
  const turn = a => { let q = ((a - m.yaw) % TAU + TAU * 1.5) % TAU - Math.PI; m.yaw += clamp(q, -dt * 6, dt * 6); };
  let sp = 0; if (hunt) turn(Math.atan2(dx, dz)); else { if ((m.st -= dt) < 0) { m.st = rnd(5, 2); m.go = Math.random() < .55; m.ty = rnd(TAU); } if (m.go) { turn(m.ty); sp = m.sp * .5; } if (!m.foe && m.mad > 0) { turn(Math.atan2(-dx, -dz)); sp = m.sp * 2; } }
  if (m.fly) { const want = hunt ? P.p[1] + 2.6 + Math.sin(m.t * 2) : m.p[1] + Math.sin(m.t) * .5; m.v[1] += ((want - m.p[1]) * 1.6 - m.v[1]) * dt * 3; sp = hunt ? (r > 7 ? m.sp : r < 4 ? -m.sp : 0) : m.sp * .4; if (hunt && m.cd < 0 && r < 14) { m.cd = rnd(3.4, 2); bolt(m, m.dmg, 11); } }
  else {
    if (hunt) {
      sp = m.sp;
      if (m.k === 'scarab') { if (m.ch > 0) { m.ch -= dt; sp = 8.5; } else if (m.cd < 0 && r < 9 && r > 2) { m.ch = .8; m.cd = 3; noise(300, .4, .5); } }
      if (m.k === 'husk') { sp = r < 1.8 ? 0 : m.sp * (m.hp < m.max / 2 ? 1.5 : 1); if (m.cd < 0) { if (r < 3.4 && dyy < 3) { m.a = 1; m.cd = 1.7; } else if (m.n0 > 1 && r > 4) { m.cd = m.n0 === 3 ? 1.8 : 2.4; for (let i = 0; i < (m.n0 === 3 ? 3 : 1); i++) bolt(m, 12, 14, eye(), i ? 1.6 : 0); } if (m.n0 === 3 && m.hp < m.max * .5 && !m.sum) { m.sum = 1; for (let i = 0; i < 2; i++) spawn('scarab', m.p[0] + rnd(3, -3), m.p[1] + 1, m.p[2] + rnd(3, -3)); } } if (m.a > 0) { const o = m.a; m.a -= dt * 1.8; if (o > .35 && m.a <= .35) { noise(180, .4, 1); burst(m.p[0] - .5, m.p[1], m.p[2] - .5, layerOf.ruin, 18); if (r < 3.8 && Math.abs(dyy) < 2.5) hurt(m.dmg, [dx / r, dz / r]); } } }
      else if (r < m.w + 1 && Math.abs(dyy) < 1.9 && m.cd < (m.ch > 0 ? 9 : 0)) { m.cd = 1; m.ch = 0; m.a = 1; hurt(m.dmg, [dx / (r || 1), dz / (r || 1)]); }
    }
    if (m.k !== 'husk') m.a = Math.max(0, m.a - dt * 3);
    if (m.k === 'gourd') { if (m.g) { sp = 0; if (m.go || m.mad > 0) { m.v[1] = 6; m.g = false; } } else sp *= 1.8; }
    m.v[1] -= (wet ? 6 : 26) * dt; if (wet) m.v[1] = Math.min(m.v[1] + 22 * dt, 2.4);
  }
  const k = Math.min(1, dt * (m.g || m.fly ? 9 : 3)); m.v[0] += (Math.sin(m.yaw) * sp - m.v[0]) * k; m.v[2] += (Math.cos(m.yaw) * sp - m.v[2]) * k;
  const onG = m.g; if (phys(m, dt) && onG && sp > 0) { m.v[1] = 8.4; if (!hunt && Math.random() < .3) m.ty += 2; }
  if (m.p[1] < -5) m.hp = 0, mobs.splice(mobs.indexOf(m), 1);
  if (m.foe && m.k !== 'husk' && !S.dim && dayK() > .7 && lightAt(m.p[0], m.p[1] + 1, m.p[2])[0] > 13) { m.hp -= dt * 4; if (Math.random() < dt * 8) burst(m.p[0] - .5, m.p[1] + .5, m.p[2] - .5, layerOf.flame, 1); if (m.hp <= 0) mobs.splice(mobs.indexOf(m), 1); }
}
let spT = 0;
function spawner(dt) {
  if ((spT -= dt) > 0) return; spT = .8; mobs = mobs.filter(m => dist(m.p, P.p) < 60 || (m.k === 'husk' && dist(m.p, P.p) < 80)); if (S.dim) return;
  const st = sites(); for (let n = 1; n < 4; n++) if (!S.wd[n] && !builder()) { const [x, z] = st[n], y = n === 3 ? 10 : G + 1; if (Math.hypot(P.p[0] - x, P.p[2] - z) < (n === 3 ? 9 : 15) && Math.abs(P.p[1] - y) < 9 && !mobs.some(m => m.k === 'husk')) { spawn('husk', x, y, z + 4, { n0: n, hp: [0, 70, 110, 160][n], dmg: [0, 16, 20, 25][n], yaw: 0 }); snd.roar(); toast('A husk guardian wakes'); } }
  const foes = mobs.filter(m => m.foe).length, pals = mobs.length - foes, a = rnd(TAU), r = rnd(38, 18), x = fl(P.p[0] + Math.cos(a) * r), z = fl(P.p[2] + Math.sin(a) * r); if (!chunkAt(x, z)) return;
  for (let k = 0; k < 14; k++) { const y = clamp(fl(P.p[1] + rnd(16, -12)), 2, H - 4), f = B[getB(x, y - 1, z)]; if (!f.full || getB(x, y, z) || getB(x, y + 1, z)) continue; const [s, b] = lightAt(x, y, z), L = Math.max(s * dayK(), b); if (Math.hypot(x, z) < 12) return; if (L < 5 && foes < (S.diff === 0 ? 5 : 9) && !builder()) { const q = Math.random(); spawn(y < 34 && q < .5 ? 'scarab' : q > .74 ? 'moth' : 'dusk', x + .5, y + .02, z + .5); return; } if (pals < 9 && [1, 6, 60, 5].includes(f.id) && s > 12 && dayK() > .5) { spawn(Math.random() < .55 ? 'gourd' : 'snail', x + .5, y + .02, z + .5); return; } }
}

/* ---------- the Moth Queen ---------- */
function startBoss() { mobs = []; shots = []; const f = [0, 600, 420, 560]; boss = { boss: 1, w: 1.6, h: 2, p: [0, 58, -10], v: [0, 0, 0], yaw: 0, hp: S.diff === 0 ? 260 : S.diff === 2 ? 520 : 380, t: 0, st: 'fly', cd: 4, hurt: 0, n: 0 }; boss.max = boss.hp; for (const [x, z] of [[18, 0], [-18, 0], [0, 18], [0, -18]]) if (getB(x, 41, z) === 50) setB(x, 41, z, 49); snd.roar(); toast('Light a brazier. She cannot resist a flame.'); }
function bossTick(dt) {
  const b = boss; b.t += dt; b.hurt -= dt; b.cd -= dt; const ph = b.hp < b.max * .33 ? 3 : b.hp < b.max * .66 ? 2 : 1, to = (t, s) => { const d = t.map((v, i) => v - b.p[i]), l = Math.hypot(...d), k = l ? Math.min(s * dt, l) / l : 0; b.p = b.p.map((v, i) => v + d[i] * k); if (l > .5) b.yaw = Math.atan2(d[0], d[2]); return l; };
  if (b.st === 'dead') { b.p[1] += dt * 1.5; b.yaw += dt * 5; flash = Math.min(1.4, b.t / 4); if (Math.random() < .6) burst(b.p[0] - .5 + rnd(3, -3), b.p[1], b.p[2] - .5 + rnd(3, -3), layerOf.flame, 4); if (b.t > 4.5) { boss = null; finale(); } return; }
  if (b.lure && b.st !== 'down') { b.st = 'lure'; if (to([b.lure[0], b.lure[1] + .2, b.lure[2]], 13) < .4) { b.st = 'down'; b.dt = ph === 3 ? 7 : 9; snd.hit(); toast('She is dazzled. Strike now!'); } return; }
  if (b.st === 'down') { b.dt -= dt; if (b.dt <= 0) { const [x, y, z] = b.lure.map(fl); setB(x, y - 1 + 0, z, getB(x, y - 1, z) === 50 ? 49 : getB(x, y - 1, z)); b.lure = null; b.st = 'fly'; b.cd = 1.5; snd.roar(); const d = [P.p[0] - b.p[0], P.p[2] - b.p[2]], l = Math.hypot(...d); if (l < 7) { hurt(12, [d[0] / l * 1.8, d[1] / l * 1.8]); } } return; }
  if (b.st === 'swoop') { const l = to(b.tg, 19 + ph * 2); if (dist(b.p, P.p) < 2.8 && !b.did) { b.did = 1; const d = [P.p[0] - b.p[0], P.p[2] - b.p[2]], q = Math.hypot(...d) || 1; hurt(18, [d[0] / q * 1.5, d[1] / q * 1.5]); } if (l < .6) { b.st = 'fly'; b.cd = 2; } return; }
  const a = b.t * (.35 + ph * .09); to([Math.cos(a) * 17, 51 + Math.sin(b.t * 1.3) * 2, Math.sin(a) * 17], 11); b.yaw = Math.atan2(P.p[0] - b.p[0], P.p[2] - b.p[2]);
  if (b.cd < 0) { b.n++; const k = b.n % 4; if (k === 3) { b.st = 'swoop'; b.did = 0; const d = P.p.map((v, i) => v - b.p[i]); b.tg = [b.p[0] + d[0] * 1.5, P.p[1] + .3, b.p[2] + d[2] * 1.5]; snd.roar(); } else if (k === 2 && mobs.length < 2 + ph) { for (let i = 0; i < ph; i++) { const q = rnd(TAU); spawn(i % 2 ? 'dusk' : 'moth', Math.cos(q) * 12, 44, Math.sin(q) * 12); } b.cd = 3; } else { for (let i = 0; i < 2 + ph * 2; i++) bolt(b, 9, 15, eye(), i ? 3 : 0); b.cd = 3.4 - ph * .6; } }
}
function killBoss() { boss.st = 'dead'; boss.t = 0; mobs = []; shots = []; snd.roar(); $('boss').hidden = true; toast('The stolen light pours out of her'); }
function finale() {
  S.won = true; flash = 0; S.time = .02; S.day++; if (!count(143)) if (give(143, 1)) S.inv[35] = { id: 143, n: 1 }; travel(0, [.5, G + 1.01, 8.5]); S.hp = 100; save(); clearInput(); running = false; $('hud').hidden = true;
  const t = S.play, e = $('end'); e.hidden = false; e.innerHTML = `<h1>The sun came home</h1><p>Every flame the Moth Queen swallowed went up at once, and the sky over Lumenfall remembered what morning was. Hopgourds came out to stare. Somewhere below, the last husk lay down and turned to clay.</p><p>They will say a lamplighter did it, with a pick, a pocket of charstone and no real plan.</p><p>${S.day} days, ${fl(t / 3600)} h ${fl(t / 60) % 60} min. ${S.stats.dug} blocks dug, ${S.stats.built} placed, ${S.stats.slain} creatures bested, ${S.stats.falls} falls.</p><p>You carry the Dawnwing now. Jump twice to fly.</p><button class="go" id="egc">Keep playing</button>`; snd.big(); $('egc').onclick = () => { e.hidden = true; $('hud').hidden = false; running = true; };
}
function travel(d, p) { S.dim = d; P.p = p.slice(); P.v = [0, 0, 0]; P.fall = 0; mobs = []; drops = []; shots = []; boss = null; mine = null; $('boss').hidden = true; view(1); waitWorld(() => { if (d) { startBoss(); } }); }
function waitWorld(cb) { loading = true; $('load').hidden = false; const t0 = performance.now(), f = () => { let n = 0; for (let a = -2; a < 3; a++) for (let c = -2; c < 3; c++) if (chunks.has(ck(S.dim, vcx + a, vcz + c))) n++; $('load').querySelector('i').style.width = n * 4 + '%'; if (n < 25 && performance.now() - t0 < 30000) return setTimeout(f, 60); loading = false; $('load').hidden = true; for (let i = 0; i < 60 && hits(...P.p, P.w, P.h); i++) P.p[1] += 1; cb && cb(); }; f(); }

/* ---------- player ---------- */
function hurt(d, kb) { if (builder() || deadLock || P.hurt > 0 || loading) return; d *= [.55, 1, 1.45][S.diff]; if (S.arm) { d *= 1 - I[S.arm.id].arm; if (--S.arm.d <= 0) { S.arm = null; toast('Your coat fell apart'); } } S.hp -= d; P.hurt = .45; snd.ouch(); $('hurt').style.opacity = .8; setTimeout(() => $('hurt').style.opacity = 0, 130); if (kb) { P.v[0] += kb[0] * 8; P.v[2] += kb[1] * 8; P.v[1] = 5; } if (S.hp <= 0) die(); }
function die() {
  deadLock = true; S.stats.falls++; S.hp = 0; clearInput(); const keep = S.diff === 0 || S.dim === 1;
  if (!keep && S.inv.some(Boolean)) { let [x, y, z] = P.p.map(fl); y = clamp(y, 2, H - 3); while (y < H - 3 && getB(x, y, z) && B[getB(x, y, z)].s !== 1) y++; setB(x, y, z, 56); S.be[bk(x, y, z)] = { inv: S.inv.slice() }; S.sat = [x, y, z]; S.inv = Array(36).fill(null); }
  openUI('dead', keep);
}
function respawn() { S.hp = 100; S.food = Math.max(60, S.food); P.air = 100; const p = S.spawn || [.5, G + 1.01, 12.5]; deadLock = false; closeUI(1); travel(0, p); hot(); save(); }
const inp = { x: 0, y: 0, jump: false, hit: false }; let sneak = false, sprint = false, jt = 0, digPt = null, digOn = false;
function playerTick(dt) {
  P.cd -= dt; P.hurt -= dt; P.swing = Math.max(0, P.swing - dt * 4); const at = inB(P), hd = getB(fl(P.p[0]), fl(P.p[1] + 1.55), fl(P.p[2])), wet = at === 11 || at === 12, lad = getB(fl(P.p[0]), fl(P.p[1] + .1), fl(P.p[2])) === 24 || at === 24;
  let mx = inp.x, my = inp.y; const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; } sprint = my > .92 && S.food > 12 && !sneak || keys.ShiftLeft && my > 0;
  const sp = P.fly ? 11 : wet ? 2.9 : sneak ? 1.6 : sprint ? 6.1 : 4.4, cy = Math.cos(S.yaw), sy = Math.sin(S.yaw), tx = (mx * cy - my * sy) * sp, tz = (-mx * sy - my * cy) * sp, k = Math.min(1, dt * (P.g || P.fly || lad ? 12 : 4)); P.v[0] += (tx - P.v[0]) * k; P.v[2] += (tz - P.v[2]) * k;
  if (P.fly) P.v[1] += ((inp.jump ? 8 : sneak ? -8 : 0) - P.v[1]) * Math.min(1, dt * 10); else if (lad) { P.v[1] = inp.jump || my > .3 && S.pitch > -.6 ? 3.4 : sneak ? 0 : -2.6; P.fall = 0; } else if (wet) { P.v[1] += (-7 + (inp.jump ? 24 : 0)) * dt; P.v[1] = clamp(P.v[1], -3, 3.4); P.fall = 0; } else { P.v[1] = Math.max(-42, P.v[1] - 27 * dt); if (inp.jump && P.g) { P.v[1] = 8.7; P.g = false; P.fall = P.p[1]; } }
  const was = P.g, py = P.p[1], old = P.p.slice(), vy = P.v[1], wall = phys(P, dt);
  if (sneak && was && !P.g && !P.fly && !wet && !lad && vy <= 0) { P.p[0] = old[0]; P.p[2] = old[2]; P.p[1] = old[1]; P.g = true; P.v[1] = 0; }
  if (wall && wet && l > .2) P.v[1] = Math.max(P.v[1], 5.5);
  if (wall && was && opt.autojump && l > .3 && !sneak && !lad) { const q = Math.hypot(tx, tz) || 1, X = P.p[0] + tx / q * .5, Z = P.p[2] + tz / q * .5; if (!hits(X, P.p[1] + 1.05, Z, P.w * .8, P.h) && !hits(P.p[0], P.p[1] + 1.05, P.p[2], P.w, P.h)) P.v[1] = 8.7; }
  if (!P.g) { if (was || P.p[1] > P.fall) P.fall = Math.max(py, P.p[1]); } else { if (!was) { const f = P.fall - P.p[1]; if (f > .6) noise(260, .1, .3); if (f > 3.6 && !P.fly) hurt((f - 3.4) * 7); if (P.fly) P.fly = false; } P.fall = P.p[1]; } if (P.fly) P.fall = P.p[1];
  if (P.g && l > .1) { const o = P.bob; P.bob += dt * sp * 1.6; if (fl(o / Math.PI) !== fl(P.bob / Math.PI)) noise(300, .06, .14); }
  if (S.dim && P.p[1] < 4) { P.p = [0, 44, 26]; P.v = [0, 0, 0]; P.fall = 44; P.hurt = 0; hurt(25); toast('The void spits you back'); }
  if (builder()) { S.hp = S.food = 100; return at; }
  if (at === 12) hurt(16); if ([[.35, 0], [-.35, 0], [0, .35], [0, -.35]].some(q => getB(fl(P.p[0] + q[0]), fl(P.p[1] + .5), fl(P.p[2] + q[1])) === 34)) hurt(6);
  P.air = clamp(P.air + (hd === 11 ? -8 : 60) * dt, 0, 100); if (P.air <= 0) hurt(9);
  P.food2 = (P.food2 || 0) + dt * (sprint && l > .1 ? .28 : .085); if (P.food2 > 1) { S.food = Math.max(0, S.food - 1); P.food2--; } if (S.food > 55 && S.hp < 100) { S.hp = Math.min(100, S.hp + dt * 1.7); P.food2 += dt * .3; } if (S.food <= 0 && S.hp > 15) S.hp -= dt * 1.5;
  return at;
}

/* ---------- drawing creatures ---------- */
function buildDyn(d) {
  const L = layerOf;
  for (const m of mobs) {
    let c = shade([m.p[0], m.p[1] + m.h * .6, m.p[2]], d); if (m.hurt > 0) c = [c[0] + .7, c[1] * .5, c[2] * .5]; const w = Math.sin(m.t * 9) * Math.min(1, Math.hypot(m.v[0], m.v[2]) / 2); let q = mY(mT(I34, ...m.p), m.yaw);
    if (m.k === 'gourd') { const s = m.g ? 1 : 1.1; q = mS(q, 1 / s, s, 1 / s); box(q, -.4, .1, -.4, .4, .75, .4, L.gourd, c, L.gourdface); box(q, -.05, .75, -.05, .05, .95, .05, L.log, c); plate(mZ(mT(q, .04, .9, 0), .4), .4, .22, L.turf, c); for (const s of [-.22, .22]) box(q, s - .1, 0, -.12, s + .1, .12, .2, L.gourd, c); }
    else if (m.k === 'snail') { box(q, -.28, 0, -.7, .28, .25, .7, L.snail, c); box(q, -.25, .2, .45, .25, .68, .9, L.snail, c, L.snailface); box(mX(mT(q, 0, .7, -.12), Math.sin(m.t * 2) * .04), -.36, -.5, -.42, .36, .36, .42, L.shell, c); for (const s of [-.16, .16]) box(q, s - .03, .68, .66, s + .03, .98, .72, L.snail, c); }
    else if (m.k === 'dusk') { box(q, -.3, .55, -.2, .3, 1.2, .2, L.dusk, c); box(q, -.38, .95, -.34, .38, 1.62, .34, L.dusk, c, L.duskeye); for (const s of [-1, 1]) { const a = mX(mT(q, s * .4, 1.1, 0), s * w * .8 - m.a * 1.5 - (m.mad > 0 ? .5 : 0)); box(a, -.09, -1, -.09, .09, 0, .09, L.dusk, c); const g = mX(mT(q, s * .16, .6, 0), -s * w * .8); box(g, -.1, -.6, -.1, .1, 0, .1, L.dusk, c); } }
    else if (m.k === 'scarab') { box(q, -.5, .2, -.6, .5, .72, .45, L.scarab, c); box(q, -.3, .15, .45, .3, .55, .8, L.scarabface, c, L.scarabface); box(mX(mT(q, 0, .5, .7), -.5), -.06, 0, -.06, .06, .5, .06, L.cloth, c); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) box(mZ(mT(q, s * .48, .3, -.4 + i * .35), s * (.6 + (i % 2 ? w : -w) * .3)), s > 0 ? 0 : -.35, -.05, -.04, s > 0 ? .35 : 0, .04, .04, L.scarabface, c); }
    else if (m.k === 'moth') { c = c.map(v => Math.max(v, .55)); box(q, -.15, .1, -.3, .15, .4, .3, L.fuzz, c, L.fuzzface); for (const s of [0, 1]) plate(mX(mY(mT(q, s ? -.1 : .1, .35, 0), s ? Math.PI + Math.sin(m.t * 16) * .8 : Math.sin(m.t * 16) * -.8), -1.2), .8, .7, L.wing, c); }
    else if (m.k === 'husk') { const n = m.n0 > 1 ? m.n0 : '', b = L['husk' + n], f = L['huskface' + n], up = m.a > .35 ? (1 - m.a) * 4 : m.a * 3; box(q, -.7, 1, -.4, .7, 2.1, .4, b, c); box(q, -.4, 2.05, -.3, .4, 2.75, .45, b, c, f); for (const s of [-1, 1]) { box(mX(mT(q, s * .9, 2, 0), s * w * .5 - up), -.22, -1.5, -.24, .22, .15, .24, b, c); box(mX(mT(q, s * .36, 1, 0), -s * w * .6), -.24, -1, -.26, .24, 0, .26, b, c); } }
  }
  if (boss) {
    const b = boss; let c = b.hurt > 0 ? [1.6, .8, .8] : [.95, .9, .95]; if (b.st === 'dead') c = [1 + b.t, 1 + b.t * .8, 1 + b.t * .4]; let q = mY(mT(I34, b.p[0], b.p[1] + 1, b.p[2]), b.yaw), fl = b.st === 'down' ? Math.sin(b.t * 3) * .15 - .2 : Math.sin(b.t * 7) * .75; if (b.st === 'swoop') q = mX(q, .35);
    box(q, -.5, -.5, -.6, .5, .5, .8, L.fuzz, c); box(q, -.45, -.4, .8, .45, .5, 1.5, L.qbody, c, L.qface); for (let i = 0; i < 4; i++) { const s = .5 - i * .08; box(mX(mT(q, 0, -.1 - i * .12, -.6 - i * .55), .15), -s, -s, -.6, s, s, 0, L.qbody, c); }
    for (const s of [0, 1]) { const k = s ? Math.PI : 0, z = s ? -1 : 1; plate(mX(mZ(mY(mT(q, s ? -.4 : .4, .3, .2), k), fl), -1.57 * 1), 4.6, 4, L.qwing, c); plate(mX(mZ(mY(mT(q, s ? -.4 : .4, .1, -.9), k + z * .5), fl * .8), -1.57), 3, 2.6, L.qwing, c); box(mZ(mX(mT(q, s ? -.25 : .25, .5, 1.3), .7), z * -.4), -.04, 0, -.04, .04, 1.1, .04, L.flame, c); }
  }
  for (const i of drops) { const c = shade(i.p, d); drawItem(mY(mT(I34, i.p[0], i.p[1] + .25 + Math.sin(i.t * 3) * .06, i.p[2]), i.t * 1.6), i.id, .28, c); }
  for (const s of shots) { const a = mY(mT(I34, ...s.p), s.t * 9); box(a, -.14, -.14, -.14, .14, .14, .14, s.l, [1.2, 1.2, 1.2]); }
  for (const p of parts) { const c = p.l === L.flame ? [1.2, 1.1, 1] : shade(p.p, d), s = p.s, r = mats.r, u = mats.u; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) vtx(p.p[0] + (r[0] * a + u[0] * b) * s, p.p[1] + (r[1] * a + u[1] * b) * s, p.p[2] + (r[2] * a + u[2] * b) * s, p.u + (a + 1) * .08, p.k + (b + 1) * .08, p.l, c, 1); }
  const h = pickRay(digOn && digPt ? dirAt(digPt) : mats.f); if (h && !ui) { const b = B[h.id], x = b.box || [0, 0, 0, 16, 16, 16], a = [h.x + x[0] / 16 - .004, h.y + x[1] / 16 - .004, h.z + x[2] / 16 - .004], z = [h.x + x[3] / 16 + .004, h.y + x[4] / 16 + .004, h.z + x[5] / 16 + .004], t = .012, k = [.12, .06, .18]; if (mine && mine.t > 0) box(I34, ...a, ...z, L['crack' + Math.min(3, fl(mine.t * 4))], [1, 1, 1]); for (const p of [a[1], z[1]]) { for (const q of [a[2], z[2]]) box(I34, a[0], p - t, q - t, z[0], p + t, q + t, L.white, k); for (const q of [a[0], z[0]]) box(I34, q - t, p - t, a[2], q + t, p + t, z[2], L.white, k); } for (const p of [a[0], z[0]]) for (const q of [a[2], z[2]]) box(I34, p - t, a[1], q - t, p + t, z[1], q + t, L.white, k); }
}

/* ---------- quest ---------- */
const picks = n => [120, 121, 122, 123].slice(n).some(i => S.have[i]);
const QUEST = [
  ['Gather a log', 'Hold on a coralwood trunk to chop it', () => S.have[7] || S.have[32] || S.have[36]],
  ['Craft a Workbench', 'Open Bag, then Craft. Logs become planks', () => S.have[18]],
  ['Craft a Timber pick', 'Place the workbench and stand near it', () => picks(0)],
  ['Craft a Slate pick', 'Dig slate for rubble', () => picks(1)],
  ['Take the Root ember', 'Follow the arrow, break the seal, beat the guardian', () => S.wd[1] && (S.have[140])],
  ['Smelt a Copper ingot', 'Build a kiln. Copper hides below height 46', () => S.have[104]],
  ['Craft a Copper pick', 'Three ingots and two dowels', () => picks(2)],
  ['Take the Frost ember', 'Dress warmly in a coat first', () => S.have[141]],
  ['Smelt a Starmetal ingot', 'Its blue glow shows below height 18', () => S.have[106]],
  ['Craft a Starmetal pick', 'Only this breaks the Deep seal', () => picks(3)],
  ['Take the Deep ember', 'Climb down the shaft between two lamps', () => S.have[142]],
  ['Light the Great Lantern', 'Set three embers in its sockets', () => S.sock >= 3],
  ['Defeat the Moth Queen', 'Pack a sling, food and salve, then enter the rift', () => S.won]];
const qi = () => { const i = QUEST.findIndex(q => !q[2]()); return i < 0 ? QUEST.length : i; };
function target() { if (S.dim) return null; if (S.sat) return ['Lost satchel', S.sat[0], S.sat[2]]; const q = qi(), s = sites(); if (q === 4) return ['', ...s[1]]; if (q === 7) return ['', ...s[2]]; if (q === 10) return ['', s[3][0] + 7, s[3][1]]; if (q === 11 || q === 12) return ['', 0, 0]; return null; }
let lastQ = -1;
function hudTick() {
  $('bhp').firstChild.style.width = S.hp + '%'; $('bfood').firstChild.style.width = S.food + '%'; $('bair').firstChild.style.width = P.air + '%'; $('bair').hidden = P.air >= 99; $('bars').hidden = builder(); $('wet').hidden = getB(...eye().map(fl)) !== 11;
  const q = qi(); if (lastQ >= 0 && q > lastQ && !builder()) { snd.make(); toast('Done: ' + QUEST[q - 1][0]); } lastQ = q;
  const m = boss && boss.st !== 'dead' ? boss : mobs.find(m => m.k === 'husk'); const g = $('goal'), t = target(); let a = '', b = ''; if (builder()) { a = ''; } else if (S.dim) { a = boss ? 'Light braziers to ground her' : ''; } else if (q < QUEST.length) { a = QUEST[q][0]; b = QUEST[q][1]; }
  if (m) b = ''; if (t && !builder()) { const dx = t[1] + .5 - P.p[0], dz = t[2] + .5 - P.p[2], r = Math.hypot(dx, dz), an = Math.atan2(dx * Math.cos(S.yaw) - dz * Math.sin(S.yaw), -dx * Math.sin(S.yaw) - dz * Math.cos(S.yaw)); a = `${t[0] || a}  ${['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][Math.round(an / TAU * 8 + 8) % 8]} ${Math.round(r)} m`; }
  if (g.children[0].textContent !== a) g.children[0].textContent = a; if (g.children[1].textContent !== b) g.children[1].textContent = b;
   $('boss').hidden = !m; if (m) { $('boss').firstChild.textContent = m === boss ? 'Velith, the Moth Queen' : 'Husk guardian'; $('boss').querySelector('i').style.width = Math.max(0, m.hp / m.max * 100) + '%'; }
}
let toT; function toast(t) { const e = $('toast'); e.textContent = t; e.style.opacity = 1; clearTimeout(toT); toT = setTimeout(() => e.style.opacity = 0, 2800); }

/* ---------- interface ---------- */
const icons = {}, icon = id => icons[id] || (icons[id] = ART.icon(id));
const slotH = (s, a, c = '') => `<button class="slot ${c}" ${a} aria-label="${s ? I[s.id].n + ' ' + s.n : 'Empty'}">${s ? `<img alt="" src="${icon(s.id)}">${s.n > 1 ? `<span>${s.n}</span>` : ''}${s.d !== undefined && s.d < I[s.id].dur ? `<u><i style="width:${s.d / I[s.id].dur * 100}%"></i></u>` : ''}` : ''}</button>`;
function hot() { if (!S) return; $('hot').innerHTML = S.inv.slice(0, 9).map((s, i) => slotH(s, `data-h="${i}"`, i === held ? 'sel' : '')).join(''); }
$('hot').addEventListener('pointerdown', e => { const b = e.target.closest('[data-h]'); if (b) { held = +b.dataset.h; mine = null; hot(); const s = S.inv[held]; if (s) toast(I[s.id].n); } });
let uiArg = null;
function openUI(k, arg) { ui = k; uiArg = arg; sel = null; panelDown = false; clearInput(); document.exitPointerLock?.(); $('panel').hidden = false; drawUI(); $('body').scrollTop = 0; }
function closeUI(f) { if (deadLock && !f) return; ui = null; $('panel').hidden = true; hot(); save(); }
const nearBench = () => { const [x, y, z] = P.p.map(fl); for (let i = -4; i < 5; i++) for (let j = -2; j < 4; j++) for (let k = -4; k < 5; k++) if (getB(x + i, y + j, z + k) === 18) return true; return false; };
const can = r => builder() || (r.inp.every(([i, n]) => count(i) >= n) && (!r.bench || bench)); let bench = false;
const bagH = () => `<h2>Hotbar</h2><div class="grid">${S.inv.slice(0, 9).map((s, i) => slotH(s, `data-s="${i}"`, sel === i ? 'sel' : '')).join('')}</div><h2>Bag</h2><div class="grid">${S.inv.slice(9).map((s, i) => slotH(s, `data-s="${i + 9}"`, sel === i + 9 ? 'sel' : '')).join('')}</div>`;
function drawUI() {
  const tabs = { bag: 'Bag', craft: 'Craft', quest: 'Journal', pause: 'Menu' }, b = $('body'); $('tabs').innerHTML = ui === 'dead' ? '' : Object.entries(tabs).map(([k, n]) => `<button data-t="${k}" class="${ui === k ? 'on' : ''}">${n}</button>`).join('') + '<button id="x" data-t="x" aria-label="Close">X</button>';
  const si = typeof sel === 'number' && S.inv[sel], sd = si && I[si.id];
  if (ui === 'bag') b.innerHTML = bagH() + `<div class="row">${si ? `<span>${sd.n}</span>${sd.food || sd.heal || sd.arm ? `<button class="go" data-a="use">${sd.arm ? 'Wear' : sd.heal ? 'Use' : 'Eat'}</button>` : ''}${si.n > 1 ? '<button data-a="split">Split</button>' : ''}<button data-a="drop">Drop</button>` : '<span>Tap an item, then tap where it should go.</span>'}</div><h2>Coat</h2><div class="row"><div style="width:48px">${slotH(S.arm, 'data-a="unarm"')}</div><span>${S.arm ? I[S.arm.id].n + ', blocks ' + Math.round(I[S.arm.id].arm * 100) + '% of damage' : 'Nothing worn'}</span></div>` + (builder() ? `<h2>All blocks and items</h2><div class="grid">${Object.keys(I).filter(i => i > 0 && ![11, 12, 13, 26, 30, 31, 45, 47, 48, 56, 57, 29, 42, 43, 44, 46, 49, 50, 140, 141, 142].includes(+i)).map(i => slotH({ id: +i, n: 1 }, `data-c="${i}"`)).join('')}</div>` : '');
  else if (ui === 'craft') { bench = nearBench(); const L = REC.map((r, i) => [r, i, can(r)]).filter(([r, , ok]) => ok || r.inp.some(([k]) => (GROUP[k] || [k]).some(j => S.have[j]))).sort((a, c) => c[2] - a[2]); b.innerHTML = `<p>${bench ? 'Workbench in reach: every recipe is open.' : 'Stand near a workbench for tools and furniture.'}</p>` + (L.map(([r, i, ok]) => `<div class="rec">${slotH({ id: r.out, n: r.n }, 'tabindex="-1"')}<div>${I[r.out].n}<small class="${ok ? '' : 'no'}">${r.inp.map(([k, n]) => `${GN[k] || I[k].n} ${Math.min(count(k), 999)}/${n}`).join(', ')}${r.bench && !bench ? ', needs workbench' : ''}</small></div><button class="${ok ? 'go' : ''}" data-r="${i}" ${ok ? '' : 'disabled'}>Make</button></div>`).join('') || '<p>Gather a log or two and recipes will show up here.</p>'); }
  else if (ui === 'quest') { const q = qi(); b.innerHTML = `<p>The Moth Queen is eating the sun, a little more each night. Three embers of first light are sealed in old shrines. Bring them to the Great Lantern where you woke.</p>` + QUEST.map((s, i) => `<div class="step ${s[2]() ? 'ok' : i === q ? 'now' : ''}">${s[0]}${i === q ? `<br><small>${s[1]}</small>` : ''}</div>`).join('') + `<h2>Field notes</h2><p>Ores: charstone below height 68, copper below 46, starmetal below 18. You are at height ${fl(P.p[1])}.</p><p>Creatures rise in the dark. Glowposts and lamps keep them away, and daylight burns them.</p><p>Curlferns drop sunroot seeds. Plant them on turf or soil. Tap a loomsnail to comb silk for a bedroll, a sling and a coat.</p><p>Hopgourd flesh roasts in the kiln. Lanternbells and coral berries make salve.</p>`; }
  else if (ui === 'chest') { const c = S.be[uiArg]; if (!c) return closeUI(); b.innerHTML = `<h2>${uiArg === (S.sat && '0,' + S.sat.join(',')) ? 'Lost satchel' : 'Trunk'}</h2><div class="grid">${c.inv.map((s, i) => slotH(s, `data-k="${i}"`)).join('')}</div><div class="row"><span>Tap an item to move it across.</span><button data-a="all">Take all</button></div>` + bagH(); }
  else if (ui === 'kiln') { const k = S.be[uiArg]; if (!k) return closeUI(); const sm = Object.keys(SMELT).filter(i => count(+i)), fu = Object.keys(I).filter(i => I[i].fuel && count(+i)); b.innerHTML = `<h2>Kiln</h2><div class="row"><div style="width:52px">${slotH(k.in, 'data-a="kin"')}</div><div style="flex:1"><div class="bar"><i id="kp" style="width:${k.t / SMT * 100}%;background:var(--gold)"></i></div><small id="kf"></small></div><div style="width:52px">${slotH(k.out, 'data-a="kout"')}</div></div><p>Tap the right slot to collect. It keeps working while you are away.</p><h2>Smelt</h2>${sm.map(i => `<div class="rec">${slotH({ id: +i, n: count(+i) }, 'tabindex="-1"')}<div>${I[i].n}<small>becomes ${I[SMELT[i]].n}</small></div><button class="go" data-m="${i}">Load</button></div>`).join('') || '<p>Nothing here can be smelted. Try raw copper, starmetal, gourd flesh, sand or rubble.</p>'}<h2>Fuel</h2>${fu.map(i => `<div class="rec">${slotH({ id: +i, n: count(+i) }, 'tabindex="-1"')}<div>${I[i].n}<small>burns ${I[i].fuel} s</small></div><button data-f="${i}">Burn</button></div>`).join('') || '<p>Bring charstone, logs or planks.</p>'}`; kilnBar(); }
  else if (ui === 'dead') b.innerHTML = `<h2>Your light went out</h2><p>${uiArg ? 'Your things stayed with you.' : 'Your things are in a satchel where you fell. The arrow will lead you back.'}</p><div class="row"><button class="go" data-a="respawn">Wake up</button></div>`;
  else if (ui === 'pause') { const o = (k, n) => `<button data-o="${k}" class="${opt[k] ? 'on' : ''}">${n} ${opt[k] ? 'on' : 'off'}</button>`; b.innerHTML = `<div class="row"><button class="go" data-t="x">Keep playing</button><button data-a="quit">Save and quit</button></div><h2>Settings</h2><div class="row">${o('sound', 'Sound')}${o('music', 'Music')}${o('autojump', 'Auto-jump')}${o('buttons', 'Dig and use buttons')}</div><div class="row"><span>View distance</span><button data-v="-1" aria-label="Less">-</button><b>${opt.view}</b><button data-v="1" aria-label="More">+</button><span>Look speed</span><button data-l="-1" aria-label="Slower">-</button><b>${opt.sens.toFixed(1)}</b><button data-l="1" aria-label="Faster">+</button></div><h2>Difficulty</h2><div class="row">${['Gentle', 'Steady', 'Fierce'].map((n, i) => `<button data-d="${i}" class="${S.diff === i ? 'on' : ''}">${n}</button>`).join('')}</div><h2>Controls</h2><p>Left thumb moves, push it all the way up to sprint. Drag anywhere else to look. Tap to place, use or attack. Hold to dig. Jump twice to fly in Free build or with the Dawnwing.</p><h2>Backup</h2><p>Worlds are saved in this browser only. Copy a backup to keep one safe or move it to another phone.</p><div class="row"><button data-a="copy">Copy backup</button></div>`; }
}
const kilnBar = () => { const k = S.be[uiArg]; if (!k || !$('kp')) return; $('kp').style.width = k.t / SMT * 100 + '%'; $('kf').textContent = k.fuel > 0 ? `Fuel for ${Math.ceil(k.fuel)} s` : 'No fuel'; };
let panelDown = false; $('panel').addEventListener('pointerdown', () => panelDown = true, true);
$('panel').addEventListener('click', e => {
  if (e.detail && !panelDown) return; panelDown = false; // the tap that opened the panel must not press what appears under it
  const b = e.target.closest('button'); if (!b) { if (e.target === $('panel')) closeUI(); return; } const d = b.dataset; audio();
  if (d.t) { if (d.t === 'x') return closeUI(); ui = d.t; sel = null; $('body').scrollTop = 0; return drawUI(); }
  if (d.s !== undefined) {
    const i = +d.s, s = S.inv[i];
    if (ui === 'chest') { if (s) { const c = S.be[uiArg].inv, l = give(s.id, s.n, s.d, c); if (l) s.n = l; else S.inv[i] = null; snd.pop(); } }
    else if (sel === null) { if (s) sel = i; } else if (sel === i) sel = null; else { const a = S.inv[sel]; if (a && s && a.id === s.id && I[a.id].max > 1) { const k = Math.min(a.n, I[a.id].max - s.n); s.n += k; a.n -= k; if (!a.n) S.inv[sel] = null; } else { S.inv[sel] = s; S.inv[i] = a; } sel = null; snd.pop(); }
  } else if (d.k !== undefined) { const c = S.be[uiArg].inv, s = c[+d.k]; if (s) { const l = give(s.id, s.n, s.d); if (l) s.n = l; else c[+d.k] = null; snd.pop(); } }
  else if (d.c) give(+d.c, I[d.c].max); else if (d.r) { const r = REC[+d.r]; if (can(r)) { if (!builder()) for (const [k, n] of r.inp) take(k, n); const l = give(r.out, r.n); if (l) spill(r.out, l, ...P.p); snd.make(); } }
  else if (d.m) { const k = S.be[uiArg], id = +d.m, n = Math.min(count(id), 60); if (k.in && k.in.id !== id) return toast('Finish the load inside first'), 0; const a = Math.min(n, 60 - (k.in ? k.in.n : 0)); take(id, a); if (a) k.in = { id, n: (k.in ? k.in.n : 0) + a }; snd.put(); }
  else if (d.f) { take(+d.f, 1); S.be[uiArg].fuel += I[d.f].fuel; noise(400, .3, .5); }
  else if (d.o) { opt[d.o] = !opt[d.o]; applyOpt(); } else if (d.v) { opt.view = clamp(opt.view + +d.v, 3, 10); applyOpt(); } else if (d.l) { opt.sens = clamp(opt.sens + d.l * .2, .4, 2.6); applyOpt(); } else if (d.d) S.diff = +d.d;
  else if (d.a) {
    const k = S.be[uiArg], s = S.inv[sel];
    if (d.a === 'use' && s) { const it = I[s.id]; if (it.arm) { const o = S.arm; S.arm = s; S.inv[sel] = o; sel = null; } else { if (it.food) S.food = Math.min(100, S.food + it.food); else S.hp = Math.min(100, S.hp + it.heal); snd.eat(); if (--s.n <= 0) { S.inv[sel] = null; sel = null; } } }
    if (d.a === 'split' && s) { const i = S.inv.indexOf(null); if (i >= 0) { const h = s.n >> 1; s.n -= h; S.inv[i] = { id: s.id, n: h }; } }
    if (d.a === 'drop' && s) { if ([140, 141, 142].includes(s.id)) return toast('Embers do not leave your side'); const f = mats.f; spill(s.id, s.n, P.p[0] + f[0], P.p[1] + 1.2, P.p[2] + f[2], s.d); const q = drops[drops.length - 1]; q.v = [f[0] * 6, 3, f[2] * 6]; q.t = -1.2; S.inv[sel] = null; sel = null; }
    if (d.a === 'unarm' && S.arm && !give(S.arm.id, 1, S.arm.d)) S.arm = null;
    if (d.a === 'all') k.inv.forEach((s, i) => { if (s) { const l = give(s.id, s.n, s.d); if (l) s.n = l; else k.inv[i] = null; } });
    if (d.a === 'kout' && k.out) { const l = give(k.out.id, k.out.n); if (l) k.out.n = l; else k.out = null; snd.pop(); } if (d.a === 'kin' && k.in) { const l = give(k.in.id, k.in.n); if (l) k.in.n = l; else k.in = null; }
    if (d.a === 'respawn') return respawn(); if (d.a === 'quit') return quit();
    if (d.a === 'copy') { save(); const t = JSON.stringify(S), ok = () => { b.textContent = 'Copied'; }, no = () => { $('body').insertAdjacentHTML('beforeend', '<textarea id="bk" readonly aria-label="Backup text"></textarea>'); $('bk').value = t; $('bk').select(); }; try { navigator.clipboard.writeText(t).then(ok, no); } catch { no(); } return; }
    if (ui === 'chest' && k && S.sat && uiArg === '0,' + S.sat.join(',') && !k.inv.some(Boolean)) { const [x, y, z] = S.sat; delete S.be[uiArg]; setB(x, y, z, 0); S.sat = null; return closeUI(); }
  }
  hot(); drawUI();
});
function applyOpt() { store.set('lf-opt', opt); for (const i of ['bhit', 'buse']) $(i).hidden = !opt.buttons; if (S && running) view(); }

/* ---------- input ---------- */
const keys = {}, touches = new Map(); let stick = null;
function clearInput() { for (const k in keys) keys[k] = false; touches.clear(); stick = null; inp.x = inp.y = 0; inp.jump = inp.hit = false; digOn = false; digPt = null; mine = null; $('nub').style.transform = ''; document.querySelectorAll('.act.dn').forEach(b => b.id !== 'bsneak' && b.classList.remove('dn')); }
function jumpTap() { const t = performance.now(); if (t - jt < 360 && (builder() || count(143))) { P.fly = !P.fly; P.v[1] = 0; jt = 0; } else jt = t; }
cv.addEventListener('pointerdown', e => {
  if (!running || ui || loading) return; audio(); e.preventDefault(); if (e.pointerType === 'mouse') { if (!document.pointerLockElement) { try { const q = cv.requestPointerLock?.(); q?.catch?.(() => { }); } catch { } return; } if (e.button === 0) { inp.hit = true; mouseTap = performance.now(); } else useAt(mats.f); return; }
  try { cv.setPointerCapture(e.pointerId); } catch { }
  const w = cv.clientWidth, h = cv.clientHeight; if (!stick && e.clientX < w * .42 && e.clientY > h * .38) { const s = $('stick').getBoundingClientRect(); stick = { id: e.pointerId, x: s.left + s.width / 2, y: s.top + s.height / 2 }; moveStick(e); return; }
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), mv: false, dig: false });
});
let mouseTap = 0;
function moveStick(e) { let x = (e.clientX - stick.x) / 52, y = (e.clientY - stick.y) / 52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } $('nub').style.transform = `translate(${x * 40}px,${y * 40}px)`; inp.x = Math.abs(x) < .14 ? 0 : x; inp.y = Math.abs(y) < .14 ? 0 : -y; }
const look = (dx, dy) => { S.yaw -= dx * .0052 * opt.sens; S.pitch = clamp(S.pitch - dy * .0052 * opt.sens, -1.55, 1.55); };
addEventListener('pointermove', e => {
  if (!running || ui) return; if (e.pointerType === 'mouse') { if (document.pointerLockElement) look(e.movementX * .5, e.movementY * .5); return; }
  if (stick && e.pointerId === stick.id) return moveStick(e); const t = touches.get(e.pointerId); if (!t) return; const dx = e.clientX - t.x, dy = e.clientY - t.y; t.x = e.clientX; t.y = e.clientY; if (!t.mv && Math.hypot(t.x - t.sx, t.y - t.sy) > 9) t.mv = true; if (t.mv || t.dig) { look(dx, dy); if (t.dig) digPt = [t.x, t.y]; }
});
const up = e => {
  if (e.pointerType === 'mouse') { inp.hit = false; mine = null; return; } if (stick && e.pointerId === stick.id) { stick = null; inp.x = inp.y = 0; $('nub').style.transform = ''; return; }
  const t = touches.get(e.pointerId); if (!t) return; touches.delete(e.pointerId); if (t.dig) { digOn = false; digPt = null; mine = null; } else if (!t.mv && e.type === 'pointerup' && performance.now() - t.t < 260 && running && !ui) useAt(dirAt([t.sx, t.sy]));
}; addEventListener('pointerup', up); addEventListener('pointercancel', up);
const btn = (id, dn, upf) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); audio(); try { b.setPointerCapture(e.pointerId); } catch { } if (running && !ui) { if (id !== 'bsneak') b.classList.add('dn'); dn(); } }); const f = () => { if (id !== 'bsneak') b.classList.remove('dn'); upf && upf(); }; b.addEventListener('pointerup', f); b.addEventListener('pointercancel', f); };
btn('bjump', () => { inp.jump = true; jumpTap(); }, () => inp.jump = false); btn('bhit', () => inp.hit = true, () => { inp.hit = false; mine = null; }); btn('buse', () => useAt(mats.f)); btn('bsneak', () => { sneak = !sneak; $('bsneak').classList.toggle('dn', sneak); });
$('bbag').onclick = () => { audio(); openUI('bag'); }; $('bpause').onclick = () => openUI('pause');
addEventListener('contextmenu', e => e.preventDefault()); for (const t of ['gesturestart', 'dblclick']) document.addEventListener(t, e => e.preventDefault()); document.addEventListener('touchmove', e => { if (!e.target.closest?.('.body,#menu,#end')) e.preventDefault(); }, { passive: false });
addEventListener('keydown', e => { if (!S || e.target.tagName === 'TEXTAREA') return; if (e.code === 'Escape' || e.code === 'KeyE') { if (ui) closeUI(); else if (running) openUI(e.code === 'KeyE' ? 'bag' : 'pause'); return; } if (ui || !running) return; if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) jumpTap(); } if (/^Digit[1-9]$/.test(e.code)) { held = e.code[5] - 1; hot(); } keys[e.code] = true; });
addEventListener('keyup', e => keys[e.code] = false); addEventListener('wheel', e => { if (running && !ui) { held = (held + (e.deltaY > 0 ? 1 : 8)) % 9; mine = null; hot(); } }, { passive: true });
function keyInput() { const k = keys, any = k.KeyW || k.KeyS || k.KeyA || k.KeyD; if (any || keyInput.w) { inp.x = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0); inp.y = ((k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0)) * .9; } keyInput.w = any; if (k.Space || keyInput.j) inp.jump = !!k.Space; keyInput.j = k.Space; if (k.KeyC !== keyInput.c && k.KeyC !== undefined) { sneak = !!k.KeyC; keyInput.c = k.KeyC; } }

/* ---------- main loop ---------- */
let last = 0, sv = 0, slow = 0, hudT = 0, sec = 0;
function tick(dt) {
  S.play += dt; T0 += dt; keyInput(); if (!S.dim) { S.time += dt / 840; if (S.time >= 1) { S.time -= 1; S.day++; toast('Day ' + S.day); } }
  const at = playerTick(dt); if (deadLock) return; view();
  if (!S.dim && at === 48) return travel(1, [.5, 41.01, 26.5]);
  const nw = performance.now(); for (const t of touches.values()) if (!t.mv && !t.dig && nw - t.t > 260) { t.dig = true; digOn = true; digPt = [t.x, t.y]; } if (digOn && !touches.size) { digOn = false; digPt = null; }
  if (inp.hit) mineAt(mats.f, dt); else if (digOn) mineAt(dirAt(digPt), dt);
  spawner(dt); for (const m of mobs.slice()) { mobTick(m, dt); if (deadLock) return; } if (boss) bossTick(dt); if (!S) return;
  for (const s of shots) { s.t -= dt; const o = s.p.slice(); s.v[1] -= s.g * dt; const n = Math.ceil(Math.hypot(...s.v) * dt / .3); for (let k = 0; k < n && s.t > 0; k++) { s.p = s.p.map((v, i) => v + s.v[i] * dt / n); if (B[getB(...s.p.map(fl))].solid) { s.t = 0; burst(s.p[0] - .5, s.p[1] - .5, s.p[2] - .5, s.l, 4); } else if (s.mine) { for (const m of boss ? [...mobs, boss] : mobs) if (Math.abs(s.p[0] - m.p[0]) < m.w + .25 && Math.abs(s.p[2] - m.p[2]) < m.w + .25 && s.p[1] > m.p[1] - .2 && s.p[1] < m.p[1] + m.h + .3) { damage(m, s.dmg * (m === boss && boss.st !== 'down' ? 1.6 : 1), s.v.map(v => v / 34)); s.t = 0; break; } } else if (Math.abs(s.p[0] - P.p[0]) < .5 && Math.abs(s.p[2] - P.p[2]) < .5 && s.p[1] > P.p[1] && s.p[1] < P.p[1] + 1.9) { s.t = 0; const l = Math.hypot(s.v[0], s.v[2]) || 1; hurt(s.dmg, [s.v[0] / l * .5, s.v[2] / l * .5]); if (deadLock) return; } } } shots = shots.filter(s => s.t > 0);
  for (const i of drops) { i.t += dt; i.v[1] -= 18 * dt; i.v[0] *= 1 - dt * 3; i.v[2] *= 1 - dt * 3; const c = [P.p[0], P.p[1] + .6, P.p[2]], r = dist(i.p, c); if (i.t > .5 && r < 2.2) { i.p = i.p.map((v, k) => v + (c[k] - v) * Math.min(1, dt * 9)); if (r < .8) { const l = give(i.id, i.n, i.d); if (l < i.n) snd.pop(); i.n = l; if (l) i.t = -2; } } else phys(i, dt); } drops = drops.filter(i => i.n > 0 && i.t < 300 && i.p[1] > -5);
  for (const p of parts) { p.t -= dt; p.v[1] -= 12 * dt; p.p = p.p.map((v, i) => v + p.v[i] * dt); } parts = parts.filter(p => p.t > 0);
  if (flash > 0 && !(boss && boss.st === 'dead')) flash = Math.max(0, flash - dt * 1.2);
  if ((sec += dt) > 1) { const e = sec; sec = 0; slowTick(e); } music(dt);
}
function slowTick(dt) {
  for (const k in S.be) { const f = S.be[k]; if (f.fuel === undefined || !f.in || f.fuel <= 0) continue; const o = SMELT[f.in.id]; if (f.out && (f.out.id !== o || f.out.n >= 60)) continue; f.fuel -= dt; f.t += dt; if (f.t >= SMT) { f.t = 0; f.out = { id: o, n: (f.out ? f.out.n : 0) + 1 }; if (!--f.in.n) f.in = null; if (ui === 'kiln' && k === uiArg) drawUI(); } }
  for (const k in S.crops) { const [d, x, y, z] = k.split(',').map(Number); if (d !== S.dim || !chunkAt(x, z)) continue; const id = getB(x, y, z), a = S.play - S.crops[k]; if (id === 59) { if (a > 150) { delete S.crops[k]; grow(x, y, z); } } else if (id < 29 || id > 31) delete S.crops[k]; else { const w = a > 260 ? 31 : a > 120 ? 30 : 29; if (w !== id) setB(x, y, z, w); } }
}
function grow(x, y, z) { const t = 5 + (Math.random() * 3 | 0), put = (i, j, k) => { if (!getB(i, j, k)) setB(i, j, k, 8); }; for (let k = 0; k < t; k++) if (!k || !getB(x, y + k, z)) setB(x, y + k, z, 7); for (let i = -3; i < 4; i++) for (let k = -3; k < 4; k++) { if (i * i + k * k < 10) put(x + i, y + t - 1, z + k); if (i * i + k * k < 5) put(x + i, y + t, z + k); } }
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; if (!S || !gl) return; const dt = clamp(raw, .001, .05);
  if (running && !loading) { if (!ui || ui === 'kiln' || ui === 'craft' || ui === 'chest' || ui === 'bag') tick(dt); if (S) { if ((hudT -= dt) < 0) { hudT = .12; hudTick(); if (ui === 'kiln') kilnBar(); } if ((sv += dt) > 20) { sv = 0; if (!save()) toast('This browser is not letting the game save'); } slow += ((raw > .024 ? 1 : 0) - slow) * .015; if (slow > .6 && scale > 1 && raw < .3) { scale = Math.max(1, scale - .25); slow = 0; } } }
  if (S && running) render(dt);
}

/* ---------- title ---------- */
function start(i, st) { audio(); if (!gl) return; slot = i; S = st; held = 0; P.p = S.pos.slice(); P.v = [0, 0, 0]; P.fly = false; P.fall = P.p[1]; P.air = 100; deadLock = false; mobs = []; drops = []; shots = []; parts = []; boss = null; lastQ = -1; sneak = false; $('bsneak').classList.remove('dn'); $('title').hidden = true; $('hud').hidden = false; startWorker(); for (const [k, c] of chunks) dropChunk(k, c); sendInit(); vd = -1; running = true; hot(); applyOpt(); view(1); if (S.hp <= 0) S.hp = 100; waitWorld(() => { if (S.dim) startBoss(); else if (S.play < 1) toast(builder() ? 'Open Bag for every block. Jump twice to fly.' : 'Find a coralwood tree and hold to chop'); }); }
function quit() { save(); ui = null; running = false; $('panel').hidden = true; $('hud').hidden = true; $('title').hidden = false; S = null; menu(); }
let mk = null;
function menu() {
  if (!gl) return; $('worlds').innerHTML = [0, 1, 2].map(i => { const w = store.get('lf-w' + i); return `<div class="world">${mk === i ? `<div style="display:grid;gap:8px;padding:0"><span>How do you want to play?</span><div style="display:flex;gap:6px;flex-wrap:wrap;padding:0"><button data-n="0">Gentle</button><button class="go" data-n="1">Steady</button><button data-n="2">Fierce</button><button data-n="b">Free build</button></div><small>Gentle keeps your things when you fall. Free build has every block and no danger.</small></div>` : w ? `<div>World ${i + 1}<br><small>${w.mode === 'build' ? 'Free build' : w.won ? 'Sun restored' : ['Gentle', 'Steady', 'Fierce'][w.diff]}, day ${w.day}</small></div><button data-x="${i}">${mk === 'x' + i ? 'Really erase' : 'Erase'}</button><button class="go" data-p="${i}">Play</button>` : `<div>World ${i + 1}<br><small>Empty</small></div><button class="${i ? '' : 'go'}" data-w="${i}">New world</button>`}</div>`; }).join('') + (mk === 'im' ? '<div class="world"><div><textarea id="imp" aria-label="Backup text" placeholder="Paste a backup here"></textarea><button class="go" data-go="1">Restore into first empty world</button> <small id="ime"></small></div></div>' : '<button data-im="1">Restore a backup</button>');
}
$('worlds').addEventListener('click', e => {
  const d = e.target.closest('button')?.dataset; if (!d) return; if (d.w) mk = +d.w; else if (d.n) { const i = mk; mk = null; const b = d.n === 'b', s = newState(Math.random() * 1e9 | 0, b ? 'build' : 'live', b ? 1 : +d.n); if (b) [1, 7, 9, 3, 51, 10, 23, 53, 55].forEach((id, k) => s.inv[k] = { id, n: 60 }); return start(i, s); }
  else if (d.p) { mk = null; return start(+d.p, Object.assign(newState(1, 'live', 1), store.get('lf-w' + d.p))); } else if (d.x) { if (mk === 'x' + d.x) { store.del('lf-w' + d.x); mk = null; } else mk = 'x' + d.x; } else if (d.im) mk = 'im';
  else if (d.go) { const i = [0, 1, 2].find(i => !store.get('lf-w' + i)); let s; try { s = JSON.parse($('imp').value); } catch { } const ok = s && Number.isFinite(s.seed) && s.v === 1 && Array.isArray(s.inv) && Array.isArray(s.pos) && ['live', 'build'].includes(s.mode) && s.inv.every(q => !q || I[q.id]) && Number.isFinite(s.day); if (!ok) { $('ime').textContent = 'That is not a Lumenfall backup'; return; } if (i === undefined) { $('ime').textContent = 'Erase a world first'; return; } s.diff = clamp(s.diff | 0, 0, 2); s.day |= 0; store.set('lf-w' + i, s); mk = null; }
  menu();
});
function poster() { // low-res painted scene from the game's own tiles
  const c = $('poster'), x = c.getContext('2d'), t = ART.tiles, put = (n, a, b, s = 16) => x.drawImage(t[n], a, b, s, s); x.imageSmoothingEnabled = false;
  const g = x.createLinearGradient(0, 0, 0, 180); g.addColorStop(0, '#4b2f78'); g.addColorStop(.5, '#c75f86'); g.addColorStop(.8, '#ffb37a'); x.fillStyle = g; x.fillRect(0, 0, 320, 180);
  x.fillStyle = '#ffe9a0'; for (let i = -26; i < 27; i++) for (let j = -26; j < 27; j++) { const m = Math.abs(i) + Math.abs(j); if (m < 27 && m > 17 || m < 9) x.fillRect(160 + i, 74 + j, 1, 1); }
  for (const [col, b, a, f] of [['#a5527f', 118, 14, 38], ['#7a3f78', 132, 10, 23]]) { x.fillStyle = col; for (let i = 0; i < 320; i += 8) { const h = Math.round((b + Math.sin(i / f) * a + Math.sin(i / 11) * 4) / 8) * 8; x.fillRect(i, h, 8, 180); } }
  for (let i = 0; i < 20; i++) { const h = 148 + Math.round(Math.sin(i / 2.4) * 1.2) * 8; put('turfside', i * 16, h); for (let y = h + 16; y < 180; y += 16) put('soil', i * 16, y); if (i % 3 === 0) put(i % 2 ? 'flower' : 'fern', i * 16, h - 16); }
  const tree = (a, b, n) => { for (let k = 0; k < n; k++) put('log', a, b - k * 12, 12); for (let i = -3; i < 4; i++) put('leaves', a + i * 12, b - n * 12, 12); for (let i = -2; i < 3; i++) put('leaves', a + i * 12, b - n * 12 - 12, 12); }; tree(46, 138, 5); tree(266, 134, 6); tree(296, 142, 3);
  put('gourdface', 206, 134, 18); x.fillStyle = '#279a8d'; x.fillRect(213, 129, 4, 5);
}
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); save(); location.reload(); });
if (gl) { initGL(); poster(); menu(); requestAnimationFrame(frame); }
window.LF = { get S() { return S; }, P, get mobs() { return mobs; }, get boss() { return boss; }, get chunks() { return chunks; }, get loading() { return loading; }, get ui() { return ui; }, get drops() { return drops; }, inp, give, count, getB, setB, sites, useAt, mineAt, openUI, closeUI, travel, damage, tick, REC, I, B, qi, hits, spawn, setHeld: i => { held = i; hot(); }, mats: () => mats, interact, dig };
}
