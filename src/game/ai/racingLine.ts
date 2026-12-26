// Racing line (CLAUDE.md section 13.6): centerline offset toward the corner inside by up to 40% of
// the half-width, smoothed with a moving average. Pure; precomputed once per stage.

export interface LineInput {
  count: number;
  closed: boolean;
  pos: Float32Array; // xyz per sample
  right: Float32Array; // xyz per sample (banked; the horizontal part is used)
  dist: Float32Array;
  curvature: Float32Array; // + = left
  width: Float32Array;
}

export interface RacingLine {
  count: number;
  closed: boolean;
  lengthM: number;
  x: Float32Array;
  z: Float32Array;
  s: Float32Array;
  /** Signed curvature of the line itself (1/m, + = left). */
  curvature: Float32Array;
  /** Lateral offset from the centerline (m, + = right). */
  offset: Float32Array;
}

export interface LineOptions {
  insideFrac: number; // 0.4 = 40% of half-width
  /** Curvature at which the full inside offset is reached (1/m). */
  fullAtCurv: number;
  smoothSamples: number;
  /** Extra constant offset (m, + = right): personality line noise, test variation. */
  bias?: number;
  /** Work out the quickest way round instead (written stages): wide in, touch the inside, wide out.
   *  Keeps this far from the road edge (m). */
  marginM?: number;
  /** Extra per-sample offset (m, + = right): smooth line noise, "run wide" mistakes. */
  extra?: Float32Array;
}

function smooth(a: Float32Array, n: number, r: number, closed: boolean): Float32Array {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    let c = 0;
    for (let k = -r; k <= r; k++) {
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

/** The flattest line that fits on the road: every point is pulled to where its neighbours would have it on
 *  a smooth curve, first over long stretches, then finer. */
/** Samples (1.5 m) the line looks ahead for a narrower road. */
const NARROW_AHEAD = 24;

export function flowLine(d: LineInput, marginM: number): Float32Array {
  const n = d.count;
  const off = new Float32Array(n);
  const nx = new Float32Array(n);
  const nz = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const l = Math.hypot(d.right[i * 3] ?? 0, d.right[i * 3 + 2] ?? 1) || 1;
    nx[i] = (d.right[i * 3] ?? 0) / l;
    nz[i] = (d.right[i * 3 + 2] ?? 1) / l;
  }
  const at = (i: number): number => (d.closed ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i)));
  // Where the road is about to get narrow (tunnels, bridges) the line is inside the narrow part already
  const room = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let w = d.width[i] ?? 8;
    for (let k = -5; k <= NARROW_AHEAD; k++) w = Math.min(w, (d.width[at(i + k)] ?? 8) + Math.max(0, k) * 0.09);
    room[i] = Math.max(0.4, w / 2 - marginM);
  }
  const X = (i: number): number => (d.pos[i * 3] ?? 0) + (nx[i] ?? 0) * (off[i] ?? 0);
  const Z = (i: number): number => (d.pos[i * 3 + 2] ?? 0) + (nz[i] ?? 0) * (off[i] ?? 0);
  for (const [k, passes] of [[20, 60], [12, 60], [7, 60], [4, 50], [2, 30]] as const) {
    for (let p = 0; p < passes; p++) {
      for (let q = 0; q < n; q++) {
        const i = p % 2 ? n - 1 - q : q;
        if (!d.closed && (i < 3 * k || i > n - 1 - 3 * k)) continue;
        const a = at(i - 2 * k);
        const b = at(i - k);
        const c = at(i + k);
        const e = at(i + 2 * k);
        const tx = (4 * (X(b) + X(c)) - X(a) - X(e)) / 6;
        const tz = (4 * (Z(b) + Z(c)) - Z(a) - Z(e)) / 6;
        const want = (off[i] ?? 0) + (tx - X(i)) * (nx[i] ?? 0) + (tz - Z(i)) * (nz[i] ?? 0);
        const half = room[i] ?? 0.4;
        off[i] = Math.max(-half, Math.min(half, (off[i] ?? 0) * 0.3 + want * 0.7));
      }
    }
  }
  return smooth(off, n, 5, d.closed);
}

export function buildRacingLine(d: LineInput, o: LineOptions): RacingLine {
  const n = d.count;
  const raw = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const k = d.curvature[i] ?? 0;
    const amt = Math.max(-1, Math.min(1, k / o.fullAtCurv));
    // Inside of a left turn (+k) is the left side = negative lateral.
    raw[i] = -amt * o.insideFrac * ((d.width[i] ?? 0) / 2);
  }
  const offset = o.marginM === undefined ? smooth(raw, n, o.smoothSamples, d.closed) : flowLine(d, o.marginM);
  const bias = o.bias ?? 0;
  const x = new Float32Array(n);
  const z = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const half = (d.width[i] ?? 0) / 2 - 1;
    const off = Math.max(-half, Math.min(half, (offset[i] ?? 0) + bias + (o.extra ? (o.extra[i] ?? 0) : 0)));
    offset[i] = off;
    const rx = d.right[i * 3] ?? 0;
    const rz = d.right[i * 3 + 2] ?? 1;
    const rl = Math.hypot(rx, rz) || 1;
    x[i] = (d.pos[i * 3] ?? 0) + (rx / rl) * off;
    z[i] = (d.pos[i * 3 + 2] ?? 0) + (rz / rl) * off;
  }
  const s = new Float32Array(n);
  let acc = 0;
  for (let i = 1; i < n; i++) {
    acc += Math.hypot((x[i] ?? 0) - (x[i - 1] ?? 0), (z[i] ?? 0) - (z[i - 1] ?? 0));
    s[i] = acc;
  }
  if (d.closed) acc += Math.hypot((x[0] ?? 0) - (x[n - 1] ?? 0), (z[0] ?? 0) - (z[n - 1] ?? 0));
  // Line curvature from heading change over +-2 samples.
  const curv = new Float32Array(n);
  const at = (i: number): number => (d.closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i)));
  for (let i = 0; i < n; i++) {
    const a = at(i - 2);
    const b = at(i);
    const c = at(i + 2);
    const h1 = Math.atan2(-((z[b] ?? 0) - (z[a] ?? 0)), (x[b] ?? 0) - (x[a] ?? 0));
    const h2 = Math.atan2(-((z[c] ?? 0) - (z[b] ?? 0)), (x[c] ?? 0) - (x[b] ?? 0));
    let dh = h2 - h1;
    while (dh > Math.PI) dh -= 2 * Math.PI;
    while (dh < -Math.PI) dh += 2 * Math.PI;
    const len = Math.hypot((x[c] ?? 0) - (x[a] ?? 0), (z[c] ?? 0) - (z[a] ?? 0)) / 2 || 1;
    curv[i] = dh / len;
  }
  return { count: n, closed: d.closed, lengthM: acc, x, z, s, curvature: smooth(curv, n, 2, d.closed), offset };
}
