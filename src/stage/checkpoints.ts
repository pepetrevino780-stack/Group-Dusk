// Checkpoint gates (CLAUDE.md section 10 step 6): sensor cuboids across the road, read through
// drainCollisionEvents. GateTracker is pure: gates count only in order; the last gate is the
// finish (point stages) or the lap line (loops: a lap is valid only if every gate was passed).
import { COLLISION, CONFIG } from '../config';
import { RAPIER } from '../core/physics';
import type { StageData } from './stageGen';

export interface GateSensor {
  gate: number;
  handle: number;
}

const _m = { x: 0, y: 0, z: 0, w: 1 };

/** Rotation quaternion from the sample's (tangent, up, right) basis, written into _m. */
function basisQuat(d: StageData, i: number): typeof _m {
  // Rotation matrix columns: X = tangent, Y = up, Z = right (chassis convention).
  const k = i * 3;
  const m00 = d.tan[k] ?? 1;
  const m10 = d.tan[k + 1] ?? 0;
  const m20 = d.tan[k + 2] ?? 0;
  const m01 = d.up[k] ?? 0;
  const m11 = d.up[k + 1] ?? 1;
  const m21 = d.up[k + 2] ?? 0;
  const m02 = d.right[k] ?? 0;
  const m12 = d.right[k + 1] ?? 0;
  const m22 = d.right[k + 2] ?? 1;
  const tr = m00 + m11 + m22;
  if (tr > 0) {
    const s = 0.5 / Math.sqrt(tr + 1);
    _m.w = 0.25 / s;
    _m.x = (m21 - m12) * s;
    _m.y = (m02 - m20) * s;
    _m.z = (m10 - m01) * s;
  } else if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    _m.w = (m21 - m12) / s;
    _m.x = 0.25 * s;
    _m.y = (m01 + m10) / s;
    _m.z = (m02 + m20) / s;
  } else if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    _m.w = (m02 - m20) / s;
    _m.x = (m01 + m10) / s;
    _m.y = 0.25 * s;
    _m.z = (m12 + m21) / s;
  } else {
    const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
    _m.w = (m10 - m01) / s;
    _m.x = (m02 + m20) / s;
    _m.y = (m12 + m21) / s;
    _m.z = 0.25 * s;
  }
  const l = Math.hypot(_m.x, _m.y, _m.z, _m.w) || 1;
  _m.x /= l;
  _m.y /= l;
  _m.z /= l;
  _m.w /= l;
  return _m;
}

export function createGateSensors(world: RAPIER.World, d: StageData, body: RAPIER.RigidBody): GateSensor[] {
  const G = CONFIG.gates;
  return d.gates.map((i, gate) => {
    const k = i * 3;
    const q = basisQuat(d, i);
    const hz = (d.width[i] ?? 0) / 2 + G.sensorMarginM;
    const desc = RAPIER.ColliderDesc.cuboid(G.sensorHalfX, G.sensorHalfY, hz)
      .setSensor(true)
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)
      .setCollisionGroups(COLLISION.sensor)
      .setTranslation(
        (d.pos[k] ?? 0) + (d.up[k] ?? 0) * G.sensorHalfY * 0.5,
        (d.pos[k + 1] ?? 0) + (d.up[k + 1] ?? 1) * G.sensorHalfY * 0.5,
        (d.pos[k + 2] ?? 0) + (d.up[k + 2] ?? 0) * G.sensorHalfY * 0.5,
      )
      .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    return { gate, handle: world.createCollider(desc, body).handle };
  });
}

export type GateResult = 'ignored' | 'split' | 'finish' | 'lap';

/** In-order gate logic. Ticks are race ticks (the timer). */
export class GateTracker {
  readonly gateCount: number;
  readonly laps: number;
  /** Next gate to pass (0-based). */
  next = 0;
  lap = 0;
  finished = false;
  /** Tick at each gate of the current run (point stage) or of the current lap (loops). */
  readonly splitTicks: number[] = [];
  readonly lapTicks: number[] = [];
  lastGate = -1;
  private lapStart = 0;

  constructor(gateCount: number, laps = 1) {
    this.gateCount = gateCount;
    this.laps = laps;
  }

  reset(): void {
    this.next = 0;
    this.lap = 0;
    this.finished = false;
    this.splitTicks.length = 0;
    this.lapTicks.length = 0;
    this.lastGate = -1;
    this.lapStart = 0;
  }

  /** A sensor reported gate g at race tick `tick`. Skipped gates never count. */
  pass(g: number, tick: number): GateResult {
    if (this.finished || g !== this.next) return 'ignored';
    this.splitTicks.push(tick);
    this.lastGate = g;
    this.next++;
    if (this.next < this.gateCount) return 'split';
    // Crossed the last gate: finish line (point) or lap line (loop).
    this.lapTicks.push(tick - this.lapStart);
    this.lapStart = tick;
    this.lap++;
    if (this.lap >= this.laps) {
      this.finished = true;
      return 'finish';
    }
    this.next = 0;
    return 'lap';
  }
}
