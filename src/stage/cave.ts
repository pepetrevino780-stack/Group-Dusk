// The roof of a cave: its height over every point, and what hangs from it. Pure; caveVisual.ts draws it.
// The walls are ordinary land (Land.wallM with `closed`), so the roof only has to come down to them.
import { fbm2, valueNoise2 } from '../core/noise';
import type { Rng } from '../core/rng';
import { makeRoadHit, type RoadIndex } from './roadIndex';
import type { SideRoad } from './sideRoads';
import { sideEdge } from './sideRoads';
import { sampleAtDist, zoneAt, type StageData } from './stageGen';
import { terrainHeightAt, type TerrainData } from './terrain';

/** What hangs from the roof. */
export type HangKind = 'stalactites' | 'crystals' | 'mineLamp' | 'tubeLight' | 'chains' | 'roots' | 'pipes' | 'glowDrops' | 'iceTeeth';

export interface CaveSpec {
  /** Height of the roof over the road (m). At least 14: cars jump. */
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

export interface CaveRoof {
  /** Height of the roof at a point; NaN where there is solid rock. */
  at(x: number, z: number): number;
}

const hit = makeRoadHit();

export function caveRoof(o: CaveSpec, d: StageData, index: RoadIndex, sides: readonly SideRoad[], halls: ReadonlyArray<{ x: number; y: number; z: number; r: number }>, seed: number): CaveRoof {
  return {
    at(x, z) {
      let e = 999;
      let y = 0;
      if (index.nearest(x, z, o.reach + 30, hit)) {
        e = Math.max(0, hit.dist - hit.width / 2);
        y = d.pos[hit.i * 3 + 1] ?? 0;
      }
      if (sides.length) e = Math.min(e, Math.max(0, sideEdge(sides, x, z, o.reach + 10)));
      // Landmarks stand in halls of their own
      for (const h of halls) {
        const q = Math.max(0, Math.hypot(h.x - x, h.z - z) - h.r * 0.7);
        if (q < e) {
          if (e > o.reach) y = h.y;
          e = q;
        }
      }
      const f = e / o.reach;
      if (f >= 1.12) return Number.NaN;
      const vault = f >= 1 ? 0 : Math.sqrt(1 - f * f);
      const bumps = o.rough * (fbm2(x / 26, z / 26, seed + 71, 3, 0.55) + 0.5 * valueNoise2(x / 9, z / 9, seed + 73));
      // Never lower than a car can fly
      return y + Math.max(f < 0.45 ? 13.5 : -4, o.high * vault + bumps * (0.35 + 0.65 * Math.min(1, f * 2)) + (f >= 1 ? -8 * (f - 1) * 8 : 0));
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
    const lat = middle ? 0 : rng.signed() * o.reach * 0.62;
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
