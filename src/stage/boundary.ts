// Track limits: where the boundary runs beside the road and whether a car is past it. Pure
// (no Three/DOM). The drawn line and the reset use the same distance to the nearest road, so a
// car is never sent back without having crossed a visible line.
import { CONFIG } from '../config';
import type { ProgressTracker } from './progress';
import { makeRoadHit, type RoadHit, type RoadIndex } from './roadIndex';
import { sideEdge, type SideRoad } from './sideRoads';
import type { StagePhysics } from './stagePhysics';
import { zoneAt } from './stageGen';
import { terrainHeightAt } from './terrain';

const B = CONFIG.boundary;

/** One unbroken stretch of boundary: x, y, z per point. */
export type BoundaryRun = Float32Array;

/** Metres past the road edge of the nearest stretch of road (cheap while near the tracked one). */
export function trackLimitEdge(p: ProgressTracker, index: RoadIndex, x: number, z: number, hit: RoadHit, sides: readonly SideRoad[] = []): number {
  if (p.edge <= B.warnM) return p.edge;
  // Beside another part of the stage (hairpins, crossings): that road counts too.
  const side = sideEdge(sides, x, z, B.searchM);
  return Math.min(side, index.nearest(x, z, B.searchM, hit) ? Math.min(p.edge, hit.dist - hit.width / 2) : p.edge);
}

export function buildBoundary(st: StagePhysics): BoundaryRun[] {
  const d = st.data;
  const hit = makeRoadHit();
  const runs: BoundaryRun[] = [];
  let cur: number[] = [];
  const flush = (): void => {
    if (cur.length >= 6) runs.push(Float32Array.from(cur));
    cur = [];
  };
  const add = (x: number, z: number): void => {
    // No tape through a river, a tunnel or a village
    if (d.zones.length && st.index.nearest(x, z, B.searchM, hit)) {
      const q = zoneAt(d, hit.s, 3);
      if (q && q.kind !== 'dust') {
        flush();
        return;
      }
    }
    // Offsets that fold over in tight corners or land beside another stretch are not the limit.
    const e = st.index.nearest(x, z, B.searchM, hit) ? hit.dist - hit.width / 2 : Infinity;
    if (Math.min(e, sideEdge(st.sides, x, z, B.searchM)) < B.edgeM - B.foldM) return;
    const n = cur.length;
    if (n >= 3) {
      const gap = Math.hypot(x - (cur[n - 3] ?? 0), z - (cur[n - 1] ?? 0));
      if (gap < B.stepM * 0.5) return;
      if (gap > B.joinM) flush();
    }
    cur.push(x, terrainHeightAt(st.terrain, x, z), z);
  };
  const beside = (i: number, side: number): void => {
    const k = i * 3;
    const h = Math.hypot(d.right[k] ?? 0, d.right[k + 2] ?? 1) || 1;
    const lat = (side * ((d.width[i] ?? 6) / 2 + B.edgeM)) / h;
    add((d.pos[k] ?? 0) + (d.right[k] ?? 0) * lat, (d.pos[k + 2] ?? 0) + (d.right[k + 2] ?? 1) * lat);
  };
  /** Half circle round an open end of the road, from side `from` to the other. */
  const cap = (i: number, from: number, dir: number): void => {
    const k = i * 3;
    const r = (d.width[i] ?? 6) / 2 + B.edgeM;
    const h = Math.hypot(d.right[k] ?? 0, d.right[k + 2] ?? 1) || 1;
    const rx = (d.right[k] ?? 0) / h;
    const rz = (d.right[k + 2] ?? 1) / h;
    const t = Math.hypot(d.tan[k] ?? 1, d.tan[k + 2] ?? 0) || 1;
    const tx = ((d.tan[k] ?? 1) / t) * dir;
    const tz = ((d.tan[k + 2] ?? 0) / t) * dir;
    const n = Math.ceil((Math.PI * r) / B.stepM);
    for (let j = 1; j < n; j++) {
      const a = (Math.PI * j) / n;
      const c = Math.cos(a) * from * r;
      const s = Math.sin(a) * r;
      add((d.pos[k] ?? 0) + rx * c + tx * s, (d.pos[k + 2] ?? 0) + rz * c + tz * s);
    }
  };
  const n = d.count;
  for (let i = 0; i < n; i++) beside(i, 1);
  if (d.closed) {
    beside(0, 1);
    flush();
  } else cap(n - 1, 1, 1);
  for (let i = n - 1; i >= 0; i--) beside(i, -1);
  if (d.closed) beside(n - 1, -1);
  else {
    cap(0, -1, -1);
    beside(0, 1);
  }
  flush();
  // Outside of the alternative paths
  for (const s of st.sides) {
    const l = s.line;
    for (const side of [1, -1]) {
      for (let i = 0; i < l.count; i++) {
        const lat = side * ((l.width[i] ?? 6) / 2 + B.edgeM);
        add((l.pos[i * 3] ?? 0) + (l.right[i * 3] ?? 0) * lat, (l.pos[i * 3 + 2] ?? 0) + (l.right[i * 3 + 2] ?? 0) * lat);
      }
      flush();
    }
  }
  return runs;
}
