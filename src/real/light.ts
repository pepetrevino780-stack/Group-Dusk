// The light of the realistic look for everything but cars: one sun with soft shadows, the sky from all sides, the headlights.
// Worked out with a fraction of the sums of the engine's own light, which is made for lacquer and metal: ground, trees and
// walls are most of the picture, and small computers have to draw them sixty times a second.
import * as THREE from 'three';
import { AIR, airColor, calm, type Air } from './air';

export interface LightUniforms {
  /** Mean brightness of the sky as seen by a surface that faces this way (nine terms, see `skyLight`). */
  uAmb: { value: THREE.Vector3[] };
  /** Times the sky, plus a flash of lightning, times the sun (tunnels), times what shiny ground mirrors. */
  uAmbK: { value: THREE.Vector4 };
  /** Textures are read this many sizes finer than one picture alone would need: the next ones fill in the rest (real/post.ts). */
  uFine: { value: number };
  /** Counts pictures: the grain of soft shadows is another one in each, and they add up to smooth ones. */
  uTurn: { value: number };
  /** Your headlights: where they are and how strong, which way they shine. */
  uHead: { value: THREE.Vector4 };
  uHeadTo: { value: THREE.Vector3 };
}

export const lightUniforms = (): LightUniforms => ({
  uAmb: { value: Array.from({ length: 9 }, () => new THREE.Vector3()) },
  uAmbK: { value: new THREE.Vector4(1, 0, 1, 1) },
  uFine: { value: 0 },
  uTurn: { value: 0 },
  uHead: { value: new THREE.Vector4() },
  uHeadTo: { value: new THREE.Vector3(1, 0, 0) },
});

/** The nine terms, from the sky above and the ground below. `power`: times the sky; `plain`: even light on top. */
export function skyTerms(out: THREE.Vector3[], air: Air, sun: THREE.Vector3, ground: THREE.Color, keep: number, power: number, plain: number): void {
  for (const v of out) v.set(0, 0, 0);
  const c = new THREE.Color();
  const n = 400;
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * 2;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.39996323;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (y > 0) calm(airColor(c, air, { x, y, z }, sun), keep);
    else c.copy(ground);
    // Spherical harmonics, already blurred the way a dull surface blurs the sky (1, 2/3, 1/4)
    const t = [1, 2 * y, 2 * z, 2 * x, 3.75 * x * y, 3.75 * y * z, 0.3125 * (3 * z * z - 1), 3.75 * x * z, 0.9375 * (x * x - y * y)];
    for (let k = 0; k < 9; k++) {
      const w = ((t[k] ?? 0) * power) / n;
      const v = out[k];
      if (v) v.set(v.x + c.r * w, v.y + c.g * w, v.z + c.b * w);
    }
  }
  out[0]?.addScalar(plain);
}

/** Needs vRW and the shadow pars of the engine. */
export const LIGHT_HEAD = /* glsl */ `
uniform vec3 uAmb[9]; uniform vec4 uAmbK; uniform float uTurn; uniform vec4 uHead; uniform vec3 uHeadTo;
vec3 skyLight(vec3 n) {
  vec3 c = uAmb[0] + uAmb[1] * n.y + uAmb[2] * n.z + uAmb[3] * n.x + uAmb[4] * (n.x * n.y) + uAmb[5] * (n.y * n.z) + uAmb[6] * (3.0 * n.z * n.z - 1.0) + uAmb[7] * (n.x * n.z) + uAmb[8] * (n.x * n.x - n.y * n.y);
  return max(c, vec3(0.0)) * uAmbK.x + uAmbK.y;
}
/** Four soft looks at the shadow map, turned in every picture. */
float sunShadow() {
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  if (!receiveShadow) return 1.0;
  vec3 c = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w;
  c.z += directionalLightShadows[0].shadowBias;
  if (c.x < 0.0 || c.y < 0.0 || c.x > 1.0 || c.y > 1.0 || c.z > 1.0) return 1.0;
  float a = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588 * uTurn, vec2(0.06711056, 0.00583715))));
  vec2 d = vec2(cos(a), sin(a)) * (directionalLightShadows[0].shadowRadius / directionalLightShadows[0].shadowMapSize.x);
  float s = textureLod(directionalShadowMap[0], vec3(c.xy + d, c.z), 0.0) + textureLod(directionalShadowMap[0], vec3(c.xy - d * 0.8, c.z), 0.0);
  d = vec2(-d.y, d.x) * 0.55;
  return 0.25 * (s + textureLod(directionalShadowMap[0], vec3(c.xy + d, c.z), 0.0) + textureLod(directionalShadowMap[0], vec3(c.xy - d * 1.3, c.z), 0.0));
#else
  return 1.0;
#endif
}
/** The cone of the headlights. */
float headLight(vec3 n) {
  if (uHead.w <= 0.0) return 0.0;
  vec3 d = vRW - uHead.xyz;
  float l = length(d);
  d /= l;
  return uHead.w * smoothstep(0.877, 0.985, dot(d, uHeadTo)) * max(0.0, dot(n, -d)) * (1.0 - smoothstep(60.0, 95.0, l)) / max(6.0, l);
}`;

/** What shiny ground needs on top: the same sky as the one you see. */
export const SHINE_HEAD = AIR;

/** In the place of the engine's `lights_*` parts. Wants `rN` (world normal); leaves rSun and rTree for what comes after. */
export const LIT = /* glsl */ `
  vec3 rV = normalize(cameraPosition - vRW);
  float rNL = dot(rN, uSunW);
  rTree = treeShade();
  rSun = rNL > -0.5 ? sunShadow() * (1.0 - 0.94 * rTree.y) : 1.0;
  reflectedLight.directDiffuse = diffuseColor.rgb * (uSunC * (uAmbK.z * max(rNL, 0.0) * rSun * 0.306) + vec3(1.0, 0.74, 0.45) * headLight(rN));
  reflectedLight.indirectDiffuse = diffuseColor.rgb * skyLight(rN);`;

/** Wet, icy or worn smooth: the sun's glare and the sky in it. */
export const SHINE = /* glsl */ `
  {
    vec3 h = normalize(uSunW + rV);
    float nh = max(dot(rN, h), 0.0), vh = max(dot(rV, h), 0.0);
    float q = roughnessFactor * roughnessFactor; float a2 = q * q;
    float d = nh * nh * (a2 - 1.0) + 1.00001;
    float f = 0.04 + 0.96 * pow(1.0 - vh, 5.0);
    reflectedLight.directSpecular = uSunC * (uAmbK.z * max(rNL, 0.0) * rSun * f * 0.318 * min(60.0, a2 / (d * d * max(0.1, vh * vh) * (q * 4.0 + 2.0))));
    float e = 0.04 + max(0.0, 0.96 - roughnessFactor) * pow(1.0 - max(dot(rN, rV), 0.0), 5.0);
    vec3 r = reflect(-rV, rN);
    r.y = abs(r.y);
    vec3 sky = mix(airColor(r, uSunW), skyLight(r), smoothstep(0.2, 0.75, roughnessFactor));
    reflectedLight.indirectSpecular = sky * e * uAmbK.w * (1.0 - 0.6 * rTree.x);
  }`;

/** Every look at a texture, the engine's own too, as fine as `uFine` says; `texel()`: how wide one point of the finished picture is. */
const FINE = '#define FINE\nuniform float uFine;\n#undef texture2D\n#define texture2D(s, u) texture(s, u, uFine)\n#define texel(x) (fwidth(x) * exp2(uFine))\n';

/** Takes the engine's own light out of a shader: what is left to compile is a third as long. */
export function bare(fragmentShader: string): string {
  return (FINE + fragmentShader)
    .replace('#include <envmap_physical_pars_fragment>', '')
    .replace('#include <lights_physical_pars_fragment>', '')
    .replace('#include <clearcoat_normal_fragment_begin>', '')
    .replace('#include <clearcoat_normal_fragment_maps>', '')
    .replace('#include <lights_physical_fragment>', '')
    .replace('#include <lights_fragment_maps>', '');
}
