(() => {
const $ = i => document.getElementById(i), cap = n => window.claude?.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null);
const OPUS = 'AI Producer by OpusClip', HF = 'Higgsfield';
const INFO = {
  second: ['One-second cuts', 'Quick details under one line that stays up. Loops back to its first frame.', 'a fishing village straight out of a postcard', 'Say what the place is, never its name: "the cutest [place] straight out of [film]". Put the name in your caption.'],
  drop: ['Wait for the drop', 'One ordinary shot, a burst, then the scenery lands on the beat.', 'we almost skipped this place', 'Shows over the ordinary opening shot. Set up what is coming.'],
  guess: ['Guess where', 'Eight clues, and the place name only at the end.', 'guess where this is. nobody gets it right', 'Ask something people will answer in the comments.'],
  copy: ['Cloned video', '', 'the trip I keep thinking about', 'Goes where the original keeps its words.'],
};
const st = { clips: [], style: 'second', ref: null, song: null, sound: 'beat', picks: [], bp: null, sel: -1, undo: [], film: null, token: 0, touched: false };
const sample = SAMPLE(), pool = () => st.clips.length ? st.clips : sample;
let P, sound = null, busy = null, playing = null, t0 = performance.now(), sampleReady;
const say = (id, m, bad) => { $(id).textContent = m; $(id).classList.toggle('bad', !!bad); };

/* ---------- the edit ---------- */
function soundInfo() {
  if (st.sound === 'ref' && st.ref?.buf) return { kind: 'ref', beat: st.ref.beat?.beat ?? .5 };
  if (st.sound === 'song' && st.song) return { kind: 'song', beat: st.song.h?.beat ?? .5 };
  const bpm = st.style === 'copy' ? st.ref.beat?.bpm ?? 120 : TC.RECIPES[st.style].bpm; return { kind: 'beat', beat: 60 / bpm, bpm };
}
function rebuild(keep = true) {
  const si = soundInfo(); st.bp = TC.blueprint(st.style, st.ref, si); st.si = si;
  st.picks = TC.plan(pool(), st.bp, keep && st.picks.length === st.bp.shots.length ? st.picks : null); changed(true);
}
function changed(audioToo) {
  st.film = null; $('film').hidden = true; $('film').pause(); $('save').hidden = true; $('play').hidden = false; $('view').hidden = false;
  if (audioToo) { stop(); sound = null; } st.y = TC.wordsY(st.picks); st.bigY = TC.bigY(st.bp, st.picks);
  $('tag').textContent = st.clips.length ? 'Preview' : 'Sample trip'; $('tag').hidden = false; $('make').hidden = false; $('undo').disabled = !st.undo.length;
  drawStrip(); drawStyles(); posters();
}
const words = () => ({ hook: $('hook').value, place: $('place').value, y: st.y, bigY: st.bigY });
async function posters() { // one still per shot, enough to judge the edit before rendering
  const tk = ++st.token;
  for (const m of st.picks) {
    if (m.clip.kind !== 'video' || m.poster) continue;
    for await (const f of TC.framesAt(m.clip, [m.t0 + m.span * .5])) { const c = TC.mk(216, 384), a = P.crop(m.clip, m.w.cx); f.draw(c.getContext('2d'), ...a, 0, 0, 216, 384); m.poster = c; }
    if (tk !== st.token) return; paintThumb(m);
  }
}
const thumbs = new Map();
function paintThumb(m) { const c = thumbs.get(m); if (!c) return; const x = c.getContext('2d'); if (m.clip.kind === 'video') { if (m.poster) x.drawImage(m.poster, 0, 19, 216, 324, 0, 0, 104, 156); } else { const [a, b, w, h] = P.crop(m.clip, m.w.cx); m.clip.kind === 'photo' ? x.drawImage(m.clip.img, a, b, w, h, 0, -14, 104, 185) : m.clip.paint(x, m.t0 + m.span / 2, a, b, w, h, 0, -14, 104, 185); } }
function drawStrip() {
  const s = $('strip'), left = s.scrollLeft; s.textContent = ''; thumbs.clear();
  st.picks.forEach((m, i) => {
    const b = document.createElement('button'), sh = st.bp.shots[i]; b.setAttribute('aria-pressed', i === st.sel); b.setAttribute('aria-label', `Shot ${i + 1}, ${sh.d.toFixed(1)} seconds, from ${m.clip.name}`);
    if (sh.pic) { const c = TC.mk(104, 156), k = Math.max(104 / sh.pic.width, 156 / sh.pic.height); c.getContext('2d').drawImage(sh.pic, 52 - sh.pic.width * k / 2, 78 - sh.pic.height * k / 2, sh.pic.width * k, sh.pic.height * k); b.append(c); }
    const c = TC.mk(104, 156); thumbs.set(m, c); b.append(c, sh.d.toFixed(1) + 's'); b.onclick = () => { st.sel = st.sel === i ? -1 : i; [...s.children].forEach((e, j) => e.setAttribute('aria-pressed', j === st.sel)); $('tools').hidden = st.sel < 0; if (st.sel >= 0) t0 = performance.now() - sh.t * 1000; };
    s.append(b); paintThumb(m);
  });
  s.scrollLeft = left; if (st.sel >= st.picks.length) st.sel = -1; $('tools').hidden = st.sel < 0;
  $('key').textContent = st.style === 'copy' ? 'Top row: the original. Bottom row: yours. Tap to change.' : 'Tap a shot to change it';
}
function edit(fn) { if (st.sel < 0) return; const m = st.picks[st.sel], n = fn(m); if (!n) return; st.undo.push([...st.picks]); st.picks[st.sel] = { ...n, poster: null, locked: true }; changed(false); }
$('swap').onclick = () => edit(m => { const a = m.alts?.length ? m.alts : TC.plan(pool(), { ...st.bp, shots: [st.bp.shots[st.sel]] })[0].alts; if (!a?.length) return null; const [n, ...r] = a; return { ...n, alts: [...r, { ...m, alts: null }] }; });
const nudge = d => edit(m => { const t = TC.clamp(m.t0 + d, 0, Math.max(0, m.clip.dur - m.span)); return t === m.t0 ? null : { ...m, t0: t, w: TC.windowOf(m.clip, t, m.span) }; });
$('early').onclick = () => nudge(-.4); $('late').onclick = () => nudge(.4);
$('undo').onclick = () => { if (st.undo.length) { st.picks = st.undo.pop(); changed(false); } };

/* ---------- live preview ---------- */
function tick() {
  requestAnimationFrame(tick); if (!st.bp || !$('film').hidden || busy) return;
  const t = playing ? Math.max(0, playing.ctx.currentTime - playing.at) % st.bp.dur : (performance.now() - t0) / 1000 % st.bp.dur;
  let i = st.bp.shots.findIndex(s => t < s.t + s.d); if (i < 0) i = st.bp.shots.length - 1;
  const s = st.bp.shots[i], m = st.picks[i], n = Math.max(1, Math.round(s.d * 30)), f = Math.min(n - 1, (t - s.t) * 30 | 0); if (!m) return;
  if (m.clip.kind === 'video') { if (!m.poster) return; P.sx.drawImage(m.poster, 0, 0, P.w, P.h); }
  else P.load({ draw: (c, ...a) => m.clip.kind === 'photo' ? c.drawImage(m.clip.img, ...a) : m.clip.paint(c, m.t0 + (t - s.t), ...a) }, m.clip, m.w.cx);
  view.drawImage(P.finish(TC.gradeFor(m.w, st.bp.look), TC.fxAt(s, m, st.bp.shots[i + 1], f, n, t * 30 | 0), TC.wordsAt(st.bp, t, words())), 0, 0);
  $('bar').style.width = t / st.bp.dur * 100 + '%';
}
async function getSound() {
  if (sound) return sound; const { bp, si } = st;
  if (si.kind === 'ref') return sound = await TC.mixdown(st.ref.buf, 0, bp.dur);
  if (si.kind === 'song') return sound = await TC.mixdown(st.song.buf, TC.songOffset(st.song.h, bp), bp.dur);
  return sound = await TC.compose(st.style === 'copy' ? 'second' : st.style, bp, si.bpm);
}
function stop() { if (playing) { playing.src.stop(); playing.ctx.close(); playing = null; } $('play').textContent = 'Play with sound'; }
$('play').onclick = async () => {
  if (playing) return stop(); const ctx = new AudioContext(); $('play').textContent = 'Stop';
  const src = ctx.createBufferSource(); src.buffer = await getSound(); src.loop = true; src.connect(ctx.destination); const at = ctx.currentTime + .05; src.start(at); playing = { ctx, src, at };
};

/* ---------- styles, words, sound ---------- */
const bars = shots => { const m = Math.min(...shots.filter(d => d > .2)); return shots.map(d => `<i style="flex:${Math.max(d, m * .3)}"></i>`).join(''); };
function drawStyles() {
  const box = $('styles');
  if (!box.children.length) for (const k in INFO) { const l = document.createElement('label'); l.id = 'st-' + k; l.innerHTML = `<input type="radio" name="style" value="${k}"><b></b><div class="beat" aria-hidden="true"></div><span></span>`; l.querySelector('input').onchange = () => pick(k); box.append(l); }
  for (const k in INFO) {
    const l = $('st-' + k); l.hidden = k === 'copy' && !st.ref; l.querySelector('input').checked = st.style === k; l.querySelector('b').textContent = INFO[k][0]; l.querySelector('span').textContent = k === 'copy' ? st.ref?.name ?? '' : INFO[k][1];
    const d = k === 'copy' ? st.ref?.shots.map(s => s.d) : TC.RECIPES[k].shots.map(s => s[0]); if (d) l.querySelector('.beat').innerHTML = bars(d);
  }
  $('placefield').hidden = !['drop', 'guess'].includes(st.style); $('hooknote').textContent = INFO[st.style][3];
  document.querySelectorAll('#sound [data-s]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.s === st.sound); if (b.dataset.s === 'ref') b.hidden = !(st.ref?.buf && st.style === 'copy'); });
  $('songbtn').setAttribute('aria-pressed', st.sound === 'song'); $('songname').textContent = st.song ? st.song.name : 'Use my song';
  $('soundnote').textContent = st.sound === 'ref' ? 'To post it with this sound, save without sound, then add the original sound in TikTok from its start. Every cut will line up.' : st.sound === 'song' && st.song?.h ? `Cutting to ${Math.round(st.song.h.bpm)} beats a minute.` : '';
}
function pick(k) {
  if (!st.touched) $('hook').value = INFO[k][2]; if (k !== 'copy' && st.sound === 'ref') st.sound = 'beat'; if (k === 'copy' && st.ref.buf && st.sound !== 'song') { st.sound = 'ref'; $('mute').checked = true; }
  st.style = k; st.undo = []; st.sel = -1; rebuild(false); t0 = performance.now(); keep();
}
$('hook').oninput = () => { st.touched = true; if (st.film) changed(false); keep(); }; $('place').oninput = () => { if (st.film) changed(false); keep(); };
document.querySelectorAll('#sound [data-s]').forEach(b => b.onclick = () => { st.sound = b.dataset.s; rebuild(); });
$('song').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; $('soundnote').textContent = 'Finding the beat…'; const buf = await TC.decodeAudio(f); if (!buf) return $('soundnote').textContent = 'No sound found in that file. Try another.'; st.song = { name: f.name, buf, h: await TC.hear(buf) }; st.sound = 'song'; rebuild(); };

/* ---------- clips ---------- */
function drawClips() {
  const box = $('clips'); box.textContent = '';
  for (const c of st.clips) { const d = document.createElement('div'); d.className = 'clip'; const x = document.createElement('button'), n = document.createElement('small'); x.textContent = '×'; x.setAttribute('aria-label', 'Remove ' + c.name); x.onclick = () => { st.clips = st.clips.filter(q => q !== c); st.undo = []; drawClips(); rebuild(false); }; n.textContent = c.name; c.thumb ??= TC.mk(168, 224); d.append(c.thumb, x, n); box.append(d); }
}
async function addClips(files) {
  if (busy) return; busy = 'clips'; let bad = []; const list = [...files];
  for (const [i, f] of list.entries()) {
    try { say('clipnote', `Watching ${i + 1} of ${list.length}…`); const c = await TC.scout(await TC.openClip(f), p => say('clipnote', `Watching ${i + 1} of ${list.length}, ${Math.round(p * 100)}%`)); const best = c.F.reduce((a, b) => b.score > a.score ? b : a); c.thumb = TC.mk(168, 224); for await (const fr of TC.framesAt(c, [best.t])) { const k = Math.min(c.w / 168, c.h / 224); fr.draw(c.thumb.getContext('2d'), (c.w - 168 * k) / 2, (c.h - 224 * k) / 2, 168 * k, 224 * k, 0, 0, 168, 224); } st.clips.push(c); drawClips(); }
    catch (e) { console.warn(e); bad.push(f.name); }
  }
  busy = null; const n = st.clips.length; say('clipnote', bad.length ? `Couldn't read ${bad.join(', ')}. On iPhone, Safari reads its own videos best.` : n < 6 ? `${n} added. ${6 - n} more would give the edit more variety.` : `${n} clips ready.`, bad.length); if (n) { st.undo = []; rebuild(false); aiButtons(); }
}
$('files').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) addClips(f); };

/* ---------- cloning ---------- */
async function clone(file, label) {
  if (busy) return; busy = 'ref'; stop();
  try {
    const r = await TC.watch(file, p => say('linknote', `Watching every frame, ${Math.round(p * 100)}%`)); if (label) r.name = label; busy = null; st.ref = r; st.sound = r.buf ? 'ref' : 'beat';
    const F = $('facts'), avg = r.dur / r.shots.length; F.hidden = false; F.textContent = '';
    for (const [b, s] of [[r.shots.length, 'shots'], [avg.toFixed(1) + 's', 'average shot'], [r.beat ? Math.round(r.beat.bpm) : 'none', 'beats a minute'], [r.beat && r.shots.length > 1 ? `${r.on}/${r.shots.length - 1}` : 'none', 'cuts on the beat']]) { const d = document.createElement('div'), x = document.createElement('b'), y = document.createElement('span'); x.textContent = b; y.textContent = s; d.append(x, y); F.append(d); }
    say('linknote', (r.words ? 'Its words stay up the whole time, so yours will sit in the same spot. ' : '') + (st.clips.length ? 'Your clips are matched to its shots.' : 'Now add your clips to replace the sample trip.')); pick('copy'); aiButtons();
  } catch (e) { busy = null; console.warn(e); say('linknote', e.message || 'Could not read that video.', true); }
}
$('reffile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) clone(f); };
const unwrap = r => { let p = r?.payload ?? r; if (typeof p === 'string') try { p = JSON.parse(p); } catch { } return p; };
async function fetchLink(url) { // link -> connector download -> tiny copy made in the viewer's own sandbox -> bytes
  const mcp = await cap('mcp'); if (!mcp) throw new Error('Links need the published app on claude.ai. Save the video and pick it below instead.');
  const call = async (server, tool, input) => { try { return unwrap(await mcp.callTool(server, tool, input)); } catch (e) { const no = /not_connected|not_granted|denied|not_found/.test(e?.code || ''); throw new Error(no ? `Connect ${server} in Claude's settings to use links, or save the video and pick it below.` : `${server} couldn't do that${e?.message ? ': ' + String(e.message).slice(0, 160) : ''}. Save the video and pick it below instead.`); } };
  const ask = { url, context: 'Fetching a short video the person linked so its cut timing can be measured as an editing reference', llm_model: 'unknown', wait_seconds: 45 };
  say('linknote', 'Fetching the video…'); let d; for (let i = 0; i < 4; i++) { d = await call(OPUS, 'start_link_download', ask); if (d?.download_url || d?.state !== 'downloading') break; }
  const src = d?.download_url; if (!src || !/^https:\/\/[^\s'"\\`]+$/.test(src)) throw new Error('That link could not be fetched. It may be private. Save the video and pick it below instead.');
  if (d.duration_seconds > 180) throw new Error('That video is over 3 minutes. Pick a shorter one.');
  say('linknote', 'Making a small copy to study…'); const n = 'tripcut_' + Math.random().toString(36).slice(2, 10);
  const run = async command => { const r = await call(HF, 'sandbox_exec', { command, timeout_seconds: 110, context: 'Shrink a reference video so its editing rhythm can be measured' }); if (r?.exit_code !== 0) throw new Error('The small copy could not be made. Save the video and pick it below instead.'); return String(r.stdout).trim(); };
  const size = +await run(`cd /home/user && curl -fsS -m 60 -o ${n}.src '${src}' && ffmpeg -loglevel error -y -i ${n}.src -t 60 -vf "scale='if(gt(iw,ih),192,-2)':'if(gt(iw,ih),-2,192)'" -c:v libx264 -crf 24 -pix_fmt yuv420p -c:a aac -ac 1 -ar 32000 -b:a 48k -movflags +faststart ${n}.mp4 && base64 -w0 ${n}.mp4 > ${n}.b64 && rm ${n}.src && wc -c < ${n}.b64`);
  if (!(size > 0 && size < 8e6)) throw new Error('That video could not be read. Save it and pick it below instead.');
  let b = ''; const part = 90000; while (b.length < size) { say('linknote', `Bringing it in, ${Math.round(b.length / size * 100)}%`); const s = await run(`tail -c +${b.length + 1} /home/user/${n}.b64 | head -c ${part}`); if (!s) throw new Error('The copy stopped halfway. Try again.'); b += s; }
  run(`rm -f /home/user/${n}.*`).catch(() => { }); const bin = atob(b), u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i); return new File([u], 'linked.mp4', { type: 'video/mp4' });
}
$('linkform').onsubmit = async e => {
  e.preventDefault(); let u; try { u = new URL($('url').value.trim()); } catch { } if (!u || u.protocol !== 'https:' || !/(^|\.)(tiktok\.com|instagram\.com|youtube\.com|youtu\.be)$/.test(u.hostname)) return say('linknote', 'Paste a TikTok, Instagram or YouTube link.', true);
  if (busy) return; $('go').disabled = true; try { const f = await fetchLink(u.href); await clone(f, u.hostname.replace('www.', '') + u.pathname.slice(0, 28)); } catch (x) { say('linknote', x.message, true); } $('go').disabled = false;
};

/* ---------- Claude ---------- */
let ask = null;
async function aiButtons() { const on = ask && st.clips.length; $('think').hidden = $('ainote').hidden = !on; $('matchai').hidden = !(on && st.ref && st.style === 'copy'); }
async function sheet(items) { // numbered contact sheet
  const n = items.length, cols = Math.min(6, n), c = TC.mk(cols * 170, Math.ceil(n / cols) * 302), x = c.getContext('2d'); x.font = '700 34px Arial';
  items.forEach((d, i) => { const X = i % cols * 170, Y = (i / cols | 0) * 302; d(x, X + 2, Y + 2, 166, 298); x.fillStyle = '#000'; x.fillRect(X + 2, Y + 2, 52, 42); x.fillStyle = '#ff0'; x.fillText(i + 1, X + 8, Y + 35); });
  return new Promise(r => c.toBlob(r, 'image/jpeg', .8));
}
const cover = (x, im, X, Y, w, h) => { const k = Math.max(w / im.width, h / im.height); x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); x.drawImage(im, X + w / 2 - im.width * k / 2, Y + h / 2 - im.height * k / 2, im.width * k, im.height * k); x.restore(); };
async function moments(max) {
  const out = [], per = Math.max(1, Math.floor(max / st.clips.length)); for (const c of st.clips.slice(0, max)) for (let i = 0; i < per; i++) out.push({ clip: c, t0: c.dur * (i + .5) / per });
  for (const m of out) for await (const f of TC.framesAt(m.clip, [m.t0])) { const im = TC.mk(180, 320), a = P.crop(m.clip, TC.windowOf(m.clip, m.t0, .5).cx); f.draw(im.getContext('2d'), ...a, 0, 0, 180, 320); m.im = im; } return out.filter(m => m.im);
}
const aiErr = e => e?.code === 'rate_limited' ? 'Claude is busy. Try again in a minute.' : e?.code === 'not_granted' ? 'Claude was not allowed, so nothing changed.' : "Claude couldn't answer. Try again.";
$('think').onclick = async () => {
  $('think').disabled = true; $('think').textContent = 'Looking at your clips…';
  try {
    const M = await moments(18), kind = { second: 'one line that stays up through fast one-second cuts; describe the place without naming it', drop: 'one line over an ordinary opening shot, before the scenery hits on the beat drop', guess: 'one line that makes people guess the location', copy: 'one line that stays up for the whole video' }[st.style];
    const r = await ask.json(`These numbered frames are from someone's own trip. Write 4 on-screen hooks for a vertical travel video. Format: ${kind}. Rules: under 10 words, lowercase, sounds like a person texting a friend, specific to what is visible, no emoji, no hashtags, no invented facts such as prices, names or distances. Also write one short caption with 3 relevant hashtags. Reply only as JSON {"hooks":["..."],"caption":"..."}`, { images: [await sheet(M.map(m => (x, ...a) => cover(x, m.im, ...a)))] });
    const box = $('ideas'); box.textContent = ''; for (const h of (r.hooks || []).slice(0, 5)) { const b = document.createElement('button'); b.textContent = h; b.onclick = () => { $('hook').value = String(h).slice(0, 90); $('hook').oninput(); }; box.append(b); }
    if (r.caption) { const b = document.createElement('button'); b.textContent = 'Copy caption: ' + r.caption; b.onclick = () => navigator.clipboard.writeText(r.caption).then(() => b.textContent = 'Copied', () => { }); box.append(b); }
  } catch (e) { $('ideas').textContent = aiErr(e); }
  $('think').disabled = false; $('think').textContent = 'Write hooks from my clips';
};
$('matchai').onclick = async () => {
  const b = $('matchai'), shots = st.bp.shots.slice(0, 30); b.disabled = true; b.textContent = 'Comparing shots…';
  try {
    const M = await moments(30), a = await sheet(shots.map(s => (x, ...q) => cover(x, s.pic, ...q))), c = await sheet(M.map(m => (x, ...q) => cover(x, m.im, ...q)));
    const r = await ask.json(`Image 1 shows the ${shots.length} numbered shots of a travel video in order. Image 2 shows ${M.length} numbered moments from someone else's trip. For each shot in image 1 choose the moment in image 2 that plays the same role: same kind of subject (person, wide view, detail, water, street, food), similar framing and distance. Use each moment once where possible and never the same one twice in a row. Reply only as JSON {"picks":[momentNumber for shot 1, for shot 2, ...]}`, { images: [a, c] });
    st.undo.push([...st.picks]); (r.picks || []).slice(0, shots.length).forEach((k, i) => { const m = M[k - 1], old = st.picks[i]; if (!m) return; const span = Math.min(old.span, m.clip.dur), t = TC.clamp(m.t0 - span / 2, 0, Math.max(0, m.clip.dur - span)); st.picks[i] = { clip: m.clip, t0: t, span, ramp: old.ramp, w: TC.windowOf(m.clip, t, span), alts: [old, ...(old.alts || [])], locked: true }; }); changed(false);
  } catch (e) { say('status', aiErr(e), true); }
  b.disabled = false; b.textContent = 'Match shots with Claude';
};

/* ---------- make and save ---------- */
let stopper;
$('make').onclick = async () => {
  if (busy === 'make') return stopper.abort(); if (busy) return; stop(); busy = 'make'; stopper = new AbortController(); const b = $('make'); b.textContent = 'Stop'; $('play').hidden = true; $('tag').textContent = 'Making it'; const began = performance.now();
  try {
    const audio = await getSound(); let last = 0;
    const blob = await TC.render({ bp: st.bp, picks: st.picks, words: words(), audio, signal: stopper.signal, onFrame: (p, c) => { $('bar').style.width = p * 100 + '%'; const n = performance.now(); if (n - last > 120) { last = n; view.drawImage(c, 0, 0, 432, 768); const left = (n - began) / 1000 * (1 - p) / p; say('status', p > .08 ? `${Math.round(p * 100)}% done, about ${Math.ceil(left)}s left. Keep this open.` : 'Starting…'); } } });
    st.film = blob; const v = $('film'); if (v.src) URL.revokeObjectURL(v.src); v.src = URL.createObjectURL(blob); v.hidden = false; $('tag').hidden = true; b.hidden = true; $('save').hidden = false; v.play().catch(() => { }); $('bar').style.width = 0;
    say('status', `Ready. ${st.bp.dur.toFixed(1)} seconds, 1080 by 1920.${blob.hasSound ? '' : ' This browser could not add sound, so add it in TikTok.'}`);
  } catch (e) { $('play').hidden = false; $('tag').textContent = st.clips.length ? 'Preview' : 'Sample trip'; if (e.name === 'AbortError') say('status', 'Stopped.'); else { console.warn(e); say('status', 'This browser could not make the video. Try the latest Safari or Chrome. ' + (e.message || ''), true); } }
  busy = null; b.textContent = 'Make my video';
};
$('save').onclick = async () => {
  try {
    const blob = $('mute').checked && st.film.hasSound ? await TC.mute(st.film) : st.film, dl = await cap('downloads'), name = `tripcut-${st.style}.mp4`;
    if (dl) await dl.save({ filename: name, data: blob }); else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); }
    say('status', $('mute').checked ? 'Saved without sound. Add your sound in TikTok before you post.' : 'Saved.');
  } catch (e) { say('status', 'Not saved. Tap Save video to try again.', true); }
};

/* ---------- start ---------- */
const mem = () => ({ hook: $('hook').value, place: $('place').value, style: st.style === 'copy' ? 'second' : st.style, touched: st.touched });
function keep() { try { localStorage.setItem('tripcut', JSON.stringify(mem())); } catch { } }
const view = $('view').getContext('2d');
(async () => {
  let old = {}; try { old = JSON.parse(localStorage.getItem('tripcut')) || {}; } catch { }
  try { P = new TC.Painter(432, 768); } catch (e) { return say('status', e.message, true); }
  $('place').value = old.place ?? 'Lofoten'; st.touched = !!old.touched; $('hook').value = old.touched ? old.hook : INFO.second[2];
  for (const c of sample) await TC.scout(c);
  pick(TC.RECIPES[old.style] ? old.style : 'second'); document.fonts.load('700 40px Overpass'); document.fonts.load('900 40px Overpass'); tick();
  const s = await cap('sample'); if (s && (await s.limits().catch(() => ({}))).images) { ask = s; aiButtons(); }
})();
window.TRIP = { st, clone, addClips, fetchLink };
})();
