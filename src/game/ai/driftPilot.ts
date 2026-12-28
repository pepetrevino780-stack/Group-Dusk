// A rival that drifts: picks tight, long bends beforehand, comes in at the speed a slide can hold, flicks the car
// in with the handbrake, steers the slide along his racing line and leaves it for the shove at the exit.
// It only presses the same keys the player has.
import { CONFIG } from '../../config';
import { hashCombine } from '../../core/rng';
import { defFor, groundHold, mulFor, ownDrive } from '../../car/carDefs';
import type { Vehicle } from '../../car/vehicle';
import type { StageData } from '../../stage/stageGen';
import type { CarSetup, InputState } from '../../types';
import { driftMaxAngle, fullPull, steerForShare } from '../../car/drift';
import { groundAt, surfaceAt, type AiPlan } from './aiSetup';
import type { CarKinematics } from './driver';

const D = CONFIG.drift;
const K = CONFIG.aiDrift;

export interface DriftZone {
  /** Samples of the racing line: turn-in, and where the bend opens. */
  from: number;
  to: number;
  /** +1 = right. */
  dir: -1 | 1;
  /** Speed a slide holds round it (m/s). */
  speed: number;
}

/** Sideways pull of a full slide of this car on sample i at speed v (m/s^2): the same formulas the vehicle uses. */
export function slidePull(d: StageData, setup: CarSetup, i: number, v: number): number {
  const def = defFor(setup);
  const c = def.cfg;
  const s = surfaceAt(d, i);
  const grip = c.baseGrip * mulFor(setup).grip * CONFIG.tyreGrip[setup.tyre][s] * CONFIG.surfaceGrip[s] * CONFIG.grounds[groundAt(d, i)].grip * (s === 'gravel' ? c.gravelMul : 1) * c.gripFront * (d.params.gripMul ?? 1) * CONFIG.easy.grip * groundHold(def, groundAt(d, i));
  const mul = mulFor(setup);
  // A car that hardly turns sideways gets less out of its tyres in a slide (the first nine are planned as they always were)
  const deg = driftMaxAngle(v, c, CONFIG.grounds[groundAt(d, i)].driftAngle, 1, false);
  const bite = ownDrive(c) ? D.latFlat + (1 - D.latFlat) * Math.min(1, deg / D.latFullDeg) : 1;
  return bite * fullPull(v, grip, c, (c.engineForce * CONFIG.handling.engineForceScale * mul.engine) / (c.massKg * mul.mass), CONFIG.grounds[groundAt(d, i)]);
}

/** Bends worth a slide on this line: tight and long enough for the shove at the end. */
export function findZones(d: StageData, plan: Pick<AiPlan, 'line'>, setup: CarSetup): DriftZone[] {
  const L = plan.line;
  const ds = CONFIG.stage.sampleM;
  const out: DriftZone[] = [];
  let i = 0;
  while (i < L.count) {
    const c = L.curvature[i] ?? 0;
    if (Math.abs(c) < 1 / K.enterR) {
      i++;
      continue;
    }
    const left = c > 0;
    let j = i;
    let angle = 0;
    let tight = 0;
    while (j < L.count && Math.abs(L.curvature[j] ?? 0) > 1 / K.enterR && (L.curvature[j] ?? 0) > 0 === left) {
      angle += Math.abs(L.curvature[j] ?? 0) * ds;
      tight = Math.max(tight, Math.abs(L.curvature[j] ?? 0));
      j++;
    }
    // Mean radius of the bend: the slide cuts the peaks
    const r = ((j - i) * ds) / Math.max(0.01, angle);
    const mid = Math.floor((i + j) / 2) % L.count;
    let speed = 18;
    for (let q = 0; q < 4; q++) speed = Math.sqrt(slidePull(d, setup, mid, speed) * K.share * r);
    if (angle > (K.angleDeg * Math.PI) / 180 && r < K.maxR && speed > D.minSpeed * 1.08 && 1 / tight > r * 0.45) out.push({ from: i, to: j, dir: left ? -1 : 1, speed });
    i = j + 1;
  }
  return out;
}

export class DriftPilot {
  readonly zones: readonly DriftZone[];
  private readonly plan: AiPlan;
  private active: DriftZone | null = null;
  private ticks = 0;
  /** Zone and lap last tried, so a failed one is not tried again. */
  private done = -1;
  /** Slides begun this race. */
  count = 0;
  /** How much of the usual speed a slide of this car scrubs off: one that stays shallow has to come in slower. */
  private readonly scrub: number;

  /** taste 0..1: how many of the possible bends he slides through. Writes the entry speeds into plan.profile. */
  constructor(d: StageData, plan: AiPlan, setup: CarSetup, taste: number, seed: number, dec: Float32Array) {
    this.plan = plan;
    const c = defFor(setup).cfg;
    this.scrub = ownDrive(c) ? Math.min(1, driftMaxAngle(22, c, 1, 1, false) / K.usualDeg) ** 2 : 1;
    const enter = 1 + (K.entry - 1) * this.scrub;
    const ds = CONFIG.stage.sampleM;
    // A slide is slower through the bend and pays with a shove after it: only where that is about even for him
    const cost = (z: DriftZone): number => {
      let t = -K.kickWorthS;
      for (let i = z.from; i < z.to; i++) t += ds / z.speed - ds / Math.max(1, plan.profile[i] ?? z.speed);
      return t;
    };
    this.zones = this.scrub < K.minScrub ? [] : findZones(d, plan, setup).filter((z, k) => cost(z) < K.maxCostS && (hashCombine(seed, k * 53 + 11) % 1000) / 1000 < taste);
    for (const z of this.zones) {
      let v = z.speed * enter;
      for (let i = z.from; i > 0 && v < (plan.profile[i] ?? 0); i--) {
        plan.profile[i] = v;
        v = Math.sqrt(v * v + 2 * (dec[i] ?? 6) * K.brakeUse * ds);
      }
    }
  }

  reset(): void {
    this.active = null;
    this.done = -1;
    this.count = 0;
    this.ticks = 0;
  }

  get sliding(): boolean {
    return this.active !== null;
  }

  /** After the normal driver: overwrites the keys while sliding. index: nearest line sample. */
  update(k: CarKinematics, v: Vehicle, index: number, lap: number, lineError: number, free: boolean, out: InputState): void {
    const L = this.plan.line;
    if (!this.active) {
      if (!free || lineError > K.lineM || v.groundedCount < 4) return;
      const lead = Math.round((k.speed * K.leadS) / CONFIG.stage.sampleM);
      for (let n = 0; n < this.zones.length; n++) {
        const z = this.zones[n];
        if (!z || lap * 100 + n === this.done || index < z.from - lead || index > z.from + 4) continue;
        if (k.speed < D.minSpeed * 1.05 || k.speed > z.speed * (this.scrub < 1 ? K.tooFastNew : K.tooFast)) continue;
        this.active = z;
        this.done = lap * 100 + n;
        this.ticks = 0;
        this.count++;
        break;
      }
      if (!this.active) return;
    }
    const z = this.active;
    this.ticks++;
    out.brake = 0;
    out.boost = false;
    if (v.driftDir === 0) {
      // The flick; it has a moment to take
      if (this.ticks > K.flickTicks) {
        this.active = null;
        return;
      }
      out.handbrake = true;
      out.steer = z.dir;
      out.throttle = 1;
      return;
    }
    // Aim along the direction of travel, not the nose
    const sp = Math.hypot(v.vel.x, v.vel.z) || 1;
    const [ux, uz] = [v.vel.x / sp, v.vel.z / sp];
    const reach = Math.max(K.aimM, sp * K.aimS);
    const j = index + Math.round(reach / CONFIG.stage.sampleM);
    const at = L.closed ? j % L.count : Math.min(L.count - 1, j);
    const dx = (L.x[at] ?? 0) - k.x;
    const dz = (L.z[at] ?? 0) - k.z;
    const dist = Math.hypot(dx, dz) || 1;
    const side = (ux * dz - uz * dx) / dist; // + = target to the right
    const need = (2 * side * z.dir * sp * sp) / dist; // pull toward the inside that gets him there
    const share = need / Math.max(1, v.driftPull);
    const over = index >= z.to || share < K.outShare;
    const into = over ? -1 : Math.max(K.holdSteer, steerForShare(share));
    out.steer = into * z.dir;
    // More gas runs wider and faster; running wide already means less of it
    out.throttle = over ? 1 : share > K.liftShare || (this.scrub < 1 && sp > z.speed * 1.02) ? K.liftGas : 1;
    out.handbrake = false;
    if (over && this.ticks > 6) {
      // Straight again: the shove comes by itself when the slide ends
      if (v.driftHold < 0.3) this.active = null;
    }
    if (this.ticks > 60 * K.maxS || lineError > K.lostM) {
      this.active = null;
      out.steer = -z.dir;
    }
  }
}
