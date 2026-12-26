// Roadside dressing (pure, deterministic, visual only): marker posts, grass / pebbles and
// spectators. Close objects rushing past are the strongest cue of speed. Nothing here has a
// collider: posts are knocked over by cars and spectators step back.
import { CONFIG } from '../config';
import { Rng } from '../core/rng';
import type { StagePhysics } from './stagePhysics';
import { zoneAt } from './stageGen';
import { makeRoadHit } from './roadIndex';
import { sideEdge } from './sideRoads';
import { terrainHeightAt } from './terrain';

const R = CONFIG.roadside;

export interface PropSet {
  count: number;
  /** x, y, z per item. */
  pos: Float32Array;
  yaw: Float32Array;
  scale: Float32Array;
  /** 0..1 random per item (colour, animation phase). */
  tint: Float32Array;
  /** Stage sample the item stands beside. */
  sample: Int32Array;
}

export interface Roadside {
  posts: PropSet;
  tufts: PropSet;
  people: PropSet;
}

class Build {
  readonly p: number[] = [];
  readonly yaw: number[] = [];
  readonly scale: number[] = [];
  readonly tint: number[] = [];
  readonly sample: number[] = [];
  add(x: number, y: number, z: number, yaw: number, scale: number, tint: number, sample: number): void {
    this.p.push(x, y, z);
    this.yaw.push(yaw);
    this.scale.push(scale);
    this.tint.push(tint);
    this.sample.push(sample);
  }
  done(): PropSet {
    return { count: this.yaw.length, pos: Float32Array.from(this.p), yaw: Float32Array.from(this.yaw), scale: Float32Array.from(this.scale), tint: Float32Array.from(this.tint), sample: Int32Array.from(this.sample) };
  }
}

export function buildRoadside(st: StagePhysics): Roadside {
  const d = st.data;
  const rng = new Rng((d.params.def.seed ^ 0x70ad51de) >>> 0);
  const hit = makeRoadHit();
  const ds = CONFIG.stage.sampleM;

  const barrier = (i: number, side: number): boolean => {
    const s = d.dist[i] ?? 0;
    if (zoneAt(d, s, 4)) return true; // bridges, tunnels, water, villages look after themselves
    return d.params.barriers.some((b) => s > b.from - 3 && s < b.to + 3 && (b.side === 'R' ? 1 : -1) === side);
  };
  /** Ground point `off` metres beyond the road edge, or null if another piece of road is there. */
  const spot = (i: number, side: number, off: number, clear: number): readonly [number, number, number] | null => {
    const k = i * 3;
    const lat = side * ((d.width[i] ?? 6) / 2 + off);
    const h = Math.hypot(d.right[k] ?? 0, d.right[k + 2] ?? 1) || 1;
    const x = (d.pos[k] ?? 0) + ((d.right[k] ?? 0) / h) * lat;
    const z = (d.pos[k + 2] ?? 0) + ((d.right[k + 2] ?? 1) / h) * lat;
    if (!st.index.nearest(x, z, 40, hit) || Math.min(hit.dist - hit.width / 2, sideEdge(st.sides, x, z, 20)) < clear) return null;
    return [x, terrainHeightAt(st.terrain, x, z), z];
  };
  const treeNear = (x: number, z: number, r: number): boolean => {
    const t = st.trees;
    for (let i = 0; i < t.count; i++) {
      if ((t.edgeDist[i] ?? 99) > R.people.farM + 3) continue;
      const dx = (t.pos[i * 3] ?? 0) - x;
      const dz = (t.pos[i * 3 + 2] ?? 0) - z;
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  };
  const yawAt = (i: number): number => Math.atan2(-(d.tan[i * 3 + 2] ?? 0), d.tan[i * 3] ?? 1);

  const posts = new Build();
  const every = Math.round(R.posts.everyM / ds);
  for (let i = every; i < d.count - 1; i += every) {
    for (const side of [-1, 1]) {
      if (barrier(i, side)) continue;
      const p = spot(i, side, R.posts.edgeM, R.posts.edgeM * 0.8);
      if (p) posts.add(p[0], p[1], p[2], yawAt(i), 1, side < 0 ? 0 : 1, i);
    }
  }

  const tufts = new Build();
  for (let i = 2; i < d.count - 2; i++) {
    for (const side of [-1, 1]) {
      if (!rng.chance(R.tufts.chance)) continue;
      const zone = zoneAt(d, d.dist[i] ?? 0, 2);
      if (zone && zone.kind !== 'dust') continue;
      const p = spot(i, side, rng.range(R.tufts.nearM, R.tufts.farM), R.tufts.nearM * 0.9);
      const yaw = rng.float() * Math.PI * 2;
      const sc = rng.range(R.tufts.scale[0], R.tufts.scale[1]);
      const tint = rng.float();
      if (p) tufts.add(p[0], p[1] - 0.04, p[2], yaw, sc, tint, i);
    }
  }

  // Crowds: start, finish, jumps and the slow corners.
  const people = new Build();
  const spots: number[] = [d.startLineIndex, d.gates[d.gates.length - 1] ?? d.count - 1];
  for (const j of d.params.jumps) spots.push(Math.round((j + 10) / ds));
  for (const n of d.notes) if (n.dir !== 'S' && n.severity <= R.people.maxSeverity) spots.push(Math.round((n.distanceM + 12) / ds));
  const used: number[] = [];
  for (const c of spots) {
    if (used.some((u) => Math.abs(u - c) * ds < R.people.gapM)) continue;
    used.push(c);
    for (const side of [-1, 1]) {
      const n = rng.int(R.people.group[0], R.people.group[1]);
      for (let k = 0; k < n; k++) {
        const i = c + rng.int(-R.people.spreadSamples, R.people.spreadSamples);
        const off = rng.range(R.people.nearM, R.people.farM);
        const sc = rng.range(0.9, 1.12);
        const tint = rng.float();
        if (i < 2 || i > d.count - 3 || barrier(i, side)) continue;
        const p = spot(i, side, off, R.people.nearM * 0.9);
        if (!p || treeNear(p[0], p[2], 1.3)) continue;
        // Face the road.
        const kk = i * 3;
        const fx = -(d.right[kk] ?? 0) * side;
        const fz = -(d.right[kk + 2] ?? 1) * side;
        people.add(p[0], p[1], p[2], Math.atan2(-fz, fx) + (tint - 0.5) * 0.6, sc, tint, i);
      }
    }
  }
  return { posts: posts.done(), tufts: tufts.done(), people: people.done() };
}
