// The blocks of a town: rows of buildings along both sides of the road and on into the distance. Only boxes with a
// size and a style; towersVisual.ts draws all of them in one go with lit windows. Pure, seeded; past the track limit.
import type { Rng } from '../core/rng';
import { stampPad, type Lake } from './land';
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
  /** Share of the houses on the street with shop signs hanging out. */
  signs?: number;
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

/** The ground a house stands on: middle, heading, half width and half depth. */
interface Plot { x: number; z: number; c: number; s: number; hw: number; hd: number }

const CELL = 40;
/** House fronts stand this far beyond the edge of the road, nothing of them nearer than that (m). */
const FRONT_M = 19.6;
const LEAST_M = 17.2;

/** Who has built where. */
export class Plots {
  private readonly grid = new Map<string, Plot[]>();

  private *round(x: number, z: number): Generator<Plot> {
    const [a, b] = [Math.floor(x / CELL), Math.floor(z / CELL)];
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) yield* this.grid.get(`${a + i}:${b + k}`) ?? [];
  }

  free(p: Plot): boolean {
    for (const q of this.round(p.x, p.z)) if (overlap(p, q)) return false;
    return true;
  }

  add(p: Plot): void {
    const key = `${Math.floor(p.x / CELL)}:${Math.floor(p.z / CELL)}`;
    const l = this.grid.get(key);
    if (l) l.push(p);
    else this.grid.set(key, [p]);
  }

  /** In a house, or nearer than `pad` to one? */
  near(x: number, z: number, pad: number): boolean {
    for (const q of this.round(x, z)) {
      const [dx, dz] = [x - q.x, z - q.z];
      if (Math.abs(dx * q.c - dz * q.s) < q.hw + pad && Math.abs(dx * q.s + dz * q.c) < q.hd + pad) return true;
    }
    return false;
  }
}

function overlap(a: Plot, b: Plot): boolean {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  for (const p of [a, b]) for (const [ux, uz] of [[p.c, -p.s], [p.s, p.c]] as const) {
    const reach = (q: Plot): number => q.hw * Math.abs(q.c * ux - q.s * uz) + q.hd * Math.abs(q.s * ux + q.c * uz);
    if (Math.abs(dx * ux + dz * uz) > reach(a) + reach(b) + 0.15) return false;
  }
  return true;
}

export function placeTowers(g: { t: TerrainData; d: StageData; index: RoadIndex; sides: readonly SideRoad[]; clear: Clear[]; lakes: readonly Lake[]; dryFrom?: number }, rng: Rng, o: TownSpec): { towers: Tower[]; plots: Plots } {
  const { t, d } = g;
  const out: Tower[] = [];
  const plots = new Plots();
  // (what other things keep free; houses among themselves only have to miss each other)
  const others = g.clear.slice();
  const rows = o.rows ?? 5;
  for (let row = 0; row < rows; row++) {
    for (const side of [-1, 1]) {
      let s = rng.range(0, 14);
      while (s < d.lengthM) {
        const w = rng.range(o.front[0], o.front[1]) * (1 + row * 0.12);
        const dep = rng.range(9, 15) * (1 + row * 0.1);
        const at = s + w / 2;
        // Gaps between houses are lanes; behind, the blocks stand looser
        s += w + (rng.chance(0.1) ? rng.range(6, 11) : rng.range(0.3, 1.4)) + row * rng.range(2, 9);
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
        const off = (d.width[i / 3] ?? 10) / 2 + FRONT_M + dep / 2 + push + row * 26;
        const [x, z] = [(d.pos[i] ?? 0) + rx * off, (d.pos[i + 2] ?? 0) + rz * off];
        const r = Math.hypot(w, dep) / 2;
        if (x < t.minX + r + 6 || z < t.minZ + r + 6 || x > t.minX + t.ncols * t.cell - r - 6 || z > t.minZ + t.nrows * t.cell - r - 6) continue;
        const yaw = Math.atan2(-rx, -rz);
        const plot: Plot = { x, z, c: Math.cos(yaw), s: Math.sin(yaw), hw: w / 2, hd: dep / 2 };
        const edge = (px: number, pz: number): number => Math.min(g.index.nearest(px, pz, 60, hit) ? hit.dist - hit.width / 2 : 60, sideEdge(g.sides, px, pz, 40));
        const corner = (a: number, b: number): number => edge(x + plot.c * a * plot.hw + plot.s * b * plot.hd, z - plot.s * a * plot.hw + plot.c * b * plot.hd);
        if (edge(x, z) < LEAST_M + 3 || [corner(-1, 1), corner(1, 1), corner(-1, -1), corner(1, -1), corner(0, 1)].some((e) => e < LEAST_M)) continue;
        if (others.some((c) => (row > 1 || !c.soft) && Math.hypot(c.x - x, c.z - z) < c.r + r * 0.8)) continue;
        if (!plots.free(plot) || (g.dryFrom !== undefined && terrainHeightAt(t, x + rx * r, z + rz * r) < g.dryFrom)) continue;
        const H = o.near[0] + (o.near[1] - o.near[0]) * tall * tall;
        const F = o.far[0] + (o.far[1] - o.far[0]) * tall ** 1.6;
        const h = row === 0 ? H : row === 1 ? (H + F) / 2 : F;
        // The first row stands on the pavement as it is; the others level their ground
        const y = row ? Math.min(terrainHeightAt(t, x, z), d.pos[i + 1] ?? 0) + 0.1 : terrainHeightAt(t, x - rx * (dep / 2 + 0.4), z - rz * (dep / 2 + 0.4));
        if (row) stampPad(t, { x, z, r: r * 0.9, blend: 5, y });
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
        // A mast on the tallest
        if (top && h > 46 && seed < 0.55) out.push({ ...base, style: 4, foot: 0, y: top.y + top.h, h: 7 + seed * 16, w: 0.5, d: 0.5, color: 0x8a3a34 });
        plots.add(plot);
        g.clear.push({ x, z, r: r + 0.4, house: true });
      }
    }
  }
  return { towers: out, plots };
}
