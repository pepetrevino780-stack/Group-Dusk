// Rapier raycast vehicle + arcade assists (CLAUDE.md section 7).
// Uses three.js MATH classes only (no rendering), so it runs headless in Vitest.
import { Quaternion, Vector3 } from 'three';
import { COLLISION, CONFIG } from '../config';
import { RAPIER, type SurfaceRegistry } from '../core/physics';
import type { CarSetup, InputState, Surface } from '../types';
import { getCarDef, type CarDef } from './carDefs';
import { upgradeMultipliers, type UpgradeMul } from './upgrades';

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
}

const H = CONFIG.handling;
const S = CONFIG.suspension;

// Module-level scratch objects (rule 0.7: no allocation in the hot path).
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
function moveToward(cur: number, target: number, maxDelta: number): number {
  if (Math.abs(target - cur) <= maxDelta) return target;
  return cur + Math.sign(target - cur) * maxDelta;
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
  /** Driving help (CONFIG.easy): the player's car. */
  easy?: boolean;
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
  readonly mods: VehicleMods = { topSpeedMul: 1, engineMul: 1, steerOffset: 0, draft: 0, catchUp: 0 };
  /** Whole-stage grip multiplier (ice). */
  readonly stageGripMul: number;
  readonly events: VehicleEvents = { landingImpact: 0, airTimeOnLand: 0, tookOff: false, autoRight: false, shifted: false };

  private readonly world: RAPIER.World;
  private readonly surfaces: SurfaceRegistry;
  private readonly filterGroups: number;

  // Driving state
  steerAngle = 0;
  /** Driving help on (Settings; can change between runs). */
  easy: boolean;
  /** Nitro tank 0..1 and whether it is burning now. */
  nitro = 1;
  boosting = false;
  /** Held drift: 0 = none, +1 / -1 = turning right / left. */
  driftDir: -1 | 0 | 1 = 0;
  driftS = 0;
  /** Seconds left of the shove for a good exit. */
  kickS = 0;
  private driftV = 0;
  private driftOutS = 0;
  private driftLiftS = 0;
  private slideOkS = 0;
  /** Slide angle (rad): direction of travel vs nose. */
  slideAngle = 0;
  turboLag = 1;
  speed = 0;
  airTime = 0;
  upsideDownTime = 0;
  groundedCount = 4;
  gear = 1;
  rpmNorm: number = CONFIG.drivetrain.idleRpmNorm;
  throttle = 0;
  brake = 0;
  handbrake = false;
  private lastAirVy = 0;
  /** Effective (applied) top speed, m/s. */
  vmaxEff = 0;
  readonly wheelSurface: Surface[] = ['gravel', 'gravel', 'gravel', 'gravel'];
  readonly wheelOffroad: boolean[] = [false, false, false, false];
  readonly wheelContact: boolean[] = [true, true, true, true];
  /** Skid amount per wheel (m/s of lateral slip, + saturation bonus). */
  readonly wheelSlip = new Float32Array(4);
  /** World-space contact point per wheel (x,y,z interleaved), valid when wheelContact[i]. */
  readonly wheelContactPos = new Float32Array(12);
  private readonly wheelGrip = new Float32Array(4);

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
    this.easy = opts.easy ?? false;
    this.def = getCarDef(opts.setup.carId);
    this.mul = upgradeMultipliers(opts.setup.upgrades, opts.setup.chassisChoice);
    const c = this.def.cfg;
    this.massKg = c.massKg * this.mul.mass;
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
      .setFriction(0.6)
      .setRestitution(0.1)
      .setCollisionGroups(opts.isAI ? COLLISION.ai : COLLISION.car)
      .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS | RAPIER.ActiveEvents.COLLISION_EVENTS)
      .setContactForceEventThreshold(CONFIG.damage.eventThresholdN);
    this.collider = this.world.createCollider(colDesc, this.chassis);

    // Massless cabin so the car rests on its roof instead of sinking into the ground.
    const cabinDesc = RAPIER.ColliderDesc.cuboid(d.hx * 0.55, H.cabinHeight / 2, d.hz * 0.85)
      .setMass(0)
      .setTranslation(-d.hx * 0.1, c.comOffsetY + d.hy + H.cabinHeight / 2, 0)
      .setFriction(0.5)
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
    const sm = this.mul.suspension;
    for (let i = 0; i < 4; i++) {
      this.vc.setWheelSuspensionStiffness(i, S.stiffness * sm);
      this.vc.setWheelSuspensionCompression(i, S.compression * sm);
      this.vc.setWheelSuspensionRelaxation(i, S.relaxation * sm);
      this.vc.setWheelMaxSuspensionTravel(i, S.maxTravel);
      this.vc.setWheelMaxSuspensionForce(i, this.massKg * H.maxSuspensionForcePerKg);
      this.vc.setWheelSideFrictionStiffness(i, S.sideFriction);
      this.wheelGrip[i] = this.gripFor(i, 'gravel', 1);
      this.vc.setWheelFrictionSlip(i, this.wheelGrip[i] ?? 1);
    }
    this.vmaxEff = c.vmax * this.mul.topSpeed;
    this.captureCurrent();
    this.savePrev();
  }

  /** Friction slip = baseGrip * upgradeMul.grip * tyreGrip[tyre][surface] (+ surface, axle bias). */
  private gripFor(i: number, surface: Surface, mul: number): number {
    const c = this.def.cfg;
    const w = this.def.wheels[i];
    const axle = w && w.front ? c.gripFront : c.gripRear;
    const carSurf = surface === 'gravel' ? c.gravelMul : 1;
    return (
      c.baseGrip *
      this.mul.grip *
      CONFIG.tyreGrip[this.setup.tyre][surface] *
      CONFIG.surfaceGrip[surface] *
      carSurf *
      axle *
      this.stageGripMul *
      mul
    );
  }

  fixedUpdate(input: InputState, dt: number): void {
    const ev = this.events;
    ev.landingImpact = 0;
    ev.airTimeOnLand = 0;
    ev.tookOff = false;
    ev.autoRight = false;
    ev.shifted = false;
    const c = this.def.cfg;
    const vc = this.vc;
    const body = this.chassis;
    body.resetForces(true);
    body.resetTorques(true);

    // 1. speed
    const speed = vc.currentVehicleSpeed();
    this.speed = speed;
    const absV = Math.abs(speed);
    const vmax = c.vmax * this.mul.topSpeed * this.mods.topSpeedMul * (1 + CONFIG.draft.vmaxAdd * c.perk.draft * this.mods.draft) * (1 + CONFIG.catchUp.vmaxAdd * this.mods.catchUp) * this.updateNitro(input, dt) * (this.kickS > 0 ? CONFIG.drift.kickVmax : 1);
    this.vmaxEff = vmax;
    this.throttle = input.throttle;
    this.brake = input.brake;
    this.handbrake = input.handbrake;

    // 2. steering
    const maxSteer = lerp(H.maxSteerLow, H.maxSteerHigh, clamp(absV / c.vmax, 0, 1));
    const target = input.steer * maxSteer;
    this.steerAngle = moveToward(this.steerAngle, target, H.steerRate * dt);
    // Rapier: a positive wheel steering angle turns LEFT. Input +1 = right, so negate ONCE here.
    const wheelAngle = -(this.steerAngle + this.mods.steerOffset);
    vc.setWheelSteering(0, wheelAngle);
    vc.setWheelSteering(1, wheelAngle);

    // 3. engine
    const perk = c.perk;
    const boostMul = this.boosting ? 1 + (CONFIG.nitro.engineMul - 1) * perk.nitroPower : 1;
    const launch = absV < perk.launchBelow ? perk.launch : 1;
    const baseForce = (this.kickS > 0 ? CONFIG.drift.kickEngine : 1) * boostMul * launch * c.engineForce * H.engineForceScale * this.mul.engine * this.mods.engineMul * (1 + CONFIG.draft.engineAdd * c.perk.draft * this.mods.draft) * (1 + CONFIG.catchUp.engineAdd * this.mods.catchUp);
    let engine = (this.boosting ? 1 : input.throttle) * baseForce * this.turboLag;
    if (speed >= vmax) engine = 0;

    // 4. brake / reverse (Rapier ignores a wheel's brake while its engine force is non-zero)
    let brakeImpulse = 0;
    if (input.brake > 0) {
      if (speed > H.reverseBelowSpeed) {
        brakeImpulse = (input.brake * c.brakeForce * this.mul.brakes * dt) / 4;
        engine = 0;
      } else if (speed > -CONFIG.vehicleExtra.reverseMaxSpeed) {
        engine -= input.brake * baseForce * H.reverseMax;
      }
    }
    if (engine === 0 && brakeImpulse === 0) brakeImpulse = (H.rollingResistanceN * dt) / 4;

    // 5. handbrake + per-wheel forces and grip
    const E = CONFIG.easy;
    const easy = this.easy;
    if (easy) this.updateDrift(input, dt);
    const drifting = this.driftDir !== 0;
    const hb = input.handbrake && !drifting;
    if (hb) this.slideOkS = E.driftHoldS;
    else this.slideOkS = Math.max(0, this.slideOkS - dt);
    const rearFix = easy ? Math.max(1, (c.gripFront * E.rearGripMin) / c.gripRear) : 1;
    for (let i = 0; i < 4; i++) {
      const w = this.def.wheels[i];
      if (!w) continue;
      const rear = !w.front;
      let f = engine * w.driveShare;
      let b = brakeImpulse;
      let grip = this.wheelGrip[i] ?? 1;
      // Power oversteer: throttle on a rear-driven axle costs rear lateral grip.
      if (rear && w.driveShare > 0 && absV > H.throttleLossMinSpeed) grip *= 1 - c.throttleRearLoss * input.throttle * (easy ? E.throttleLossMul : 1);
      if (easy) grip *= E.grip * (rear ? rearFix : 1) * (this.wheelOffroad[i] ? E.offroadGrip : 1);
      if (drifting) grip *= CONFIG.drift.grip;
      if (this.wheelOffroad[i]) grip *= c.perk.offroad;
      if (hb && rear) {
        f = 0;
        b = (c.handbrakeForce * dt) / 2;
        grip *= H.handbrakeRearGripMul * (easy ? E.handbrakeGripMul / rearFix : 1);
      }
      vc.setWheelEngineForce(i, f);
      vc.setWheelBrake(i, f !== 0 ? 0 : b);
      vc.setWheelFrictionSlip(i, grip);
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
          this.wheelOffroad[i] = info.offroad;
          this.wheelGrip[i] = this.gripFor(i, info.surface, info.mul);
        }
      }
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
      const df = H.downforceK * speed * speed;
      _tmp.copy(_up).multiplyScalar(-df);
      this.addForce(_tmp);
    }
    // Aerodynamic drag (Rapier vehicles have none).
    const linLen = _lin.length();
    if (linLen > 0.01) {
      _tmp.copy(_lin).multiplyScalar(-H.dragK * (1 - Math.min(1, CONFIG.draft.dragCut * c.perk.draft) * this.mods.draft) * linLen);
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
      const ramp = clamp(absV / H.yawAssistFullSpeed, 0, 1);
      const maxYaw = Math.min(H.yawRateMaxLow, (H.yawLatAcc * (easy ? E.yawLatAccMul : 1)) / Math.max(absV, 1)) * (easy ? Math.max(0.85, c.rotation) * (this.slideOkS > 0 ? E.slideYawMul : 1) : c.rotation);
      const targetYaw = -input.steer * maxYaw * (speed < 0 ? -1 : 1);
      let tau = (targetYaw - yawRate) * H.yawAssistGain * (easy ? E.yawGainMul : 1) * this.massKg * ramp;
      if (linLen > H.driftLimitMinSpeed) {
        const vf = _lin.dot(_fwd);
        const vr = _lin.dot(_right);
        const beta = Math.atan2(vr, Math.abs(vf)); // + = travelling to the right of the nose
        this.slideAngle = beta;
        const limit = easy ? (this.slideOkS > 0 ? E.driftHandDeg : Math.min(c.driftMaxDeg, E.driftMaxDeg)) : c.driftMaxDeg;
        const excess = Math.abs(beta) - (limit * Math.PI) / 180;
        if (excess > 0) tau += -Math.sign(beta) * excess * H.driftLimitK * this.massKg;
      }
      if (drifting) tau = this.holdDrift(input, yawRate, ramp);
      _tmp.copy(_up).multiplyScalar(tau);
      this.addTorque(_tmp);
      // Help: the car goes where it points. Sideways speed is traded for forward speed.
      if (easy && !drifting && this.slideOkS <= 0) {
        const side = _lin.dot(_right);
        const f = side * this.massKg * E.alignPerS * ramp;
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
    if (easy && grounded === 0) {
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

    // Gear / rpm (audio + HUD only; does not change physics)
    const prevGear = this.gear;
    this.computeGear(absV, vmax);
    if (this.gear !== prevGear) ev.shifted = true;

    // Wheel slip for skidmarks / audio.
    const av = body.angvel(_rapVec2);
    _ang.set(av.x, av.y, av.z);
    const bt = body.translation(_rapVec3);
    for (let i = 0; i < 4; i++) {
      if (!this.wheelContact[i]) {
        this.wheelSlip[i] = 0;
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
      let slip = Math.abs(_pv.dot(_axle));
      const fi = vc.wheelForwardImpulse(i) ?? 0;
      const si = vc.wheelSideImpulse(i) ?? 0;
      const sf = vc.wheelSuspensionForce(i) ?? 0;
      const maxImp = sf * dt * (vc.wheelFrictionSlip(i) ?? 1);
      if (maxImp > 0 && Math.hypot(fi, si) >= maxImp * CONFIG.vehicleExtra.saturationRatio) slip += CONFIG.vehicleExtra.saturationSlipBonus;
      this.wheelSlip[i] = slip;
    }
  }

  /** Start, keep or end a held drift. */
  private updateDrift(input: InputState, dt: number): void {
    const D = CONFIG.drift;
    this.kickS = Math.max(0, this.kickS - dt);
    if (this.driftDir === 0) {
      if (input.handbrake && this.speed > D.minSpeed && this.groundedCount >= 3 && Math.abs(input.steer) > D.minSteer) {
        this.driftDir = input.steer > 0 ? 1 : -1;
        this.driftS = this.driftOutS = this.driftLiftS = 0;
        this.driftV = this.vel.length();
      }
      return;
    }
    this.driftS += dt;
    const into = input.steer * this.driftDir;
    const free = input.handbrake ? 0 : into < -0.3 ? dt / D.exitS : into < 0.1 ? dt / D.neutralS : -dt * 4;
    this.driftOutS = Math.max(0, this.driftOutS + free);
    this.driftLiftS = input.throttle > 0.2 || this.boosting || input.handbrake ? 0 : this.driftLiftS + dt;
    if (this.speed < D.endSpeed || input.brake > 0.5 || this.driftOutS >= 1 || this.driftLiftS > D.liftS || this.airTime > 0.35) this.endDrift(input.throttle > 0.2);
  }

  /** Straighten up. A held drift pays with a shove forward. */
  private endDrift(kick: boolean): void {
    const D = CONFIG.drift;
    if (kick) for (let i = 0; i < 3; i++) if (this.driftS >= (D.kickAfterS[i] ?? 9)) this.kickS = D.kickS[i] ?? 0;
    this.driftDir = 0;
    this.driftS = 0;
    this.slideOkS = 0;
  }

  /** A crash ends the slide without a reward. */
  breakDrift(): void {
    if (this.driftDir !== 0) this.endDrift(false);
  }

  /** Forces of a held drift; returns the yaw torque. Uses _lin, _fwd, _right, _up of this tick. */
  private holdDrift(input: InputState, yawRate: number, ramp: number): number {
    const D = CONFIG.drift;
    const dir = this.driftDir;
    const k = (Math.max(-1, Math.min(1, input.steer * dir)) + 1) / 2;
    const v = Math.max(4, _lin.length());
    const lat = lerp(D.latMin, D.latMax, k * k * 0.4 + k * 0.6) * ramp;
    // Toward the inside of the corner, square to the direction of travel.
    _tmp.copy(_up).cross(_lin).normalize().multiplyScalar(-dir * lat * this.massKg);
    // The gas holds the entry speed.
    if (input.throttle > 0.2) {
      const want = Math.max(0, Math.min(D.holdAcc, (this.driftV * D.keepSpeed - v) * 3));
      _tmp.addScaledVector(_lin, (want * this.massKg) / v);
    }
    this.addForce(_tmp);
    const beta = Math.atan2(_lin.dot(_right), Math.abs(_lin.dot(_fwd)));
    const deg = lerp(D.angleMin, D.angleMax, k) + (input.handbrake ? D.angleHand : 0);
    const target = -dir * ((deg * Math.PI) / 180) * Math.min(1, this.driftS / D.rampS);
    const travel = (-dir * lat) / v;
    return (travel - (beta - target) * D.angleGain - yawRate) * D.yawGain * this.massKg * ramp;
  }

  /** Burn / refill the nitro tank. Returns the top-speed factor. */
  private updateNitro(input: InputState, dt: number): number {
    const N = CONFIG.nitro;
    const p = this.def.cfg.perk;
    const want = input.boost === true && input.brake === 0 && this.speed > -1;
    this.boosting = want && this.groundedCount > 0 && this.nitro > (this.boosting ? 0 : N.minToStart);
    if (this.boosting) this.nitro = Math.max(0, this.nitro - dt / (N.tankS * p.nitroTank));
    else {
      const slide = Math.abs(this.slideAngle) > (N.driftDeg * Math.PI) / 180 && this.speed > 8;
      const rate = slide ? N.driftRefill * p.driftNitro : this.mods.draft > 0.3 ? N.driftRefill : 1;
      this.nitro = Math.min(1, this.nitro + (rate * (1 + (CONFIG.catchUp.nitroRefill - 1) * this.mods.catchUp) * dt) / N.refillS);
    }
    return this.boosting ? N.vmaxMul : 1;
  }

  private computeGear(absV: number, vmax: number): void {
    const tops = CONFIG.drivetrain.gearTop;
    const frac = vmax > 0 ? absV / vmax : 0;
    let g = 0;
    while (g < tops.length - 1 && frac > (tops[g] ?? 1)) g++;
    const lo = g === 0 ? 0 : (tops[g - 1] ?? 0);
    const hi = tops[g] ?? 1;
    const inGear = clamp((frac - lo) / Math.max(1e-6, hi - lo), 0, 1);
    this.gear = g + 1;
    const idle = CONFIG.drivetrain.idleRpmNorm;
    const minInGear = g === 0 ? idle : CONFIG.vehicleExtra.rpmAfterShift;
    this.rpmNorm = lerp(minInGear, 1, inGear) * (0.85 + 0.15 * this.throttle);
    if (this.groundedCount === 0) this.rpmNorm = lerp(this.rpmNorm, this.throttle, 0.5);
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
    this.driftDir = 0;
    this.driftS = 0;
    this.kickS = 0;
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
