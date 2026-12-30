// Turns timed lyrics into moving words. Everything drawn is a function of song
// time alone, so pausing, nudging and jumping never leave it in a bad state.
import { ICONS, KEYWORDS } from './icons.js';

const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const out3 = p => 1 - (1 - clamp(p)) ** 3;
const smooth = p => { p = clamp(p); return p * p * (3 - 2 * p); };
const FONT = '-apple-system, "SF Pro Display", system-ui, "Helvetica Neue", Arial, sans-serif';
const JOINED = /[\u0590-\u08ff\u0900-\u0dff\u0e00-\u0eff\ufb1d-\ufeff]/;   // letters that must not be split
const RTL = /[\u0590-\u08ff\ufb1d-\ufeff]/;
const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter() : null;
const letters = s => JOINED.test(s) ? [s] : seg ? [...seg.segment(s)].map(x => x.segment) : [...s];

function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; }
function rng(n) { return () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------- parsing ---------- */
function scalar(s) {
  s = s.trim();
  if (s[0] === "'") return s.slice(1, -1).replace(/''/g, "'");
  if (s[0] === '"') { try { return JSON.parse(s); } catch { return s.slice(1, -1); } }
  return s;
}
// LRCLIB's "lyricsfile" carries word timings for some songs. It is simple YAML.
function parseLyricsfile(src) {
  const lines = []; let line = null, word = null, on = false;
  for (const raw of src.split('\n')) {
    if (/^lines:/.test(raw)) { on = true; continue; }
    if (on && /^\S/.test(raw) && raw[0] !== '-') break;
    if (!on) continue;
    let m;
    if ((m = raw.match(/^- text:(.*)$/))) { line = { text: scalar(m[1]), words: [] }; word = null; lines.push(line); }
    else if ((m = raw.match(/^\s+- text:(.*)$/)) && line) { word = { s: scalar(m[1]) }; line.words.push(word); }
    else if ((m = raw.match(/^\s+(start|end)_ms:\s*(\d+)/)) && line) (word || line)[m[1] === 'start' ? 't' : 'end'] = m[2] / 1000;
  }
  return lines.filter(l => l.text && l.t >= 0 && l.words.length && l.words.every(w => w.t >= 0));
}
export function parseLrc(src) {
  const rows = [];
  for (const raw of src.split('\n')) {
    const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    const text = raw.replace(/\[[^\]]*\]/g, '').replace(/<[^>]*>/g, '').trim();
    for (const s of stamps) rows.push({ t: +s[1] * 60 + +s[2], text });
  }
  return rows.sort((a, b) => a.t - b.t);
}
const syllables = w => Math.max(1, (w.toLowerCase().replace(/e\b/, '').match(/[aeiouy]+/g) || []).length);
// Only line times known: spread the words by syllable, at a believable singing pace.
function spread(row, next) {
  const words = row.text.split(/\s+/).filter(Boolean), weight = words.map(syllables);
  const total = weight.reduce((a, b) => a + b, 0), room = Math.max(.4, (next ?? row.t + 5) - row.t);
  const span = Math.min(room * .86, total * .34); let at = 0;
  return words.map((s, i) => { const t = row.t + at / total * span; at += weight[i]; return { s, t }; });
}
export function parseLyrics({ syncedLyrics, lyricsfile, hasWordSync }) {
  if (hasWordSync && lyricsfile) {
    const exact = parseLyricsfile(lyricsfile).map(l => {
      const words = []; let glue = false;
      for (const w of l.words) {            // pieces without a trailing space belong to one word
        const s = w.s.trim(); if (!s) { glue = false; continue; }
        if (glue && !/^\s/.test(w.s)) words[words.length - 1].s += s; else words.push({ s, t: w.t });
        glue = !/\s$/.test(w.s);
      }
      return { t: words[0]?.t ?? l.t, text: l.text, words };
    }).filter(l => l.words.length);
    if (exact.length > 3) return exact.sort((a, b) => a.t - b.t);
  }
  const rows = parseLrc(syncedLyrics || '');
  return rows.map((r, i) => ({ t: r.t, text: r.text, words: r.text ? spread(r, rows[i + 1]?.t) : [] }))
    .filter(l => l.words.length && /[\p{L}\p{N}]/u.test(l.text));
}

/* ---------- phrases ---------- */
function iconFor(word, r) {
  const w = word.toLowerCase().replace(/[’]/g, "'").replace(/^[^\p{L}\p{N}$]+|[^\p{L}\p{N}$]+$/gu, '').replace(/'s$/, '');
  const k = KEYWORDS[w] ?? KEYWORDS[w.replace(/s$/, '')] ?? KEYWORDS[w.replace(/ing?'?$/, '')] ?? KEYWORDS[w.replace(/in'?g?$/, 'e')];
  if (!k) return null;
  return k[0] === '?' ? (r < .3 ? k.slice(1) : null) : k;   // "?" words are common, so only sometimes
}
function split(words, max) {
  const len = a => a.reduce((n, w) => n + w.s.length + 1, 0), all = len(words);
  const n = Math.max(1, Math.round(all / max + .2)); if (n === 1 || words.length < 3) return [words];
  const goal = all / n, parts = []; let cur = [];
  words.forEach((w, i) => {
    cur.push(w);
    const left = words.length - i - 1, l = len(cur);
    if (left && parts.length < n - 1 && (l >= goal - 2 || (/[,.;!?]$/.test(w.s) && l > goal * .6)) && !(left === 1 && l < goal)) { parts.push(cur); cur = []; }
  });
  if (cur.length) parts.push(cur);
  return parts;
}
export class Stage {
  constructor(canvas) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.sprites = new Map();
    this.lines = []; this.phrases = []; this.accent = '#ffd36b'; this.calm = false; this.w = this.h = 0;
  }
  resize(w, h, dpr) {
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w; this.h = h; this.dpr = dpr;
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    this.sprites.clear(); this.build();
  }
  setAccent(c) { if (c !== this.accent) { this.accent = c; this.sprites.clear(); } }
  setLines(lines) { this.lines = lines; this.sprites.clear(); this.build(); }
  build() {
    this.phrases = []; if (!this.w || !this.lines.length) return;
    const wide = this.w > this.h, max = wide ? 27 : 19;
    for (const line of this.lines) {
      const words = line.words.flatMap(w => CJK.test(w.s) && w.s.length > 5
        ? w.s.match(/.{1,4}/gu).map((s, i, a) => ({ s, t: w.t + i * .18, tight: i > 0 })) : [w]);
      for (const part of split(words, max)) this.phrases.push({ words: part, start: part[0].t });
    }
    this.phrases.sort((a, b) => a.start - b.start);
    this.phrases.forEach((p, i) => {
      const next = this.phrases[i + 1]?.start ?? Infinity, last = p.words[p.words.length - 1].t;
      p.end = Math.min(next, last + 2.4);
      this.layout(p, i, wide);
    });
  }
  layout(p, i, wide) {
    const g = this.g, R = rng(hash(p.words.map(w => w.s).join(' ')) + i), room = this.w * (wide ? .8 : .86);
    const chars = p.words.reduce((n, w) => n + w.s.length, 0);
    let size = wide ? Math.min(this.h * .2, this.w * .085) : Math.min(this.w * .128, this.h * .085);
    if (chars <= 8) size *= 1.4;
    let icons = 0;
    p.items = p.words.map(w => { const ic = icons < 2 ? iconFor(w.s, R()) : null; if (ic) icons++; return { t: w.t, s: w.s, tight: w.tight, icon: ic }; });
    const measure = z => {
      g.font = `700 ${z}px ${FONT}`;
      for (const it of p.items) {
        it.ls = letters(it.s); it.xs = []; let pre = '';
        it.ls.forEach((c, j) => { it.xs.push(g.measureText(pre + c).width - g.measureText(c).width - j * z * .022); pre += c; });
        it.iw = it.icon ? z * 1.06 : 0;
        it.w = it.iw + g.measureText(it.s).width - (it.ls.length - 1) * z * .022;
      }
      return Math.max(...p.items.map(it => it.w));
    };
    const widest = measure(size); if (widest > room) measure(size *= room / widest);
    const space = size * .24, rows = [[]]; let x = 0;
    for (const it of p.items) {
      const gap = it.tight ? 0 : space;
      if (rows[rows.length - 1].length && x + gap + it.w > room) { rows.push([]); x = 0; }
      const row = rows[rows.length - 1]; it.gap = row.length ? gap : 0; it.x = x + it.gap; x = it.x + it.w; row.push(it);
    }
    p.size = size; p.rows = rows; p.rtl = p.words.some(w => RTL.test(w.s)); p.fx = null;
    p.seed = R() * 9;
    const roll = R(), long = p.end - p.start > 1.1, pick = p.items.filter(it => it.s.length > 2);
    if (long && pick.length && p.items.length > 1 && roll < .78) {
      const it = pick[Math.floor(R() * pick.length)];
      p.fx = { kind: roll < .42 ? 'box' : 'ink', it, t: it.t + .3 + R() * .25 };
    }
  }
  // Letters are drawn once per blur level and reused: Safari has no canvas filter, but a far-off shadow blurs the same way.
  sprite(kind, id, size, color, level) {
    const key = `${kind}${id}|${size.toFixed(1)}|${color}|${level}`; let s = this.sprites.get(key); if (s) return s;
    if (this.sprites.size > 1600) this.sprites.clear();
    const k = this.dpr, blur = [0, .05, .11, .2][level] * size, pad = size * .3 + blur * 2, g0 = this.g;
    g0.font = `700 ${size}px ${FONT}`;
    const w = kind === 'i' ? size : g0.measureText(id).width, W = w + pad * 2, H = size * 1.5 + pad * 2;
    const c = document.createElement('canvas'); c.width = Math.ceil(W * k); c.height = Math.ceil(H * k);
    const g = c.getContext('2d'), far = level ? 4000 : 0;
    g.fillStyle = color;
    if (level) { g.shadowColor = color; g.shadowBlur = blur * 2 * k; g.shadowOffsetX = far; }
    g.setTransform(k, 0, 0, k, pad * k - far, (pad + size * 1.05) * k);
    if (kind === 'i') { const z = size * .92 / 256; g.translate(0, -size * .81); g.scale(z, z); g.fill(new Path2D(ICONS[id])); }
    else { g.font = `700 ${size}px ${FONT}`; g.fillText(id, 0, 0); }
    s = { c, W, H, ox: pad, oy: pad + size * 1.05, w }; this.sprites.set(key, s); return s;
  }
  rowShift(row, t) {               // rows stay centred as each word joins
    let w = 0; row.forEach((it, i) => { w += (it.gap + it.w) * (i && !this.calm ? out3((t - it.t + .12) / .42) : 1); });
    return -w / 2;
  }
  draw(t, wall) {
    const g = this.g; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.cv.width, this.cv.height);
    this.energy = 0;
    if (t == null) return;
    for (const p of this.phrases) {
      if (p.start - .15 > t) break;
      if (p.end + .45 < t) continue;
      this.drawPhrase(p, t, wall);
    }
  }
  drawPhrase(p, t, wall) {
    const g = this.g, S = p.size, lead = S * 1.16, cy = this.h * (this.w > this.h ? .56 : .47), top = cy - (p.rows.length - 1) * lead / 2 + S * .34;
    const total = p.items.reduce((n, it) => n + it.ls.length, 0); let index = 0;
    p.rows.forEach((row, ri) => {
      const sx = this.rowShift(row, t), vx = this.calm ? 0 : sx - this.rowShift(row, t - 1 / 60);
      const rowW = row[row.length - 1].x + row[row.length - 1].w, y = top + ri * lead;
      for (const it of row) {
        const since = t - it.t; if (since > 0) this.energy = Math.max(this.energy, Math.exp(-since * 3.5));
        const lx = p.rtl ? rowW + (sx + rowW / 2) * -2 - it.x - it.w : it.x;
        const x0 = this.w / 2 + sx + lx, parts = [];
        if (it.icon) parts.push(['i', it.icon, 0]);
        it.ls.forEach((c, j) => parts.push(['t', c, it.iw + it.xs[j]]));
        const box = p.fx?.kind === 'box' && p.fx.it === it ? smooth((t - p.fx.t) / .22) : 0;
        const inkAt = p.fx?.kind === 'ink' && p.fx.it === it ? (t - p.fx.t) / .075 : -9;
        const paint = boxed => parts.forEach(([kind, id, px], j) => {
          const gone = clamp((t - p.end + .16 - (index + j) / Math.max(8, total) * .14) / .2);
          if (gone >= 1) return;
          const a = this.calm ? smooth((since + .1) / .25) : out3((since + .09 - j * .022) / .4), away = 1 - a;
          if (a <= 0) return;
          const alpha = clamp(a * 1.7) * (1 - gone);
          const wave = this.calm ? 0 : Math.sin(wall * 2.1 + (x0 + px) * .018 + p.seed) * S * .022;
          const blurry = this.calm ? 0 : Math.max(away * 3.6, gone * 3.4);
          const color = boxed ? '#0b0a09' : kind === 't' && Math.abs(inkAt - (j - (it.icon ? 1 : 0)) - .6) < 1.25 ? this.accent : '#f6f3ec';
          const s = this.sprite(kind, id, S, color, Math.min(3, Math.max(Math.abs(vx) > 3 ? 1 : 0, Math.round(blurry))));
          const rot = this.calm ? 0 : away * .55, k = this.dpr;
          const X = x0 + px + (this.calm ? 0 : away * S * .22), Y = y + wave + (this.calm ? 0 : away * S * .62 - gone * S * .12);
          const co = Math.cos(rot) * k, si = Math.sin(rot) * k, copies = Math.abs(vx) > 1.2 ? Math.min(16, 3 + Math.ceil(Math.abs(vx) * 1.2)) : 1;
          g.globalAlpha = copies > 1 ? alpha * Math.min(.5, 2.2 / copies) : alpha;
          for (let n = 0; n < copies; n++) {
            const mx = copies > 1 ? vx * (n / (copies - 1) - .5) * 2.4 : 0;
            g.setTransform(co, si, -si, co, (X + mx) * k, Y * k);
            g.drawImage(s.c, -s.ox, -s.oy, s.W, s.H);
          }
        });
        paint(false);
        if (box > 0) {
          const gone = clamp((t - p.end + .1) / .2), k = this.dpr, pad = S * .07;
          g.save(); g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = 1 - gone;
          g.beginPath(); g.rect(x0 + it.iw - pad, y - S * .84, (it.w - it.iw + pad * 2) * box, S * 1.1); g.clip();
          g.fillStyle = '#f6f3ec'; g.fillRect(0, 0, this.w, this.h); paint(true); g.restore();
        }
        index += parts.length;
      }
    });
    g.globalAlpha = 1;
  }
  // How strongly the cover shows: fully around the song, again in long breaks.
  art(t) {
    const P = this.phrases; if (t == null || !P.length) return 1;
    let v = 1 - smooth((t - P[0].start + .45) / .4);
    for (let i = 0; i < P.length; i++) {
      const next = P[i + 1]; if (P[i].end > t) break;
      if (!next) v = Math.max(v, smooth((t - P[i].end - 1) / 2.5));
      else if (next.start - P[i].end > 5 && t < next.start) v = Math.max(v, smooth((t - P[i].end - .6) / 1.6) * (1 - smooth((t - next.start + .5) / .4)));
    }
    return v;
  }
}

/* ---------- edge glow ---------- */
const FRAG = `precision highp float;
uniform vec2 R; uniform float T,E,C,S; uniform vec3 A,B,D;
float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){
 vec2 p=gl_FragCoord.xy/S, q=abs(p-R*.5)-R*.5+C; float e=-(length(max(q,0.))+min(max(q.x,q.y),0.)-C);
 vec2 c=p/190.;
 float a=n(vec3(c*1.1,T*.33)), b=n(vec3(c*1.6+9.,T*.24)), w=n(vec3(c*3.2+4.,T*.7));
 float on=smoothstep(.22,.62,a+E*.16);
 float line=exp(-max(e-1.,0.)/(1.6+2.2*w)), halo=exp(-max(e,0.)/(7.+20.*w*a+9.*E));
 vec3 col=mix(A,B,smoothstep(.42,.68,b)); col=mix(col,D,smoothstep(.62,.8,w)*.6);
 float i=(line*(.95+.3*E)+halo*(.42+.22*E))*(.1+.9*on)*smoothstep(-1.,.6,e);
 vec3 o=col*i+vec3(1.,.95,.86)*line*on*.28;
 o+=(h(vec3(gl_FragCoord.xy,T))-.5)/255.;
 gl_FragColor=vec4(o,clamp(max(o.r,max(o.g,o.b)),0.,1.));}`;
export class Glow {
  constructor(canvas) {
    this.cv = canvas; const gl = this.gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false, alpha: true });
    this.colors = [[1, .93, .72], [1, .32, .13], [1, .72, .25]]; this.now = this.colors.map(c => [...c]); this.e = 0;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.ok = false; });
    canvas.addEventListener('webglcontextrestored', () => this.init());
    if (gl) this.init();
  }
  init() {
    const gl = this.gl, pr = gl.createProgram();
    for (const [k, src] of [[gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0,1);}'], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(pr, s);
    }
    gl.linkProgram(pr); this.ok = gl.getProgramParameter(pr, gl.LINK_STATUS); if (!this.ok) return;
    gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(pr, 'p'), 2, gl.FLOAT, false, 0, 0);
    this.u = Object.fromEntries(['R', 'T', 'E', 'C', 'S', 'A', 'B', 'D'].map(n => [n, gl.getUniformLocation(pr, n)]));
  }
  resize(w, h, corner) { this.w = w; this.h = h; this.corner = corner; this.s = 1.5; this.cv.width = Math.round(w * this.s); this.cv.height = Math.round(h * this.s); }
  draw(wall, energy) {
    if (!this.ok || !this.w) return; const gl = this.gl, u = this.u;
    this.e += (energy - this.e) * .25;
    this.now.forEach((c, i) => c.forEach((v, j) => { c[j] = v + (this.colors[i][j] - v) * .04; }));
    gl.viewport(0, 0, this.cv.width, this.cv.height);
    gl.uniform2f(u.R, this.w, this.h); gl.uniform1f(u.T, wall % 3000); gl.uniform1f(u.E, this.e); gl.uniform1f(u.C, this.corner); gl.uniform1f(u.S, this.s);
    gl.uniform3fv(u.A, this.now[0]); gl.uniform3fv(u.B, this.now[1]); gl.uniform3fv(u.D, this.now[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
