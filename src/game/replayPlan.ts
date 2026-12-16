// Replay camera planning (section 13.8). Pure: no Three.js / DOM.
// Trackside cameras stand at fixed spots beside the road, alternating sides; the replay cuts to
// whichever spot is nearest the car (with hysteresis so it does not flicker between two).
import { CONFIG } from '../config';

const R = CONFIG.replay;

/** The parts of StageData the planner needs (3 floats per sample in pos / right). */
export interface RoadSamples {
  count: number;
  lengthM: number;
  pos: Float32Array;
  right: Float32Array;
  width: Float32Array;
  /** Sample indices of the checkpoint gates (their banners would block a camera). */
  gates: readonly number[];
}

/** Spot positions, 3 floats each (x, y, z). */
export function tracksideSpots(d: RoadSamples): Float32Array {
  const ds = d.lengthM / Math.max(1, d.count - 1);
  const step = Math.max(1, Math.round(R.tracksideSpacingM / Math.max(ds, 1e-3)));
  const n = Math.max(1, Math.floor((d.count - 1) / step) + 1);
  const out = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) {
    const i = clearOfGates(d, Math.min(d.count - 1, k * step), ds);
    const side = k % 2 === 0 ? 1 : -1;
    const off = side * ((d.width[i] ?? 7) / 2 + R.tracksideSideM);
    const j = i * 3;
    // Flatten the road's right vector so banking does not tilt the offset up or down.
    const rx = d.right[j] ?? 0;
    const rz = d.right[j + 2] ?? 1;
    const rl = Math.hypot(rx, rz) || 1;
    out[k * 3] = (d.pos[j] ?? 0) + (rx / rl) * off;
    out[k * 3 + 1] = (d.pos[j + 1] ?? 0) + R.tracksideHeightM;
    out[k * 3 + 2] = (d.pos[j + 2] ?? 0) + (rz / rl) * off;
  }
  return out;
}

/** Move a spot's sample away from any gate (forward, or back near the end of the road). */
function clearOfGates(d: RoadSamples, i: number, ds: number): number {
  const clear = Math.ceil(R.tracksideGateClearM / Math.max(ds, 1e-3));
  for (const g of d.gates) {
    if (Math.abs(g - i) >= clear) continue;
    const fwd = g + clear;
    return fwd <= d.count - 1 ? fwd : Math.max(0, g - clear);
  }
  return i;
}

/** Index of the spot to use for a car at (x, y, z), given the current one (-1 = none). */
export function pickSpot(spots: Float32Array, x: number, y: number, z: number, current: number): number {
  const n = spots.length / 3;
  let best = -1;
  let bestD = Infinity;
  for (let k = 0; k < n; k++) {
    const d = dist2(spots, k, x, y, z);
    if (d < bestD) {
      bestD = d;
      best = k;
    }
  }
  if (current < 0 || current >= n || best === current) return best;
  const cur = Math.sqrt(dist2(spots, current, x, y, z));
  return cur - Math.sqrt(bestD) > R.tracksideSwitchM ? best : current;
}

/** Field of view (deg) that keeps about tracksideFrameM of scene around the car in frame. */
export function tracksideFov(distM: number): number {
  const deg = (2 * Math.atan(R.tracksideFrameM / Math.max(0.1, distM)) * 180) / Math.PI;
  return Math.max(R.tracksideFov[0] ?? 14, Math.min(R.tracksideFov[1] ?? 55, deg));
}

/** Replay time after advancing dt (s): holds on the last frame, then loops from GO. */
export function advanceReplay(t: number, dt: number, speed: number, durationS: number): number {
  const next = t + dt * speed;
  return next > durationS + R.endHoldS ? 0 : next;
}

function dist2(s: Float32Array, k: number, x: number, y: number, z: number): number {
  const dx = (s[k * 3] ?? 0) - x;
  const dy = (s[k * 3 + 1] ?? 0) - y;
  const dz = (s[k * 3 + 2] ?? 0) - z;
  return dx * dx + dy * dy + dz * dz;
}
