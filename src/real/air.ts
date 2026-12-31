// The air of a map in the realistic look: colours of sky, sun and haze, how bright and how clear it is. Worked out from what
// the map already has (its own dusk palette, its weather, how far into the night it is) and the block of its land in
// CONFIG.real.lands, so a new map needs nothing of its own. Pure.
import * as THREE from 'three';
import { CONFIG } from '../config';
import { skyOf, type SkyColors } from '../stage/scenery';
import type { StageParams } from '../stage/stages';
import type { Biome } from '../types';

const R = CONFIG.real;
export type Land = (typeof R.lands)[Biome];

export interface Air {
  /** Sky at the horizon and above it, away from the sun and toward it; straight up; the glow round the sun. */
  low: THREE.Color;
  lowSun: THREE.Color;
  mid: THREE.Color;
  midSun: THREE.Color;
  top: THREE.Color;
  glow: THREE.Color;
  /** What weather lays over it, and how much (0..1). */
  haze: THREE.Color;
  hazeK: number;
  cloudLit: THREE.Color;
  cloudShade: THREE.Color;
  /** 0 clear .. 1 closed. */
  cover: number;
  night: number;
  /** The moon instead of the sun. */
  moon: boolean;
  stars: number;
  /** Light of the sun (or moon) with its power in it, and the light from all sides. */
  sun: THREE.Color;
  ambient: number;
  exposure: number;
  near: number;
  far: number;
}

/** A colour with less colour in it. */
export function calm(c: THREE.Color, keep: number): THREE.Color {
  const l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
  return c.setRGB(l + (c.r - l) * keep, l + (c.g - l) * keep, l + (c.b - l) * keep);
}

export function landOf(b: Biome): Land {
  return R.lands[b];
}

export function airOf(p: StageParams): Air {
  const b = p.def.biome;
  const L = landOf(b);
  const W = CONFIG.weather[p.weather ?? 'clear'];
  const N = CONFIG.sky.night;
  const k = Math.max(0, Math.min(1, p.night ?? 0));
  const pal: SkyColors = { ...CONFIG.sky[b], ...(L.sky as Partial<SkyColors>), ...skyOf(p.def.id) };
  const c = (hex: number, keep: number, power: number): THREE.Color => calm(new THREE.Color(hex), keep * L.colour).multiplyScalar(power);
  const dark = 1 - N.skyDark * k;
  const lowDark = 1 - N.horizonDark * k;
  const moon = W.stars > 0;
  const lowSun = c(pal.horizon, 0.84, 1.35 * lowDark);
  const mid = c(pal.mid, 0.95, 1.6 * dark);
  const tint = new THREE.Color(W.tint).multiplyScalar(1 - 0.62 * k);
  const sunC = c(pal.sunLight, 0.55, 1);
  sunC.multiplyScalar((L.sun.power * W.sun * (1 - N.lightDark * k) * (pal.sunIntensity / CONFIG.sky[b].sunIntensity)) / Math.max(sunC.r, sunC.g, sunC.b));
  const cover = W.haze > 0 ? Math.min(1, 0.12 + W.haze * 1.2) : L.cloud;
  const grey = 0.35 + 0.65 * W.sun;
  return {
    low: c(pal.mid, 0.8, 0.75 * dark).add(c(pal.horizon, 0.62, 0.52 * lowDark)),
    lowSun,
    mid,
    midSun: mid.clone().lerp(lowSun, 0.32),
    top: c(pal.top, 1, 1.7 * dark).add(new THREE.Color(0.006, 0.009, 0.018).multiplyScalar(dark)),
    glow: moon ? new THREE.Color(0.1, 0.12, 0.2) : c(pal.sunLight, 0.95, 0.9 * W.sun * lowDark),
    haze: c(pal.fog, 0.8, 1.1).multiplyScalar(1 - N.horizonDark * k).lerp(calm(tint, 0.85).multiplyScalar(1.1), Math.min(1, W.haze * 1.1)),
    hazeK: W.haze,
    cloudLit: c(pal.horizon, 0.78, 1.15 * lowDark * grey).lerp(tint, W.haze * 0.6),
    cloudShade: c(pal.mid, 0.72, 0.85 * dark * grey).lerp(tint.clone().multiplyScalar(0.55), W.haze * 0.6),
    cover,
    night: k,
    moon,
    stars: moon ? 1 : Math.max(0, k * 1.6 - 0.6),
    sun: sunC,
    ambient: L.ambient * W.hemi * (1 - N.lightDark * k),
    // Eyes get used to the dark: the road must stay easy to read at night and in a storm
    exposure: R.exposure * L.exposure * pal.exposure * (1 + 0.22 * k + 0.2 * (1 - W.sun)),
    near: W.fog ? W.fog[0] : R.fog.near,
    far: W.fog ? W.fog[1] : L.farM * W.far,
  };
}

/** The colour of the empty sky toward `d` (unit): the same sums as in the shader below. */
export function airColor(out: THREE.Color, A: Air, d: { x: number; y: number; z: number }, sun: { x: number; y: number; z: number }): THREE.Color {
  const s = (a: number, b: number, v: number): number => {
    const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const h = Math.max(0, d.y);
  const fd = Math.hypot(d.x, d.z) || 1;
  const fs = Math.hypot(sun.x, sun.z) || 1;
  const to = Math.max(0, Math.min(1, ((d.x * sun.x + d.z * sun.z) / fd / fs) * 0.5 + 0.5));
  const a = Math.max(0, d.x * sun.x + d.y * sun.y + d.z * sun.z);
  const g = 0.35 * a ** 24 + 0.16 * a ** 5;
  const mix = (p: number, q: number, t: number): number => p + (q - p) * t;
  const [t1, t2, k] = [s(0, 0.22, h), s(0.12, 0.85, h), A.hazeK * (1 - 0.35 * s(0.1, 0.9, h))];
  const ch = (q: 'r' | 'g' | 'b'): number => mix(mix(mix(mix(A.low[q], A.lowSun[q], to ** 3), mix(A.mid[q], A.midSun[q], to * to), t1), A.top[q], t2) + A.glow[q] * g, A.haze[q], k);
  return out.setRGB(ch('r'), ch('g'), ch('b'));
}

/** Mean brightness of the whole sky with the ground under it: what the light from all sides is measured by. */
export function meanLight(A: Air, sun: THREE.Vector3, ground: THREE.Color): number {
  const c = new THREE.Color();
  const lum = (q: THREE.Color): number => q.r * 0.2126 + q.g * 0.7152 + q.b * 0.0722;
  let sum = 0;
  let w = 0;
  for (let i = 0; i < 6; i++) for (let j = 0; j < 12; j++) {
    const y = (i + 0.5) / 6;
    const r = Math.sqrt(1 - y * y);
    const a = (j / 12) * Math.PI * 2;
    // Mostly what falls on level ground
    const v = 0.35 + 0.65 * y;
    sum += lum(airColor(c, A, { x: Math.cos(a) * r, y, z: Math.sin(a) * r }, sun)) * v;
    w += v;
  }
  return (sum / w) * 0.85 + lum(ground) * 0.15;
}

export const airUniforms = (A: Air): Record<string, THREE.IUniform> => ({
  uAirLow: { value: A.low }, uAirLowSun: { value: A.lowSun }, uAirMid: { value: A.mid }, uAirMidSun: { value: A.midSun }, uAirTop: { value: A.top }, uAirGlow: { value: A.glow },
  uAirHaze: { value: new THREE.Vector4(A.haze.r, A.haze.g, A.haze.b, A.hazeK) },
});

/** The same in a shader: `airColor` with the weather over it, `bareAir` without. */
export const AIR = /* glsl */ `
uniform vec3 uAirLow; uniform vec3 uAirLowSun; uniform vec3 uAirMid; uniform vec3 uAirMidSun; uniform vec3 uAirTop; uniform vec3 uAirGlow; uniform vec4 uAirHaze;
vec3 bareAir(vec3 d, vec3 sun) {
  float h = max(d.y, 0.0);
  float to = clamp(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(sun.x, 0.0, sun.z))) * 0.5 + 0.5, 0.0, 1.0);
  vec3 c = mix(mix(uAirLow, uAirLowSun, to * to * to), mix(uAirMid, uAirMidSun, to * to), smoothstep(0.0, 0.22, h));
  c = mix(c, uAirTop, smoothstep(0.12, 0.85, h));
  float a = max(dot(d, sun), 0.0);
  return c + uAirGlow * (0.35 * pow(a, 24.0) + 0.16 * pow(a, 5.0));
}
vec3 inWeather(vec3 c, float h) { return mix(c, uAirHaze.rgb, uAirHaze.a * (1.0 - 0.35 * smoothstep(0.1, 0.9, max(h, 0.0)))); }
vec3 airColor(vec3 d, vec3 sun) { return inWeather(bareAir(d, sun), d.y); }`;

