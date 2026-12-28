// Simple AI driver: pure pursuit steering on the racing line + PID speed control (section 13.6).
// Pure numbers in, InputState out (no Rapier/Three), so it is testable and reusable.
import { CONFIG } from '../../config';
import type { InputState } from '../../types';
import type { RacingLine } from './racingLine';

const A = CONFIG.ai;

export interface CarKinematics {
  x: number;
  z: number;
  /** Horizontal forward unit vector. */
  fx: number;
  fz: number;
  /** Signed forward speed (m/s). */
  speed: number;
  /** Largest driven-wheel slip (m/s), for traction control (0 if unknown). */
  slip?: number;
}

export interface DriverCar {
  wheelbase: number;
  /** Max steer angle (rad) at the given |speed|. */
  maxSteerAt(absSpeed: number): number;
  /** Target-speed look-ahead (s); default CONFIG.ai.brakeLookS. */
  brakeLookS?: number;
  /** The car answers the wheel this much later (s). */
  lateS?: number;
}

export class AutoDriver {
  readonly line: RacingLine;
  readonly profile: Float32Array;
  private readonly car: DriverCar;
  /** Nearest line sample. */
  index = 0;
  private integ = 0;
  private lastErr = 0;
  /** Target speed scale (personality / variation). */
  speedMul = 1;
  /** Sideways shift from the racing line (m, + = right) and speed limit: racing in a pack. */
  lateral = 0;
  speedCap = Infinity;
  /** Distance from the racing line at the last update (m). */
  lineError = 0;

  constructor(line: RacingLine, profile: Float32Array, car: DriverCar) {
    this.line = line;
    this.profile = profile;
    this.car = car;
  }

  reset(index = 0): void {
    this.index = index;
    this.integ = 0;
    this.lastErr = 0;
  }

  /** Re-find the nearest sample (after a respawn / teleport). */
  relocate(x: number, z: number): void {
    const L = this.line;
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < L.count; i++) {
      const d = ((L.x[i] ?? 0) - x) ** 2 + ((L.z[i] ?? 0) - z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    this.index = best;
  }

  private wrap(i: number): number {
    const n = this.line.count;
    return this.line.closed ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i));
  }

  update(k: CarKinematics, dt: number, out: InputState): InputState {
    const L = this.line;
    // Track the nearest sample with a local forward search.
    let best = this.index;
    let bestD = Infinity;
    for (let o = -5; o <= 40; o++) {
      const i = this.wrap(this.index + o);
      const d = ((L.x[i] ?? 0) - k.x) ** 2 + ((L.z[i] ?? 0) - k.z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (bestD > 30 * 30) this.relocate(k.x, k.z);
    else this.index = best;
    // Off the line (sliding wide, recovering from a mistake): slow down until back on it.
    let cross = Math.sqrt(bestD);
    if (this.lateral !== 0) {
      const a = this.wrap(this.index - 1);
      const b = this.wrap(this.index + 1);
      const tx = (L.x[b] ?? 0) - (L.x[a] ?? 0);
      const tz = (L.z[b] ?? 0) - (L.z[a] ?? 0);
      const l = Math.hypot(tx, tz) || 1;
      const off = ((k.z - (L.z[this.index] ?? 0)) * tx - (k.x - (L.x[this.index] ?? 0)) * tz) / l;
      cross = Math.abs(off - this.lateral);
    }
    this.lineError = cross;
    const absV = Math.abs(k.speed);
    // Pure pursuit: look-ahead Ld = 0.6 v + 6.
    const ld = A.lookAheadK * absV + A.lookAheadMin;
    const s0 = L.s[this.index] ?? 0;
    let j = this.index;
    for (let c = 0; c < L.count; c++) {
      const nj = this.wrap(j + 1);
      if (nj === j) break;
      let ds = (L.s[nj] ?? 0) - s0;
      if (ds < 0) ds += L.lengthM;
      j = nj;
      if (ds >= ld) break;
    }
    // A car that answers late is steered from where it will be by then
    const late = absV * (this.car.lateS ?? 0) * A.lateUse;
    let dx = (L.x[j] ?? 0) - k.x - k.fx * late;
    let dz = (L.z[j] ?? 0) - k.z - k.fz * late;
    if (this.lateral !== 0) {
      const p = this.wrap(j - 1);
      const tx = (L.x[j] ?? 0) - (L.x[p] ?? 0);
      const tz = (L.z[j] ?? 0) - (L.z[p] ?? 0);
      const l = Math.hypot(tx, tz) || 1;
      dx += (-tz / l) * this.lateral; // right of the direction of travel
      dz += (tx / l) * this.lateral;
    }
    const alpha = Math.atan2(k.fz * dx - k.fx * dz, k.fx * dx + k.fz * dz); // + = target to the left
    const dist = Math.hypot(dx, dz) || ld;
    const delta = Math.atan((2 * this.car.wheelbase * Math.sin(alpha)) / dist);
    const maxSteer = this.car.maxSteerAt(absV);
    out.steer = Math.max(-1, Math.min(1, -delta / maxSteer)); // input + = right
    // Speed: target a little ahead (braking reaction), PID on the error.
    const look = this.car.brakeLookS ?? A.brakeLookS;
    const ahead = this.wrap(this.index + Math.round((absV * look) / Math.max(0.5, A.sampleM)));
    const offLine = Math.min(1, Math.max(0, (cross - A.offLineStartM) / A.offLineRangeM));
    const target = Math.min(this.speedCap, Math.max(A.minSpeed, (this.profile[ahead] ?? 0) * this.speedMul * (1 - A.offLineSlow * offLine)));
    const err = target - k.speed;
    const P = A.pid;
    this.integ = Math.max(-P.iClamp, Math.min(P.iClamp, this.integ + err * dt));
    const deriv = dt > 0 ? (err - this.lastErr) / dt : 0;
    this.lastErr = err;
    const u = P.kp * err + P.ki * this.integ + P.kd * deriv;
    out.throttle = u > 0 ? Math.min(1, u) : 0;
    // Traction control: wheelspin cuts the throttle (RWD cars on loose surfaces).
    const slip = k.slip ?? 0;
    if (out.throttle > 0 && slip > A.tcSlipStart) {
      out.throttle *= Math.max(A.tcMinThrottle, 1 - (slip - A.tcSlipStart) / A.tcSlipRange);
    }
    out.brake = u < 0 ? Math.min(1, -u) : 0;
    out.handbrake = false;
    out.resetPressed = false;
    out.cameraPressed = false;
    return out;
  }
}
