// Low-poly water and ice: flat facets that drift with the current, foam at the banks and over rapids, floes and
// cracks in the snow. One material for rivers, lakes, crossings and falls.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { Biome } from '../types';
import type { Fluid, Scenery } from './scenery';
import { lakeRadius, type Sea } from './land';
import { terrainHeightAt, type TerrainData } from './terrain';

const vert = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
attribute vec4 aFlow; // metres across, metres along, 0..1 toward the bank, 0..1 rapids
varying vec4 vFlow; varying float vCos;
void main() {
  vFlow = aFlow;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vCos = normalize(cameraPosition - w.xyz).y;
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const frag = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform float uTime; uniform vec3 uA; uniform vec3 uB; uniform vec3 uSky; uniform float uAlpha; uniform float uFlow; uniform float uIce; uniform float uHot; uniform float uSea; uniform vec3 uLight;
varying vec4 vFlow; varying float vCos;
float tri(vec2 p) { vec2 q = abs(fract(p) - 0.5); return q.x + q.y; }
float cell(vec2 p) { return floor(tri(p + tri(p.yx * 0.7) * 1.3) * 5.0) / 5.0; }
void main() {
  vec2 at = vFlow.xy;
  float run = uTime * uFlow * (1.0 + vFlow.w * 5.0);
  vec2 p = at * 0.16 - vec2(0.0, run);
  float a = floor(tri(p + tri(p.yx * 0.7 + uTime * 0.05)) * 5.0) / 5.0;
  float glint = step(0.86, tri(at * 0.33 + vec2(uTime * 0.12, -run * 1.7)));
  vec3 col = mix(uB, uA, a);
  col = mix(col, uSky, pow(1.0 - clamp(vCos, 0.0, 1.0), 2.0) * 0.36);
  col += glint * uSky * 0.16;
  if (uSea > 0.0) {
    // Deep and dark outside, bright over the sand; long swells that roll in
    col = mix(uB * 0.82, mix(uB, uA, 0.35 + 0.65 * a), smoothstep(0.0, 0.75, vFlow.z));
    float swell = tri(at * vec2(0.021, 0.034) + vec2(uTime * 0.02, -uTime * 0.035) + 0.6 * tri(at * 0.009));
    col += (step(0.72, swell) * 0.05 + step(0.86, swell) * 0.07) * uSky;
    col = mix(col, uSky, pow(1.0 - clamp(vCos, 0.0, 1.0), 3.0) * 0.5);
    col += step(0.93, tri(at * 0.11 + vec2(uTime * 0.09, -uTime * 0.06))) * uSky * 0.3;
  }
  // White along the banks and over rapids
  float edge = tri(at * vec2(0.35, 0.21) - vec2(0.0, run * 1.4));
  float foam = step(1.02 - 0.34 * smoothstep(0.72, 1.0, vFlow.z) - 0.55 * vFlow.w, edge * 0.62 + 0.38 * tri(at * 0.83 - vec2(0.0, run * 3.0)));
  col = mix(col, vec3(0.93, 0.96, 1.0), foam * 0.75 * (1.0 - uIce));
  if (uIce > 0.0) {
    // A frozen sheet: pale plates with cracks between them, snow blown onto it from the banks
    vec2 q = at * 0.085;
    vec2 g = floor(q + vec2(tri(q.yx * 1.3), tri(q * 1.7)) * 0.9);
    float r = fract(sin(dot(g, vec2(12.99, 78.23))) * 43758.5);
    vec3 plate = mix(vec3(0.45, 0.66, 0.9), vec3(0.74, 0.88, 1.0), r);
    float crack = step(0.955, max(tri(q * 1.31 + 0.3), tri(q.yx * 0.77 + 0.1)));
    plate = mix(plate, vec3(0.93, 0.97, 1.0), crack);
    float snow = step(1.05 - 0.75 * smoothstep(0.35, 1.0, vFlow.z), tri(at * 0.06) * 0.6 + 0.4 * tri(at * 0.17 + 0.4));
    plate = mix(plate, vec3(0.92, 0.94, 1.0), snow);
    plate = mix(plate, uSky, pow(1.0 - clamp(vCos, 0.0, 1.0), 3.0) * 0.35);
    float open = step(1.0 - uIce, 0.18 + 0.82 * r) ;
    col = mix(col, plate, open);
  }
  if (uHot > 0.0) {
    // Its own light; plates of crust drift on it, thicker at the banks
    vec3 own = mix(uB, uA, a) * (0.9 + 0.25 * sin(uTime * 1.3 + a * 9.0));
    // Cells of crust with fire between them; whole plates in some places, open lava in others
    vec2 q = at * 0.11 - vec2(0.0, run * 0.4) + 0.35 * vec2(tri(at.yx * 0.043), tri(at * 0.051 + 0.2));
    vec2 g0 = floor(q);
    float d1 = 9.0; float d2 = 9.0; float id = 0.0;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
      vec2 c = g0 + vec2(float(i), float(j));
      vec2 h = fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)))) * 43758.5);
      float e = length(c + 0.18 + 0.64 * h - q);
      if (e < d1) { d2 = d1; d1 = e; id = h.x; } else if (e < d2) d2 = e;
    }
    float seam = d2 - d1;
    float cool = 0.1 + 0.32 * tri(at * 0.012 + vec2(uTime * 0.006, 0.3)) + 0.16 * smoothstep(0.5, 1.0, vFlow.z);
    float plate = step(1.0 - smoothstep(0.0, 0.7, cool) * 1.5 - 0.12, id);
    float crust = plate * step(0.13, seam);
    own = mix(own, mix(uB * 0.1, uB * 0.26, step(seam, 0.24)), crust * step(0.9, uHot));
    col = mix(col * uLight, own, uHot);
  } else col *= uLight;
  gl_FragColor = vec4(col, uAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export const WATER: Readonly<Record<Biome, { a: number; b: number }>> = {
  forest: { a: 0x58a0c0, b: 0x2a5f8a },
  desert: { a: 0x5ab4b0, b: 0x2a7f8e },
  snow: { a: 0x3a6ac8, b: 0x1a2f78 },
  city: { a: 0x3a5a9a, b: 0x1a2452 },
  tunnel: { a: 0x2fa8b8, b: 0x103a5a },
  coast: { a: 0x2cc4c8, b: 0x0d6a9a },
  volcano: { a: 0xffb03a, b: 0xe0380c },
  savanna: { a: 0x7a9a6a, b: 0x4a6a4a },
};

/** Other things than water. `hot`: shines by itself, with a dark crust drifting on it. */
const FLUID: Readonly<Record<Exclude<Fluid, 'water'>, { a: number; b: number; hot: number }>> = {
  lava: { a: 0xffc04a, b: 0xe8380a, hot: 1 },
  slime: { a: 0x9ae04a, b: 0x2f7a3a, hot: 0.55 },
  glow: { a: 0x7afff0, b: 0x1a6ae0, hot: 0.7 },
};

export function waterMaterial(biome: Biome, time: { value: number }, alpha0: number, flow: number, ice: number, fluid: Fluid = biome === 'volcano' ? 'lava' : 'water'): THREE.ShaderMaterial {
  const F = fluid === 'water' ? { ...WATER[biome], hot: 0 } : FLUID[fluid];
  const alpha = F.hot > 0.9 ? 1 : alpha0;
  return new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    transparent: alpha < 1,
    fog: true,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uTime: time,
      uA: { value: new THREE.Color(F.a) },
      uB: { value: new THREE.Color(F.b) },
      uSky: { value: new THREE.Color(CONFIG.sky[biome].horizon) },
      uAlpha: { value: alpha },
      uFlow: { value: flow },
      uIce: { value: ice },
      uHot: { value: F.hot },
      uSea: { value: 0 },
      uLight: { value: new THREE.Color(1, 1, 1) },
    },
  });
}

/** Colour the sky mirrors, and how much light falls on it. */
export function lightWater(m: THREE.ShaderMaterial, sky: THREE.Color, light: THREE.Color): void {
  (m.uniforms['uSky']?.value as THREE.Color).copy(sky);
  (m.uniforms['uLight']?.value as THREE.Color).copy(light);
}

/** Flat sheet along x, `across` in z, with the flow attribute (the current runs along local z). */
export function waterSheet(along: number, across: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(along, across, 4, 1).rotateX(-Math.PI / 2);
  const p = g.getAttribute('position');
  const f = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) f.set([p.getX(i), p.getZ(i), Math.abs(p.getX(i)) / (along / 2), 0], i * 4);
  g.setAttribute('aFlow', new THREE.BufferAttribute(f, 4));
  return g;
}

/** The sea out to the haze: fine squares near the land (so foam can follow the shore), big ones further out. */
export function seaSheet(sea: Sea, t: TerrainData): THREE.BufferGeometry {
  const line = (from: number, to: number): number[] => {
    const out: number[] = [];
    for (const f of [2600, 1500, 850, 450, 200, 80]) out.push(from - f);
    const n = Math.ceil((to - from) / 11);
    for (let k = 0; k <= n; k++) out.push(from + ((to - from) * k) / n);
    for (const f of [80, 200, 450, 850, 1500, 2600]) out.push(to + f);
    return out;
  };
  const xs = line(t.minX, t.minX + t.ncols * t.cell);
  const zs = line(t.minZ, t.minZ + t.nrows * t.cell);
  const ground = (x: number, z: number): number => (x < t.minX || z < t.minZ || x > t.minX + t.ncols * t.cell || z > t.minZ + t.nrows * t.cell ? sea.y - 6 : terrainHeightAt(t, x, z));
  const pos: number[] = [];
  const flow: number[] = [];
  const high: boolean[] = [];
  for (const x of xs) for (const z of zs) {
    const h = ground(x, z);
    pos.push(x, sea.y, z);
    // Water runs toward the land
    flow.push(x, z, Math.max(0, Math.min(1, 1 - (sea.y - h) / 6)), 0);
    high.push(h > sea.y + 2.5);
  }
  const idx: number[] = [];
  const n = zs.length;
  for (let i = 0; i + 1 < xs.length; i++) for (let k = 0; k + 1 < n; k++) {
    const v = i * n + k;
    if (high[v] && high[v + 1] && high[v + n] && high[v + n + 1]) continue;
    idx.push(v, v + 1, v + n, v + 1, v + n + 1, v + n);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 4));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** All rivers and lakes of a stage in one geometry. */
export function openWater(s: Pick<Scenery, 'rivers' | 'lakes'>): THREE.BufferGeometry | null {
  const pos: number[] = [];
  const flow: number[] = [];
  const idx: number[] = [];
  for (const r of s.rivers) {
    const n = r.x.length;
    const base = pos.length / 3;
    let along = 0;
    for (let k = 0; k < n; k++) {
      const [x, z] = [r.x[k] ?? 0, r.z[k] ?? 0];
      const a = Math.max(0, k - 1);
      const b = Math.min(n - 1, k + 1);
      const dx = (r.x[b] ?? 0) - (r.x[a] ?? 0);
      const dz = (r.z[b] ?? 0) - (r.z[a] ?? 0);
      const l = Math.hypot(dx, dz) || 1;
      if (k > 0) along += Math.hypot(x - (r.x[k - 1] ?? 0), z - (r.z[k - 1] ?? 0));
      const w = (r.half[k] ?? 8) + 5.5;
      const fall = Math.max(0, (r.y[a] ?? 0) - (r.y[b] ?? 0)) / l;
      const fast = Math.min(1, Math.max(0, (fall - 0.03) / 0.13));
      for (const q of [-1, -0.5, 0, 0.5, 1]) {
        pos.push(x + (-dz / l) * w * q, r.y[k] ?? 0, z + (dx / l) * w * q);
        // Bank at about w - 3.5: that is where the shore cuts the sheet
        flow.push(w * q, along, Math.min(1, (Math.abs(q) * w) / (w - 3)), fast);
      }
    }
    for (let k = 0; k + 1 < n; k++) for (let q = 0; q < 4; q++) {
      const v = base + k * 5 + q;
      idx.push(v, v + 1, v + 5, v + 1, v + 6, v + 5);
    }
  }
  for (const l of s.lakes) {
    const base = pos.length / 3;
    const n = 28;
    pos.push(l.x, l.y, l.z);
    flow.push(0, 0, 0, 0);
    for (const f of [0.62, 1]) for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const r = (lakeRadius(l, a) + 5) * f;
      pos.push(l.x + Math.cos(a) * r, l.y, l.z + Math.sin(a) * r);
      flow.push(Math.cos(a) * r, Math.sin(a) * r * 0.4, f === 1 ? 1 : 0.35, 0);
    }
    for (let k = 0; k < n; k++) {
      const j = (k + 1) % n;
      idx.push(base, base + 1 + j, base + 1 + k);
      idx.push(base + 1 + k, base + 1 + j, base + 1 + n + k, base + 1 + j, base + 1 + n + j, base + 1 + n + k);
    }
  }
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 4));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}
