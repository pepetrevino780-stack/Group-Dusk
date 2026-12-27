// Kinematic AI (CLAUDE.md section 13.6): outside the 150 m simulation bubble an AI car moves along
// its racing line at profile speed (same mistake model), without Rapier. Also drives the ghost
// rivals of Challenge tiers 1-2. Pure: numbers only, deterministic.
import { CONFIG } from '../../config';
import type { RacingLine } from './racingLine';

const A = CONFIG.ai;

export interface KinematicOptions {
  /** Target-speed look-ahead (s). */
  brakeLookS: number;
  /** Max acceleration / deceleration (m/s^2). */
  accel: number;
  decel: number;
  /** Pace calibration: kinematic speed = profile x pace (matches the physics AI's times). */
  pace: number;
  /** Line-distance windows (unwrapped within a lap) where a mistake costs speed. */
  slowZones?: ReadonlyArray<{ from: number; to: number; mul: number }>;
}

export class KinematicRunner {
  readonly line: RacingLine;
  readonly profile: Float32Array;
  private readonly o: KinematicOptions;
  /** Distance along the racing line, unwrapped over laps (m). */
  ls = 0;
  v = 0;
  /** Sample index at ls (updated by step). */
  index = 0;

  constructor(line: RacingLine, profile: Float32Array, o: KinematicOptions) {
    this.line = line;
    this.profile = profile;
    this.o = o;
  }

  get lap(): number {
    return this.line.closed ? Math.floor(this.ls / this.line.lengthM) : 0;
  }

  /** Distance within the current lap. */
  get lapLs(): number {
    return this.line.closed ? this.ls - this.lap * this.line.lengthM : Math.min(this.ls, this.line.lengthM);
  }

  /** Sample at a within-lap line distance (binary search on line.s). */
  indexAt(lapLs: number): number {
    const s = this.line.s;
    let lo = 0;
    let hi = this.line.count - 1;
    if (lapLs <= 0) return 0;
    if (lapLs >= (s[hi] ?? 0)) return hi;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if ((s[mid] ?? 0) <= lapLs) lo = mid;
      else hi = mid;
    }
    return lo;
  }

  /** Fraction between index and index + 1 at the current ls. */
  get frac(): number {
    const s = this.line.s;
    const i = this.index;
    const a = s[i] ?? 0;
    const b = i + 1 < this.line.count ? (s[i + 1] ?? a) : this.line.closed ? this.line.lengthM : a;
    return b > a ? Math.max(0, Math.min(1, (this.lapLs - a) / (b - a))) : 0;
  }

  set(ls: number, v: number): void {
    this.ls = ls;
    this.v = v;
    this.index = this.indexAt(this.lapLs);
  }

  /** One fixed step. speedMul: biorhythm / hidden assist; top: top speed of the car (m/s). */
  step(dt: number, speedMul: number, cap = Infinity, top = Infinity): void {
    const L = this.line;
    const look = this.lapLs + this.v * this.o.brakeLookS;
    const lookLs = L.closed ? look % L.lengthM : Math.min(look, L.lengthM);
    let target = (this.profile[this.indexAt(lookLs)] ?? 0) * this.o.pace * speedMul;
    if (this.o.slowZones) {
      const here = this.lapLs;
      for (const z of this.o.slowZones) if (here >= z.from && here <= z.to) target *= z.mul;
    }
    target = Math.min(cap, Math.max(A.minSpeed, target));
    const dv = target - this.v;
    // Near its top speed a car gains little (top: with nitro if it burns)
    const pull = Math.max(0.12, Math.min(1, CONFIG.challenge.kinPull * (1 - (this.v / top) ** 2)));
    this.v += dv > 0 ? Math.min(dv, this.o.accel * pull * dt) : Math.max(dv, -this.o.decel * dt);
    this.ls += this.v * dt;
    if (!L.closed) this.ls = Math.min(this.ls, L.lengthM);
    this.index = this.indexAt(this.lapLs);
  }
}
