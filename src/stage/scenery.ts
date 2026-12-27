// Which place every stage is: the shape of its land, what grows there, its landmarks and hamlets, and
// where they stand. Landmarks are put where the driver looks: at the end of straights and on the outside of
// bends. Pure, seeded; sceneryVisual.ts draws it. Nothing here can be touched by a car.
import { Rng, hashString } from '../core/rng';
import type { Biome } from '../types';
import type { Features } from './features';
import { buildOuter, carveRivers, digLake, freeFrom, lakeRadius, shapeLand, stampPad, type Lake, type Land, type LandBase, type OuterLand, type River } from './land';
import type { RoadIndex } from './roadIndex';
import { sightM } from './sight';
import type { SideRoad } from './sideRoads';
import { sampleAtDist, type StageData } from './stageGen';
import { hIndex, terrainHeightAt, type TerrainData } from './terrain';

export type MarkKind =
  | 'falls' | 'cabins' | 'sawmill' | 'lookout' | 'castle' | 'observatory' | 'watermill' | 'camp' | 'farm' | 'quarry' | 'church' | 'town'
  | 'arch' | 'butte' | 'gasStop' | 'ghostTown' | 'oasis' | 'pumpjacks' | 'windpumps' | 'dish' | 'hoodoos' | 'pueblo'
  | 'lodge' | 'alpine' | 'icefall' | 'igloos' | 'chapel' | 'glacier' | 'beacon' | 'ship' | 'huts' | 'skijump' | 'gondola' | 'lake';

interface MarkSpec {
  /** Footprint: flat ground of this radius, blended into the slope. */
  r: number;
  blend: number;
  /** Distance of its edge from the road (m): at least, and what it likes best. */
  far: number;
  /** Pad raised (+) or sunk above/below the ground found there. */
  lift?: number;
  /** On the ice or water of a lake. */
  lake?: number;
}

export const MARKS: Readonly<Record<MarkKind, MarkSpec>> = {
  falls: { r: 20, blend: 12, far: 40 },
  cabins: { r: 17, blend: 14, far: 24 },
  sawmill: { r: 24, blend: 14, far: 28 },
  lookout: { r: 7, blend: 12, far: 30, lift: 6 },
  castle: { r: 24, blend: 30, far: 55, lift: 20 },
  observatory: { r: 17, blend: 30, far: 60, lift: 24 },
  watermill: { r: 15, blend: 12, far: 22 },
  camp: { r: 13, blend: 12, far: 20 },
  farm: { r: 24, blend: 16, far: 28 },
  quarry: { r: 32, blend: 16, far: 40, lift: -4 },
  church: { r: 12, blend: 16, far: 34, lift: 5 },
  town: { r: 34, blend: 14, far: 28 },
  arch: { r: 15, blend: 14, far: 26 },
  butte: { r: 34, blend: 26, far: 70 },
  gasStop: { r: 17, blend: 12, far: 20 },
  ghostTown: { r: 28, blend: 14, far: 26 },
  oasis: { r: 26, blend: 16, far: 30, lake: 17 },
  pumpjacks: { r: 19, blend: 12, far: 26 },
  windpumps: { r: 9, blend: 10, far: 22 },
  dish: { r: 17, blend: 16, far: 40, lift: 3 },
  hoodoos: { r: 20, blend: 14, far: 26 },
  pueblo: { r: 24, blend: 14, far: 30, lift: 3 },
  lodge: { r: 21, blend: 16, far: 28, lift: 2 },
  alpine: { r: 30, blend: 16, far: 30 },
  icefall: { r: 20, blend: 12, far: 38 },
  igloos: { r: 16, blend: 12, far: 22 },
  chapel: { r: 10, blend: 16, far: 30, lift: 6 },
  glacier: { r: 36, blend: 20, far: 46 },
  beacon: { r: 12, blend: 24, far: 44, lift: 16 },
  ship: { r: 34, blend: 14, far: 34, lake: 40 },
  huts: { r: 32, blend: 14, far: 26, lake: 38 },
  skijump: { r: 24, blend: 20, far: 48 },
  gondola: { r: 9, blend: 12, far: 40 },
  lake: { r: 36, blend: 14, far: 24, lake: 40 },
};

const LAND: Readonly<Record<Biome, Land>> = {
  forest: { hillsM: 25, hillScaleM: 130, ridgeM: 105, ridgeScaleM: 250, steps: 0.22, stepM: 12, dunesM: 0, wallM: 0, wallAtM: 0 },
  desert: { hillsM: 12, hillScaleM: 150, ridgeM: 52, ridgeScaleM: 210, steps: 0.7, stepM: 11, dunesM: 5, wallM: 0, wallAtM: 0 },
  snow: { hillsM: 28, hillScaleM: 120, ridgeM: 170, ridgeScaleM: 230, steps: 0.2, stepM: 14, dunesM: 0, wallM: 0, wallAtM: 0 },
};

export interface Scene {
  land?: Partial<Land>;
  /** Most important first: it gets the best view. */
  marks: readonly MarkKind[];
  /** Broad-leaved share of the forest (0..1), and how open the woods are (0 dense .. 1 meadows). */
  leaf?: number;
  meadow?: number;
  /** What stands on the horizon. */
  skyline?: 'range' | 'mesas' | 'peaks' | 'city';
}

export const SCENES: Readonly<Record<string, Scene>> = {
  'forest-01': { marks: ['falls', 'cabins', 'farm', 'lookout', 'church', 'lake'], leaf: 0.45, meadow: 0.42 },
  'forest-05': { marks: ['sawmill', 'lake', 'lookout', 'cabins'], leaf: 0.35, meadow: 0.35 },
  'forest-02': { marks: ['lookout', 'camp', 'falls', 'cabins'], leaf: 0.22, meadow: 0.12, land: { hillsM: 32 } },
  'forest-03': { marks: ['castle', 'church', 'farm', 'camp'], leaf: 0.5, meadow: 0.5, land: { hillsM: 30 } },
  'forest-06': { marks: ['observatory', 'falls', 'cabins', 'chapel'], leaf: 0.12, meadow: 0.25, land: { hillsM: 34, ridgeM: 190, steps: 0.45, stepM: 16 } },
  'forest-04': { marks: ['town', 'watermill', 'church', 'farm'], leaf: 0.6, meadow: 0.55 },
  'loop-quarry': { marks: ['quarry', 'lookout', 'camp'], leaf: 0.3, meadow: 0.35, land: { steps: 0.75, stepM: 9 } },
  'loop-stadium': { marks: ['town', 'town'], leaf: 0.6, meadow: 0.7, skyline: 'city', land: { hillsM: 7, ridgeM: 26 } },
  'desert-01': { marks: ['butte', 'gasStop', 'arch', 'butte', 'windpumps', 'pueblo'], land: { dunesM: 4 } },
  'desert-05': { marks: ['arch', 'hoodoos', 'camp', 'butte'], land: { dunesM: 9, hillsM: 8 } },
  'desert-02': { marks: ['oasis', 'pueblo', 'butte', 'windpumps'], land: { hillsM: 15 } },
  'desert-03': { marks: ['ghostTown', 'arch', 'butte', 'hoodoos'], land: { wallM: 30, wallAtM: 27, steps: 0.85, stepM: 9, dunesM: 0 } },
  'desert-06': { marks: ['dish', 'ghostTown', 'butte', 'hoodoos'], land: { hillsM: 18, ridgeM: 80, steps: 0.8, stepM: 12, dunesM: 0 } },
  'desert-04': { marks: ['pumpjacks', 'gasStop', 'butte', 'windpumps', 'arch', 'pumpjacks'], land: { dunesM: 8 } },
  'loop-mesa': { marks: ['butte', 'butte', 'gasStop', 'arch'], land: { dunesM: 4 } },
  'snow-01': { marks: ['skijump', 'lodge', 'lake', 'cabins'], meadow: 0.35 },
  'snow-05': { marks: ['igloos', 'huts', 'gondola', 'lodge'], meadow: 0.4, land: { hillsM: 20 } },
  'snow-02': { marks: ['icefall', 'gondola', 'cabins', 'chapel'], meadow: 0.25, land: { steps: 0.45, stepM: 16 } },
  'snow-03': { marks: ['chapel', 'icefall', 'cabins', 'lodge'], meadow: 0.15, land: { wallM: 20, wallAtM: 26, hillsM: 32 } },
  'snow-06': { marks: ['glacier', 'icefall', 'chapel', 'cabins'], meadow: 0.3, land: { ridgeM: 210, steps: 0.4, stepM: 18 } },
  'snow-04': { marks: ['beacon', 'alpine', 'lodge', 'icefall'], meadow: 0.3 },
  'loop-lake': { marks: ['ship', 'alpine', 'huts', 'gondola'], meadow: 0.55, land: { hillsM: 12 } },
};

/** What the daily stages choose from. */
const POOL: Readonly<Record<Biome, readonly MarkKind[]>> = {
  forest: ['falls', 'castle', 'sawmill', 'farm', 'lookout', 'cabins', 'church', 'observatory', 'lake', 'camp'],
  desert: ['arch', 'butte', 'gasStop', 'ghostTown', 'oasis', 'pumpjacks', 'windpumps', 'dish', 'hoodoos', 'pueblo'],
  snow: ['lodge', 'alpine', 'icefall', 'igloos', 'chapel', 'glacier', 'beacon', 'huts', 'skijump', 'gondola'],
};

export function sceneOf(id: string, biome: Biome): Scene {
  const own = SCENES[id];
  if (own) return own;
  const rng = new Rng(hashString(id) ^ 0x5cee);
  const left = [...POOL[biome]];
  const marks: MarkKind[] = [];
  for (let k = 0; k < 5; k++) marks.push(...left.splice(rng.int(0, left.length - 1), 1));
  return { marks, leaf: rng.range(0.1, 0.6), meadow: rng.range(0.15, 0.55) };
}

export function skylineOf(id: string, biome: Biome): 'range' | 'mesas' | 'peaks' | 'city' {
  return SCENES[id]?.skyline ?? (biome === 'forest' ? 'range' : biome === 'desert' ? 'mesas' : 'peaks');
}

export interface Placed {
  kind: MarkKind;
  x: number;
  y: number;
  z: number;
  /** Local +Z looks at the road. */
  yaw: number;
  r: number;
  seed: number;
}

/** A house behind a village's front row. */
export interface BackHouse {
  x: number;
  y: number;
  z: number;
  yaw: number;
  w: number;
  d: number;
  floors: number;
}

/** A place free of trees and other things. */
export interface Clear {
  x: number;
  z: number;
  r: number;
  /** Only trees keep out: low plants and other landmarks may stand here. */
  soft?: boolean;
}

export interface Scenery {
  scene: Scene;
  outer: OuterLand;
  rivers: River[];
  lakes: Lake[];
  marks: Placed[];
  back: BackHouse[];
  clear: Clear[];
}

interface View {
  x: number;
  z: number;
  dx: number;
  dz: number;
  y: number;
}

/** How well a point is seen from the road: more when it stands ahead of the car, near the line of sight. */
export function viewsOf(d: StageData): View[] {
  const out: View[] = [];
  for (let i = 0; i < d.count; i += 8) {
    const l = Math.hypot(d.tan[i * 3] ?? 1, d.tan[i * 3 + 2] ?? 0) || 1;
    out.push({ x: d.pos[i * 3] ?? 0, z: d.pos[i * 3 + 2] ?? 0, dx: (d.tan[i * 3] ?? 1) / l, dz: (d.tan[i * 3 + 2] ?? 0) / l, y: d.pos[i * 3 + 1] ?? 0 });
  }
  return out;
}

function seen(views: readonly View[], x: number, z: number): { score: number; lx: number; lz: number } {
  let score = 0;
  let lx = 0;
  let lz = 0;
  for (const v of views) {
    const dx = x - v.x;
    const dz = z - v.z;
    const d = Math.hypot(dx, dz);
    if (d < 28 || d > 300) continue;
    const c = (dx * v.dx + dz * v.dz) / d;
    if (c < 0.86) continue;
    const w = (c - 0.86) / 0.14;
    const k = w * Math.min(1, (d - 28) / 50) * Math.min(1, (300 - d) / 160);
    score += k;
    lx += v.x * k;
    lz += v.z * k;
  }
  return score > 0 ? { score, lx: lx / score, lz: lz / score } : { score: 0, lx: x, lz: z };
}

export function buildScenery(t: TerrainData, d: StageData, index: RoadIndex, sides: readonly SideRoad[], base: LandBase, features: Pick<Features, 'waters' | 'houses'>, eggs: ReadonlyArray<{ x: number; z: number }>): Scenery {
  const id = d.params.def.id;
  const biome = d.params.def.biome;
  const seed = d.params.def.seed;
  const scene = sceneOf(id, biome);
  const land: Land = { ...LAND[biome], ...scene.land };
  const rng = new Rng((seed ^ 0x5ce2) >>> 0);
  shapeLand(t, base, sides, land, seed);
  const { rivers, lakes } = carveRivers(t, index, sides, features.waters, biome, seed);
  const clear: Clear[] = [];
  for (const r of rivers) for (let k = 0; k < r.x.length; k++) clear.push({ x: r.x[k] ?? 0, z: r.z[k] ?? 0, r: (r.half[k] ?? 8) + 3 });
  for (const l of lakes) clear.push({ x: l.x, z: l.z, r: l.r * 1.25 });
  for (const e of eggs) clear.push({ x: e.x, z: e.z, r: 10 });

  // Villages go on behind their front row: two more streets on terraces
  const back: BackHouse[] = [];
  for (const z of d.zones) {
    if (z.kind !== 'village') continue;
    for (const side of [-1, 1]) for (const [row, off] of [31, 47].entries()) {
      for (let s = z.from + 2; s < z.to; s += rng.range(13, 19)) {
        const i = sampleAtDist(d, s) * 3;
        const l = Math.hypot(d.right[i] ?? 0, d.right[i + 2] ?? 1) || 1;
        const o = side * (off + rng.signed() * 3 + (d.width[i / 3] ?? 10) / 2);
        const [x, zz] = [(d.pos[i] ?? 0) + ((d.right[i] ?? 0) / l) * o, (d.pos[i + 2] ?? 0) + ((d.right[i + 2] ?? 0) / l) * o];
        const [w, dd] = [rng.range(8, 11), rng.range(7, 9)];
        const floors = rng.int(2, 3) + (biome === 'forest' && rng.chance(0.4) ? rng.int(1, 3) : 0);
        const c = Math.round((x - t.minX) / t.cell);
        const r = Math.round((zz - t.minZ) / t.cell);
        if (c < 4 || r < 4 || c > t.ncols - 4 || r > t.nrows - 4 || (t.edge[hIndex(t, r, c)] ?? 0) < freeFrom(t.cell) + 6) continue;
        if (clear.some((q) => Math.hypot(q.x - x, q.z - zz) < q.r + 7) || back.some((q) => Math.hypot(q.x - x, q.z - zz) < 12)) continue;
        const y = (d.pos[i + 1] ?? 0) + 0.4 + row * 1.6;
        stampPad(t, { x, z: zz, r: 8, blend: 8, y });
        back.push({ x, y, z: zz, yaw: Math.atan2(-((d.right[i] ?? 0) / l) * side, -((d.right[i + 2] ?? 0) / l) * side), w, d: dd, floors });
      }
    }
  }
  for (const b of back) {
    // Neighbours' terraces overlap: stand on what came out
    b.y = Math.min(b.y, terrainHeightAt(t, b.x, b.z) + 0.4);
    clear.push({ x: b.x, z: b.z, r: 7.5 });
  }

  // Candidate places on a grid, scored once for how the road sees them
  const views = viewsOf(d);
  const from = freeFrom(t.cell);
  const step = Math.max(3, Math.round(15 / t.cell));
  const spots: Array<{ x: number; z: number; e: number; h: number; rough: number; score: number; lx: number; lz: number }> = [];
  for (let c = step; c < t.ncols - step; c += step) for (let r = step; r < t.nrows - step; r += step) {
    const i = hIndex(t, r, c);
    const e = t.edge[i] ?? 0;
    if (e < from + 8) continue;
    const x = t.minX + c * t.cell;
    const z = t.minZ + r * t.cell;
    const v = seen(views, x, z);
    if (v.score <= 0.5) continue;
    const h = t.heights[i] ?? 0;
    let rough = 0;
    for (const [a, b] of [[-step, 0], [step, 0], [0, -step], [0, step]] as const) rough = Math.max(rough, Math.abs((t.heights[hIndex(t, r + a, c + b)] ?? h) - h));
    spots.push({ x, z, e, h, rough, score: v.score, lx: v.lx, lz: v.lz });
  }
  const marks: Placed[] = [];
  const width = t.ncols * t.cell;
  const depth = t.nrows * t.cell;
  for (const [n, kind] of scene.marks.entries()) {
    const M = MARKS[kind];
    const good: Array<{ s: (typeof spots)[number]; k: number }> = [];
    for (const s of spots) {
      if (s.e < from + M.r + 1) continue;
      // Whole footprint inside the fine ground
      const pad = M.r + M.blend * 0.6;
      if (s.x < t.minX + pad || s.z < t.minZ + pad || s.x > t.minX + width - pad || s.z > t.minZ + depth - pad) continue;
      if (clear.some((q) => !q.soft && Math.hypot(q.x - s.x, q.z - s.z) < q.r + M.r + 3)) continue;
      let k = Math.min(s.score, 9) / 9;
      const gap = s.e - M.r;
      k *= gap < M.far ? 0.35 + 0.65 * Math.max(0, gap - from) / Math.max(1, M.far - from) : Math.max(0.15, 1 - (gap - M.far) / 95);
      k *= 1 / (1 + s.rough / (M.lift ? 22 : 11));
      // Spread along the stage
      for (const m of marks) k *= Math.min(1, 0.12 + Math.hypot(m.x - s.x, m.z - s.z) / 260);
      good.push({ s, k });
    }
    good.sort((a, b) => b.k - a.k);
    // The best place from which the land does not hide it
    let best: (typeof spots)[number] | null = null;
    let most = -1;
    for (const g of good.slice(0, 14)) {
      const m = sightM({ data: d, terrain: t }, { x: g.s.x, y: g.s.h + (M.lift ?? 0), z: g.s.z, r: M.r }, 260);
      if (m > most) [most, best] = [m, g.s];
      if (m >= 130) break;
    }
    if (!best) continue;
    const y = best.h + (M.lift ?? 0) - (M.lake ? 1.2 : 0);
    stampPad(t, { x: best.x, z: best.z, r: M.r, blend: M.blend, y });
    if (M.lake) {
      const l: Lake = { x: best.x, z: best.z, y: y - 0.2, r: M.lake * 0.82, k: seed % 7 + n };
      digLake(t, l);
      lakes.push(l);
    }
    marks.push({ kind, x: best.x, y: terrainHeightAt(t, best.x, best.z), z: best.z, yaw: Math.atan2(best.lx - best.x, best.lz - best.z), r: M.r, seed: rng.int(1, 1e6) });
    clear.push({ x: best.x, z: best.z, r: M.r + 2 });
    // A glade toward the stretch of road it is seen from
    const gl = Math.hypot(best.lx - best.x, best.lz - best.z) || 1;
    for (let q = M.r + 4; q < Math.min(gl, M.r + 62); q += 6) clear.push({ x: best.x + ((best.lx - best.x) / gl) * q, z: best.z + ((best.lz - best.z) / gl) * q, r: 5 + q * 0.06, soft: true });
  }
  const outer = buildOuter(t, base, land, seed);
  t.minH = Infinity;
  t.maxH = -Infinity;
  for (const h of t.heights) {
    if (h < t.minH) t.minH = h;
    if (h > t.maxH) t.maxH = h;
  }
  return { scene, outer, rivers, lakes, marks, back, clear };
}

/** Inside a lake (with `pad` metres of shore)? */
export function inLake(lakes: readonly Lake[], x: number, z: number, pad: number): boolean {
  return lakes.some((l) => {
    const dx = x - l.x;
    const dz = z - l.z;
    return Math.hypot(dx, dz) < lakeRadius(l, Math.atan2(dz, dx)) + pad;
  });
}
