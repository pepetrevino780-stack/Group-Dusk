// What grows where. Trees, bushes and stones follow the ground: birches and willows by the water, dense
// woods and clearings, bare rock on the steep. Pure, seeded; floraVisual.ts draws it. Only the trees next to the
// road (decoration.ts) can be touched by a car; everything placed here stands past the limit or is soft.
import { CONFIG } from '../config';
import { fbm2, smoothstep, valueNoise2 } from '../core/noise';
import { Rng } from '../core/rng';
import type { Biome } from '../types';
import type { OuterLand } from './land';
import { inLake, type Scenery } from './scenery';
import type { StageData } from './stageGen';
import { hIndex, terrainHeightAt, type TerrainData } from './terrain';

export type PlantKind =
  | 'pine' | 'pineTall' | 'pineYoung' | 'pineWide' | 'oak' | 'birch' | 'maple' | 'deadPine' | 'bush' | 'fern' | 'reeds' | 'stone' | 'mossStone' | 'stump' | 'log' | 'flowers' | 'grass' | 'crag'
  | 'saguaro' | 'saguaroTall' | 'cactusRound' | 'pear' | 'agave' | 'scrub' | 'deadTree' | 'sandstone' | 'slab' | 'dryGrass' | 'palm' | 'mesaRock' | 'spire'
  | 'snowPine' | 'snowPineTall' | 'snowPineYoung' | 'snowPineWide' | 'snowBirch' | 'snowBush' | 'snowStone' | 'drift' | 'iceRock' | 'snowCrag';

/** Tall kinds per land; index = TreeSet.kind. The first ones may stand beside the road (they have trunks). */
export const TALL: Readonly<Record<Biome, readonly PlantKind[]>> = {
  forest: ['pine', 'pineTall', 'pineYoung', 'pineWide', 'oak', 'birch', 'maple', 'deadPine', 'crag'],
  desert: ['saguaro', 'saguaroTall', 'deadTree', 'sandstone', 'palm', 'mesaRock', 'spire'],
  snow: ['snowPine', 'snowPineTall', 'snowPineYoung', 'snowPineWide', 'snowBirch', 'snowStone', 'snowCrag'],
};

export const LOW: Readonly<Record<Biome, readonly PlantKind[]>> = {
  forest: ['bush', 'fern', 'reeds', 'stone', 'mossStone', 'stump', 'log', 'flowers', 'grass'],
  desert: ['cactusRound', 'pear', 'agave', 'scrub', 'sandstone', 'slab', 'dryGrass', 'deadTree'],
  snow: ['snowBush', 'snowStone', 'drift', 'iceRock', 'stump', 'log'],
};

/** Steepness (rise per metre) of the fine ground at a point. */
export function slopeAt(t: TerrainData, x: number, z: number): number {
  const d = t.cell;
  const gx = (terrainHeightAt(t, x + d, z) - terrainHeightAt(t, x - d, z)) / (2 * d);
  const gz = (terrainHeightAt(t, x, z + d) - terrainHeightAt(t, x, z - d)) / (2 * d);
  return Math.hypot(gx, gz);
}

export function wetAt(t: TerrainData, x: number, z: number): number {
  const c = Math.max(0, Math.min(t.ncols, Math.round((x - t.minX) / t.cell)));
  const r = Math.max(0, Math.min(t.nrows, Math.round((z - t.minZ) / t.cell)));
  return t.wet[hIndex(t, r, c)] ?? 0;
}

const pick = (rng: number, table: ReadonlyArray<readonly [number, number]>): number => {
  let sum = 0;
  for (const [, w] of table) sum += w;
  let q = rng * sum;
  for (const [k, w] of table) {
    q -= w;
    if (q <= 0) return k;
  }
  return table[0]?.[0] ?? 0;
};

/** Which tree stands here (index into TALL): stands of one kind, mixed at their borders. */
export function treeKindAt(biome: Biome, leaf: number, seed: number, x: number, z: number, slope: number, wet: number, near: boolean, rand: number): number {
  const stand = 0.5 + 0.5 * fbm2(x / 95, z / 95, seed + 201, 2, 0.5);
  const other = 0.5 + 0.5 * valueNoise2(x / 42, z / 42, seed + 203);
  if (biome === 'forest') {
    const broad = smoothstep(0.62 - leaf * 0.5, 0.78 - leaf * 0.5, stand + wet * 0.4 - slope * 0.35);
    return pick(rand, [[0, (1 - broad) * 3], [1, (1 - broad) * (other > 0.5 ? 3.2 : 0.6)], [2, 0.7 + (1 - broad) * 0.8], [3, (1 - broad) * (other < 0.5 ? 2 : 0.3)], [4, broad * (other < 0.55 ? 3 : 0.6)], [5, broad * (other > 0.5 ? 2.6 : 0.4) + wet * 2], [6, broad * (stand > 0.66 ? 2.2 : 0.5)], [7, near ? 0.08 : 0.2]]);
  }
  if (biome === 'desert') return pick(rand, wet > 0.25 ? [[4, 5], [0, 0.4], [2, 0.5]] : [[0, 3], [1, other > 0.45 ? 2.6 : 0.5], [2, stand > 0.55 ? 1.3 : 0.4], [3, near ? 0.9 : 1.6]]);
  const birch = smoothstep(0.55, 0.72, other) * (slope < 0.35 ? 1 : 0.2);
  return pick(rand, [[0, 3], [1, stand > 0.5 ? 3 : 0.7], [2, 1.5], [3, stand < 0.5 ? 2 : 0.5], [4, birch * 1.8], [5, near ? 0.35 : 0.8]]);
}

/** How thick the woods are at a point: 0 clearing .. 1 dense. */
export function woodsAt(biome: Biome, meadow: number, seed: number, x: number, z: number, slope: number): number {
  if (biome === 'desert') return 0.35 + 0.65 * smoothstep(-0.1, 0.4, fbm2(x / 70, z / 70, seed + 211, 2, 0.5));
  const n = 0.5 + 0.5 * fbm2(x / 78, z / 78, seed + 211, 3, 0.55);
  const w = smoothstep(meadow * 0.72 + 0.02, meadow * 0.72 + 0.24, n);
  return w * (1 - 0.92 * smoothstep(0.75, 1.15, slope));
}

export interface Plants {
  count: number;
  pos: Float32Array;
  scale: Float32Array;
  yaw: Float32Array;
  /** Index into LOW[biome] (understory) or TALL[biome] (far woods). */
  kind: Uint8Array;
  tint: Float32Array;
  keep: Float32Array;
}

class Build {
  private readonly p: number[] = [];
  private readonly s: number[] = [];
  private readonly k: number[] = [];
  private readonly r: Rng;
  constructor(r: Rng) {
    this.r = r;
  }
  get count(): number {
    return this.k.length;
  }
  add(x: number, y: number, z: number, scale: number, kind: number): void {
    this.p.push(x, y, z);
    this.s.push(scale);
    this.k.push(kind);
  }
  done(): Plants {
    const n = this.k.length;
    const yaw = new Float32Array(n);
    const tint = new Float32Array(n);
    const keep = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      yaw[i] = this.r.float() * Math.PI * 2;
      tint[i] = this.r.float();
      keep[i] = this.r.float();
    }
    return { count: n, pos: Float32Array.from(this.p), scale: Float32Array.from(this.s), yaw, kind: Uint8Array.from(this.k), tint, keep };
  }
}

const F = CONFIG.flora;

/** Bushes, ferns, stones, logs: in clumps, soft ones up to the road, hard ones only past the limit. */
export function placeLow(t: TerrainData, d: StageData, scenery: Scenery, blocked: (x: number, z: number) => boolean, clearOf: (x: number, z: number, m: number) => boolean): Plants {
  const biome = d.params.def.biome;
  const seed = d.params.def.seed;
  const rng = new Rng((seed ^ 0x10a7) >>> 0);
  const out = new Build(rng);
  const kinds = LOW[biome];
  const at = (k: PlantKind): number => kinds.indexOf(k);
  const hard = new Set<PlantKind>(['stone', 'mossStone', 'stump', 'log', 'sandstone', 'slab', 'deadTree', 'snowStone', 'iceRock']);
  const limit = CONFIG.boundary.resetM + 1.6;
  const put = (x: number, z: number, kind: PlantKind, scale: number): void => {
    const c = Math.round((x - t.minX) / t.cell);
    const r = Math.round((z - t.minZ) / t.cell);
    if (c < 1 || r < 1 || c >= t.ncols || r >= t.nrows) return;
    const e = t.edge[hIndex(t, r, c)] ?? 0;
    if (e < (hard.has(kind) ? limit + t.cell * 0.7 + scale : F.softFromM) + t.cell * 0.5) return;
    if (blocked(x, z)) return;
    out.add(x, terrainHeightAt(t, x, z) - 0.06, z, scale, at(kind));
  };
  // Clumps along the road, thicker near it: that is what the camera sees
  for (let i = 4; i < d.count - 4; i += F.everySamples) {
    for (const side of [-1, 1]) {
      const n = rng.int(F.clumps[0], F.clumps[1]);
      for (let q = 0; q < n; q++) {
        const off = side * ((d.width[i] ?? 8) / 2 + F.softFromM + rng.float() ** 1.7 * F.reachM);
        const k = i * 3;
        const x = (d.pos[k] ?? 0) + (d.right[k] ?? 0) * off + rng.signed() * 4;
        const z = (d.pos[k + 2] ?? 0) + (d.right[k + 2] ?? 0) * off + rng.signed() * 4;
        const slope = slopeAt(t, x, z);
        const wet = wetAt(t, x, z);
        const woods = woodsAt(biome, scenery.scene.meadow ?? 0.3, seed, x, z, slope);
        const patch = 0.5 + 0.5 * valueNoise2(x / 23, z / 23, seed + 221);
        const roll = rng.float();
        const some = (kind: PlantKind, many: number, spread: number, lo: number, hi: number): void => {
          for (let m = 0; m < many; m++) {
            const a = rng.float() * Math.PI * 2;
            const rr = Math.sqrt(rng.float()) * spread;
            put(x + Math.cos(a) * rr, z + Math.sin(a) * rr, kind, rng.range(lo, hi));
          }
        };
        if (biome === 'forest') {
          if (slope > 0.5) some(roll < 0.6 ? 'stone' : 'mossStone', rng.int(1, 3), 4, 0.6, 2.2);
          else if (wet > 0.35) some(roll < 0.6 ? 'reeds' : roll < 0.8 ? 'mossStone' : 'bush', rng.int(3, 6), 3, 0.7, 1.4);
          else if (woods > 0.5) {
            if (roll < 0.42) some('fern', rng.int(3, 7), 2.8, 0.7, 1.5);
            else if (roll < 0.7) some('bush', rng.int(1, 3), 2.4, 0.6, 1.3);
            else if (roll < 0.8) some('stump', 1, 1, 0.7, 1.2);
            else if (roll < 0.88) some('log', 1, 1, 0.8, 1.4);
            else some('mossStone', rng.int(1, 4), 3, 0.4, 1.5);
          } else if (roll < 0.5) some('flowers', rng.int(4, 9), 3.6, 0.7, 1.3);
          else if (roll < 0.8) some('bush', rng.int(2, 4), 3, 0.6, 1.5);
          else some('stone', rng.int(1, 3), 2.4, 0.4, 1.2);
        } else if (biome === 'desert') {
          if (slope > 0.45) some(roll < 0.6 ? 'slab' : 'sandstone', rng.int(1, 4), 4, 0.6, 2.4);
          else if (wet > 0.3) some(roll < 0.5 ? 'agave' : 'dryGrass', rng.int(3, 6), 3, 0.8, 1.6);
          else if (patch > 0.6) {
            if (roll < 0.3) some('pear', rng.int(2, 4), 2.4, 0.7, 1.4);
            else if (roll < 0.5) some('cactusRound', rng.int(2, 5), 2.2, 0.6, 1.3);
            else if (roll < 0.72) some('agave', rng.int(2, 4), 2.6, 0.7, 1.4);
            else some('dryGrass', rng.int(4, 8), 3, 0.7, 1.4);
          } else if (roll < 0.36) some('scrub', rng.int(1, 4), 4, 0.6, 1.4);
          else if (roll < 0.62) some('dryGrass', rng.int(2, 6), 3, 0.6, 1.2);
          else if (roll < 0.86) some('sandstone', rng.int(2, 5), 3, 0.25, 1.3);
          else some('deadTree', 1, 1, 0.5, 0.9);
        } else {
          if (slope > 0.5) some('snowStone', rng.int(1, 3), 4, 0.8, 2.4);
          else if (wet > 0.35) some('iceRock', rng.int(1, 3), 3, 0.6, 1.4);
          else if (roll < 0.4) some('drift', rng.int(1, 3), 4, 0.8, 1.9);
          else if (roll < 0.64) some('snowBush', rng.int(2, 4), 2.8, 0.6, 1.3);
          else if (roll < 0.86) some('snowStone', rng.int(1, 4), 3, 0.35, 1.4);
          else some(roll < 0.93 ? 'stump' : 'log', 1, 1, 0.7, 1.2);
        }
      }
    }
  }
  // The strip between road and tape: grass, small flowers, low scrub. All soft, all low
  const near = F.near;
  for (let i = 3; i < d.count - 3; i += near.everySamples) for (const side of [-1, 1]) {
    const off = side * ((d.width[i] ?? 8) / 2 + rng.range(near.fromM, near.toM));
    const k = i * 3;
    const x = (d.pos[k] ?? 0) + (d.right[k] ?? 0) * off + rng.signed();
    const z = (d.pos[k + 2] ?? 0) + (d.right[k + 2] ?? 0) * off + rng.signed();
    const roll = rng.float();
    const patch = 0.5 + 0.5 * valueNoise2(x / 17, z / 17, seed + 231);
    if (roll > near.share[biome] * (0.35 + patch)) continue;
    if (!clearOf(x, z, near.fromM - 0.3) || blocked(x, z)) continue;
    const kind: PlantKind = biome === 'forest' ? (roll < 0.12 ? 'flowers' : roll < 0.17 ? 'bush' : roll < 0.24 ? 'fern' : 'grass') : biome === 'desert' ? (roll < 0.09 ? 'scrub' : 'dryGrass') : roll < 0.1 ? 'snowBush' : 'drift';
    const s = kind === 'drift' ? rng.range(0.3, 0.62) : kind === 'bush' || kind === 'snowBush' || kind === 'scrub' ? rng.range(0.4, 0.75) : rng.range(0.7, 1.35);
    for (let m = kind === 'grass' || kind === 'dryGrass' || kind === 'flowers' ? rng.int(1, 3) : 1; m > 0; m--) {
      const [px, pz] = [x + rng.signed() * 0.7 * (m - 1), z + rng.signed() * 0.7 * (m - 1)];
      out.add(px, terrainHeightAt(t, px, pz) - 0.05, pz, s, at(kind));
    }
  }
  return out.done();
}

/** Woods on the hills beyond the trees beside the road, out to where the haze takes them. */
export function placeFar(t: TerrainData, d: StageData, scenery: Scenery, blocked: (x: number, z: number) => boolean): Plants {
  const biome = d.params.def.biome;
  const seed = d.params.def.seed;
  const rng = new Rng((seed ^ 0x0fa2) >>> 0);
  const out = new Build(rng);
  const meadow = scenery.scene.meadow ?? 0.3;
  const leaf = scenery.scene.leaf ?? 0.3;
  const step = F.farStepM[biome];
  const from = CONFIG.trees.corridorM - 4;
  for (let x = t.minX + 3; x < t.minX + t.ncols * t.cell - 3; x += step) for (let z = t.minZ + 3; z < t.minZ + t.nrows * t.cell - 3; z += step) {
    const px = x + rng.signed() * step * 0.48;
    const pz = z + rng.signed() * step * 0.48;
    const i = hIndex(t, Math.max(0, Math.min(t.nrows, Math.round((pz - t.minZ) / t.cell))), Math.max(0, Math.min(t.ncols, Math.round((px - t.minX) / t.cell))));
    const r1 = rng.float();
    const r2 = rng.float();
    const s = rng.range(0.9, 1.7);
    if ((t.edge[i] ?? 0) < from) continue;
    const slope = slopeAt(t, px, pz);
    if (r1 > woodsAt(biome, meadow, seed, px, pz, slope) || blocked(px, pz) || inLake(scenery.lakes, px, pz, 3)) continue;
    out.add(px, terrainHeightAt(t, px, pz) - 0.25, pz, s, treeKindAt(biome, leaf, seed, px, pz, slope, t.wet[i] ?? 0, false, r2));
  }
  crags(out, rng, t, biome, blocked);
  outerWoods(out, rng, scenery.outer, biome, leaf, meadow, seed);
  return out.done();
}

/** Rock formations between the road and the hills: big enough to steer by, always past the limit. */
function crags(out: Build, rng: Rng, t: TerrainData, biome: Biome, blocked: (x: number, z: number) => boolean): void {
  const C = F.crag;
  const kinds = TALL[biome];
  const step = C.stepM[biome];
  const done: Array<readonly [number, number, number]> = [];
  for (let x = t.minX + 12; x < t.minX + t.ncols * t.cell - 12; x += step) for (let z = t.minZ + 12; z < t.minZ + t.nrows * t.cell - 12; z += step) {
    const px = x + rng.signed() * step * 0.42;
    const pz = z + rng.signed() * step * 0.42;
    const roll = rng.float();
    const s = rng.range(C.scale[0], C.scale[1]);
    const n = rng.int(1, 3);
    if (roll > C.share[biome]) continue;
    for (let q = 0; q < n; q++) {
      const a = rng.float() * 6.28;
      const k = s * (q ? rng.range(0.35, 0.65) : 1);
      const [cx, cz] = q ? [px + Math.cos(a) * s * 7, pz + Math.sin(a) * s * 7] : [px, pz];
      const c = Math.round((cx - t.minX) / t.cell);
      const r = Math.round((cz - t.minZ) / t.cell);
      if (c < 1 || r < 1 || c >= t.ncols || r >= t.nrows) continue;
      if ((t.edge[hIndex(t, r, c)] ?? 0) < CONFIG.boundary.resetM + t.cell + 5 + k * 6 || [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a = 0, b = 0]) => blocked(cx + a * k * 5, cz + b * k * 5)) || done.some((o) => Math.hypot(o[0] - cx, o[1] - cz) < o[2] + k * 4)) continue;
      const kind: PlantKind = biome === 'forest' ? 'crag' : biome === 'snow' ? 'snowCrag' : rng.chance(0.62) ? 'mesaRock' : 'spire';
      out.add(cx, terrainHeightAt(t, cx, cz) - 0.8 * k, cz, k, kinds.indexOf(kind));
      done.push([cx, cz, k * 4]);
    }
  }
}

/** Scattered over the big triangles of the outer land, by area, thinner with distance. */
function outerWoods(out: Build, rng: Rng, o: OuterLand, biome: Biome, leaf: number, meadow: number, seed: number): void {
  const p = o.positions;
  for (let k = o.around * 6; k + 2 < o.indices.length; k += 3) {
    const [a, b, c] = [o.indices[k] ?? 0, o.indices[k + 1] ?? 0, o.indices[k + 2] ?? 0];
    const ring = Math.floor(Math.min(a, b, c) / o.around);
    if (ring > F.farRings) break;
    const ux = (p[b * 3] ?? 0) - (p[a * 3] ?? 0);
    const uy = (p[b * 3 + 1] ?? 0) - (p[a * 3 + 1] ?? 0);
    const uz = (p[b * 3 + 2] ?? 0) - (p[a * 3 + 2] ?? 0);
    const vx = (p[c * 3] ?? 0) - (p[a * 3] ?? 0);
    const vy = (p[c * 3 + 1] ?? 0) - (p[a * 3 + 1] ?? 0);
    const vz = (p[c * 3 + 2] ?? 0) - (p[a * 3 + 2] ?? 0);
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const flat = Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1);
    const slope = Math.sqrt(Math.max(0, 1 - flat * flat)) / Math.max(0.05, flat);
    let n = (Math.abs(ny) / 2 / F.farAreaM2[biome]) * (1 - ring / (F.farRings + 3));
    n = Math.floor(n) + (rng.float() < n % 1 ? 1 : 0);
    for (let q = 0; q < n; q++) {
      let s = rng.float();
      let w = rng.float();
      if (s + w > 1) [s, w] = [1 - s, 1 - w];
      const x = (p[a * 3] ?? 0) + ux * s + vx * w;
      const z = (p[a * 3 + 2] ?? 0) + uz * s + vz * w;
      const roll = rng.float();
      if (roll > woodsAt(biome, meadow, seed, x, z, slope)) continue;
      const y = (p[a * 3 + 1] ?? 0) + uy * s + vy * w;
      // Further out one stands for a few: bigger
      out.add(x, y - 0.4, z, rng.range(1.2, 2) * (1 + ring * 0.09), treeKindAt(biome, leaf, seed, x, z, slope, 0, false, rng.float()));
    }
  }
}
