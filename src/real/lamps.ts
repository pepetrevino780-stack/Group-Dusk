// The light of street lamps, lanterns, signs and crystals in the realistic look: one picture of the map from above, worked out
// once. Ground, walls and people near a lamp all look themselves up in it, so a hundred lanterns cost one texture read.
import * as THREE from 'three';
import type { StagePhysics } from '../stage/stagePhysics';
import { terrainHeightAt } from '../stage/terrain';

const TEXEL = 1.5;
/** No light reaches further (m). */
const FAR = 26;

export interface LampMap {
  w: number;
  h: number;
  at: readonly [number, number, number, number];
  /** r, g, b and the height the light comes from, per point. */
  data: Float32Array;
}

/** `glows`: x, y, z, size, r, g, b per light. */
export function buildLamps(st: Pick<StagePhysics, 'terrain'>, glows: readonly number[], gain: number): LampMap {
  const t = st.terrain;
  const [w, h] = [Math.ceil((t.ncols * t.cell) / TEXEL), Math.ceil((t.nrows * t.cell) / TEXEL)];
  const data = new Float32Array(w * h * 4);
  const sum = new Float32Array(w * h);
  for (let i = 0; i + 6 < glows.length; i += 7) {
    const [x, y, z, size] = [glows[i] ?? 0, glows[i + 1] ?? 0, glows[i + 2] ?? 0, glows[i + 3] ?? 1];
    const [r, g, b] = [glows[i + 4] ?? 0, glows[i + 5] ?? 0, glows[i + 6] ?? 0];
    const R = Math.min(FAR, size * 4.4);
    const up = Math.max(0.8, Math.min(12, y - terrainHeightAt(t, x, z)));
    const [cx, cz, q] = [(x - t.minX) / TEXEL - 0.5, (z - t.minZ) / TEXEL - 0.5, R / TEXEL];
    for (let k = Math.max(0, Math.ceil(cz - q)); k <= Math.min(h - 1, cz + q); k++) for (let p = Math.max(0, Math.ceil(cx - q)); p <= Math.min(w - 1, cx + q); p++) {
      const d2 = ((p - cx) ** 2 + (k - cz) ** 2) * TEXEL * TEXEL;
      const edge = Math.max(0, 1 - d2 / (R * R));
      // Brightest right below, as the light of a lamp at this height falls on the ground
      const e = gain * edge * edge * (0.34 + 1.25 * (1 + d2 / (up * up + 4)) ** -1.5);
      const o = k * w + p;
      data[o * 4] = (data[o * 4] ?? 0) + r * e;
      data[o * 4 + 1] = (data[o * 4 + 1] ?? 0) + g * e;
      data[o * 4 + 2] = (data[o * 4 + 2] ?? 0) + b * e;
      const l = (r + g + b) * e;
      data[o * 4 + 3] = (data[o * 4 + 3] ?? 0) + y * l;
      sum[o] = (sum[o] ?? 0) + l;
    }
  }
  for (let o = 0; o < w * h; o++) data[o * 4 + 3] = (sum[o] ?? 0) > 1e-5 ? (data[o * 4 + 3] ?? 0) / (sum[o] ?? 1) : 0;
  // Where no lamp shines the height of the next one goes on, so that it does not fade to nothing at the rim
  for (let k = 0; k < h; k++) {
    let last = 0;
    for (let p = 0; p < w; p++) {
      const o = (k * w + p) * 4 + 3;
      if (sum[k * w + p]) last = data[o] ?? 0;
      else if (last) data[o] = last;
    }
  }
  return { w, h, at: [t.minX, t.minZ, 1 / (w * TEXEL), 1 / (h * TEXEL)], data };
}

export function lampTexture(m: LampMap): THREE.DataTexture {
  const half = new Uint16Array(m.data.length);
  for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(Math.min(6e4, m.data[i] ?? 0));
  const t = new THREE.DataTexture(half, m.w, m.h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Needs vRW. Light fades above the lamps and far below them. */
export const LAMP_HEAD = /* glsl */ `
uniform sampler2D uLamps; uniform vec4 uLampsAt;
vec3 lampLight() {
  vec2 uv = (vRW.xz - uLampsAt.xy) * uLampsAt.zw;
  if (uLampsAt.z == 0.0 || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec3(0.0);
  vec4 l = texture2D(uLamps, uv);
  float up = vRW.y - l.a;
  return l.rgb / (1.0 + up * up * (up > 0.0 ? 0.09 : 0.004));
}`;
