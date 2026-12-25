import * as THREE from 'three';
import { U, tex } from './shared';
import { TRAIL_SIZE, type Trails } from './trails';
/** One material for road, pavement and park. `aKind`: 0 road, 1 pavement, 2 park, 3 kerb. uv = (metres from road centre, metres along). */
export function groundMaterial(surf: THREE.DataTexture, xf: THREE.Vector4, trails: Trails, zebras: number[]) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  const un = { ...U, ...trails.uniforms, uSurf: { value: surf }, uXf: { value: xf }, tAsC: { value: tex('asphalt_c.webp', true) }, tAsN: { value: tex('asphalt_n.webp') }, tSnN: { value: tex('snow_n.webp') }, tSlab: { value: tex('slab_c.webp', true) }, uZeb: { value: zebras } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, un);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float aKind; varying float vKind; varying vec3 vWP; varying vec2 vRd; varying vec3 vWN;`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>
      vKind = aKind; vWP = (modelMatrix * vec4(transformed, 1.)).xyz; vRd = uv; vWN = normal;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vKind; varying vec3 vWP; varying vec2 vRd; varying vec3 vWN;
      uniform sampler2D uSurf, uTrail, uNoise, tAsC, tAsN, tSnN, tSlab; uniform vec4 uXf; uniform vec2 uTrailC; uniform float uSnow, uTime, uZeb[${zebras.length}];
      float gRough;`)
      .replace('#include <normal_fragment_maps>', `
      vec2 p = vWP.xz; vec4 sf = texture2D(uSurf, p * uXf.xy + uXf.zw);
      vec4 n1 = texture2D(uNoise, p * .047), n2 = texture2D(uNoise, p * .31);
      vec2 tc = p / ${TRAIL_SIZE.toFixed(1)}; float tf = smoothstep(23.5, 20., max(abs(p.x - uTrailC.x), abs(p.y - uTrailC.y)));
      float e = 1.3 / 1024.; vec4 tr = texture2D(uTrail, tc) * tf;
      vec2 gr = vec2(texture2D(uTrail, tc + vec2(e, 0.)).r - texture2D(uTrail, tc - vec2(e, 0.)).r, texture2D(uTrail, tc + vec2(0., e)).r - texture2D(uTrail, tc - vec2(0., e)).r) * tf;
      vec2 ge = vec2(texture2D(uTrail, tc + vec2(e, 0.)).g - texture2D(uTrail, tc - vec2(e, 0.)).g, texture2D(uTrail, tc + vec2(0., e)).g - texture2D(uTrail, tc - vec2(0., e)).g) * tf;
      float road = step(vKind, .5), pave = step(.5, vKind) * step(vKind, 1.5), park = step(1.5, vKind) * step(vKind, 2.5), kerb = step(2.5, vKind);
      vec3 as = texture2D(tAsC, p * .33).rgb * (.8 + n1.y * .5);
      // paint: centre dashes, double yellows, cycle lane, zebra
      float ax = abs(vRd.x), pz = 0., yl = 0., cyc = 0.;
      float fw = fwidth(vRd.x) + .004;
      pz = max(pz, smoothstep(.055 + fw, .055, ax) * step(fract(vRd.y / 6.), .5));
      yl = max(smoothstep(.04 + fw, .04, abs(ax - 4.42)), smoothstep(.04 + fw, .04, abs(ax - 4.24)));
      pz = max(pz, smoothstep(.06 + fw, .06, abs(ax - 2.95)) * step(.35, fract(vRd.y / 1.6)) * step(0., vRd.x));
      cyc = step(3.0, vRd.x) * step(vRd.x, 4.1);
      for (int i = 0; i < ${zebras.length}; i++) { float d = abs(vRd.y - uZeb[i]); float in1 = step(d, 1.6);
        pz = mix(pz, step(.5, fract(vRd.x / 1.1)), in1); yl *= 1. - step(d, 5.); cyc *= 1. - in1; }
      float wear = smoothstep(.25, .6, n2.y + n2.w * .3);
      as = mix(as, vec3(.05, .20, .155) * (.8 + n1.y * .4), cyc * .75 * road);
      as = mix(as, vec3(.62), pz * wear * road); as = mix(as, vec3(.62, .43, .05), yl * wear * road);
      vec3 slab = texture2D(tSlab, p * .55).rgb * vec3(.62, .6, .57), dirt = mix(vec3(.045, .05, .02), vec3(.09, .075, .05), n2.x);
      vec3 base = as * road + slab * pave + dirt * park + vec3(.30, .29, .28) * kerb;
      float wet = clamp(sf.g * 1.3 + (n1.x - .5) * .6, 0., 1.) * (1. - park);
      float ice = smoothstep(.3, .62, sf.b + (n2.y - .5) * .35);
      float cov = sf.r * (.35 + .65 * uSnow) + (n2.y - .5) * .42 + (n1.x - .5) * .3 + (n2.w - .5) * .12;
      float packed = tr.r;
      cov -= packed * (road > .5 ? .75 : .34); cov += tr.g * .22; cov = mix(cov, cov * .25, ice * .8);
      float sn = smoothstep(.26, .52, cov), slush = road * smoothstep(.02, .26, cov) * (1. - sn);
      vec3 snc = mix(vec3(.80, .85, .93), vec3(.93, .95, .97), n2.y);
      // road snow is never clean
      float dirtm = clamp(sf.g * 1.5 + road * .30 * n1.y, 0., .8);
      snc = mix(snc, vec3(.40, .385, .37), dirtm * (.35 + .65 * (1. - smoothstep(.4, .95, cov)))); snc *= 1. - packed * .20;
      vec3 col = base * mix(1., .55, wet); col = mix(col, vec3(.27, .265, .265) * (.7 + n2.y * .6), slush);
      col = mix(col, vec3(.20, .25, .29) + vec3(.2) * smoothstep(.6, .8, n2.z), ice * .8 * (1. - sn)); col = mix(col, snc, sn);
      diffuseColor.rgb = col;
      float puddle = smoothstep(.45, .7, wet + (n1.y - .5) * .8);
      roughnessFactor = mix(mix(.92, .42, wet), .09, puddle * road); roughnessFactor = mix(roughnessFactor, .38, slush);
      roughnessFactor = mix(roughnessFactor, .07 + n2.z * .12, ice); roughnessFactor = mix(roughnessFactor, .86, sn);
      vec3 an = texture2D(tAsN, p * .33).xyz * 2. - 1., sb = texture2D(tSnN, p * .19).xyz * 2. - 1., sc = texture2D(tSnN, p.yx * .83 + .3).xyz * 2. - 1.;
      vec2 nn = an.xy * .55 * (1. - puddle) * (1. - ice); nn = mix(nn, sb.xy * .55 + sc.xy * .30, max(sn, slush * .7));
      nn += gr * 1.5 * max(sn, slush) - ge * 1.1 * max(sn, .3 * slush);
      vec3 wn = normalize(normalize(vWN) + vec3(nn.x, 0., nn.y) * vec3(1., 0., -1.) * .9);
      normal = normalize(mat3(viewMatrix) * wn);
      // sparkle
      float sp = texture2D(uNoise, p * 3.1 + cameraPosition.xz * .02).w; diffuseColor.rgb += sn * smoothstep(.80, .9, sp) * .35 * smoothstep(18., 4., distance(vWP, cameraPosition));`);
  };
  return m;
}
