// One tiling noise picture that all snow, ice, cloud and rock detail of the real look is made of.
//   R: soft hills over several scales   G: lumps   B: single grains   A: cracks (0 on a crack, 1 away from it)
import * as THREE from 'three';
import { mulberry32 } from '../core/rng';

const N = 512;

/** Smooth noise that repeats after `cells`. */
function layer(out: Float32Array, cells: number, amp: number, rand: () => number, lumps: boolean): void {
  const g = new Float32Array(cells * cells);
  for (let i = 0; i < g.length; i++) g[i] = rand();
  const w = new Float32Array(N);
  const c0 = new Int32Array(N);
  for (let i = 0; i < N; i++) {
    const f = (i / N) * cells;
    c0[i] = Math.floor(f);
    const t = f - Math.floor(f);
    w[i] = t * t * t * (t * (t * 6 - 15) + 10);
  }
  for (let y = 0; y < N; y++) {
    const a = (c0[y] ?? 0) * cells;
    const b = (((c0[y] ?? 0) + 1) % cells) * cells;
    const wy = w[y] ?? 0;
    for (let x = 0; x < N; x++) {
      const p = c0[x] ?? 0;
      const q = (p + 1) % cells;
      const wx = w[x] ?? 0;
      const u = (g[a + p] ?? 0) + ((g[a + q] ?? 0) - (g[a + p] ?? 0)) * wx;
      const v = (g[b + p] ?? 0) + ((g[b + q] ?? 0) - (g[b + p] ?? 0)) * wx;
      const h = u + (v - u) * wy;
      const i = y * N + x;
      out[i] = (out[i] ?? 0) + (lumps ? 1 - Math.abs(h * 2 - 1) : h) * amp;
    }
  }
}

function spread(f: Float32Array): void {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of f) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  for (let i = 0; i < f.length; i++) f[i] = ((f[i] ?? 0) - lo) / (hi - lo || 1);
}

/** Distance to the seam between cells, tiling. */
function cracks(rand: () => number, cells: number): Float32Array {
  const px = new Float32Array(cells * cells);
  const py = new Float32Array(cells * cells);
  for (let i = 0; i < px.length; i++) {
    px[i] = rand();
    py[i] = rand();
  }
  const out = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const fx = (x / N) * cells;
    const fy = (y / N) * cells;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    let d1 = 9;
    let d2 = 9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const k = ((iy + b + cells) % cells) * cells + ((ix + a + cells) % cells);
      const d = Math.hypot(ix + a + (px[k] ?? 0) - fx, iy + b + (py[k] ?? 0) - fy);
      if (d < d1) {
        d2 = d1;
        d1 = d;
      } else if (d < d2) d2 = d;
    }
    out[y * N + x] = Math.min(1, (d2 - d1) * 2.2);
  }
  return out;
}

function tiling(d: Uint8Array): THREE.DataTexture {
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  // (two, not more: nearly every point of the ground looks here a dozen times; `uFine` in light.ts does the rest)
  t.anisotropy = 2;
  t.needsUpdate = true;
  return t;
}

/** Steepness of the hills (RG) and lumps (BA) of the noise, so that a bump costs one look-up instead of three. */
export const SLOPE_GAIN = 2.4;
let slopes: THREE.DataTexture | null = null;
let made: THREE.DataTexture | null = null;

export function realSlopes(): THREE.DataTexture {
  if (slopes) return slopes;
  const src = realNoise().image.data as Uint8Array;
  const d = new Uint8Array(N * N * 4);
  const at = (x: number, y: number, c: number): number => (src[(((y + N) % N) * N + ((x + N) % N)) * 4 + c] ?? 0) / 255;
  const put = (v: number): number => Math.max(0, Math.min(255, Math.round(128 + v * SLOPE_GAIN * 127)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (const c of [0, 1]) {
    const i = (y * N + x) * 4 + c * 2;
    d[i] = put(at(x + 2, y, c) - at(x - 2, y, c));
    d[i + 1] = put(at(x, y + 2, c) - at(x, y - 2, c));
  }
  return (slopes = tiling(d));
}

/** Made once and kept: every stage uses the same one. */
export function realNoise(): THREE.DataTexture {
  if (made) return made;
  const rand = mulberry32(0x5e0f);
  const soft = new Float32Array(N * N);
  let amp = 1;
  for (const c of [4, 8, 16, 32, 64, 128]) layer(soft, c, (amp *= 0.55), rand, false);
  const lump = new Float32Array(N * N);
  amp = 1;
  for (const c of [8, 16, 32, 64, 128]) layer(lump, c, (amp *= 0.6), rand, true);
  spread(soft);
  spread(lump);
  const crack = cracks(rand, 9);
  const d = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    d[i * 4] = Math.round((soft[i] ?? 0) * 255);
    d[i * 4 + 1] = Math.round((lump[i] ?? 0) * 255);
    d[i * 4 + 2] = Math.floor(rand() * 256);
    d[i * 4 + 3] = Math.round((crack[i] ?? 0) * 255);
  }
  made = tiling(d);
  return made;
}
