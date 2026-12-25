import * as THREE from 'three';
import { U, url } from './shared';
import { interiorAtlas, signAtlas, SHOPS } from './signs';
/** Building fronts drawn in one shader: real wall outlines, with sash windows, reveals, shopfronts and snow on the sills worked out per pixel. Cheap enough for the whole city. */
async function layers(names: string[], srgb: boolean) { const N = 512, data = new Uint8Array(N * N * 4 * names.length); await Promise.all(names.map(async (n, k) => { const i = new Image(); i.src = url('textures/' + n); await i.decode(); const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d')!; x.translate(0, N); x.scale(1, -1); x.drawImage(i, 0, 0, N, N); data.set(x.getImageData(0, 0, N, N).data, k * N * N * 4); }));
  const t = new THREE.DataArrayTexture(data, N, N, names.length); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }
export async function facadeMaterial() {
  const [tc, tn] = await Promise.all([layers(['brick_c.webp', 'redbrick_c.webp', 'stone_c.webp'], true), layers(['brick_n.webp', 'redbrick_n.webp', 'stone_n.webp'], false)]);
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }); const R = Math.ceil(SHOPS.length / 2);
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U, { tWall: { value: tc }, tWallN: { value: tn }, tSign: { value: signAtlas() }, tIn: { value: interiorAtlas() } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aF; attribute float aL; flat varying vec4 vF; flat varying float vL; varying vec2 vP; varying vec3 vWP; varying vec3 vN2;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = vec4(aF.x, floor(aF.y * 100. + .5) * .01, aF.zw); vL = aL; vP = uv; vN2 = normal; vWP = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray; flat varying vec4 vF; flat varying float vL; varying vec2 vP; varying vec3 vWP; varying vec3 vN2; uniform sampler2DArray tWall, tWallN; uniform sampler2D tSign, tIn, uNoise; uniform float uNight, uSnow;
      float h1(float n){ return fract(sin(n*12.9898)*43758.547); } float h2(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.547); }
      vec3 fEm, fNn; float fRo, fMe;`)
      .replace('#include <map_fragment>', `{
      vec3 N = normalize(vN2), T = normalize(cross(vec3(0.,1.,0.), N)), V = normalize(cameraPosition - vWP); vec3 vt = vec3(dot(V,T), V.y, max(dot(V,N), .22));
      float st = floor(vF.x + .5), sd = vF.y, H = vF.z, fk = floor(vF.w + .5), u = vP.x, v = vP.y, L = vL; vec2 px = vec2(fwidth(u), fwidth(v));
      float bay = st < .5 ? 2.5 : st < 1.5 ? 2.3 : st < 2.5 ? 3.1 : st < 3.5 ? 1.7 : st < 4.5 ? 3.4 : 2.1, bw = L / max(1., floor(L / bay + .5));
      float GH = fk > .5 ? 4. : 0., want = st > 5.5 ? 6.5 : st < 1.5 ? 3.3 : 3.7, nF = max(1., floor((H - GH - 1.1) / want + .5)), fh = (H - GH - 1.1) / nF;
      float lay = st < .5 ? 0. : st < 1.5 ? 1. : 2., tone = .82 + h1(sd) * .36; vec2 wu = vec2(u, v) * (lay > 1.5 ? .42 : .55);
      vec3 wc = texture(tWall, vec3(wu, lay)).rgb * tone, wn = texture(tWallN, vec3(wu, lay)).xyz * 2. - 1.; wc *= .82 + texture2D(uNoise, vec2(u, v) * .035 + sd).x * .4;
      if (st > 1.5 && st < 2.5) wc *= mix(vec3(1.08, 1.02, .92), vec3(.9, .88, .86), h1(sd + 3.)); else if (st > 3.5 && st < 4.5) { wc = vec3(.34, .335, .33) * tone * (.85 + texture2D(uNoise, vec2(u, v) * .11).y * .3); wn = vec3(0., 0., 1.); } else if (st > 5.5) wc *= vec3(1.12, .98, .74);
      vec3 col = wc, em = vec3(0.); float ro = .92, me = 0.; vec3 nn = vec3(wn.xy * .8, 1.); vec3 fr = st < 2.5 ? vec3(.72, .71, .67) : st > 5.5 ? wc * .8 : vec3(.06, .065, .07);
      float cid = floor(u / bw), x = u - (cid + .5) * bw, far = smoothstep(.28, .9, max(px.x / bw, px.y / 3.4) * 2.);
      if (fk > .5 && fk < 1.5 && v < 4.) { // shopfront
        float nS = max(1., floor(L / 6.2 + .5)), su = L / nS, sid = floor(u / su), sx = u - sid * su, id = floor(h2(vec2(sid + 1., sd * 91.)) * ${SHOPS.length}.); float hue = h2(vec2(id, 4.)); vec3 pc = mix(mix(vec3(.02,.07,.06), vec3(.12,.02,.025), step(.33, hue)), vec3(.025,.04,.10), step(.66, hue)) * 1.1;
        float ex = min(sx, su - sx); col = pc; ro = .38; nn = vec3(0., 0., 1.); float dr = step(sx, 1.45);
        if (v < 2.72 && ex > .24 && v > (dr > .5 ? .08 : .5)) { float D = dr > .5 ? .5 : .1; vec2 q = vec2(sx, v) - vt.xy / vt.z * D; float mu = dr > .5 ? min(abs(q.x - .32), abs(q.x - 1.4)) : abs(fract((q.x - .1) / 1.45) - .5) * -1.45 + .725; float bar = 1. - smoothstep(.03, .03 + px.x, mu);
          if (q.y > 2.72 || q.y < (dr > .5 ? .08 : .5) || q.x < .24 || q.x > su - .24) { col = pc * .5; } else if (bar > .5 && far < .9) { col = pc * .8; }
          else { vec2 r = vec2(sx, v) - vt.xy / vt.z * 1.7; float ia = mod(id * 7., 4.); vec2 iu = vec2(clamp((r.x) / su, .02, .98), clamp((r.y + .2) / 3.3, .02, .98)); vec3 ic = texture2D(tIn, (iu + vec2(mod(ia, 2.), floor(ia / 2.))) * .5).rgb;
            vec2 e = min(q - vec2(.24, .5), vec2(su - .24, 2.72) - q); float frost = smoothstep(.30, .0, min(e.x, e.y) - (texture2D(uNoise, q * .6).y - .5) * .4) * .6; col = mix(ic * .12, vec3(.5, .56, .62), frost); em = ic * (.55 + uNight * 1.05) * (1. - frost * .55); ro = mix(.12, .8, frost); } }
        else if (v > 2.74 && v < 3.52 && ex > .16) { vec2 su2 = vec2((sx - .16) / (su - .32), (v - 2.74) / .78); float cx = mod(id, 2.), cy = floor(id / 2.); vec3 sc = texture2D(tSign, vec2((cx + su2.x) / 2., 1. - (cy + 1. - su2.y) / ${R}.)).rgb; col = sc * .8; em = sc * (.08 + uNight * .55); ro = .45; }
        else if (v > 3.52) { col = vec3(.55, .53, .49) * (v > 3.66 ? 1. : .8); ro = .85; if (v > 3.9) col = mix(col, vec3(.85,.9,.96), .8 * uSnow); } }
      else { // windows in bays
        float g = step(v, GH), vv = g > .5 ? v : v - GH, cf = g > .5 ? 4. : fh, fl = g > .5 ? -1. : floor(vv / fh); bool ok = v < H - 1.1 && L > 1.6; if (g > .5 && st < 2.5) { col = texture(tWall, vec3(wu, 2.)).rgb * tone * vec3(1.02, .98, .9); float ru = min(fract(v / .5), 1. - fract(v / .5)) * .5; col *= .62 + .38 * smoothstep(.0, .035, ru); }
        float y = (g > .5 ? vv : vv - fl * fh) - cf * .52; float ww = st < 1.5 ? .50 : st < 2.5 ? .47 : st < 3.5 ? .95 : st < 4.5 ? .93 : .44, wh = st < 2.5 ? (g > .5 ? .62 : fl < .5 ? .70 : fl < 1.5 ? .60 : .52) : st < 3.5 ? .93 : st < 4.5 ? .5 : .80; float door = g * step(.74, h2(vec2(cid, sd * 17. + 2.))) * step(st, 2.5); vec2 hw = vec2(bw * ww, cf * wh) * .5; if (door > .5) { hw = vec2(.56, 1.2); y = v - 1.24; }
        // stone surround and floor bands
        vec2 a = abs(vec2(x, y)); if (st < 2.5 && ok) { if (a.x < hw.x + .13 && a.y < hw.y + .2) col = vec3(.60, .575, .52) * (.85 + tone * .15); if (g < .5 && vv - fl * fh < .13 && (fl < 1.5)) { col = vec3(.58, .56, .51); } }
        if (st > 5.5 && ok) { float rb = abs(fract(u / bw + .5) - .5) * bw; col *= .55 + .45 * smoothstep(.02, .22, rb); col *= .7 + .3 * smoothstep(0., .1, abs(fract(vv / 1.6) - .5)); }
        if (ok && a.x < hw.x && a.y < hw.y) { float D = st > 2.5 && st < 4.5 ? .06 : .2; vec2 q = vec2(x, y) - vt.xy / vt.z * D, b = abs(q); float lit = step(h2(vec2(cid + 7., fl * 3. + sd * 53.)), st > 2.5 && st < 4.5 ? .5 : .40);
          if (b.x > hw.x || b.y > hw.y) { bool sill = q.y < -hw.y; col = sill ? mix(vec3(.5), vec3(.86, .91, .97), uSnow) : wc * .55; ro = .9; nn = sill ? vec3(0., 1., .2) : vec3(-sign(q.x), 0., .4); }
          else { vec2 e = hw - b; float bars = min(min(e.x, e.y) - .05, st < 2.5 ? min(abs(q.y) - .035, b.x - .018) : 1.); if (st > 5.5) bars = min(bars, abs(fract(q.y / 1.1) - .5) * 1.1 - .03); if (door > .5) { float hh = h2(vec2(cid, sd)); col = mix(vec3(.22,.02,.02), mix(vec3(.02,.05,.13), vec3(.02,.02,.02), step(.6, hh)), step(.35, hh)); vec2 pn = abs(fract(vec2(q.x / .5, q.y / .62)) - .5); col *= .7 + .3 * step(max(pn.x, pn.y), .38); ro = .35; if (q.y > .78) { col = vec3(.05); em = vec3(1., .62, .28) * (.15 + uNight); } nn = vec3(0., 0., 1.); }
            else { float f = (1. - smoothstep(0., px.x + .004, bars)) * (1. - far); float cur = .55 + .45 * smoothstep(.15, .5, b.x / hw.x + (h2(vec2(cid, fl + sd)) - .5) * .5); float fz = smoothstep(.16, .0, min(e.x, e.y) - (texture2D(uNoise, q * .5 + sd).y - .5) * .35) * .55 * step(st, 2.5);
              vec3 gl = mix(vec3(.03, .037, .045), vec3(.55, .62, .70), fz); col = mix(gl, fr, f); ro = mix(mix(.08, .8, fz), .7, f); me = 0.; nn = vec3((h2(vec2(cid, fl)) - .5) * .02, 0., 1.); em = vec3(1., .60, .27) * lit * cur * (1. - f) * (1. - fz * .5) * (.09 + uNight * (.55 + h2(vec2(fl, cid)) * .6)); if (st > 2.5 && st < 4.5) em *= vec3(.75, .95, 1.35); } } }
        if (v > H - 1.1 && st < 2.5) col = mix(col, vec3(.56, .54, .49), .55); }
      diffuseColor.rgb = col; fEm = em; fRo = ro; fMe = me; fNn = normalize(T * nn.x + vec3(0., 1., 0.) * nn.y + N * nn.z); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fRo;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = fMe;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(mat3(viewMatrix) * fNn);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = fEm;'); };
  m.customProgramCacheKey = () => 'facade'; return m;
}
