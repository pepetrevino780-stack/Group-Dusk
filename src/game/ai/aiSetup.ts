// Everything an AI driver needs for one stage + car (CLAUDE.md section 13.6): racing line (with
// personality noise and "run wide" mistakes), per-sample grip scale (surface x tyre x car x stage),
// speed profile (with "brake 15 m late" mistakes). Node-safe: no Rapier, no DOM.
import { CONFIG } from '../../config';
import { Rng } from '../../core/rng';
import { capHold, defFor, groundHold, mulFor } from '../../car/carDefs';
import { maxG, speedGrip, steerLimit, yawLimit } from '../../car/vehicle';
import { chunkAt, type StageData } from '../../stage/stageGen';
import type { CarSetup, Ground, Surface, TyreType } from '../../types';
import { buildRacingLine, type RacingLine } from './racingLine';
import { speedProfile } from './speedProfile';
import { AutoDriver } from './driver';
import { KinematicRunner } from './kinematic';
import type { Personality } from '../challenge';

const A = CONFIG.ai;
const C = CONFIG.challenge;

/** Surface of the stage chunk containing sample i. */
export function surfaceAt(d: StageData, i: number): Surface {
  return d.chunkSurface[chunkAt(d, d.dist[i] ?? 0)] ?? 'gravel';
}

/** What that chunk is made of. */
export function groundAt(d: StageData, i: number): Ground {
  return d.chunkGround[chunkAt(d, d.dist[i] ?? 0)] ?? 'gravel';
}

/** The tyre that matches most of the stage's length. */
export function bestTyre(d: StageData): TyreType {
  const len: Record<Surface, number> = { gravel: 0, tarmac: 0, snow: 0 };
  d.chunkSurface.forEach((s, c) => (len[s] += (d.chunkEnd[c] ?? 0) - (d.chunkEnd[c - 1] ?? 0)));
  let best: Surface = 'gravel';
  for (const s of ['gravel', 'tarmac', 'snow'] as const) if (len[s] > len[best]) best = s;
  return best;
}

/** Grip of this car/setup on each sample relative to the profile's reference (stock comet,
 *  gravel tyres on gravel), the same product the vehicle uses for its friction slip. */
export function gripScale(d: StageData, setup: CarSetup): Float32Array {
  const ref = CONFIG.cars.comet;
  const refGrip = ref.baseGrip * CONFIG.tyreGrip.gravel.gravel * CONFIG.surfaceGrip.gravel * ref.gravelMul;
  const def = defFor(setup);
  const c = def.cfg;
  const mul = mulFor(setup);
  // On the gas some of the front tyres' hold sits on the rear axle: he counts on what is left to steer with
  const stage = (d.params.gripMul ?? 1) * (1 - def.tune.transfer * A.transferUse);
  const out = new Float32Array(d.count);
  for (let i = 0; i < d.count; i++) {
    const s = surfaceAt(d, i);
    const g = c.baseGrip * mul.grip * CONFIG.tyreGrip[setup.tyre][s] * CONFIG.surfaceGrip[s] * CONFIG.grounds[groundAt(d, i)].grip * (s === 'gravel' ? c.gravelMul : 1) * stage * groundHold(def, groundAt(d, i));
    out[i] = g / refGrip;
  }
  return out;
}

/** x the hardest cornering, sample by sample: what this car's drivetrain is worth on that ground. */
export function capScale(d: StageData, setup: CarSetup): Float32Array {
  const def = defFor(setup);
  const push = Math.min(1, 1 + (def.tune.lift + def.tune.gasTurn) * A.pushUse); // one that runs wide is given more room
  return Float32Array.from({ length: d.count }, (_, i) => capHold(def, groundAt(d, i)) * push);
}

/** Top speed of a car with these upgrades, before nitro and slipstream (m/s). */
export function topSpeed(setup: CarSetup): number {
  return defFor(setup).cfg.vmax * mulFor(setup).topSpeed;
}

/** What the brakes really do on each sample (m/s^2), with a little in hand. */
export function brakeDecel(d: StageData, setup: CarSetup): Float32Array {
  const c = defFor(setup).cfg;
  const mul = mulFor(setup);
  const full = (c.brakeForce * CONFIG.handling.brakeScale * mul.brakes) / (c.massKg * mul.mass);
  const out = new Float32Array(d.count);
  for (let i = 0; i < d.count; i++) out[i] = full * CONFIG.grounds[groundAt(d, i)].brake * A.brakeUse;
  return out;
}

/** How much of his top speed a driver of this pace uses on a straight. */
export const flatPace = (pace: number): number => 1 - A.flatPace * Math.max(0, 0.95 - pace);

export interface AiPlanOptions {
  gripUse: number;
  /** Top speed (m/s); default: this car's own, times flatPace(gripUse). */
  topMs?: number;
  personality?: Personality;
  /** Seed for line noise + mistakes (per race: results repeat). */
  seed?: number;
  /** Constant line offset (tests). */
  lineBias?: number;
}

export interface AiPlan {
  line: RacingLine;
  /** Speed profile for the physics driver (late-brake mistakes baked in). */
  profile: Float32Array;
  /** Profile without the late-brake edits (kinematic mode uses slow zones instead). */
  baseProfile: Float32Array;
  /** Kinematic mode: mistakes cost speed over these line-distance windows. */
  slowZones: Array<{ from: number; to: number; mul: number }>;
  muScale: Float32Array;
  /** Mistake corners (metres along the stage), for tests / debugging. */
  mistakes: Array<{ s: number; kind: 'late' | 'wide' }>;
  brakeLookS: number;
}

/** Crests a car has to slow down for: not the jumps (they are there to be flown over, and lie on
 *  straight road), and only what gravity and downforce cannot hold down. */
export function crests(d: StageData, massKg: number): Float32Array {
  const G = CONFIG.stage;
  const held = (CONFIG.handling.downforceK * CONFIG.easy.downforce) / massKg;
  const out = new Float32Array(d.count);
  for (let i = 0; i < d.count; i++) {
    const s = d.dist[i] ?? 0;
    if (d.jumps.some((j) => s > j - G.jumpLipM - 30 && s < j + G.jumpLandM + 30)) continue;
    out[i] = Math.min(0, (d.vcurv[i] ?? 0) + held);
  }
  return out;
}

export function planDriver(d: StageData, setup: CarSetup, o: AiPlanOptions): AiPlan {
  const n = d.count;
  const p = o.personality;
  const rng = new Rng((o.seed ?? 1) >>> 0);
  const ds = CONFIG.stage.sampleM;
  const extra = new Float32Array(n);
  // Smooth line noise: two seeded sines, 80..220 m wavelength.
  if (p && p.lineNoiseM > 0) {
    const w1 = rng.range(80, 140);
    const w2 = rng.range(140, 220);
    const p1 = rng.range(0, Math.PI * 2);
    const p2 = rng.range(0, Math.PI * 2);
    for (let i = 0; i < n; i++) {
      const s = d.dist[i] ?? 0;
      extra[i] = p.lineNoiseM * 0.5 * (Math.sin((2 * Math.PI * s) / w1 + p1) + Math.sin((2 * Math.PI * s) / w2 + p2));
    }
  }
  // Mistakes: per corner, seeded. "wide" pushes the line 1 m to the outside of the corner.
  const mistakes: AiPlan['mistakes'] = [];
  if (p && p.mistakeChancePerCorner > 0) {
    for (const note of d.notes) {
      if (note.dir === 'S') continue;
      if (!rng.chance(p.mistakeChancePerCorner)) continue;
      const kind = rng.chance(0.5) ? 'late' : 'wide';
      mistakes.push({ s: note.distanceM, kind });
      if (kind !== 'wide') continue;
      const outside = note.dir === 'L' ? 1 : -1; // outside of a left turn = right (+)
      for (let i = 0; i < n; i++) {
        const u = ((d.dist[i] ?? 0) - note.distanceM) / C.mistakeLenM;
        if (u < -0.3 || u > 1.3) continue;
        const ramp = Math.max(0, Math.min(1, Math.min((u + 0.3) / 0.3, (1.3 - u) / 0.3)));
        extra[i] = (extra[i] ?? 0) + outside * C.wideM * ramp;
      }
    }
  }
  const line = buildRacingLine(d, {
    insideFrac: A.insideFrac,
    fullAtCurv: A.fullInsideCurv,
    smoothSamples: Math.round(A.lineSmoothM / ds / 2),
    bias: o.lineBias ?? 0,
    ...(d.params.course ? { marginM: A.lineMarginM } : {}),
    extra,
  });
  // The line's last points have no neighbours to measure a bend from: the road simply goes on
  if (!line.closed) for (let i = 1; i <= 12; i++) line.curvature[line.count - i] = line.curvature[line.count - 13] ?? 0;
  const muScale = gripScale(d, setup);
  const def = defFor(setup);
  const mul = mulFor(setup);
  const aggression = p?.aggression ?? 1;
  // Rain, ice: everybody's limit is lower
  const wet = Math.min(1, d.params.gripMul ?? 1);
  // Written stages are won in the bends: there a rival's pace is how hard he dares to corner and brake
  const rel = o.gripUse / A.course.at;
  const nerve = d.params.course ? Math.min(A.course.most, A.course.capUse * rel ** A.course.power) : A.capUse * Math.min(1.05, 0.55 + 0.45 * o.gripUse);
  const profile = speedProfile(line.curvature, line.s, line.count, line.closed, line.lengthM, {
    mu: A.profileMu * o.gripUse,
    g: A.gravity,
    accel: A.accelLimit,
    vmax: o.topMs ?? def.cfg.vmax * mul.topSpeed * flatPace(o.gripUse),
    gain: (v) => 1 + (speedGrip(v) - 1) * A.speedGripUse,
    capG: (v) => maxG(v) * nerve * wet,
    capMul: capScale(d, setup),
    brakeMul: A.brakeMulBase + (1 - A.brakeMulBase) * aggression,
    muScale,
    vcurv: crests(d, def.cfg.massKg * mul.mass),
    dec: d.params.course ? brakeDecel(d, setup).map((q) => q * Math.min(1, rel ** A.course.brakePower)) : brakeDecel(d, setup),
  });
  const baseProfile = profile.slice();
  const slowZones: AiPlan['slowZones'] = [];
  for (const m of mistakes) {
    let i0 = 0;
    while (i0 < n - 1 && (d.dist[i0] ?? 0) < m.s) i0++;
    const ls = line.s[i0] ?? 0;
    slowZones.push({ from: ls - C.mistakeLeadM, to: ls + C.mistakeLenM, mul: m.kind === 'late' ? C.kinLateMul : C.kinWideMul });
  }
  // "Brake 15 m late": in the braking zone before a mistake corner, use the speed from 15 m back.
  const lag = Math.round(C.lateBrakeM / ds);
  for (const m of mistakes) {
    if (m.kind !== 'late') continue;
    let i0 = 0;
    while (i0 < n - 1 && (d.dist[i0] ?? 0) < m.s) i0++;
    const from = Math.max(lag, i0 - Math.round(A.lateZoneM / ds));
    for (let i = i0; i >= from; i--) {
      const earlier = profile[i - lag] ?? 0;
      if (earlier > (profile[i] ?? 0)) profile[i] = earlier;
    }
  }
  const brakeLookS = Math.max(A.minBrakeLookS, A.brakeLookS - (p?.reactionDelayS ?? 0) * A.reactionLookMul);
  return { line, profile, baseProfile, slowZones, muScale, mistakes, brakeLookS };
}

/** Kinematic runner for a plan (outside the bubble / ghost rivals). */
export function makeKinematic(plan: AiPlan, gripUse: number): KinematicRunner {
  return new KinematicRunner(plan.line, plan.baseProfile, {
    brakeLookS: plan.brakeLookS,
    accel: C.kinAccel,
    decel: A.profileMu * gripUse * A.gravity,
    pace: C.kinPace,
    slowZones: plan.slowZones,
  });
}

/** Driver for a plan (pure pursuit + PID + traction control). */
export function makeAutoDriver(plan: AiPlan, setup: CarSetup): AutoDriver {
  const def = defFor(setup);
  const base = def.wheels[0].pos.x - def.wheels[2].pos.x;
  return new AutoDriver(plan.line, plan.profile, {
    wheelbase: base,
    maxSteerAt: (v) => steerLimit(v, yawLimit(v, A.steerGrip, true), base),
    brakeLookS: plan.brakeLookS,
    ...(def.tune.heftS > 0 ? { lateS: def.tune.heftS } : {}),
  });
}
