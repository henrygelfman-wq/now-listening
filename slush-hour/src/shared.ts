import * as THREE from 'three';
/** Uniforms shared by every patched material. */
export const U = {
  uTime: { value: 0 }, uSnow: { value: 1 }, uNoise: { value: null as THREE.Texture | null }, uNight: { value: 0 },
  uWind: { value: 0 }, uShake: { value: 0 },
};
export const url = (p: string) => import.meta.env.BASE_URL + p;
const loader = new THREE.TextureLoader();
export function tex(name: string, srgb = false): THREE.Texture {
  const t = loader.load(url('textures/' + name)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
export const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, damp = THREE.MathUtils.damp, smooth = THREE.MathUtils.smoothstep;
export function rng(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Settles snow on anything that faces up; optional cloth flutter for skinned clothing. */
export function snowify<T extends THREE.MeshStandardMaterial>(m: T, o: { amount?: number; lo?: number; flutter?: boolean; ao?: boolean } = {}): T {
  const { amount = 1, lo = .45, flutter = false, ao = false } = o;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { uUnit: { value: m.userData.unit ?? 1 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; varying vec3 vWN; uniform float uTime, uWind, uShake; ${flutter ? 'attribute vec3 aRest; uniform float uUnit;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      ${flutter ? `{ float k = aRest.y; float w = uWind * uUnit; // aRest = rest pose in metres
        float back = smoothstep(.02, -.12, aRest.z);
        transformed += normal * (sin(uTime*31. + k*38. + aRest.x*21.)*.0035 + sin(uTime*19. - k*23.)*.004) * w * (.4 + back);
        transformed += normal * back * w * .022 * smoothstep(1.45, 1.05, k); }` : ''}`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>
      { vec4 wp = vec4(transformed, 1.); vec3 wn = objectNormal;
      #ifdef USE_INSTANCING
        wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * wn;
      #endif
      vWP = (modelMatrix * wp).xyz; vWN = normalize(mat3(modelMatrix) * wn); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; varying vec3 vWN; uniform sampler2D uNoise; uniform float uSnow; float snowK = 0.;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      ${ao ? 'diffuseColor.rgb *= 1.;' : ''}
      { vec4 nz = texture2D(uNoise, vWP.xz * .21 + vWP.y * .13); float up = normalize(vWN).y;
        float sn = smoothstep(${lo.toFixed(2)}, ${(lo + .22).toFixed(2)}, up + (nz.y - .5) * .7) * clamp(uSnow * ${amount.toFixed(2)} * (.6 + nz.x * .8), 0., 1.);
        snowK = sn; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80, .85, .92), sn); roughnessFactor = mix(roughnessFactor, .9, sn);
        normal = normalize(mix(normal, normalize(mat3(viewMatrix) * normalize(vWN)), sn * .7)); }`);
  };
  m.customProgramCacheKey = () => `snow${amount}|${lo}|${flutter}`;
  return m;
}
