// The slide in formulas (pure): how far the car may turn sideways, how hard it is pulled round the corner,
// what the angle costs in speed. The vehicle applies them each tick; the rivals plan with the same ones.
import { CONFIG } from '../config';
import type { CarDef } from './carDefs';

const D = CONFIG.drift;
const RAD = Math.PI / 180;
export type Drive = keyof typeof CONFIG.drift.drive;

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
/** [v0, y0, v1, y1]: straight line between two speeds, flat outside. */
const along = (t: readonly [number, number, number, number], v: number): number => t[1] + (t[3] - t[1]) * clamp01((v - t[0]) / (t[2] - t[0]));

/** Largest slide angle (deg) at this speed: slow, tight corners take far more of it than fast, wide ones. */
export function driftMaxAngle(v: number, c: CarDef['cfg'], groundAngle: number, gas: number, hand: boolean): number {
  const w = D.drive[c.drive];
  return Math.min(D.angleMax, (along(D.angleAt, v) * w.angle + w.gas * gas + (hand ? D.angleHand : 0)) * c.driftAngle * groundAngle);
}

/** Share of the sideways pull the steering asks for: 1 = into the corner, falling on opposite lock. */
export function turnShare(into: number): number {
  const t = clamp01((into + 1) / 2);
  return D.latMin + (1 - D.latMin) * t * t * (3 - 2 * t);
}

/** Steering (-1..1) that gives this share: the other way round. */
export function steerForShare(share: number): number {
  let [lo, hi] = [-1, 1];
  for (let q = 0; q < 12; q++) {
    const m = (lo + hi) / 2;
    if (turnShare(m) < share) lo = m;
    else hi = m;
  }
  return lo;
}

/** Sideways pull (m/s^2) of tyres sliding in full; grip = friction of the front tyres. */
export function tyrePull(v: number, grip: number, c: CarDef['cfg']): number {
  return grip * 9.81 * D.latShare * c.driftGrip * along(D.latAt, v);
}

/** Sideways pull (m/s^2) of a slide at full steering and gas: what a driver can plan with. */
export function fullPull(v: number, grip: number, c: CarDef['cfg'], engine: number, g: { driftAngle: number; dig: number }): number {
  const a = driftMaxAngle(v, c, g.driftAngle, 1, false) * RAD;
  return tyrePull(v, grip, c) + slideThrust(engine, grip, c.drive, g.dig, a) * Math.sin(a);
}

/** Push of the driven wheels (m/s^2) that the ground takes in a slide. `engine` = m/s^2 the engine offers. */
export function slideThrust(engine: number, grip: number, drive: Drive, dig: number, beta: number): number {
  const a = clamp01((Math.abs(beta) / RAD - D.digDeg[0]) / (D.digDeg[1] - D.digDeg[0]));
  return Math.min(engine, D.drive[drive].thrust * grip * 9.81) * (1 - dig * a);
}

/** Speed the sliding tyres scrub off (m/s^2): little at a tidy angle, a lot when the car is thrown sideways or
 *  comes in too fast. */
export function scrubAt(beta: number, ground: number, v: number): number {
  return D.scrub * ground * (Math.abs(beta) / (35 * RAD)) ** D.scrubPow * (1 + D.scrubFast[1] * Math.max(0, v - D.scrubFast[0]));
}
