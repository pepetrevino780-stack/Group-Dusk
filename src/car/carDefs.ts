// The cars (CLAUDE.md section 8). All numbers come from CONFIG.cars. Invented names only.
import { CONFIG } from '../config';
import { ALL_CARS, type CarId, type CarSetup, type Ground } from '../types';
import { upgradeMultipliers, type UpgradeMul } from './upgrades';

export type CarConfig = (typeof CONFIG.cars)[CarId];

export type Drive = keyof typeof CONFIG.drives;

/** What the drivetrain (and a car's own chassis) does in the shared physics (vehicle.ts). Neutral values change nothing. */
export interface DriveTune {
  front: number;
  spin: number;
  rearLoss: number;
  nose: readonly [number, number];
  powerSlide: number;
  /** Turn-in at speed with the gas off: + tucks the nose in, - pushes wide. Neutral 0. */
  lift: number;
  /** Turning on the gas, beyond what grip gives: + pulls itself round, - runs wide. Neutral 0. */
  gasTurn: number;
  /** Tail out on the gas: how far (deg) the rear hangs out of a bend at full steering and gas on loose ground, about
   *  half of it on asphalt. The driver holds it with his right foot. Neutral 0. */
  hang: number;
  /** x how firmly the car is brought back to where it points (Easy). */
  align: number;
  /** x how quickly the body follows the steering. */
  turnIn: number;
  /** Momentum: the turn follows the wheel this much later (s), and goes on that long after letting go. */
  heftS: number;
  /** x how firmly too much turn is caught. */
  settle: number;
  /** Share of grip that moves to the other axle when braking or pulling away hard. Neutral 0. */
  transfer: number;
  /** Time (s) the pedal takes from nothing to full. */
  gasS: number;
  /** x the hardest cornering at speed; on some grounds x this as well. */
  cap: number;
  capOn: Partial<Record<Ground, number>>;
  /** x how much sand, mud and water hold the car back. */
  soft: number;
  /** Grip of this drive on a kind of ground, where it is not 1. */
  ground: Partial<Record<Ground, number>>;
}

/** What makes a car special, everything filled in. */
export interface Perk {
  name: string;
  text: string;
  armour: number;
  driftNitro: number;
  nitroTank: number;
  nitroPower: number;
  launch: number;
  launchBelow: number;
  offroad: number;
  draft: number;
  /** x grip on anything but asphalt. */
  loose: number;
  /** x how firmly the car holds its line there. */
  steady: number;
  /** x the time the nitro takes to build up. */
  nitroRise: number;
  /** Extra push at the start of a burn. */
  surge: number;
  /** Extra nitro from a long, clean slide. */
  flow: number;
}

export interface WheelSet {
  /** Tyre radius and width, radius of the wheel opening, lift of the body. */
  r: number;
  w: number;
  arch: number;
  lift: number;
  /** x the usual size of the rim inside the tyre. */
  rim: number;
}

export interface WheelDef {
  pos: { x: number; y: number; z: number };
  restLength: number;
  radius: number;
  front: boolean;
  /** Share of total engine force this wheel receives (0 for undriven wheels). */
  driveShare: number;
}

export interface CarDef {
  id: CarId;
  name: string;
  cfg: CarConfig;
  tune: DriveTune;
  perk: Perk;
  wheelSet: WheelSet;
  wheels: readonly [WheelDef, WheelDef, WheelDef, WheelDef]; // FL, FR, RL, RR always
}

/** The optional blocks of a car in CONFIG.cars. */
interface Extras {
  feel?: Partial<DriveTune>;
  wheels?: WheelSet;
}
const extras = (cfg: CarConfig): Extras => cfg as Extras;

export function tuneOfCar(cfg: CarConfig): DriveTune {
  return { ...CONFIG.drives[cfg.drive], ...CONFIG.feel, ...extras(cfg).feel };
}

function perkOf(cfg: CarConfig): Perk {
  return { loose: 1, steady: 1, nitroRise: 1, surge: 1, flow: 0, ...cfg.perk };
}

/** x the hardest cornering at speed on this ground: drivetrain and special ability. 1 for the first nine cars. */
export function capHold(def: Pick<CarDef, 'tune' | 'perk'>, ground: Ground): number {
  return def.tune.cap * (def.tune.capOn[ground] ?? 1) * (ground === 'tarmac' ? 1 : def.perk.loose);
}

/** x the grip of this car on a kind of ground: its drive, its special ability. 1 for the first nine cars. */
export function groundHold(def: Pick<CarDef, 'tune' | 'perk'>, ground: Ground): number {
  return (def.tune.ground[ground] ?? 1) * (ground === 'tarmac' ? 1 : def.perk.loose);
}

function buildWheels(cfg: CarConfig, tune: DriveTune, set: WheelSet): CarDef['wheels'] {
  const s = CONFIG.suspension;
  const front = tune.front;
  const fShare = front / 2;
  const rShare = (1 - front) / 2;
  // Softer springs sag more: a longer strut keeps every car at the same ride height.
  const rest = s.restLength + (-CONFIG.physics.gravity / (4 * s.stiffness)) * (1 / cfg.spring - 1) + set.lift;
  // Chassis local frame: +X forward, +Y up, +Z right (so left wheels have negative z).
  const mk = (x: number, z: number, front: boolean): WheelDef => ({
    pos: { x, y: 0, z },
    restLength: rest,
    radius: set.r,
    front,
    driveShare: front ? fShare : rShare,
  });
  return [
    mk(cfg.wheelX, -cfg.track, true),
    mk(cfg.wheelX, cfg.track, true),
    mk(-cfg.wheelX, -cfg.track, false),
    mk(-cfg.wheelX, cfg.track, false),
  ];
}

function makeDef(id: CarId, cfg: CarConfig): CarDef {
  const tune = tuneOfCar(cfg);
  const wheelSet = extras(cfg).wheels ?? CONFIG.wheels;
  return { id, name: cfg.name, cfg, tune, perk: perkOf(cfg), wheelSet, wheels: buildWheels(cfg, tune, wheelSet) };
}

const DEFS = new Map<CarId, CarDef>();
for (const id of ALL_CARS) DEFS.set(id, makeDef(id, CONFIG.cars[id]));

export function getCarDef(id: CarId): CarDef {
  const d = DEFS.get(id);
  if (!d) throw new Error(`Unknown car id: ${id}`);
  return d;
}

/** Where a car's wheels sit in its body (looks): hub at rest, opening, tyre. */
export interface WheelRoom {
  x: number;
  y: number;
  R: number;
  w: number;
  rim: number;
  /** The hub is never drawn above this (the tyre would cut the bodywork). */
  top: number;
}
export function wheelRoom(carId: CarId): WheelRoom {
  const { cfg, wheelSet: s } = getCarDef(carId);
  const M = CONFIG.carModel;
  return { x: cfg.wheelX, y: M.archY - s.lift, R: s.arch, w: s.w, rim: s.rim, top: M.wheelTopMaxY - s.lift };
}

/** Height of the chassis origin above the road at rest. */
export const rideHeight = (def: Pick<CarDef, 'wheelSet'>): number => CONFIG.challenge.rideHeightM + (def.wheelSet.r - CONFIG.wheels.r) + def.wheelSet.lift;

/** Does this car bring a drivetrain of its own to a grid? (The first nine leave that to the player's car.) */
export const ownDrive = (cfg: CarConfig): boolean => extras(cfg).feel !== undefined;

/** The numbers a car drives with. A rival (`setup.like`) has engine, weight, tyres and brakes of the player's car; its
 *  size and where its wheels stand are its own, and in the newer cars so is the drivetrain with its handling. */
export function defFor(setup: Pick<CarSetup, 'carId' | 'like'>): CarDef {
  const own = getCarDef(setup.carId);
  if (!setup.like) return own;
  const o = own.cfg;
  const his = getCarDef(setup.like.carId).cfg;
  const body = { name: o.name, dims: o.dims, wheelX: o.wheelX, track: o.track, comOffsetY: o.comOffsetY, comShiftX: o.comShiftX, wheels: own.wheelSet };
  const drive = ownDrive(o)
    ? { drive: o.drive, feel: extras(o).feel, layout: o.layout, steer: o.steer, spring: o.spring, damper: o.damper, lean: o.lean, gripFront: o.gripFront, gripRear: o.gripRear, driftMaxDeg: o.driftMaxDeg, driftAngle: o.driftAngle, rotation: o.rotation, throttleRearLoss: o.throttleRearLoss }
    : {};
  // The special ability of a newer car comes along too; tank, armour and the rest are the player's.
  const { loose, steady, nitroRise, surge, flow } = own.perk;
  const perk = ownDrive(o) ? { ...his.perk, loose, steady, nitroRise, surge, flow } : his.perk;
  return makeDef(own.id, { ...his, ...body, ...drive, perk } as CarConfig);
}

/** Upgrades as multipliers; for a rival the player's own, a touch above or below. */
export function mulFor(setup: Pick<CarSetup, 'upgrades' | 'chassisChoice' | 'like'>): UpgradeMul {
  const k = setup.like;
  if (!k) return upgradeMultipliers(setup.upgrades, setup.chassisChoice);
  const m = upgradeMultipliers(k.upgrades, k.chassisChoice);
  const t = k.tune;
  return {
    ...m,
    engine: m.engine * k.level * (t?.accel ?? 1),
    topSpeed: m.topSpeed * k.level * (t?.top ?? 1),
    grip: m.grip * k.level * (t?.handling ?? 1),
    brakes: m.brakes * k.level * (t?.brakes ?? 1),
    traction: m.traction * k.level * (t?.traction ?? 1),
  };
}

export function allCarDefs(): CarDef[] {
  return ALL_CARS.map(getCarDef);
}
