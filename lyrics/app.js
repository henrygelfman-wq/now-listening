import { Stage, Glow, parseLyrics } from './engine.js';

const $ = id => document.getElementById(id), body = document.body;
const KEY = 'nowlistening.lyrics.';
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(KEY + k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(KEY + k, JSON.stringify(v)); return true; } catch { return false; } };

/* ---------- finding songs and lyrics ---------- */
async function getJSON(url) {
  const c = new AbortController(), id = setTimeout(() => c.abort(), 12000);
  try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(id); }
}
let calls = 0;
function deezer(q) {                   // Deezer's search answers scripts, not fetch
  return new Promise((ok, no) => {
    const name = `__dz${calls++}`, s = document.createElement('script');
    const done = f => v => { clearTimeout(id); window[name] = () => {}; s.remove(); f(v); };
    const id = setTimeout(done(no), 9000);
    window[name] = done(ok); s.onerror = done(no);
    s.src = `https://api.deezer.com/search?limit=15&output=jsonp&callback=${name}&q=${encodeURIComponent(q)}`;
    document.head.append(s);
  }).then(r => (r?.data || []).map(d => ({ title: d.title, artist: d.artist.name, duration: d.duration, thumb: d.album.cover_medium, cover: d.album.cover_xl || d.album.cover_big })));
}
const itunes = q => getJSON(`https://itunes.apple.com/search?media=music&entity=song&limit=15&term=${encodeURIComponent(q)}`)
  .then(r => r.results.map(d => ({ title: d.trackName, artist: d.artistName, duration: d.trackTimeMillis / 1000, thumb: d.artworkUrl100, cover: d.artworkUrl100?.replace('100x100', '1000x1000') })));
async function findSongs(q) {
  let r; try { r = await deezer(q); } catch { return itunes(q); }
  return r.length ? r : itunes(q).catch(() => []);
}
const plain = s => s.replace(/\s*[([](?:feat|ft|with|explicit|clean|remaster)[^)\]]*[)\]]/gi, '').replace(/\s+-\s+.*(remaster|version|edit|mix|single).*$/i, '').trim();
async function findLyrics(song) {
  const q = new URLSearchParams({ track_name: plain(song.title) }); if (song.artist) q.set('artist_name', song.artist);
  const base = 'https://lrclib.net/api/search?';
  const usable = r => r.filter(x => x.syncedLyrics || x.hasWordSync);
  let list = usable(await getJSON(base + q));
  if (!list.length) list = usable(await getJSON(base + new URLSearchParams({ q: `${plain(song.title)} ${song.artist || ''}`.trim() })));
  if (!list.length) return null;
  // Closest length wins, since other edits drift; word-by-word timing breaks near ties.
  const off = x => song.duration ? Math.abs(x.duration - song.duration) : 0;
  list.sort((a, b) => (off(a) - (a.hasWordSync ? 2 : 0)) - (off(b) - (b.hasWordSync ? 2 : 0)));
  for (const x of list.slice(0, 4)) { const lines = parseLyrics(x); if (lines.length) return { lines, duration: song.duration || x.duration }; }
  return null;
}

/* ---------- colours from the cover ---------- */
const BASE = [[1, .93, .72], [1, .32, .13], [1, .72, .25]];
function palette(img) {
  const c = document.createElement('canvas'); c.width = c.height = 48; const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, 48, 48); const d = g.getImageData(0, 0, 48, 48).data, bins = Array.from({ length: 18 }, () => [0, 0, 0, 0]);
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255, gr = d[i + 1] / 255, b = d[i + 2] / 255, hi = Math.max(r, gr, b), lo = Math.min(r, gr, b), k = hi - lo; if (k < .12) continue;
    const h = hi === r ? ((gr - b) / k + 6) % 6 : hi === gr ? (b - r) / k + 2 : (r - gr) / k + 4, w = k * k * hi, o = bins[Math.floor(h * 3) % 18];
    o[0] += r * w; o[1] += gr * w; o[2] += b * w; o[3] += w;
  }
  if (bins.reduce((n, b) => n + b[3], 0) < 14) return BASE;       // black-and-white covers get the warm default
  const vivid = b => { const c = b.slice(0, 3).map(v => v / b[3]), hi = Math.max(...c), lo = Math.min(...c); return c.map(v => .08 + .92 * ((v - lo) / (hi - lo || 1) * .82 + .18)); };
  const picked = [];
  for (const [b, i] of bins.map((b, i) => [b, i]).sort((x, y) => y[0][3] - x[0][3])) {
    if (!b[3] || picked.length === 2) break;
    if (picked.every(p => Math.min(Math.abs(p[1] - i), 18 - Math.abs(p[1] - i)) > 2)) picked.push([b, i]);
  }
  const a = vivid(picked[0][0]), b = picked[1] && picked[1][0][3] > picked[0][0][3] * .04 ? vivid(picked[1][0]) : [1, .9, .75];
  return [a, b, a.map(v => v * .5 + .5)];
}

/* ---------- player ---------- */
const stage = new Stage($('words')), glow = new Glow($('glow')), audio = $('audio');
const motion = matchMedia('(prefers-reduced-motion:reduce)');
stage.calm = motion.matches; motion.addEventListener('change', e => { stage.calm = e.matches; stage.build(); });
let song = null, lines = [], mode = 'idle';          // idle, ready, playing, paused
let zero = 0, held = 0, nudge = 0, source = 'tap', ended = false, hide = 0, visit = 0, fileURL = null;

const isFile = () => source === 'file';
function songTime() {
  if (mode === 'idle' || mode === 'ready') return null;
  if (isFile()) return audio.currentTime + nudge;
  return (mode === 'paused' ? held : (Date.now() - zero) / 1000) + nudge;
}
function view(v) { body.dataset.view = v; }
function sheet(s) { if (s) body.dataset.sheet = s; else delete body.dataset.sheet; }
function controls(show, stay) { body.classList.toggle('controls', show); clearTimeout(hide); if (show && !stay) hide = setTimeout(() => controls(false), 4500); }
function setMode(m) { mode = m; body.classList.toggle('ready', m === 'ready'); $('toggle').textContent = m === 'paused' ? 'Play' : 'Pause'; if (m === 'playing') stayAwake(); }
function showOffset() { $('offset').textContent = Math.abs(nudge) < .05 ? 'In sync' : `${nudge > 0 ? '+' : '−'}${Math.abs(nudge).toFixed(1)} s`; }
function startAt(t) { ended = false; if (isFile()) { audio.currentTime = Math.max(0, t - nudge); audio.play().catch(() => {}); } else zero = Date.now() - (t - nudge) * 1000; setMode('playing'); }

function setCover(src) {
  const el = $('artImg'), use = (url, cors) => {
    if (cors) el.crossOrigin = 'anonymous'; else el.removeAttribute('crossorigin');
    el.onload = () => { let p = BASE; try { p = palette(el); } catch { /* cover host kept its pixels private */ }
      glow.colors = p; const c = p === BASE ? BASE[2] : p[2]; stage.setAccent(`rgb(${c.map(v => Math.round(v * 255))})`); };
    el.onerror = () => cors ? use(url, false) : el.removeAttribute('src');
    el.src = url;
  };
  glow.colors = BASE; if (src) use(src, true); else el_clear(el);
}
function el_clear(el) { el.onload = el.onerror = null; el.removeAttribute('src'); }

function begin(s, l, how) {
  song = s; lines = l; source = how; nudge = how === 'link' ? load('lead', 0) : 0; ended = false; showOffset();
  $('sTitle').textContent = s.title; $('sArtist').textContent = s.artist || '';
  $('firstLine').textContent = l[0].text;
  setCover(s.cover); stage.setLines(l); sheet(); view('player'); controls(false); fillLines();
}
function remember(s, l) {
  let r = load('recent', []).filter(x => !(x.song.title === s.title && x.song.artist === s.artist));
  r.unshift({ song: s, lines: l }); r = r.slice(0, 12); while (r.length && !save('recent', r)) r.pop();
}
async function open(s, how = 'tap') {
  const mine = ++visit, kept = load('recent', []).find(x => x.song.title === s.title && x.song.artist === s.artist);
  note(`Getting the words to “${s.title}”…`);
  let l = kept?.lines, full = kept ? kept.song : s;
  if (!l) {
    try { const r = await findLyrics(s); if (mine !== visit) return; if (r) { l = r.lines; full = { ...s, duration: r.duration }; } }
    catch { if (mine === visit) note('Could not reach the lyrics service. Check your connection and try again.'); return; }
  }
  if (!l) return note(`No timed lyrics for “${s.title}” yet. Try another version of the song.`);
  note(''); remember(full, l); begin(full, l, how); if (how === 'tap') setMode('ready');
}

/* ---------- home ---------- */
const note = t => { $('note').textContent = t; };
function showList(title, items, pick) {
  $('listTitle').textContent = title; $('listTitle').hidden = !items.length;
  $('list').replaceChildren(...items.map(s => {
    const li = document.createElement('li'), b = document.createElement('button'), im = document.createElement(s.thumb ? 'img' : 'i');
    if (s.thumb) { im.src = s.thumb; im.alt = ''; im.loading = 'lazy'; }
    const d = document.createElement('div'), t = document.createElement('b'), a = document.createElement('span'); t.textContent = s.title; a.textContent = s.artist;
    d.append(t, a); b.append(im, d); b.onclick = () => pick(s); li.append(b); return li;
  }));
}
const recents = () => showList('Recent', load('recent', []).map(r => r.song), s => open(s));
let typing = 0, asked = 0;
async function search() {
  const q = $('q').value.trim(), mine = ++asked; clearTimeout(typing);
  if (!q) { note(''); return recents(); }
  note('Searching…');
  try { const r = await findSongs(q); if (mine !== asked) return; note(r.length ? '' : 'No songs found. Try the title and artist.'); showList('Songs', r, s => { $('q').blur(); open(s); }); }
  catch { if (mine === asked) note('Search is not reachable. Check your connection and try again.'); }
}
$('q').addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(search, 400); });
$('searchForm').addEventListener('submit', e => { e.preventDefault(); $('q').blur(); search(); });

/* Original words, so the demo needs no song and no connection. */
const DEMO = `[00:02.00]Midnight in the city
[00:04.30]every window is a star
[00:06.90]Rain on the road, we keep moving
[00:10.00]Turn the music up
[00:12.00]let it burn like fire
[00:14.40]Hold your breath
[00:16.00]and watch the whole world slow down
[00:19.20]One more time
[00:20.80]before the sun comes back
[00:23.60]`;
$('demo').onclick = () => { visit++; begin({ title: 'Demo', artist: 'Now Listening', cover: 'icon-512.png', duration: 25 }, parseLyrics({ syncedLyrics: DEMO }), 'demo'); startAt(0); };

$('pickFile').onclick = () => $('file').click();
$('file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return; const mine = ++visit;
  if (fileURL) URL.revokeObjectURL(fileURL); audio.src = fileURL = URL.createObjectURL(f);
  const name = f.name.replace(/\.[^.]+$/, '').replace(/^\d+[\s.-]+/, '').replace(/_/g, ' '), cut = name.split(/\s+-\s+/);
  note(`Matching “${name}”…`);
  const length = await new Promise(ok => { audio.onloadedmetadata = () => ok(audio.duration); audio.onerror = () => ok(0); setTimeout(() => ok(0), 5000); });
  if (!length) return note('This file could not be played. Songs downloaded in Apple Music are locked to that app.');
  try {
    const found = (await findSongs(name).catch(() => []))[0], s = { ...(found || { title: cut[1] || cut[0], artist: cut[1] ? cut[0] : '' }), duration: length };
    const r = await findLyrics(s); if (mine !== visit) return;
    if (!r) return note(`No timed lyrics for “${s.title}”. Naming the file “Artist - Title” helps.`);
    note(''); begin(s, r.lines, 'file'); setMode('paused'); audio.play().then(() => setMode('playing')).catch(() => controls(true, true));
  } catch { note('Could not reach the lyrics service. Check your connection and try again.'); }
};
audio.onended = () => { setMode('paused'); controls(true, true); };

/* ---------- player controls ---------- */
$('surface').onclick = () => { if (mode === 'ready') { startAt(lines[0].words[0].t + .15); return; } controls(!body.classList.contains('controls'), mode === 'paused'); };
const shift = by => { nudge = Math.round((nudge + by) * 10) / 10; showOffset(); if (source === 'link') save('lead', nudge); controls(true, mode === 'paused'); };
$('early').onclick = () => shift(-.2); $('late').onclick = () => shift(.2);
$('restart').onclick = () => { startAt(nudge); controls(true); };
$('toggle').onclick = () => {
  if (mode === 'playing') { held = (Date.now() - zero) / 1000; audio.pause(); setMode('paused'); controls(true, true); }
  else { if (isFile()) audio.play().catch(() => {}); else zero = Date.now() - held * 1000; setMode('playing'); controls(true); }
};
$('back').onclick = () => { visit++; audio.pause(); setMode('idle'); controls(false); lines = []; stage.setLines([]); glow.colors = BASE; recents(); $('q').value = ''; note(''); view('home'); };
function fillLines() {
  $('lineList').replaceChildren(...lines.map(l => { const li = document.createElement('li'), b = document.createElement('button'); b.textContent = l.text; b.onclick = () => { startAt(l.words[0].t + .15); sheet(); controls(true); }; li.append(b); return li; }));
}
function openLines() {
  const t = songTime() ?? -1; let now = null;
  [...$('lineList').querySelectorAll('button')].forEach((b, i) => { const on = lines[i].t <= t && (lines[i + 1]?.t ?? Infinity) > t; b.className = on ? 'now' : ''; if (on) now = b; });
  sheet('lines'); if (now) now.scrollIntoView({ block: 'center' }); else $('lines').scrollTop = 0;
}
$('showLines').onclick = $('pickLine').onclick = openLines;
$('closeLines').onclick = $('closeHow').onclick = () => sheet();
const address = location.origin + location.pathname.replace(/index\.html$/, '') + '?song=';
$('addr').textContent = address; $('oneTap').onclick = () => { sheet('how'); $('how').scrollTop = 0; };
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(address); $('copy').textContent = 'Copied'; } catch { getSelection().selectAllChildren($('addr')); $('copy').textContent = 'Selected'; } setTimeout(() => { $('copy').textContent = 'Copy'; }, 1800); };
addEventListener('keydown', e => { if (e.key === 'Escape') sheet(); });

let lock = null;
async function stayAwake() { try { if (!lock || lock.released) lock = await navigator.wakeLock?.request('screen'); } catch { /* not offered here */ } }
document.addEventListener('visibilitychange', () => { if (!document.hidden && mode === 'playing') stayAwake(); });

/* ---------- drawing ---------- */
const standalone = navigator.standalone || matchMedia('(display-mode:standalone)').matches;
function fit() {
  const r = $('words').getBoundingClientRect(); if (!r.width) return;
  stage.resize(r.width, r.height, Math.min(devicePixelRatio || 1, 3)); glow.resize(r.width, r.height, standalone && Math.min(r.width, r.height) < 500 ? 54 : 14);
}
addEventListener('resize', fit); new ResizeObserver(fit).observe($('words')); fit();
let minute = -1;
function frame() {
  requestAnimationFrame(frame);
  const wall = performance.now() / 1000, t = songTime(), playing = body.dataset.view === 'player', d = new Date();
  if (d.getMinutes() !== minute) { minute = d.getMinutes(); $('date').textContent = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }); $('time').textContent = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/i, ''); }
  stage.draw(playing ? t : null, stage.calm ? 0 : wall);
  const a = playing ? stage.art(t) : 0; $('art').style.opacity = a.toFixed(3); $('songInfo').style.opacity = a.toFixed(3);
  glow.draw(stage.calm ? 40 : wall, stage.calm ? 0 : stage.energy || 0);
  if (playing && mode === 'playing' && !ended && !isFile()) {
    const last = lines[lines.length - 1].words.at(-1).t;
    if (t > Math.max(last + 6, song.duration || 0)) { ended = true; if (source === 'demo') startAt(0); else controls(true, true); }
  }
}
frame(); recents();

/* Opened by the shortcut: the song restarted as this page was asked for, so count from then. */
const asked1 = new URLSearchParams(location.search).get('song');
if (asked1) {
  const [title, artist = ''] = asked1.split('|').map(s => s.trim());
  if (title) (async () => {
    const mine = visit;
    note(`Getting the words to “${title}”…`);
    const norm = s => plain(s).toLowerCase(), found = await findSongs(`${plain(title)} ${artist}`).catch(() => []);
    const hit = found.find(s => norm(s.title) === norm(title)) || found[0];
    if (mine !== visit) return;
    await open({ ...(hit || {}), title, artist }, 'link');
    if (song && song.title === title && body.dataset.view === 'player') { zero = performance.timeOrigin; setMode('playing'); }
  })();
}
