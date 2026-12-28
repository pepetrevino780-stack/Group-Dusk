// The blocks of a town: rows of buildings along both sides of the road and on into the distance. Only boxes with a
// size and a style; towersVisual.ts draws all of them in one go with lit windows. Pure, seeded; past the track limit.
import type { Rng } from '../core/rng';
import { freeFrom, stampPad, type Lake } from './land';
import { makeRoadHit, type RoadIndex } from './roadIndex';
import type { Clear } from './scenery';
import { sideEdge, type SideRoad } from './sideRoads';
import { sampleAtDist, zoneAt, type StageData } from './stageGen';
import { terrainHeightAt, type TerrainData } from './terrain';

/** 0 glass, 1 stone and brick, 2 dark with bright edges, 3 works (few windows), 4 plain (roof things), 5 old town. */
export type TowerStyle = 0 | 1 | 2 | 3 | 4 | 5;

export interface TownSpec {
  styles: readonly TowerStyle[];
  /** Heights of the row beside the road and of those far behind it (m). */
  near: readonly [number, number];
  far: readonly [number, number];
  /** Width of the fronts (m). */
  front: readonly [number, number];
  /** Share of the places that are built on (1 = a closed street). */
  fill: number;
  /** Colours of the walls. */
  walls: readonly number[];
  /** Colours of the bright edges (style 2). */
  neon?: readonly number[];
  /** Parts of the road (shares) with open ground instead. */
  open?: ReadonlyArray<readonly [number, number]>;
  /** Rows deep. */
  rows?: number;
}

export interface Tower {
  x: number;
  /** Bottom and height. */
  y: number;
  h: number;
  z: number;
  yaw: number;
  w: number;
  d: number;
  style: TowerStyle;
  color: number;
  /** Of the bright edges and signs. */
  neon: number;
  /** Windows, 0..1. */
  seed: number;
  row: number;
  /** Metres of it below the street (0: stands on another one). */
  foot: number;
}

const hit = makeRoadHit();

export function placeTowers(g: { t: TerrainData; d: StageData; index: RoadIndex; sides: readonly SideRoad[]; clear: Clear[]; lakes: readonly Lake[]; dryFrom?: number }, rng: Rng, o: TownSpec): Tower[] {
  const { t, d } = g;
  const out: Tower[] = [];
  const from = freeFrom(t.cell);
  // What stands, on a coarse grid
  const taken = new Map<string, Array<{ x: number; z: number; r: number }>>();
  const cell = 40;
  const free = (x: number, z: number, r: number): boolean => {
    const [a, b] = [Math.floor(x / cell), Math.floor(z / cell)];
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (const q of taken.get(`${a + i}:${b + k}`) ?? []) if (Math.hypot(q.x - x, q.z - z) < (q.r + r) * 0.86) return false;
    return true;
  };
  const rows = o.rows ?? 5;
  for (let row = 0; row < rows; row++) {
    for (const side of [-1, 1]) {
      let s = rng.range(0, 14);
      while (s < d.lengthM) {
        const w = rng.range(o.front[0], o.front[1]) * (1 + row * 0.12);
        const dep = rng.range(9, 15) * (1 + row * 0.1);
        const at = s + w / 2;
        // Gaps between houses are lanes; behind, the blocks stand looser
        s += w + (rng.chance(0.16) ? rng.range(7, 13) : rng.range(0.6, 2.2)) + row * rng.range(2, 9);
        const f = at / d.lengthM;
        const seed = rng.float();
        const style = rng.pick(o.styles);
        const color = rng.pick(o.walls);
        const neon = rng.pick(o.neon ?? [0xffffff]);
        const tall = rng.float();
        const push = rng.range(0, 1.6);
        if (!rng.chance(o.fill) || at > d.lengthM || (o.open ?? []).some((q) => f > q[0] && f < q[1])) continue;
        const zone = zoneAt(d, at, w / 2 + 4);
        if (zone && zone.kind !== 'dust') continue;
        const i = sampleAtDist(d, at) * 3;
        const l = Math.hypot(d.right[i] ?? 0, d.right[i + 2] ?? 1) || 1;
        const [rx, rz] = [((d.right[i] ?? 0) / l) * side, ((d.right[i + 2] ?? 1) / l) * side];
        const off = (d.width[i / 3] ?? 10) / 2 + from + 5 + dep / 2 + push + row * 27;
        const [x, z] = [(d.pos[i] ?? 0) + rx * off, (d.pos[i + 2] ?? 0) + rz * off];
        const r = Math.hypot(w, dep) / 2;
        if (x < t.minX + r + 6 || z < t.minZ + r + 6 || x > t.minX + t.ncols * t.cell - r - 6 || z > t.minZ + t.nrows * t.cell - r - 6) continue;
        const e = Math.min(g.index.nearest(x, z, 90, hit) ? hit.dist - hit.width / 2 : 90, sideEdge(g.sides, x, z, 60));
        if (e < from + Math.min(r, dep / 2 + 3) + 0.6 || (row > 0 && e < from + r)) continue;
        if (g.clear.some((c) => (row > 1 || !c.soft) && Math.hypot(c.x - x, c.z - z) < c.r + r * 0.8)) continue;
        if (!free(x, z, r) || (g.dryFrom !== undefined && terrainHeightAt(t, x + rx * r, z + rz * r) < g.dryFrom)) continue;
        const H = o.near[0] + (o.near[1] - o.near[0]) * tall * tall;
        const F = o.far[0] + (o.far[1] - o.far[0]) * tall ** 1.6;
        const h = row === 0 ? H : row === 1 ? (H + F) / 2 : F;
        const y = Math.min(terrainHeightAt(t, x, z), d.pos[i + 1] ?? 0) + 0.1;
        stampPad(t, { x, z, r: r * 0.9, blend: 5, y });
        const yaw = Math.atan2(-rx, -rz);
        const base = { x, z, yaw, style, color, neon, seed, row, foot: 5 };
        // Tall ones step back on their way up
        if (h > 34 && seed < 0.62) {
          const k = 0.45 + seed * 0.3;
          out.push({ ...base, y: y - 5, h: h * k + 5, w, d: dep });
          out.push({ ...base, y: y + h * k, foot: 0, row: 9, h: h * (1 - k) * (seed < 0.3 ? 0.62 : 1), w: w * 0.74, d: dep * 0.74 });
          if (seed < 0.3) out.push({ ...base, y: y + h * k + h * (1 - k) * 0.62, foot: 0, row: 9, h: h * (1 - k) * 0.38, w: w * 0.46, d: dep * 0.46 });
        } else out.push({ ...base, y: y - 5, h: h + 5, w, d: dep });
        // Something on the roof
        const top = out[out.length - 1];
        if (top && row < 3 && style !== 5) out.push({ ...base, style: 4, foot: 0, y: top.y + top.h, h: 1.4 + seed * 1.6, w: top.w * 0.36, d: top.d * 0.4, x: x + Math.cos(yaw) * top.w * 0.18, z: z - Math.sin(yaw) * top.w * 0.18, color: 0x6a6a7c });
        const key = `${Math.floor(x / cell)}:${Math.floor(z / cell)}`;
        const list = taken.get(key);
        if (list) list.push({ x, z, r });
        else taken.set(key, [{ x, z, r }]);
        g.clear.push({ x, z, r: r + 0.4 });
      }
    }
  }
  return out;
}
