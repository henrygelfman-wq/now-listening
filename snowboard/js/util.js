export const PI = Math.PI, TAU = PI * 2;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
// Frame-rate independent approach
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

export function hash(x, y, s = 0) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 362437);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// Value noise in -1..1; optional period makes it tile
export function noise(x, y, s = 0, per = 0) {
  let i = Math.floor(x), j = Math.floor(y);
  let a = x - i, b = y - j;
  a = a * a * a * (a * (a * 6 - 15) + 10); b = b * b * b * (b * (b * 6 - 15) + 10);
  let i1 = i + 1, j1 = j + 1;
  if (per) { i = ((i % per) + per) % per; j = ((j % per) + per) % per; i1 = (i + 1) % per; j1 = (j + 1) % per; }
  const p = hash(i, j, s), q = hash(i1, j, s), r = hash(i, j1, s), t = hash(i1, j1, s);
  const u = p + (q - p) * a, v = r + (t - r) * a;
  return (u + (v - u) * b) * 2 - 1;
}
export function fbm(x, y, oct = 4, s = 0, per = 0) {
  let v = 0, a = 0.5, f = 1;
  for (let o = 0; o < oct; o++) { v += noise(x * f, y * f, s + o * 17, per ? per * f : 0) * a; a *= 0.5; f *= 2; }
  return v;
}
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
