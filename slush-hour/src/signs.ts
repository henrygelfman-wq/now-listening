import * as THREE from 'three';
/** Invented shops only. */
export const SHOPS: [string, string, string, string][] = [
  ['SOGGY CRUST', 'bakery, allegedly', '#20443c', 'Georgia'], ['VAPE EXPECTATIONS', 'inhale regret', '#2a1140', 'Impact'], ['KEBABYLON', 'fell apart, still serving', '#7a1410', 'Impact'], ['The Damp Badger', 'ales · pies · grievances', '#12251a', 'Georgia'],
  ['BET REGRET', 'when the fun stops, we don’t', '#0b2c66', 'Arial Black'], ['GRIM & SONS', 'undertakers · walk-ins welcome', '#141414', 'Georgia'], ['HOOF', 'e-bikes. mostly paid for.', '#d8480c', 'Arial Black'], ['GREASY ELBOW', 'café · est. last inspection', '#5b3b16', 'Georgia'],
  ['PHONE HOSPICE', 'cracked screens, cracked staff', '#0e4a52', 'Arial Black'], ['LOST DEPOSIT', 'estate agents', '#123a63', 'Georgia'], ['CLUCK ALL', 'fried something', '#a01a12', 'Impact'], ['Trim & Punishment', 'barbers', '#1d1d24', 'Georgia'],
];
export function signAtlas() {
  const R = Math.ceil(SHOPS.length / 2), c = document.createElement('canvas'); c.width = 1024; c.height = R * 96; const x = c.getContext('2d')!;
  SHOPS.forEach(([n, sub, bg, f], i) => { const X = (i % 2) * 512, Y = Math.floor(i / 2) * 96; x.save(); x.beginPath(); x.rect(X, Y, 512, 96); x.clip(); x.fillStyle = bg; x.fillRect(X, Y, 512, 96); x.strokeStyle = 'rgba(255,235,200,.35)'; x.lineWidth = 3; x.strokeRect(X + 6, Y + 6, 500, 84);
    x.fillStyle = '#fff1d6'; x.textAlign = 'center'; x.font = `bold 46px "${f}", sans-serif`; x.fillText(n, X + 256, Y + 54, 470); x.font = '18px Arial, sans-serif'; x.fillStyle = 'rgba(255,241,214,.8)'; x.fillText(sub, X + 256, Y + 79, 460); x.restore(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function interiorAtlas() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d')!; let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 4; i++) { const X = (i % 2) * 256, Y = Math.floor(i / 2) * 256; x.save(); x.beginPath(); x.rect(X, Y, 256, 256); x.clip(); const g = x.createLinearGradient(0, Y, 0, Y + 256); g.addColorStop(0, ['#ffd99a', '#ffc27a', '#fbe3b8', '#ffcf8a'][i]); g.addColorStop(.6, '#a8622a'); g.addColorStop(1, '#3a1c0c'); x.fillStyle = g; x.fillRect(X, Y, 256, 256);
    x.fillStyle = '#fff6dc'; for (let k = 0; k < 5; k++) { x.shadowColor = '#fff0c0'; x.shadowBlur = 24; x.beginPath(); x.arc(X + 28 + k * 50, Y + 34, 7, 0, 7); x.fill(); } x.shadowBlur = 0;
    for (let row = 0; row < 3; row++) { const y = Y + 100 + row * 42; x.fillStyle = 'rgba(50,24,10,.8)'; x.fillRect(X, y, 256, 5); for (let q = X + 4; q < X + 250;) { const w = 5 + r() * 13, h = 10 + r() * 20; x.fillStyle = `hsl(${(r() < .7 ? 15 + r() * 40 : r() * 360)},${10 + r() * 28}%,${16 + r() * 30}%)`; x.fillRect(q, y - h, w, h); q += w + 1 + r() * 5; } }
    x.fillStyle = 'rgba(28,14,8,.9)'; for (let k = 0; k < 2; k++) { const q = X + 40 + r() * 170; x.beginPath(); x.arc(q, Y + 142, 13, 0, 7); x.fill(); x.fillRect(q - 20, Y + 155, 40, 101); } x.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
