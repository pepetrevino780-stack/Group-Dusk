// The sky of the realistic look: gradient, lit clouds, sun or moon and stars, worked out per pixel from the map's air (air.ts);
// what stands on the horizon (snow peaks, wooded hills, table mountains, volcanoes, plains, a town); and the light all of it
// throws on the world (an environment map made from it). One shader for all lands.
import * as THREE from 'three';
import { mulberry32 } from '../core/rng';
import { fbm2, smoothstep, valueNoise2 } from '../core/noise';
import type { Skyline } from '../render/backdrop';
import { AIR, airColor, calm, airUniforms, meanLight, type Air, type Land } from './air';
import { skyTerms } from './light';
import { realNoise } from './noise';

/** How much of its colour the sky keeps as light. */
const LIGHT = 0.55;

const skyVert = /* glsl */ `
varying vec3 vDir;
void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;

const skyFrag = /* glsl */ `
uniform sampler2D uNoise; uniform vec3 uSunW; uniform float uTime; uniform float uDisc; uniform vec3 uDiscC; uniform float uMoon; uniform float uStars;
uniform vec3 uCloudLit; uniform vec3 uCloudShade; uniform float uCover; uniform vec4 uPlume; uniform float uFlash; uniform float uCalm;
varying vec3 vDir;
${AIR}
float cover(vec2 p) {
  float a = texture2D(uNoise, p * 0.21).r;
  float b = texture2D(uNoise, p * vec2(0.62, 0.8) + 0.31).r;
  float c = texture2D(uNoise, p * 2.3 + 0.7).g;
  return a * 0.62 + b * 0.27 + c * 0.11;
}
void main() {
  vec3 d = normalize(vDir);
  vec3 col = bareAir(d, uSunW);
  float a = acos(clamp(dot(d, uSunW), -1.0, 1.0));
  if (uStars > 0.0 && d.y > 0.0) {
    vec3 g = d * 150.0; vec3 id = floor(g);
    vec3 h = fract(sin(vec3(dot(id, vec3(127.1, 311.7, 74.7)), dot(id, vec3(269.5, 183.3, 246.1)), dot(id, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
    float s = smoothstep(0.34, 0.0, length(fract(g) - 0.3 - 0.4 * h)) * step(0.955, h.x);
    col += vec3(0.75, 0.85, 1.0) * s * (0.5 + 1.6 * h.y * h.y) * uStars * smoothstep(0.02, 0.3, d.y);
  }
  // Sun or moon, behind the clouds
  float bare = 1.0;
  if (uCover > 0.0 && d.y > 0.0) {
    vec2 p = d.xz / (d.y + 0.16) * vec2(0.55, 0.75) + vec2(uTime * 0.0016, 0.0);
    float n = cover(p) + (uCover - 0.55) * 0.5;
    float thick = smoothstep(0.5, 0.74, n);
    // Toward the sun the cloud is thinner or thicker: which side of it is lit
    vec2 s = normalize(uSunW.xz) * 0.09;
    float lit = clamp((n - cover(p + s) - (uCover - 0.55) * 0.5) * 5.0 + 0.5, 0.0, 1.0);
    float to = pow(max(dot(d, uSunW), 0.0), 6.0);
    vec3 warm = mix(uCloudLit, uCloudLit * 1.5 + uAirGlow * 0.4, to);
    vec3 shade = mix(uCloudShade, uCloudShade * 1.4 + uCloudLit * 0.12, to);
    vec3 cloud = mix(shade, warm, lit * (1.0 - 0.35 * thick));
    float k = thick * smoothstep(0.02, 0.16, d.y) * 0.88;
    bare = 1.0 - k;
    col = mix(col, cloud, k);
    col += uAirGlow * to * 0.3 * smoothstep(0.4, 0.55, n) * (1.0 - thick);
  }
  if (uMoon > 0.5) {
    float m = smoothstep(0.03, 0.028, a);
    vec2 at = vec2(dot(d, normalize(vec3(-uSunW.z, 0.0, uSunW.x))), d.y - uSunW.y) * 9.0;
    col += (vec3(0.95, 0.98, 1.1) * (1.5 + 0.9 * texture2D(uNoise, at * 0.5 + 0.3).r) * m + vec3(0.1, 0.12, 0.2) * exp(-a * 7.0)) * uDisc * (0.25 + 0.75 * bare) * (1.0 - uAirHaze.a * 0.6);
  } else col += uDiscC * smoothstep(0.022, 0.014, a) * uDisc * bare * (1.0 - uAirHaze.a);
  // Ash over the great volcano, lit from below, bent by the wind
  if (uPlume.w > 0.0) {
    float x = atan(d.z * uPlume.x - d.x * uPlume.y, d.x * uPlume.x + d.z * uPlume.y);
    float y = d.y / max(0.05, length(d.xz)) - uPlume.z;
    if (abs(x) < 1.3 && y > -0.06 && y < 1.2) {
      float up = max(y, 0.0);
      x -= up * up * 0.9 + up * 0.18;
      vec2 q = vec2(x, y - uTime * 0.004);
      float n = texture2D(uNoise, q * 0.55).r * 0.55 + texture2D(uNoise, q * 1.7 + 0.2).g * 0.3 + texture2D(uNoise, q * 5.1).g * 0.15;
      float w = 0.035 + up * 0.42;
      float k = smoothstep(1.15, 0.35, abs(x) / w + (0.5 - n) * 1.7) * smoothstep(-0.03, 0.0, y) * smoothstep(0.95, 0.35, y) * uPlume.w;
      float side = clamp(0.5 + x / w * 0.4 * sign(uSunW.z * uPlume.x - uSunW.x * uPlume.y) + (n - 0.5) * 1.6, 0.0, 1.0);
      vec3 ash = mix(vec3(0.05, 0.04, 0.045), vec3(0.24, 0.17, 0.16), side) + vec3(1.6, 0.42, 0.08) * exp(-up * 16.0) * (0.4 + n);
      col = mix(col, ash, k * 0.94);
    }
  }
  col = inWeather(col, d.y) + vec3(0.62, 0.66, 0.95) * uFlash * (0.35 + 0.65 * smoothstep(-0.1, 0.4, d.y));
  gl_FragColor = vec4(mix(col, vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), uCalm), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const hillVert = /* glsl */ `
varying vec3 vN; varying vec3 vP;
void main() {
  vN = normal; vP = position;
  vec4 q = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position = q.xyww;
}`;
const hillFrag = /* glsl */ `
uniform sampler2D uNoise; uniform vec3 uSunW; uniform vec3 uSunC; uniform vec3 uAmb;
uniform vec3 uRockA; uniform vec3 uRockB; uniform vec3 uCoverC; uniform vec2 uFlat; uniform float uSnowM; uniform float uBands; uniform float uThick; uniform vec4 uCone; uniform float uLava; uniform float uCalm;
varying vec3 vN; varying vec3 vP;
${AIR}
void main() {
  vec3 d = normalize(vP);
  float dist = length(vP.xz);
  vec3 n = normalize(vN);
  vec2 p = vP.xz * 0.0016;
  float e = 0.006;
  // Gullies run down the slope
  float a = texture2D(uNoise, p * 1.7).g + 0.6 * texture2D(uNoise, p * 5.3).g + 0.3 * texture2D(uNoise, p * 15.0).g;
  float ax = texture2D(uNoise, (p + vec2(e, 0.0)) * 1.7).g + 0.6 * texture2D(uNoise, (p + vec2(e, 0.0)) * 5.3).g;
  float az = texture2D(uNoise, (p + vec2(0.0, e)) * 1.7).g + 0.6 * texture2D(uNoise, (p + vec2(0.0, e)) * 5.3).g;
  float a0 = texture2D(uNoise, p * 1.7).g + 0.6 * texture2D(uNoise, p * 5.3).g;
  n = normalize(n - vec3(ax - a0, 0.0, az - a0) * 1.1);
  float gentle = smoothstep(uFlat.x, uFlat.y, n.y + (a - 0.95) * 0.3);
  vec3 rock = mix(uRockA, uRockB, texture2D(uNoise, vec2(p.x + p.y, vP.y * 0.004) * 3.0).r);
  // Layers, as wide as houses are high
  if (uBands > 0.0) {
    float b = texture2D(uNoise, vec2(0.13, vP.y * 0.0021 + (a - 0.95) * 0.004)).g * 0.6 + texture2D(uNoise, vec2(0.71, vP.y * 0.0071)).g * 0.4;
    rock = mix(uRockA, uRockB, smoothstep(0.3, 0.68, b)) * (0.78 + 0.24 * a);
  }
  vec3 col = mix(rock, uCoverC * (0.55 + 0.47 * a), gentle);
  if (uSnowM > 0.0) col = mix(col, vec3(0.82, 0.86, 0.94), smoothstep(0.9, 1.25, vP.y / uSnowM + (a - 0.95) * 0.3) * smoothstep(0.25, 0.5, n.y));
  float l = max(dot(n, uSunW), 0.0);
  col *= uSunC * l * 0.42 + uAmb * (0.6 + 0.4 * n.y);
  if (uLava > 0.0) {
    vec2 q = vP.xz - uCone.xy; float r = length(q) / uCone.z;
    if (r < 1.0) {
      float an = atan(q.y, q.x);
      float bend = (texture2D(uNoise, vec2(an * 0.5, r * 0.55)).r - 0.5) * 0.34 * r;
      float vein = abs(texture2D(uNoise, vec2((an + bend) * 0.9, r * 0.21)).r - 0.5);
      float run = smoothstep(0.03 * (1.0 - r) + 0.004, 0.0, vein) * smoothstep(1.0, 0.1, r + (a - 0.95) * 0.7);
      col += (vec3(3.4, 0.75, 0.1) * run + vec3(2.6, 0.7, 0.14) * smoothstep(0.13, 0.05, r)) * uLava;
    }
  }
  // Air between: thicker toward the foot and with distance
  float air = 1.0 - exp(-dist * uThick * (1.0 + 2.2 * exp(-max(vP.y, 0.0) * 0.006)));
  col = mix(col, airColor(normalize(vec3(d.x, 0.03, d.z)), uSunW) * 0.92, clamp(air, 0.0, 1.0));
  gl_FragColor = vec4(mix(col, vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), uCalm), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const townVert = /* glsl */ `
attribute vec4 aHouse; varying vec2 vAt; varying vec4 vHouse; varying vec3 vN; varying vec3 vP;
void main() {
  vAt = uv; vHouse = aHouse; vN = normal; vP = position;
  vec4 q = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position = q.xyww;
}`;
const townFrag = /* glsl */ `
uniform vec3 uSunW; uniform vec3 uSunC; uniform vec3 uAmb; uniform float uThick; uniform float uNight; uniform float uCalm;
varying vec2 vAt; varying vec4 vHouse; varying vec3 vN; varying vec3 vP;
${AIR}
void main() {
  vec3 d = normalize(vP);
  vec3 wall = mix(vec3(0.07, 0.07, 0.12), vec3(0.2, 0.17, 0.2), vHouse.x);
  vec3 col = wall * (uSunC * max(dot(normalize(vN), uSunW), 0.0) * 0.4 + uAmb);
  // Windows, metres 3.4 apart: as many lit as it is late
  vec2 g = vAt / vec2(4.2, 3.6); vec2 id = floor(g); vec2 f = fract(g);
  vec3 h = fract(sin(vec3(dot(id + vHouse.yz * 91.0, vec2(127.1, 311.7)), dot(id + vHouse.zy * 57.0, vec2(269.5, 183.3)), vHouse.w * 41.0)) * 43758.5453);
  float pane = step(0.18, f.x) * step(f.x, 0.84) * step(0.2, f.y) * step(f.y, 0.78);
  float lit = step(0.8 - 0.36 * uNight, h.x);
  vec3 lamp = h.z < 0.7 ? vec3(1.0, 0.72, 0.38) : h.z < 0.86 ? vec3(0.45, 0.8, 1.0) : vec3(1.0, 0.42, 0.7);
  float near = 1.0 / (1.0 + fwidth(vAt.y) * 0.5);
  col = mix(col, lamp * (0.7 + 1.0 * h.y) * (0.45 + 0.75 * uNight), mix(0.16, pane, near) * mix(0.4, lit, near));
  float air = 1.0 - exp(-length(vP.xz) * uThick * (1.0 + 1.4 * exp(-max(vP.y, 0.0) * 0.01)));
  col = mix(col, airColor(normalize(vec3(d.x, 0.03, d.z)), uSunW) * 0.92, clamp(air, 0.0, 1.0));
  gl_FragColor = vec4(mix(col, vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), uCalm), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Ridges: high where two slopes meet. */
function ridge(x: number, y: number, seed: number): number {
  let sum = 0;
  let amp = 1;
  let w = 1;
  let f = 1;
  for (let o = 0; o < 6; o++) {
    const n = 1 - Math.abs(valueNoise2(x * f, y * f, seed + o * 71));
    const v = n * n * w;
    sum += v * amp;
    w = Math.min(1, v * 1.9);
    amp *= 0.52;
    f *= 2.07;
  }
  return sum / 2;
}

export interface Horizon {
  kind: Skyline;
  /** Direction of open water (radians): the land on the horizon sinks toward it. */
  sea: number | null;
  /** Water all round: far land only as a low line. */
  island: boolean;
  /** Where the one great mountain stands (radians), if there is one. */
  peakAt: number;
  /** Times as high as the snow mountains. */
  high: number;
}

/** Middle (x, z), radius and height of a land's great mountain. */
export function greatPeak(h: Horizon): readonly [number, number, number, number] | null {
  if (h.kind !== 'volcano' && h.kind !== 'peak') return null;
  const far = h.kind === 'volcano' ? 3300 : 4300;
  return [Math.cos(h.peakAt) * far, Math.sin(h.peakAt) * far, h.kind === 'volcano' ? 1750 : 2500, h.kind === 'volcano' ? 1350 : 1500];
}

/** Ring of land on the horizon (metres round the camera), farthest first so that nearer parts cover it. */
export function horizonRing(seed: number, H: Horizon): THREE.BufferGeometry {
  const around = 540;
  const rows = 34;
  const near = 1500;
  const far = 5200;
  const pos = new Float32Array((around + 1) * (rows + 1) * 3);
  const cone = greatPeak(H);
  const table = (x: number, z: number, k: number, lo: number, hi: number): number => {
    const v = valueNoise2(x * k + 31, z * k + 7, seed + 41);
    const tall = smoothstep(-0.5, 0.6, valueNoise2(x * k * 0.55, z * k * 0.55, seed + 43));
    const edge = 0.05 * valueNoise2(x * 0.006, z * 0.006, seed + 45);
    return smoothstep(0.15, 0.27, v + edge) * (lo + (hi - lo) * tall) + smoothstep(-0.05, 0.2, v) * lo * 0.45;
  };
  const h = (x: number, z: number): number => {
    const r = Math.hypot(x, z);
    const a = Math.atan2(z, x);
    // Passes between the massifs
    const mass = 0.42 + 0.58 * smoothstep(-0.35, 0.4, valueNoise2(Math.cos(a) * 2.1 + 9, Math.sin(a) * 2.1 + 4, seed + 5));
    const up = smoothstep(near, near + 1500, r);
    const fine = fbm2(x * 0.004, z * 0.004, seed + 9, 4);
    let y = H.kind === 'mesas' ? 70 + 40 * fine + table(x, z, 0.00115, 170, 640)
      : H.kind === 'plains' ? 60 + 60 * fine + 260 * ridge(x * 0.0005, z * 0.0005, seed) * mass + table(x, z, 0.0008, 60, 210) * 0.8
      : H.kind === 'peak' ? 60 + 60 * fine + 260 * ridge(x * 0.0005, z * 0.0005, seed) * mass
      : mass * (1500 * ridge(x * 0.00062, z * 0.00062, seed) + 130 * fine) * H.high;
    if (cone) {
      const c = Math.max(0, 1 - Math.hypot(x - cone[0], z - cone[1]) / cone[2]);
      // Steeper toward the top, with a bowl in it; ribs down the sides
      const side = c ** 1.55 * (1 + 0.1 * fbm2(Math.atan2(z - cone[1], x - cone[0]) * 5, c * 2, seed + 13, 3) * (1 - c));
      y = y * (1 - 0.75 * smoothstep(0, 0.4, c)) + cone[3] * (side - Math.max(0, c - 0.94) * 2.2);
    }
    if (H.sea !== null) {
      const d = Math.abs(Math.atan2(Math.sin(a - H.sea), Math.cos(a - H.sea)));
      y *= Math.min(1, Math.max(0, (d - 1.05) / 0.5));
    }
    if (H.island) y *= 0.3;
    return -60 + up * y - 40 * (1 - up);
  };
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= around; i++) {
    const r = far - (far - near) * (j / rows) ** 0.85;
    const a = (i / around) * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    pos.set([x, h(x, z), z], (j * (around + 1) + i) * 3);
  }
  const idx: number[] = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < around; i++) {
    const a = j * (around + 1) + i;
    const b = a + around + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  // One seam, and all of them up
  for (let j = 0; j <= rows; j++) {
    const a = j * (around + 1);
    const b = a + around;
    n.setXYZ(b, n.getX(a), n.getY(a), n.getZ(a));
  }
  for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}

/** The town on the horizon: only the sides of the houses that look at the middle. */
export function townRing(seed: number): THREE.BufferGeometry {
  const rand = mulberry32(seed ^ 0x70e1);
  const all = Array.from({ length: 190 }, (_, k) => {
    const a = ((k + rand()) / 190) * Math.PI * 2;
    const down = 0.5 + 0.5 * Math.cos(a - 1.1);
    return { a, r: 1300 + 900 * rand(), h: 40 + 330 * rand() ** 2 * (0.25 + 0.75 * down), w: 18 + 22 * rand(), turn: rand() * 1.57, id: [rand(), rand(), rand(), rand()] as const };
  }).sort((p, q) => q.r - p.r);
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const house: number[] = [];
  for (const b of all) {
    const [x, z] = [Math.cos(b.a) * b.r, Math.sin(b.a) * b.r];
    for (let q = 0; q < 4; q++) {
      const t = b.turn + (q * Math.PI) / 2;
      const [nx, nz] = [Math.cos(t), Math.sin(t)];
      if (nx * x + nz * z >= 0) continue;
      const at = (s: number, y: number): void => {
        pos.push(x + nx * b.w + -nz * b.w * s, y, z + nz * b.w + nx * b.w * s);
        nor.push(nx, 0, nz);
        uv.push((s * 0.5 + 0.5) * b.w * 2, y + 40);
        house.push(...b.id);
      };
      for (const [s, y] of [[-1, -40], [1, -40], [1, b.h], [-1, -40], [1, b.h], [-1, b.h]] as const) at(s, y);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aHouse', new THREE.Float32BufferAttribute(house, 4));
  return g;
}

type Layer = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

export class RealSky {
  readonly group = new THREE.Group();
  readonly sunDir = new THREE.Vector3();
  readonly air: Air;
  /** Light from all sides, as an even colour (for things that have no environment map). */
  readonly around = new THREE.Color();
  /** Times the environment map, so that every land gets the light its settings ask for, however dark its sky is painted. */
  power = 1;
  private readonly land: Land;
  private readonly layers: Layer[] = [];
  private readonly uniforms: Record<string, THREE.IUniform>;
  private env: THREE.WebGLRenderTarget | null = null;
  private readonly dust = new THREE.Color();
  /** The land as it looks from above, lit. */
  private readonly ground = new THREE.Color();

  constructor(land: Land, air: Air) {
    this.land = land;
    this.air = air;
    this.uniforms = {
      ...airUniforms(air),
      uNoise: { value: realNoise() }, uSunW: { value: this.sunDir }, uSunC: { value: air.sun }, uTime: { value: 0 }, uDisc: { value: 1 }, uMoon: { value: air.moon ? 1 : 0 }, uStars: { value: air.stars },
      uDiscC: { value: air.glow.clone().multiplyScalar(14) }, uCloudLit: { value: air.cloudLit }, uCloudShade: { value: air.cloudShade }, uCover: { value: air.cover }, uPlume: { value: new THREE.Vector4() }, uFlash: { value: 0 }, uCalm: { value: 0 },
      uAmb: { value: this.around }, uRockA: { value: new THREE.Color(land.hills.rock[0]) }, uRockB: { value: new THREE.Color(land.hills.rock[1]) }, uCoverC: { value: new THREE.Color(land.hills.cover) }, uFlat: { value: new THREE.Vector2(land.hills.flat[0], land.hills.flat[1]) },
      uSnowM: { value: land.hills.snowM }, uBands: { value: land.hills.bands }, uThick: { value: 0.312 / air.far }, uCone: { value: new THREE.Vector4(1e9, 0, 1, 1) }, uLava: { value: 0 }, uNight: { value: Math.max(air.night, air.moon ? 0.7 : 0) },
    };
    this.group.name = 'real_sky';
  }

  /** `azimuth`: where the sun stands (radians). Then everything that needs to know it is built. */
  build(azimuth: number, seed: number, H: Horizon): void {
    const el = (this.land.sun.highDeg * Math.PI) / 180;
    this.sunDir.set(Math.cos(el) * Math.cos(azimuth), Math.sin(el), Math.cos(el) * Math.sin(azimuth));
    const layer = (g: THREE.BufferGeometry, vertexShader: string, fragmentShader: string, side: THREE.Side): void => {
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader, fragmentShader, side, depthWrite: false, fog: false, uniforms: this.uniforms }));
      // Last of all solid things: only where nothing stands in front
      m.renderOrder = 8 + this.layers.length * 0.1;
      m.frustumCulled = false;
      this.layers.push(m);
      this.group.add(m);
    };
    const cone = greatPeak(H);
    const u = this.uniforms;
    if (cone) {
      (u['uCone']?.value as THREE.Vector4).set(...cone);
      if (H.kind === 'volcano') {
        if (u['uLava']) u['uLava'].value = 1;
        (u['uPlume']?.value as THREE.Vector4).set(Math.cos(H.peakAt), Math.sin(H.peakAt), (cone[3] * 0.93 - 60) / Math.hypot(cone[0], cone[1]), 1 - this.air.hazeK * 0.6);
      } else if (u['uSnowM']) u['uSnowM'].value = 900;
    }
    layer(new THREE.SphereGeometry(600, 48, 24), skyVert, skyFrag, THREE.BackSide);
    layer(horizonRing(seed, H), hillVert, hillFrag, THREE.DoubleSide);
    if (H.kind === 'city') layer(townRing(seed), townVert, townFrag, THREE.DoubleSide);
    this.ground.setHex(this.land.bounce).multiplyScalar(0.25 + 0.12 * Math.max(this.air.sun.r, this.air.sun.g));
    const ground = this.ground;
    this.power = this.air.ambient / Math.max(0.004, meanLight(this.air, this.sunDir, ground));
    const c = new THREE.Color();
    for (const y of [0.2, 0.5, 0.9]) for (let k = 0; k < 6; k++) {
      const [a, r] = [(k * Math.PI) / 3, Math.sqrt(1 - y * y)];
      this.around.add(airColor(c, this.air, { x: Math.cos(a) * r, y, z: Math.sin(a) * r }, this.sunDir));
    }
    calm(this.around.multiplyScalar(this.power / 18), LIGHT);
    // What the wheels throw up here, lit by this sky
    calm(this.dust.setHex(this.land.lie[0]), 0.8).multiplyScalar(1.15 * (0.35 + 0.65 * Math.min(1, Math.max(this.air.sun.r, this.air.sun.g) / 3.5)));
  }

  /** The colour of the air on the horizon, seen this way. */
  toward(out: THREE.Color, look: THREE.Vector3): THREE.Color {
    const l = Math.hypot(look.x, look.z) || 1;
    return airColor(out, this.air, { x: look.x / l, y: 0.03, z: look.z / l }, this.sunDir).multiplyScalar(0.92);
  }

  /** The light of all sides for the surfaces that have no environment map (light.ts). */
  terms(out: THREE.Vector3[], plain: number): void {
    skyTerms(out, this.air, this.sunDir, this.ground, LIGHT, this.power, plain);
  }

  /** What a wet road sees above it: straight up, half way, and low in front. */
  mirrored(top: THREE.Color, mid: THREE.Color, low: THREE.Color, look: THREE.Vector3): void {
    const l = Math.hypot(look.x, look.z) || 1;
    airColor(top, this.air, { x: 0, y: 1, z: 0 }, this.sunDir);
    airColor(mid, this.air, { x: (look.x / l) * 0.94, y: 0.34, z: (look.z / l) * 0.94 }, this.sunDir);
    this.toward(low, look);
  }

  /** Dust over a stretch of road (0..1): sky and horizon go into it too. Its colour. */
  blow(k: number): THREE.Color {
    const h = this.uniforms['uAirHaze']?.value as THREE.Vector4;
    const A = this.air;
    const d = this.dust;
    const t = k * 0.96;
    h.set(A.haze.r + (d.r - A.haze.r) * t, A.haze.g + (d.g - A.haze.g) * t, A.haze.b + (d.b - A.haze.b) * t, A.hazeK + (1 - A.hazeK) * t);
    return d;
  }

  set flash(k: number) {
    const f = this.uniforms['uFlash'];
    if (f) f.value = k;
  }

  /** Sky, horizon and ground as light from all sides and as what paint and ice mirror. */
  light(renderer: THREE.WebGLRenderer): THREE.Texture {
    const scene = new THREE.Scene();
    const ground = new THREE.Mesh(new THREE.CircleGeometry(900, 24).rotateX(-Math.PI / 2).translate(0, -30, 0), new THREE.MeshBasicMaterial({ color: this.ground, fog: false }));
    const parent = this.group.parent;
    const disc = this.uniforms['uDisc'];
    const less = this.uniforms['uCalm'];
    if (disc) disc.value = 0;
    // The light a coloured sky throws has less colour than the sky: a red evening, but not a red world
    if (less) less.value = 1 - LIGHT;
    scene.add(this.group, ground);
    const pmrem = new THREE.PMREMGenerator(renderer);
    this.env?.dispose();
    this.env = pmrem.fromScene(scene, 0, 1, 9000);
    pmrem.dispose();
    if (disc) disc.value = 1;
    if (less) less.value = 0;
    ground.geometry.dispose();
    ground.material.dispose();
    this.group.removeFromParent();
    parent?.add(this.group);
    return this.env.texture;
  }

  update(dt: number, camera: THREE.Vector3): void {
    this.group.position.copy(camera);
    const t = this.uniforms['uTime'];
    if (t) t.value += dt;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.env?.dispose();
    for (const m of this.layers) {
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}

