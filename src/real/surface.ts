// Surfaces of the realistic look: patches for the standard material, the same few for every land. Height comes from noise and
// from the ruts of the cars before you; normals, roughness and colour all follow from that one height. Snow, ice and cleared
// asphalt bring colours of their own; soil, tracks, asphalt, stone and things keep the colours the land was painted in.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { Ground } from '../types';
import { airUniforms, type Air, type Land } from './air';
import { LAMP_HEAD } from './lamps';
import { bare, LIGHT_HEAD, lightUniforms, LIT, SHINE, SHINE_HEAD, type LightUniforms } from './light';
import { realNoise, realSlopes, SLOPE_GAIN } from './noise';

const R = CONFIG.real;

/** Snow: land, road, ice, cleared, rock. Everywhere else: soil, track, tar, stone. Both: sign, thing. */
export type Surface = 'land' | 'road' | 'ice' | 'cleared' | 'rock' | 'soil' | 'track' | 'tar' | 'stone' | 'sign' | 'thing' | 'cloth' | 'paved' | 'pavedWet' | 'facade' | 'paint' | 'lining';

export interface RealUniforms extends LightUniforms {
  uNoise: { value: THREE.Texture };
  uSlope: { value: THREE.Texture };
  /** Toward the sun, and its light. */
  uSunW: { value: THREE.Vector3 };
  uSunC: { value: THREE.Color };
  uSnowTint: { value: THREE.Color };
  /** What lies on level things (dust, ash, snow), and how much of it; 1 = it is snow. */
  uLieC: { value: THREE.Color };
  uLie: { value: THREE.Vector2 };
  /** Light of lamps: on the ground, and of the things that shine themselves. */
  uLampK: { value: THREE.Vector2 };
  /** Bare ground: how much the paint varies, how rough it is. */
  uGround: { value: THREE.Vector2 };
  /** Shade of the trees (ground.ts), the square it covers (x, z, 1 / size), and where the sharp shadows end (x, z, metres). */
  uShade: { value: THREE.Texture | null };
  uShadeAt: { value: THREE.Vector3 };
  uSharp: { value: THREE.Vector3 };
  /** Metres to the edge of the road and of the paths beside it (edge.ts), and how to look them up. */
  /** Light of lamps from above (lamps.ts). */
  uLamps: { value: THREE.Texture | null };
  uLampsAt: { value: THREE.Vector4 };
  uEdge: { value: THREE.Texture | null };
  uEdgeAt: { value: THREE.Vector4 };
  /** What the road leaves on the land beside it: colour, and how far it reaches (m). */
  uVergeC: { value: THREE.Color };
  uVerge: { value: number };
  /** Paved places: size of a stone (m), kind (0 slabs, 1 yard, 2 setts, 3 tiles), turn, how far from the road (m). */
  uPave: { value: THREE.Vector4 };
  uPaveC: { value: THREE.Color };
  uPaveL: { value: THREE.Color };
  /** What a gallery is lined with: 1 brick, 2 concrete, 3 panels, 4 bunker. */
  uLining: { value: number };
  /** Mirror picture of the pond that is in view, how to look things up in it, and its height. */
  uPond: { value: THREE.Texture | null };
  uPondVP: { value: THREE.Matrix4 };
  uPondY: { value: number };
}

export function realUniforms(land: Land, air: Air, sun: THREE.Vector3): RealUniforms {
  const snowy = land.lie[1] === 1;
  const night = Math.max(air.night, air.moon ? 0.7 : 0);
  return {
    ...lightUniforms(),
    ...airUniforms(air),
    uNoise: { value: realNoise() },
    uSlope: { value: realSlopes() },
    uSunW: { value: sun },
    uSunC: { value: air.sun },
    uSnowTint: { value: new THREE.Color(R.snow.color) },
    uLieC: { value: new THREE.Color(land.lie[0]) },
    uLie: { value: new THREE.Vector2(land.lie[1], snowy ? 1 : 0) },
    uGround: { value: new THREE.Vector2(R.ground.detail * land.rough, R.ground.bump * land.rough) },
    uLampK: { value: new THREE.Vector2(R.pool, R.lamp[0] + (R.lamp[1] - R.lamp[0]) * night) },
    uShade: { value: null },
    uShadeAt: { value: new THREE.Vector3(0, 0, 0) },
    uSharp: { value: new THREE.Vector3(0, 0, 0) },
    uLamps: { value: null },
    uLampsAt: { value: new THREE.Vector4() },
    uEdge: { value: null },
    uEdgeAt: { value: new THREE.Vector4(0, 0, 1, 1) },
    uVergeC: { value: new THREE.Color(0x6a5a48) },
    uVerge: { value: 2.2 },
    uPave: { value: new THREE.Vector4(0.9, 0, 0.3, 24) },
    uPaveC: { value: new THREE.Color(0x8a8a90) },
    uPaveL: { value: new THREE.Color(0xb8b6b0) },
    uLining: { value: 0 },
    uPond: { value: null },
    uPondVP: { value: new THREE.Matrix4() },
    uPondY: { value: -9999 },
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
vec2 lumps(vec2 uv, vec2 f, float amp, float blur) { return (texture(uSlope, uv, blur + uFine).ba - 0.502) * f * (amp * ${((2 / SLOPE_GAIN) * 128).toFixed(2)}); }`;

const HEAD = /* glsl */ `
varying vec3 vRW; uniform sampler2D uPond; uniform mat4 uPondVP; uniform float uPondY;
uniform vec3 uLieC; uniform vec2 uLie; uniform vec2 uLampK; uniform vec2 uGround;
${SHADE_HEAD}
${LAMP_HEAD}
uniform sampler2D uEdge; uniform vec4 uEdgeAt; uniform vec3 uVergeC; uniform float uVerge; uniform vec4 uPave; uniform vec3 uPaveC; uniform vec3 uPaveL;
vec2 roadEdge() { return texture2D(uEdge, (vRW.xz - uEdgeAt.xy) * uEdgeAt.zw).rg; }
vec3 rN; // world normal with all detail
vec2 rEdge = vec2(26.0);
vec3 rGive = vec3(0.0); // light of its own
float rGrain; float rIce; float rNear;
`;

/** Two ruts per car, three lines of cars that wander; between them loose snow pushed aside. r: metres across, metres along. */
const ROAD_H = /* glsl */ `
varying vec2 vRoad; varying vec4 vAcross; varying vec3 rutAt; // rutAt: middle of each line at this place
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

/** Bare ground in the colours the land was painted in. Near a road its dirt lies on the verge, in tongues. */
const SOIL = /* glsl */ `
  {
    vec2 p = vRW.xz;
    float h = texture2D(uNoise, p * 0.017).r;
    float m = texture2D(uNoise, p * 0.083 + 0.37).g;
    vec2 g = hills(p * 0.017, vec2(0.017), 0.7);
    float fine = 0.5;
    if (rDist < 150.0) g += lumps(p * 0.083 + 0.37, vec2(0.083), 0.26, 0.4) * (1.0 - smoothstep(110.0, 150.0, rDist));
    if (rDist < 70.0) {
      g += lumps(p * 0.41 + 0.11, vec2(0.41), 0.09 * rNear, 1.4);
      fine = mix(0.5, texture2D(uNoise, p * 0.63 + 0.21).r * 0.55 + rGrain * 0.45, 1.0 - smoothstep(35.0, 70.0, rDist));
    }
    float level = smoothstep(0.35, 0.85, rBase.y);
    g *= mix(0.35, 1.0, 1.0 - smoothstep(60.0, 260.0, rDist)) * level;
    rN = normalize(rBase - vec3(g.x, 0.0, g.y) * uGround.y);
    vec3 paint = diffuseColor.rgb;
    paint = mix(vec3(dot(paint, vec3(0.25, 0.6, 0.15))), paint, 0.86);
    rEdge = roadEdge();
    float beside = min(rEdge.x, rEdge.y);
    if (beside < 5.5 && rBase.y > 0.55) {
      float n = texture2D(uNoise, p * 0.19 + 0.13).r * 0.62 + m * 0.38;
      float worn = smoothstep(-0.4, 0.5, uVerge * (n * 2.3 - 0.55) - beside);
      paint = mix(paint, uVergeC * (0.82 + 0.3 * n), worn * 0.9);
      g *= 1.0 - 0.5 * worn;
    }
    // Lighter and darker, drier and fresher: patches of three sizes
    float v = (h - 0.5) * 0.5 + (m - 0.5) * 0.7 + (fine - 0.5) * 1.35;
    paint *= 1.0 + v * uGround.x * level;
    paint *= mix(vec3(1.06, 0.99, 0.9), vec3(0.94, 1.02, 0.96), smoothstep(0.35, 0.65, h + (m - 0.5) * 0.5));
    diffuseColor.rgb = paint;
    roughnessFactor = 0.94;
    // Steep places and roofs of caves are rock: layers and clefts, in the colours that are there
    if (rBase.y < 0.88) {
      vec3 w = abs(rBase); w /= w.x + w.y + w.z;
      float l1 = max(0.0, log2(rDist * 0.066) + uFine), l2 = max(0.0, log2(rDist * 0.22) + uFine);
      vec4 r1 = textureLod(uNoise, vRW.zy * vec2(0.06, 0.13), l1) * w.x + textureLod(uNoise, p * 0.08, l1) * w.y + textureLod(uNoise, vRW.xy * vec2(0.06, 0.13), l1) * w.z;
      vec4 r2 = textureLod(uNoise, vRW.zy * vec2(0.27, 0.43), l2) * w.x + textureLod(uNoise, p * 0.31, l2) * w.y + textureLod(uNoise, vRW.xy * vec2(0.27, 0.43), l2) * w.z;
      float rough = r1.g * 0.35 + r1.r * 0.25 + r2.r * 0.4;
      float steep = 1.0 - smoothstep(0.66, 0.86, rBase.y + (rough - 0.5) * 0.4);
      vec3 rock = paint * (0.42 + 1.05 * rough) * mix(0.5, 1.0, smoothstep(0.0, 0.22, r1.a)) * mix(0.72, 1.0, smoothstep(0.0, 0.14, r2.a));
      vec3 ka = dFdx(vRW), kb = dFdy(vRW), k1 = cross(kb, rN), k2 = cross(rN, ka);
      float kd = dot(ka, k1);
      rN = normalize(mix(rN, normalize(abs(kd) * rN - sign(kd) * (dFdx(rough) * k1 + dFdy(rough) * k2) * 1.5), steep * (1.0 - smoothstep(60.0, 200.0, rDist))));
      diffuseColor.rgb = mix(diffuseColor.rgb, rock, steep);
    }
  }`;

/** Streets, yards and halls: stones laid beside the road, with a strip of setts and a kerb along it. Further out, and on slopes, soil. */
const PAVED = (wet: boolean): string => /* glsl */ `
  ${SOIL}
  {
    float ca = cos(uPave.z), sa = sin(uPave.z);
    vec2 q = mat2(ca, -sa, sa, ca) * vRW.xz;
    vec2 fq = texel(q);
    float on = (1.0 - smoothstep(uPave.w - 3.0, uPave.w, rEdge.x)) * smoothstep(0.86, 0.94, rBase.y);
    if (on > 0.0) {
      float d = rEdge.x, kind = uPave.y;
      float px = max(fq.x, fq.y);
      vec4 n1 = texture2D(uNoise, vRW.xz * 0.045 + 0.1);
      vec4 n2 = texture2D(uNoise, vRW.xz * 0.31);
      // Along the road: a strip of small stones, a kerb (yards: only a line)
      float strip = kind < 0.5 || kind > 1.5 ? step(d, 2.9) * step(kind, 2.5) : 0.0;
      vec2 size = strip > 0.5 || kind == 2.0 ? vec2(0.24, 0.16) : kind == 1.0 ? vec2(4.4, 4.4) : kind == 3.0 ? vec2(1.2, 1.2) : uPave.x * vec2(1.0, 0.66);
      vec2 r = q / size;
      if (kind != 1.0 && kind != 3.0) r.x += 0.5 * mod(floor(r.y), 2.0);
      vec2 f = (0.5 - abs(fract(r) - 0.5)) * size;
      float gap = kind == 1.0 ? 0.025 : 0.014;
      float far = smoothstep(0.12, 0.42, px / size.y);
      float joint = mix(1.0 - smoothstep(gap * 0.5, gap + px, min(f.x, f.y)), min(0.5, 2.0 * gap * (1.0 / size.x + 1.0 / size.y)), far) * (1.0 - smoothstep(0.35, 0.9, px / gap * 0.02));
      float one = mix(fract(sin(dot(floor(r), vec2(12.9898, 78.233))) * 43758.5453), 0.5, far);
      vec3 c = uPaveC * (0.84 + 0.3 * one * (kind == 1.0 ? 0.5 : 1.0));
      if (strip > 0.5) c *= 0.66;
      // A row of dark stones here and there
      if (kind < 0.5) c *= 1.0 - 0.34 * (1.0 - smoothstep(0.16, 0.2 + px, abs(d - 12.4)));
      c *= 1.0 - 0.55 * joint;
      // Kerb or painted line
      float at = kind == 1.0 ? 1.2 : kind == 3.0 ? 2.2 : 3.02;
      float line = 1.0 - smoothstep(kind == 1.0 ? 0.07 : 0.14, (kind == 1.0 ? 0.07 : 0.14) + max(0.03, px), abs(d - at));
      c = mix(c, uPaveL * (0.85 + 0.3 * n2.g), line * (kind == 1.0 ? smoothstep(0.3, 0.55, n2.r) * 0.9 : 1.0));
      // Trodden, rained on, never quite clean
      c *= 0.72 + 0.5 * n1.r;
      c *= 1.0 - 0.3 * smoothstep(0.56, 0.7, n1.g) * smoothstep(0.3, 0.7, n2.g);
      c *= 1.0 + (n2.r - 0.5) * 0.34;
      c *= mix(1.0, smoothstep(0.0, 0.05, texture2D(uNoise, vRW.xz * 0.12 + 0.6).a), 0.4 * (1.0 - smoothstep(25.0, 70.0, rDist)));
      diffuseColor.rgb = mix(diffuseColor.rgb, c, on);
      rN = normalize(mix(rN, rBase + vec3(n2.r - 0.5, 0.0, n2.g - 0.5) * 0.06 * rNear, on));
      ${wet ? `float pool = smoothstep(0.5, 0.64, n1.r * 0.6 + n2.b * 0.1 + n1.g * 0.35);
      diffuseColor.rgb *= 1.0 - 0.34 * on;
      roughnessFactor = mix(roughnessFactor, mix(0.55, 0.2, pool), on);
      rN = normalize(mix(rN, rBase, pool * on));` : 'roughnessFactor = 0.9;'}
    }
  }`;

/** What the surface looks like, per kind: sets rN, diffuseColor and roughnessFactor. */
const SURFACE: Readonly<Record<Surface, string>> = {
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
      float l1 = max(0.0, log2(rDist * 0.066) + uFine), l2 = max(0.0, log2(rDist * 0.22) + uFine);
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
    vec3 across = normalize(vAcross.xyz);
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
  soil: SOIL,
  paved: PAVED(false),
  pavedWet: PAVED(true),
  track: /* glsl */ `
  {
    vec2 r = vRoad;
    vec4 n0 = texture2D(uNoise, vRW.xz * 0.23);
    // The road frays out into the land beside it
    if (vAcross.w > 0.3 + n0.g * 0.85) discard;
    float e = mix(0.16, 0.035, rNear);
    float k = ruts(r.x);
    float h = pressed(r, k);
    vec2 g = vec2(pressed(r + vec2(e, 0.0), ruts(r.x + e)) - h, rNear > 0.02 ? pressed(r + vec2(0.0, e), k) - h : 0.0) / e * uTrackK.x;
    vec2 loose = lumps(r * vec2(0.21, 0.13), vec2(0.21, 0.13), 0.06, 0.6);
    vec4 fine = texture2D(uNoise, vRW.xz * 0.9 + 0.3);
    float grit = fine.r * 0.45 + rGrain * 0.55;
    if (rDist < 55.0) loose += lumps(vRW.xz * 0.9 + 0.3, vec2(0.9), (0.01 + 0.02 * uTrackK.z) * rNear, 1.8);
    g += loose * (1.0 - 0.6 * k);
    if (uTrackK.w > 0.0) g.y += cos(r.y * 5.6 + n0.r * 9.0 + r.x * 0.7) * 0.16 * uTrackK.w * (1.0 - k) * (1.0 - smoothstep(20.0, 60.0, rDist));
    vec3 across = normalize(vAcross.xyz);
    vec3 along = normalize(cross(across, rBase));
    g *= 1.0 - smoothstep(70.0, 240.0, rDist) * 0.75;
    rN = normalize(rBase - (across * g.x - along * g.y) * ${R.road.bump.toFixed(2)});
    vec4 n1 = texture2D(uNoise, r * vec2(0.16, 0.06));
    float big = texture2D(uNoise, vRW.xz * 0.021 + 0.2).r;
    float worn = smoothstep(0.25, 0.8, k + (n1.r - 0.5) * 0.65);
    vec3 c = mix(uTrackA * (0.8 + 0.38 * n1.g), uTrackB * (0.82 + 0.34 * n1.g), worn * 0.88);
    c *= mix(0.84, 1.12, big);
    c *= 1.0 + (grit - 0.5) * 0.8 * rNear;
    float peb = smoothstep(0.58, 0.74, grit) * uTrackK.z * (0.25 + 0.75 * rNear) * (1.0 - 0.65 * worn);
    c = mix(c, uTrackC * (0.75 + 0.5 * rGrain), peb * 0.6);
    c *= 0.9 + 0.14 * smoothstep(-0.06, 0.05, h);
    diffuseColor.rgb = c * diffuseColor.rgb;
    float damp = worn * smoothstep(0.42, 0.62, big);
    roughnessFactor = mix(0.95, uTrackK.y, uTrackK.y < 0.5 ? max(worn, damp) : worn);
    rIce = uTrackK.y < 0.5 ? worn * 0.7 : 0.0;
  }`,
  tar: /* glsl */ `
  {
    vec2 r = vRoad;
    float grit = texture2D(uNoise, vRW.xz * 1.3).g;
    float wear = texture2D(uNoise, vRW.xz * 0.05).r;
    float crack = texture2D(uNoise, vRW.xz * 0.11 + 0.3).a;
    vec2 g = lumps(vRW.xz * 0.8, vec2(0.8), 0.016 * rNear, 1.5);
    rN = normalize(rBase - vec3(g.x, 0.0, g.y));
    float k = ruts(r.x);
    vec3 c = diffuseColor.rgb;
    c *= mix(0.84, 1.1, wear) * (1.0 + (grit - 0.5) * 0.55 * (0.35 + 0.65 * rNear));
    c *= 1.0 - 0.17 * k;
    c *= mix(1.0, mix(0.6, 1.0, smoothstep(0.0, 0.05, crack)), (1.0 - smoothstep(25.0, 80.0, rDist)) * smoothstep(0.45, 0.6, wear));
    diffuseColor.rgb = c;
    roughnessFactor = mix(0.86, 0.62, k * 0.6 + smoothstep(0.55, 0.75, wear) * 0.4);
  }`,
  stone: /* glsl */ `
  {
    vec3 q = vRW * 0.42;
    vec3 w = abs(rBase); w /= w.x + w.y + w.z;
    vec4 s1 = texture2D(uNoise, q.zy) * w.x + texture2D(uNoise, q.xz) * w.y + texture2D(uNoise, q.xy) * w.z;
    vec3 a = dFdx(vRW), b = dFdy(vRW);
    vec3 r1 = cross(b, rBase), r2 = cross(rBase, a);
    float det = dot(a, r1);
    vec3 g = (r1 * dFdx(s1.g) + r2 * dFdy(s1.g)) * sign(det);
    rN = normalize(abs(det) * rBase - g * 0.42 * rNear);
    float big = texture2D(uNoise, q.xy * 0.31 + q.zy * 0.23).r;
    diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.25, 0.6, 0.15))), diffuseColor.rgb, 0.88);
    diffuseColor.rgb *= (0.5 + 0.95 * s1.g) * mix(0.62, 1.0, smoothstep(0.0, 0.16, s1.a)) * (0.8 + 0.4 * big);
    diffuseColor.rgb = mix(diffuseColor.rgb, uLieC * (0.8 + 0.4 * s1.r), smoothstep(0.5, 0.85, rBase.y + (s1.g - 0.5) * 0.9) * uLie.x);
    roughnessFactor = max(0.72, roughnessFactor);
  }`,
  // Boards with words: clean, whatever the weather
  sign: /* glsl */ `
  {
    rN = rBase;
    roughnessFactor = 0.7;
  }`,
  // Walls and vaults that were built: bricks, rings of concrete, panels
  lining: /* glsl */ `
  {
    vec2 q = vLine;
    vec2 fq = texel(q);
    float px = max(fq.x, fq.y);
    vec4 n1 = texture2D(uNoise, q * vec2(0.05, 0.05));
    vec4 n2 = texture2D(uNoise, q * vec2(0.27, 0.27));
    float streak = texture2D(uNoise, vec2(q.x * 0.11, q.y * 0.03 + 0.4)).r * 0.7 + texture2D(uNoise, vec2(q.x * 0.5, q.y * 0.07)).r * 0.3;
    vec2 size = uLining < 1.5 ? vec2(0.66, 0.3) : uLining < 2.5 ? vec2(2.0, 3.6) : uLining < 3.5 ? vec2(2.4, 1.7) : vec2(4.2, 0.42);
    vec2 r = q / size;
    if (uLining < 2.5 || uLining > 3.5) r.x += 0.5 * mod(floor(r.y), 2.0);
    vec2 f = (0.5 - abs(fract(r) - 0.5)) * size;
    float gap = uLining < 1.5 ? 0.022 : uLining > 2.5 && uLining < 3.5 ? 0.014 : 0.03;
    float far = smoothstep(0.1, 0.4, px / min(size.x, size.y));
    float joint = mix(1.0 - smoothstep(gap * 0.5, gap + px, min(f.x, f.y)), 2.0 * gap * (1.0 / size.x + 1.0 / size.y), far);
    float one = mix(fract(sin(dot(floor(r), vec2(12.9898, 78.233))) * 43758.5453), 0.5, far);
    vec3 c = diffuseColor.rgb;
    c = mix(vec3(dot(c, vec3(0.3, 0.55, 0.15))), c, 0.8);
    c *= uLining < 1.5 ? 0.66 + 0.62 * one : uLining < 3.5 ? 0.94 + 0.1 * one : 0.84 + 0.26 * one;
    c *= 1.0 - (uLining < 3.5 && uLining > 2.5 ? 0.4 : 0.5) * joint;
    if (uLining > 1.5 && uLining < 2.5) c *= 1.0 - 0.45 * (1.0 - far) * (1.0 - smoothstep(0.05, 0.05 + px, length(vec2(f.x - 0.3, abs(fract(r.y) - 0.5) * size.y - 1.1))));
    // Water has run down it for years
    float dirty = uLining < 3.5 && uLining > 2.5 ? 0.22 : 1.0;
    c *= 1.0 - 0.3 * dirty * smoothstep(0.48, 0.72, streak);
    c *= 1.0 + 0.16 * dirty * (n2.r - 0.5);
    c *= 0.8 + 0.4 * n1.r;
    // Soot and damp at the foot
    float foot = smoothstep(0.35, 0.8, abs(rBase.y));
    c *= mix(0.72, 1.0, foot);
    if (uLining > 3.5) {
      c = mix(c, mix(vec3(0.5, 0.33, 0.04), vec3(0.03), step(0.5, fract((q.x + abs(q.y)) * 0.45))), (1.0 - far) * step(fract(q.x / 46.0), 0.13) * step(abs(rBase.y), 0.5) * 0.85 * smoothstep(0.3, 0.5, n2.g));
    }
    diffuseColor.rgb = c;
    vec3 ka = dFdx(vRW), kb = dFdy(vRW), k1 = cross(kb, rBase), k2 = cross(rBase, ka);
    float kd = dot(ka, k1);
    float deep = -joint * 0.02 + one * 0.008 + n2.r * 0.012;
    rN = normalize(abs(kd) * rBase - sign(kd) * (dFdx(deep) * k1 + dFdy(deep) * k2) * rNear);
    roughnessFactor = 0.9;
    // Strips of lamps along the vault
    if (uLining > 1.5 && uLining < 3.5) {
      float at = uLining < 2.5 ? 7.4 : 9.6, dash = uLining < 2.5 ? step(fract(q.x / 9.0), 0.5) : 1.0;
      float lamp = (1.0 - smoothstep(0.1, 0.1 + px, abs(abs(q.y) - at))) * dash;
      rGive = (uLining < 2.5 ? vec3(0.92, 0.97, 1.0) : vec3(0.3, 0.88, 1.0)) * lamp * 1.9;
      float glow = exp(-abs(abs(q.y) - at) * 1.1) * mix(0.55, 1.0, dash);
      rGive += c * (uLining < 2.5 ? vec3(0.85, 0.95, 1.0) : vec3(0.35, 0.85, 1.0)) * glow * 0.5;
    }
  }`,
  // White paint on asphalt: worn off where cars drive
  paint: /* glsl */ `
  {
    rN = rBase;
    float w = texture2D(uNoise, vRW.xz * 0.42).r * 0.55 + texture2D(uNoise, vRW.xz * 1.7).g * 0.45;
    if (w < 0.37) discard;
    diffuseColor.rgb *= 0.55 + 0.6 * w;
    roughnessFactor = 0.8;
  }`,
  // People: dull clothes in their own colours
  cloth: /* glsl */ `
  {
    rN = rBase;
    roughnessFactor = 0.88;
  }`,
  // Houses of a town (stage/towersVisual.ts has drawn them): panes mirror the sky
  facade: /* glsl */ `
  {
    rN = rBase;
    roughnessFactor = mix(0.92, 0.1, gGlass);
  }`,
  // Banners, huts: their own colour, a little uneven, with snow or dust where it can lie
  thing: /* glsl */ `
  {
    rN = rBase;
    float n = texture2D(uNoise, vRW.xz * 0.6 + vRW.y * 0.37).g;
    float lie = smoothstep(0.45, 0.75, rBase.y + (n - 0.5) * 0.7);
    // Low-poly snow and ice are painted in blue: here the sky does that
    float blue = smoothstep(0.02, 0.2, diffuseColor.b - diffuseColor.r) * smoothstep(0.12, 0.4, diffuseColor.b);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2))) * vec3(0.96, 1.0, 1.06), blue * 0.8 * uLie.y);
    diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))), diffuseColor.rgb, 0.86);
    diffuseColor.rgb *= 0.78 + 0.34 * texture2D(uNoise, vRW.xy * 0.45 + vRW.zy * 0.33).r;
    diffuseColor.rgb *= 1.0 + 0.34 * rNear * (texture2D(uNoise, vRW.xy * 1.3 + vRW.zy * 0.9).r - 0.5);
    lie *= uLie.x;
    diffuseColor.rgb = mix(diffuseColor.rgb, uLieC * 0.97, lie);
    roughnessFactor = mix(max(0.55, roughnessFactor), 0.88, lie);
  }`,
};

/** Light that enters the snow and comes out again: the shaded side of a lump against the sun is not dark. */
const GLOW = (kind: Surface): string => /* glsl */ `
${SHINY.has(kind) ? SHINE : ''}${kind === 'pavedWet' ? '\nreflectedLight.directSpecular *= 0.3;' : ''}${kind === 'facade' ? '\nif (gGlass > 0.0) { vec3 r = reflect(-rV, rN); r.y = abs(r.y); reflectedLight.indirectSpecular += airColor(r, uSunW) * gGlass * 0.3 * uAmbK.w; }' : ''}
{
  vec3 V = rV;
  float nl = rNL;
  float into = smoothstep(-0.55, 0.45, nl) - max(0.0, nl) * 0.55;
  float against = pow(clamp(dot(-V, uSunW) * 0.5 + 0.5, 0.0, 1.0), 5.0);
  float white = ${kind === 'sign' || kind === 'cloth' || kind === 'facade' || kind === 'paint' || kind === 'lining' || kind === 'soil' || kind === 'paved' || kind === 'pavedWet' || kind === 'track' || kind === 'tar' || kind === 'stone' ? '0.0' : kind === 'thing' || kind === 'rock' ? 'uLie.y * smoothstep(0.55, 0.8, min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)))' : '(1.0 - rIce)'};
  reflectedLight.indirectDiffuse *= 1.0 - 0.62 * rTree.x;
  reflectedLight.directDiffuse += uAmbK.z * uSunC * vec3(1.0, 0.72, 0.52) * into * (0.25 + 1.1 * against) * white * (0.18 + 0.82 * rSun) * ${R.snow.glow.toFixed(2)};
  // Single crystals that catch the sun
  ${kind === 'ice' ? `if (abs(vRW.y - uPondY) < 0.05) {
    vec4 mp = uPondVP * vec4(vRW, 1.0);
    vec2 at = mp.xy / mp.w * 0.5 + 0.5 + rN.xz * 0.045;
    float f = mix(0.3, 0.96, pow(1.0 - clamp(V.y, 0.0, 1.0), 4.0)) * rIce;
    vec3 seen = texture2D(uPond, clamp(at, 0.002, 0.998)).rgb;
    reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, seen * f, rIce);
    reflectedLight.indirectDiffuse *= 1.0 - 0.7 * f; reflectedLight.directDiffuse *= 1.0 - 0.7 * f;
  }` : ''}
  ${kind === 'land' || kind === 'road' ? `float spark = step(0.986, rGrain) * rNear * rNear * rSun * white;
  if (spark > 0.0) reflectedLight.directSpecular += uSunC * spark * pow(max(0.0, dot(normalize(uSunW + V), normalize(rN + (textureLod(uNoise, vRW.xz * 0.93, 0.0).rgb - 0.5) * 1.6))), 24.0) * ${R.snow.spark.toFixed(2)};` : ''}
}`;

/** Where the cars before you drove: it changes slowly, so once per point of the road will do. */
const LINES = /* glsl */ `rutAt = vec3((textureLod(uNoise, vec2(aRoad.y * 0.0021, 0.13), 0.0).r - 0.5) * 5.0, 3.5 + (textureLod(uNoise, vec2(aRoad.y * 0.0033, 0.61), 0.0).r - 0.5) * 6.0, -3.6 + (textureLod(uNoise, vec2(aRoad.y * 0.0027, 0.37), 0.0).r - 0.5) * 6.0);`;

/** These mirror the sky; the rest is dull. */
const SHINY: ReadonlySet<Surface> = new Set<Surface>(['road', 'ice', 'cleared', 'tar', 'track', 'pavedWet', 'facade']);

const PATCH = 'real';

/** Colours and shape of a road that is not snow. */
export interface Track {
  base: number;
  track: number;
  speck: number;
  ground: Ground;
  /** Times as light. */
  light: number;
}

/** Turns a standard material into one of the real look. `u` is shared by everything in the scene. */
export function realMaterial(m: THREE.MeshStandardMaterial, u: RealUniforms, kind: Surface, track?: Track): void {
  if (m.userData[PATCH]) return;
  m.userData[PATCH] = kind;
  if (track) m.userData['track'] = track;
  const road = kind === 'road' || kind === 'cleared' || kind === 'track' || kind === 'tar';
  const T = track && kind === 'track' ? R.tracks[track.ground] : null;
  const own: Record<string, THREE.IUniform> = track && T
    ? { uTrackA: { value: new THREE.Color(track.base).multiplyScalar(track.light) }, uTrackB: { value: new THREE.Color(track.track).multiplyScalar(track.light) }, uTrackC: { value: new THREE.Color(track.speck).multiplyScalar(track.light) }, uTrackK: { value: new THREE.Vector4(T.rut, T.dull, T.stones, T.ripple) } }
    : {};
  if (kind === 'rock' || kind === 'stone' || kind === 'lining' || kind === 'soil' || kind === 'paved' || kind === 'pavedWet') m.flatShading = false;
  if (kind === 'track') m.map = null;
  if (kind === 'sign') m.emissiveIntensity = Math.max(R.sign, m.emissiveIntensity);
  else if (kind === 'land' || kind === 'road' || kind === 'ice' || kind === 'cleared') {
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
    Object.assign(s.uniforms, u, own);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRW;${kind === 'lining' ? '\nattribute vec2 aLine; varying vec2 vLine;' : ''}${road ? '\nattribute vec2 aRoad; attribute vec4 aAcross; varying vec2 vRoad; varying vec4 vAcross; varying vec3 rutAt; uniform sampler2D uNoise;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      vec4 rw = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        rw = instanceMatrix * rw;
      #endif
      vRW = (modelMatrix * rw).xyz;${kind === 'lining' ? '\nvLine = aLine;' : ''}${road ? `\nvRoad = aRoad; vAcross = aAcross;\n${kind === 'road' || kind === 'track' ? LINES : 'rutAt = vec3((textureLod(uNoise, vec2(aRoad.y * 0.0021, 0.13), 0.0).r - 0.5) * 4.0, 3.4, -3.4);'}` : ''}`);
    s.fragmentShader = bare(s.fragmentShader)
      .replace('#include <common>', `#include <common>\n${HEAD}\n${SLOPE}\n${kind === 'lining' ? 'varying vec2 vLine; uniform float uLining;\n' : ''}${road ? ROAD_H : ''}${kind === 'track' ? '\nuniform vec3 uTrackA; uniform vec3 uTrackB; uniform vec3 uTrackC; uniform vec4 uTrackK;' : ''}`)
      .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${LIGHT_HEAD}${SHINY.has(kind) ? SHINE_HEAD : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${COMMON_N}\n${SURFACE[kind]}\n`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${kind === 'thing' || kind === 'stone' ? 'totalEmissiveRadiance *= uLampK.y;' : ''}\ntotalEmissiveRadiance += diffuseColor.rgb * lampLight() * uLampK.x + rGive;`)
      .replace('#include <lights_fragment_begin>', LIT)
      .replace('#include <lights_fragment_end>', GLOW(kind));
  };
  m.customProgramCacheKey = () => `real-${kind}-${key}`;
  m.needsUpdate = true;
}
