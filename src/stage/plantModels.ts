// Low-poly models of everything that grows (flora.ts). Several shapes per kind of tree; full models for near
// the camera, very simple ones for far away in the same colours. About 6-9 m tall at scale 1, roots at y = 0.
import type * as THREE from 'three';
import { Rng } from '../core/rng';
import type { PlantKind } from './flora';
import { Tris } from './shapes';

const BARK = 0x6a4430;
const PINE = { rim: 0x3f7d48, top: 0x23543c, under: 0x173427 };
const PINE_LIGHT = { rim: 0x5a9448, top: 0x2f6a3e, under: 0x1d4029 };
const PINE_BLUE = { rim: 0x3a7a62, top: 0x205048, under: 0x142f30 };
const SNOWY = { rim: 0xf2f5ff, top: 0xdfe6ff, under: 0x1f4248 };
const NEEDLE = 0x2c5a58;

/** Snow on top of every skirt, green showing below. */
function snowTier(t: Tris, rng: Rng, y0: number, y1: number, r: number, n: number): void {
  t.skirt(rng, y0 - 0.12, y1 - 0.35, r * 1.02, n, 0.13, 0x3d6f6a, NEEDLE, 0x16302f);
  t.skirt(rng, y0 + (y1 - y0) * 0.16, y1, r * 0.8, n, 0.16, SNOWY.rim, SNOWY.top, SNOWY.under);
}

function conifer(t: Tris, rng: Rng, o: { h: number; r: number; tiers: number; clear: number; n: number; c?: typeof PINE; snow?: boolean; lean?: number }): void {
  const top = o.h;
  t.limb([0, -0.3, 0], [0, o.clear + 0.9, 0], 0.3 + o.r * 0.03, 0.17, 5, BARK, 0x8a5a3c);
  const span = top - o.clear;
  for (let k = 0; k < o.tiers; k++) {
    const f = k / o.tiers;
    const y0 = o.clear + span * f * 0.94;
    const y1 = Math.min(top, y0 + (span / o.tiers) * 1.85);
    const r = o.r * (1 - f) ** 0.86 * (0.94 + rng.float() * 0.12) + 0.18;
    if (o.snow) snowTier(t, rng, y0, y1, r, o.n);
    else t.skirt(rng, y0, y1, r, o.n, 0.13, (o.c ?? PINE).rim, (o.c ?? PINE).top, (o.c ?? PINE).under);
  }
}

function broad(t: Tris, rng: Rng, bark: number, lo: number, hi: number, o: { h: number; r: number; lumps: number; slim?: boolean }): void {
  const fork = o.h * 0.42;
  t.limb([0, -0.3, 0], [0.1, fork, 0], o.slim ? 0.16 : 0.32, o.slim ? 0.12 : 0.2, 5, bark);
  for (let k = 0; k < 2; k++) {
    const a = k * 2.6 + rng.float();
    t.limb([0.1, fork * 0.86, 0], [Math.cos(a) * o.r * 0.55, fork + o.h * 0.2, Math.sin(a) * o.r * 0.55], 0.12, 0.05, 4, bark);
  }
  t.blob(rng, 0, o.h * 0.72, 0, o.r, o.h * 0.27, o.r, lo, hi, 0, 0.2);
  for (let k = 1; k < o.lumps; k++) {
    const a = k * 2.3 + rng.float() * 0.8;
    const q = o.r * (0.55 + rng.float() * 0.2);
    t.blob(rng, Math.cos(a) * q, o.h * (0.56 + 0.13 * k * (o.slim ? 0.9 : 0.45)), Math.sin(a) * q, o.r * 0.66, o.h * 0.19, o.r * 0.66, lo, hi, 0, 0.2);
  }
}

function cactus(t: Tris, h: number, arms: ReadonlyArray<readonly [number, number, number]>): void {
  const [c, d] = [0x5a9a52, 0x3f7a48];
  const col = (a: readonly [number, number, number], b: readonly [number, number, number], r: number): void => {
    t.limb(a, b, r, r * 0.92, 7, d, c);
    t.limb(b, [b[0], b[1] + r * 0.7, b[2]], r * 0.92, 0.02, 7, c, 0x8ac070);
  };
  col([0, -0.3, 0], [0, h, 0], 0.42);
  for (const [a, y, up] of arms) {
    const x = Math.cos(a);
    const z = Math.sin(a);
    t.limb([x * 0.3, y, z * 0.3], [x * 1.02, y + 0.16, z * 1.02], 0.24, 0.25, 6, d, c);
    col([x * 1.02, y, z * 1.02], [x * 1.05, y + up, z * 1.05], 0.26);
  }
}

function bare(t: Tris, rng: Rng, color: number, h: number, snow: boolean): void {
  t.limb([0, -0.3, 0], [0.15, h * 0.55, 0.05], 0.26, 0.15, 5, color);
  t.limb([0.15, h * 0.55, 0.05], [-0.1, h, 0.2], 0.15, 0.04, 4, color);
  for (let k = 0; k < 6; k++) {
    const a = k * 2.2 + rng.float();
    const y = h * (0.35 + k * 0.095);
    const l = h * (0.34 - k * 0.028);
    const e: readonly [number, number, number] = [Math.cos(a) * l, y + l * 0.62, Math.sin(a) * l];
    t.limb([0.1, y, 0.03], e, 0.09, 0.025, 3, color);
    if (snow) t.blob(rng, e[0] * 0.75, e[1] - 0.02, e[2] * 0.75, 0.42, 0.13, 0.42, 0xdfe6ff, 0xffffff);
  }
}

/** Every model, seeded by kind so it is always the same. `v`: shape variant. */
export function plantModel(kind: PlantKind): THREE.BufferGeometry {
  const rng = new Rng(kind.length * 977 + kind.charCodeAt(0) * 31 + kind.charCodeAt(kind.length - 1) * 7);
  const t = new Tris();
  switch (kind) {
    case 'pine': conifer(t, rng, { h: 7.2, r: 2.2, tiers: 4, clear: 1.5, n: 8 }); break;
    case 'pineTall': conifer(t, rng, { h: 10.2, r: 1.75, tiers: 5, clear: 2.8, n: 7, c: PINE_BLUE }); break;
    case 'pineYoung': conifer(t, rng, { h: 3.6, r: 1.35, tiers: 3, clear: 0.35, n: 7, c: PINE_LIGHT }); break;
    case 'pineWide': conifer(t, rng, { h: 6.4, r: 2.9, tiers: 4, clear: 0.9, n: 9, c: PINE_LIGHT }); break;
    case 'oak': broad(t, rng, 0x6a4a36, 0x4c7a34, 0x86a844, { h: 6.4, r: 2.4, lumps: 4 }); break;
    case 'birch': broad(t, rng, 0xe8e0d4, 0x7f9a3a, 0xc2c254, { h: 7.2, r: 1.5, lumps: 3, slim: true }); break;
    case 'maple': broad(t, rng, 0x5a3a34, 0xa04a30, 0xe0924a, { h: 6.2, r: 2.1, lumps: 4 }); break;
    case 'deadPine': bare(t, rng, 0x8a7a72, 7, false); break;
    case 'bush':
      t.blob(rng, 0, 0.55, 0, 1, 0.8, 0.95, 0x3c6a34, 0x74983e).blob(rng, 0.8, 0.4, 0.35, 0.7, 0.55, 0.7, 0x3c6a34, 0x6a9040).blob(rng, -0.6, 0.35, 0.5, 0.6, 0.5, 0.55, 0x446f34, 0x86a448);
      break;
    case 'fern':
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2 + rng.float() * 0.5;
        const l = 0.75 + rng.float() * 0.35;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        t.tri([c * 0.06 - s * 0.16, 0.42, s * 0.06 + c * 0.16], [c * l, 0.16, s * l], [c * 0.06 + s * 0.16, 0.42, s * 0.06 - c * 0.16], 0x4a8a3e, 0x9ac05a, 0x4a8a3e);
        t.tri([c * 0.06 + s * 0.16, 0.42, s * 0.06 - c * 0.16], [0, 0, 0], [c * 0.06 - s * 0.16, 0.42, s * 0.06 + c * 0.16], 0x3a7038);
      }
      break;
    case 'reeds':
      for (let k = 0; k < 8; k++) {
        const a = k * 2.4;
        const q = 0.16 + 0.05 * k;
        const x = Math.cos(a) * q;
        const z = Math.sin(a) * q;
        t.limb([x, -0.1, z], [x * 1.9, 1 + rng.float() * 0.7, z * 1.9], 0.05, 0.015, 3, 0x4f7a3a, 0xb8b860);
        if (k % 3 === 0) t.limb([x * 1.7, 0.95, z * 1.7], [x * 1.85, 1.35, z * 1.85], 0.07, 0.06, 4, 0x6a3f28);
      }
      break;
    case 'stone': t.blob(rng, 0, 0.35, 0, 1.1, 0.75, 0.9, 0x5f5868, 0x9a92a0, 0, 0.24); break;
    case 'mossStone': t.blob(rng, 0, 0.35, 0, 1.15, 0.75, 1, 0x5c5866, 0x7c9848, 0, 0.22); break;
    case 'stump':
      t.limb([0, -0.2, 0], [0, 0.62, 0], 0.55, 0.42, 7, 0x5a3a2a, 0x7a5038);
      for (let k = 0; k < 7; k++) {
        const a0 = (k / 7) * Math.PI * 2;
        const a1 = ((k + 1) / 7) * Math.PI * 2;
        t.tri([0, 0.64, 0], [Math.cos(a1) * 0.42, 0.62, Math.sin(a1) * 0.42], [Math.cos(a0) * 0.42, 0.62, Math.sin(a0) * 0.42], 0xe8c088, 0xc89a64, 0xc89a64);
      }
      break;
    case 'log':
      t.limb([-1.9, 0.3, 0], [1.9, 0.36, 0.2], 0.34, 0.27, 7, 0x5a3a2a, 0x7a5038);
      t.limb([0.4, 0.4, 0.1], [0.8, 1.1, 0.5], 0.09, 0.04, 4, 0x6a4430);
      for (let k = 0; k < 7; k++) {
        const a0 = (k / 7) * Math.PI * 2;
        const a1 = ((k + 1) / 7) * Math.PI * 2;
        t.tri([-1.92, 0.3, 0], [-1.9, 0.3 + Math.cos(a1) * 0.34, Math.sin(a1) * 0.34], [-1.9, 0.3 + Math.cos(a0) * 0.34, Math.sin(a0) * 0.34], 0xe8c088, 0xc89a64, 0xc89a64);
      }
      t.blob(rng, 0.2, 0.62, 0.05, 0.9, 0.14, 0.24, 0x5c8a3c, 0x8aac50);
      break;
    case 'flowers':
      for (let k = 0; k < 6; k++) {
        const a = k * 2.4;
        const q = 0.12 + k * 0.07;
        const [x, z, h] = [Math.cos(a) * q, Math.sin(a) * q, 0.32 + rng.float() * 0.25];
        t.tri([x - 0.03, 0, z], [x + 0.03, 0, z], [x, h, z], 0x5c8a3c, 0x5c8a3c, 0x86a848).tri([x + 0.03, 0, z], [x - 0.03, 0, z], [x, h, z], 0x5c8a3c, 0x5c8a3c, 0x86a848);
        const c = [0xffd84a, 0xff7ab0, 0xf4f0ff, 0xb080ff][k % 4] ?? 0xffd84a;
        t.tri([x - 0.09, h, z - 0.07], [x, h + 0.05, z + 0.1], [x + 0.09, h, z - 0.07], c);
      }
      break;
    case 'grass':
      for (let k = 0; k < 9; k++) {
        const a = k * 2.4;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const q = 0.05 + 0.03 * k;
        const e: readonly [number, number, number] = [c * (q + 0.24), 0.42 + 0.34 * rng.float(), s * (q + 0.24)];
        const [x, z] = [c * q, s * q];
        t.tri([x - s * 0.06, 0, z + c * 0.06], e, [x + s * 0.06, 0, z - c * 0.06], 0x4f7a34, 0xb0c45a, 0x4f7a34).tri([x + s * 0.06, 0, z - c * 0.06], e, [x - s * 0.06, 0, z + c * 0.06], 0x46702f, 0x9cb450, 0x46702f);
      }
      break;
    case 'crag':
    case 'snowCrag': {
      const snow = kind === 'snowCrag';
      for (const [x, z, w, h] of [[0, 0, 3, 7.4], [2.6, 0.8, 2.3, 4.6], [-2.5, 0.6, 2.5, 5.4], [0.8, 2.6, 2.2, 3.2], [-0.8, -2.2, 2.4, 5.8]] as const) {
        t.blob(rng, x, h * 0.42, z, w, h * 0.62, w * 0.9, snow ? 0x50567e : 0x5f5666, snow ? 0x7e84ae : 0x968a94, 0, 0.2);
        t.blob(rng, x * 1.02, h * 0.94, z, w * 0.62, h * 0.12, w * 0.56, snow ? 0xd4dcfa : 0x5f7a3e, snow ? 0xffffff : 0x86a04a, 0, 0.14);
      }
      break;
    }
    case 'mesaRock':
      for (const [x, z, w, h] of [[0, 0, 3.6, 6.4], [3.4, 1, 2.4, 3.6]] as const) {
        const bands = 5;
        const n = 9;
        const jag = Array.from({ length: n }, (_, q) => (q % 2 ? 0.84 : 1.05) * (0.92 + 0.16 * rng.float()));
        const at = (q: number, r: number, y: number): readonly [number, number, number] => {
          const a = ((q % n) / n) * Math.PI * 2;
          return [x + Math.cos(a) * r * (jag[q % n] ?? 1), y, z + Math.sin(a) * r * (jag[q % n] ?? 1)];
        };
        const C = [0xa8583e, 0xd08058, 0xb4604a, 0xe0a070, 0x9a4a3c];
        for (let b = 0; b < bands; b++) {
          const [y0, y1] = [(h * b) / bands - (b ? 0 : 1), (h * (b + 1)) / bands];
          const r = w * (1.18 - 0.09 * b) * (b % 2 ? 0.96 : 1.04);
          for (let q = 0; q < n; q++) {
            const c = C[b] ?? 0xa8583e;
            t.quad(at(q + 1, r, y0), at(q, r, y0), at(q, r * 0.95, y1), at(q + 1, r * 0.95, y1), c, c, c, c, 0.92 + 0.16 * rng.float());
            if (b === bands - 1) t.tri(at(q + 1, r * 0.95, y1), at(q, r * 0.95, y1), [x, y1 + 0.4, z], 0xe8b888);
          }
        }
      }
      break;
    case 'spire': {
      let y = -1;
      for (let b = 0; b < 6; b++) {
        const r = (1.9 - b * 0.22) * (b % 2 ? 0.76 : 1.05);
        const c = [0xa8583e, 0xe0a070, 0xb4604a, 0xd08058, 0x9a4a3c, 0xe8b080][b] ?? 0xa8583e;
        t.limb([rng.signed() * 0.1, y, 0], [rng.signed() * 0.1, y + 1.5, 0], r, r * 0.9, 7, c);
        y += 1.45;
      }
      t.blob(rng, 0, y + 0.3, 0, 1.25, 0.6, 1.15, 0x8e443a, 0xc8684a, 0, 0.14);
      break;
    }
    case 'saguaro': cactus(t, 4.4, [[0.3, 1.7, 1.5], [3.3, 2.2, 1.1]]); break;
    case 'saguaroTall': cactus(t, 5.8, [[1.2, 2.1, 2], [4.1, 2.9, 1.5], [2.7, 3.5, 0.9]]); break;
    case 'cactusRound':
      t.blob(rng, 0, 0.36, 0, 0.46, 0.46, 0.46, 0x3f7a48, 0x7ab060, 0, 0.06).blob(rng, 0.62, 0.24, 0.2, 0.32, 0.32, 0.32, 0x3f7a48, 0x7ab060, 0, 0.06).blob(rng, 0.1, 0.84, 0.05, 0.13, 0.1, 0.13, 0xff5a8a, 0xffa0b8);
      break;
    case 'pear':
      for (const [x, y, z, r, yaw] of [[0, 0.42, 0, 0.42, 0.2], [0.42, 0.85, 0.08, 0.34, 0.9], [-0.36, 0.9, -0.05, 0.36, -0.5], [0.12, 1.32, 0.02, 0.3, 0.3], [-0.6, 1.35, -0.1, 0.24, 1.1]] as const) {
        const n = 7;
        const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
        const at = (k: number, w: number): readonly [number, number, number] => {
          const a = (k / n) * Math.PI * 2;
          return [x + c * Math.cos(a) * r + s * w, y + Math.sin(a) * r * 1.15, z - s * Math.cos(a) * r + c * w];
        };
        for (let k = 0; k < n; k++) for (const w of [-1, 1]) {
          const m: readonly [number, number, number] = [x + s * w * 0.1, y, z + c * w * 0.1];
          if (w > 0) t.tri(m, at(k, 0), at(k + 1, 0), 0x5a9a52, 0x8ac070, 0x8ac070);
          else t.tri(m, at(k + 1, 0), at(k, 0), 0x4a8a4a, 0x7ab060, 0x7ab060);
        }
        if (y > 0.8) t.blob(rng, x, y + r * 1.15, z, 0.09, 0.09, 0.09, 0xff6a5a, 0xffa05a);
      }
      break;
    case 'agave':
      for (let k = 0; k < 9; k++) {
        const a = k * 2.4;
        const l = 0.95 - k * 0.05;
        const up = 0.35 + k * 0.1;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const e: readonly [number, number, number] = [c * l, up, s * l];
        t.tri([-s * 0.13, 0.05, c * 0.13], e, [s * 0.13, 0.05, -c * 0.13], 0x5f9a7a, 0xb0d090, 0x5f9a7a).tri([s * 0.13, 0.05, -c * 0.13], e, [-s * 0.13, 0.05, c * 0.13], 0x487a64, 0x90b880, 0x487a64);
      }
      break;
    case 'scrub':
      for (let k = 0; k < 8; k++) {
        const a = k * 2.4;
        t.limb([0, 0, 0], [Math.cos(a) * 0.7, 0.55 + 0.35 * rng.float(), Math.sin(a) * 0.7], 0.05, 0.02, 3, 0x7a5238);
      }
      t.blob(rng, 0.1, 0.68, 0, 0.72, 0.34, 0.7, 0x7a7a3e, 0xb09a50, 0, 0.3);
      break;
    case 'deadTree': bare(t, rng, 0x9a7258, 5, false); break;
    case 'sandstone': t.blob(rng, 0, 0.45, 0, 1.25, 0.95, 1.05, 0x8a3f30, 0xd0714a, 0, 0.24); break;
    case 'slab': {
      for (const [y, w, c] of [[0.3, 1.35, 0x9a4632], [0.82, 1.1, 0xc8683f], [1.24, 1.22, 0x8a3c30], [1.62, 0.9, 0xdc8450]] as const) t.blob(rng, rng.signed() * 0.14, y, rng.signed() * 0.14, w, 0.32, w * 0.8, c, c, 0, 0.14);
      break;
    }
    case 'dryGrass':
      for (let k = 0; k < 8; k++) {
        const a = k * 2.4;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const e: readonly [number, number, number] = [c * (0.24 + k * 0.03), 0.55 + 0.25 * rng.float(), s * (0.24 + k * 0.03)];
        t.tri([c * 0.05 - s * 0.05, 0, s * 0.05 + c * 0.05], e, [c * 0.05 + s * 0.05, 0, s * 0.05 - c * 0.05], 0xb08a48, 0xf0d890, 0xb08a48).tri([c * 0.05 + s * 0.05, 0, s * 0.05 - c * 0.05], e, [c * 0.05 - s * 0.05, 0, s * 0.05 + c * 0.05], 0xa07a40, 0xe0c880, 0xa07a40);
      }
      break;
    case 'palm': {
      let q: readonly [number, number, number] = [0, -0.3, 0];
      for (let k = 1; k <= 5; k++) {
        const e: readonly [number, number, number] = [0.035 * k * k, k * 1.25, 0.012 * k * k];
        t.limb(q, e, 0.27 - k * 0.022, 0.22 - k * 0.022, 6, 0x8a5e40, 0xa87a50);
        q = e;
      }
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const m: readonly [number, number, number] = [q[0] + c * 1.3, q[1] + 0.55, q[2] + s * 1.3];
        const e: readonly [number, number, number] = [q[0] + c * 2.6, q[1] - 0.5 - 0.3 * rng.float(), q[2] + s * 2.6];
        for (const w of [-1, 1]) {
          const o: readonly [number, number, number] = [m[0] - s * w * 0.5, m[1] - 0.32, m[2] + c * w * 0.5];
          if (w > 0) t.tri(q, o, m, 0x4a8a4a, 0x5fa050, 0x9acb6a).tri(m, o, e, 0x9acb6a, 0x5fa050, 0x7ab058);
          else t.tri(q, m, o, 0x4a8a4a, 0x9acb6a, 0x5fa050).tri(m, e, o, 0x9acb6a, 0x7ab058, 0x5fa050);
        }
      }
      t.blob(rng, q[0], q[1] - 0.2, q[2], 0.34, 0.3, 0.34, 0xb06a30, 0xe09a48);
      break;
    }
    case 'snowPine': conifer(t, rng, { h: 7.2, r: 2.2, tiers: 4, clear: 1.4, n: 8, snow: true }); break;
    case 'snowPineTall': conifer(t, rng, { h: 10, r: 1.8, tiers: 5, clear: 2.4, n: 7, snow: true }); break;
    case 'snowPineYoung': conifer(t, rng, { h: 3.6, r: 1.4, tiers: 3, clear: 0.3, n: 7, snow: true }); break;
    case 'snowPineWide': conifer(t, rng, { h: 6.2, r: 2.8, tiers: 4, clear: 0.8, n: 9, snow: true }); break;
    case 'snowBirch': bare(t, rng, 0xb8aeb8, 6.6, true); break;
    case 'snowBush':
      for (let k = 0; k < 6; k++) t.limb([0, 0, 0], [Math.cos(k * 2.4) * 0.75, 0.75, Math.sin(k * 2.4) * 0.75], 0.05, 0.02, 3, 0x6a5560);
      t.blob(rng, 0, 0.62, 0, 0.85, 0.42, 0.8, 0xb8c4ec, 0xffffff, 0, 0.2);
      break;
    case 'snowStone': t.blob(rng, 0, 0.35, 0, 1.15, 0.8, 0.95, 0x565c80, 0x868cb0, 0, 0.24).blob(rng, 0.05, 0.92, 0, 0.88, 0.3, 0.74, 0xd4dcfa, 0xffffff, 0, 0.12); break;
    case 'drift': t.blob(rng, 0, 0.05, 0, 2.1, 0.62, 1.2, 0xc4cdf2, 0xffffff, 0, 0.14).blob(rng, 1.4, 0, 0.4, 1.2, 0.4, 0.8, 0xc4cdf2, 0xffffff, 0, 0.14); break;
    case 'iceRock':
      for (const [x, z, h, r] of [[0, 0, 1.7, 0.42], [0.5, 0.2, 1.1, 0.32], [-0.42, 0.25, 1.25, 0.34], [0.1, -0.45, 0.85, 0.3]] as const) t.limb([x, -0.2, z], [x * 1.25, h * 0.72, z * 1.25], r, r * 0.8, 5, 0x5f9ad8, 0xa4d8f8).limb([x * 1.25, h * 0.72, z * 1.25], [x * 1.5, h, z * 1.5], r * 0.8, 0.03, 5, 0xa4d8f8, 0xf0fbff);
      break;
  }
  return t.geometry();
}

/** Simple shapes for trees far from the camera. */
export type FarShape = 'rock' | 'rockSnow' | 'rockBand' | 'cactus' | 'cone' | 'coneSnow' | 'ball' | 'post' | 'lump' | 'lumpSnow';

export const FAR_OF: Readonly<Partial<Record<PlantKind, readonly [FarShape, number, number, number]>>> = {
  // shape, height, half width, colour (multiplied in)
  pine: ['cone', 7.2, 2.1, 0x376f45], pineTall: ['cone', 10.2, 1.7, 0x306a56], pineYoung: ['cone', 3.6, 1.3, 0x4a8444], pineWide: ['cone', 6.4, 2.7, 0x4a8444],
  oak: ['ball', 6.6, 2.6, 0x6d9440], birch: ['ball', 7.4, 1.6, 0xa4ae4a], maple: ['ball', 6.4, 2.3, 0xc8703c], deadPine: ['post', 6, 0.3, 0x8a7a72], crag: ['rock', 7.4, 5, 0x8a7e8a], mesaRock: ['rockBand', 6.6, 5, 0xffffff], spire: ['rockBand', 8.2, 1.8, 0xffffff], snowCrag: ['rockSnow', 7.4, 5, 0xffffff],
  saguaro: ['cactus', 4.6, 1.2, 0x4f8c4e], saguaroTall: ['cactus', 6, 1.2, 0x4f8c4e], deadTree: ['post', 4.4, 0.25, 0x9a7258], sandstone: ['lump', 1.3, 1.2, 0xb05a3e], palm: ['ball', 6.6, 1.7, 0x6aa454],
  snowPine: ['coneSnow', 7.2, 2.1, 0xffffff], snowPineTall: ['coneSnow', 10, 1.7, 0xffffff], snowPineYoung: ['coneSnow', 3.6, 1.3, 0xffffff], snowPineWide: ['coneSnow', 6.2, 2.6, 0xffffff], snowBirch: ['post', 6, 0.35, 0xc8c0cc], snowStone: ['lumpSnow', 1.2, 1.1, 0xffffff],
};

/** Unit models: 1 high, 1 in half width. */
export function farModel(shape: FarShape): THREE.BufferGeometry {
  const rng = new Rng(shape.length * 131 + 7);
  const t = new Tris();
  const w = 0xffffff;
  const c = (y0: number, y1: number, r: number, rim: number, top: number): void => {
    const n = 5;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + y0 * 5;
      const b = ((k + 1) / n) * Math.PI * 2 + y0 * 5;
      t.tri([Math.cos(b) * r, y0, Math.sin(b) * r], [Math.cos(a) * r, y0, Math.sin(a) * r], [0, y1, 0], rim, rim, top, 0.9 + 0.2 * rng.float());
    }
  };
  switch (shape) {
    case 'cone': c(0.16, 0.72, 1, w, 0x9a9a9a); c(0.46, 1, 0.62, w, 0xb0b0b0); break;
    case 'coneSnow': c(0.14, 0.7, 1, 0x5c8a84, 0xdfe6ff); c(0.42, 1, 0.68, 0xeef2ff, 0xffffff); break;
    case 'ball':
      t.limb([0, 0, 0], [0, 0.5, 0], 0.09, 0.07, 3, 0x8a7a6a);
      t.blob(rng, 0, 0.68, 0, 1, 0.32, 1, 0xa8a8a8, w, 0, 0.1);
      break;
    case 'cactus': t.limb([0, 0, 0], [0, 1, 0], 0.36, 0.3, 5, 0xc0c0c0, w).limb([0.2, 0.42, 0], [0.86, 0.46, 0], 0.2, 0.2, 4, 0xb0b0b0).limb([0.86, 0.42, 0], [0.88, 0.76, 0], 0.22, 0.18, 4, 0xd0d0d0, w).limb([-0.2, 0.52, 0], [-0.84, 0.56, 0], 0.2, 0.2, 4, 0xb0b0b0).limb([-0.84, 0.52, 0], [-0.86, 0.78, 0], 0.2, 0.16, 4, 0xd0d0d0, w); break;
    case 'post': t.limb([0, 0, 0], [0, 1, 0], 1, 0.7, 5, 0xc0c0c0, w); break;
    case 'rock': t.blob(rng, 0, 0.4, 0, 0.62, 0.6, 0.58, 0xa0a0a0, w, 0, 0.16).blob(rng, 0.5, 0.25, 0.1, 0.42, 0.4, 0.4, 0xa0a0a0, w, 0, 0.16); break;
    case 'rockSnow': t.blob(rng, 0, 0.38, 0, 0.62, 0.56, 0.58, 0x5c628c, 0xf0f4ff, 0, 0.16).blob(rng, 0.5, 0.24, 0.1, 0.42, 0.38, 0.4, 0x5c628c, 0xe8eeff, 0, 0.16); break;
    case 'rockBand': for (const [y, r, c] of [[0, 0.95, 0xa8583e], [0.33, 0.82, 0xd88a5e], [0.66, 0.72, 0xa8543e]] as const) t.limb([0, y - (y ? 0 : 0.15), 0], [0, y + 0.34, 0], r, r * 0.92, 7, c); t.blob(rng, 0, 1, 0, 0.64, 0.05, 0.62, 0xe8b888, 0xe8b888, 0, 0.05); break;
    case 'lump': t.blob(rng, 0, 0.35, 0, 1, 0.65, 0.9, 0xa0a0a0, w, 0, 0.18); break;
    case 'lumpSnow': t.blob(rng, 0, 0.35, 0, 1, 0.65, 0.9, 0x6a70a0, 0xf0f4ff, 0, 0.18); break;
  }
  return t.geometry();
}
