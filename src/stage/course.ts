// A stage written down like a co-driver's notes: one leg after another, each with its bend, its climb
// and what stands there. compileCourse() turns the notes into a smooth centre line (bends ease in and
// out, no kinks) and into marks along it (jumps, bridges, tunnels, widths, grounds ...).
// Pure: three.js math only.
import { Vector3 } from 'three';
import { CONFIG } from '../config';
import type { Ground, Surface } from '../types';

export type ZoneKind = 'bridge' | 'tunnel' | 'wade' | 'dust' | 'village';
export type Side = 'L' | 'R' | 'LR';

export interface LegExtras {
  /** Height gained over the leg (m). */
  dh?: number;
  /** Rise (+) or dip (-) in the middle of the leg (m), back to level at its end. */
  hump?: number;
  /** Jump: height of the lip (m). The lip is at `at` of the leg. */
  jump?: number;
  at?: number;
  /** Road width here (m). */
  w?: number;
  ground?: Ground;
  /** Banking into the bend (degrees); default: by its radius. Negative = off camber. */
  bank?: number;
  zone?: ZoneKind;
  /** Rock walls close to the road. */
  rocks?: Side;
  /** Straw bales. */
  bales?: Side;
  /** One big rock just inside (apex) or outside the bend. */
  boulder?: 'in' | 'out';
  /** Ruts and bumps (m of height). */
  rough?: number;
  /** Circuits: this straight's length is worked out so the lap closes (two or more of them). */
  flex?: boolean;
}

export interface Leg extends LegExtras {
  len: number;
  /** Bend: degrees (+ = left) and radius at its start and end (m). */
  deg?: number;
  r?: number;
  r2?: number;
}

type Opt = LegExtras & { r2?: number };
export const S = (len: number, o: LegExtras = {}): Leg => ({ len, ...o });
const bend = (deg: number, r: number, o: Opt = {}): Leg => ({ len: Math.abs((deg * Math.PI) / 180) * mean(r, o.r2 ?? r), deg, r, ...o });
/** Length of a bend per radian when its radius changes evenly in curvature. */
const mean = (a: number, b: number): number => 2 / (1 / a + 1 / b);
export const L = (deg: number, r: number, o: Opt = {}): Leg => bend(deg, r, o);
export const R = (deg: number, r: number, o: Opt = {}): Leg => bend(-deg, r, o);
/** n bends, left and right in turn, each `deg` from side to side. */
export function esses(n: number, deg: number, r: number, first: 'L' | 'R', o: Opt = {}): Leg[] {
  const s = first === 'L' ? 1 : -1;
  return Array.from({ length: n }, (_, k) => bend(s * (k % 2 ? -1 : 1) * (k === 0 || k === n - 1 ? deg / 2 : deg), r, o));
}
/** Quick flick to one side and back. */
export function chicane(first: 'L' | 'R', r = 34, deg = 48, o: Opt = {}): Leg[] {
  const s = first === 'L' ? 1 : -1;
  return [bend(s * deg, r, { ...o, bales: first === 'L' ? 'R' : 'L' }), bend(-s * deg * 2, r, o), bend(s * deg, r, o)];
}

export interface Span {
  from: number;
  to: number;
}
export interface Zone extends Span {
  kind: ZoneKind;
}

/** Everything along the road, in metres from the start (measured on the finished centre line). */
export interface CourseMarks {
  lengthM: number;
  jumps: number[];
  /** Lip height per jump. */
  lips: number[];
  zones: Zone[];
  widths: Array<Span & { w: number }>;
  banks: Array<Span & { deg: number }>;
  grounds: Array<{ from: number; surface: Surface; ground: Ground }>;
  barriers: Array<Span & { side: 'L' | 'R'; kind: 'bale' | 'rock' }>;
  boulders: Array<{ s: number; side: 'L' | 'R' }>;
}

export interface Course {
  pts: Vector3[];
  marks: CourseMarks;
}

export const SURFACE_OF: Readonly<Record<Ground, Surface>> = { tarmac: 'tarmac', gravel: 'gravel', loose: 'gravel', dirt: 'gravel', sand: 'gravel', mud: 'gravel', snow: 'snow', ice: 'snow' };

const DEG = Math.PI / 180;
/** Bends ease in and out over this share of their radius (m), between these limits. */
const EASE = { share: 0.42, min: 9, max: 60, ofLeg: 0.42 };
/** Shortest straight a circuit may be closed with (m). */
const MIN_FLEX = 24;
/** Climbs run into each other over this much road each way (m). */
const HILL_SMOOTH = 17;

/** Highest crest for its length: height / length^2. */
const HUMP_MAX = 0.00056;

interface Built {
  k: Float64Array;
  slope: Float64Array;
  add: Float64Array;
  /** First step of each leg, and the end. */
  start: number[];
}

/** Curvature along one leg, 1 m steps: eases from `a` to the bend and out to `b`. Turns exactly deg. */
function legCurvature(leg: Leg, a: number, b: number): Float64Array {
  if (!leg.deg || !leg.r) return new Float64Array(Math.max(1, Math.round(leg.len)));
  const sgn = Math.sign(leg.deg);
  const k0 = sgn / leg.r;
  const k1 = sgn / (leg.r2 ?? leg.r);
  const want = leg.deg * DEG;
  let len = leg.len;
  let out = new Float64Array(1);
  for (let pass = 0; pass < 6; pass++) {
    const n = Math.max(4, Math.round(len));
    const ease = (r: number): number => Math.min(n * EASE.ofLeg, Math.max(EASE.min, Math.min(EASE.max, Math.abs(r) * EASE.share)));
    const e0 = ease(leg.r);
    const e1 = ease(leg.r2 ?? leg.r);
    out = new Float64Array(n);
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const s = i + 0.5;
      const mid = k0 + ((k1 - k0) * s) / n;
      const t0 = Math.min(1, s / e0);
      const t1 = Math.min(1, (n - s) / e1);
      const q = (t: number): number => t * t * (3 - 2 * t);
      const v = a + (mid - a) * q(t0);
      out[i] = b + (v - b) * q(t1);
      sum += out[i] ?? 0;
    }
    if (Math.abs(sum - want) < 0.002) break;
    len = Math.max(4, len + (want - sum) / ((k0 + k1) / 2));
  }
  // The last fraction of a degree
  let sum = 0;
  for (const v of out) sum += v;
  const fix = Math.abs(sum) > 1e-6 ? want / sum : 1;
  for (let i = 0; i < out.length; i++) out[i] = (out[i] ?? 0) * fix;
  return out;
}

function build(legs: readonly Leg[], closed: boolean): Built {
  const edge = (i: number): number => {
    // Curvature where leg i meets leg i + 1: bends of the same direction flow into each other
    const p = legs[(i + legs.length) % legs.length];
    const q = legs[(i + 1) % legs.length];
    if ((!closed && (i < 0 || i >= legs.length - 1)) || !p?.deg || !q?.deg || !p.r || !q.r || p.deg * q.deg < 0) return 0;
    return (Math.sign(p.deg) * (1 / (p.r2 ?? p.r) + 1 / q.r)) / 2;
  };
  const parts = legs.map((l, i) => legCurvature(l, edge(i - 1), edge(i)));
  const n = parts.reduce((s, p) => s + p.length, 0);
  const k = new Float64Array(n);
  const slope = new Float64Array(n);
  const add = new Float64Array(n);
  const start: number[] = [];
  let o = 0;
  parts.forEach((p, i) => {
    const leg = legs[i] as Leg;
    start.push(o);
    k.set(p, o);
    const m = p.length;
    // A crest is never sharper than a car can take on its wheels at a sensible speed
    const most = m * m * HUMP_MAX;
    const hump = Math.max(-most, Math.min(most, leg.hump ?? 0));
    for (let j = 0; j < m; j++) {
      const t = (j + 0.5) / m;
      slope[o + j] = (leg.dh ?? 0) / m;
      add[o + j] = (add[o + j] ?? 0) + hump * Math.sin(Math.PI * t) ** 2;
      if (leg.rough) {
        const f = Math.min(1, t * 8, (1 - t) * 8);
        const s = o + j;
        add[o + j] = (add[o + j] ?? 0) + leg.rough * f * (0.6 * Math.sin(s / 2.9) + 0.4 * Math.sin(s / 1.9 + 1.3));
      }
    }
    o += m;
  });
  start.push(o);
  return { k, slope, add, start };
}

function smooth(a: Float64Array, r: number, closed: boolean): Float64Array {
  const n = a.length;
  const out = new Float64Array(n);
  let sum = 0;
  let c = 0;
  const at = (i: number): number | undefined => (closed ? a[((i % n) + n) % n] : a[i]);
  for (let i = -r; i <= r; i++) {
    const v = at(i);
    if (v === undefined) continue;
    sum += v;
    c++;
  }
  for (let i = 0; i < n; i++) {
    out[i] = sum / c;
    const drop = at(i - r);
    const next = at(i + r + 1);
    if (drop !== undefined) {
      sum -= drop;
      c--;
    }
    if (next !== undefined) {
      sum += next;
      c++;
    }
  }
  return out;
}

/** Where the lap ends if every leg is driven as written: x, z, and the heading at each leg. */
function walk(b: Built): { x: Float64Array; z: Float64Array; h: Float64Array } {
  const n = b.k.length;
  const x = new Float64Array(n + 1);
  const z = new Float64Array(n + 1);
  const h = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    const mid = (h[i] ?? 0) + (b.k[i] ?? 0) / 2;
    x[i + 1] = (x[i] ?? 0) + Math.cos(mid);
    z[i + 1] = (z[i] ?? 0) - Math.sin(mid);
    h[i + 1] = (h[i] ?? 0) + (b.k[i] ?? 0);
  }
  return { x, z, h };
}

/** Lengths of the flex straights that bring the lap back to the start line, changed as little as possible. */
function closeLap(legs: readonly Leg[]): Leg[] {
  const out = legs.map((l) => ({ ...l }));
  const flex = out.map((l, i) => (l.flex ? i : -1)).filter((i) => i >= 0);
  if (flex.length < 2) throw new Error('a circuit needs flex straights');
  const turn = out.reduce((s, l) => s + (l.deg ?? 0), 0);
  if (Math.abs(Math.abs(turn) - 360) > 0.01) throw new Error(`a circuit must turn 360 degrees, not ${turn.toFixed(1)}`);
  for (let pass = 0; pass < 14; pass++) {
    const b = build(out, true);
    const w = walk(b);
    const n = b.k.length;
    const ex = -(w.x[n] ?? 0);
    const ez = -(w.z[n] ?? 0);
    if (Math.hypot(ex, ez) < 0.6) break;
    // Least change that closes the gap: longer straights give and take more
    let [xx, xz, zz] = [0, 0, 0];
    const dirs = flex.map((i) => {
      const h = w.h[b.start[i] ?? 0] ?? 0;
      const l = out[i] as Leg;
      const q = { l, x: Math.cos(h), z: -Math.sin(h), w: l.len * l.len };
      xx += q.w * q.x * q.x;
      xz += q.w * q.x * q.z;
      zz += q.w * q.z * q.z;
      return q;
    });
    const det = xx * zz - xz * xz;
    if (det < 1) throw new Error('the flex straights all point the same way');
    const u = (ex * zz - ez * xz) / det;
    const v = (ez * xx - ex * xz) / det;
    for (const q of dirs) q.l.len = Math.max(MIN_FLEX, q.l.len + q.w * (q.x * u + q.z * v));
  }
  const b = build(out, true);
  const w = walk(b);
  const gap = Math.hypot(w.x[b.k.length] ?? 0, w.z[b.k.length] ?? 0);
  if (gap > 4) throw new Error(`the lap does not close: ${gap.toFixed(0)} m left, straights ${flex.map((i) => (out[i]?.len ?? 0).toFixed(0)).join(', ')}`);
  return out;
}

export function compileCourse(notes: readonly Leg[], closed: boolean, base: { widthM: number; ground: Ground }): Course {
  const legs = closed ? closeLap(notes) : [...notes];
  const b = build(legs, closed);
  const n = b.k.length;
  const w = walk(b);
  const slope = smooth(smooth(b.slope, HILL_SMOOTH, closed), HILL_SMOOTH, closed);
  const add = smooth(b.add, 1, closed);
  const y = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) y[i + 1] = (y[i] ?? 0) + (slope[i] ?? 0);
  const ex = w.x[n] ?? 0;
  const ez = w.z[n] ?? 0;
  const ey = y[n] ?? 0;
  const P = (i: number): [number, number, number] => {
    // Circuits: the last few centimetres of closing error, spread over the lap
    const f = closed ? i / n : 0;
    return [(w.x[i] ?? 0) - ex * f, (y[i] ?? 0) - ey * f + (add[Math.min(n - 1, i)] ?? 0), (w.z[i] ?? 0) - ez * f];
  };
  // Real distance (with the climbs) at every step
  const dist = new Float64Array(n + 1);
  let p = P(0);
  for (let i = 1; i <= n; i++) {
    const q = P(i);
    dist[i] = (dist[i - 1] ?? 0) + Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    p = q;
  }
  const every = 3;
  const pts: Vector3[] = [];
  const count = Math.round(n / every);
  for (let j = 0; j < (closed ? count : count + 1); j++) pts.push(new Vector3(...P(Math.round((j * n) / count))));

  const marks: CourseMarks = { lengthM: dist[n] ?? 0, jumps: [], lips: [], zones: [], widths: [], banks: [], grounds: [{ from: 0, surface: SURFACE_OF[base.ground], ground: base.ground }], barriers: [], boulders: [] };
  let ground = base.ground;
  legs.forEach((l, i) => {
    const i0 = b.start[i] ?? 0;
    const i1 = b.start[i + 1] ?? n;
    const from = dist[i0] ?? 0;
    const to = dist[i1] ?? 0;
    const at = (t: number): number => dist[Math.round(i0 + (i1 - i0) * t)] ?? from;
    if (l.jump) {
      marks.jumps.push(at(l.at ?? 0.35));
      marks.lips.push(l.jump);
    }
    if (l.zone) {
      const last = marks.zones[marks.zones.length - 1];
      if (last && last.kind === l.zone && from - last.to < 1) last.to = to;
      else marks.zones.push({ kind: l.zone, from, to });
    }
    if (l.w && l.w !== base.widthM) marks.widths.push({ from, to, w: l.w });
    if (l.bank !== undefined) marks.banks.push({ from, to, deg: l.bank });
    const g = l.ground ?? base.ground;
    if (g !== ground) {
      marks.grounds.push({ from, surface: SURFACE_OF[g], ground: g });
      ground = g;
    }
    for (const [what, kind] of [[l.rocks, 'rock'], [l.bales, 'bale']] as const) {
      if (!what) continue;
      for (const side of ['L', 'R'] as const) {
        if (!what.includes(side)) continue;
        const last = [...marks.barriers].reverse().find((q) => q.side === side && q.kind === kind);
        if (last && from - last.to < 2) last.to = to;
        else marks.barriers.push({ from, to, side, kind });
      }
    }
    if (l.boulder && l.deg) {
      const inside = l.deg > 0 ? 'L' : 'R';
      marks.boulders.push({ s: at(0.5), side: l.boulder === 'in' ? inside : inside === 'L' ? 'R' : 'L' });
    }
  });
  if ((marks.grounds[1]?.from ?? 99) < 1) marks.grounds.shift();
  return { pts, marks };
}

/** Time (ms) a quick car needs from start to end, from the shape of the road alone. */
export function estimateMs(c: Course): number {
  const E = CONFIG.daily.estimate;
  const p = c.pts;
  const n = p.length;
  const ds: number[] = [];
  const h: number[] = [];
  for (let i = 1; i < n; i++) {
    const [a, b] = [p[i - 1] as Vector3, p[i] as Vector3];
    ds.push(Math.hypot(b.x - a.x, b.z - a.z));
    h.push(Math.atan2(b.z - a.z, b.x - a.x));
  }
  const bend = (i: number): number => {
    const d = (h[i] ?? 0) - (h[i - 1] ?? h[i] ?? 0);
    return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) / (ds[i] ?? 3);
  };
  const v = ds.map((_, i) => {
    let k = 0;
    for (let j = -2; j <= 2; j++) k += bend(Math.max(1, Math.min(ds.length - 1, i + j))) / 5;
    return Math.min(E.vmax, Math.sqrt(E.lat / Math.max(k, 1e-4)));
  });
  for (let i = v.length - 2; i >= 0; i--) v[i] = Math.min(v[i] ?? 0, Math.sqrt((v[i + 1] ?? 0) ** 2 + 2 * E.brake * (ds[i] ?? 0)));
  v[0] = 0;
  let t = 0;
  for (let i = 1; i < v.length; i++) {
    v[i] = Math.min(v[i] ?? 0, Math.sqrt((v[i - 1] ?? 0) ** 2 + 2 * E.accel * (ds[i] ?? 0)));
    t += (ds[i] ?? 0) / Math.max(3, v[i] ?? 0);
  }
  return Math.round(t * E.mul * 1000);
}
