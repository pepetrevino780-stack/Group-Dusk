// Steering help for the player (Easy handling): hands off, the car follows the road it is on; while
// you steer the way the road goes, it trims too much or adds a little. Steering the other way, a
// drift, the handbrake or reversing is always all yours. Pure, no allocation per tick.
import { CONFIG } from '../config';
import { speedGrip } from '../car/vehicle';
import { makeRoadHit, type RoadLine } from '../stage/roadIndex';
import type { SideRoad } from '../stage/sideRoads';

const S = CONFIG.steerHelp;
const D = CONFIG.drift;
const _hit = makeRoadHit();

export interface HelpCar {
  x: number;
  z: number;
  /** Horizontal unit vector the car points along. */
  fx: number;
  fz: number;
  speed: number;
  /** Fastest turn of this car right now (rad/s), Vehicle.maxYaw. */
  maxYaw?: number;
}

/** Steering (-1..1, + = right) that keeps this car going along the road at its present offset. */
export function roadSteer(road: RoadLine, sample: number, lateral: number, car: HelpCar): number {
  const ahead = S.aheadM + car.speed * S.aheadS;
  const n = road.count;
  const step = Math.max(1, Math.round(ahead / CONFIG.stage.sampleM));
  const i = road.closed ? (sample + step) % n : Math.min(n - 1, sample + step);
  const half = Math.max(0.5, (road.width[i] ?? 8) / 2 - S.edgeM);
  const lat = Math.max(-half, Math.min(half, lateral));
  const dx = (road.pos[i * 3] ?? 0) + (road.right[i * 3] ?? 0) * lat - car.x;
  const dz = (road.pos[i * 3 + 2] ?? 0) + (road.right[i * 3 + 2] ?? 0) * lat - car.z;
  const d = Math.hypot(dx, dz) || 1;
  // Pure pursuit: turn rate of the arc through that point (+ = right).
  const sin = (car.fx * dz - car.fz * dx) / d;
  const cos = (car.fx * dx + car.fz * dz) / d;
  if (cos <= 0) return 0; // facing the wrong way
  const yaw = (2 * car.speed * sin) / d;
  const max = car.maxYaw ?? Math.min(CONFIG.handling.yawRateMaxLow, 14 / Math.max(car.speed, 1));
  return Math.max(-1, Math.min(1, yaw / max));
}

/** How fast the car is crossing this road (m/s, + = to the right), seen a moment ahead. */
export function crossing(road: RoadLine, sample: number, car: HelpCar): number {
  const k = sample + Math.round((car.speed * 0.12) / CONFIG.stage.sampleM);
  const i = road.closed ? k % road.count : Math.min(road.count - 1, k);
  return car.speed * (car.fx * (road.right[i * 3] ?? 0) + car.fz * (road.right[i * 3 + 2] ?? 0));
}

/** Where a path leaves there is reason to cross the road quickly toward it: more of it is allowed. */
export function forkRoom(sides: readonly SideRoad[], s: number, cross: number): number {
  const [before, after] = S.forkM;
  for (const { def, away } of sides) if (cross * away > 0 && s > def.from - before && s < def.from + after) return S.crossFork;
  return 1;
}

const share = (x: number, a: number, b: number): number => Math.max(0, Math.min(1, (x - a) / (b - a)));

/** Braking (m/s^2) it would take from here to make the hardest bend coming up. */
export function brakingNeed(road: RoadLine, curvature: Float32Array, sample: number, speed: number, maxYaw: number): number {
  const base = (maxYaw * speed * S.lateGrip) / speedGrip(speed); // cornering (m/s^2) before the grip that comes with speed
  const step = 3;
  const last = Math.round(S.lateLookM / CONFIG.stage.sampleM);
  let need = 0;
  for (let k = 4; k < last; k += step) {
    const i = road.closed ? (sample + k) % road.count : sample + k;
    if (i >= road.count) break;
    const c = Math.abs(curvature[i] ?? 0);
    if (c < 0.004) continue;
    // Speed at which this bend just holds
    let v = Math.sqrt(base / c);
    for (let q = 0; q < 3; q++) v = Math.sqrt((base * speedGrip(Math.min(v, speed))) / c);
    if (v >= speed) continue;
    need = Math.max(need, (speed * speed - v * v) / (2 * Math.max(5, k * CONFIG.stage.sampleM - speed * 0.1)));
  }
  return need;
}

export interface BendHelp {
  /** 0..1: extra grip, the car is running wide. */
  hold: number;
  /** 0..1: comes off the gas and slows down, the bend ahead is too tight for this speed. */
  ease: number;
}

/** How much too fast this car is for the road under it and just ahead. `curvature` is per road sample.
 *  sliding: maxYaw is what the slide can do, and only the bend it is in counts. */
export function bendHelp(road: RoadLine, curvature: Float32Array, sample: number, lateral: number, speed: number, maxYaw: number, steer: number, out: BendHelp, sliding = false): void {
  out.hold = out.ease = 0;
  if (maxYaw <= 0 || speed < S.againstMs[0]) return;
  const n = road.count;
  const at = (m: number): number => {
    const k = sample + Math.round(m / CONFIG.stage.sampleM);
    return curvature[road.closed ? ((k % n) + n) % n : Math.min(n - 1, k)] ?? 0;
  };
  const now = (at(speed * 0.12) * speed) / maxYaw;
  let ahead = Math.abs(now);
  for (const s of S.lookS) ahead = Math.max(ahead, Math.abs(at(speed * s) * speed) / maxYaw);
  // Curvature + = left, so the outside is on the right (+ lateral); steering + = right.
  const wide = share((lateral * Math.sign(now)) / Math.max(1, (road.width[sample] ?? 8) / 2), S.wide[0], S.wide[1]);
  const from = (p: typeof S.hold | typeof S.ease, k: 0 | 1): number => p[0][k] + (p[1][k] - p[0][k]) * wide;
  out.ease = share(ahead, from(S.ease, 0), from(S.ease, 1));
  if (!sliding) out.ease = Math.max(out.ease, share(brakingNeed(road, curvature, sample, speed, maxYaw), S.lateMs2[0], S.lateMs2[1]));
  // Extra grip only into the bend, never for turning off the road.
  if (Math.abs(steer) < S.idleBelow || steer * now <= 0) out.hold = share(Math.abs(now), from(S.hold, 0), from(S.hold, 1));
}

export interface SlideRoom {
  /** 0..1: how tight the bend is that the car slides through (Vehicle.mods.tight). */
  tight: number;
  /** Most sideways pull (m/s^2) that does not cut across the inside edge (Vehicle.mods.pullMax). */
  pullMax: number;
}

/** The road under a slide turning `dir` (+1 = right), for a car at `lateral` moving (vx, vz). A tight bend takes the
 *  whole slide, a wide one less of it; and holding the key does not take the car off on the inside. */
export function slideRoom(road: RoadLine, curvature: Float32Array, sample: number, lateral: number, vx: number, vz: number, dir: number, room: number, out: SlideRoom): void {
  const n = road.count;
  const speed = Math.hypot(vx, vz);
  const wrap = (k: number): number => (road.closed ? ((k % n) + n) % n : Math.max(0, Math.min(n - 1, k)));
  let k = 0;
  for (let m = -9; m < speed * 0.9 + 6; m += 3) k = Math.max(k, -(curvature[wrap(sample + Math.round(m / CONFIG.stage.sampleM))] ?? 0) * dir);
  const [wide, tight] = D.tightR;
  out.tight = share(k, 1 / wide, 1 / tight);
  if (room > 1) {
    out.pullMax = Infinity; // a path leaves here: cutting across is the point
    return;
  }
  const i = wrap(sample);
  const inward = (vx * (road.right[i * 3] ?? 0) + vz * (road.right[i * 3 + 2] ?? 0)) * dir;
  const margin = (road.width[i] ?? 8) / 2 - D.insideM - lateral * dir;
  const T = D.insideS;
  const here = Math.max(0, -(curvature[wrap(sample + Math.round((speed * T * 0.5) / CONFIG.stage.sampleM))] ?? 0) * dir);
  out.pullMax = speed * speed * here + (2 * (margin - inward * T)) / (T * T);
}

/** Moves the car's help toward `want`: quickly on, gently off. */
export function easeHelp(mods: BendHelp, want: BendHelp, dt: number): void {
  for (const k of ['hold', 'ease'] as const) {
    const w = want[k];
    mods[k] = w > mods[k] ? Math.min(w, mods[k] + S.holdUp * dt) : Math.max(w, mods[k] - S.holdDown * dt);
  }
}

/** What the car gets for what the player presses. `cross` = crossing(): a key held at high speed takes the
 *  car across the road, not off it; `room` = forkRoom(). */
export function helpedSteer(steer: number, road: number, speed: number, cross = 0, room = 1): number {
  const s = pressed(steer, road, speed);
  if (s * cross <= 0) return s;
  return s + (road - s) * share(speed, S.crossFrom[0], S.crossFrom[1]) * share(Math.abs(cross), S.crossMs[0] * room, S.crossMs[1] * room);
}

function pressed(steer: number, road: number, speed: number): number {
  const a = Math.abs(steer);
  if (a < S.idleBelow) return steer + (road * S.idle - steer) * (1 - a / S.idleBelow) ** 0.5;
  if (steer * road <= 0) {
    const [v0, v1] = S.againstMs;
    return steer * (1 - (1 - S.against) * Math.max(0, Math.min(1, (speed - v0) / (v1 - v0))));
  }
  const w = S.blend * Math.min(1, (a - S.idleBelow) / 0.3);
  return steer + (road - steer) * w;
}

/** The side road this point is on (and no longer on the main road), or null. */
export function sideRoadUnder(sides: readonly SideRoad[], x: number, z: number, mainEdge: number): SideRoad | null {
  if (mainEdge < S.leaveM) return null;
  for (const s of sides) {
    const b = s.line.bounds;
    if (x < b.minX - 8 || x > b.maxX + 8 || z < b.minZ - 8 || z > b.maxZ + 8) continue;
    if (s.index.nearest(x, z, 10, _hit) && _hit.dist < _hit.width / 2 + 1.5) return s;
  }
  return null;
}
