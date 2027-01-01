// The roof of a cave: its height over every point, and what hangs from it. Pure; caveVisual.ts draws it. It comes down to the
// ground right behind the track limit, so a gallery has walls and a vault; things beside the road and landmarks get rooms of
// their own. The land outside (Land.wallM with `closed`) is only the rock behind it.
import { fbm2, valueNoise2 } from '../core/noise';
import type { Rng } from '../core/rng';
import { makeRoadHit, type RoadIndex } from './roadIndex';
import type { SideRoad } from './sideRoads';
import { sideEdge } from './sideRoads';
import { sampleAtDist, zoneAt, type StageData } from './stageGen';
import { terrainHeightAt, type TerrainData } from './terrain';

/** What hangs from the roof. */
export type HangKind = 'stalactites' | 'crystals' | 'mineLamp' | 'tubeLight' | 'chains' | 'roots' | 'pipes' | 'glowDrops' | 'iceTeeth';

/** What a gallery is lined with. */
export type Lining = 'rock' | 'brick' | 'concrete' | 'panel' | 'bunker';

export interface CaveSpec {
  /** Height of the roof over the road (m). At least 13.6: cars jump. */
  high: number;
  /** Where the roof reaches the ground (m beyond the road edge). */
  reach: number;
  /** Bumps in the rock (m). 0: smooth, cast. */
  rough: number;
  /** Colours of the rock overhead, dark and light. */
  tone: readonly [number, number];
  hang: readonly HangKind[];
  /** Metres of road between two of them. */
  every: number;
  /** Cross-section: 2 = a round vault (default), 4 = nearly square. */
  square?: number;
  /** Height of the halls that landmarks stand in (m). */
  hall?: number;
  lining?: Lining;
  /** What holds the roof up: frames from wall to wall, so many metres apart. */
  sets?: { kind: 'timber' | 'brick' | 'steel' | 'white'; every: number; lamp: number };
  /** Share of the road with mine rails along the wall. */
  track?: number;
  /** Crystals that grow from the foot of the walls: metres between two clusters, their colours. */
  gems?: { every: number; tones: readonly number[] };
  /** Places where the roof has fallen in and daylight comes down. */
  holes?: number;
}

export interface Hang {
  kind: HangKind;
  x: number;
  /** The roof here. */
  y: number;
  z: number;
  yaw: number;
  /** Room below it down to 9 m over the road (m). */
  room: number;
  size: number;
}

/** A widening beside the gallery: the niche of a wagon, the hall of a landmark. */
export interface Room {
  x: number;
  y: number;
  z: number;
  r: number;
  high: number;
}

export interface CaveRoof {
  /** Height of the roof at a point; NaN where there is solid rock. */
  at(x: number, z: number): number;
  /** Add to them to make room. */
  readonly rooms: Room[];
}

/** Height of a gallery `e` metres beyond the edge of the road, over the road. */
export function vault(o: CaveSpec, e: number): number {
  const n = o.square ?? 2;
  const f = Math.min(1, Math.max(0, e) / o.reach);
  return o.high * (1 - f ** n) ** (1 / n);
}

const hit = makeRoadHit();

export function caveRoof(o: CaveSpec, d: StageData, index: RoadIndex, sides: readonly SideRoad[], rooms: Room[], seed: number): CaveRoof {
  return {
    rooms,
    at(x, z) {
      let e = 999;
      let y = 0;
      if (index.nearest(x, z, o.reach + 30, hit)) {
        e = Math.max(0, hit.dist - hit.width / 2);
        y = d.pos[hit.i * 3 + 1] ?? 0;
      }
      if (sides.length) e = Math.min(e, Math.max(0, sideEdge(sides, x, z, o.reach + 10)));
      // The gallery itself, and below the ground outside it
      let top = e < 999 ? y + (e < o.reach ? vault(o, e) : -1.1 * (e - o.reach)) : -Infinity;
      for (const r of rooms) {
        const q = Math.hypot(r.x - x, r.z - z) / r.r;
        if (q > 1.3) continue;
        const h = r.y + (q < 1 ? r.high * Math.sqrt(1 - q * q) : -r.high * (q - 1));
        // (soft where two vaults meet)
        const k = 1.6;
        const m = Math.max(0, k - Math.abs(h - top)) / k;
        top = Math.max(top, h) + (Number.isFinite(top) ? m * m * k * 0.25 : 0);
        if (e >= 999) y = r.y;
      }
      if (top < y - 9) return Number.NaN;
      const edge = Math.min(1, e / o.reach);
      const bumps = o.rough * (fbm2(x / 24, z / 24, seed + 71, 3, 0.55) + 0.45 * valueNoise2(x / 7, z / 7, seed + 73) + 0.16 * valueNoise2(x / 3, z / 3, seed + 79));
      // Never lower than a car can fly
      return Math.max(e < 9.5 ? y + 13.4 : -Infinity, top + bumps * (0.3 + 0.7 * edge));
    },
  };
}

export function placeHangs(o: CaveSpec, roof: CaveRoof, d: StageData, t: TerrainData, rng: Rng): Hang[] {
  const out: Hang[] = [];
  let n = 0;
  for (let s = 20; s < d.lengthM - 20; s += o.every * rng.range(0.7, 1.3)) {
    const kind = o.hang[n++ % o.hang.length];
    if (!kind) break;
    const i = sampleAtDist(d, s) * 3;
    const l = Math.hypot(d.right[i] ?? 0, d.right[i + 2] ?? 1) || 1;
    const middle = kind === 'mineLamp' || kind === 'tubeLight';
    const lat = middle ? 0 : rng.signed() * ((d.width[i / 3] ?? 14) / 2 + o.reach * 0.5);
    const size = rng.float();
    const z0 = zoneAt(d, s, 6);
    if (z0?.kind === 'tunnel') continue;
    const x = (d.pos[i] ?? 0) + ((d.right[i] ?? 0) / l) * lat;
    const z = (d.pos[i + 2] ?? 0) + ((d.right[i + 2] ?? 1) / l) * lat;
    const y = roof.at(x, z);
    if (!Number.isFinite(y)) continue;
    const floor = Math.max(d.pos[i + 1] ?? 0, terrainHeightAt(t, x, z));
    const room = y - floor - (Math.abs(lat) < (d.width[i / 3] ?? 14) / 2 + 4 ? 9.5 : 3);
    if (room < 1.2) continue;
    out.push({ kind, x, y, z, yaw: Math.atan2(d.tan[i] ?? 1, d.tan[i + 2] ?? 0), room, size });
  }
  return out;
}
