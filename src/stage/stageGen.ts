// Centerline + per-sample frames from a seed (CLAUDE.md section 10, steps 1-2, 6-8).
// Deterministic: only core/rng.ts randomness, never Math.random(). Uses three.js MATH only
// (CatmullRomCurve3, Vector3), so it runs headless in Vitest.
//
// Frames: the road's lateral axis is kept horizontal (world-up frame, then banked), instead of
// Frenet / parallel transport. Grades are <= 12% (jump lips ~14%), so the tangent is never
// near vertical and the frame cannot flip or twist on straights. See NOTES "Phase 5".
import { SIDE_ROADS } from './sideRoadTable';
import { CatmullRomCurve3, Matrix4, Quaternion, Vector3 } from 'three';
import { CONFIG } from '../config';
import { Rng } from '../core/rng';
import type { Ground, PaceNote, Surface } from '../types';
import type { Zone } from './course';
import { openUp } from './openUp';
import { buildPaceNotes } from './paceNotes';
import type { LoopShape, Piece, StageParams, WalkParams } from './stages';
import type { Pose } from '../car/vehicle';

const G = CONFIG.stage;
const DEG = Math.PI / 180;
const DEFAULT_LOOP: LoopShape = { aspect: 1.3, wobble: 0.1, heightAmpM: 3, points: 16 };

export interface StageBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface StageData {
  params: StageParams;
  count: number;
  lengthM: number;
  closed: boolean;
  /** Per-sample vectors, 3 floats each. right/up are banked (road surface frame). */
  pos: Float32Array;
  tan: Float32Array;
  right: Float32Array;
  up: Float32Array;
  dist: Float32Array;
  curvature: Float32Array; // 1/m, + = left
  vcurv: Float32Array; // 1/m, - = crest
  grade: Float32Array;
  bank: Float32Array; // rad, + = left edge lower (leans into a left turn)
  width: Float32Array;
  chunkSurface: Surface[];
  chunkGround: Ground[];
  /** Where each piece of road ends (m). */
  chunkEnd: Float32Array;
  /** Bridges, tunnels, water, dust, villages (metres along the road). */
  zones: readonly Zone[];
  notes: PaceNote[];
  /** Sample index of each checkpoint gate; the last one is the finish. */
  gates: number[];
  jumps: number[];
  spawnIndex: number;
  startLineIndex: number;
  bounds: StageBounds;
  /** Random-walk attempts used (1 = first try). */
  attempts: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function scriptPoints(script: readonly Piece[]): Vector3[] {
  const pts = [new Vector3(0, 0, 0)];
  let x = 0;
  let y = 0;
  let z = 0;
  let h = 0;
  const step = 5;
  for (const p of script) {
    const n = Math.max(1, Math.round(p.len / step));
    const dl = p.len / n;
    const dy = (p.dh ?? 0) / n;
    const dTurn = ((p.turnDeg ?? 0) * DEG) / n;
    for (let i = 0; i < n; i++) {
      const hm = h + dTurn / 2; // midpoint heading: exact chord of the arc
      x += Math.cos(hm) * dl;
      z -= Math.sin(hm) * dl; // heading + = left = toward -Z
      y += dy;
      h += dTurn;
      pts.push(new Vector3(x, y, z));
    }
  }
  return pts;
}

/** Spec random walk: heading +-35 deg per segment, 40-90 m, +-6 m height, grade <= 12%
 *  (per-stage overrides in StageParams.walk). */
function walkPoints(rng: Rng, lengthM: number, w: WalkParams = {}): Vector3[] {
  const pts = [new Vector3(0, 0, 0)];
  let x = 0;
  let y = 0;
  let z = 0;
  let h = 0;
  const add = (len: number, dTurn: number, dy: number): void => {
    h += dTurn;
    x += Math.cos(h) * len;
    z -= Math.sin(h) * len;
    y += dy;
    pts.push(new Vector3(x, y, z));
  };
  add(G.startStraightM / 2, 0, 0);
  add(G.startStraightM / 2, 0, 0);
  let len = G.startStraightM;
  const target = lengthM - G.finishStraightM;
  const maxTurn = (w.headingMaxDeg ?? G.headingMaxDeg) * DEG;
  const segM = w.segmentM ?? G.segmentM;
  const heightMax = w.heightMaxM ?? G.heightMaxM;
  const maxPts = G.controlPoints[1] - 2;
  while ((len < target || pts.length < G.controlPoints[0] - 2) && pts.length < maxPts) {
    const seg = rng.range(segM[0], segM[1]);
    const dy = clamp(rng.signed() * heightMax, -G.maxGrade * seg, G.maxGrade * seg);
    add(seg, rng.signed() * maxTurn, dy);
    len += seg;
  }
  add(G.finishStraightM / 2, 0, 0);
  add(G.finishStraightM / 2, 0, 0);
  return pts;
}

/**
 * Closed circuit: a star-shaped polar curve r(theta) = 1 + a2 sin(2 theta + p2) + a3 sin(3 theta + p3),
 * stretched by `aspect` along X and scaled to the target length. Star-shaped with small harmonics,
 * so it can never cross itself. Starts mid-way along a long side, driving counter-clockwise.
 */
function loopPoints(rng: Rng, lengthM: number, shape: LoopShape): Vector3[] {
  const n = clamp(Math.round(shape.points), G.controlPoints[0], G.controlPoints[1]);
  const p2 = rng.range(0, Math.PI * 2);
  const p3 = rng.range(0, Math.PI * 2);
  const a2 = shape.wobble * rng.range(0.5, 1);
  const a3 = shape.wobble * rng.range(0.2, 0.6);
  const h1 = rng.range(0, Math.PI * 2);
  const h2 = rng.range(0, Math.PI * 2);
  const raw: Vector3[] = [];
  for (let k = 0; k < n; k++) {
    const th = Math.PI / 2 + (2 * Math.PI * k) / n;
    const r = 1 + a2 * Math.sin(2 * th + p2) + a3 * Math.sin(3 * th + p3);
    const y = shape.heightAmpM * (Math.sin(th + h1) + 0.5 * Math.sin(2 * th + h2));
    raw.push(new Vector3(r * Math.cos(th) * shape.aspect, y, -r * Math.sin(th)));
  }
  // Scale the plan (not the heights) so the closed polygon has the target length.
  let per = 0;
  for (let k = 0; k < n; k++) {
    const a = raw[k] as Vector3;
    const b = raw[(k + 1) % n] as Vector3;
    per += Math.hypot(b.x - a.x, b.z - a.z);
  }
  const sc = lengthM / Math.max(1e-6, per);
  const o = raw[0] as Vector3;
  const ox = o.x * sc;
  const oz = o.z * sc;
  return raw.map((p) => new Vector3(p.x * sc - ox, p.y, p.z * sc - oz));
}

/** True if the sampled centerline comes within width + clearance of another part of itself. */
function selfIntersects(pos: Float32Array, dist: Float32Array, n: number, width: number, closed: boolean, length: number): boolean {
  const lim = width + G.clearanceM;
  const lim2 = lim * lim;
  const minGap = lim * 1.6; // arc length below which points are "the same corner"
  const step = 2;
  for (let i = 0; i < n; i += step) {
    const xi = pos[i * 3] ?? 0;
    const zi = pos[i * 3 + 2] ?? 0;
    const si = dist[i] ?? 0;
    for (let j = i + step; j < n; j += step) {
      let ds = (dist[j] ?? 0) - si;
      if (closed) ds = Math.min(ds, length - ds);
      if (ds < minGap) continue;
      const dx = (pos[j * 3] ?? 0) - xi;
      const dz = (pos[j * 3 + 2] ?? 0) - zi;
      if (dx * dx + dz * dz < lim2) return true;
    }
  }
  return false;
}

function movingAverage(a: Float32Array, n: number, radius: number, closed: boolean): Float32Array {
  if (radius <= 0) return a;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    let c = 0;
    for (let k = -radius; k <= radius; k++) {
      let j = i + k;
      if (closed) j = (j + n) % n;
      else if (j < 0 || j >= n) continue;
      s += a[j] ?? 0;
      c++;
    }
    out[i] = s / c;
  }
  return out;
}

/** Flatten the base road around each jump, then add the kicker (lip) + landing slope. */
function applyJumps(ys: Float32Array, dist: Float32Array, n: number, jumps: readonly number[]): void {
  for (const s0 of jumps) {
    const a = s0 - G.jumpLipM - G.jumpFlatBeforeM;
    const b = s0 + G.jumpLandM + G.jumpFlatAfterM;
    let ia = 0;
    let ib = n - 1;
    for (let i = 0; i < n; i++) {
      if ((dist[i] ?? 0) <= a) ia = i;
      if ((dist[i] ?? 0) <= b) ib = i;
    }
    const ya = ys[ia] ?? 0;
    const yb = ys[ib] ?? 0;
    const span = Math.max(1, (dist[ib] ?? 0) - (dist[ia] ?? 0));
    // Limit the base grade through the jump zone so the landing stays under 8%.
    const g = clamp((yb - ya) / span, -G.jumpMaxBaseGrade, G.jumpMaxBaseGrade);
    for (let i = ia; i <= ib; i++) ys[i] = ya + g * ((dist[i] ?? 0) - (dist[ia] ?? 0));
    const tail = yb - (ya + g * span); // re-join the original road after the zone
    if (Math.abs(tail) > 1e-4) {
      const blend = 30;
      for (let i = ib + 1; i < n && (dist[i] ?? 0) < (dist[ib] ?? 0) + blend; i++) {
        const t = ((dist[i] ?? 0) - (dist[ib] ?? 0)) / blend;
        ys[i] = (ys[i] ?? 0) - tail * (1 - t);
      }
    }
  }
}

/** The spline can overshoot the walk's 12% limit between control points: clamp the slope
 *  sample to sample (forward then backward pass), which keeps the profile's shape. */
function limitGrade(ys: Float32Array, dist: Float32Array, n: number, g: number): void {
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < n; i++) {
      const d = g * Math.max(0, (dist[i] ?? 0) - (dist[i - 1] ?? 0));
      ys[i] = clamp(ys[i] ?? 0, (ys[i - 1] ?? 0) - d, (ys[i - 1] ?? 0) + d);
    }
    for (let i = n - 2; i >= 0; i--) {
      const d = g * Math.max(0, (dist[i + 1] ?? 0) - (dist[i] ?? 0));
      ys[i] = clamp(ys[i] ?? 0, (ys[i + 1] ?? 0) - d, (ys[i + 1] ?? 0) + d);
    }
  }
}

function kickerOffset(s: number, jumps: readonly number[], lips: readonly number[]): number {
  let off = 0;
  for (let j = 0; j < jumps.length; j++) {
    const s0 = jumps[j] ?? 0;
    const lipH = lips[j] ?? JUMP_LIP_H;
    if (s > s0 - G.jumpLipM && s <= s0) {
      const u = 1 - (s0 - s) / G.jumpLipM;
      off += lipH * u * u; // quadratic: grade grows toward the lip
    } else if (s > s0 && s < s0 + G.jumpLandM) {
      off += lipH * (1 - (s - s0) / G.jumpLandM); // gentle landing slope
    }
  }
  return off;
}

/** Lip height: grade at the lip = 2H / lipM. */
export const JUMP_LIP_H = 1.15;

export function generateStage(params: StageParams): StageData {
  const rng = new Rng(params.def.seed);
  const closed = params.def.kind === 'loop';
  const maxW = Math.max(params.widthM, ...params.narrow.map((n) => n.widthM));
  let attempts = 0;
  for (;;) {
    attempts++;
    const drawn = params.drawM ?? params.def.lengthM;
    if (params.course) {
      const data = sample(params, params.course.pts, closed, attempts);
      if (selfIntersects(data.pos, data.dist, data.count, maxW, closed, data.lengthM)) throw new Error(`Stage ${params.def.id}: the course comes too close to itself`);
      return data;
    }
    const raw = params.script
      ? scriptPoints(params.script)
      : closed
        ? loopPoints(rng, drawn, params.loop ?? DEFAULT_LOOP)
        : walkPoints(rng, drawn, params.walk);
    const pts = params.open ? openUp(raw, closed, params.open) : raw;
    const data = sample(params, pts, closed, attempts);
    if (!selfIntersects(data.pos, data.dist, data.count, maxW, closed, data.lengthM)) return data;
    if (params.script) throw new Error(`Stage ${params.def.id}: hand-made layout comes too close to itself`);
    if (attempts >= G.maxAttempts) throw new Error(`Stage ${params.def.id}: no valid layout after ${attempts} attempts`);
  }
}

function sample(params: StageParams, pts: Vector3[], closed: boolean, attempts: number): StageData {
  const curve = new CatmullRomCurve3(pts, closed, 'centripetal');
  curve.arcLengthDivisions = Math.max(400, pts.length * 24);
  const rawLen = curve.getLength();
  const divisions = Math.max(8, Math.round(rawLen / G.sampleM));
  const sp = curve.getSpacedPoints(divisions);
  if (closed) sp.pop(); // last == first
  const n = sp.length;
  const pos = new Float32Array(n * 3);
  sp.forEach((p, i) => {
    pos[i * 3] = p.x;
    pos[i * 3 + 1] = p.y;
    pos[i * 3 + 2] = p.z;
  });
  const dist = new Float32Array(n);
  const cumulative = (): number => {
    let s = 0;
    dist[0] = 0;
    for (let i = 1; i < n; i++) {
      s += Math.hypot((pos[i * 3] ?? 0) - (pos[i * 3 - 3] ?? 0), (pos[i * 3 + 1] ?? 0) - (pos[i * 3 - 2] ?? 0), (pos[i * 3 + 2] ?? 0) - (pos[i * 3 - 1] ?? 0));
      dist[i] = s;
    }
    if (closed) s += Math.hypot((pos[0] ?? 0) - (pos[n * 3 - 3] ?? 0), (pos[1] ?? 0) - (pos[n * 3 - 2] ?? 0), (pos[2] ?? 0) - (pos[n * 3 - 1] ?? 0));
    return s;
  };
  cumulative();

  // Heights: flatten jump zones, smooth the joins, add kickers.
  let ys: Float32Array = new Float32Array(n);
  for (let i = 0; i < n; i++) ys[i] = pos[i * 3 + 1] ?? 0;
  const C = params.course?.marks;
  limitGrade(ys, dist, n, C ? G.courseGrade : G.maxGrade * 0.95);
  // Hilltops wide enough that a car at full speed stays on the road: only the jumps make it fly
  if (params.open) for (let k = 0; k < 2; k++) ys = movingAverage(ys, n, Math.round(G.heightSmoothM / G.sampleM), closed);
  if (params.jumps.length && !C) {
    applyJumps(ys, dist, n, params.jumps);
    ys = movingAverage(ys, n, Math.round(G.jumpSmoothM / G.sampleM), closed);
  }
  for (let i = 0; i < n; i++) pos[i * 3 + 1] = (ys[i] ?? 0) + kickerOffset(dist[i] ?? 0, params.jumps, C?.lips ?? []);
  const lengthM = cumulative();

  // Tangents, headings, horizontal step lengths.
  const tan = new Float32Array(n * 3);
  const heading = new Float32Array(n);
  const prev = (i: number): number => (closed ? (i - 1 + n) % n : Math.max(0, i - 1));
  const next = (i: number): number => (closed ? (i + 1) % n : Math.min(n - 1, i + 1));
  for (let i = 0; i < n; i++) {
    const a = prev(i);
    const b = next(i);
    let dx = (pos[b * 3] ?? 0) - (pos[a * 3] ?? 0);
    let dy = (pos[b * 3 + 1] ?? 0) - (pos[a * 3 + 1] ?? 0);
    let dz = (pos[b * 3 + 2] ?? 0) - (pos[a * 3 + 2] ?? 0);
    const l = Math.hypot(dx, dy, dz) || 1;
    dx /= l;
    dy /= l;
    dz /= l;
    tan[i * 3] = dx;
    tan[i * 3 + 1] = dy;
    tan[i * 3 + 2] = dz;
    heading[i] = Math.atan2(-dz, dx); // + = rotated left from +X
  }
  // Signed curvature (+ = left), grade, vertical curvature.
  const curvRaw = new Float32Array(n);
  const grade = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = prev(i);
    const b = next(i);
    let dh = (heading[b] ?? 0) - (heading[a] ?? 0);
    while (dh > Math.PI) dh -= 2 * Math.PI;
    while (dh < -Math.PI) dh += 2 * Math.PI;
    const hx = Math.hypot((pos[b * 3] ?? 0) - (pos[a * 3] ?? 0), (pos[b * 3 + 2] ?? 0) - (pos[a * 3 + 2] ?? 0)) || 1;
    curvRaw[i] = dh / hx;
    grade[i] = ((pos[b * 3 + 1] ?? 0) - (pos[a * 3 + 1] ?? 0)) / hx;
  }
  const curvature = movingAverage(curvRaw, n, Math.round(G.curvSmoothM / G.sampleM / 2), closed);
  const vcurv = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = prev(i);
    const b = next(i);
    const ds = Math.max(0.1, (dist[b] ?? 0) - (dist[a] ?? 0) || G.sampleM * 2);
    vcurv[i] = ((grade[b] ?? 0) - (grade[a] ?? 0)) / ds;
  }
  // Bank: clamp(curvature * K, +-8 deg), smoothed so the surface never twists abruptly.
  const maxBank = G.maxBankDeg * DEG;
  const bankRaw = new Float32Array(n);
  const bankK = G.bankK * (params.bankMul ?? 1);
  for (let i = 0; i < n; i++) {
    const k = curvature[i] ?? 0;
    const own = C?.banks.find((b) => (dist[i] ?? 0) >= b.from && (dist[i] ?? 0) < b.to);
    const most = C ? G.courseBankDeg * DEG : maxBank;
    // Written courses: full bank at a radius of 45 m or less, or what the notes say
    bankRaw[i] = own ? own.deg * DEG * clamp(k * 90, -1, 1) : clamp(k * (C ? G.courseBankK * (params.bankMul ?? 1) : bankK), -most, most);
  }
  const bank = movingAverage(bankRaw, n, Math.round((C ? G.bankSmoothM * 0.5 : G.bankSmoothM) / G.sampleM / 2), closed);
  // World-up frame (horizontal lateral axis), then banked about the tangent.
  const right = new Float32Array(n * 3);
  const up = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const tx = tan[i * 3] ?? 1;
    const ty = tan[i * 3 + 1] ?? 0;
    const tz = tan[i * 3 + 2] ?? 0;
    // right0 = normalize(t x worldUp) = (-tz, 0, tx); up0 = right0 x t
    const rl = Math.hypot(tz, tx) || 1;
    const r0x = -tz / rl;
    const r0z = tx / rl;
    const u0x = -r0z * ty; // right0 x t, with right0.y = 0
    const u0y = r0z * tx - r0x * tz;
    const u0z = r0x * ty;
    const c = Math.cos(bank[i] ?? 0);
    const s = Math.sin(bank[i] ?? 0);
    right[i * 3] = r0x * c + u0x * s;
    right[i * 3 + 1] = u0y * s;
    right[i * 3 + 2] = r0z * c + u0z * s;
    up[i * 3] = u0x * c - r0x * s;
    up[i * 3 + 1] = u0y * c;
    up[i * 3 + 2] = u0z * c - r0z * s;
  }
  // Width (narrow sections eased in/out).
  const width = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const f = (dist[i] ?? 0) / lengthM;
    let w = params.widthM;
    for (const nr of params.narrow) {
      const blend = G.widthBlendM / lengthM;
      const t = Math.min(clamp((f - nr.from) / blend + 1, 0, 1), clamp((nr.to - f) / blend + 1, 0, 1));
      const e = t * t * (3 - 2 * t);
      w = Math.min(w, params.widthM + (nr.widthM - params.widthM) * e);
    }
    for (const nr of C?.widths ?? []) {
      const s = dist[i] ?? 0;
      const t = Math.min(clamp((s - nr.from) / G.courseBlendM + 1, 0, 1), clamp((nr.to - s) / G.courseBlendM + 1, 0, 1));
      const e = t * t * (3 - 2 * t);
      if (e > 0) w += (nr.w - params.widthM) * e;
    }
    width[i] = w;
  }
  // Surfaces per piece of road: at most chunkM long, and a new one where the ground changes.
  const ends: number[] = [];
  const cuts = (C?.grounds ?? []).map((g) => g.from).filter((f) => f > 1);
  for (let e = 0; e < lengthM; ) {
    const cut = cuts.find((f) => f > e + 0.5 && f <= e + G.chunkM * 1.25);
    e = cut ?? e + G.chunkM;
    ends.push(Math.min(e, lengthM));
  }
  const chunkSurface: Surface[] = [];
  const chunkGround: Ground[] = [];
  ends.forEach((e, c) => {
    const mid = ((ends[c - 1] ?? 0) + e) / 2;
    let surf: Surface = params.surfaces[0]?.surface ?? 'gravel';
    let ground: Ground = params.surfaces[0]?.ground ?? surf;
    for (const g of C ? C.grounds : params.surfaces) {
      if (g.from > (C ? mid : mid / lengthM)) continue;
      surf = g.surface;
      ground = g.ground ?? g.surface;
    }
    chunkSurface.push(surf);
    chunkGround.push(ground);
  });
  const notes = buildPaceNotes({ count: n, dist, curvature, vcurv, width }, C?.zones ?? [], params.course?.marks.boulders ?? []);
  // Gates every ~250 m (3..10); the last one is the finish line, a little before the end.
  const finishS = closed ? lengthM - G.sampleM : lengthM - G.finishStraightM * 0.5;
  const gateCount = clamp(Math.round(finishS / (C ? CONFIG.gates.courseSpacingM : CONFIG.gates.spacingM)), CONFIG.gates.min, CONFIG.gates.max);
  const idxAt = (s: number): number => {
    let best = 0;
    for (let i = 0; i < n; i++) if ((dist[i] ?? 0) <= s) best = i;
    return best;
  };
  const gates: number[] = [];
  // Not where an alternative path runs beside the road (it would be missed), nor on a bridge or in a tunnel
  const busy = C
    ? [...(params.sideRoads ?? SIDE_ROADS[params.def.id] ?? []).map((q) => ({ from: q.from - CONFIG.gates.clearM, to: q.to + CONFIG.gates.clearM })), ...C.zones.filter((q) => q.kind !== 'dust' && q.kind !== 'village').map((q) => ({ from: q.from - 8, to: q.to + 8 }))]
    : [];
  let lastS = 0;
  for (let k = 0; k < gateCount - 1; k++) {
    let s = (finishS * (k + 1)) / gateCount;
    for (let pass = 0; pass < 4; pass++) {
      const b = busy.find((q) => s > q.from && s < q.to);
      if (b) s = pass < 2 && s - b.from < b.to - s ? b.from : b.to;
    }
    if (busy.some((q) => s > q.from + 0.1 && s < q.to - 0.1) || s < lastS + (C ? CONFIG.gates.leastM : 0) || (C && s > finishS - CONFIG.gates.leastM)) continue;
    gates.push(idxAt(s));
    lastS = s;
  }
  gates.push(idxAt(finishS));
  const bounds: StageBounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3] ?? 0;
    const y = pos[i * 3 + 1] ?? 0;
    const z = pos[i * 3 + 2] ?? 0;
    bounds.minX = Math.min(bounds.minX, x);
    bounds.maxX = Math.max(bounds.maxX, x);
    bounds.minY = Math.min(bounds.minY, y);
    bounds.maxY = Math.max(bounds.maxY, y);
    bounds.minZ = Math.min(bounds.minZ, z);
    bounds.maxZ = Math.max(bounds.maxZ, z);
  }
  return {
    params,
    count: n,
    lengthM,
    closed,
    pos,
    tan,
    right,
    up,
    dist,
    curvature,
    vcurv,
    grade,
    bank,
    width,
    chunkSurface,
    chunkGround,
    chunkEnd: Float32Array.from(ends),
    zones: C?.zones ?? [],
    notes,
    gates,
    jumps: [...params.jumps],
    spawnIndex: idxAt(G.spawnS),
    startLineIndex: idxAt(G.startLineS),
    bounds,
    attempts,
  };
}

const _m = new Matrix4();
const _q = new Quaternion();
const _t = new Vector3();
const _u = new Vector3();
const _r = new Vector3();

/** Car pose on the road at sample i: chassis +X along the tangent, +Y road normal, +Z right. */
export function poseAtSample(d: StageData, i: number, lift: number, out: Pose): Pose {
  const k = Math.max(0, Math.min(d.count - 1, i)) * 3;
  _t.set(d.tan[k] ?? 1, d.tan[k + 1] ?? 0, d.tan[k + 2] ?? 0);
  _u.set(d.up[k] ?? 0, d.up[k + 1] ?? 1, d.up[k + 2] ?? 0);
  _r.set(d.right[k] ?? 0, d.right[k + 1] ?? 0, d.right[k + 2] ?? 1);
  _m.makeBasis(_t, _u, _r);
  _q.setFromRotationMatrix(_m);
  out.pos.x = (d.pos[k] ?? 0) + _u.x * lift;
  out.pos.y = (d.pos[k + 1] ?? 0) + _u.y * lift;
  out.pos.z = (d.pos[k + 2] ?? 0) + _u.z * lift;
  out.rot.x = _q.x;
  out.rot.y = _q.y;
  out.rot.z = _q.z;
  out.rot.w = _q.w;
  return out;
}

/** Index of the sample at distance s (clamped). */
export function sampleAtDist(d: StageData, s: number): number {
  const ds = d.lengthM / Math.max(1, d.count - 1);
  let i = Math.max(0, Math.min(d.count - 1, Math.round(s / ds)));
  while (i > 0 && (d.dist[i] ?? 0) > s) i--;
  while (i < d.count - 1 && (d.dist[i + 1] ?? 0) <= s) i++;
  return i;
}

/** Which piece of road (RoadChunk) this distance is on. */
export function chunkAt(d: Pick<StageData, 'chunkEnd'>, s: number): number {
  const n = d.chunkEnd.length;
  let c = 0;
  while (c < n - 1 && s >= (d.chunkEnd[c] ?? 0)) c++;
  return c;
}

/** The zone of this kind (or any) at a distance along the road, or null. */
export function zoneAt(d: Pick<StageData, 'zones'>, s: number, pad = 0, kind?: Zone['kind']): Zone | null {
  for (const z of d.zones) if (s >= z.from - pad && s <= z.to + pad && (!kind || z.kind === kind)) return z;
  return null;
}
