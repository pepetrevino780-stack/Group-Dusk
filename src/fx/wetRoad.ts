// Rain on the road: the road materials get darker and mirror the sky, the sun's afterglow and (high quality)
// whatever was on the screen above the horizon a frame ago. Works on slopes: every point works out where
// its own mirror ray goes.
import * as THREE from 'three';
import { CONFIG } from '../config';

export interface WetUniforms {
  uWet: { value: number };
  uWetTime: { value: number };
  uMirror: { value: THREE.Texture | null };
  uMirrorOn: { value: number };
  uViewProj: { value: THREE.Matrix4 };
  uSkyTop: { value: THREE.Color };
  uSkyMid: { value: THREE.Color };
  uSkyLow: { value: THREE.Color };
  uSpecks: { value: number };
  /** The nearest lamps and signs: position, strength; and their colours. */
  uLamp: { value: THREE.Vector4[] };
  uLampCol: { value: THREE.Color[] };
}

/** Tail lamps (three cars) come first, then the nearest street lamps and signs. */
export const MIRROR_TAILS = 6;
export const MIRROR_LAMPS = 8;
const ALL = MIRROR_TAILS + MIRROR_LAMPS;

export function makeWetUniforms(wet: number, rain: boolean): WetUniforms {
  return {
    uWet: { value: wet },
    uWetTime: { value: 0 },
    uMirror: { value: null },
    uMirrorOn: { value: 0 },
    uViewProj: { value: new THREE.Matrix4() },
    uSkyTop: { value: new THREE.Color() },
    uSkyMid: { value: new THREE.Color() },
    uSkyLow: { value: new THREE.Color() },
    uSpecks: { value: rain ? 1 : 0 },
    uLamp: { value: Array.from({ length: ALL }, () => new THREE.Vector4()) },
    uLampCol: { value: Array.from({ length: ALL }, () => new THREE.Color()) },
  };
}

const HEAD = /* glsl */ `
varying vec3 vWetPos;
uniform float uWet; uniform float uWetTime; uniform sampler2D uMirror; uniform float uMirrorOn; uniform mat4 uViewProj;
uniform vec3 uSkyTop; uniform vec3 uSkyMid; uniform vec3 uSkyLow; uniform float uSpecks;
uniform vec4 uLamp[${ALL}]; uniform vec3 uLampCol[${ALL}];
float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), f.x), f.y); }`;

const BODY = /* glsl */ `
{
  vec3 toCam = cameraPosition - vWetPos;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  vec3 N = normalize(cross(dFdx(vWetPos), dFdy(vWetPos)));
  if (N.y < 0.0) N = -N;
  // Puddles: smooth pools between rougher, merely damp patches
#ifdef FINE
  // (the realistic look has this noise as a picture, and lays several pictures over each other: fewer sums, same road)
  float pool = smoothstep(0.32, 0.56, texture2D(uNoise, vWetPos.xz * 0.031).r * 0.62 + texture2D(uNoise, vWetPos.xz * 0.1 + 0.3).r * 0.38);
#else
  float pool = smoothstep(0.42, 0.62, wNoise(vWetPos.xz * 0.16) * 0.65 + wNoise(vWetPos.xz * 0.55) * 0.35);
#endif
  float rough = mix(0.05, 0.008, pool);
#ifdef FINE
  vec2 rip = vec2(texture2D(uNoise, vWetPos.xz * 0.47 + uWetTime * 0.3).r, texture2D(uNoise, vWetPos.zx * 0.47 - uWetTime * 0.27).r) - 0.5;
#else
  vec2 rip = vec2(wNoise(vWetPos.xz * 2.6 + uWetTime * 1.7), wNoise(vWetPos.zx * 2.6 - uWetTime * 1.5)) - 0.5;
#endif
  N = normalize(N + vec3(rip.x, 0.0, rip.y) * rough * 2.0);
  vec3 R = reflect(-V, N);
  float up = clamp(R.y, 0.0, 1.0);
  vec3 sky = mix(mix(uSkyLow, uSkyMid, smoothstep(0.0, 0.2, up)), uSkyTop, smoothstep(0.2, 0.75, up));
  if (uMirrorOn > 0.5) {
    vec4 q = uViewProj * vec4(vWetPos + R * ${CONFIG.weatherFx.reflectM.toFixed(1)}, 1.0);
    vec2 uv = q.xy / q.w * 0.5 + 0.5;
    float inside = q.w > 0.0 ? smoothstep(0.0, 0.06, uv.x) * smoothstep(1.0, 0.94, uv.x) * smoothstep(1.0, 0.9, uv.y) * step(0.0, uv.y) : 0.0;
    vec3 m = vec3(0.0);
    // Wet ground draws lights out into upright streaks
    float s = mix(0.05, 0.02, pool);
  #ifdef FINE
    float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588 * uTurn, vec2(0.06711056, 0.00583715))));
    // (a small soft picture, as light: src/real/post.ts)
    for (int i = 0; i < 3; i++) m += texture(uMirror, uv + vec2((fract(grain + float(i) * 0.618) - 0.5) * 0.004, ((float(i) + grain) * 2.333 - 2.5) * s * 0.85)).rgb;
    m *= 2.333;
  #else
    float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    for (int i = 0; i < 7; i++) m += pow(texture2D(uMirror, uv + vec2((fract(grain + float(i) * 0.618) - 0.5) * 0.004, (float(i) - 2.5 + grain) * s * 0.85)).rgb, vec3(2.2));
  #endif
    sky = mix(sky, m / 7.0 * 1.6, inside);
  }
  float facing = 1.0 - clamp(dot(V, N), 0.0, 1.0);
  float k = uWet * mix(0.34, 0.94, pool) * (0.24 + 0.76 * pow(facing, 2.2));
  gl_FragColor.rgb *= mix(1.0, mix(0.66, 0.42, pool), uWet);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, sky, k);
  // Lamps and signs: long streaks toward the camera, broken up by the ripples
  vec2 Rh = R.xz / max(0.001, length(R.xz));
  for (int i = 0; i < WET_LAMPS; i++) {
    if (uLamp[i].w <= 0.0) continue;
    vec3 D = uLamp[i].xyz - vWetPos;
    float l = length(D);
    D /= l;
    vec2 Dh = D.xz / max(0.001, length(D.xz));
    float side = (Rh.x * Dh.y - Rh.y * Dh.x) / mix(0.075, 0.034, pool);
    float up1 = (R.y - D.y) / mix(0.34, 0.2, pool);
    float hit = exp(-side * side) * exp(-up1 * up1) * step(0.0, dot(Rh, Dh));
    gl_FragColor.rgb += uLampCol[i] * hit * uLamp[i].w * uWet * mix(0.4, 1.0, pool) / (1.0 + l * 0.018);
  }
  // Drops hitting the road close by: rings that open and fade
  if (uSpecks > 0.01 && dist < 30.0) {
    vec2 g = vWetPos.xz * 1.5;
    vec2 cell = floor(g);
    float ph = uWetTime * 2.1 + wHash(cell) * 7.0;
    vec2 at = 0.3 + 0.4 * vec2(wHash(cell + floor(ph)), wHash(cell.yx + floor(ph) + 3.1));
    float life = fract(ph) + step(0.55, wHash(cell + floor(ph) * 1.7));
    float ring = abs(length(fract(g) - at) - life * 0.28);
    gl_FragColor.rgb += (1.0 - smoothstep(0.012, 0.035 + dist * 0.0016, ring)) * max(0.0, 1.0 - life) * uSpecks * 0.3 * (uSkyLow + 0.12) * (1.0 - smoothstep(9.0, 30.0, dist));
  }
}
#include <tonemapping_fragment>`;

/** Patches a road material; all patched materials of a stage share the uniforms. They stay with the material
 *  (a stage is kept for the next try), so the ones it already has are handed back. */
export function wetMaterial(m: THREE.MeshStandardMaterial, u: WetUniforms, lamps: number): void {
  if (m.userData['wet']) return;
  m.userData['wet'] = u;
  m.defines = { ...m.defines, WET_LAMPS: MIRROR_TAILS + lamps };
  // On top of what the realistic look made of it
  const before = m.onBeforeCompile;
  const key = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? m.customProgramCacheKey() : '';
  m.onBeforeCompile = (sh, r) => {
    before.call(m, sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWetPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWetPos = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <tonemapping_fragment>', BODY);
  };
  m.customProgramCacheKey = () => `wet-road-${lamps}${key}`;
  m.needsUpdate = true;
}
