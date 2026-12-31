// Snow, ice and cleared road of the real look: patches for the standard material. Height comes from noise and from the
// ruts of the cars before you; normals, roughness and colour all follow from that one height.
import * as THREE from 'three';
import { CONFIG } from '../config';
import { realNoise, realSlopes, SLOPE_GAIN } from './noise';

const R = CONFIG.real;

export type SnowKind = 'land' | 'road' | 'ice' | 'cleared' | 'rock' | 'sign' | 'thing';

export interface RealUniforms {
  uNoise: { value: THREE.Texture };
  uSlope: { value: THREE.Texture };
  /** Toward the sun, and its light. */
  uSunW: { value: THREE.Vector3 };
  uSunC: { value: THREE.Color };
  uSnowTint: { value: THREE.Color };
  /** Shade of the trees (ground.ts), the square it covers (x, z, 1 / size), and where the sharp shadows end (x, z, metres). */
  uShade: { value: THREE.Texture | null };
  uShadeAt: { value: THREE.Vector3 };
  uSharp: { value: THREE.Vector3 };
  /** Mirror picture of the pond that is in view, how to look things up in it, and its height. */
  uMirror: { value: THREE.Texture | null };
  uMirrorVP: { value: THREE.Matrix4 };
  uMirrorY: { value: number };
}

export function realUniforms(): RealUniforms {
  return {
    uNoise: { value: realNoise() },
    uSlope: { value: realSlopes() },
    uSunW: { value: new THREE.Vector3(0, 1, 0) },
    uSunC: { value: new THREE.Color(R.sun.color) },
    uSnowTint: { value: new THREE.Color(R.snow.color) },
    uShade: { value: null },
    uShadeAt: { value: new THREE.Vector3(0, 0, 0) },
    uSharp: { value: new THREE.Vector3(0, 0, 0) },
    uMirror: { value: null },
    uMirrorVP: { value: new THREE.Matrix4() },
    uMirrorY: { value: -9999 },
  };
}

/** Needs vRW (place in the world). */
export const SHADE_HEAD = /* glsl */ `
uniform sampler2D uNoise; uniform vec3 uSunW; uniform vec3 uSunC; uniform vec3 uSnowTint;
uniform sampler2D uShade; uniform vec3 uShadeAt; uniform vec3 uSharp;
float rSun = 1.0;
vec2 rTree = vec2(0.0);
float rUp = 1.0; // 1 on level ground: long shadows do not climb steep hills
/** Under the crowns, in their shadow: only where the real shadow map has ended. */
vec2 treeShade() {
  vec2 uv = (vRW.xz - uShadeAt.xy) * uShadeAt.z;
  vec2 s = uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0 ? vec2(0.0) : texture2D(uShade, uv).rg;
  s.y *= smoothstep(0.72, 0.98, distance(vRW.xz, uSharp.xy) / max(1.0, uSharp.z)) * rUp;
  return s;
}`;

/** How steep the noise is (metres per metre) at `uv`, for lumps `amp` high; `f`: repeats per metre. */
const SLOPE = /* glsl */ `
uniform sampler2D uSlope;
vec2 hills(vec2 uv, vec2 f, float amp) { return (texture2D(uSlope, uv).rg - 0.502) * f * (amp * ${((2 / SLOPE_GAIN) * 128).toFixed(2)}); }
vec2 lumps(vec2 uv, vec2 f, float amp, float blur) { return (texture2D(uSlope, uv, blur).ba - 0.502) * f * (amp * ${((2 / SLOPE_GAIN) * 128).toFixed(2)}); }`;

const HEAD = /* glsl */ `
varying vec3 vRW; uniform sampler2D uMirror; uniform mat4 uMirrorVP; uniform float uMirrorY;
${SHADE_HEAD}
vec3 rN; // world normal with all detail
float rGrain; float rIce; float rNear;
`;

/** Two ruts per car, three lines of cars that wander; between them loose snow pushed aside. r: metres across, metres along. */
const ROAD_H = /* glsl */ `
varying vec2 vRoad; varying vec3 vAcross; varying vec3 rutAt; // rutAt: middle of each line at this place
float rutPair(float x, float c, float w) {
  float d = abs(abs(x - c) - 0.76);
  return exp(-d * d / (w * w));
}
float ruts(float x) {
  float a = rutPair(x, rutAt.x, 0.2);
  float b = rutPair(x, rutAt.y, 0.17) * 0.8;
  float c = rutPair(x, rutAt.z, 0.17) * 0.72;
  return max(a, max(b, c));
}
float shove(float x) { return max(rutPair(x, rutAt.x, 0.46), 0.8 * max(rutPair(x, rutAt.y, 0.42), rutPair(x, rutAt.z, 0.42))); }
/** Pressed into the snow and pushed aside; k: ruts(x). */
float pressed(vec2 r, float k) {
  // The tread of the tyres
  float bars = abs(fract(r.y * 3.6 + abs(fract(r.x * 5.0) - 0.5) * 0.9) - 0.5) * 2.0;
  float tread = smoothstep(0.35, 0.75, bars) * 0.014 * rNear * rNear;
  return (shove(r.x) - k) * 0.075 - k * 0.055 + tread * smoothstep(0.35, 0.8, k);
}`;

const COMMON_N = /* glsl */ `
  float rDist = length(cameraPosition - vRW);
  rNear = 1.0 - smoothstep(12.0, 55.0, rDist);
  rGrain = texture2D(uNoise, vRW.xz * 1.9).b;
  rIce = 0.0;
  vec3 rBase = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
  rUp = smoothstep(0.86, 0.97, rBase.y);
`;

/** What the surface looks like, per kind: sets rN, diffuseColor and roughnessFactor. */
const SURFACE: Readonly<Record<SnowKind, string>> = {
  land: /* glsl */ `
  {
    vec2 p = vRW.xz;
    float h = texture2D(uNoise, p * 0.017).r;
    vec2 g = hills(p * 0.017, vec2(0.017), 0.85);
    if (rDist < 150.0) g += lumps(p * 0.083 + 0.37, vec2(0.083), 0.3, 0.4) * (1.0 - smoothstep(110.0, 150.0, rDist));
    if (rDist < 55.0) g += lumps(p * 0.41 + 0.11, vec2(0.41), 0.07 * rNear, 2.2);
    // (the pattern lies flat: on steep land it would be drawn out into stripes)
    g *= mix(0.35, 1.0, 1.0 - smoothstep(60.0, 260.0, rDist)) * smoothstep(0.35, 0.85, rBase.y);
    rN = normalize(rBase - vec3(g.x, 0.0, g.y) * ${R.snow.bump.toFixed(2)});
    diffuseColor.rgb = uSnowTint * (0.9 + 0.12 * h);
    roughnessFactor = 0.86;
    // Bare rock only where it is too steep for snow: layers, clefts, snow on the ledges
    if (rBase.y < 0.86) {
      vec3 w = abs(rBase); w /= w.x + w.y + w.z;
      float l1 = max(0.0, log2(rDist * 0.066)), l2 = max(0.0, log2(rDist * 0.22));
      vec4 r1 = textureLod(uNoise, vRW.zy * vec2(0.06, 0.13), l1) * w.x + textureLod(uNoise, p * 0.08, l1) * w.y + textureLod(uNoise, vRW.xy * vec2(0.06, 0.13), l1) * w.z;
      vec4 r2 = textureLod(uNoise, vRW.zy * vec2(0.27, 0.43), l2) * w.x + textureLod(uNoise, p * 0.31, l2) * w.y + textureLod(uNoise, vRW.xy * vec2(0.27, 0.43), l2) * w.z;
      float rough = mix(r1.g * 0.6 + r2.g * 0.4, 0.62, 0.4 * smoothstep(120.0, 380.0, rDist));
      float steep = (1.0 - smoothstep(0.5, 0.62, rBase.y + (rough - 0.5) * 0.75)) * smoothstep(0.86, 0.83, rBase.y);
      vec3 rock = mix(vec3(0.05, 0.047, 0.05), vec3(0.27, 0.245, 0.23), rough * rough * 1.4) * mix(0.45, 1.0, smoothstep(0.0, 0.25, r1.a));
      vec3 ka = dFdx(vRW), kb = dFdy(vRW), k1 = cross(kb, rN), k2 = cross(rN, ka);
      float kd = dot(ka, k1);
      rN = normalize(mix(rN, normalize(abs(kd) * rN - sign(kd) * (dFdx(rough) * k1 + dFdy(rough) * k2) * 1.6), steep * (1.0 - smoothstep(60.0, 200.0, rDist))));
      diffuseColor.rgb = mix(diffuseColor.rgb, rock, steep);
      roughnessFactor = mix(0.86, 0.95, steep);
    }
    // Hollows hold the blue shade
    diffuseColor.rgb *= mix(1.0, mix(0.82, 1.0, smoothstep(0.2, 0.62, h)), smoothstep(0.5, 0.85, rBase.y));
  }`,
  road: /* glsl */ `
  {
    vec2 r = vRoad;
    float e = mix(0.16, 0.035, rNear);
    float k = ruts(r.x);
    float h = pressed(r, k);
    vec2 g = vec2(pressed(r + vec2(e, 0.0), ruts(r.x + e)) - h, rNear > 0.02 ? pressed(r + vec2(0.0, e), k) - h : 0.0) / e;
    vec2 loose = lumps(r * vec2(0.21, 0.13), vec2(0.21, 0.13), 0.075, 0.6);
    if (rDist < 55.0) loose += lumps(r * vec2(0.9, 0.5) + 0.3, vec2(0.9, 0.5), 0.03 * rNear, 2.6);
    g += loose * (1.0 - 0.85 * k);
    vec3 across = normalize(vAcross);
    vec3 along = normalize(cross(across, rBase));
    g *= 1.0 - smoothstep(70.0, 240.0, rDist) * 0.75;
    rN = normalize(rBase - (across * g.x - along * g.y) * ${R.road.bump.toFixed(2)});
    vec4 n1 = texture2D(uNoise, r * vec2(0.16, 0.06));
    vec4 n2 = texture2D(uNoise, vRW.xz * 0.021 + 0.2);
    float worn = smoothstep(0.3, 0.75, k + (n1.r - 0.5) * 0.7);
    float patchy = smoothstep(0.56, 0.72, n2.r);
    rIce = max(worn * 0.75, patchy * 0.8 * (1.0 - smoothstep(5.0, 8.0, abs(r.x))));
    vec3 snow = uSnowTint * (0.86 + 0.16 * n1.g);
    vec3 packed = mix(vec3(0.33, 0.38, 0.46), vec3(0.56, 0.62, 0.7), n1.g);
    diffuseColor.rgb = mix(snow, packed, rIce * 0.85);
    diffuseColor.rgb *= 0.92 + 0.1 * smoothstep(-0.06, 0.05, h);
    roughnessFactor = mix(0.8, 0.24, rIce * (0.75 + 0.25 * rGrain));
  }`,
  ice: /* glsl */ `
  {
    vec2 p = vRW.xz;
    float crack = texture2D(uNoise, p * 0.035).a;
    float fine = texture2D(uNoise, p * 0.13 + 0.4).a;
    float drift = smoothstep(0.55, 0.7, texture2D(uNoise, p * 0.013 + 0.1).r * 0.7 + texture2D(uNoise, p * 0.09).g * 0.3);
    vec2 g = hills(p * 0.05, vec2(0.05), 1.0);
    rN = normalize(rBase - vec3(g.x, 0.0, g.y) * mix(0.09, 0.8, drift));
    vec3 deep = mix(vec3(0.05, 0.1, 0.15), vec3(0.14, 0.24, 0.32), texture2D(uNoise, p * 0.027).r);
    float line = max(1.0 - smoothstep(0.0, 0.05, crack), 0.5 * (1.0 - smoothstep(0.0, 0.07, fine)));
    diffuseColor.rgb = mix(mix(deep, vec3(0.6, 0.7, 0.78), line * 0.7), uSnowTint * 0.95, drift);
    rIce = 1.0 - drift;
    roughnessFactor = mix(0.07 + 0.2 * line, 0.85, drift);
  }`,
  cleared: /* glsl */ `
  {
    vec2 r = vRoad;
    float grit = texture2D(uNoise, vRW.xz * 1.3).g;
    vec2 g = lumps(vRW.xz * 0.8, vec2(0.8), 0.02 * rNear, 1.5);
    rN = normalize(rBase - vec3(g.x, 0.0, g.y));
    // Dark, damp asphalt with snow blown over it: thickest at the sides and between the wheels
    float blown = texture2D(uNoise, vRW.xz * vec2(0.03, 0.03)).r * 0.6 + texture2D(uNoise, vRW.xz * 0.17).g * 0.4;
    float side = smoothstep(4.5, 8.6, abs(r.x));
    float snow = smoothstep(0.5, 0.72, blown + side * 0.75 - ruts(r.x) * 0.3);
    vec3 tar = mix(vec3(0.035, 0.037, 0.043), vec3(0.09, 0.092, 0.1), grit);
    diffuseColor.rgb = mix(tar, uSnowTint * 0.92, snow);
    rIce = (1.0 - snow) * 0.6;
    roughnessFactor = mix(mix(0.34, 0.7, texture2D(uNoise, vRW.xz * 0.05).r), 0.85, snow);
  }`,
  rock: /* glsl */ `
  {
    vec3 q = vRW * 0.55;
    vec3 w = abs(rBase); w /= w.x + w.y + w.z;
    float h = texture2D(uNoise, q.zy).g * w.x + texture2D(uNoise, q.xz).g * w.y + texture2D(uNoise, q.xy).g * w.z;
    vec3 a = dFdx(vRW), b = dFdy(vRW);
    vec3 r1 = cross(b, rBase), r2 = cross(rBase, a);
    float det = dot(a, r1);
    vec3 g = (r1 * dFdx(h) + r2 * dFdy(h)) * sign(det);
    rN = normalize(abs(det) * rBase - g * 0.5 * rNear);
    float lie = smoothstep(0.35, 0.62, rBase.y + (h - 0.5) * 0.9);
    vec3 stone = mix(vec3(0.1, 0.095, 0.1), vec3(0.32, 0.29, 0.27), h * h + 0.2 * texture2D(uNoise, q.xy * 3.0).r);
    diffuseColor.rgb = mix(stone, uSnowTint * 0.97, lie);
    roughnessFactor = mix(0.75, 0.88, lie);
  }`,
  // Boards with words: clean, whatever the weather
  sign: /* glsl */ `
  {
    rN = rBase;
    roughnessFactor = 0.7;
  }`,
  // Banners, huts: their own colour, a little uneven, with snow where it can lie
  thing: /* glsl */ `
  {
    rN = rBase;
    float n = texture2D(uNoise, vRW.xz * 0.6 + vRW.y * 0.37).g;
    float lie = smoothstep(0.45, 0.75, rBase.y + (n - 0.5) * 0.7);
    // Low-poly snow and ice are painted in blue: here the sky does that
    float blue = smoothstep(0.02, 0.2, diffuseColor.b - diffuseColor.r) * smoothstep(0.12, 0.4, diffuseColor.b);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2))) * vec3(0.96, 1.0, 1.06), blue * 0.8);
    diffuseColor.rgb *= 0.78 + 0.34 * texture2D(uNoise, vRW.xy * 0.45 + vRW.zy * 0.33).r;
    diffuseColor.rgb = mix(diffuseColor.rgb, uSnowTint * 0.97, lie);
    roughnessFactor = mix(max(0.55, roughnessFactor), 0.88, lie);
  }`,
};

export const SHADE_LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace(
  /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\( directionalShadowMap\[ i \][^;]*) : 1\.0;/,
  'rSun = ( directLight.visible && receiveShadow ) ? $1 : 1.0; rTree = treeShade(); rSun *= 1.0 - 0.94 * rTree.y; directLight.color *= rSun;',
);

/** Light that enters the snow and comes out again: the shaded side of a lump against the sun is not dark. */
const GLOW = (kind: SnowKind): string => /* glsl */ `
#include <lights_fragment_end>
{
  vec3 V = normalize(cameraPosition - vRW);
  float nl = dot(rN, uSunW);
  float into = smoothstep(-0.55, 0.45, nl) - max(0.0, nl) * 0.55;
  float against = pow(clamp(dot(-V, uSunW) * 0.5 + 0.5, 0.0, 1.0), 5.0);
  float white = ${kind === 'sign' ? '0.0' : kind === 'thing' || kind === 'rock' ? 'smoothstep(0.55, 0.8, min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)))' : '(1.0 - rIce)'};
  reflectedLight.indirectDiffuse *= 1.0 - 0.62 * rTree.x;
  reflectedLight.directDiffuse += uSunC * vec3(1.0, 0.72, 0.52) * into * (0.25 + 1.1 * against) * white * (0.18 + 0.82 * rSun) * ${R.snow.glow.toFixed(2)};
  // Single crystals that catch the sun
  ${kind === 'ice' ? `if (abs(vRW.y - uMirrorY) < 0.05) {
    vec4 mp = uMirrorVP * vec4(vRW, 1.0);
    vec2 at = mp.xy / mp.w * 0.5 + 0.5 + rN.xz * 0.045;
    float f = mix(0.3, 0.96, pow(1.0 - clamp(V.y, 0.0, 1.0), 4.0)) * rIce;
    vec3 seen = texture2D(uMirror, clamp(at, 0.002, 0.998)).rgb;
    reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, seen * f, rIce);
    reflectedLight.indirectDiffuse *= 1.0 - 0.7 * f; reflectedLight.directDiffuse *= 1.0 - 0.7 * f;
  }` : ''}
  ${kind === 'land' || kind === 'road' ? `float spark = step(0.986, rGrain) * rNear * rNear * rSun * white;
  if (spark > 0.0) reflectedLight.directSpecular += uSunC * spark * pow(max(0.0, dot(normalize(uSunW + V), normalize(rN + (textureLod(uNoise, vRW.xz * 0.93, 0.0).rgb - 0.5) * 1.6))), 24.0) * 3.0;` : ''}
}`;

/** Where the cars before you drove: it changes slowly, so once per point of the road will do. */
const LINES = /* glsl */ `rutAt = vec3((textureLod(uNoise, vec2(aRoad.y * 0.0021, 0.13), 0.0).r - 0.5) * 5.0, 3.5 + (textureLod(uNoise, vec2(aRoad.y * 0.0033, 0.61), 0.0).r - 0.5) * 6.0, -3.6 + (textureLod(uNoise, vec2(aRoad.y * 0.0027, 0.37), 0.0).r - 0.5) * 6.0);`;

/** Dull things only need the colour of the sky from all sides, not its mirror image. */
export const DULL = /* glsl */ `
#if defined( RE_IndirectDiffuse ) && defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
  iblIrradiance += getIBLIrradiance( geometryNormal );
#endif`;

const PATCH = 'real';

/** Turns a standard material into one of the real look. `u` is shared by everything in the scene. */
export function realMaterial(m: THREE.MeshStandardMaterial, u: RealUniforms, kind: SnowKind): void {
  if (m.userData[PATCH]) return;
  m.userData[PATCH] = kind;
  const road = kind === 'road' || kind === 'cleared';
  if (kind === 'rock') m.flatShading = false;
  if (kind === 'sign') m.emissiveIntensity = Math.max(R.sign, m.emissiveIntensity);
  else if (kind !== 'thing' && kind !== 'rock') {
    m.map = null;
    m.vertexColors = false;
    m.flatShading = false;
    m.color.setHex(0xffffff);
  }
  // Materials that already bend in the wind keep doing so
  const before = m.onBeforeCompile;
  const key = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? m.customProgramCacheKey() : '';
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRW;${road ? '\nattribute vec2 aRoad; attribute vec3 aAcross; varying vec2 vRoad; varying vec3 vAcross; varying vec3 rutAt; uniform sampler2D uNoise;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      vec4 rw = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        rw = instanceMatrix * rw;
      #endif
      vRW = (modelMatrix * rw).xyz;${road ? `\nvRoad = aRoad; vAcross = aAcross;\n${kind === 'road' ? LINES : 'rutAt = vec3((textureLod(uNoise, vec2(aRoad.y * 0.0021, 0.13), 0.0).r - 0.5) * 4.0, 3.4, -3.4);'}` : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEAD}\n${SLOPE}\n${road ? ROAD_H : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${COMMON_N}\n${SURFACE[kind]}\nnormal = normalize((viewMatrix * vec4(rN, 0.0)).xyz);`)
      .replace('#include <lights_fragment_begin>', SHADE_LIGHTS)
      .replace('#include <lights_fragment_maps>', kind === 'land' || kind === 'rock' || kind === 'thing' || kind === 'sign' ? DULL : '#include <lights_fragment_maps>')
      .replace('#include <lights_fragment_end>', GLOW(kind));
  };
  m.customProgramCacheKey = () => `real-${kind}-${key}`;
  m.needsUpdate = true;
}
