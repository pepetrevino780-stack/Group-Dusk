// Steering help for the player (Easy handling): hands off, the car follows the road it is on; while
// you steer the way the road goes, it trims too much or adds a little. Steering the other way, a
// drift, the handbrake or reversing is always all yours. Pure, no allocation per tick.
import { CONFIG } from '../config';
import { makeRoadHit, type RoadLine } from '../stage/roadIndex';
import type { SideRoad } from '../stage/sideRoads';

const S = CONFIG.steerHelp;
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

/** What the car gets for what the player presses. */
export function helpedSteer(steer: number, road: number, speed: number): number {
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
