// Rapier raycast vehicle + arcade assists (CLAUDE.md section 7).
// Uses three.js MATH classes only (no rendering), so it runs headless in Vitest.
import { Quaternion, Vector3 } from 'three';
import { COLLISION, CONFIG } from '../config';
import { RAPIER, type SurfaceRegistry } from '../core/physics';
import { bumpNoise } from '../core/noise';
import type { CarSetup, Ground, InputState, Surface } from '../types';
import { capHold, defFor, groundHold, mulFor, type CarDef, type DriveTune } from './carDefs';
import { driftMaxAngle, scrubAt, slideThrust, turnShare, tyrePull } from './drift';
import { Gearbox } from './engine';
import type { UpgradeMul } from './upgrades';

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}
export interface QuatLike {
  x: number;
  y: number;
  z: number;
  w: number;
}
export interface Pose {
  pos: Vec3Like;
  rot: QuatLike;
}

export function poseFromYaw(x: number, y: number, z: number, yaw: number): Pose {
  // yaw about +Y; yaw 0 = facing +X.
  return { pos: { x, y, z }, rot: { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) } };
}

/** Per-tick events the session reads after fixedUpdate (reused object, no allocation). */
export interface VehicleEvents {
  /** > 0 on the tick the car lands after being airborne: momentum-based impact (kg*m/s). */
  landingImpact: number;
  /** Airtime (s) of the jump that just ended (set together with landingImpact). */
  airTimeOnLand: number;
  tookOff: boolean;
  /** Upside-down and slow for autoRightAfterS: session must respawn at last checkpoint. */
  autoRight: boolean;
  shifted: boolean;
}

/** Damage / gameplay modifiers written by the damage system. Cosmetics never touch these. */
export interface VehicleMods {
  topSpeedMul: number;
  engineMul: number;
  steerOffset: number; // rad, + = pulls right
  /** Slipstream 0..1 (session): less drag, a little more shove. */
  draft: number;
  /** Catch-up help 0..1 while behind the leader. */
  catchUp: number;
  /** Steering help in a bend taken too fast, 0..1: more grip / off the gas and slower (game/steerHelp.ts).
   *  In a slide ease only scrubs a little more speed off. */
  hold: number;
  ease: number;
  /** Steering help in a slide: how tight the bend is, 0..1, and the most sideways pull (m/s^2) the road has room for. */
  tight: number;
  pullMax: number;
}

const H = CONFIG.handling;
const S = CONFIG.suspension;

// Module-level scratch objects (rule 0.7: no allocation in the hot path).
const RAD = Math.PI / 180;
const _q = new Quaternion();
const _fwd = new Vector3();
const _up = new Vector3();
const _right = new Vector3();
const _tmp = new Vector3();
const _lin = new Vector3();
const _ang = new Vector3();
const _r = new Vector3();
const _pv = new Vector3();
const _axle = new Vector3();
const _rv = { x: 0, y: 0, z: 0 }; // reusable plain vector for Rapier setters
const _rq = { x: 0, y: 0, z: 0, w: 1 };
const _rapVec = { x: 0, y: 0, z: 0 };
const _rapRot = { x: 0, y: 0, z: 0, w: 1 };
const _rapVec2 = { x: 0, y: 0, z: 0 };
const _rapVec3 = { x: 0, y: 0, z: 0 };

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
function smooth(lo: number, hi: number, x: number): number {
  const t = clamp((x - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
}
/** Grip left at a slip angle: full, then easing down to the sliding value of this ground. */
export function slipGrip(ground: Ground, slipRad: number): number {
  const g = CONFIG.grounds[ground];
  return 1 - (1 - g.slide) * smooth(g.slideDeg[0] * RAD, g.slideDeg[1] * RAD, Math.abs(slipRad));
}
/** What a handling setting is made of: CONFIG.easy or CONFIG.sport. */
type Widen<T> = T extends number ? number : T extends readonly unknown[] ? { readonly [K in keyof T]: Widen<T[K]> } : T extends object ? { readonly [K in keyof T]: Widen<T[K]> } : T;
export type Handling = Widen<typeof CONFIG.easy>;

/** The tyres hold on harder the faster you go, so a key press moves the car as much at speed as in town. */
export function speedGrip(absV: number, e: Handling = CONFIG.easy): number {
  const [v0, v1, top] = e.speedGrip;
  return 1 + (top - 1) * clamp((absV - v0) / (v1 - v0), 0, 1);
}
/** Hardest cornering (g): more the faster you go, so the bends stay comfortable flat out. */
export function maxG(absV: number, e: Handling = CONFIG.easy): number {
  const [v0, g0, v1, g1] = e.maxG;
  return g0 + (g1 - g0) * clamp((absV - v0) / (v1 - v0), 0, 1);
}
/** Cornering (rad/s) the steering asks for: what the front tyres hold (friction `grip`). */
export function yawLimit(absV: number, grip: number, e: Handling = CONFIG.easy): number {
  return Math.min(H.yawRateMaxLow * e.yawMax, (grip * 9.81 * H.yawLatShare * speedGrip(absV, e)) / Math.max(absV, 1));
}
/** Front wheel angle at full lock: just enough for that turn, so the wheel is light in town and heavy at speed. */
export function steerLimit(absV: number, yaw: number, wheelbase: number): number {
  return Math.min(H.maxSteerLow, Math.atan((wheelbase * yaw) / Math.max(absV, 0.5)) * H.steerOver + H.steerExtra);
}
function moveToward(cur: number, target: number, maxDelta: number): number {
  if (Math.abs(target - cur) <= maxDelta) return target;
  return cur + Math.sign(target - cur) * maxDelta;
}

/** x the turn a drivetrain gives beyond plain grip: off the gas at speed, on the gas. 1 = neutral. */
export function turnShape(t: DriveTune, absV: number, gas: number, steer: number): number {
  const fast = clamp((absV - 12) / 22, 0, 1);
  return 1 + t.lift * (1 - gas) * fast * steer + t.gasTurn * gas * steer;
}

export interface VehicleOptions {
  world: RAPIER.World;
  surfaces: SurfaceRegistry;
  setup: CarSetup;
  spawn: Pose;
  /** AI cars use a different collision group so the player can bump them. */
  isAI?: boolean;
  /** Whole-stage grip multiplier (ice), StageParams.gripMul. */
  stageGripMul?: number;
  /** Which handling: CONFIG.easy, or CONFIG.sport (only the player can choose it). */
  easy?: boolean;
  /** Depth of water here (0..1), stagePhysics waterAt. */
  waterAt?: (x: number, y: number, z: number) => number;
}

export class Vehicle {
  readonly def: CarDef;
  readonly setup: CarSetup;
  readonly mul: UpgradeMul;
  readonly chassis: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;
  readonly cabin: RAPIER.Collider;
  readonly vc: RAPIER.DynamicRayCastVehicleController;
  readonly massKg: number;
  readonly mods: VehicleMods = { topSpeedMul: 1, engineMul: 1, steerOffset: 0, draft: 0, catchUp: 0, hold: 0, ease: 0, tight: 1, pullMax: Infinity };
  /** Whole-stage grip multiplier (ice). */
  readonly stageGripMul: number;
  private readonly waterAt: ((x: number, y: number, z: number) => number) | null;
  /** How deep the wheels are in water right now (0..1). */
  water = 0;
  readonly events: VehicleEvents = { landingImpact: 0, airTimeOnLand: 0, tookOff: false, autoRight: false, shifted: false };

  private readonly world: RAPIER.World;
  private readonly surfaces: SurfaceRegistry;
  private readonly filterGroups: number;

  // Driving state
  steerAngle = 0;
  /** Easy handling, else Sport (Settings; can change between runs). */
  easy: boolean;
  /** Nitro tank 0..1 and whether it is burning now. */
  nitro = 1;
  boosting = false;
  /** How hard the nitro is pushing, 0..1 (swells and fades). */
  boostLevel = 0;
  /** Steering as the car feels it, -1..1: heavier and slower at speed. */
  steerIn = 0;
  /** Fastest turn the steering asks for right now (rad/s). */
  maxYaw = 1;
  /** Turn rate after the last step (rad/s, + = left). */
  yawNow = 0;
  /** Drift: 0 = none, +1 / -1 = turning right / left. */
  driftDir: -1 | 0 | 1 = 0;
  driftS = 0;
  /** How much of a slide it is, 0..1 (camera, effects, rivals). */
  driftHold = 0;
  /** Slide angle the driver holds (deg, into the corner) and how fast it changes (deg/s). */
  driftAngle = 0;
  private driftRate = 0;
  /** How loose the rear is, 0..1: lets go and bites again progressively, also after the slide. */
  loose = 0;
  private looseDir: -1 | 1 = 1;
  /** Seconds left of the shove for a good exit. */
  kickS = 0;
  /** Sideways pull (m/s^2) a full slide has here and now. */
  driftPull = 0;
  /** Reverse gear is in: only by the brake, with the car standing still. */
  reversing = false;
  private stillS = 0;
  /** What the ground does to a slide (average of the wheels that touch). */
  private readonly slide = { angle: 1, scrub: 1, loosen: 1, regain: 1, dig: 0, wander: 0, brake: 1 };
  private readonly box: Gearbox;
  private slideOkS = 0;
  /** Slide angle (rad): direction of travel vs nose. */
  slideAngle = 0;
  turboLag = 1;
  /** Gas pedal as the engine gets it (heavy cars take a moment). */
  private pedal = 0;
  /** Weight on the move: + back on the rear axle (pulling away), - on the nose (braking). -1..1. */
  shift = 0;
  /** How far (deg) the tail is hung out on the gas right now (rear-wheel drive, DriveTune.hang). */
  hang = 0;
  /** What is left of the shove when the nitro lights (Turbo response), and how tidy this slide has been. */
  private surge = 1;
  flow = 0;
  private lastSlide = 0;
  /** Turn rate a heavy car has worked itself up to (DriveTune.heftS). */
  private askYaw = 0;
  speed = 0;
  airTime = 0;
  upsideDownTime = 0;
  groundedCount = 4;
  gear = 1;
  rpmNorm: number = CONFIG.drivetrain.idleRpmNorm;
  /** Forward push of the engine this tick (N), before traction. */
  drive = 0;
  /** Push of the nitro jets (N). */
  jet = 0;
  throttle = 0;
  brake = 0;
  handbrake = false;
  private lastAirVy = 0;
  /** Effective (applied) top speed, m/s. */
  vmaxEff = 0;
  readonly wheelSurface: Surface[] = ['gravel', 'gravel', 'gravel', 'gravel'];
  readonly wheelGround: Ground[] = ['gravel', 'gravel', 'gravel', 'gravel'];
  readonly wheelOffroad: boolean[] = [false, false, false, false];
  readonly wheelContact: boolean[] = [true, true, true, true];
  /** Skid amount per wheel (m/s of lateral slip, + saturation bonus). */
  readonly wheelSlip = new Float32Array(4);
  /** World-space contact point per wheel (x,y,z interleaved), valid when wheelContact[i]. */
  readonly wheelContactPos = new Float32Array(12);
  private readonly wheelGrip = new Float32Array(4);
  /** Slip angle (rad) and load (N) of each wheel after the last step. */
  readonly wheelBeta = new Float32Array(4);
  readonly wheelLoad = new Float32Array(4);

  // Interpolation state
  readonly prevPos = new Vector3();
  readonly currPos = new Vector3();
  /** Linear velocity after the last step (world, m/s). */
  readonly vel = new Vector3();
  readonly prevQuat = new Quaternion();
  readonly currQuat = new Quaternion();
  readonly prevWheelRot = new Float32Array(4);
  readonly currWheelRot = new Float32Array(4);
  readonly prevSusp = new Float32Array(4);
  readonly currSusp = new Float32Array(4);
  readonly prevSteer = new Float32Array(4);
  readonly currSteer = new Float32Array(4);

  constructor(opts: VehicleOptions) {
    this.world = opts.world;
    this.surfaces = opts.surfaces;
    this.setup = opts.setup;
    this.stageGripMul = opts.stageGripMul ?? 1;
    this.waterAt = opts.waterAt ?? null;
    this.easy = opts.easy ?? false;
    this.def = defFor(opts.setup);
    this.mul = mulFor(opts.setup);
    const c = this.def.cfg;
    this.massKg = c.massKg * this.mul.mass;
    this.box = new Gearbox(c.engine);
    this.filterGroups = COLLISION.worldQuery;

    const p = opts.spawn.pos;
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(p.x, p.y, p.z)
      .setRotation(opts.spawn.rot)
      .setCanSleep(false)
      .setAdditionalMass(0)
      .setLinearDamping(H.linearDamping)
      .setAngularDamping(H.angularDamping)
      .setCcdEnabled(true);
    this.chassis = this.world.createRigidBody(bodyDesc);

    const d = c.dims;
    // Principal inertia of the box, scaled up on roll/pitch for arcade stability (see NOTES).
    const m = this.massKg;
    const ix = (m / 12) * (4 * d.hy * d.hy + 4 * d.hz * d.hz) * H.inertiaScale.x;
    const iy = (m / 12) * (4 * d.hx * d.hx + 4 * d.hz * d.hz) * H.inertiaScale.y;
    const iz = (m / 12) * (4 * d.hx * d.hx + 4 * d.hy * d.hy) * H.inertiaScale.z;
    const colDesc = RAPIER.ColliderDesc.cuboid(d.hx, d.hy, d.hz)
      .setMassProperties(m, { x: 0, y: 0, z: 0 }, { x: ix, y: iy, z: iz }, { x: 0, y: 0, z: 0, w: 1 })
      .setTranslation(c.comShiftX, c.comOffsetY, 0) // low (and for MR, rearward) centre of mass
      .setFriction(opts.isAI ? 0 : 0.6)
      .setFrictionCombineRule(opts.isAI ? RAPIER.CoefficientCombineRule.Min : RAPIER.CoefficientCombineRule.Average) // cars slide off each other
      .setRestitution(0.1)
      .setCollisionGroups(opts.isAI ? COLLISION.ai : COLLISION.car)
      .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS | RAPIER.ActiveEvents.COLLISION_EVENTS)
      .setContactForceEventThreshold(CONFIG.damage.eventThresholdN);
    this.collider = this.world.createCollider(colDesc, this.chassis);

    // Massless cabin so the car rests on its roof instead of sinking into the ground.
    const cabinDesc = RAPIER.ColliderDesc.cuboid(d.hx * 0.55, H.cabinHeight / 2, d.hz * 0.85)
      .setMass(0)
      .setTranslation(-d.hx * 0.1, c.comOffsetY + d.hy + H.cabinHeight / 2, 0)
      .setFriction(opts.isAI ? 0 : 0.5)
      .setFrictionCombineRule(opts.isAI ? RAPIER.CoefficientCombineRule.Min : RAPIER.CoefficientCombineRule.Average)
      .setCollisionGroups(opts.isAI ? COLLISION.ai : COLLISION.car)
      .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
      .setContactForceEventThreshold(CONFIG.damage.eventThresholdN);
    this.cabin = this.world.createCollider(cabinDesc, this.chassis);

    this.vc = this.world.createVehicleController(this.chassis);
    // Rapier 0.21: positive engine force drives along +X only with axle +Z (verified by probe;
    // the spec's (0,0,-1) drives backwards). See NOTES.md.
    for (const w of this.def.wheels) {
      this.vc.addWheel(w.pos, { x: 0, y: -1, z: 0 }, { x: 0, y: 0, z: 1 }, w.restLength, w.radius);
    }
    const sm = this.mul.suspension * c.spring;
    const sd = this.mul.suspension * c.damper * Math.sqrt(c.spring);
    for (let i = 0; i < 4; i++) {
      this.vc.setWheelSuspensionStiffness(i, S.stiffness * sm);
      this.vc.setWheelSuspensionCompression(i, S.compression * sd);
      this.vc.setWheelSuspensionRelaxation(i, S.relaxation * sd);
      this.vc.setWheelMaxSuspensionTravel(i, S.maxTravel);
      this.vc.setWheelMaxSuspensionForce(i, this.massKg * H.maxSuspensionForcePerKg);
      this.vc.setWheelSideFrictionStiffness(i, S.sideFriction);
      this.wheelGrip[i] = this.gripFor(i, 'gravel', 'gravel', 1);
      this.wheelLoad[i] = (this.massKg * 9.81) / 4;
      this.vc.setWheelFrictionSlip(i, this.wheelGrip[i] ?? 1);
    }
    this.vmaxEff = c.vmax * this.mul.topSpeed;
    this.captureCurrent();
    this.savePrev();
  }

  /** Friction slip = baseGrip * upgradeMul.grip * tyreGrip[tyre][surface] (+ surface, axle bias). */
  private gripFor(i: number, surface: Surface, ground: Ground, mul: number): number {
    const c = this.def.cfg;
    const w = this.def.wheels[i];
    const axle = w && w.front ? c.gripFront : c.gripRear;
    const carSurf = surface === 'gravel' ? c.gravelMul : 1;
    return (
      c.baseGrip *
      this.mul.grip *
      CONFIG.tyreGrip[this.setup.tyre][surface] *
      CONFIG.surfaceGrip[surface] *
      CONFIG.grounds[ground].grip *
      carSurf *
      axle *
      this.stageGripMul *
      mul *
      groundHold(this.def, ground)
    );
  }

  /** The numbers of the handling that is on. */
  get tuning(): Handling {
    return this.easy ? CONFIG.easy : CONFIG.sport;
  }

  fixedUpdate(input: InputState, dt: number): void {
    const ev = this.events;
    ev.landingImpact = 0;
    ev.airTimeOnLand = 0;
    ev.tookOff = false;
    ev.autoRight = false;
    ev.shifted = false;
    const c = this.def.cfg;
    const tune = this.def.tune; // what its drivetrain does
    const perk = this.def.perk;
    const vc = this.vc;
    const body = this.chassis;
    body.resetForces(true);
    body.resetTorques(true);

    // 1. speed
    const speed = vc.currentVehicleSpeed();
    this.speed = speed;
    const absV = Math.abs(speed);
    const vmax = c.vmax * this.mul.topSpeed * this.mods.topSpeedMul * (1 + CONFIG.draft.vmaxAdd * perk.draft * this.mods.draft) * (1 + CONFIG.catchUp.vmaxAdd * this.mods.catchUp) * this.updateNitro(input, dt) * (this.kickS > 0 ? CONFIG.drift.kickVmax : 1);
    this.vmaxEff = vmax;
    this.pedal = tune.gasS > 0 && !this.boosting ? Math.min(input.throttle, this.pedal + dt / (tune.gasS * this.tuning.heft)) : input.throttle;
    this.throttle = input.throttle;
    this.brake = input.brake;
    this.handbrake = input.handbrake;

    const E = this.tuning;
    const fast = clamp(absV / c.vmax, 0, 1);
    // What the car stands on (average of the wheels that touch).
    let brakeGround = 0;
    let align = 0;
    let dragGround = 0;
    let loose = 0;
    let [angle, scrub, loosen, regain, dig, wander] = [0, 0, 0, 0, 0, 0];
    let on = 0;
    let cap = 0;
    for (let i = 0; i < 4; i++) {
      if (!this.wheelContact[i]) continue;
      const g = CONFIG.grounds[this.wheelGround[i] ?? 'gravel'];
      on++;
      cap += capHold(this.def, this.wheelGround[i] ?? 'gravel');
      brakeGround += g.brake;
      align += g.align;
      dragGround += g.drag;
      if (g.base !== 'tarmac') loose++;
      angle += g.driftAngle;
      scrub += g.scrub;
      loosen += g.loosen;
      regain += g.regain;
      dig += g.dig;
      wander += g.wander;
    }
    cap = on > 0 ? cap / on : 1;
    brakeGround = on > 0 ? brakeGround / on : 1;
    dragGround = on > 0 ? (dragGround / on) * tune.soft : 0;
    loose = on > 0 ? loose / on : 0;
    align = (on > 0 ? align / on : 1) * tune.align * (1 + (perk.steady - 1) * loose);
    if (on > 0) {
      const g = this.slide;
      g.angle = angle / on;
      g.scrub = scrub / on;
      g.loosen = loosen / on;
      g.regain = regain / on;
      g.dig = dig / on;
      g.wander = wander / on;
      g.brake = brakeGround;
    }

    // 2. steering: quick, back to the centre by itself even quicker
    const turning = Math.abs(input.steer) > Math.abs(this.steerIn) && input.steer * this.steerIn >= 0;
    this.steerIn = moveToward(this.steerIn, input.steer, lerp(E.steerRate, E.steerRateFast, fast) * c.steer * (turning ? 1 : E.steerReturnMul) * dt);
    this.updateDrift(input, dt);
    const drifting = this.driftDir !== 0;
    const slid = this.loose;
    const ease = this.mods.ease * (1 - slid); // no help with the brakes once the slide is on
    let maxSteer = steerLimit(absV, this.maxYaw, c.wheelX * 2);
    // The tail coming round: the front wheels are unwound a little.
    const asked = Math.abs(this.steerIn) * this.maxYaw;
    if (!drifting && this.slideOkS <= 0 && absV > 8 && asked > 0.05 && Math.abs(this.yawNow) > asked) maxSteer *= Math.max(E.unwindMin, 1 - (Math.abs(this.yawNow) / asked - 1) * E.unwind);
    // In a slide the front wheels point where the car is going: opposite lock.
    const target = drifting ? clamp(this.slideAngle * 0.9 + this.steerIn * 0.1, -H.maxSteerLow, H.maxSteerLow) : this.steerIn * maxSteer;
    this.steerAngle = drifting ? moveToward(this.steerAngle, target, 5 * dt) : Math.abs(target - this.steerAngle) > 0.2 ? moveToward(this.steerAngle, target, 5 * dt) : target;
    // Rapier: a positive wheel steering angle turns LEFT. Input +1 = right, so negate ONCE here.
    const wheelAngle = -(this.steerAngle + this.mods.steerOffset);
    vc.setWheelSteering(0, wheelAngle);
    vc.setWheelSteering(1, wheelAngle);

    // 3. engine: torque through the gears
    if (this.box.step(absV, c.vmax * this.mul.topSpeed * this.mods.topSpeedMul, this.groundedCount > 0, this.boosting ? 1 : input.throttle, dt)) ev.shifted = true;
    this.gear = this.box.gear;
    this.rpmNorm = this.box.rpm * (0.85 + 0.15 * input.throttle);
    const launch = absV < perk.launchBelow ? perk.launch : 1;
    const baseForce = (this.kickS > 0 ? CONFIG.drift.kickEngine : 1) * launch * c.engineForce * H.engineForceScale * this.mul.engine * this.mods.engineMul * (1 + CONFIG.draft.engineAdd * perk.draft * this.mods.draft) * (1 + CONFIG.catchUp.engineAdd * this.mods.catchUp) * (1 - CONFIG.steerHelp.easeGas * ease);
    const gas = this.boosting ? 1 : this.pedal;
    let engine = gas * baseForce * this.box.pull * this.turboLag * clamp((vmax - speed) / 0.8, 0, 1);

    // 4. brake / reverse (Rapier ignores a wheel's brake while its engine force is non-zero)
    let brakeImpulse = 0;
    this.stillS = absV < H.reverseBelowSpeed ? this.stillS + dt : 0;
    if (input.brake <= 0 ? input.throttle > 0 || this.stillS > 0 : speed > 2 || drifting) this.reversing = false;
    else if (input.brake > 0 && this.stillS >= H.reverseWaitS) this.reversing = true;
    if (input.brake > 0) {
      if (!this.reversing) {
        // Also when the car slides backwards: the brake brakes, whichever way the nose points.
        brakeImpulse = input.brake * c.brakeForce * H.brakeScale * this.mul.brakes * brakeGround * dt;
        engine = 0;
      } else if (speed > -CONFIG.vehicleExtra.reverseMaxSpeed) {
        engine = -input.brake * baseForce * H.reverseMax;
      }
    }
    this.drive = engine;
    // Nitro burns in the exhaust jets: it pushes the body, whatever the tyres and the gearbox do.
    this.jet = this.boostLevel > 0 && this.groundedCount > 0 ? c.engineForce * H.engineForceScale * this.mul.engine * (CONFIG.nitro.engineMul - 1) * perk.nitroPower * (1 + (perk.surge - 1) * this.surge) * this.boostLevel * clamp((vmax - speed) / 2, 0, 1) : 0;
    // Off the gas the engine holds the driven wheels back.
    const coast = engine === 0 && brakeImpulse === 0 && speed > 1;
    const engineBrake = coast && !drifting ? this.massKg * H.engineBrake * c.engineBrake * this.box.drag * dt : 0;
    const rolling = coast || (engine === 0 && brakeImpulse === 0) ? H.rollingResistanceN * dt : 0;

    // 5. handbrake + per-wheel forces and grip
    const hb = input.handbrake && !drifting;
    if (hb) this.slideOkS = E.driftHoldS;
    else this.slideOkS = Math.max(0, this.slideOkS - dt);
    const rearFix = Math.max(1, (c.gripFront * E.rearGripMin) / c.gripRear);
    const traction = tune.spin * this.mul.traction;
    const moved = tune.transfer * this.shift * (1 - slid); // share of the grip that sits on the other axle now (in a slide all four share it)
    let frontGrip = 0;
    for (let i = 0; i < 4; i++) {
      const w = this.def.wheels[i];
      if (!w) continue;
      const rear = !w.front;
      let f = engine * w.driveShare;
      let b = (brakeImpulse * (rear ? 1 - H.brakeFront : H.brakeFront)) / 2 + engineBrake * w.driveShare + rolling / 4;
      let grip = this.wheelGrip[i] ?? 1;
      grip *= E.grip * (rear ? rearFix : 1) * (this.wheelOffroad[i] ? E.offroadGrip : 1);
      if (this.mods.hold > 0) grip *= 1 + CONFIG.steerHelp.holdGrip * this.mods.hold;
      if (this.wheelOffroad[i]) grip *= perk.offroad;
      if (moved !== 0) grip *= rear ? 1 + moved : 1 - moved;
      if (!rear) frontGrip += grip / 2;
      const hold = grip * (this.wheelLoad[i] ?? 0); // N this tyre can pass on
      // Tyres let go little by little as they slide more.
      grip *= slipGrip(this.wheelGround[i] ?? 'gravel', this.wheelBeta[i] ?? 0);
      // Gas on the rear axle costs it sideways hold, gas on the front axle washes the nose wide.
      if (w.driveShare > 0 && absV > H.throttleLossMinSpeed) grip *= 1 - (rear ? c.throttleRearLoss : 0.22) * gas * E.throttleLossMul * (rear ? tune.rearLoss : tune.front < 1 ? 0.5 : 1);
      if (hb && rear) {
        f = 0;
        b = (c.handbrakeForce * dt) / 2;
        grip *= H.handbrakeRearGripMul * (E.handbrakeGripMul / rearFix);
      }
      // Wheelspin: more push than the tyre can hold is lost.
      if (f > hold * traction && absV < 30) f = hold * traction;
      // In a slide holdDrift() carries the push and the sideways hold; the rear goes first, the front follows.
      if (slid > 0) {
        f *= 1 - slid;
        b *= 1 - slid;
      }
      vc.setWheelEngineForce(i, f);
      vc.setWheelBrake(i, f !== 0 ? 0 : b);
      grip *= lerp(speedGrip(absV, E), CONFIG.drift.grip, rear ? slid : slid * slid);
      vc.setWheelFrictionSlip(i, grip);
      // Side flex of the tyre: how much it slips sideways before it bites (more on loose ground).
      vc.setWheelSideFrictionStiffness(i, CONFIG.grounds[this.wheelGround[i] ?? 'gravel'].bite * (rear ? S.rearBite : 1));
    }

    // 6. raycasts only hit the WORLD group (never own chassis, debris, ghosts, AI, sensors)
    vc.updateVehicle(dt, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, this.filterGroups);

    // Read contacts/surfaces for next tick's grip.
    let grounded = 0;
    for (let i = 0; i < 4; i++) {
      const contact = vc.wheelIsInContact(i);
      this.wheelContact[i] = contact;
      if (contact) {
        grounded++;
        const g = vc.wheelGroundObject(i);
        if (g) {
          const info = this.surfaces.get(g.handle);
          this.wheelSurface[i] = info.surface;
          this.wheelGround[i] = info.ground;
          this.wheelOffroad[i] = info.offroad;
          const want = this.gripFor(i, info.surface, info.ground, info.mul);
          this.wheelGrip[i] = (this.wheelGrip[i] ?? want) + (want - (this.wheelGrip[i] ?? want)) * Math.min(1, dt / H.gripEaseS);
        }
      }
    }
    if (tune.transfer > 0) {
      // Weight follows the push and the brakes a moment later.
      const a = grounded > 0 ? clamp((this.drive + this.jet) / this.massKg / 9 - input.brake * brakeGround, -1, 1) : 0;
      this.shift += (a - this.shift) * Math.min(1, dt / H.shiftS);
    }
    const wasGrounded = this.groundedCount > 0;
    this.groundedCount = grounded;

    // 7. arcade assists
    const r = body.rotation(_rapRot);
    _q.set(r.x, r.y, r.z, r.w);
    _fwd.set(1, 0, 0).applyQuaternion(_q);
    _up.set(0, 1, 0).applyQuaternion(_q);
    _right.set(0, 0, 1).applyQuaternion(_q);
    const lv = body.linvel(_rapVec);
    _lin.set(lv.x, lv.y, lv.z);

    // Downforce along chassis -Y (only with wheels on the ground, so it never pushes an
    // upside-down car into the sky).
    if (grounded > 0) {
      const df = H.downforceK * E.downforce * speed * speed;
      _tmp.copy(_up).multiplyScalar(-df);
      this.addForce(_tmp);
    }
    // Aerodynamic drag (Rapier vehicles have none).
    const linLen = _lin.length();
    this.water = this.waterAt && grounded > 0 ? this.waterAt(this.currPos.x, this.currPos.y, this.currPos.z) : 0;
    if (linLen > 0.01) {
      const W = CONFIG.features.wade;
      if (this.water > 0 && linLen > W.liftMs) this.addForce(_tmp.copy(_lin).multiplyScalar((-W.drag * tune.soft * this.water * this.massKg * (linLen - W.liftMs)) / linLen));
      if (ease > 0 && this.groundedCount > 0 && linLen > 8) this.addForce(_tmp.copy(_lin).multiplyScalar((-CONFIG.steerHelp.easeSlow * ease * this.massKg) / linLen));
      _tmp.copy(_lin).multiplyScalar(-H.dragK * (1 - Math.min(1, CONFIG.draft.dragCut * perk.draft) * this.mods.draft) * linLen);
      this.addForce(_tmp);
    }
    if (this.jet > 0) {
      _tmp.copy(_fwd).multiplyScalar(this.jet);
      this.addForce(_tmp);
    }
    // Sand and mud hold the car back.
    if (dragGround > 0 && grounded > 0) {
      _tmp.copy(_lin).multiplyScalar(-dragGround * this.massKg * (grounded / 4));
      this.addForce(_tmp);
    }

    if (grounded === 0) {
      // Air control in chassis space: x = roll (+ = right side down), y = yaw (+ = left),
      // z = pitch (+ = nose up). Throttle tips the nose down, brake lifts it.
      const a = H.airControl;
      _tmp.set(input.steer * a * H.airRollShare, -input.steer * a * H.airYawShare, (input.brake - input.throttle) * a);
      _tmp.applyQuaternion(_q);
      this.addTorque(_tmp);
    }

    // Yaw-rate assist + drift limiter. The spec steering angles saturate the front tyres at
    // speed (Rapier's tyre model is grip-then-slide), so the chassis is nudged toward a target
    // yaw rate, and slides beyond the car's drift angle are pulled back. See NOTES "Handling".
    if (grounded >= 2 && linLen > 1) {
      const av0 = body.angvel(_rapVec2);
      const yawRate = av0.x * _up.x + av0.y * _up.y + av0.z * _up.z; // + = turning left
      this.yawNow = yawRate;
      const ramp = clamp(absV / H.yawAssistFullSpeed, 0, 1);
      // The steering asks for about as much cornering as the front tyres hold, less at high speed.
      // Gas pushes a front-driven car wide; lifting or a touch of brake tucks the nose in.
      const agile = Math.max(E.rotation[0], 1 + (c.rotation - 1) * E.rotation[1]) * (this.slideOkS > 0 ? E.slideYawMul : 1);
      const nose = tune.nose[0] + tune.nose[1] * gas;
      const tuck = nose + 0.08 * Math.min(input.brake, 0.6);
      this.maxYaw = yawLimit(absV, frontGrip * (1 + tuck), E) * agile;
      if (this.slideOkS <= 0) this.maxYaw = Math.min(this.maxYaw, (maxG(absV, E) * cap * 9.81) / Math.max(absV, 1));
      // The drivetrain in a bend: what lifting or braking at speed does, and what the gas does.
      this.maxYaw *= turnShape(tune, absV, gas, Math.abs(this.steerIn));
      let targetYaw = -this.steerIn * this.maxYaw * (this.reversing || speed < H.reverseShownMs ? -1 : 1);
      if (tune.heftS > 0) targetYaw = this.askYaw += (targetYaw - this.askYaw) * Math.min(1, dt / (tune.heftS * E.heft));
      // Turning faster than asked for (the tail is coming round): held back harder.
      const over = Math.abs(yawRate) > Math.abs(targetYaw) + 0.02 && yawRate * targetYaw >= 0 ? E.overYawMul * tune.settle : 1;
      if (tune.hang > 0) targetYaw += this.hangOut(!drifting && this.slideOkS <= 0, absV, gas, loose, dt);
      let tau = (targetYaw - yawRate) * tune.turnIn * H.yawAssistGain * (E.yawGainMul * over) * this.massKg * ramp;
      if (linLen > H.driftLimitMinSpeed) {
        const vf = _lin.dot(_fwd);
        const vr = _lin.dot(_right);
        const beta = Math.atan2(vr, Math.abs(vf)); // + = travelling to the right of the nose
        this.slideAngle = beta;
        const power = tune.powerSlide * E.powerSlideDeg * loose * gas * Math.abs(this.steerIn);
        const limit = this.slideOkS > 0 ? E.driftHandDeg : Math.min(c.driftMaxDeg, E.driftMaxDeg) + power;
        const excess = Math.abs(beta) - (Math.max(limit, this.hang + 4) * Math.PI) / 180;
        if (excess > 0) tau += -Math.sign(beta) * excess * H.driftLimitK * this.massKg;
      }
      if (slid > 0) tau = lerp(tau, this.holdDrift(input, yawRate, ramp, frontGrip), slid);
      _tmp.copy(_up).multiplyScalar(tau);
      this.addTorque(_tmp);
      // Help: the car goes where it points. Sideways speed is traded for forward speed.
      if (!drifting && this.slideOkS <= 0) {
        const side = _lin.dot(_right);
        const f = side * this.massKg * E.alignPerS * align * (1 - 0.7 * Math.min(1, this.hang / 8)) * ramp * (1 - slid);
        _tmp.copy(_right).multiplyScalar(-f);
        const ahead = _lin.dot(_fwd);
        if (Math.abs(ahead) > 1 && input.brake === 0) _tmp.addScaledVector(_fwd, Math.sign(ahead) * Math.abs((f * side) / Math.max(Math.abs(ahead), 6)) * E.alignKeep);
        this.addForce(_tmp);
      }
    } else this.slideAngle = 0;

    // Anti-flip: roll angle around the forward axis.
    const roll = Math.atan2(-_right.y, _up.y);
    if (Math.abs(roll) > (H.antiFlipRollDeg * Math.PI) / 180 && grounded <= 1) {
      _tmp.set(-Math.sign(roll) * H.antiFlipTorque, 0, 0).applyQuaternion(_q);
      this.addTorque(_tmp);
    }

    // Help in the air: the car levels itself and stops tumbling, so it lands on its wheels.
    if (grounded === 0) {
      const av = body.angvel(_rapVec2);
      // Turn that brings the car's up axis back to vertical (up x worldUp)
      _tmp.set(-_up.z * E.airLevel - av.x * E.airDamp, -av.y * E.airDamp * 0.35, _up.x * E.airLevel - av.z * E.airDamp).multiplyScalar(this.massKg);
      this.addTorque(_tmp);
      // Steering bends the flight, so a crooked take-off can be saved.
      _tmp.set(_right.x, 0, _right.z).multiplyScalar(input.steer * E.airSteer * this.massKg * clamp(absV / 20, 0, 1));
      this.addForce(_tmp);
    }

    // Auto-right
    if (_up.y < H.autoRightUpDot && absV < H.autoRightMaxSpeed) {
      this.upsideDownTime += dt;
      if (this.upsideDownTime >= H.autoRightAfterS) {
        ev.autoRight = true;
        this.upsideDownTime = 0;
      }
    } else {
      this.upsideDownTime = 0;
    }

    // Air / landing tracking
    if (grounded === 0) {
      if (wasGrounded) ev.tookOff = true;
      this.airTime += dt;
      this.lastAirVy = _lin.y;
    } else if (this.airTime > 0) {
      ev.landingImpact = this.massKg * Math.max(0, -this.lastAirVy);
      ev.airTimeOnLand = this.airTime;
      this.airTime = 0;
    }

    // 8. turbo lag
    if (c.turbo && c.lagS > 0) {
      const rate = (1 - c.lagMin) / c.lagS;
      if (input.throttle > 0.5) this.turboLag = Math.min(1, this.turboLag + rate * dt);
      else this.turboLag = Math.max(c.lagMin, this.turboLag - rate * CONFIG.vehicleExtra.turboDropRateMul * dt);
    } else {
      this.turboLag = 1;
    }

    // Wheel slip for skidmarks / audio.
    const av = body.angvel(_rapVec2);
    _ang.set(av.x, av.y, av.z);
    const bt = body.translation(_rapVec3);
    for (let i = 0; i < 4; i++) {
      if (!this.wheelContact[i]) {
        this.wheelSlip[i] = 0;
        this.wheelBeta[i] = 0;
        this.wheelLoad[i] = 0;
        continue;
      }
      const cp = vc.wheelContactPoint(i, _rv);
      if (!cp) {
        this.wheelSlip[i] = 0;
        continue;
      }
      this.wheelContactPos[i * 3] = cp.x;
      this.wheelContactPos[i * 3 + 1] = cp.y;
      this.wheelContactPos[i * 3 + 2] = cp.z;
      _r.set(cp.x - bt.x, cp.y - bt.y, cp.z - bt.z);
      _pv.copy(_ang).cross(_r).add(_lin);
      const st = vc.wheelSteering(i) ?? 0;
      _axle.set(Math.sin(st), 0, Math.cos(st)).applyQuaternion(_q);
      const across = _pv.dot(_axle);
      let slip = Math.abs(across);
      this.wheelBeta[i] = linLen > 3 ? Math.asin(clamp(across / Math.max(3, _pv.length()), -1, 1)) : 0;
      const fi = vc.wheelForwardImpulse(i) ?? 0;
      const si = vc.wheelSideImpulse(i) ?? 0;
      const sf = vc.wheelSuspensionForce(i) ?? 0;
      this.wheelLoad[i] = sf;
      const maxImp = sf * dt * (vc.wheelFrictionSlip(i) ?? 1);
      if (maxImp > 0 && Math.hypot(fi, si) >= maxImp * CONFIG.vehicleExtra.saturationRatio) slip += CONFIG.vehicleExtra.saturationSlipBonus;
      this.wheelSlip[i] = slip;
    }
  }

  /** The slide angle the driver asks for, tick by tick: steering in opens it, opposite lock closes it, the
   *  handbrake throws the tail out, and by itself the car straightens. */
  private updateDrift(input: InputState, dt: number): void {
    const D = CONFIG.drift;
    const c = this.def.cfg;
    const g = this.slide;
    this.kickS = Math.max(0, this.kickS - dt);
    if (this.driftDir === 0) {
      this.loose = Math.max(0, this.loose - (dt * g.regain) / D.regainS);
      this.driftHold = 0;
      this.driftAngle = this.driftRate = 0;
      if (input.handbrake && this.speed > D.minSpeed && this.groundedCount >= 3 && Math.abs(input.steer) > D.minSteer) this.startDrift(input.steer > 0 ? 1 : -1);
      return;
    }
    this.driftS += dt;
    // Handbrake and the other way: the tail swings straight over into the next corner.
    if (input.handbrake && input.steer * this.driftDir < -D.minSteer && this.driftS > D.looseS * 2.5) this.startDrift(this.driftDir > 0 ? -1 : 1);
    this.loose = Math.min(1, this.loose + (dt * g.loosen) / D.looseS);
    const W = D.drive[c.drive];
    const into = this.steerIn * this.driftDir;
    const gas = this.boosting ? 1 : input.throttle;
    const max = driftMaxAngle(this.vel.length(), c, g.angle, gas, input.handbrake) * lerp(D.wideAngle, 1, this.mods.tight) * this.tuning.slide.angle;
    const steering = into > 0.12;
    const counter = into < -0.1;
    let want = steering ? max * lerp(D.holdMin, 1, Math.min(1, (into - 0.12) / 0.8)) : counter ? -14 : 0;
    if (!input.handbrake) want *= want > 0 ? lerp(W.lift, 1, Math.min(1, gas * 1.5)) : 1;
    else if (!counter) want = Math.max(want, max * 0.8);
    const quick = (0.5 + 0.5 * c.steer) * this.tuning.slide.rate;
    const up = (input.handbrake ? D.handRate : D.inRate) * W.swing * quick * g.loosen;
    const down = (steering ? D.easeRate : counter ? (D.counterRate[0] + D.counterRate[1] * -into) * W.counter * quick : D.neutralRate) + (gas < 0.15 && !input.handbrake ? D.liftRate : 0);
    this.driftRate = moveToward(this.driftRate, clamp((want - this.driftAngle) * D.follow, -down * Math.sqrt(g.regain), up), D.rateGain * dt);
    this.driftAngle += this.driftRate * dt;
    this.driftHold = this.loose * clamp(this.driftAngle / 25, 0, 1);
    const straight = want <= 0 && this.driftAngle < D.endDeg && Math.abs(this.slideAngle) < (D.endDeg + 6) * RAD;
    if (straight || this.vel.length() < D.endSpeed || this.airTime > 0.35) this.endDrift(gas > 0.2);
  }

  private startDrift(dir: -1 | 1): void {
    const deg = this.slideAngle / RAD;
    // From the angle the car has now (steering right swings the nose right: travel is then left of it)
    this.driftAngle = clamp(-dir * deg, -75, 75);
    if (this.driftDir !== 0) this.driftRate = -this.driftRate; // same swing, seen from the other side
    this.driftDir = this.looseDir = dir;
    this.driftS = 0;
  }

  /** Grip comes back. A held drift pays with a shove forward. */
  private endDrift(kick: boolean): void {
    const D = CONFIG.drift;
    if (kick) for (let i = 0; i < 3; i++) if (this.driftS >= (D.kickAfterS[i] ?? 9)) this.kickS = D.kickS[i] ?? 0;
    this.driftDir = 0;
    this.driftS = 0;
    this.driftHold = 0;
    this.driftAngle = this.driftRate = 0;
    this.slideOkS = 0;
  }

  /** A crash ends the slide without a reward. */
  breakDrift(): void {
    if (this.driftDir !== 0) this.endDrift(false);
  }

  /** Rear-wheel drive on the gas: the tail is carried round to an angle that follows the pedal and the wheel, and comes
   *  back when either is let go. Returns what that adds to the turn (rad/s). */
  private hangOut(on: boolean, absV: number, gas: number, loose: number, dt: number): number {
    const T = this.tuning.hang;
    const steer = clamp((Math.abs(this.steerIn) - T.steer[0]) / (T.steer[1] - T.steer[0]), 0, 1);
    const want = on ? this.def.tune.hang * gas * steer * clamp((absV - T.from[0]) / (T.from[1] - T.from[0]), 0, 1) * lerp(1, T.fastShare, clamp((absV - T.fast[0]) / (T.fast[1] - T.fast[0]), 0, 1)) * lerp(T.tarmac, 1, loose) : 0;
    this.hang += (want - this.hang) * Math.min(1, dt / (want > this.hang ? T.outS : T.backS));
    if (this.hang < 0.3) return 0;
    // Driven sideways, not just dragged: most of what the angle would scrub off is pushed back along the way it goes.
    const v = _lin.length();
    this.addForce(_tmp.copy(_lin).multiplyScalar((this.massKg * T.keep * Math.abs(this.yawNow) * Math.sin(Math.min(Math.abs(this.slideAngle), 0.5)) * gas * Math.min(1, this.hang / 4)) * (v > 1 ? 1 : 0)));
    const target = -Math.sign(this.steerIn) * this.hang * RAD;
    return (target - this.slideAngle) * T.hold * Math.min(1, this.hang / 4);
  }

  /** Forces of a slide; returns the yaw torque. Three things act on the car: the sliding tyres pull it round the
   *  corner, the driven wheels push along the nose (so the further it is turned in, the more that push helps it
   *  round and the less it goes forward), and the angle scrubs speed off. All of it x `loose`, so the tyres of
   *  the normal handling take over progressively. Uses _lin, _fwd, _right, _up of this tick. */
  private holdDrift(input: InputState, yawRate: number, ramp: number, frontGrip: number): number {
    const D = CONFIG.drift;
    const c = this.def.cfg;
    const g = this.slide;
    const over = this.driftDir === 0; // the slide is over, grip is on its way back
    const dir = over ? this.looseDir : this.driftDir;
    const into = clamp(this.steerIn * dir, -1, 1);
    const v = Math.max(4, _lin.length());
    const on = this.groundedCount / 4;
    const beta = Math.atan2(_lin.dot(_right), _lin.dot(_fwd));
    const side = -dir * beta; // + = turned into the corner

    const tyres = tyrePull(v, frontGrip, c) * lerp(D.widePull, 1, this.mods.tight) * ramp * (g.wander > 0 ? 1 + g.wander * bumpNoise((this.currPos.x + this.currPos.z * 0.6) * 0.16) : 1);
    const engine = Math.max(0, this.drive) / this.massKg;
    const push = slideThrust(engine, frontGrip, c.drive, g.dig, beta);
    const bite = side < 0 ? D.latFlat * clamp(1 + side / RAD / D.latBackDeg, 0, 1) : lerp(D.latFlat, 1, clamp(side / RAD / D.latFullDeg, 0, 1));
    const asked = (tyres * (over ? into : turnShare(into)) * bite + push * Math.sin(side)) * on;
    const lat = over ? asked : Math.min(asked, Math.max(this.mods.pullMax, asked * 0.1));
    this.driftPull = tyres + slideThrust(input.throttle > 0.3 ? engine / input.throttle : 0, frontGrip, c.drive, g.dig, beta) * 0.7;
    const hand = input.handbrake && !over ? D.scrubHand : 0;
    const lost = scrubAt(beta, g.scrub, v) + D.scrubEase * this.mods.ease + hand + input.brake * D.scrubBrake * g.brake + (input.throttle < 0.05 && !this.boosting ? D.scrubLift : 0);
    const along = (push * Math.cos(side) - lost * clamp(v / 9, 0.3, 1)) * on;
    _tmp.copy(_up).cross(_lin).normalize().multiplyScalar(-dir * lat * this.massKg * this.loose);
    _tmp.addScaledVector(_lin, (along * this.massKg * this.loose) / v);
    this.addForce(_tmp);

    // Turning: along with the path, plus the swing the driver asks for, plus what is missing to his angle.
    const target = -dir * this.driftAngle * RAD;
    const travel = (-dir * lat) / v;
    return (travel - dir * this.driftRate * RAD - (beta - target) * D.angleGain - yawRate) * D.yawGain * this.massKg * ramp;
  }

  /** Burn / refill the nitro tank. Returns the top-speed factor. */
  private updateNitro(input: InputState, dt: number): number {
    const N = CONFIG.nitro;
    const p = this.def.perk;
    const want = input.boost === true && input.brake === 0 && this.speed > -1;
    this.boosting = want && this.groundedCount > 0 && this.nitro > (this.boosting ? 0 : N.minToStart);
    if (this.boosting) this.nitro = Math.max(0, this.nitro - dt / (N.tankS * p.nitroTank));
    else {
      const slide = Math.abs(this.slideAngle) > (N.driftDeg * Math.PI) / 180 && this.speed > 8;
      if (p.flow > 0) {
        // Tidy = a real angle that is held, not one that is thrown about.
        const deg = Math.abs(this.slideAngle) / RAD;
        const tidy = slide && deg > N.flowDeg[0] && deg < N.flowDeg[1] && Math.abs(deg - this.lastSlide) < N.flowRate * dt;
        this.flow = clamp(this.flow + (tidy ? dt / N.flowS : (-dt / N.flowS) * (slide ? 0.5 : 3)), 0, 1);
        this.lastSlide = deg;
      }
      const rate = slide ? N.driftRefill * p.driftNitro * (1 + p.flow * this.flow) : this.mods.draft > 0.3 ? N.driftRefill : 1;
      this.nitro = Math.min(1, this.nitro + (rate * (1 + (CONFIG.catchUp.nitroRefill - 1) * this.mods.catchUp) * dt) / N.refillS);
    }
    this.boostLevel = clamp(this.boostLevel + (this.boosting ? dt / (N.rampUpS * p.nitroRise) : -dt / N.rampDownS), 0, 1);
    if (p.surge > 1) {
      // The turbo is awake the moment the nitro lights. The shove needs a breather before it comes back.
      if (this.boosting) this.turboLag = 1;
      this.surge = clamp(this.surge + (this.boosting ? -dt / N.surgeS : dt / (N.surgeS * 2.5)), 0, 1);
    }
    return 1 + (N.vmaxMul - 1) * this.boostLevel;
  }

  private addForce(v: Vector3): void {
    _rv.x = v.x;
    _rv.y = v.y;
    _rv.z = v.z;
    this.chassis.addForce(_rv, true);
  }
  private addTorque(v: Vector3): void {
    _rv.x = v.x;
    _rv.y = v.y;
    _rv.z = v.z;
    this.chassis.addTorque(_rv, true);
  }

  /** Copy current interpolation state to previous (call before each physics tick). */
  savePrev(): void {
    this.prevPos.copy(this.currPos);
    this.prevQuat.copy(this.currQuat);
    this.prevWheelRot.set(this.currWheelRot);
    this.prevSusp.set(this.currSusp);
    this.prevSteer.set(this.currSteer);
  }

  /** Read body + wheel state after the physics step. */
  private touching = false;
  private readonly onManifold = (m: RAPIER.TempContactManifold): void => {
    if (m.numContacts() > 0) this.touching = true;
  };

  /** Bodywork against bodywork right now. */
  touches(other: Vehicle): boolean {
    this.touching = false;
    for (const a of [this.collider, this.cabin]) for (const b of [other.collider, other.cabin]) this.world.contactPair(a, b, this.onManifold);
    return this.touching;
  }

  /** Bodywork against anything that does not move (tree, rock, bank). */
  againstWall(): boolean {
    this.touching = false;
    for (const a of [this.collider, this.cabin]) {
      this.world.contactPairsWith(a, (c) => {
        if (!this.touching && c.parent()?.isDynamic() !== true) this.world.contactPair(a, c, this.onManifold);
      });
    }
    return this.touching;
  }

  /** After a touch with another car (before captureCurrent): what the hit did to this one is limited, so
   *  it shoves and never launches. Compares with the speed of the tick before. */
  softenHit(): void {
    const C = CONFIG.carHit;
    const lv = this.chassis.linvel(_rapVec);
    const dx = lv.x - this.vel.x;
    const dz = lv.z - this.vel.z;
    const q = this.currQuat;
    const fx = 1 - 2 * (q.y * q.y + q.z * q.z);
    const fz = 2 * (q.x * q.z - q.w * q.y);
    const l = Math.hypot(fx, fz) || 1;
    const along = (dx * fx + dz * fz) / l;
    const side = (dz * fx - dx * fz) / l;
    const a = clamp(along, -C.alongMs, C.alongMs);
    const b = clamp(side, -C.sideMs, C.sideMs);
    const up = Math.min(lv.y, Math.max(this.vel.y, 0) + C.upMs);
    if (a !== along || b !== side || up !== lv.y) {
      _rv.x = this.vel.x + (a * fx - b * fz) / l;
      _rv.y = up;
      _rv.z = this.vel.z + (a * fz + b * fx) / l;
      this.chassis.setLinvel(_rv, true);
    }
    const av = this.chassis.angvel(_rapVec2);
    const w = clamp(av.y, this.yawNow - C.spin, this.yawNow + C.spin);
    if (w !== av.y) {
      _rv.x = av.x;
      _rv.y = w;
      _rv.z = av.z;
      this.chassis.setAngvel(_rv, true);
    }
  }

  captureCurrent(): void {
    const t = this.chassis.translation(_rapVec);
    this.currPos.set(t.x, t.y, t.z);
    const r = this.chassis.rotation(_rapRot);
    this.currQuat.set(r.x, r.y, r.z, r.w);
    const lv = this.chassis.linvel(_rapVec2);
    this.vel.set(lv.x, lv.y, lv.z);
    for (let i = 0; i < 4; i++) {
      this.currWheelRot[i] = this.vc.wheelRotation(i) ?? 0;
      this.currSusp[i] = this.vc.wheelSuspensionLength(i) ?? S.restLength;
      this.currSteer[i] = this.vc.wheelSteering(i) ?? 0;
    }
  }

  /** Teleport (restart / respawn). All setters use wakeUp = true. */
  reset(pose: Pose): void {
    _rv.x = pose.pos.x;
    _rv.y = pose.pos.y;
    _rv.z = pose.pos.z;
    this.chassis.setTranslation(_rv, true);
    _rq.x = pose.rot.x;
    _rq.y = pose.rot.y;
    _rq.z = pose.rot.z;
    _rq.w = pose.rot.w;
    this.chassis.setRotation(_rq, true);
    _rv.x = 0;
    _rv.y = 0;
    _rv.z = 0;
    this.chassis.setLinvel(_rv, true);
    this.chassis.setAngvel(_rv, true);
    this.chassis.resetForces(true);
    this.chassis.resetTorques(true);
    for (let i = 0; i < 4; i++) {
      this.vc.setWheelEngineForce(i, 0);
      this.vc.setWheelBrake(i, 0);
      this.vc.setWheelSteering(i, 0);
    }
    this.steerAngle = 0;
    this.turboLag = this.def.cfg.turbo ? this.def.cfg.lagMin : 1;
    this.speed = 0;
    this.airTime = 0;
    this.upsideDownTime = 0;
    this.groundedCount = 4;
    this.lastAirVy = 0;
    this.slideOkS = 0;
    this.slideAngle = 0;
    this.boosting = false;
    this.boostLevel = 0;
    this.pedal = this.shift = this.hang = this.flow = this.lastSlide = this.askYaw = 0;
    this.surge = 1;
    this.steerIn = 0;
    this.yawNow = 0;
    this.jet = 0;
    this.box.reset();
    this.gear = 1;
    this.wheelBeta.fill(0);
    this.wheelLoad.fill((this.massKg * 9.81) / 4);
    this.driftHold = this.driftAngle = this.driftRate = this.loose = 0;
    this.driftDir = 0;
    this.driftS = 0;
    this.kickS = 0;
    this.reversing = false;
    this.stillS = 0;
    this.wheelSlip.fill(0);
    this.captureCurrent();
    this.savePrev();
  }

  /** Teleport already moving forward at `speed` m/s (AI leaving kinematic mode). */
  place(pose: Pose, speed: number): void {
    this.reset(pose);
    const q = this.currQuat;
    _fwd.set(1, 0, 0).applyQuaternion(q);
    _rv.x = _fwd.x * speed;
    _rv.y = _fwd.y * speed;
    _rv.z = _fwd.z * speed;
    this.chassis.setLinvel(_rv, true);
    this.speed = speed;
  }

  /** Park / wake the body (AI simulation bubble). A disabled body takes no part in the world. */
  setActive(on: boolean): void {
    if (this.chassis.isEnabled() !== on) this.chassis.setEnabled(on);
  }

  /** Respawn at a stored checkpoint pose, lifted slightly to avoid ground penetration. */
  respawn(pose: Pose): void {
    _respawnPose.pos.x = pose.pos.x;
    _respawnPose.pos.y = pose.pos.y + H.respawnLift;
    _respawnPose.pos.z = pose.pos.z;
    _respawnPose.rot.x = pose.rot.x;
    _respawnPose.rot.y = pose.rot.y;
    _respawnPose.rot.z = pose.rot.z;
    _respawnPose.rot.w = pose.rot.w;
    this.reset(_respawnPose);
  }

  /** Current pose (copied into out). */
  getPose(out: Pose): Pose {
    const t = this.chassis.translation(_rapVec);
    const r = this.chassis.rotation(_rapRot);
    out.pos.x = t.x;
    out.pos.y = t.y;
    out.pos.z = t.z;
    out.rot.x = r.x;
    out.rot.y = r.y;
    out.rot.z = r.z;
    out.rot.w = r.w;
    return out;
  }

  isColliderMine(handle: number): boolean {
    return handle === this.collider.handle || handle === this.cabin.handle;
  }

  dispose(): void {
    this.world.removeVehicleController(this.vc);
    this.world.removeRigidBody(this.chassis); // removes attached colliders too
  }
}

const _respawnPose: Pose = { pos: { x: 0, y: 0, z: 0 }, rot: { x: 0, y: 0, z: 0, w: 1 } };

export function makePose(): Pose {
  return { pos: { x: 0, y: 0, z: 0 }, rot: { x: 0, y: 0, z: 0, w: 1 } };
}
export function copyPose(src: Pose, dst: Pose): Pose {
  dst.pos.x = src.pos.x;
  dst.pos.y = src.pos.y;
  dst.pos.z = src.pos.z;
  dst.rot.x = src.rot.x;
  dst.rot.y = src.rot.y;
  dst.rot.z = src.rot.z;
  dst.rot.w = src.rot.w;
  return dst;
}
