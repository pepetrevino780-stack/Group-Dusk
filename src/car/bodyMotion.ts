// Visible suspension: the body rides on springs above the wheels. It dives under braking, squats
// under power, leans in corners, drops on landings and shakes over loose ground, while each wheel
// follows small bumps. Visual only: physics, ghosts and lap times never read it. Pure (no Three).
import { CONFIG } from '../config';
import type { Ground } from '../types';

const B = CONFIG.bodyMotion;

export interface MotionInput {
  /** Velocity in the car's own frame (m/s): forward, up, right. */
  fwd: number;
  up: number;
  right: number;
  /** Yaw rate (rad/s, + = left): turns the frame, so cornering shows up as side load. */
  yawRate: number;
  wheelX: number;
  contact: readonly boolean[];
  surface: readonly Ground[];
  offroad: readonly boolean[];
}

const clamp = (v: number, a: number): number => Math.max(-a, Math.min(a, v));

/** Smooth 1D value noise, -1..1, same everywhere (bumps belong to the road, not to a car). */
export function bumpNoise(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const h = (n: number): number => {
    let t = Math.imul(n ^ 0x5bd1e995, 0x27d4eb2d);
    t = Math.imul(t ^ (t >>> 15), 0x85ebca6b);
    return ((t ^ (t >>> 13)) >>> 0) / 2147483648 - 1;
  };
  return h(i) + (h(i + 1) - h(i)) * f * f * (3 - 2 * f);
}

/** Index layout of `curr` / `prev`: 0 pitch, 1 roll, 2 heave, 3..6 wheel bumps (FL FR RL RR). */
export const MOTION_CHANNELS = 7;

export class BodyMotion {
  readonly prev = new Float32Array(MOTION_CHANNELS);
  readonly curr = new Float32Array(MOTION_CHANNELS);
  /** 0..1: how rough the ground feels right now (also drives the camera rumble). */
  rough = 0;
  private readonly vel = new Float32Array(3);
  private lastFwd = 0;
  private lastUp = 0;
  private lastRight = 0;
  private fresh = true;
  private dist = 0;
  /** How much this car leans and dives (1 = the average car), and its spring rate. */
  private readonly lean: number;
  private readonly hz: number;

  constructor(lean = 1, spring = 1) {
    this.lean = lean;
    this.hz = B.springHz * Math.sqrt(spring);
  }

  reset(): void {
    this.prev.fill(0);
    this.curr.fill(0);
    this.vel.fill(0);
    this.rough = 0;
    this.fresh = true;
  }

  /** One fixed tick after the physics step. */
  tick(m: MotionInput, dt: number): void {
    this.prev.set(this.curr);
    if (this.fresh) {
      this.lastFwd = m.fwd;
      this.lastUp = m.up;
      this.lastRight = m.right;
      this.fresh = false;
    }
    const aFwd = clamp((m.fwd - this.lastFwd) / dt, B.maxAccel);
    // Side load = change of sideways speed plus the turn itself (v x yaw rate; left turn = left).
    const aRight = clamp((m.right - this.lastRight) / dt - m.fwd * m.yawRate, B.maxAccel);
    const aUp = clamp((m.up - this.lastUp) / dt, B.maxAccelUp);
    this.lastFwd = m.fwd;
    this.lastUp = m.up;
    this.lastRight = m.right;
    this.dist += m.fwd * dt;

    const sp = Math.min(1, Math.abs(m.fwd) / B.bumpFullSpeed);
    let bumpF = 0;
    let bumpL = 0;
    let avg = 0;
    let rough = 0;
    for (let i = 0; i < 4; i++) {
      const s = m.surface[i] ?? 'gravel';
      const amp = m.contact[i] ? (m.offroad[i] ? B.bump.offroad : B.bump[s]) * sp : 0;
      // The rear wheel meets the same bump one wheelbase later.
      const x = (this.dist + (i < 2 ? m.wheelX : -m.wheelX)) * B.bumpPerM + (i % 2) * 517.3;
      const b = bumpNoise(x) * amp;
      this.curr[3 + i] = b;
      avg += b / 4;
      bumpF += i < 2 ? b / 2 : -b / 2;
      bumpL += i % 2 === 0 ? b / 2 : -b / 2;
      rough += amp / B.bump.offroad / 4;
    }
    this.rough = rough;

    this.spring(0, aFwd * B.pitchPerAccel * this.lean + bumpF * B.bumpToPitch, B.pitchMax * Math.max(1, this.lean), dt);
    this.spring(1, -aRight * B.rollPerAccel * this.lean + bumpL * B.bumpToRoll, B.rollMax * Math.max(1, this.lean), dt);
    this.spring(2, -aUp * B.heavePerAccel + avg * B.bumpToHeave, B.heaveMax, dt);
  }

  private spring(k: number, target: number, max: number, dt: number): void {
    const w = this.hz * Math.PI * 2;
    const x = this.curr[k] ?? 0;
    let v = this.vel[k] ?? 0;
    v += (w * w * (target - x) - 2 * B.damping * w * v) * dt;
    const n = clamp(x + v * dt, max);
    if (Math.abs(n) >= max && Math.sign(v) === Math.sign(n)) v = 0; // bump stop
    this.vel[k] = v;
    this.curr[k] = n;
  }
}
