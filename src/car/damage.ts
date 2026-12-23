// Contact forces -> part states (CLAUDE.md section 9). Physics + state only (three.js MATH
// classes, no rendering), so it runs headless in Vitest. damageVisual.ts draws the result.
//
// Flow per tick: DamageSystem.drain() collects every contact-force event into the struck
// car's hit buffer (no world mutation while Rapier iterates), then each CarDamage processes
// its hits: part health, ok -> hanging (8 kg body on a revolute joint) -> detached (debris).
import type { CarDamageSnapshot } from '../game/daily';
import { Quaternion, Vector3 } from 'three';
import { COLLISION, CONFIG } from '../config';
import { RAPIER } from '../core/physics';
import { Rng } from '../core/rng';
import { DAMAGE_PARTS, type DamagePart, type PartState } from '../types';
import { carLayout, type CarLayout, type PartLayout } from './layout';
import type { Vehicle } from './vehicle';

const D = CONFIG.damage;
const FULL = 100;

// Module-level scratch (rule 0.7).
const _q = new Quaternion();
const _qi = new Quaternion();
const _v = new Vector3();
const _l = new Vector3();
const _r = new Vector3();
const _pv = new Vector3();
const _up = new Vector3();
const _rv = { x: 0, y: 0, z: 0 };
const _rv2 = { x: 0, y: 0, z: 0 };
const _rv3 = { x: 0, y: 0, z: 0 };
const _rq = { x: 0, y: 0, z: 0, w: 1 };
const _dir = { x: 0, y: 0, z: 0 };

export function partBit(id: DamagePart): number {
  return 1 << DAMAGE_PARTS.indexOf(id);
}

type HingeKind = 'hood' | 'door' | 'bumper';
function hingeKind(id: DamagePart): HingeKind {
  return id === 'hood' ? 'hood' : id === 'doorL' || id === 'doorR' ? 'door' : 'bumper';
}

export class PartRuntime {
  readonly id: DamagePart;
  readonly bit: number;
  readonly layout: PartLayout;
  health = FULL;
  state: PartState = 'ok';
  body: RAPIER.RigidBody | null = null;
  joint: RAPIER.ImpulseJoint | null = null;
  /** Detached debris that the cap removed: state stays 'detached', the visual hides it. */
  removed = false;
  readonly prevPos = new Vector3();
  readonly currPos = new Vector3();
  readonly prevQuat = new Quaternion();
  readonly currQuat = new Quaternion();

  constructor(id: DamagePart, layout: PartLayout) {
    this.id = id;
    this.bit = partBit(id);
    this.layout = layout;
  }
}

/** Per-tick results for the session (reused object, cleared at the start of each drain). */
export interface DamageEvents {
  /** Strongest contact force on this car this tick (N), 0 if none. */
  maxForce: number;
  /** Part of the strongest DAMAGING hit ('engine' for roof/underbody hits), null if none. */
  maxPart: DamagePart | 'engine' | null;
  /** Bitmask (partBit) of parts that started hanging / detached this tick. */
  hung: number;
  detached: number;
  /** Strongest hit this tick for the dents: force (N) and chassis direction toward the hit. */
  dentN: number;
  dentX: number;
  dentY: number;
  dentZ: number;
}

/** Detached parts across all cars; keeps at most CONFIG.damage.maxDebris, removes the oldest. */
export class DebrisPool {
  readonly max: number;
  private readonly owners: CarDamage[] = [];
  private readonly parts: PartRuntime[] = [];

  constructor(max: number = D.maxDebris) {
    this.max = max;
  }

  get count(): number {
    return this.parts.length;
  }

  add(owner: CarDamage, part: PartRuntime): void {
    this.owners.push(owner);
    this.parts.push(part);
    while (this.parts.length > this.max) {
      const o = this.owners.shift();
      const p = this.parts.shift();
      if (o && p) o.removeDebris(p);
    }
  }

  /** Drop every entry of one car (its restart already removed the bodies). */
  forget(owner: CarDamage): void {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      if (this.owners[i] === owner) {
        this.owners.splice(i, 1);
        this.parts.splice(i, 1);
      }
    }
  }
}

/** One per physics world: drains contact-force events and routes them to the struck car(s). */
export class DamageSystem {
  readonly debris: DebrisPool;
  private readonly cars: CarDamage[] = [];
  // Created once: no closure allocation per tick.
  private readonly onEvent = (e: RAPIER.TempContactForceEvent): void => {
    const h1 = e.collider1();
    const h2 = e.collider2();
    for (const car of this.cars) {
      const one = car.vehicle.isColliderMine(h1);
      if (!one && !car.vehicle.isColliderMine(h2)) continue;
      // maxForceDirection points from collider1 toward collider2 (probe, NOTES "Damage"), so
      // flip it when the car is collider2 to get "from the car toward the hit".
      const d = e.maxForceDirection(_dir);
      const s = one ? 1 : -1;
      car.collect(e.totalForceMagnitude(), d.x * s, d.y * s, d.z * s);
    }
  };

  constructor(maxDebris: number = D.maxDebris) {
    this.debris = new DebrisPool(maxDebris);
  }

  add(car: CarDamage): void {
    if (!this.cars.includes(car)) this.cars.push(car);
  }

  remove(car: CarDamage): void {
    const i = this.cars.indexOf(car);
    if (i >= 0) this.cars.splice(i, 1);
  }

  /** Call right after world.step(eventQueue). Collect first, act after the drain. */
  drain(eventQueue: RAPIER.EventQueue): void {
    for (const c of this.cars) c.beginTick();
    eventQueue.drainContactForceEvents(this.onEvent);
    for (const c of this.cars) c.processHits();
  }
}

export class CarDamage {
  readonly vehicle: Vehicle;
  readonly layout: CarLayout;
  readonly parts: Record<DamagePart, PartRuntime>;
  /** Same objects as `parts`, in DAMAGE_PARTS order (allocation-free iteration). */
  readonly list: readonly PartRuntime[];
  readonly events: DamageEvents = { maxForce: 0, maxPart: null, hung: 0, detached: 0, dentN: 0, dentX: 0, dentY: 0, dentZ: 0 };
  engineHealth = FULL;
  private readonly world: RAPIER.World;
  private readonly debris: DebrisPool;
  private rng = new Rng(D.rngSeed);
  private readonly hits = new Float64Array(D.maxHitsPerTick * 4);
  private hitCount = 0;
  private maxDamage = 0;
  /** Sum of lateral (local z) components of damaging front hits: sign = steering-pull side. */
  private pullSide = 0;
  private tick = 0;

  constructor(world: RAPIER.World, vehicle: Vehicle, debris: DebrisPool) {
    this.world = world;
    this.vehicle = vehicle;
    this.debris = debris;
    this.layout = carLayout(vehicle.def.id);
    const L = this.layout.parts;
    this.parts = {
      hood: new PartRuntime('hood', L.hood),
      doorL: new PartRuntime('doorL', L.doorL),
      doorR: new PartRuntime('doorR', L.doorR),
      bumperF: new PartRuntime('bumperF', L.bumperF),
      bumperR: new PartRuntime('bumperR', L.bumperR),
    };
    this.list = DAMAGE_PARTS.map((id) => this.parts[id]);
  }

  /** 0 (pristine) .. 1 (dead engine). */
  get engineDamage(): number {
    return 1 - this.engineHealth / FULL;
  }

  /** Front damage fraction from hood + front bumper, 0..1. */
  get frontDamage(): number {
    return (2 * FULL - this.parts.hood.health - this.parts.bumperF.health) / (2 * FULL);
  }

  beginTick(): void {
    const e = this.events;
    e.maxForce = 0;
    e.maxPart = null;
    e.hung = 0;
    e.detached = 0;
    e.dentN = 0;
    this.hitCount = 0;
    this.maxDamage = 0;
  }

  /** Record one contact-force event. dir = unit vector from the car toward the hit (world). */
  collect(force: number, dx: number, dy: number, dz: number): void {
    if (force > this.events.maxForce) this.events.maxForce = force;
    if (this.hitCount >= D.maxHitsPerTick) return;
    const i = this.hitCount * 4;
    this.hits[i] = force;
    this.hits[i + 1] = dx;
    this.hits[i + 2] = dy;
    this.hits[i + 3] = dz;
    this.hitCount++;
  }

  /** Apply the collected hits. Two hits on one part in one tick, or a hit on a detached part,
   *  are fine: every state transition is guarded. */
  processHits(): void {
    if (this.hitCount === 0) return;
    const armour = this.vehicle.mul.armour * this.vehicle.def.cfg.perk.armour;
    const r = this.vehicle.chassis.rotation(_rq);
    _qi.set(r.x, r.y, r.z, r.w).invert();
    for (let h = 0; h < this.hitCount; h++) {
      const i = h * 4;
      const f = this.hits[i] ?? 0;
      const amount = ((f - D.damageThresholdN) * D.k) / armour;
      if (amount <= 0) continue;
      const ev = this.events;
      const dx = this.hits[i + 1] ?? 0;
      const dy = this.hits[i + 2] ?? 0;
      const dz = this.hits[i + 3] ?? 0;
      _l.set(dx, dy, dz).applyQuaternion(_qi); // chassis-local direction toward the hit
      if (f > ev.dentN && Math.abs(_l.y) <= D.verticalDot) {
        ev.dentN = f;
        ev.dentX = _l.x;
        ev.dentY = _l.y;
        ev.dentZ = _l.z;
      }
      if (Math.abs(_l.y) > D.verticalDot) {
        // Roof / underbody (rollover, bottoming out): the spec's x/z split would pick a door by
        // the sign of a tiny z, so these only hurt the engine (NOTES "Damage").
        this.hurtEngine(amount * D.verticalEngineMul);
        this.noteMax(amount, 'engine');
        continue;
      }
      this.hurtEngine(amount * D.engineShare);
      // The part flies away from the impact: along the force on the car (= -dir).
      if (_l.x > D.sideDot) {
        this.pullSide += _l.z * amount;
        this.hitPart(this.parts.hood, amount, -dx, -dy, -dz, _l.z);
        this.hitPart(this.parts.bumperF, amount, -dx, -dy, -dz, _l.z);
        this.noteMax(amount, 'hood');
      } else if (_l.x < -D.sideDot) {
        this.hitPart(this.parts.bumperR, amount, -dx, -dy, -dz, _l.z);
        this.noteMax(amount, 'bumperR');
      } else {
        const p = _l.z < 0 ? this.parts.doorL : this.parts.doorR; // z negative = left
        this.hitPart(p, amount, -dx, -dy, -dz, _l.z);
        this.noteMax(amount, p.id);
      }
    }
    this.hitCount = 0;
    this.applyMods();
  }

  private noteMax(amount: number, part: DamagePart | 'engine'): void {
    if (amount > this.maxDamage) {
      this.maxDamage = amount;
      this.events.maxPart = part;
    }
  }

  private hurtEngine(amount: number): void {
    this.engineHealth = Math.max(0, this.engineHealth - amount);
  }

  private hitPart(p: PartRuntime, amount: number, fx: number, fy: number, fz: number, localZ: number): void {
    p.health = Math.max(0, p.health - amount);
    if (p.state === 'ok' && p.health < D.hangingBelow) this.hang(p, localZ);
    if (p.state === 'hanging' && p.health <= 0) this.detach(p, fx, fy, fz);
  }

  /** Gameplay effects of the current damage, written to vehicle.mods. */
  private applyMods(): void {
    const m = this.vehicle.mods;
    m.topSpeedMul = this.parts.hood.state === 'detached' ? D.hoodDetachedTopSpeedMul : 1;
    // Bent steering turns the car ~50 deg in 4 s hands-off: only in Sport handling.
    m.steerOffset = !this.vehicle.easy && this.frontDamage > D.frontPullAbove ? D.steerPullRad * (this.pullSide < 0 ? -1 : 1) : 0;
    m.engineMul = 1 - D.engineMaxLoss * this.engineDamage;
  }

  /** ok -> hanging: a small dynamic body on a revolute hinge replaces the fixed panel. */
  private hang(p: PartRuntime, localZ: number): void {
    if (p.state !== 'ok') return;
    const body = this.spawnBody(p);
    const L = p.layout;
    const kind = hingeKind(p.id);
    const H = D.hinge[kind];
    // anchor2 = hinge in part space; anchor1 = the same point in chassis space.
    let ax = 0;
    let ay = 0;
    let az = 0;
    let lo = 0;
    let hi = 0;
    _r.set(0, 0, 0);
    if (kind === 'hood') {
      // Hinge at the windscreen edge (the pivot), axis chassis Z; + opens the front upward.
      az = 1;
      hi = H.open;
    } else if (kind === 'door') {
      // Hinge at the front edge (the pivot), axis chassis Y; the rear edge swings outward.
      ay = 1;
      if (p.id === 'doorL') lo = -H.open;
      else hi = H.open;
    } else {
      // Bumper: the end away from the impact stays on; the struck end drops (axis chassis X).
      const s = localZ > 0 ? -1 : 1; // hinge side
      _r.set(0, 0, s * L.half.z);
      ax = 1;
      if (s > 0) lo = -H.open;
      else hi = H.open;
    }
    const a1 = { x: L.pivot.x + _r.x, y: L.pivot.y + _r.y, z: L.pivot.z + _r.z };
    const a2 = { x: _r.x, y: _r.y, z: _r.z };
    const params = RAPIER.JointData.revolute(a1, a2, { x: ax, y: ay, z: az });
    const joint = this.world.createImpulseJoint(params, this.vehicle.chassis, body, true);
    joint.setContactsEnabled(false);
    // Rapier 0.21 ignores JointData.limits for revolute joints (intoRaw only reads them for
    // prismatic), so limits and the spring go on the created joint. See NOTES.
    if (joint instanceof RAPIER.RevoluteImpulseJoint) {
      joint.setLimits(lo, hi);
      joint.configureMotor(0, 0, H.stiffness, H.damping);
    }
    p.joint = joint;
    p.state = 'hanging';
    this.events.hung |= p.bit;
  }

  /** hanging -> detached: remove the hinge, throw the part away from the hit, seeded spin. */
  private detach(p: PartRuntime, fx: number, fy: number, fz: number): void {
    if (p.state === 'detached') return;
    const body = p.body ?? this.spawnBody(p);
    if (p.joint) {
      this.world.removeImpulseJoint(p.joint, true);
      p.joint = null;
    }
    const r = this.vehicle.chassis.rotation(_rq);
    _q.set(r.x, r.y, r.z, r.w);
    _up.set(0, 1, 0).applyQuaternion(_q);
    _rv.x = fx * D.detachImpulse + _up.x * D.detachUpImpulse;
    _rv.y = fy * D.detachImpulse + _up.y * D.detachUpImpulse;
    _rv.z = fz * D.detachImpulse + _up.z * D.detachUpImpulse;
    body.applyImpulse(_rv, true);
    _rv.x = this.rng.signed() * D.spinImpulse;
    _rv.y = this.rng.signed() * D.spinImpulse;
    _rv.z = this.rng.signed() * D.spinImpulse;
    body.applyTorqueImpulse(_rv, true);
    p.state = 'detached';
    this.events.detached |= p.bit;
    this.debris.add(this, p);
  }

  /** Dynamic part body at the panel's current place, moving with the chassis. */
  private spawnBody(p: PartRuntime): RAPIER.RigidBody {
    if (p.body) return p.body;
    const L = p.layout;
    const ch = this.vehicle.chassis;
    const t = ch.translation(_rv2);
    const r = ch.rotation(_rq);
    _q.set(r.x, r.y, r.z, r.w);
    _v.set(L.pivot.x, L.pivot.y, L.pivot.z).applyQuaternion(_q);
    const px = t.x + _v.x;
    const py = t.y + _v.y;
    const pz = t.z + _v.z;
    // Point velocity of the pivot: v + w x r.
    const av = ch.angvel(_rv3);
    _pv.set(av.x, av.y, av.z).cross(_v);
    const lv = ch.linvel(_rv2);
    _pv.x += lv.x;
    _pv.y += lv.y;
    _pv.z += lv.z;
    const desc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(px, py, pz)
      .setRotation({ x: r.x, y: r.y, z: r.z, w: r.w })
      .setLinvel(_pv.x, _pv.y, _pv.z)
      .setAngvel({ x: av.x, y: av.y, z: av.z })
      .setLinearDamping(D.partLinearDamping)
      .setAngularDamping(D.partAngularDamping)
      .setCcdEnabled(true);
    const body = this.world.createRigidBody(desc);
    const m = D.minHalfExtent;
    const cd = RAPIER.ColliderDesc.cuboid(Math.max(m, L.half.x), Math.max(m, L.half.y), Math.max(m, L.half.z))
      .setTranslation(L.center.x, L.center.y, L.center.z)
      .setMass(D.partMassKg)
      .setFriction(D.partFriction)
      .setRestitution(D.partRestitution)
      // Debris collides with the world and other debris, never with cars or wheel/camera rays.
      .setCollisionGroups(COLLISION.debris);
    this.world.createCollider(cd, body);
    p.body = body;
    p.removed = false;
    p.currPos.set(px, py, pz);
    p.currQuat.set(r.x, r.y, r.z, r.w);
    p.prevPos.copy(p.currPos);
    p.prevQuat.copy(p.currQuat);
    return body;
  }

  /** Before world.step: wind lifts a hanging hood (it flaps, and blocks the in-car view). */
  fixedUpdate(): void {
    this.tick++;
    const hood = this.parts.hood;
    if (hood.state !== 'hanging' || !hood.body) return;
    const b = hood.body;
    b.resetForces(true);
    const v = this.vehicle.speed;
    if (v <= 0) return;
    const r = this.vehicle.chassis.rotation(_rq);
    _q.set(r.x, r.y, r.z, r.w);
    _up.set(0, 1, 0).applyQuaternion(_q);
    const lift = D.hoodLiftK * v * v * (1 + D.hoodFlutter * Math.sin(this.tick * D.hoodFlutterRate));
    _rv.x = _up.x * lift;
    _rv.y = _up.y * lift;
    _rv.z = _up.z * lift;
    b.addForce(_rv, true); // at the centre of mass (panel centre), so it torques the hinge
  }

  savePrev(): void {
    for (const p of this.list) {
      if (!p.body) continue;
      p.prevPos.copy(p.currPos);
      p.prevQuat.copy(p.currQuat);
    }
  }

  captureCurrent(): void {
    for (const p of this.list) {
      if (!p.body) continue;
      const t = p.body.translation(_rv2);
      p.currPos.set(t.x, t.y, t.z);
      const r = p.body.rotation(_rq);
      p.currQuat.set(r.x, r.y, r.z, r.w);
    }
  }

  /**
   * After the chassis is teleported (respawn with damage kept): put hanging parts back in
   * their closed pose on the car, at rest. Otherwise the hinge would yank them across the map.
   */
  snapHanging(): void {
    const ch = this.vehicle.chassis;
    const t = ch.translation(_rv2);
    const r = ch.rotation(_rq);
    _q.set(r.x, r.y, r.z, r.w);
    const lv = ch.linvel(_rv3);
    for (const p of this.list) {
      if (p.state !== 'hanging' || !p.body) continue;
      const L = p.layout;
      _v.set(L.pivot.x, L.pivot.y, L.pivot.z).applyQuaternion(_q);
      _rv.x = t.x + _v.x;
      _rv.y = t.y + _v.y;
      _rv.z = t.z + _v.z;
      p.body.setTranslation(_rv, true);
      p.body.setRotation(r, true);
      p.body.setLinvel(lv, true);
      _rv.x = 0;
      _rv.y = 0;
      _rv.z = 0;
      p.body.setAngvel(_rv, true);
      p.body.resetForces(true);
      p.currPos.set(t.x + _v.x, t.y + _v.y, t.z + _v.z);
      p.currQuat.copy(_q);
      p.prevPos.copy(p.currPos);
      p.prevQuat.copy(p.currQuat);
    }
  }

  /** Called by the DebrisPool when this part is the oldest debris over the cap. */
  removeDebris(p: PartRuntime): void {
    if (p.body) this.world.removeRigidBody(p.body); // also removes its collider
    p.body = null;
    p.joint = null;
    p.removed = true;
  }

  /** Tutorial / Daily Rally: start a part pre-damaged (e.g. weak hood that flaps on a tap). */
  setPartHealth(id: DamagePart, health: number): void {
    const p = this.parts[id];
    if (p.state !== 'ok') return;
    p.health = Math.max(D.hangingBelow, Math.min(FULL, health));
    this.applyMods();
  }

  /** Daily Rally carry-over: current part states and engine health. */
  snapshot(): CarDamageSnapshot {
    const parts = {} as CarDamageSnapshot['parts'];
    for (const p of this.list) parts[p.id] = { health: p.health, state: p.state };
    return { parts, engine: this.engineHealth };
  }

  /** Start a stage with carried-over damage (call after the vehicle is at its spawn pose).
   *  Hanging parts get their hinge back; detached parts stay off the car. */
  restore(snap: CarDamageSnapshot): void {
    this.reset();
    for (const p of this.list) {
      const sp = snap.parts[p.id];
      p.health = Math.max(0, Math.min(FULL, sp.health));
      if (sp.state === 'hanging') this.hang(p, 0);
      else if (sp.state === 'detached') {
        p.state = 'detached';
        p.removed = true; // never spawned: nothing to draw, nothing in the debris pool
      }
    }
    this.engineHealth = Math.max(0, Math.min(FULL, snap.engine));
    this.pullSide = 1;
    this.beginTick(); // restoring is not a new hit: no events
    this.applyMods();
  }

  /** Restart / repair: every part back on the car, all debris of this car removed. */
  reset(): void {
    for (const p of this.list) {
      if (p.body) this.world.removeRigidBody(p.body); // removes collider + hinge joint
      p.body = null;
      p.joint = null;
      p.removed = false;
      p.health = FULL;
      p.state = 'ok';
    }
    this.debris.forget(this);
    this.engineHealth = FULL;
    this.pullSide = 0;
    this.tick = 0;
    this.rng = new Rng(D.rngSeed);
    this.beginTick();
    this.applyMods();
  }

  dispose(): void {
    this.reset();
  }
}
