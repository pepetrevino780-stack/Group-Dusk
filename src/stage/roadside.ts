// Roadside dressing (pure, deterministic, visual only): marker posts and grass / pebbles. Close
// objects rushing past are the strongest cue of speed. Nothing here has a collider: posts are
// knocked over by cars. The people who watch: crowd.ts.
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
  const yawAt = (i: number): number => Math.atan2(-(d.tan[i * 3 + 2] ?? 0), d.tan[i * 3] ?? 1);

  const posts = new Build();
  const every = Math.round(R.posts.everyM / ds);
  // (a town has lamps and bollards instead: streets.ts)
  if (!st.scenery.scene.street) for (let i = every; i < d.count - 1; i += every) {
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

  return { posts: posts.done(), tufts: tufts.done() };
}
