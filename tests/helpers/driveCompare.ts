// One car through the same set of moves on one kind of ground: launch, steering answer, entry off the gas, exit on
// the gas, held slide, brakes. Easy handling, like the player starts with.
import { poseFromYaw, type Vehicle } from '../../src/car/vehicle';
import type { CarId, Ground } from '../../src/types';
import { makeOpenSim, type Sim } from './sim';

const DEG = 180 / Math.PI;
export const yawOf = (c: Vehicle): number => {
  const q = c.currQuat;
  return Math.atan2(-2 * (q.x * q.z - q.w * q.y), 1 - 2 * (q.y * q.y + q.z * q.z));
};
const wrap = (d: number): number => Math.atan2(Math.sin(d), Math.cos(d));
const heading = (c: Vehicle): number => Math.atan2(-c.vel.z, c.vel.x);
/** Slide angle in degrees, + = tail out in a right-hand bend. */
const slide = (c: Vehicle): number => wrap(heading(c) - yawOf(c)) * DEG;

/** Straight along +x at `v` m/s, everything settled. */
function run(sim: Sim, v: number): void {
  sim.car.reset(poseFromYaw(-2500, 1.2, 0, 0));
  sim.car.nitro = 0;
  for (let t = 0; t < 60; t++) sim.tick(sim.input.set(0, 0, 0, true));
  for (let t = 0; t < 2400 && sim.car.speed < v; t++) sim.tick(sim.input.set(0, 1));
}

export interface DriveNumbers {
  /** s to 30 and 50 m/s. */
  to30S: number;
  to50S: number;
  /** Steady bend at 35 m/s: g; s until the nose has 63 % of that turn. */
  bendG: number;
  answerS: number;
  /** ... and until it has stopped turning after letting go. */
  stopS: number;
  /** Turning in at 45 m/s off the gas: how far round after 1.2 s (deg), how far the tail steps out (deg). */
  entry: number;
  entryTail: number;
  /** Full gas out of a tight bend from 15 m/s, 2.5 s: speed (m/s), way round (deg), tail (deg). */
  exitV: number;
  exitTurn: number;
  exitTail: number;
  /** Handbrake slide from 22 m/s held 2 s: angle, share of speed kept, s to straighten. */
  drift: number;
  driftKeepS: number;
  driftOutS: number;
  /** m from 40 m/s to a stop. */
  brake: number;
}

export async function drivetrainTable(car: CarId, ground: Ground): Promise<DriveNumbers> {
  const sim = await makeOpenSim(car, ground, true);
  const c = sim.car;
  const { input } = sim;
  // Launch
  run(sim, 0.5);
  let [to30S, to50S] = [Number.NaN, Number.NaN];
  for (let t = 0; t < 40 * 60 && Number.isNaN(to50S); t++) {
    sim.tick(input.set(0, 1));
    if (Number.isNaN(to30S) && c.speed > 30) to30S = t / 60;
    if (c.speed > 50) to50S = t / 60;
  }
  // Steady bend and the answer to the wheel
  run(sim, 35);
  const rates: number[] = [];
  let last = yawOf(c);
  for (let t = 0; t < 110; t++) {
    sim.tick(input.set(1, c.speed < 35 ? 0.8 : 0.2));
    rates.push(Math.abs(wrap(yawOf(c) - last)) * 60);
    last = yawOf(c);
  }
  const steady = rates.slice(70).reduce((a, b) => a + b, 0) / 40;
  const bendG = (steady * c.vel.length()) / 9.81;
  const answerS = rates.findIndex((r) => r > steady * 0.63) / 60;
  let stopS = 0;
  last = yawOf(c);
  for (let t = 0; t < 90; t++) {
    sim.tick(input.set(0, 0.5));
    if (Math.abs(wrap(yawOf(c) - last)) * 60 > steady * 0.15) stopS = (t + 1) / 60;
    last = yawOf(c);
  }
  // Entry off the gas
  run(sim, 45);
  let entryTail = 0;
  const h0 = heading(c);
  for (let t = 0; t < 72; t++) {
    sim.tick(input.set(1, 0));
    entryTail = Math.max(entryTail, slide(c));
  }
  const entry = Math.abs(wrap(heading(c) - h0)) * DEG;
  // Exit on the gas
  run(sim, 15);
  for (let t = 0; t < 50; t++) sim.tick(input.set(1, c.speed < 15 ? 0.6 : 0));
  let [exitTurn, exitTail] = [0, 0];
  let h = heading(c);
  for (let t = 0; t < 150; t++) {
    sim.tick(input.set(1, 1));
    exitTurn += Math.abs(wrap(heading(c) - h)) * DEG;
    h = heading(c);
    if (t > 15) exitTail = Math.max(exitTail, slide(c));
  }
  const exitV = c.vel.length();
  // Slide
  run(sim, 22);
  for (let t = 0; t < 14; t++) sim.tick(input.set(1, 1, 0, true));
  let [sum, n] = [0, 0];
  for (let t = 0; t < 120; t++) {
    sim.tick(input.set(0.85, 1));
    if (t > 40) {
      sum += slide(c);
      n++;
    }
  }
  const driftKeepS = c.vel.length() / 22;
  let driftOutS = 0;
  for (let t = 0; t < 180; t++) {
    sim.tick(input.set(0, 1));
    if (Math.abs(slide(c)) > 4) driftOutS = t / 60;
  }
  // Brakes
  run(sim, 40);
  const x0 = c.currPos.x;
  for (let t = 0; t < 900 && c.speed > 0.6; t++) sim.tick(input.set(0, 0, 1));
  const brake = c.currPos.x - x0;
  sim.dispose();
  return { to30S, to50S, bendG, answerS, stopS, entry, entryTail, exitV, exitTurn, exitTail, drift: sum / n, driftKeepS, driftOutS, brake };
}
