// Opens a track up for full speed: every bend keeps its place in the order and its direction, but is
// stretched until its radius is at least `radiusM`. Pure (three.js math only).
import { CatmullRomCurve3, Vector3 } from 'three';

export interface OpenParams {
  /** No bend is tighter than this (m). */
  radiusM: number;
  /** Share of the drawn turn that is kept (hairpins become sweepers). */
  turn?: number;
  /** Circuits: length of one lap (m). */
  lapM?: number;
}

const STEP = 4;
/** Bends run into each other over about this length (m). */
const EASE = 130;
/** Bends that were open already stay the more open ones: this share of the old radius is added. */
const KEEP = 0.3;
/** A bend is stretched to a little more than needed: easing in and out makes its middle tighter again. */
const SPARE = 1.12;

function smooth(a: Float64Array, r: number): Float64Array {
  if (r < 1) return a;
  const n = a.length;
  const sum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) sum[i + 1] = (sum[i] ?? 0) + (a[i] ?? 0);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const lo = Math.max(0, i - r);
    const hi = Math.min(n, i + r + 1);
    out[i] = ((sum[hi] ?? 0) - (sum[lo] ?? 0)) / (hi - lo);
  }
  return out;
}

/** Point-to-point track: the headings are kept, tight parts are made longer. */
function openPath(pts: readonly Vector3[], o: OpenParams): Vector3[] {
  const curve = new CatmullRomCurve3([...pts], false, 'centripetal');
  curve.arcLengthDivisions = Math.max(400, pts.length * 24);
  const n = Math.max(8, Math.round(curve.getLength() / STEP));
  const p = curve.getSpacedPoints(n);
  const turn = o.turn ?? 1;
  // Turn and height gained in each step
  const dh = new Float64Array(n);
  const ds = new Float64Array(n);
  let last = 0;
  for (let i = 0; i < n; i++) {
    const a = p[i] as Vector3;
    const b = p[i + 1] as Vector3;
    const h = Math.atan2(-(b.z - a.z), b.x - a.x);
    let d = i === 0 ? 0 : h - last;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    dh[i] = d * turn;
    ds[i] = Math.hypot(b.x - a.x, b.z - a.z);
    last = h;
  }
  const first = p[1] as Vector3;
  let heading = Math.atan2(-(first.z - (p[0] as Vector3).z), first.x - (p[0] as Vector3).x);
  const r = o.radiusM * SPARE;
  // Stretched steps, then resampled evenly so the easing works on real metres
  const at: number[] = [0];
  const bend = smooth(dh, Math.round(16 / STEP));
  for (let i = 0; i < n; i++) {
    const was = (ds[i] ?? 0) / Math.max(1e-6, Math.abs(bend[i] ?? 0));
    at.push((at[i] ?? 0) + Math.max(ds[i] ?? 0, Math.abs(dh[i] ?? 0) * (r + KEEP * Math.min(was, r))));
  }
  const len = at[n] ?? 0;
  const m = Math.max(8, Math.round(len / STEP));
  const step = len / m;
  const k = new Float64Array(m);
  const y = new Float64Array(m + 1);
  let i = 0;
  for (let j = 0; j <= m; j++) {
    const s = j * step;
    while (i < n - 1 && (at[i + 1] ?? 0) < s) i++;
    const span = Math.max(1e-6, (at[i + 1] ?? 0) - (at[i] ?? 0));
    const f = Math.max(0, Math.min(1, (s - (at[i] ?? 0)) / span));
    y[j] = (p[i]?.y ?? 0) * (1 - f) + (p[i + 1]?.y ?? 0) * f;
    if (j < m) k[j] = ((dh[i] ?? 0) / span) * step;
  }
  const w = Math.round(EASE / step / 4);
  const eased = smooth(smooth(k, w), w);
  const out = [new Vector3(0, y[0] ?? 0, 0)];
  let x = 0;
  let z = 0;
  const every = Math.max(1, Math.round(20 / step));
  for (let j = 0; j < m; j++) {
    const mid = heading + (eased[j] ?? 0) / 2;
    x += Math.cos(mid) * step;
    z -= Math.sin(mid) * step;
    heading += eased[j] ?? 0;
    if ((j + 1) % every === 0 || j === m - 1) out.push(new Vector3(x, y[j + 1] ?? 0, z));
  }
  return out;
}

/** Smallest radius of a closed, evenly spaced ring of points. */
function tightest(q: ReadonlyArray<readonly [number, number, number]>): number {
  const n = q.length;
  let min = Infinity;
  for (let i = 0; i < n; i++) {
    const a = q[(i - 2 + n) % n] as readonly [number, number, number];
    const b = q[i] as readonly [number, number, number];
    const c = q[(i + 2) % n] as readonly [number, number, number];
    const h1 = Math.atan2(b[2] - a[2], b[0] - a[0]);
    const h2 = Math.atan2(c[2] - b[2], c[0] - b[0]);
    let d = h2 - h1;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    if (Math.abs(d) > 1e-6) min = Math.min(min, Math.hypot(c[0] - a[0], c[2] - a[2]) / 2 / Math.abs(d));
  }
  return min;
}

/** Circuit: drawn at the wanted lap length, then its corners are rounded off until none is too tight. */
function openLoop(pts: readonly Vector3[], o: OpenParams): Vector3[] {
  const n = 240;
  const ring = (p: ReadonlyArray<readonly [number, number, number]>): Array<[number, number, number]> =>
    new CatmullRomCurve3(p.map((v) => new Vector3(...v)), true, 'centripetal').getSpacedPoints(n).slice(0, n).map((v) => [v.x, v.y, v.z]);
  let q = ring(pts.map((v) => [v.x, v.y, v.z] as const));
  const lap = o.lapM ?? 0;
  for (let round = 0; round < 320; round++) {
    let len = 0;
    for (let i = 0; i < n; i++) len += Math.hypot((q[(i + 1) % n]?.[0] ?? 0) - (q[i]?.[0] ?? 0), (q[(i + 1) % n]?.[2] ?? 0) - (q[i]?.[2] ?? 0));
    const sc = (lap || len) / len;
    for (const v of q) {
      v[0] *= sc;
      v[2] *= sc;
    }
    if (tightest(q) >= o.radiusM * SPARE) break;
    for (let pass = 0; pass < 8; pass++) {
      const x0 = q[0]?.[0] ?? 0;
      const z0 = q[0]?.[2] ?? 0;
      let px = q[n - 1]?.[0] ?? 0;
      let pz = q[n - 1]?.[2] ?? 0;
      for (let i = 0; i < n; i++) {
        const v = q[i] as [number, number, number];
        const nx = i + 1 < n ? (q[i + 1]?.[0] ?? 0) : x0;
        const nz = i + 1 < n ? (q[i + 1]?.[2] ?? 0) : z0;
        const [x, , z] = v;
        v[0] = x + ((px + nx) / 2 - x) * 0.6;
        v[2] = z + ((pz + nz) / 2 - z) * 0.6;
        px = x;
        pz = z;
      }
    }
    // Points drift together where it was tight: space them evenly again
    if (round % 4 === 3) q = ring(q);
  }
  q = ring(q);
  // Start on the straightest bit, driving the drawn way round
  const turnAt = (i: number): number => {
    let t = 0;
    for (let k = -6; k <= 9; k++) {
      const a = q[(i + k - 1 + n) % n] ?? [0, 0, 0];
      const b = q[(i + k + n) % n] ?? [0, 0, 0];
      const c = q[(i + k + 1 + n) % n] ?? [0, 0, 0];
      const d = Math.atan2(c[2] - b[2], c[0] - b[0]) - Math.atan2(b[2] - a[2], b[0] - a[0]);
      t += Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
    }
    return t;
  };
  let start = 0;
  for (let i = 1; i < n; i++) if (turnAt(i) < turnAt(start) - 1e-3) start = i;
  const s0 = q[start] ?? [0, 0, 0];
  const s1 = q[(start + 1) % n] ?? [1, 0, 0];
  const h = Math.atan2(s1[2] - s0[2], s1[0] - s0[0]);
  const [c, s] = [Math.cos(-h), Math.sin(-h)];
  return Array.from({ length: n }, (_, k) => {
    const p = q[(start + k) % n] ?? [0, 0, 0];
    const dx = p[0] - s0[0];
    const dz = p[2] - s0[2];
    return new Vector3(dx * c - dz * s, p[1], dx * s + dz * c);
  });
}

export function openUp(pts: readonly Vector3[], closed: boolean, o: OpenParams): Vector3[] {
  return closed ? openLoop(pts, o) : openPath(pts, o);
}
