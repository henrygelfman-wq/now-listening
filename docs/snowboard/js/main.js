import * as T from '../lib/three.module.min.js';
import { clamp, lerp, damp, smooth, rng } from './util.js';
import { LEVELS, goalText } from './levels.js';
import { TOPS, PANTS, HEADS, LENSES, BOARDS, swatch } from './wardrobe.js';
import { Course } from './course.js';
import { Sim, GRABS } from './physics.js';
import { U, makeTextures, makeSky, makeSea, Peaks, Trail, HAZE } from './shade.js';
import { World } from './world.js';
import { Rider, boardArt } from './rider.js';
import { Sound } from './audio.js';

const $ = id => document.getElementById(id), show = (id, v) => { $(id).hidden = !v; };
const q = new URLSearchParams(location.search), TEST = q.has('test');
const KEY = 'whitefall.v1', save = { goals: {}, best: {}, board: 0, top: 0, pants: 0, head: 0, lens: 0, sound: true, music: true, assist: true, high: true, runs: 0 };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch {}
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {} };
const pick = (L, i) => L[i] || L[0], outfit = () => ({ top: pick(TOPS, save.top), pants: pick(PANTS, save.pants), head: pick(HEADS, save.head), lens: pick(LENSES, save.lens) });
const stars = () => Object.values(save.goals).reduce((n, g) => n + g.filter(Boolean).length, 0);
const fmt = n => Math.round(n).toLocaleString('en-US');

let R, scene, cam, sky, sea, skyScene, peaks, trail, world, rider, light, hemi, pmrem, envT, spray, flakes, cloud, sim, course, def, li = 0, state = 'load', sound = new Sound(), pr = 1, prMax = 2, introT = 0, slow = 1, shake = 0, white = 0, slideT = 0;
const camP = new T.Vector3(), camL = new T.Vector3(), camD = new T.Vector3(0, 0, -1), v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3();

// --- particles -------------------------------------------------------------
class Puffs { // pooled soft sprites: edge spray, landing bursts, avalanche cloud
  constructor(n, big) {
    this.n = n; this.i = 0; this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.a = new Float32Array(n * 3); this.l = new Float32Array(n); this.m = new Float32Array(n).fill(1); this.sz = new Float32Array(n); this.gr = new Float32Array(n); this.op = new Float32Array(n);
    const g = this.g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(this.p, 3)); g.setAttribute('a', new T.BufferAttribute(this.a, 3)); const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), r = rng(2);
    for (let i = 0; i < (big ? 60 : 42); i++) { const a = r() * 6.28, d = Math.pow(r(), 0.7) * 38, s = big ? 14 + r() * 16 : 4 + r() * 16, px = 64 + Math.cos(a) * d, py = 64 + Math.sin(a) * d, k = x.createRadialGradient(px, py, 0, px, py, s), w = 205 + r() * 50; k.addColorStop(0, `rgba(${w},${w},${w},${big ? 0.5 : 0.35})`); k.addColorStop(1, `rgba(${w},${w},${w},0)`); x.fillStyle = k; x.fillRect(0, 0, 128, 128); }
    this.u = { ...U, map: { value: new T.CanvasTexture(c) }, col: { value: new T.Color() }, sh: { value: new T.Color() }, px: { value: 600 }, amb: { value: 1 } };
    this.o = new T.Points(g, new T.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, vertexShader: 'attribute vec3 a; uniform float px; varying vec3 vA,vWP; void main(){ vA=a; vWP=position; vec4 m=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=min(a.x*px/max(.3,-m.z),900.); }',
      fragmentShader: HAZE + 'uniform sampler2D map; uniform vec3 col,sh; varying vec3 vA,vWP; void main(){ float c=cos(vA.z),s=sin(vA.z); vec2 q=gl_PointCoord-.5; vec2 r=mat2(c,-s,s,c)*q; vec4 t=texture2D(map,r+.5); float l=clamp(.55-q.y*.9+(t.r-.8)*.8,0.,1.); vec3 k=mix(sh,col,l)+lampLight(vWP,vec3(0.,1.,0.))*.9; float bk=pow(max(dot(normalize(vWP-cameraPosition),uSun),0.),6.); k+=col*bk*.5; gl_FragColor=vec4(haze(k,vWP,1.),t.a*vA.y);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); this.o.frustumCulled = false; this.o.renderOrder = 5;
  }
  add(x, y, z, vx, vy, vz, life, size, grow, op) { const i = this.i = (this.i + 1) % this.n, k = i * 3; this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z; this.v[k] = vx; this.v[k + 1] = vy; this.v[k + 2] = vz; this.l[i] = this.m[i] = life; this.sz[i] = size; this.gr[i] = grow; this.op[i] = op; this.a[k + 2] = Math.random() * 6.28; }
  step(dt, grav, drag) { const d = Math.exp(-drag * dt); for (let i = 0; i < this.n; i++) { const k = i * 3; if (this.l[i] <= 0) { this.a[k + 1] = 0; this.a[k] = 0; continue; } this.l[i] -= dt; this.v[k + 1] -= grav * dt; for (let j = 0; j < 3; j++) { this.v[k + j] *= d; this.p[k + j] += this.v[k + j] * dt; } const t = 1 - this.l[i] / this.m[i]; this.a[k] = this.sz[i] + this.gr[i] * t; this.a[k + 1] = this.op[i] * (1 - t) * Math.min(1, t * 14); } this.g.attributes.position.needsUpdate = this.g.attributes.a.needsUpdate = true; }
}
function makeFlakes() { const n = 2600, a = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) a[i] = Math.random(); const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(a, 3)); const u = { uTime: U.uTime, px: { value: 600 }, amt: { value: 0 }, wind: { value: new T.Vector3() }, vel: { value: new T.Vector3() }, c: { value: new T.Color(1, 1, 1) } };
  const m = new T.Points(g, new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, vertexShader: 'uniform float uTime,px,amt; uniform vec3 wind; varying float vO; void main(){ vec3 b=vec3(26.,18.,26.); vec3 p=position*b+wind*uTime*(.7+.6*fract(position.x*37.))+vec3(sin(uTime*1.3+position.y*40.),0.,cos(uTime*1.1+position.z*40.))*.35; p=mod(p-cameraPosition,b)-b*.5; vec4 m=viewMatrix*vec4(p+cameraPosition,1.); gl_Position=projectionMatrix*m; float d=-m.z; vO=step(fract(position.z*91.),amt)*smoothstep(13.,7.,d)*smoothstep(.4,1.4,d); gl_PointSize=px*(.018+.03*fract(position.y*57.))/max(d,.4); }', fragmentShader: 'varying float vO; uniform vec3 c; void main(){ float r=length(gl_PointCoord-.5); gl_FragColor=vec4(c,smoothstep(.5,.12,r)*vO*.85); }' })); m.frustumCulled = false; m.renderOrder = 6; m.u = u; return m; }

// --- setup -----------------------------------------------------------------
const tick = () => new Promise(r => setTimeout(r, 0)), prog = async (v, m) => { $('bar').style.width = v + '%'; if (m) $('loadmsg').textContent = m; await new Promise(r => TEST ? setTimeout(r, 0) : requestAnimationFrame(() => setTimeout(r, 0))); };
const image = async src => { let s = src; try { const r = await fetch(src); if (r.ok) s = URL.createObjectURL(await r.blob()); } catch {} return new Promise((a, b) => { const i = new Image(); i.onload = () => a(i); i.onerror = () => b(new Error('Could not load ' + s)); i.src = s; }); }; // via a blob, so the pixels stay readable inside a sandboxed frame
async function boot() {
  R = new T.WebGLRenderer({ canvas: $('gl'), antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: TEST }); R.toneMapping = T.ACESFilmicToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.info.autoReset = true;
  scene = new T.Scene(); cam = new T.PerspectiveCamera(65, 1, 0.12, 9000); await prog(12); makeTextures(Math.min(8, R.capabilities.getMaxAnisotropy())); await prog(26, 'Raising the peaks');
  const [h, n] = await Promise.all([image('assets/peaks_h.png'), new T.TextureLoader().loadAsync('assets/peaks_n.webp')]); peaks = new Peaks(h, n); scene.add(peaks.group); await prog(44, 'Growing the firs');
  sky = makeSky(); scene.add(sky); sea = makeSea(); scene.add(sea); skyScene = new T.Scene(); pmrem = new T.PMREMGenerator(R); trail = new Trail(); world = new World(R, scene, save.high ? 1 : 0); await prog(62, 'Waxing the board');
  light = new T.DirectionalLight(); light.castShadow = true; const s = light.shadow; s.mapSize.setScalar(save.high ? 2048 : 1024); const c = s.camera; c.left = c.bottom = -34; c.right = c.top = 34; c.near = 10; c.far = 260; s.bias = -0.0006; s.normalBias = 0.07; s.radius = 2.2; scene.add(light, light.target); hemi = new T.HemisphereLight(); scene.add(hemi);
  rider = new Rider(scene); rider.setOutfit(outfit()); rider.setBoard(BOARDS[save.board]); await prog(84, 'Grooming the run'); spray = new Puffs(620); cloud = new Puffs(150, true); flakes = makeFlakes(); scene.add(spray.o, cloud.o, flakes);
  buildUI(); resize(); addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 200)); await loadLevel(li); await prog(100); state = 'menu'; show('menu', true); $('load').style.opacity = 0; setTimeout(() => $('load').remove(), 650); if (!TEST) requestAnimationFrame(loop);
  $('gl').addEventListener('webglcontextlost', e => { e.preventDefault(); location.reload(); });
}
async function loadLevel(i) {
  li = i; def = LEVELS[i]; course = new Course(def); sim = new Sim(course, onEvent); sim.opts.assist = save.assist; sim.opts.st = BOARDS[save.board].st; const sd = v1.set(...def.sun).normalize(); U.uSun.value.copy(sd); U.uHaze.value.set(def.haze); U.uHazeSun.value.set(def.hazeSun); U.uHazeD.value = def.hazeD; U.uSea.value = def.sea; U.uGroom.value = def.groom; U.uTracked.value = def.groom ? 1 : def.avalanche ? 0.12 : 0.3; U.uLamp.value.set(def.lamps ? 1.15 : 0, 45, def.half + (def.lamps ? 6 : 4), def.slope);
  R.toneMappingExposure = def.exposure; light.color.set(def.sunCol); light.intensity = def.sunI; hemi.color.set(def.skyCol); hemi.groundColor.set(def.gndCol); hemi.intensity = def.hemiI; const k = sky.u, S = def.sky; k.uTop.value.set(S.top); k.uMid.value.set(S.mid); k.uHor.value.set(S.hor); k.uCloud.value = S.cloud; k.uNight.value = S.night || 0; k.uSunC.value.set(def.sunCol).multiplyScalar(def.snowfall === 1 ? 0.9 : 1.3); k.uDisk.value = def.snowfall === 1 || S.night ? 0 : 1; if (S.night) { k.uTop.value.multiplyScalar(0.8); }
  peaks.set(def); sea.visible = peaks.group.visible; sea.u.uSunC.value.copy(peaks.mat.uniforms.uSunC.value); sea.u.uAmb.value.copy(peaks.mat.uniforms.uAmb.value); for (const p of [spray, cloud]) { p.u.col.value.set(def.sunCol).multiplyScalar(def.sunI / Math.PI * 0.62 + def.hemiI * 0.2); p.u.sh.value.set(def.skyCol).multiplyScalar(def.hemiI * 0.34 + 0.06); p.l.fill(0); }
  flakes.u.amt.value = def.snowfall; flakes.u.wind.value.set(def.wind * 2.6 + 0.3, -1.3 - def.wind * 0.5, def.wind * 1.4); flakes.u.c.value.setScalar(S.night ? 0.8 : 1); U.uFlut.value = 0.25 + def.wind * 0.6;
  scene.remove(sky); skyScene.add(sky); const nt = k.uDisk.value; k.uDisk.value *= 0.35; envT?.dispose(); envT = pmrem.fromScene(skyScene, 0.02, 0.1, 100); k.uDisk.value = nt; scene.add(sky); scene.environment = envT.texture; scene.environmentIntensity = S.night ? 1.3 : 0.62;
  await tick(); world.load(course); world.update(sim.s, camP, true); trail.last = null; camReady = false; R.shadowMap.needsUpdate = true; rider.g.visible = true; R.compile(scene, cam);
}
function resize() { const w = innerWidth, h = innerHeight; prMax = Math.min(devicePixelRatio || 1, save.high ? 2 : 1.4); pr = Math.min(pr === 1 ? prMax * 0.88 : pr, prMax); if (TEST) pr = devicePixelRatio; R.setPixelRatio(pr); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); restPads(); }

// --- run flow --------------------------------------------------------------
function startRun() { sim.reset(); world.update(sim.s, camP, true); state = 'run'; introT = 0; slow = 1; white = 0; save.runs++; persist(); show('menu', false); show('result', false); show('pause', false); show('hud', true); show('touch', matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window); $('score').textContent = '0'; $('best').textContent = save.best[def.id] ? 'Best ' + fmt(save.best[def.id]) : ''; $('combo').className = ''; $('tip').className = ''; $('av').hidden = !def.avalanche; tips.i = 0; tips.t = 0; trail.last = null; input.clear(); restPads(); if (def.avalanche) camReady = false; }
function toMenu() { state = 'menu'; sim.reset(); world.update(sim.s, camP, true); for (const i of ['hud', 'touch', 'result', 'pause']) show(i, false); show('menu', true); drawCards(); camReady = false; white = 0; }
function finishRun(bad) {
  state = 'done'; show('touch', false); const S = sim.stat, met = def.goals.map(g => g.t === 'score' ? sim.score >= g.n : g.t === 'noCrash' ? !bad && S.crashes === 0 : g.t === 'survive' ? !bad : S[g.t] >= g.n), old = save.goals[def.id] || [], best = sim.score > (save.best[def.id] || 0);
  save.goals[def.id] = def.goals.map((g, i) => !!(old[i] || met[i])); if (best) save.best[def.id] = sim.score; persist();
  setTimeout(() => { if (state !== 'done') return; show('hud', false); $('rT').textContent = bad ? 'Buried' : best && sim.score ? 'New best' : def.name; $('rS').textContent = fmt(sim.score); $('rG').innerHTML = def.goals.map((g, i) => `<li class="${met[i] ? 'ok' : ''}">${goalText(g)}</li>`).join('');
    const top = [...sim.log].sort((a, b) => b.pts - a.pts).slice(0, 4); $('rL').innerHTML = top.map(t => `<li><span>${t.name}</span><b>${fmt(t.pts)}</b></li>`).join('') + `<li><span>Top speed</span><b>${Math.round(S.speed)} km/h</b></li>`; show('result', true); }, bad ? 1300 : 2400);
}
let popT; const pop = (a, b, bad) => { const p = $('pop'); p.children[0].textContent = a; p.children[1].textContent = b || ''; p.className = ''; void p.offsetWidth; p.className = 'go' + (bad ? ' bad' : ''); };
function onEvent(e, d) {
  if (state !== 'run') return; const p = sim.p;
  if (e === 'pop') { sound.fx('pop'); burst(14, 2.2, 0.5); }
  if (e === 'land') { sound.fx('land', clamp(d.into / 16)); shake = Math.max(shake, clamp(d.into / 22) * 0.8); burst(Math.round(10 + d.into * (def.powder ? 6 : 3.4)), 1.5 + d.into * 0.2, def.powder ? 1.3 : 0.8); buzz(d.into > 9 ? 25 : 10); }
  if (e === 'rail') { sound.fx('rail'); buzz(15); }
  if (e === 'gate') sound.fx('gate');
  if (e === 'crash') { sound.fx('crash'); shake = 1; burst(120, 5, 1.5); pop(d, 'Combo lost', true); buzz(60); slow = 0.45; }
  if (e === 'trick') { if (!d.minor) pop(d.name, `${d.grade ? d.grade + '  ' : ''}+${fmt(d.pts)}`); $('cn').textContent = sim.combo.slice(-4).join('  +  '); $('cp').textContent = `${fmt(sim.comboPts)} × ${sim.mult}`; $('combo').className = 'on'; tips.did[/rail|50|slide|press/i.test(d.name) ? 'rail' : 'air'] = 1; }
  if (e === 'bank') { sound.fx('bank'); $('combo').className = ''; } if (e === 'drop') $('combo').className = '';
  if (e === 'finish') { sound.fx('bank'); pop(def.avalanche ? 'You outran it' : 'Run complete', fmt(sim.score)); finishRun(false); } if (e === 'buried') { sound.fx('crash'); pop('Buried', 'The avalanche caught you', true); finishRun(true); }
}
const buzz = n => { try { navigator.vibrate?.(n); } catch {} };
function burst(n, sp, sz) { const p = sim.p, v = sim.v; for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = Math.random(); spray.add(p.x + Math.cos(a) * 0.3, p.y + 0.05, p.z + Math.sin(a) * 0.5, v.x * 0.5 + Math.cos(a) * sp * r, 0.6 + Math.random() * sp * 0.85, v.z * 0.5 + Math.sin(a) * sp * r, 0.5 + Math.random() * 0.8, 0.1 * sz, (0.5 + Math.random() * 1.1) * sz, 0.5); } }

// --- tips on the first runs ------------------------------------------------
const tips = { i: 0, t: 0, did: {} }, touchy = () => !$('touch').hidden;
function tip(dt) { if (save.runs > 3) return; tips.t += dt; const L = touchy() ? [['Slide your left thumb to carve', 1, 6], ['Hold your right thumb, let go to jump', 7, 14], ['In the air: left thumb spins and flips, right thumb grabs', 15, 24], ['Let go before you land and the board lines itself up', 25, 32]] : [['Arrow keys carve, tuck and brake', 1, 6], ['Hold Space, let go to jump', 7, 14], ['In the air: arrows spin and flip, W A S D grab', 15, 24], ['Let go before you land and the board lines itself up', 25, 32]]; const l = L.find(x => tips.t > x[1] && tips.t < x[2]); if (l) $('tip').textContent = l[0]; $('tip').className = l ? 'on' : ''; }

// --- input -----------------------------------------------------------------
const input = { L: null, R: null, keys: {}, clear() { this.L = this.R = null; this.keys = {}; } }, PR = 52;
function restPads() { const w = innerWidth, h = innerHeight, y = h - (h < 520 ? 100 : 142); setPad('padL', Math.max(92, w * 0.23), y, 0, 0, false); setPad('padR', w - Math.max(92, w * 0.23), y, 0, 0, false); }
function setPad(id, x, y, dx, dy, on) { const e = $(id); e.style.left = x + 'px'; e.style.top = y + 'px'; e.classList.toggle('on', on); e.firstElementChild.style.transform = `translate(${dx}px,${dy}px)`; }
function pdown(e) { if (state !== 'run') return; e.preventDefault(); const k = e.clientX < innerWidth / 2 ? 'L' : 'R'; if (input[k]) return; input[k] = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; setPad('pad' + k, e.clientX, e.clientY, 0, 0, true); try { $('touch').setPointerCapture(e.pointerId); } catch {} }
function pmove(e) { for (const k of ['L', 'R']) { const t = input[k]; if (!t || t.id !== e.pointerId) continue; let dx = e.clientX - t.x, dy = e.clientY - t.y; const l = Math.hypot(dx, dy); if (l > PR * 1.35) { const o = l - PR * 1.35; t.x += dx / l * o; t.y += dy / l * o; dx = e.clientX - t.x; dy = e.clientY - t.y; } const s = Math.min(1, PR / (Math.hypot(dx, dy) || 1)); t.dx = dx * s / PR; t.dy = dy * s / PR; setPad('pad' + k, t.x, t.y, t.dx * PR, t.dy * PR, true); } }
function pup(e) { for (const k of ['L', 'R']) if (input[k]?.id === e.pointerId) { input[k] = null; const w = innerWidth, h = innerHeight; setPad('pad' + k, k === 'L' ? Math.max(92, w * 0.23) : w - Math.max(92, w * 0.23), h - (h < 520 ? 100 : 142), 0, 0, false); } }
function readInput() {
  const K = input.keys, I = sim.input, L = input.L, Rr = input.R, dz = v => Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88; let x = (K.ArrowRight ? 1 : 0) - (K.ArrowLeft ? 1 : 0), y = (K.ArrowUp ? 1 : 0) - (K.ArrowDown ? 1 : 0);
  if (L) { x = dz(L.dx); y = dz(-L.dy); if (sim.mode === 'ground') { x = Math.sign(x) * Math.pow(Math.abs(x), 1.3); if (Math.abs(y) < 0.45) y = 0; } } I.x = clamp(x, -1, 1); I.y = clamp(y, -1, 1);
  let gx = (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0), gy = (K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0); I.keyGrab = !!(gx || gy); const air = sim.mode === 'air'; I.hold = !!(Rr || K.Space || (air && I.keyGrab)); if (Rr) { gx = Rr.dx; gy = -Rr.dy; } I.gx = gx; I.gy = gy;
  const s = $('padR').lastElementChild, tx = sim.mode === 'air' ? (sim.grab >= 0 ? GRABS[sim.grab] : 'Grab') : sim.mode === 'rail' ? 'Jump off' : Rr ? 'Let go to jump' : 'Jump'; if (s.textContent !== tx) s.textContent = tx;
}

// --- camera ----------------------------------------------------------------
let camReady = false, fov = 60;
function camera(dt, time) {
  const p = sim.p, port = cam.aspect < 1; let F = 58;
  if (state === 'menu') { const a = 0.62 + Math.sin(time * 0.11) * 0.22, d = port ? 4.1 : 4.4; v1.set(p.x + Math.sin(a) * d, p.y + 1.25, p.z + Math.cos(a) * d); v2.set(p.x, p.y + (port ? 0.52 : 0.75), p.z); if (!port) { v2.x -= 0.9 * Math.cos(a) * 1; v2.z += 0.9 * Math.sin(a); } if (gearOpen) { const bd = gearOpen === 'board', hd = gearOpen === 'style' && (tab === 'head' || tab === 'lens'), a2 = bd ? 1.05 + Math.sin(time * 0.3) * 0.2 : 1.1 + Math.sin(time * 0.35) * 0.45, dd = (bd ? 2.3 : hd ? 1.75 : 3.0) * (port ? 1.12 : 1.15); v1.set(p.x + Math.sin(a2) * dd, p.y + (bd ? 1.35 : hd ? 1.75 : 1.1), p.z + Math.cos(a2) * dd); v2.set(p.x, p.y + (bd ? 0.12 : hd ? 1.55 : 0.88), p.z); if (port) v2.y -= bd ? 0.55 : hd ? 0.26 : 0.62; else { const o = bd ? 0.75 : hd ? 0.4 : 0.85; v2.x += Math.cos(a2) * o; v2.z -= Math.sin(a2) * o; } } F = port ? 56 : 44; if (!camReady) { camP.copy(v1); camL.copy(v2); camReady = true; } camP.lerp(v1, 1 - Math.exp(-3 * dt)); camL.lerp(v2, 1 - Math.exp(-3 * dt)); camD.set(0, 0, -1); }
  else if (state === 'run' && def.avalanche && introT < 2.3) { F = 62; v1.set(p.x + 1.6, p.y + 1.1, p.z - 5.2); v2.set(p.x - 0.6, p.y + 2.6, p.z + 14); camP.copy(v1); camL.copy(v2); camReady = false; }
  else {
    const sp = sim.speed, pipe = course.inPipe(sim.s), air = sim.mode === 'air' ? smooth(0.2, 1.2, sim.airT) : 0; v1.copy(sim.v); v1.y = 0; if (v1.lengthSq() < 1) v1.set(0, 0, -1); v1.normalize(); if (pipe) { v1.x *= 0.3; v1.z = -1; v1.normalize(); } camD.lerp(v1, 1 - Math.exp(-(sim.mode === 'crash' ? 1 : 4.2) * dt)).normalize();
    const D = (port ? 5.0 : 4.5) + sp * 0.035 + air * 1.5 + (state === 'done' ? 1.4 : 0), H = 1.75 + air * 0.55 + sp * 0.006; v2.copy(p).addScaledVector(camD, -D); v2.y += H + (sim.mode === 'ground' ? 0 : 0) + D * def.slope * 0.62; if (pipe) { v2.x *= 0.55; v2.y = Math.max(v2.y, course.terrain(0, -v2.z) + 3); } const gy = course.height(v2.x, -v2.z) + 0.8; if (v2.y < gy) v2.y = gy;
    v3.copy(p).addScaledVector(camD, 4.5); v3.y += 1.0 - 4.5 * def.slope * 0.82 + air * 0.1; if (!camReady) { camP.copy(v2); camL.copy(v3); camReady = true; }
    const blend = state === 'run' && introT < 1.6 && !def.avalanche ? lerp(1.2, 14, smooth(0, 1.6, introT)) : 14; const ky = 1 - Math.exp(-Math.min(blend, 11) * dt), kx = 1 - Math.exp(-blend * dt); camP.x = lerp(camP.x, v2.x, kx); camP.z = lerp(camP.z, v2.z, 1 - Math.exp(-(blend + 8) * dt)); camP.y = lerp(camP.y, v2.y, ky); camL.x = lerp(camL.x, v3.x, kx); camL.z = lerp(camL.z, v3.z, 1 - Math.exp(-(blend + 8) * dt)); camL.y = lerp(camL.y, v3.y, ky); if (camP.y < gy - 0.3) camP.y = gy - 0.3;
    F = (port ? 66 : 56) + clamp((sp - 8) / 26) * 15; }
  fov = damp(fov, F, 3, dt || 0.001); if (dt === 0) fov = F; cam.fov = fov; cam.position.copy(camP); const j = shake * 0.09 + clamp((sim.speed - 24) / 60) * 0.03 * (state === 'run' ? 1 : 0); if (j) { cam.position.x += (Math.sin(time * 71) + Math.sin(time * 43)) * 0.5 * j; cam.position.y += Math.sin(time * 59) * j; }
  cam.lookAt(camL); if (state === 'run' && sim.mode === 'ground') cam.rotateZ(-sim.lean * 0.035 * clamp(sim.speed / 15)); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
}

// --- effects ---------------------------------------------------------------
let acc = 0;
function effects(dt, time) {
  const p = sim.p, v = sim.v, sp = sim.speed, on = state !== 'menu' && sim.mode === 'ground';
  if (on && sp > 3) { const base = def.powder ? 0.5 : 0.06, k = clamp(sim.skid * 1.1 + base * clamp(sp / 16) + Math.abs(sim.lean) * 0.22 * clamp(sp / 14)); acc += k * 230 * dt; const side = Math.sign(sim.lean || 0.01), rx = -v.z / sp, rz = v.x / sp; while (acc > 1) { acc--; const o = (Math.random() - 0.5) * 1.3, d = sim.d, s = side * -(0.4 + Math.random() * 0.9), hi = 0.5 + Math.random() * (1.2 + sim.skid * 2.6 + (def.powder ? 1.1 : 0)); spray.add(p.x + d.x * o - rx * s * 0.1, p.y + 0.04, p.z + d.z * o - rz * s * 0.1, v.x * 0.42 + rx * s * (1.4 + k * 3.8), hi, v.z * 0.42 + rz * s * (1.4 + k * 3.8), 0.35 + Math.random() * 0.75, 0.05, (0.35 + Math.random() * 0.95) * (def.powder ? 1.25 : 0.8), 0.32 + k * 0.25); } }
  spray.step(dt, 5.5, 1.1);
  if (sim.aval !== null && state !== 'menu') { const gap = sim.s - sim.aval; for (let i = 0; i < 2; i++) { const u = (Math.random() - 0.5) * 95, s = sim.aval - Math.random() * 26, y = course.terrain(course.cx(s) + u, s); cloud.add(course.cx(s) + u, y + 2 + Math.random() * 9, -s, (Math.random() - 0.5) * 5, 2 + Math.random() * 6, -(sim.avalV || 12) * (0.8 + Math.random() * 0.4), 1.8 + Math.random(), 8, 15 + Math.random() * 12, 0.75); }
    if (gap < 40 && Math.random() < 0.7) { const sd = Math.random() < 0.5 ? -1 : 1; spray.add(p.x + sd * (3 + Math.random() * 7), p.y + 0.5 + Math.random() * 3, p.z + 7, -sd * 1.5, 1, v.z * 1.35 - 4, 1.2, 0.8, 4, 0.5 * (1 - gap / 40)); } shake = Math.max(shake, clamp(1 - gap / 60) * 0.55); white = damp(white, sim.mode === 'buried' ? 1 : clamp(1 - gap / 13) * 0.6, 3, dt); } cloud.step(dt, 0.6, 0.5); cloud.o.visible = sim.aval !== null; $('white').style.opacity = white.toFixed(2);
  trail.update(R, p, on || (state === 'menu' && false), lerp(0.24, 0.15, clamp(Math.abs(sim.lean) + sim.skid * -1)) + sim.skid * 0.32 + (def.powder ? 0.06 : 0), sim.lean);
  const h = course.height(p.x, -p.z), ab = p.y - h; U.uRider.value.set(p.x, h, p.z, clamp(1 - ab / 2.2) * 0.85); U.uTime.value = time; U.uCloth.value = damp(U.uCloth.value, 0.12 + def.wind * 0.2 + clamp((state === 'menu' ? 0 : sp) / 26) * 1.0 + (sim.mode === 'air' ? 0.35 : 0), 5, dt); shake = damp(shake, 0, 3.5, dt);
  // sun follows the rider, snapped to whole shadow texels
  const c = v1.copy(p); c.z -= state === 'menu' ? 6 : 17; c.y -= state === 'menu' ? 0 : 17 * def.slope; const w = 68 / light.shadow.mapSize.x; light.target.position.copy(c); light.position.copy(c).addScaledVector(U.uSun.value, 130); light.updateMatrixWorld(); light.target.updateMatrixWorld(); const m = light.shadow.camera; m.position.copy(light.position); m.lookAt(c); m.updateMatrixWorld(); v2.copy(c).applyMatrix4(m.matrixWorldInverse.copy(m.matrixWorld).invert()); const ox = v2.x, oy = v2.y; v2.set(0, 0, 0).applyMatrix4(m.matrixWorldInverse); const sx = Math.round(v2.x / w) * w - v2.x, sy = Math.round(v2.y / w) * w - v2.y; v3.setFromMatrixColumn(m.matrixWorld, 0).multiplyScalar(-sx); light.position.add(v3); light.target.position.add(v3); v3.setFromMatrixColumn(m.matrixWorld, 1).multiplyScalar(-sy); light.position.add(v3); light.target.position.add(v3);
  sea.position.set(cam.position.x, cam.position.y + def.sea - 34, cam.position.z); peaks.group.position.set(cam.position.x, cam.position.y - 330, cam.position.z); const px = innerHeight * pr / (2 * Math.tan(cam.fov * Math.PI / 360)); spray.u.px.value = cloud.u.px.value = flakes.u.px.value = px;
}
let hudT = 0, dispScore = 0;
function hud(dt) { dispScore = sim.score < dispScore ? 0 : damp(dispScore, sim.score, 9, dt); if ((hudT += dt) < 0.06) return; hudT = 0; $('score').textContent = fmt(Math.abs(dispScore - sim.score) < 6 ? sim.score : dispScore); $('kmh').textContent = Math.round(sim.speed * 3.6); $('pr').style.width = clamp(sim.s / def.length) * 100 + '%'; if (sim.aval !== null) $('av').style.width = clamp(sim.aval / def.length) * 100 + '%'; $('flow').firstElementChild.style.width = sim.flow * 100 + '%'; $('flow').className = sim.flow >= 1 ? 'full' : ''; }

// --- loop ------------------------------------------------------------------
let lite = false, last = 0, time = 0, avg = 16, cnt = 0;
function frame(dt) {
  time += dt; let g = dt; if (state === 'run' || state === 'done') { slow = damp(slow, 1, 2.2, dt); g = dt * slow; introT += dt; readInput(); if (state === 'done') { sim.input.x = sim.input.y = 0; sim.input.hold = false; } if (!(def.avalanche && introT < 0.8)) sim.step(g); hud(dt); if (state === 'run') tip(dt); }
  if (state === 'menu') { basisMenu(); } rider.update(sim, Math.max(g, 1e-4), { menu: state === 'menu', time }); world.update(sim.s, camP); camera(dt, time); effects(g, time); sound.set(sim, state === 'run' || state === 'done'); R.render(scene, cam);
}
function basisMenu() { sim.v.set(0, 0, -0.01); }
function loop(t) {
  requestAnimationFrame(loop); const raw = t - last; last = t; if (document.hidden || state === 'load' || paused) return; frame(clamp(raw / 1000, 0.001, 0.05));
  if (raw < 200) { avg = lerp(avg, raw, 0.06); if (++cnt > 45) { cnt = 0; const o = pr; if (avg > 19.5) pr = Math.max(0.7, pr * (avg > 26 ? 0.82 : 0.92)); else if (avg < 17.2 && pr < prMax && state === 'menu') pr = Math.min(prMax, pr * 1.05); if (avg > 24 && pr < prMax * 0.72 && !lite) { lite = true; world.NT = 24; light.shadow.mapSize.setScalar(1024); light.shadow.map?.dispose(); light.shadow.map = null; world.lastFill = 1e9; } if (o !== pr) { R.setPixelRatio(pr); R.setSize(innerWidth, innerHeight, false); } } }
}

// --- interface -------------------------------------------------------------
let paused = false, gearOpen = false, swapping = false; const pause = v => { if (v && state !== 'run') return; paused = v; show('pause', v); input.clear(); restPads(); if (sound.a) v ? sound.a.suspend() : sound.a.resume(); };
const full = () => { const e = document.documentElement; try { if (!document.fullscreenElement && matchMedia('(pointer:coarse)').matches) (e.requestFullscreen || e.webkitRequestFullscreen)?.call(e, { navigationUI: 'hide' })?.catch?.(() => {}); } catch {} };
function drawCards() { $('cards').innerHTML = LEVELS.map(l => { const g = save.goals[l.id] || []; return `<article><div class="nm">${l.name}</div><p class="meta">${l.kind} · ${l.time} · ${l.temp}</p><p class="blurb">${l.blurb}</p><ul class="goals">${l.goals.map((x, i) => `<li class="${g[i] ? 'ok' : ''}">${goalText(x)}</li>`).join('')}</ul><p class="hi">${save.best[l.id] ? 'Best run ' + fmt(save.best[l.id]) : 'Not ridden yet'}</p></article>`; }).join(''); $('cards').scrollLeft = li * $('cards').clientWidth; }
const goCard = i => { i = (i + LEVELS.length) % LEVELS.length; $('cards').scrollTo({ left: i * $('cards').clientWidth, behavior: Math.abs(i - li) > 1 ? 'auto' : 'smooth' }); pickLevel(i); };
async function pickLevel(i) { if (i === li || swapping) return; swapping = true; const w = $('white'); w.style.transition = 'opacity .22s'; w.style.background = LEVELS[i].sky.night ? '#0a1424' : '#dfe8f1'; w.style.opacity = white = 1; await new Promise(r => setTimeout(r, 240)); await loadLevel(i); white = 0; w.style.opacity = 0; setTimeout(() => { w.style.transition = ''; w.style.background = '#fff'; swapping = false; const k = Math.round($('cards').scrollLeft / $('cards').clientWidth); if (state === 'menu' && k !== li) pickLevel(k); }, 260); }
const STATS = ['Speed', 'Spin', 'Pop', 'Edge'];
const choose = (k, i, L, id) => { save[k] = i; persist(); sound.fx('ui'); if (k === 'board') { rider.setBoard(BOARDS[i]); sim.opts.st = BOARDS[i].st; boardInfo(); } else rider.setOutfit(outfit()); [...$(id).children].forEach((e, j) => e.setAttribute('aria-pressed', j === i)); };
function boardInfo() { const b = BOARDS[save.board]; $('bName').textContent = b.name; $('bType').textContent = b.type; $('bStats').innerHTML = STATS.map((s, i) => `<div><span>${s}</span><i><u style="width:${b.st[i] * 20}%"></u></i></div>`).join(''); }
function fillPicker(id, k, L, art, label) { const w = $(id); if (!w.children.length) L.forEach((o, i) => { const e = document.createElement('button'); e.append(art(o)); const s = document.createElement('span'); s.textContent = o.name; e.append(s); e.setAttribute('aria-label', o.name); e.onclick = () => choose(k, i, L, id); w.append(e); }); [...w.children].forEach((e, j) => e.setAttribute('aria-pressed', j === save[k])); requestAnimationFrame(() => { const e = w.children[save[k]]; if (e) w.scrollLeft = e.offsetLeft - w.clientWidth / 2 + e.offsetWidth / 2; }); }
let tab = 'top'; const TABS = { top: [TOPS, 'top'], pants: [PANTS, 'pants'], head: [HEADS, 'head'], lens: [LENSES, 'lens'] };
function styleTab(k) { tab = k; for (const b of $('tabs').children) b.setAttribute('aria-pressed', b.dataset.k === k); $('wear').textContent = ''; fillPicker('wear', k, TABS[k][0], o => swatch(TABS[k][1], o)); }
function openGear(k) { gearOpen = k; show(k === 'board' ? 'boardSel' : 'gear', true); $('pick').style.visibility = 'hidden'; if (k === 'board') { fillPicker('boards', 'board', BOARDS, b => boardArt(b, 0, 60, 308)); boardInfo(); } else styleTab(tab); }
function buildUI() {
  drawCards(); let st; $('cards').addEventListener('scroll', () => { clearTimeout(st); st = setTimeout(() => { const i = Math.round($('cards').scrollLeft / $('cards').clientWidth); if (state === 'menu') pickLevel(i); }, 130); }); addEventListener('resize', () => { $('cards').scrollLeft = li * $('cards').clientWidth; });
  const on = (id, f) => $(id).addEventListener('click', () => { sound.start(); sound.fx('ui'); f(); }); on('prev', () => goCard(li - 1)); on('next', () => goCard(li + 1)); on('go', () => { if (swapping) return; full(); startRun(); }); on('bPause', () => pause(true)); on('pRes', () => pause(false)); on('pRe', () => { pause(false); startRun(); }); on('pQuit', () => { pause(false); toMenu(); }); on('rRe', startRun); on('rQuit', toMenu); on('rNext', async () => { const n = (li + 1) % LEVELS.length; toMenu(); $('cards').scrollLeft = n * $('cards').clientWidth; pickLevel(n); });
  const sets = () => show('sets', true); on('bSet', sets); on('pSet', sets); on('bGear', () => openGear('style')); on('bBoard', () => openGear('board')); for (const b of $('tabs').children) b.addEventListener('click', () => { sound.fx('ui'); styleTab(b.dataset.k); }); document.querySelectorAll('.close').forEach(b => b.addEventListener('click', () => { show('sets', false); show('gear', false); show('boardSel', false); gearOpen = false; document.querySelector('#pick').style.visibility = ''; }));
  const bind = (id, k, f) => { const e = $(id); e.checked = save[k]; e.addEventListener('change', () => { save[k] = e.checked; persist(); f?.(e.checked); }); }; sound.on = save.sound; sound.music = save.music; bind('oSound', 'sound', v => sound.mute(!v)); bind('oMusic', 'music', v => sound.music = v); bind('oAssist', 'assist', v => sim.opts.assist = v); bind('oHigh', 'high', v => { light.shadow.mapSize.setScalar(v ? 2048 : 1024); light.shadow.map?.dispose(); light.shadow.map = null; pr = 1; resize(); });
  const t = $('touch'); t.addEventListener('pointerdown', pdown); t.addEventListener('pointermove', pmove); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) t.addEventListener(k, pup); for (const k of ['touchstart', 'touchmove', 'gesturestart']) t.addEventListener(k, e => e.preventDefault(), { passive: false }); document.addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('dblclick', e => e.preventDefault());
  addEventListener('keydown', e => { if (e.code === 'KeyP' || e.code === 'Escape') { pause(!paused); return; } if (state === 'menu' && !gearOpen && $('sets').hidden) { if (e.code === 'ArrowRight') { e.preventDefault(); goCard(li + 1); } if (e.code === 'ArrowLeft') { e.preventDefault(); goCard(li - 1); } if (e.code === 'Enter' && !swapping && document.activeElement.tagName !== 'BUTTON') { sound.start(); startRun(); } } if (state === 'run' && !paused) { input.keys[e.code] = true; if (/Arrow|Space/.test(e.code)) e.preventDefault(); } }); addEventListener('keyup', e => { input.keys[e.code] = false; }); addEventListener('blur', () => { input.clear(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
}
// installable app: only on its own site, not inside another page's frame
if (window.top === window.self && !TEST) {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios && !navigator.standalone && !save.hint) { show('inst', true); $('instX').addEventListener('click', () => { save.hint = true; persist(); show('inst', false); }); }
}
if (TEST) window.G = { get scene() { return scene; }, get trail() { return trail; }, get world() { return world; }, T, get sim() { return sim; }, get course() { return course; }, get R() { return R; }, get state() { return state; }, get rider() { return rider; }, get cam() { return cam; }, loadLevel, startRun, toMenu, frame, sound, save, camReset() { camReady = false; }, U, light, input };
boot().then(() => { if (TEST) window.READY = true; }).catch(e => { console.error(e); const m = $('loadmsg'); if (m) m.textContent = 'This device could not start the 3D view. ' + (e.message || ''); });
