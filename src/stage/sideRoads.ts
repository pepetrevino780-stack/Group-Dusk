// Alternative paths: a second, narrower road that leaves the stage and joins it again further on.
// "cut" is the short way across a bend, "loop" swings out beside a straight (usually with a jump).
// Where a path overlaps the main road its surface is the main road's, just under it, so a car rolls
// from one to the other without a step. Pure (three.js math only); same arrays for mesh and collider.
import { CatmullRomCurve3, Vector3 } from 'three';
import { CONFIG } from '../config';
import { smoothstep } from '../core/noise';
import type { Biome, Ground, Surface } from '../types';
import { buildRoadChunks, type RoadChunk } from './road';
import { RoadIndex, makeRoadHit, type RoadHit, type RoadLine } from './roadIndex';
import { JUMP_LIP_H, chunkAt, type StageData } from './stageGen';
import { hIndex, terrainHeightAt, type TerrainData } from './terrain';

const SR = CONFIG.sideRoads;
const G = CONFIG.stage;

export interface SideRoadDef {
  kind: 'cut' | 'loop';
  /** Where it leaves and joins the main road (m along the centre line). */
  from: number;
  to: number;
  /** loop: how far out it swings (m, + = right). */
  bulge?: number;
  /** Jump lip, as a share of the path. */
  jump?: number;
  /** What it is made of (default: by biome). */
  ground?: Ground;
}

export interface SideRoad {
  def: SideRoadDef;
  line: SideLine;
  index: RoadIndex;
  chunk: RoadChunk;
  /** Leaves the main road to the right (1) or left (-1). */
  away: number;
}

export interface SideLine extends RoadLine {
  tan: Float32Array;
  up: Float32Array;
  /** Height added by the jump at each sample. */
  kick: Float32Array;
  chunkSurface: Surface[];
  chunkGround: Ground[];
  minRadius: number;
  maxGrade: number;
}

const SIDE_GROUND: Record<Biome, Ground> = { forest: 'dirt', desert: 'sand', snow: 'snow', city: 'loose', tunnel: 'loose', coast: 'sand', volcano: 'loose', savanna: 'dirt' };

const at = (a: Float32Array, i: number, k: number): number => a[i * 3 + k] ?? 0;

function sampleAt(d: StageData, s: number): number {
  let lo = 0;
  let hi = d.count - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if ((d.dist[m] ?? 0) <= s) lo = m;
    else hi = m - 1;
  }
  return lo;
}

/** 0..1 in one even swing (gentler than a smoothstep: the path leaves the road in a wide bend). */
const swing = (t: number): number => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, t)));

/** Centre line of a side road (its own height, not yet blended into the main road). */
export function sideLine(d: StageData, def: SideRoadDef): SideLine {
  const i0 = sampleAt(d, def.from);
  const i1 = sampleAt(d, def.to);
  const pts: Vector3[] = [];
  const P = (i: number): Vector3 => new Vector3(at(d.pos, i, 0), at(d.pos, i, 1), at(d.pos, i, 2));
  if (def.kind === 'cut') {
    const a = P(i0);
    const b = P(i1);
    const h = a.distanceTo(b) * SR.handle;
    const ta = new Vector3(at(d.tan, i0, 0), at(d.tan, i0, 1), at(d.tan, i0, 2));
    const tb = new Vector3(at(d.tan, i1, 0), at(d.tan, i1, 1), at(d.tan, i1, 2));
    const c1 = a.clone().addScaledVector(ta, h);
    const c2 = b.clone().addScaledVector(tb, -h);
    const n = 24;
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const q = 1 - t;
      pts.push(new Vector3().addScaledVector(a, q * q * q).addScaledVector(c1, 3 * q * q * t).addScaledVector(c2, 3 * q * t * t).addScaledVector(b, t * t * t));
    }
  } else {
    const n = Math.max(8, Math.round((def.to - def.from) / 9));
    for (let k = 0; k <= n; k++) {
      const u = k / n;
      const i = Math.round(i0 + (i1 - i0) * u);
      const lat = (def.bulge ?? 0) * swing(u / SR.ramp) * swing((1 - u) / SR.ramp);
      const rx = at(d.right, i, 0);
      const rz = at(d.right, i, 2);
      const rl = Math.hypot(rx, rz) || 1;
      pts.push(P(i).add(new Vector3((rx / rl) * lat, 0, (rz / rl) * lat)));
    }
  }
  const curve = new CatmullRomCurve3(pts, false, 'centripetal');
  curve.arcLengthDivisions = 400;
  const sp = curve.getSpacedPoints(Math.max(8, Math.round(curve.getLength() / G.sampleM)));
  const n = sp.length;
  const pos = new Float32Array(n * 3);
  const dist = new Float32Array(n);
  const kick = new Float32Array(n);
  sp.forEach((p, i) => {
    pos.set([p.x, p.y, p.z], i * 3);
    if (i > 0) dist[i] = (dist[i - 1] ?? 0) + p.distanceTo(sp[i - 1] ?? p);
  });
  const len = dist[n - 1] ?? 0;
  if (def.jump !== undefined) {
    const lip = def.jump * len;
    for (let i = 0; i < n; i++) {
      const s = dist[i] ?? 0;
      if (s > lip - G.jumpLipM && s <= lip) kick[i] = JUMP_LIP_H * SR.jumpMul * (1 - (lip - s) / G.jumpLipM) ** 2;
      else if (s > lip && s < lip + G.jumpLandM) kick[i] = JUMP_LIP_H * SR.jumpMul * (1 - (s - lip) / G.jumpLandM);
    }
  }
  const tan = new Float32Array(n * 3);
  const right = new Float32Array(n * 3);
  const up = new Float32Array(n * 3);
  const width = new Float32Array(n).fill(d.params.course ? SR.courseWidthM : SR.widthM);
  let minRadius = Infinity;
  let maxGrade = 0;
  let lastH = 0;
  const bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    const dx = at(pos, b, 0) - at(pos, a, 0);
    const dy = at(pos, b, 1) - at(pos, a, 1);
    const dz = at(pos, b, 2) - at(pos, a, 2);
    const hl = Math.hypot(dx, dz) || 1;
    const l = Math.hypot(hl, dy);
    tan.set([dx / l, dy / l, dz / l], i * 3);
    right.set([-dz / hl, 0, dx / hl], i * 3);
    up.set([0, 1, 0], i * 3);
    maxGrade = Math.max(maxGrade, Math.abs(dy) / hl);
    const h = Math.atan2(-dz, dx);
    if (i > 1 && i < n - 1) {
      const dh = Math.abs(Math.atan2(Math.sin(h - lastH), Math.cos(h - lastH)));
      minRadius = Math.min(minRadius, G.sampleM / Math.max(1e-6, dh));
    }
    lastH = h;
    bounds.minX = Math.min(bounds.minX, at(pos, i, 0));
    bounds.maxX = Math.max(bounds.maxX, at(pos, i, 0));
    bounds.minZ = Math.min(bounds.minZ, at(pos, i, 2));
    bounds.maxZ = Math.max(bounds.maxZ, at(pos, i, 2));
  }
  const ground = def.ground ?? SIDE_GROUND[d.params.def.biome];
  const main = d.chunkSurface[chunkAt(d, def.from)] ?? 'gravel';
  return { count: n, lengthM: len, closed: false, pos, tan, right, up, dist, width, kick, bounds, chunkSurface: [main === 'snow' ? 'snow' : 'gravel'], chunkGround: [ground], minRadius, maxGrade };
}

/** Height of the side road's surface at a point: the main road's plane beside it, its own further
 *  out. `own` = its own height there, `kick` = the jump. */
function blendY(main: RoadHit | null, near: number, own: number, kick: number): number {
  if (!main) return own + kick;
  const w = smoothstep(near, near + SR.blendM, main.dist - main.width / 2);
  return main.planeY + (own - main.planeY) * w + kick;
}

export function buildSideRoad(d: StageData, index: RoadIndex, def: SideRoadDef, near: number): SideRoad {
  const line = sideLine(d, def);
  const chunk = buildRoadChunks(line, true)[0] as RoadChunk;
  const hit = makeRoadHit();
  const cols = chunk.positions.length / 3 / line.count;
  for (let i = 0; i < line.count; i++) {
    for (let k = 0; k < cols; k++) {
      const v = (i * cols + k) * 3;
      const x = chunk.positions[v] ?? 0;
      const z = chunk.positions[v + 2] ?? 0;
      const own = at(line.pos, i, 1);
      const drop = own - (chunk.positions[v + 1] ?? 0); // the shoulder
      const found = index.nearest(x, z, 80, hit);
      const e = found ? hit.dist - hit.width / 2 : 99;
      const sink = SR.sinkM * (1 - smoothstep(0.5, 2.5, e));
      chunk.positions[v + 1] = blendY(found ? hit : null, near, own, line.kick[i] ?? 0) - sink - drop * smoothstep(0, 3, e);
    }
  }
  // Which side of the road it leaves to (+1 = right)
  const q = Math.min(line.count - 1, Math.round(line.count * 0.3));
  const away = index.nearest(at(line.pos, q, 0), at(line.pos, q, 2), 120, hit) && hit.lateral < 0 ? -1 : 1;
  return { def, line, index: new RoadIndex(line), chunk, away };
}

/** Shapes the ground under the side roads (after the main road has been stamped). */
export function stampSideRoads(t: TerrainData, index: RoadIndex, sides: readonly SideRoad[], near: number, far: number): void {
  const mh = makeRoadHit();
  const sh = makeRoadHit();
  for (const s of sides) {
    const b = s.line.bounds;
    const reach = SR.widthM / 2 + far + 1;
    const c0 = Math.max(0, Math.floor((b.minX - reach - t.minX) / t.cell));
    const c1 = Math.min(t.ncols, Math.ceil((b.maxX + reach - t.minX) / t.cell));
    const r0 = Math.max(0, Math.floor((b.minZ - reach - t.minZ) / t.cell));
    const r1 = Math.min(t.nrows, Math.ceil((b.maxZ + reach - t.minZ) / t.cell));
    for (let c = c0; c <= c1; c++) {
      for (let r = r0; r <= r1; r++) {
        const x = t.minX + c * t.cell;
        const z = t.minZ + r * t.cell;
        if (!s.index.nearest(x, z, reach, sh)) continue;
        const found = index.nearest(x, z, 80, mh);
        if (found && mh.dist - mh.width / 2 < near) continue; // the main road's own ground
        const k = 1 - smoothstep(near, far, sh.dist - sh.width / 2);
        if (k <= 0) continue;
        const kick = (s.line.kick[sh.i] ?? 0) * (1 - sh.t) + (s.line.kick[Math.min(s.line.count - 1, sh.i + 1)] ?? 0) * sh.t;
        const y = blendY(found ? mh : null, near, sh.planeY, kick) - G.roadAboveTerrainM;
        const i = hIndex(t, r, c);
        t.heights[i] = (t.heights[i] ?? 0) + (y - (t.heights[i] ?? 0)) * k;
        t.verge[i] = Math.max(t.verge[i] ?? 0, k);
        t.minH = Math.min(t.minH, t.heights[i] ?? 0);
        t.maxH = Math.max(t.maxH, t.heights[i] ?? 0);
      }
    }
  }
  for (const s of sides) pressDown(t, s);
}

/** Lowers any ground that would still show through the path (coarse cells, tight bends). */
function pressDown(t: TerrainData, s: SideRoad): void {
  const p = s.chunk.positions;
  const cols = p.length / 3 / s.line.count;
  for (let pass = 0; pass < 12; pass++) {
    let changed = false;
    for (let i = 0; i < s.line.count; i++) {
      for (let q = 0; q <= 8; q++) {
        const f = q / 8;
        const a = (i * cols + 1) * 3;
        const b = (i * cols + 2) * 3;
        const x = (p[a] ?? 0) + ((p[b] ?? 0) - (p[a] ?? 0)) * f;
        const y = (p[a + 1] ?? 0) + ((p[b + 1] ?? 0) - (p[a + 1] ?? 0)) * f;
        const z = (p[a + 2] ?? 0) + ((p[b + 2] ?? 0) - (p[a + 2] ?? 0)) * f;
        const over = terrainHeightAt(t, x, z) - (y - SR.clearGroundM);
        if (over <= 0) continue;
        changed = true;
        const c = Math.max(0, Math.min(t.ncols - 1, Math.floor((x - t.minX) / t.cell)));
        const r = Math.max(0, Math.min(t.nrows - 1, Math.floor((z - t.minZ) / t.cell)));
        for (const [dr, dc] of [[0, 0], [0, 1], [1, 0], [1, 1]] as const) {
          const k = hIndex(t, r + dr, c + dc);
          t.heights[k] = (t.heights[k] ?? 0) - over;
        }
      }
    }
    if (!changed) return;
  }
}

const _hit = makeRoadHit();
/** Metres past the edge of the nearest side road (negative = on it); Infinity when none is near. */
export function sideEdge(sides: readonly SideRoad[], x: number, z: number, maxR: number): number {
  let e = Infinity;
  for (const s of sides) {
    const b = s.line.bounds;
    if (x < b.minX - maxR || x > b.maxX + maxR || z < b.minZ - maxR || z > b.maxZ + maxR) continue;
    if (s.index.nearest(x, z, maxR, _hit)) e = Math.min(e, _hit.dist - _hit.width / 2);
  }
  return e;
}

/** Speed a car can carry at every sample: by the bends, braking in time for each (m/s). */
export function sideSpeeds(l: SideLine, latAcc: number, brake: number, min: number, max: number): Float32Array {
  const n = l.count;
  const out = new Float32Array(n);
  const w = 5; // samples each side: bends, not the wobble of single points
  const head = (i: number): number => Math.atan2(at(l.tan, i, 2), at(l.tan, i, 0));
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - w);
    const b = Math.min(n - 1, i + w);
    const d = head(b) - head(a);
    const curv = Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) / Math.max(1, (l.dist[b] ?? 0) - (l.dist[a] ?? 0));
    out[i] = Math.max(min, Math.min(max, Math.sqrt(latAcc / Math.max(1e-4, curv))));
  }
  for (let i = n - 2; i >= 0; i--) {
    const next = out[i + 1] ?? max;
    out[i] = Math.min(out[i] ?? max, Math.sqrt(next * next + 2 * brake * ((l.dist[i + 1] ?? 0) - (l.dist[i] ?? 0))));
  }
  return out;
}

/** Why a side road would not work here, or null when it is fine (used to choose them). */
export function sideRoadProblem(d: StageData, index: RoadIndex, def: SideRoadDef): string | null {
  const l = sideLine(d, def);
  if (l.minRadius < (d.params.course ? SR.courseMinRadiusM : SR.minRadiusM)) return 'tight';
  for (const z of d.zones) if (z.kind !== 'dust' && def.to > z.from - 25 && def.from < z.to + 25) return 'zone';
  if (l.maxGrade > SR.maxGrade) return 'steep';
  const hit = makeRoadHit();
  const mid = (def.from + def.to) / 2;
  const range = (def.to - def.from) / 2 + SR.clearOtherM + 14;
  let far = 0;
  let lastS = def.from;
  for (let i = 0; i < l.count; i++) {
    const x = at(l.pos, i, 0);
    const z = at(l.pos, i, 2);
    if (index.nearest(x, z, SR.clearOtherM, hit, mid, range)) return 'other road';
    if (!index.nearest(x, z, SR.maxOffM, hit)) return 'far';
    if (hit.s < lastS - 3 || hit.s < def.from - 3 || hit.s > def.to + 3) return 'order';
    if (hit.s - lastS > SR.maxSkipM) return 'skip';
    lastS = Math.max(lastS, hit.s);
    far = Math.max(far, hit.dist - hit.width / 2 - SR.widthM / 2);
  }
  return far < SR.minIslandM ? 'too close' : null;
}
