// What a rally brings along: grandstands, fan zones behind barriers, tents, vans, feather flags, a gantry over the
// start and the finish, fences, crash barriers, power lines. Everything stands past the track limit, where no
// car gets to. Pure, seeded; eventsVisual.ts draws it.
import { CONFIG } from '../config';
import { Rng } from '../core/rng';
import { group, marshal, watcher, type Group, type Watcher } from './crowd';
import { inWater } from './features';
import { makeRoadHit } from './roadIndex';
import { sideEdge } from './sideRoads';
import type { StagePhysics } from './stagePhysics';
import { sampleAtDist } from './stageGen';
import { inLake } from './scenery';
import { hIndex, terrainHeightAt } from './terrain';

export type EventKind = 'stand' | 'tent' | 'van' | 'feather' | 'screen' | 'gantry' | 'toilets' | 'banner';

export interface EventProp {
  kind: EventKind;
  x: number;
  y: number;
  z: number;
  /** Local +Z looks at the road. */
  yaw: number;
  /** Length along the road (stands, banners), span (gantry). */
  size: number;
  /** 0..1: colour. */
  tint: number;
}

/** A line of posts: points on the ground. */
export interface Row {
  kind: 'wood' | 'rail' | 'net' | 'wire' | 'pen';
  pts: Array<readonly [number, number, number]>;
}

export interface Events {
  props: EventProp[];
  rows: Row[];
  /** Who watches, stand by stand and zone by zone. */
  groups: Group[];
}

const E = CONFIG.events;
const Z = CONFIG.crowd.zone;
/** Benches of a grandstand: height and depth of each row (eventsVisual.ts builds them there). */
export const BENCH = { rows: 5, y: (r: number): number => 0.75 + r * 0.55, z: (r: number): number => 1.9 - r * 0.95, seatM: 0.72 } as const;

export function placeEvents(st: Pick<StagePhysics, 'data' | 'terrain' | 'features' | 'scenery' | 'index' | 'sides'>): Events {
  const d = st.data;
  const t = st.terrain;
  const biome = d.params.def.biome;
  const rng = new Rng((d.params.def.seed ^ 0xe7e7) >>> 0);
  const limit = CONFIG.boundary.resetM + 0.8;
  const props: EventProp[] = [];
  const rows: Row[] = [];
  const groups: Group[] = [];
  const weather = d.params.weather ?? 'clear';
  const edgeAt = (x: number, z: number): number => {
    const c = Math.round((x - t.minX) / t.cell);
    const r = Math.round((z - t.minZ) / t.cell);
    return c < 0 || r < 0 || c > t.ncols || r > t.nrows ? 0 : (t.edge[hIndex(t, r, c)] ?? 0);
  };
  const hit = makeRoadHit();
  /** Metres from the nearest road, to the centimetre. */
  const edge = (x: number, z: number): number => Math.min(st.index.nearest(x, z, 60, hit) ? hit.dist - hit.width / 2 : 60, sideEdge(st.sides, x, z, 40));
  const free = (x: number, z: number, pad: number): boolean => edgeAt(x, z) - t.cell * 0.72 > limit + pad && clear(x, z, pad);
  const clear = (x: number, z: number, pad: number): boolean =>
    !st.scenery.plots?.near(x, z, pad + 0.5) &&
    !st.scenery.clear.some((c) => !c.soft && !c.house && Math.hypot(c.x - x, c.z - z) < c.r + pad) &&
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
  const under = st.scenery.cave !== null;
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
    if (kind !== 'feather' && hi - lo > 2.6) return false;
    // (a stand is wide: not with its back in a house)
    if (kind === 'stand' && st.scenery.plots) for (const a of [-size / 2, 0, size / 2]) for (const b of [-2.7, 0, 2.4]) if (st.scenery.plots.near(p.x + Math.cos(p.yaw) * a + Math.sin(p.yaw) * b, p.z - Math.sin(p.yaw) * a + Math.cos(p.yaw) * b, 0.3)) return false;
    if (props.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < (kind === 'feather' ? 1.6 : 5 + (q.kind === 'stand' ? q.size / 2 : 0) + (kind === 'stand' ? size / 2 : 0)))) return false;
    props.push({ kind, x: p.x, y: kind === 'feather' ? terrainHeightAt(t, p.x, p.z) : lo + Math.min(0.6, (hi - lo) * 0.4), z: p.z, yaw: p.yaw, size, tint: rng.float() });
    return true;
  };
  /** A grandstand with its people on the benches. */
  const stand = (s: number, side: number, len: number): boolean => {
    if (!add('stand', s, side, E.standM, len, 3)) return false;
    const p = props[props.length - 1];
    if (!p) return false;
    const [cs, sn] = [Math.cos(p.yaw), Math.sin(p.yaw)];
    st.scenery.cave?.roof.rooms.push({ x: p.x, y: p.y, z: p.z, r: Math.max(12, len * 0.85), high: 12 });
    const people: Watcher[] = [];
    // Fuller in the middle and at the front
    for (let r = 0; r < BENCH.rows; r++) for (let q = 0; q < Math.floor(len / BENCH.seatM); q++) {
      const x = (q + 0.5) * BENCH.seatM - len / 2;
      if (!rng.chance(0.86 - 0.5 * Math.abs(x / len) - r * 0.06)) continue;
      const z = BENCH.z(r) - 0.14;
      people.push(watcher(rng, biome, weather, p.x + x * cs + z * sn, p.y + BENCH.y(r) - 0.24, p.z - x * sn + z * cs, p.yaw, true));
    }
    if (people.length) groups.push(group(people));
    return true;
  };
  /** A fan zone: barriers along the road, people in rows behind them, a marshal at the end. */
  const zone = (from: number, len: number, side: number): boolean => {
    const front: Array<readonly [number, number, number]> = [];
    const n = Math.round(len / Z.barrierM);
    for (let q = 0; q <= n; q++) {
      const p = spot(from + q * Z.barrierM, side, Z.frontM);
      const prev = front[front.length - 1];
      const ok = !tunnel(from + q * Z.barrierM, 8) && edge(p.x, p.z) > Z.frontM - 0.8 && clear(p.x, p.z, 0.1) && !props.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 2 + (o.kind === 'stand' ? o.size / 2 : 0));
      // (on the inside of a bend the points crowd together)
      if (ok && (!prev || Math.hypot(prev[0] - p.x, prev[2] - p.z) > Z.barrierM * 0.5)) front.push([p.x, terrainHeightAt(t, p.x, p.z), p.z]);
      else if (!ok && front.length > 3) break;
      else if (!ok) front.length = 0;
    }
    if (front.length < 4) return false;
    const people: Watcher[] = [];
    for (let i = 0; i + 1 < front.length; i++) {
      const [a, b] = [front[i] ?? [0, 0, 0], front[i + 1] ?? [0, 0, 0]];
      const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
      // Away from the road
      const mid = spot(from, side, 0);
      let [nx, nz] = [-(b[2] - a[2]) / l, (b[0] - a[0]) / l];
      if (nx * (a[0] - mid.x) + nz * (a[2] - mid.z) < 0) [nx, nz] = [-nx, -nz];
      for (let r = 0; r < Z.rows; r++) for (let q = 0; q < Math.floor(l / Z.apartM); q++) {
        if (!rng.chance(Z.fill - r * 0.17)) continue;
        const u = ((q + 0.5 + (r % 2) * 0.4) / Math.floor(l / Z.apartM)) * l + rng.signed() * 0.14;
        const back = Z.backM + r * Z.rowM + rng.signed() * 0.16;
        const [x, z] = [a[0] + ((b[0] - a[0]) / l) * u + nx * back, a[2] + ((b[2] - a[2]) / l) * u + nz * back];
        const y = terrainHeightAt(t, x, z);
        if (edge(x, z) < Z.frontM - 0.3 || !clear(x, z, 0.2) || Math.abs(y - a[1]) > 2.2) continue;
        people.push(watcher(rng, biome, weather, x, y, z, Math.atan2(-nx, -nz)));
      }
    }
    if (people.length < Z.least) return false;
    const e = front[rng.chance(0.5) ? 0 : front.length - 1];
    const near = e && people.reduce((m, p) => (Math.hypot(p.x - e[0], p.z - e[2]) < Math.hypot(m.x - e[0], m.z - e[2]) ? p : m));
    if (e && near) {
      // Beside the end of the barrier, in line with the first row
      const [fx, fz] = [Math.sin(near.yaw), Math.cos(near.yaw)];
      const along = (e[0] - near.x) * fz - (e[2] - near.z) * fx > 0 ? 1 : -1;
      const [x, z] = [e[0] + fz * along * 0.7 - fx * 0.3, e[2] - fx * along * 0.7 - fz * 0.3];
      if (edge(x, z) > Z.frontM - 0.4 && clear(x, z, 0.1)) people.push(marshal(rng, x, terrainHeightAt(t, x, z), z, near.yaw));
    }
    groups.push(group(people));
    rows.push({ kind: 'pen', pts: front });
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
      let stands = 0;
      for (const [q, off] of [14, 32, 52].entries()) if (stand(s + off * (side > 0 ? 1 : 0.9), side, E.standLen - q * 2)) {
        stands++;
        for (const e of [-1, 1]) add('feather', s + off + e * 9, side, E.flagsM, 1, 0.2);
      }
      // No room for a stand: behind a barrier
      if (!stands) zone(s + 8, 19, side);
      for (let q = 0; q < 6; q++) add('feather', s - 6 - q * 5, side, E.flagsM, 1, 0.2);
      if (!under) add('screen', s + 68, side, E.standM + 2, 1, 3);
      if (!under) for (let q = 0; q < 4; q++) add(rng.chance(0.62) ? 'tent' : 'van', s - 12 - q * 8, side, E.standM + 1 + rng.float() * 3, 1, 2.4);
      if (!under) add('toilets', s - 48, side, E.standM + 1, 1, 2);
    }
  }
  // Jumps and slow corners, the places worth a walk: a fan zone on the outside, flags, a tent; now and then a small stand.
  // The best ones first; nobody in between
  const spots: Array<readonly [s: number, out: number, worth: number]> = [];
  for (const j of d.params.jumps) spots.push([j + 18, 0, 0]);
  for (const n of d.notes) if (n.dir !== 'S' && n.severity <= 3) spots.push([n.distanceM + 14, n.dir === 'L' ? 1 : -1, n.severity]);
  const used: number[] = [];
  for (const [s, out] of spots.sort((a, b) => a[2] - b[2] || a[0] - b[0])) {
    if (used.length >= CONFIG.crowd.zones[biome]) break;
    if (used.some((u) => Math.abs(u - s) < E.gapM) || Math.abs(s - start) < 70 || Math.abs(s - finish) < 50) continue;
    let some = false;
    for (const side of out === 0 ? [-1, 1] : [out]) {
      const small = rng.chance(0.4) && stand(s + 7, side, 9);
      const len = rng.range(Z.lenM[0], Z.lenM[1]);
      if (!zone(small ? s - len + 1 : s - len / 2, len, side) && !small) continue;
      some = true;
      for (let q = 0; q < 3; q++) add('feather', s - 20 + q * 19, side, E.flagsM, 1, 0.2);
      if (!under && rng.chance(0.7)) add(rng.chance(0.5) ? 'tent' : 'van', s + 22, side, E.standM + 1 + rng.float() * 4, 1, 2.4);
      add('banner', s - len - 5, side, E.flagsM - 0.2, 6, 0.2);
    }
    if (some) used.push(s);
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
  if (!under) for (let s = 60; s < d.lengthM - 60; s += rng.range(110, 230)) {
    const side = rng.chance(0.5) ? 1 : -1;
    line(biome === 'snow' ? (rng.chance(0.5) ? 'net' : 'wood') : 'wood', s, s + rng.range(40, 110), side, E.fenceM, 3, 0.3);
  }
  const from = rng.range(0, 160);
  if (!under) line('wire', from, d.lengthM * rng.range(0.55, 1), rng.chance(0.5) ? 1 : -1, E.wireM, E.wireEveryM, 1);
  return { props, rows, groups };
}
