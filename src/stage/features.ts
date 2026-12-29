// What stands on and beside the road on the written stages: bridges over rivers, tunnels, water to
// drive through, single boulders at the apex, villages. Pure data, seeded; featuresVisual.ts draws it and
// stagePhysics.ts gives it colliders, from the same numbers.
import { baseOf } from './biomes';
import { CONFIG } from '../config';
import { Rng } from '../core/rng';
import type { Box } from './decoration';
import { makeRoadHit, type RoadIndex } from './roadIndex';
import type { StageData } from './stageGen';
import { sampleAtDist } from './stageGen';
import { terrainHeightAt, type TerrainData } from './terrain';
import type { Zone } from './course';

const F = CONFIG.features;

/** A flat sheet of water (or the blue depth of a crevasse) across the road's line. */
export interface Water {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Along the road, across it (m). */
  along: number;
  across: number;
  zone: Zone;
}

export interface House extends Box {
  /** Roof height, wall and roof colour picks, neon sign (or -1). */
  roof: number;
  tint: number;
  sign: number;
  /** Side of the road (+1 right) and storeys, for the lit windows. */
  side: number;
  floors: number;
}

export interface Lamp {
  x: number;
  y: number;
  z: number;
  /** Direction the arm reaches (toward the road). */
  yaw: number;
}

export interface Features {
  zones: readonly Zone[];
  /** Bridge railings and tunnel walls: solid. */
  rails: Box[];
  walls: Box[];
  boulders: Box[];
  houses: House[];
  lamps: Lamp[];
  waters: Water[];
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** How deep the channel under a zone is at distance s along the road (0..1). */
function channel(z: Zone, s: number): number {
  const e = z.kind === 'bridge' ? F.bridge.bankM : F.wade.bankM;
  return smooth(z.from, z.from + e, s) * smooth(z.to, z.to - e, s);
}

/** Digs river beds under the bridges and stream beds at the water crossings into the finished ground. */
export function carveZones(t: TerrainData, d: StageData, index: RoadIndex): void {
  const cuts = d.zones.filter((z) => z.kind === 'bridge' || z.kind === 'wade');
  if (cuts.length === 0) return;
  const hit = makeRoadHit();
  for (const z of cuts) {
    const mid = sampleAtDist(d, (z.from + z.to) / 2) * 3;
    const cx = d.pos[mid] ?? 0;
    const cz = d.pos[mid + 2] ?? 0;
    const y = d.pos[mid + 1] ?? 0;
    const C = z.kind === 'bridge' ? F.bridge : F.wade;
    const depth = z.kind === 'bridge' ? F.bridge.depthM[baseOf(d.params.def.biome)] : F.wade.depthM;
    const reach = C.reachM + 20;
    const c0 = Math.max(0, Math.floor((cx - reach - t.minX) / t.cell));
    const c1 = Math.min(t.ncols, Math.ceil((cx + reach - t.minX) / t.cell));
    const r0 = Math.max(0, Math.floor((cz - reach - t.minZ) / t.cell));
    const r1 = Math.min(t.nrows, Math.ceil((cz + reach - t.minZ) / t.cell));
    for (let c = c0; c <= c1; c++) {
      for (let r = r0; r <= r1; r++) {
        const x = t.minX + c * t.cell;
        const zz = t.minZ + r * t.cell;
        if (!index.nearest(x, zz, reach, hit) || hit.s < z.from || hit.s > z.to) continue;
        const f = channel(z, hit.s) * (1 - smooth(C.reachM * 0.65, C.reachM, Math.abs(hit.lateral)));
        if (f <= 0) continue;
        const k = c * (t.nrows + 1) + r;
        // Water crossings keep the ground under the road itself; only beside it the bed is deeper
        const own = z.kind === 'wade' ? smooth(hit.width / 2, hit.width / 2 + 9, hit.dist) : 1;
        const bed = y - 0.15 - depth * f * own;
        const h = t.heights[k] ?? 0;
        t.heights[k] = Math.min(h, h + (bed - h) * Math.min(1, f * 1.6));
        t.verge[k] = Math.max(t.verge[k] ?? 0, f * 0.8);
        t.minH = Math.min(t.minH, t.heights[k] ?? 0);
      }
    }
  }
}

export function buildFeatures(d: StageData, index: RoadIndex, t: TerrainData): Features {
  const out: Features = { zones: d.zones, rails: [], walls: [], boulders: [], houses: [], lamps: [], waters: [] };
  const rng = new Rng((d.params.def.seed ^ 0xfea7) >>> 0);
  const hit = makeRoadHit();
  /** Point `off` metres to the right of the centre line at distance s, with the road's direction. */
  const beside = (s: number, off: number): { x: number; y: number; z: number; yaw: number; w: number } => {
    const len = d.lengthM;
    const i = sampleAtDist(d, d.closed ? ((s % len) + len) % len : Math.max(0, Math.min(len, s)));
    const k = i * 3;
    const l = Math.hypot(d.right[k] ?? 0, d.right[k + 2] ?? 1) || 1;
    const rx = (d.right[k] ?? 0) / l;
    const rz = (d.right[k + 2] ?? 1) / l;
    return { x: (d.pos[k] ?? 0) + rx * off, y: d.pos[k + 1] ?? 0, z: (d.pos[k + 2] ?? 0) + rz * off, yaw: Math.atan2(-(d.tan[k + 2] ?? 0), d.tan[k] ?? 1), w: d.width[i] ?? 10 };
  };
  /** A guard wall from s0 to s1 whose far end stands `flare` metres further out: straight pieces, end to end. */
  const wing = (list: Box[], s0: number, s1: number, side: number, off: number, flare: number, hy: number, hz: number, y0: number): void => {
    const n = 6;
    const at = (t: number): { x: number; z: number; y: number } => {
      const p = beside(s1 + (s0 - s1) * t, 0);
      const q = beside(s1 + (s0 - s1) * t, side * (p.w / 2 + off + flare * t * (0.45 + 0.55 * t) + hz));
      return { x: q.x, z: q.z, y: index.nearest(q.x, q.z, 40, hit) ? hit.planeY : p.y };
    };
    for (let k = 0; k < n; k++) {
      const a = at(k / n);
      const b = at((k + 1) / n);
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      list.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + y0 + hy, z: (a.z + b.z) / 2, yaw: Math.atan2(-(b.z - a.z), b.x - a.x), hx: len / 2 + 0.12, hy, hz, pitch: Math.atan2(b.y - a.y, len) });
    }
  };
  const line = (list: Box[], from: number, to: number, side: number, off: number, want: number, hy: number, hz: number, y0: number): void => {
    const step = (to - from) / Math.max(1, Math.round((to - from) / want));
    for (let s = from; s < to - 0.01; s += step) {
      const m = s + step / 2;
      const p = beside(m, 0);
      const q = beside(m, side * (p.w / 2 + off + hz));
      if (!index.nearest(q.x, q.z, 40, hit)) continue;
      list.push({ x: q.x, y: hit.planeY + y0 + hy, z: q.z, yaw: q.yaw, hx: step / 2 + 0.06, hy, hz, pitch: Math.atan(d.grade[hit.i] ?? 0) });
    }
  };
  for (const z of d.zones) {
    const mid = (z.from + z.to) / 2;
    if (z.kind === 'bridge') {
      for (const side of [-1, 1]) {
        const a: Box[] = [];
        const m: Box[] = [];
        const b: Box[] = [];
        wing(a, z.from - F.rail.beforeM, z.from, side, F.rail.offM, F.rail.taperOutM, F.rail.heightM / 2, 0.12, 0);
        line(m, z.from, z.to, side, F.rail.offM, 2, F.rail.heightM / 2, 0.12, 0);
        wing(b, z.to + F.rail.beforeM, z.to, side, F.rail.offM, F.rail.taperOutM, F.rail.heightM / 2, 0.12, 0);
        // In one row from end to end (guards.ts makes one smooth face of it)
        out.rails.push(...a.reverse(), ...m, ...b);
      }
      const p = beside(mid, 0);
      out.waters.push({ x: p.x, y: p.y - F.bridge.depthM[baseOf(d.params.def.biome)] + F.bridge.waterM, z: p.z, yaw: p.yaw, along: z.to - z.from, across: F.bridge.reachM * 2, zone: z });
    } else if (z.kind === 'wade') {
      const p = beside(mid, 0);
      out.waters.push({ x: p.x, y: p.y + F.wade.waterM, z: p.z, yaw: p.yaw, along: z.to - z.from + 6, across: F.wade.reachM * 2, zone: z });
    } else if (z.kind === 'tunnel') {
      for (const side of [-1, 1]) {
        const a: Box[] = [];
        const m: Box[] = [];
        const b: Box[] = [];
        // The mouth: short wings that lead a car in instead of catching it
        wing(a, z.from - F.tunnel.wingM, z.from, side, F.tunnel.wallM, F.tunnel.flareM, 0.7, 0.35, -0.2);
        line(m, z.from, z.to, side, F.tunnel.wallM, 3, 2, 0.4, -0.4);
        wing(b, z.to + 8, z.to, side, F.tunnel.wallM, F.tunnel.flareM * 0.6, 0.7, 0.35, -0.2);
        out.walls.push(...a.reverse(), ...m, ...b);
      }
    } else if (z.kind === 'village') {
      const V = F.village;
      let n = 0;
      for (const side of [-1, 1]) {
        for (let s = z.from + 4; s < z.to - 4; s += rng.range(V.everyM[0], V.everyM[1])) {
          const hx = rng.range(V.halfM[0], V.halfM[1]);
          const hz = rng.range(V.halfM[0], V.halfM[1]) * 0.8;
          const floors = rng.chance(0.4) ? 2 : rng.chance(0.25) ? 3 : 1;
          const hy = (floors * V.floorM) / 2;
          const p0 = beside(s, 0);
          const p = beside(s, side * (p0.w / 2 + rng.range(V.offM[0], V.offM[1]) + hz));
          const reach = Math.hypot(hx, hz);
          // Not on another piece of road, and with room to the next house
          if (!index.nearest(p.x, p.z, 60, hit) || hit.dist - hit.width / 2 < reach * 0.8 + 3.2) continue;
          if (out.houses.some((h) => Math.hypot(h.x - p.x, h.z - p.z) < reach + Math.hypot(h.hx, h.hz) + 1)) continue;
          out.houses.push({ x: p.x, y: terrainHeightAt(t, p.x, p.z) + hy - 0.3, z: p.z, yaw: p.yaw, hx, hy, hz, roof: rng.range(1.4, 2.6), tint: rng.float(), sign: rng.chance(0.55) ? n++ : -1, side, floors });
        }
      }
      for (let s = z.from + 6, k = 0; s < z.to - 3; s += V.lampEveryM, k++) {
        const side = k % 2 ? 1 : -1;
        const p0 = beside(s, 0);
        const p = beside(s, side * (p0.w / 2 + V.lampOffM));
        if (!index.nearest(p.x, p.z, 40, hit) || hit.dist - hit.width / 2 < V.lampOffM * 0.8) continue;
        if (out.houses.some((h) => Math.hypot(h.x - p.x, h.z - p.z) < Math.max(h.hx, h.hz) + 0.6)) continue;
        out.lamps.push({ x: p.x, y: terrainHeightAt(t, p.x, p.z), z: p.z, yaw: p.yaw + (side > 0 ? Math.PI / 2 : -Math.PI / 2) });
      }
    }
  }
  for (const b of d.params.course?.marks.boulders ?? []) {
    const side = b.side === 'R' ? 1 : -1;
    const p0 = beside(b.s, 0);
    const r = rng.range(F.boulder.halfM[0], F.boulder.halfM[1]);
    const p = beside(b.s, side * (p0.w / 2 + F.boulder.offM + r));
    index.nearest(p.x, p.z, 40, hit);
    out.boulders.push({ x: p.x, y: hit.planeY + r * 0.62, z: p.z, yaw: p.yaw + rng.signed() * 0.5, hx: r * 1.15, hy: r * 0.85, hz: r });
  }
  return out;
}

/** Nothing grows or stands here: water, bridges, tunnels and houses keep their ground clear. */
export function zoneBlocks(f: Pick<Features, 'zones' | 'houses'>, s: number, edge: number, x: number, z: number): boolean {
  for (const q of f.zones) {
    if (s < q.from - 6 || s > q.to + 6) continue;
    if (q.kind === 'tunnel' && edge < F.tunnel.moundM + 2) return true;
    if ((q.kind === 'bridge' || q.kind === 'wade') && edge < F.bridge.reachM) return true;
    if (q.kind === 'village' && edge < 5) return true;
  }
  return f.houses.some((h) => Math.abs(h.x - x) < 9 && Math.abs(h.z - z) < 9 && Math.hypot(h.x - x, h.z - z) < Math.max(h.hx, h.hz) + 1.5);
}

/** Is this point over a sheet of water? */
export function inWater(w: Water, x: number, z: number, pad: number): boolean {
  const c = Math.cos(w.yaw);
  const s = -Math.sin(w.yaw);
  const dx = x - w.x;
  const dz = z - w.z;
  return Math.abs(dx * c + dz * s) < w.along / 2 + pad && Math.abs(-dx * s + dz * c) < w.across / 2 + pad;
}
