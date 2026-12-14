// Decoration placement (CLAUDE.md section 10 step 5): Poisson-disk trees in a corridor along the
// road, straw-bale barriers, gate posts. Pure data, deterministic from the stage seed.
import { CONFIG } from '../config';
import { Rng } from '../core/rng';
import type { Biome } from '../types';
import { makeRoadHit, type RoadIndex } from './roadIndex';
import type { StageData } from './stageGen';
import { terrainHeightAt, type TerrainData } from './terrain';

const TR = CONFIG.trees;

export type TreeKind = 'pine' | 'round' | 'cactus' | 'rock' | 'snowPine';

export const BIOME_TREES: Record<Biome, readonly { kind: TreeKind; weight: number }[]> = {
  forest: [
    { kind: 'pine', weight: 0.7 },
    { kind: 'round', weight: 0.3 },
  ],
  desert: [
    { kind: 'cactus', weight: 0.6 },
    { kind: 'rock', weight: 0.4 },
  ],
  snow: [
    { kind: 'snowPine', weight: 0.8 },
    { kind: 'rock', weight: 0.2 },
  ],
};

export interface TreeSet {
  count: number;
  /** x, y (ground), z per tree. */
  pos: Float32Array;
  scale: Float32Array;
  yaw: Float32Array;
  kind: Uint8Array; // index into BIOME_TREES[biome]
  /** Distance from the road edge (m). */
  edgeDist: Float32Array;
  /** Deterministic 0..1 per tree, for quality thinning (visual only). */
  keep: Float32Array;
}

/** Trees near the road get colliders whatever the quality preset (physics never depends on it). */
export function treeHasCollider(t: TreeSet, i: number): boolean {
  return (t.edgeDist[i] ?? Infinity) < TR.colliderFromEdgeM;
}

/** Visual thinning for the low preset; never hides a tree that has a collider. */
export function treeVisible(t: TreeSet, i: number, density: number): boolean {
  return treeHasCollider(t, i) || (t.keep[i] ?? 0) < density;
}

export function scatterTrees(data: StageData, index: RoadIndex, terrain: TerrainData, seed: number): TreeSet {
  const biome = data.params.def.biome;
  const r = TR.poissonR[biome] / Math.max(0.05, data.params.treeDensity);
  const rng = new Rng((seed ^ 0x77ee5) >>> 0);
  const b = data.bounds;
  const pad = TR.corridorM;
  const minX = b.minX - pad;
  const minZ = b.minZ - pad;
  const cs = r / Math.SQRT2; // Bridson grid: one point per cell
  const gw = Math.ceil((b.maxX - b.minX + 2 * pad) / cs) + 1;
  const gh = Math.ceil((b.maxZ - b.minZ + 2 * pad) / cs) + 1;
  const grid = new Int32Array(gw * gh).fill(-1);
  const xs: number[] = [];
  const zs: number[] = [];
  const edge: number[] = [];
  const active: number[] = [];
  const hit = makeRoadHit();
  const r2 = r * r;

  const accept = (x: number, z: number): boolean => {
    const gx = Math.floor((x - minX) / cs);
    const gz = Math.floor((z - minZ) / cs);
    if (gx < 0 || gz < 0 || gx >= gw || gz >= gh) return false;
    if (!index.nearest(x, z, TR.corridorM, hit)) return false;
    const e = hit.dist - hit.width / 2;
    if (e < TR.clearRoadM) return false;
    for (let j = Math.max(0, gz - 2); j <= Math.min(gh - 1, gz + 2); j++) {
      for (let i = Math.max(0, gx - 2); i <= Math.min(gw - 1, gx + 2); i++) {
        const k = grid[j * gw + i] ?? -1;
        if (k < 0) continue;
        const dx = (xs[k] ?? 0) - x;
        const dz = (zs[k] ?? 0) - z;
        if (dx * dx + dz * dz < r2) return false;
      }
    }
    const id = xs.length;
    xs.push(x);
    zs.push(z);
    edge.push(e);
    grid[gz * gw + gx] = id;
    active.push(id);
    return true;
  };

  // Seeds along both sides of the road so every stretch of the corridor gets filled.
  const every = Math.max(1, Math.round(TR.seedEveryM / CONFIG.stage.sampleM));
  for (let i = 0; i < data.count; i += every) {
    for (const side of [-1, 1]) {
      const off = side * ((data.width[i] ?? 0) / 2 + TR.clearRoadM + r * rng.float());
      accept((data.pos[i * 3] ?? 0) + (data.right[i * 3] ?? 0) * off, (data.pos[i * 3 + 2] ?? 0) + (data.right[i * 3 + 2] ?? 0) * off);
    }
  }
  while (active.length > 0) {
    const ai = rng.int(0, active.length - 1);
    const k = active[ai] ?? 0;
    let placed = false;
    for (let a = 0; a < TR.candidates; a++) {
      const ang = rng.float() * Math.PI * 2;
      const rad = r * (1 + rng.float());
      if (accept((xs[k] ?? 0) + Math.cos(ang) * rad, (zs[k] ?? 0) + Math.sin(ang) * rad)) {
        placed = true;
        break;
      }
    }
    if (!placed) {
      active[ai] = active[active.length - 1] ?? 0;
      active.pop();
    }
  }

  const n = xs.length;
  const set: TreeSet = {
    count: n,
    pos: new Float32Array(n * 3),
    scale: new Float32Array(n),
    yaw: new Float32Array(n),
    kind: new Uint8Array(n),
    edgeDist: new Float32Array(n),
    keep: new Float32Array(n),
  };
  const kinds = BIOME_TREES[biome];
  const total = kinds.reduce((s, k) => s + k.weight, 0);
  for (let i = 0; i < n; i++) {
    const x = xs[i] ?? 0;
    const z = zs[i] ?? 0;
    set.pos[i * 3] = x;
    set.pos[i * 3 + 1] = terrainHeightAt(terrain, x, z) - TR.sinkM;
    set.pos[i * 3 + 2] = z;
    set.scale[i] = rng.range(TR.scale[0], TR.scale[1]);
    set.yaw[i] = rng.float() * Math.PI * 2;
    let pick = rng.float() * total;
    let kind = 0;
    for (let k = 0; k < kinds.length; k++) {
      pick -= kinds[k]?.weight ?? 0;
      if (pick <= 0) {
        kind = k;
        break;
      }
    }
    set.kind[i] = kind;
    set.edgeDist[i] = edge[i] ?? 0;
    set.keep[i] = rng.float();
  }
  return set;
}

/** A box placed in the world: centre, yaw about +Y, half extents. */
export interface Box {
  x: number;
  y: number;
  z: number;
  yaw: number;
  hx: number;
  hy: number;
  hz: number;
}

/** Straw bales along each barrier zone, stacked `rows` high on the verge. */
export function placeBales(data: StageData, index: RoadIndex): Box[] {
  const B = CONFIG.barriers;
  const out: Box[] = [];
  for (const bz of data.params.barriers) {
    if (bz.kind === 'rock') continue;
    const side = bz.side === 'R' ? 1 : -1;
    for (let s = bz.from; s < bz.to; s += B.baleLen) {
      const i = sampleNear(data, s + B.baleLen / 2);
      const w = data.width[i] ?? 0;
      const off = side * (w / 2 + B.offsetM);
      const rx = data.right[i * 3] ?? 0;
      const rz = data.right[i * 3 + 2] ?? 1;
      const rl = Math.hypot(rx, rz) || 1;
      const x = (data.pos[i * 3] ?? 0) + (rx / rl) * off;
      const z = (data.pos[i * 3 + 2] ?? 0) + (rz / rl) * off;
      const hit = makeRoadHit();
      index.nearest(x, z, 50, hit);
      const ground = hit.planeY - CONFIG.stage.roadAboveTerrainM;
      const yaw = Math.atan2(-(data.tan[i * 3 + 2] ?? 0), data.tan[i * 3] ?? 1);
      for (let row = 0; row < B.rows; row++) {
        out.push({ x, y: ground + B.baleH * (row + 0.5), z, yaw, hx: B.baleLen / 2 - 0.02, hy: B.baleH / 2, hz: B.baleDepth / 2 });
      }
    }
  }
  return out;
}

/** Rock walls (canyon sections): big, slightly jumbled boulders along the verge. Seeded. */
export function placeRocks(data: StageData, index: RoadIndex): Box[] {
  const R = CONFIG.rockWalls;
  const out: Box[] = [];
  const rng = new Rng((data.params.def.seed ^ R.seedSalt) >>> 0);
  const hit = makeRoadHit();
  for (const bz of data.params.barriers) {
    if (bz.kind !== 'rock') continue;
    const side = bz.side === 'R' ? 1 : -1;
    for (let s = bz.from; s < bz.to; s += R.spacingM) {
      const i = sampleNear(data, s + R.spacingM / 2);
      const w = data.width[i] ?? 0;
      const hz = rng.range(R.depthM[0], R.depthM[1]) / 2;
      // Taper: the first and last boulders of a wall stand further out, so a car running along
      // the edge is guided in instead of hitting an end face.
      const fromEnd = Math.min(s - bz.from, bz.to - s);
      const taper = Math.max(0, 1 - fromEnd / R.taperM) * R.taperOutM;
      const off = side * (w / 2 + R.offsetM + taper + hz);
      const rx = data.right[i * 3] ?? 0;
      const rz = data.right[i * 3 + 2] ?? 1;
      const rl = Math.hypot(rx, rz) || 1;
      const x = (data.pos[i * 3] ?? 0) + (rx / rl) * off;
      const z = (data.pos[i * 3 + 2] ?? 0) + (rz / rl) * off;
      index.nearest(x, z, 50, hit);
      const ground = hit.planeY - CONFIG.stage.roadAboveTerrainM;
      const hy = rng.range(R.heightM[0], R.heightM[1]) / 2;
      const yaw = Math.atan2(-(data.tan[i * 3 + 2] ?? 0), data.tan[i * 3] ?? 1) + rng.signed() * R.yawJitter;
      out.push({ x, y: ground + hy - R.sinkM, z, yaw, hx: R.lenM / 2, hy, hz });
    }
  }
  return out;
}

/** Gate posts (left, right) for every gate plus the start line. */
export function placeGatePosts(data: StageData, index: RoadIndex, samples: readonly number[]): Box[] {
  const G = CONFIG.gates;
  const out: Box[] = [];
  const hit = makeRoadHit();
  for (const i of samples) {
    const w = data.width[i] ?? 0;
    const rx = data.right[i * 3] ?? 0;
    const rz = data.right[i * 3 + 2] ?? 1;
    const rl = Math.hypot(rx, rz) || 1;
    const yaw = Math.atan2(-(data.tan[i * 3 + 2] ?? 0), data.tan[i * 3] ?? 1);
    for (const side of [-1, 1]) {
      const off = side * (w / 2 + G.postOffsetM);
      const x = (data.pos[i * 3] ?? 0) + (rx / rl) * off;
      const z = (data.pos[i * 3 + 2] ?? 0) + (rz / rl) * off;
      index.nearest(x, z, 50, hit);
      const ground = hit.planeY - CONFIG.stage.roadAboveTerrainM - 0.3;
      out.push({ x, y: ground + G.postH / 2, z, yaw, hx: G.postHalf, hy: G.postH / 2, hz: G.postHalf });
    }
  }
  return out;
}

function sampleNear(data: StageData, s: number): number {
  let i = 0;
  while (i < data.count - 1 && (data.dist[i + 1] ?? 0) <= s) i++;
  return i;
}
