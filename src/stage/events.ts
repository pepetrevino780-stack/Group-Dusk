// What a rally brings along: grandstands, crowds behind the tape, tents, vans, feather flags, a gantry over the
// start and the finish, fences, crash barriers, power lines. Everything stands past the track limit, where no
// car gets to. Pure, seeded; eventsVisual.ts draws it.
import { CONFIG } from '../config';
import { Rng } from '../core/rng';
import { inWater } from './features';
import type { StagePhysics } from './stagePhysics';
import { sampleAtDist } from './stageGen';
import { inLake } from './scenery';
import { hIndex, terrainHeightAt } from './terrain';

export type EventKind = 'stand' | 'tent' | 'van' | 'feather' | 'screen' | 'gantry' | 'fans' | 'toilets' | 'banner';

export interface EventProp {
  kind: EventKind;
  x: number;
  y: number;
  z: number;
  /** Local +Z looks at the road. */
  yaw: number;
  /** Length along the road (stands, banners), span (gantry), number (fans). */
  size: number;
  /** 0..1: colour. */
  tint: number;
}

/** A line of posts: points on the ground. */
export interface Row {
  kind: 'wood' | 'rail' | 'net' | 'wire';
  pts: Array<readonly [number, number, number]>;
}

export interface Events {
  props: EventProp[];
  rows: Row[];
}

const E = CONFIG.events;

export function placeEvents(st: Pick<StagePhysics, 'data' | 'terrain' | 'features' | 'scenery'>): Events {
  const d = st.data;
  const t = st.terrain;
  const biome = d.params.def.biome;
  const rng = new Rng((d.params.def.seed ^ 0xe7e7) >>> 0);
  const limit = CONFIG.boundary.resetM + 0.8;
  const props: EventProp[] = [];
  const rows: Row[] = [];
  const edgeAt = (x: number, z: number): number => {
    const c = Math.round((x - t.minX) / t.cell);
    const r = Math.round((z - t.minZ) / t.cell);
    return c < 0 || r < 0 || c > t.ncols || r > t.nrows ? 0 : (t.edge[hIndex(t, r, c)] ?? 0);
  };
  const free = (x: number, z: number, pad: number): boolean =>
    edgeAt(x, z) - t.cell * 0.72 > limit + pad &&
    !st.scenery.clear.some((c) => !c.soft && Math.hypot(c.x - x, c.z - z) < c.r + pad) &&
    !inLake(st.scenery.lakes, x, z, pad + 1) &&
    !st.features.waters.some((w) => inWater(w, x, z, pad + 3)) &&
    !st.features.houses.some((h) => Math.hypot(h.x - x, h.z - z) < Math.hypot(h.hx, h.hz) + pad + 1);
  /** Point `off` beyond the road edge at distance s, looking back at it. */
  const spot = (s: number, side: number, off: number): { x: number; z: number; yaw: number } => {
    const len = d.lengthM;
    const i = sampleAtDist(d, d.closed ? ((s % len) + len) % len : Math.max(0, Math.min(len, s)));
    const k = i * 3;
    const l = Math.hypot(d.right[k] ?? 0, d.right[k + 2] ?? 1) || 1;
    const [rx, rz] = [((d.right[k] ?? 0) / l) * side, ((d.right[k + 2] ?? 1) / l) * side];
    const o = (d.width[i] ?? 10) / 2 + off;
    return { x: (d.pos[k] ?? 0) + rx * o, z: (d.pos[k + 2] ?? 0) + rz * o, yaw: Math.atan2(-rx, -rz) };
  };
  const tunnel = (s: number, pad: number): boolean => d.zones.some((z) => (z.kind === 'tunnel' || z.kind === 'bridge') && s > z.from - pad && s < z.to + pad);
  const add = (kind: EventKind, s: number, side: number, off: number, size: number, pad: number): boolean => {
    if (tunnel(s, 14)) return false;
    const p = spot(s, side, off);
    if (!free(p.x, p.z, pad)) return false;
    // Not on a slope it could not stand on, not on top of another
    let [lo, hi] = [Infinity, -Infinity];
    const w = Math.max(2, kind === 'stand' ? size / 2 : 3);
    for (const [a, b] of [[-w, 0], [w, 0], [0, -3], [0, 3]] as const) {
      const h = terrainHeightAt(t, p.x + Math.cos(p.yaw) * a + Math.sin(p.yaw) * b, p.z - Math.sin(p.yaw) * a + Math.cos(p.yaw) * b);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    if (kind !== 'feather' && kind !== 'fans' && hi - lo > 2.6) return false;
    if (props.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < (kind === 'feather' || kind === 'fans' ? 1.6 : 5 + (q.kind === 'stand' ? q.size / 2 : 0) + (kind === 'stand' ? size / 2 : 0)))) return false;
    props.push({ kind, x: p.x, y: kind === 'feather' || kind === 'fans' ? terrainHeightAt(t, p.x, p.z) : lo + Math.min(0.6, (hi - lo) * 0.4), z: p.z, yaw: p.yaw, size, tint: rng.float() });
    return true;
  };

  // Start and finish: the big places
  const start = d.dist[d.startLineIndex] ?? 0;
  const finish = d.closed ? start : (d.dist[d.gates[d.gates.length - 1] ?? d.count - 1] ?? d.lengthM);
  for (const s of d.closed ? [start] : [start, finish]) {
    const i = sampleAtDist(d, s) * 3;
    const w = (d.width[i / 3] ?? 12) + 2 * E.gantryM;
    const a = spot(s, 1, E.gantryM);
    const b = spot(s, -1, E.gantryM);
    // Not through the houses of a town
    const walls = st.features.houses.some((h) => {
      const f = Math.max(0, Math.min(1, ((h.x - a.x) * (b.x - a.x) + (h.z - a.z) * (b.z - a.z)) / ((b.x - a.x) ** 2 + (b.z - a.z) ** 2 || 1)));
      return Math.hypot(a.x + (b.x - a.x) * f - h.x, a.z + (b.z - a.z) * f - h.z) < Math.hypot(h.hx, h.hz) + 1.5;
    });
    if (!walls && edgeAt(a.x, a.z) > CONFIG.boundary.edgeM && edgeAt(b.x, b.z) > CONFIG.boundary.edgeM && !tunnel(s, 30)) {
      props.push({ kind: 'gantry', x: d.pos[i] ?? 0, y: d.pos[i + 1] ?? 0, z: d.pos[i + 2] ?? 0, yaw: Math.atan2(-(d.tan[i] ?? 1), -(d.tan[i + 2] ?? 0)), size: w, tint: s === start ? 0 : 1 });
    }
    for (const side of [-1, 1]) {
      for (const [q, off] of [14, 32, 52].entries()) if (add('stand', s + off * (side > 0 ? 1 : 0.9), side, E.standM, E.standLen - q * 2, 3)) for (const e of [-1, 1]) add('feather', s + off + e * 9, side, E.flagsM, 1, 0.2);
      for (let q = 0; q < 6; q++) add('feather', s - 6 - q * 5, side, E.flagsM, 1, 0.2);
      add('screen', s + 68, side, E.standM + 2, 1, 3);
      for (let q = 0; q < 4; q++) add(rng.chance(0.62) ? 'tent' : 'van', s - 12 - q * 8, side, E.standM + 1 + rng.float() * 3, 1, 2.4);
      add('toilets', s - 48, side, E.standM + 1, 1, 2);
    }
  }
  // Jumps and slow corners: people, a tent, flags; now and then a small stand
  const spots: Array<readonly [number, number]> = [];
  for (const j of d.params.jumps) spots.push([j + 18, 0]);
  for (const n of d.notes) if (n.dir !== 'S' && n.severity <= 3) spots.push([n.distanceM + 14, n.dir === 'L' ? 1 : -1]);
  let last = -Infinity;
  for (const [s, out] of spots.sort((a, b) => a[0] - b[0])) {
    if (s - last < E.gapM || Math.abs(s - start) < 70 || Math.abs(s - finish) < 50) continue;
    last = s;
    for (const side of out === 0 ? [-1, 1] : [out]) {
      if (rng.chance(0.45)) add('stand', s + 6, side, E.standM, 9, 3);
      for (let q = 0; q < 4; q++) add('fans', s - 14 + q * 8 + rng.signed() * 3, side, E.flagsM + 0.6 + rng.float() * 2, rng.int(3, 7), 0.4);
      for (let q = 0; q < 3; q++) add('feather', s - 20 + q * 19, side, E.flagsM, 1, 0.2);
      if (rng.chance(0.7)) add(rng.chance(0.5) ? 'tent' : 'van', s + 22, side, E.standM + 1 + rng.float() * 4, 1, 2.4);
      add('banner', s - 4, side, E.flagsM - 0.2, 6, 0.2);
    }
  }
  // Fences, barriers and wires along the way
  const line = (kind: Row['kind'], from: number, to: number, side: number, off: number, step: number, pad: number): void => {
    let pts: Row['pts'] = [];
    const flush = (): void => {
      if (pts.length > 2) rows.push({ kind, pts });
      pts = [];
    };
    for (let s = from; s <= to; s += step) {
      const p = spot(s, side, off);
      const prev = pts[pts.length - 1];
      if (tunnel(s, 10) || !free(p.x, p.z, pad) || (prev && Math.hypot(prev[0] - p.x, prev[2] - p.z) < step * 0.35)) flush();
      else pts.push([p.x, terrainHeightAt(t, p.x, p.z), p.z]);
    }
    flush();
  };
  for (const n of d.notes) if (n.dir !== 'S' && n.severity <= 2) line('rail', n.distanceM - 10, n.distanceM + 46, n.dir === 'L' ? 1 : -1, E.railM, 4, 0);
  for (let s = 60; s < d.lengthM - 60; s += rng.range(110, 230)) {
    const side = rng.chance(0.5) ? 1 : -1;
    line(biome === 'snow' ? (rng.chance(0.5) ? 'net' : 'wood') : 'wood', s, s + rng.range(40, 110), side, E.fenceM, 3, 0.3);
  }
  const from = rng.range(0, 160);
  line('wire', from, d.lengthM * rng.range(0.55, 1), rng.chance(0.5) ? 1 : -1, E.wireM, E.wireEveryM, 1);
  return { props, rows };
}
