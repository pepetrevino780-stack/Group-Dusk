// The land beyond the track limit: hills, ridges, dunes, canyon walls, rivers and lakes. Inside the limit
// (and a cell beyond it) nothing changes, so what a car can touch is the same with or without it. Pure,
// seeded. The same function shapes the fine ground near the road and the coarse land out to the horizon.
import { CONFIG } from '../config';
import { fbm2, smoothstep, valueNoise2 } from '../core/noise';
import type { Biome } from '../types';
import type { Water } from './features';
import type { RoadIndex } from './roadIndex';
import { makeRoadHit } from './roadIndex';
import { sideEdge, type SideRoad } from './sideRoads';
import type { StageData } from './stageGen';
import { hIndex, terrainHeightAt, type TerrainData } from './terrain';

const G = CONFIG.land;

/** The shape of a place. Heights in metres above the valley the road runs in. */
export interface Land {
  hillsM: number;
  hillScaleM: number;
  /** Mountains further out. */
  ridgeM: number;
  ridgeScaleM: number;
  /** 0..1: slopes broken into steps this high (cliffs, terraces, strata). */
  steps: number;
  stepM: number;
  dunesM: number;
  /** Walls that rise beside the road from this far beyond its edge. */
  wallM: number;
  wallAtM: number;
  /** Walls all round, whatever way the land would open (caves). */
  closed?: boolean;
  /** Beyond the limit the ground falls away this deep (m); the walls stand on the far side. */
  pitM?: number;
}

export interface Lake {
  x: number;
  z: number;
  /** Surface height, radius. */
  y: number;
  r: number;
  /** Seed of its outline. */
  k: number;
}

/** A river on its way from the road: centre points with surface height and half width. */
export interface River {
  x: number[];
  z: number[];
  y: number[];
  half: number[];
}

/** Open water on one side of the whole map. */
export interface SeaSpec {
  /** Which way it lies (degrees: 0 = +X, 90 = +Z). None: only the sheet, whatever is lower than it is under it. */
  dir?: number;
  /** An island: water on every side of a lap. */
  round?: boolean;
  /** The other way round: a lake inside a lap (a crater). */
  inside?: boolean;
  /** A wide river: land again after this much water (m). */
  width?: number;
  /** Its level below the lowest point of the road (m). */
  below: number;
  /** The land ends this far beyond the road edge (m) ... */
  at: number;
  /** ... and goes down over this many metres: 7 a cliff, 40 a beach. */
  slope: number;
  /** Share of the horizon with islands (0..1). */
  islands?: number;
}

export interface Sea extends SeaSpec {
  y: number;
  dx: number;
  dz: number;
  /** Middle of the island. */
  cx: number;
  cz: number;
  /** The road of a lap, every few metres. */
  lap: ReadonlyArray<readonly [number, number]>;
}

export const hasShore = (o: SeaSpec): boolean => o.dir !== undefined || o.round === true || o.inside === true;

export function makeSea(o: SeaSpec, lowest: number, cx = 0, cz = 0, lap: Sea['lap'] = []): Sea {
  const a = ((o.dir ?? 0) * Math.PI) / 180;
  return { ...o, y: lowest - o.below, dx: Math.cos(a), dz: Math.sin(a), cx, cz, lap };
}

/** 0 inland .. 1 out on the water side of every road. (ox, oz): direction away from the road. */
export function seaward(o: Sea, x: number, z: number, ox: number, oz: number, open: number): number {
  if (!hasShore(o)) return 0;
  if (o.inside) {
    let within = false;
    for (let i = 0, j = o.lap.length - 1; i < o.lap.length; j = i++) {
      const [ax, az] = o.lap[i] ?? [0, 0];
      const [bx, bz] = o.lap[j] ?? [0, 0];
      if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) within = !within;
    }
    return within ? 1 : 0;
  }
  const n = Math.hypot(x - o.cx, z - o.cz) || 1;
  const d = o.round ? (ox * (x - o.cx) + oz * (z - o.cz)) / n : ox * o.dx + oz * o.dz;
  return o.width ? smoothstep(-0.18, 0.2, d) * smoothstep(0.2, 0.44, open) : smoothstep(0.02, 0.42, d) * smoothstep(0.42, 0.72, open);
}

/** How much lower the ground beside the road lies on the side of the water. */
const verge = (o: Sea, h: number, e: number): number => Math.min(3.2, Math.max(0, (h - o.y - 0.9) * 0.55)) * smoothstep(3, 13, e);

/** Height of the ground once the sea has taken its share. */
export function shoreAt(o: Sea, seed: number, x: number, z: number, h: number, e: number, s: number, from: number): number {
  if (!hasShore(o)) return h;
  // Inland the ground stays dry
  const dry = Math.max(h, o.y + 1.6 + Math.min(3, Math.max(0, e - from) * 0.05));
  if (s <= 0) return dry;
  const edge = Math.max(from + 1, o.at + 13 * valueNoise2(x / 46, z / 46, seed + 311) + 6 * valueNoise2(x / 17, z / 17, seed + 313));
  const k = smoothstep(edge, edge + o.slope, e) * (o.width ? 1 - smoothstep(edge + o.width, edge + o.width + o.slope * 1.6, e) : 1);
  // Hills stop at the coast: the view goes out over the water
  const low = Math.min(dry, o.y + Math.max(1.6, o.below * 0.8) + (o.below > 6 ? 4 : 1.2) * valueNoise2(x / 60, z / 60, seed + 315));
  let y = dry + (low - dry) * s * smoothstep(from, edge, e) * (o.width ? 1 - smoothstep(edge + o.width, edge + o.width + 40, e) : 1);
  y += (o.y - 5 - y) * k * s;
  if (o.islands) {
    const n = 0.5 + 0.5 * fbm2(x / 150, z / 150, seed + 317, 2, 0.5);
    y += 34 * smoothstep(1 - 0.5 * o.islands, 1.02 - 0.24 * o.islands, n) * smoothstep(120, 210, e) * s;
  }
  return y;
}

/** Flat ground somebody made for a building or a landmark. */
export interface Pad {
  x: number;
  z: number;
  r: number;
  /** Over how many metres it blends into the slope. */
  blend: number;
  y: number;
}

/** Mean height of the road round a point and how far outside the road's loops it lies (0 inside .. 1 out). */
export class LandBase {
  private readonly x: number[] = [];
  private readonly y: number[] = [];
  private readonly z: number[] = [];
  private readonly half: number;
  /** Results of the last at(). */
  h = 0;
  open = 1;
  dist = 0;
  /** Direction away from the road (unit length where there is one). */
  outX = 0;
  outZ = 0;

  constructor(d: StageData) {
    const step = Math.max(1, Math.round(CONFIG.terrain.baseSampleStepM / CONFIG.stage.sampleM));
    for (let i = 0; i < d.count; i += step) {
      this.x.push(d.pos[i * 3] ?? 0);
      this.y.push(d.pos[i * 3 + 1] ?? 0);
      this.z.push(d.pos[i * 3 + 2] ?? 0);
    }
    this.half = d.params.widthM / 2;
  }

  at(px: number, pz: number): void {
    const soft = CONFIG.terrain.baseSoftM ** 2;
    let sw = 0;
    let sy = 0;
    let ux = 0;
    let uz = 0;
    let uw = 0;
    let best = Infinity;
    for (let k = 0; k < this.x.length; k++) {
      const dx = (this.x[k] ?? 0) - px;
      const dz = (this.z[k] ?? 0) - pz;
      const d2 = dx * dx + dz * dz;
      const w = 1 / (d2 + soft);
      sw += w;
      sy += w * (this.y[k] ?? 0);
      const l = Math.sqrt(d2) + 1;
      ux += (dx / l) * w;
      uz += (dz / l) * w;
      uw += w;
      if (d2 < best) best = d2;
    }
    this.h = sy / sw;
    this.open = Math.hypot(ux, uz) / uw;
    const n = Math.hypot(ux, uz) || 1;
    this.outX = -ux / n;
    this.outZ = -uz / n;
    // The samples stand 24 m apart: on average the road is a little nearer than the nearest one
    this.dist = Math.max(0, Math.sqrt(Math.max(0, best - 48)) - this.half);
  }
}

/** Height added to the plain ground at a point `e` metres beyond the road edge. */
export function landLift(L: Land, seed: number, x: number, z: number, e: number, open: number, from: number): number {
  if (e <= from) return 0;
  const near = smoothstep(from, from + G.riseM, e);
  // Inside a bend the land stays low: the road on the far side is worth seeing
  const o = G.insideShare + (1 - G.insideShare) * smoothstep(G.open[0], G.open[1], open);
  const s = seed ^ 0x1a4d;
  // Some directions stay open valleys with a long view
  const gap = 0.3 + 0.7 * smoothstep(-0.28, 0.22, fbm2(x / 330, z / 330, s + 11, 2, 0.5));
  let h = L.hillsM * (0.5 + 0.5 * fbm2(x / L.hillScaleM, z / L.hillScaleM, s, 3, 0.5)) * near * o * (0.45 + 0.55 * gap);
  if (L.ridgeM > 0) {
    const a = 1 - Math.abs(valueNoise2(x / L.ridgeScaleM, z / L.ridgeScaleM, s + 3));
    const b = 1 - Math.abs(valueNoise2(x / (L.ridgeScaleM * 0.42), z / (L.ridgeScaleM * 0.42), s + 5));
    h += L.ridgeM * (a * a * 0.72 + b * b * 0.28) * smoothstep(from + 34, G.ridgeFullM, e) * gap * smoothstep(0.3, 0.7, open);
  }
  if (L.dunesM > 0) {
    // Long crests across the wind, steep on the lee side
    const p = (x * 0.8 + z * 0.6) / 46 + fbm2(x / 90, z / 90, s + 7, 2, 0.5) * 1.6;
    const f = p - Math.floor(p);
    const wave = f < 0.72 ? f / 0.72 : (1 - f) / 0.28;
    h += L.dunesM * wave * wave * (3 - 2 * wave) * near * (0.4 + 0.6 * (0.5 + 0.5 * valueNoise2(x / 120, z / 120, s + 9)));
  }
  if (L.wallM > 0) {
    const w = L.wallAtM + 9 * valueNoise2(x / 34, z / 34, s + 13);
    h += L.wallM * (0.72 + 0.28 * valueNoise2(x / 80, z / 80, s + 15)) * smoothstep(w, w + 13, e) * (L.closed ? 1 : smoothstep(0.32, 0.55, open) * (0.25 + 0.75 * smoothstep(0.3, 0.6, gap)));
  }
  if (L.steps > 0 && L.stepM > 0) {
    const q = h / L.stepM + 0.18 * valueNoise2(x / 27, z / 27, s + 17);
    const f = q - Math.floor(q);
    h += (((Math.floor(q) + smoothstep(0.62, 0.95, f)) * L.stepM - h) * L.steps) * smoothstep(0, L.stepM * 0.8, h);
  }
  h = Math.max(0, h);
  if (L.pitM) h -= L.pitM * (0.82 + 0.18 * valueNoise2(x / 40, z / 40, s + 19)) * smoothstep(from + 1, from + 15, e) * (1 - smoothstep(L.wallAtM - 14, L.wallAtM, e));
  return h;
}

/** From here on (m beyond the road edge) the ground may change: past the limit plus every cell that reaches back over it. */
export const freeFrom = (cell: number): number => CONFIG.boundary.resetM + 1 + cell * Math.SQRT2;

/** Raises the land in the finished grid. t.edge then also knows the alternative paths. */
export function shapeLand(t: TerrainData, base: LandBase, sides: readonly SideRoad[], L: Land, seed: number, sea: Sea | null = null): void {
  const from = freeFrom(t.cell);
  const every = 4;
  const gc = Math.ceil(t.ncols / every) + 1;
  const gr = Math.ceil(t.nrows / every) + 1;
  const open = new Float32Array(gc * gr);
  const wide = new Float32Array(sea ? gc * gr : 0);
  for (let c = 0; c < gc; c++) for (let r = 0; r < gr; r++) {
    base.at(t.minX + c * every * t.cell, t.minZ + r * every * t.cell);
    open[c * gr + r] = base.open;
    if (sea) wide[c * gr + r] = seaward(sea, t.minX + c * every * t.cell, t.minZ + r * every * t.cell, base.outX, base.outZ, base.open);
  }
  const reach = from + 90;
  const wideAt = (c: number, r: number): number => {
    const [c0, r0] = [Math.min(gc - 2, Math.floor(c / every)), Math.min(gr - 2, Math.floor(r / every))];
    const [fc, fr] = [c / every - c0, r / every - r0];
    const g = c0 * gr + r0;
    return ((wide[g] ?? 0) * (1 - fr) + (wide[g + 1] ?? 0) * fr) * (1 - fc) + ((wide[g + gr] ?? 0) * (1 - fr) + (wide[g + gr + 1] ?? 0) * fr) * fc;
  };
  for (let c = 0; c <= t.ncols; c++) {
    const x = t.minX + c * t.cell;
    const c0 = Math.min(gc - 2, Math.floor(c / every));
    const fc = c / every - c0;
    for (let r = 0; r <= t.nrows; r++) {
      const i = hIndex(t, r, c);
      const z = t.minZ + r * t.cell;
      const e = Math.min(t.edge[i] ?? 0, sides.length ? sideEdge(sides, x, z, reach) : Infinity);
      t.edge[i] = e;
      if (e <= from) {
        // Toward the water even the verge falls away: the road lies on a bank and looks out over it
        if (sea && e > 2.5) {
          const [h, s] = [t.heights[i] ?? 0, wideAt(c, r)];
          t.heights[i] = h - verge(sea, h, e) * s;
          if (sea.slope > 19) t.wet[i] = Math.max(t.wet[i] ?? 0, 0.5 * s * smoothstep(2, 8, e));
        }
        continue;
      }
      const r0 = Math.min(gr - 2, Math.floor(r / every));
      const fr = r / every - r0;
      const g = c0 * gr + r0;
      const mix = (a: Float32Array, miss: number): number => ((a[g] ?? miss) * (1 - fr) + (a[g + 1] ?? miss) * fr) * (1 - fc) + ((a[g + gr] ?? miss) * (1 - fr) + (a[g + gr + 1] ?? miss) * fr) * fc;
      t.heights[i] = (t.heights[i] ?? 0) + landLift(L, seed, x, z, e, mix(open, 1), from);
      if (sea) {
        const s = mix(wide, 0);
        t.heights[i] = (t.heights[i] ?? 0) - verge(sea, t.heights[i] ?? 0, from) * s * (1 - smoothstep(from + 20, from + 60, e));
        if (sea.slope > 19) t.wet[i] = Math.max(t.wet[i] ?? 0, 0.5 * s * (1 - smoothstep(from + 60, from + 90, e)));
        const h = shoreAt(sea, seed, x, z, t.heights[i] ?? 0, e, s, from);
        // Never in one step from the road's own ground
        t.heights[i] = (t.heights[i] ?? 0) + (h - (t.heights[i] ?? 0)) * smoothstep(from, from + 5, e);
        const up = (t.heights[i] ?? 0) - sea.y;
        if (hasShore(sea) && up < 3.4) t.wet[i] = Math.max(t.wet[i] ?? 0, 1 - Math.max(0, up) / 3.4);
      }
    }
  }
}

/** Lowers (or raises) the ground to `y` round a point; never where a car can be. */
function blendTo(t: TerrainData, x: number, z: number, reach: number, want: (d: number, h: number) => number): void {
  const from = freeFrom(t.cell);
  const c0 = Math.max(0, Math.floor((x - reach - t.minX) / t.cell));
  const c1 = Math.min(t.ncols, Math.ceil((x + reach - t.minX) / t.cell));
  const r0 = Math.max(0, Math.floor((z - reach - t.minZ) / t.cell));
  const r1 = Math.min(t.nrows, Math.ceil((z + reach - t.minZ) / t.cell));
  for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) {
    const i = hIndex(t, r, c);
    const k = smoothstep(from, from + 9, t.edge[i] ?? 0);
    if (k <= 0) continue;
    const h = t.heights[i] ?? 0;
    const dd = Math.hypot(t.minX + c * t.cell - x, t.minZ + r * t.cell - z);
    if (dd > reach) continue;
    t.heights[i] = h + (want(dd, h) - h) * k;
  }
}

export function stampPad(t: TerrainData, p: Pad): void {
  blendTo(t, p.x, p.z, p.r + p.blend, (d, h) => h + (p.y - h) * (1 - smoothstep(p.r, p.r + p.blend, d)));
}

/** Outline of a lake at angle a: bays and points. */
export function lakeRadius(l: Lake, a: number): number {
  return l.r * (1 + 0.16 * Math.sin(a * 2 + l.k) + 0.1 * Math.sin(a * 3 + l.k * 2.3) + 0.06 * Math.sin(a * 5 + l.k * 4.1));
}

/** Finds the way of a river from the road outward: away from every road, downhill where it can. */
function traceRiver(t: TerrainData, index: RoadIndex, sides: readonly SideRoad[], sx: number, sz: number, dx: number, dz: number, y: number, half: number, seed: number): River {
  const out: River = { x: [sx], z: [sz], y: [y], half: [half] };
  const hit = makeRoadHit();
  const step = 9;
  let a = Math.atan2(dz, dx);
  let [x, z, level] = [sx, sz, y];
  const from = freeFrom(t.cell);
  for (let n = 1; n < 46; n++) {
    let best = -Infinity;
    let ba = a;
    for (const turn of [-0.42, -0.28, -0.14, 0, 0.14, 0.28, 0.42]) {
      const b = a + turn;
      let clear = Infinity;
      for (const k of [1, 2.6]) {
        const px = x + Math.cos(b) * step * k;
        const pz = z + Math.sin(b) * step * k;
        const e = Math.min(index.nearest(px, pz, 90, hit) ? hit.dist - hit.width / 2 : 90, sideEdge(sides, px, pz, 80));
        clear = Math.min(clear, e);
      }
      const wander = valueNoise2(n / 5, 3.7, seed + 77);
      const score = Math.min(clear, 70) * 0.06 - Math.abs(turn - wander * 0.3) * 1.6 - terrainHeightAt(t, x + Math.cos(b) * step * 2, z + Math.sin(b) * step * 2) * 0.02;
      if (score > best) [best, ba] = [score, b];
    }
    a = ba;
    x += Math.cos(a) * step;
    z += Math.sin(a) * step;
    if (x < t.minX + 10 || z < t.minZ + 10 || x > t.minX + t.ncols * t.cell - 10 || z > t.minZ + t.nrows * t.cell - 10) break;
    const e = Math.min(index.nearest(x, z, 60, hit) ? hit.dist - hit.width / 2 : 60, sideEdge(sides, x, z, 60));
    // Off again before it reaches another stretch of road (its own first metres are beside the road anyway)
    if (n > 4 && e < from + half + 5) break;
    const w = half * (1 - 0.35 * smoothstep(0, 24, n));
    let low = level;
    for (const s of [-1, 1]) low = Math.min(low, terrainHeightAt(t, x - Math.sin(a) * s * (w + 8), z + Math.cos(a) * s * (w + 8)) - 0.7);
    level = Math.max(low, level - 1.6);
    out.x.push(x);
    out.z.push(z);
    out.y.push(level);
    out.half.push(w);
  }
  return out;
}

/** Rivers on from every bridge and water crossing; each long one ends in a lake. Digs their beds. */
/** Where the land falls away to the sea the river goes down with it, and ends in it. */
function toSea(t: TerrainData, r: River, sea: Sea): void {
  for (let k = 0; k < r.x.length; k++) {
    const g = terrainHeightAt(t, r.x[k] ?? 0, r.z[k] ?? 0);
    const before = r.y[k - 1] ?? Infinity;
    r.y[k] = Math.max(sea.y - 0.06, Math.min(r.y[k] ?? 0, before, g - 0.15));
    if (g > sea.y + 0.3 || k < 8) continue;
    r.y[k] = sea.y - 0.06;
    for (const a of [r.x, r.z, r.y, r.half]) a.length = Math.min(a.length, k + 1);
    return;
  }
}

export function carveRivers(t: TerrainData, index: RoadIndex, sides: readonly SideRoad[], waters: readonly Water[], biome: Biome, seed: number, sea: Sea | null = null): { rivers: River[]; lakes: Lake[] } {
  const rivers: River[] = [];
  const lakes: Lake[] = [];
  waters.forEach((w, n) => {
    const bridge = w.zone.kind === 'bridge';
    const reach = bridge ? CONFIG.features.bridge.reachM : CONFIG.features.wade.reachM;
    const half = bridge ? 11 : 9;
    for (const side of [-1, 1]) {
      // Across the road's direction
      const dx = Math.sin(w.yaw) * side;
      const dz = Math.cos(w.yaw) * side;
      const s = reach * 0.42;
      const r = traceRiver(t, index, sides, w.x + dx * s, w.z + dz * s, dx, dz, w.y - 0.04, half, seed + n * 31 + side);
      if (sea && hasShore(sea)) toSea(t, r, sea);
      if (r.x.length < 4) continue;
      rivers.push(r);
      const e = r.x.length - 1;
      const at = Math.hypot((r.x[e] ?? 0) - w.x, (r.z[e] ?? 0) - w.z);
      // (one that has reached the sea ends there)
      if (at > 92 && !(sea && hasShore(sea) && terrainHeightAt(t, r.x[e] ?? 0, r.z[e] ?? 0) < sea.y + 2)) lakes.push({ x: r.x[e] ?? 0, z: r.z[e] ?? 0, y: r.y[e] ?? 0, r: 24 + 9 * Math.abs(valueNoise2(n * 1.7, side, seed)), k: n * 2.1 + side });
    }
  });
  for (const r of rivers) digRiver(t, r, biome);
  for (const l of lakes) digLake(t, l);
  return { rivers, lakes };
}

function digRiver(t: TerrainData, r: River, biome: Biome): void {
  const bank = biome === 'forest' ? 19 : 15;
  const from = freeFrom(t.cell);
  const best = new Map<number, number>();
  for (let k = 0; k + 1 < r.x.length; k++) {
    for (const f of [0, 0.5]) {
      const x = (r.x[k] ?? 0) * (1 - f) + (r.x[k + 1] ?? 0) * f;
      const z = (r.z[k] ?? 0) * (1 - f) + (r.z[k + 1] ?? 0) * f;
      const y = (r.y[k] ?? 0) * (1 - f) + (r.y[k + 1] ?? 0) * f;
      const w = r.half[k] ?? 8;
      const reach = w + bank + 4;
      const c0 = Math.max(0, Math.floor((x - reach - t.minX) / t.cell));
      const c1 = Math.min(t.ncols, Math.ceil((x + reach - t.minX) / t.cell));
      const r0 = Math.max(0, Math.floor((z - reach - t.minZ) / t.cell));
      const r1 = Math.min(t.nrows, Math.ceil((z + reach - t.minZ) / t.cell));
      for (let c = c0; c <= c1; c++) for (let q = r0; q <= r1; q++) {
        const i = hIndex(t, q, c);
        if ((t.edge[i] ?? 0) <= from) continue;
        const dd = Math.hypot(t.minX + c * t.cell - x, t.minZ + q * t.cell - z);
        if (dd > reach) continue;
        // Bed, then a bank that climbs to the land: the lowest any part of the river asks for
        const want = dd < w ? y - 1.5 : y - 1.5 + (dd - w) * 0.42 + ((dd - w) / bank) ** 2 * 9;
        const old = best.get(i);
        if (old === undefined || want < old) best.set(i, want);
      }
    }
  }
  for (const [i, want] of best) {
    const h = t.heights[i] ?? 0;
    const k = smoothstep(from, from + 8, t.edge[i] ?? 0);
    if (want < h) t.heights[i] = h + (want - h) * k;
    t.wet[i] = Math.max(t.wet[i] ?? 0, k * Math.max(0, 1 - Math.max(0, want - (h - 1)) / 5));
  }
}

export function digLake(t: TerrainData, l: Lake): void {
  const from = freeFrom(t.cell);
  const reach = l.r * 1.35 + 30;
  const c0 = Math.max(0, Math.floor((l.x - reach - t.minX) / t.cell));
  const c1 = Math.min(t.ncols, Math.ceil((l.x + reach - t.minX) / t.cell));
  const r0 = Math.max(0, Math.floor((l.z - reach - t.minZ) / t.cell));
  const r1 = Math.min(t.nrows, Math.ceil((l.z + reach - t.minZ) / t.cell));
  for (let c = c0; c <= c1; c++) for (let q = r0; q <= r1; q++) {
    const i = hIndex(t, q, c);
    const k = smoothstep(from, from + 8, t.edge[i] ?? 0);
    if (k <= 0) continue;
    const dx = t.minX + c * t.cell - l.x;
    const dz = t.minZ + q * t.cell - l.z;
    const dd = Math.hypot(dx, dz) - lakeRadius(l, Math.atan2(dz, dx));
    if (dd > 30) continue;
    const h = t.heights[i] ?? 0;
    // Bed; a beach that rises slowly; a low rim where the land would be lower than the water
    const beach = l.y - 1.6 + Math.max(0, dd + 6) * 0.28;
    const top = beach + (Math.max(0, dd) / 30) ** 2 * 26;
    const rim = l.y + 1.8;
    const want = dd < -6 ? l.y - 1.6 : dd < 6 ? Math.min(Math.max(h, beach), top) : h < rim ? rim + (h - rim) * smoothstep(6, 30, dd) : Math.min(h, top);
    t.heights[i] = h + (want - h) * k;
    t.wet[i] = Math.max(t.wet[i] ?? 0, k * (1 - smoothstep(0, 14, dd)));
  }
}

/** The land from the edge of the fine grid out to the horizon: rings of ever bigger triangles. */
export interface OuterLand {
  positions: Float32Array;
  indices: Uint32Array;
  /** Metres beyond the road edge, per vertex. */
  edge: Float32Array;
  rings: number;
  around: number;
}

export function buildOuter(t: TerrainData, base: LandBase, L: Land, seed: number, sea: Sea | null = null): OuterLand {
  const from = freeFrom(t.cell);
  const loop: Array<readonly [number, number, number, number]> = [];
  const X1 = t.minX + t.ncols * t.cell;
  const Z1 = t.minZ + t.nrows * t.cell;
  const side = (x0: number, z0: number, x1: number, z1: number, nx: number, nz: number): void => {
    const n = Math.max(2, Math.round(Math.hypot(x1 - x0, z1 - z0) / G.outerStepM));
    for (let k = 0; k <= n; k++) loop.push([x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n, nx, nz]);
    // Round the corner to the next side
    for (const a of [0.25, 0.5, 0.75]) {
      const c = Math.cos((a * Math.PI) / 2);
      const s = Math.sin((a * Math.PI) / 2);
      loop.push([x1, z1, nx * c - nz * s, nx * s + nz * c]);
    }
  };
  side(t.minX, t.minZ, X1, t.minZ, 0, -1);
  side(X1, t.minZ, X1, Z1, 1, 0);
  side(X1, Z1, t.minX, Z1, 0, 1);
  side(t.minX, Z1, t.minX, t.minZ, -1, 0);
  const rings = G.outerRingsM.length;
  const around = loop.length;
  const positions = new Float32Array(rings * around * 3);
  const edge = new Float32Array(rings * around);
  const T = CONFIG.terrain;
  const noiseSeed = (seed ^ 0x5eed) >>> 0;
  G.outerRingsM.forEach((off, q) => {
    loop.forEach(([x0, z0, nx, nz], k) => {
      // Rings out there are not perfect rings
      const j = q > 2 ? off * (1 + 0.1 * valueNoise2(k * 0.7, q * 3.1, noiseSeed)) : off;
      const x = x0 + nx * j;
      const z = z0 + nz * j;
      base.at(x, z);
      const h = base.h + fbm2(x / T.noiseScaleM, z / T.noiseScaleM, noiseSeed, T.noiseOctaves, 0.5) * T.noiseAmpM + T.valleyBiasM + landLift(L, seed, x, z, base.dist, base.open, from);
      const y = sea ? shoreAt(sea, seed, x, z, h, base.dist, seaward(sea, x, z, base.outX, base.outZ, base.open), from) : h;
      const i = q * around + k;
      // The first ring lies under the edge of the fine ground, so no gap can show
      positions.set([x, off < 0 ? Math.min(y, terrainHeightAt(t, x, z)) - 2.5 : off === 0 ? Math.min(y, terrainHeightAt(t, x, z)) - 0.3 : y, z], i * 3);
      edge[i] = base.dist;
    });
  });
  const indices = new Uint32Array((rings - 1) * around * 6);
  let o = 0;
  for (let q = 0; q + 1 < rings; q++) for (let k = 0; k < around; k++) {
    const a = q * around + k;
    const b = q * around + ((k + 1) % around);
    const c = a + around;
    const e = b + around;
    // Upward for this winding (sides run clockwise seen from above)
    if ((q + k) % 2) indices.set([a, b, c, b, e, c], o);
    else indices.set([a, b, e, a, e, c], o);
    o += 6;
  }
  return { positions, indices, edge, rings, around };
}
