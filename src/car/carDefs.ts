// The 6 cars (CLAUDE.md section 8). All numbers come from CONFIG.cars. Invented names only.
import { CONFIG } from '../config';
import { ALL_CARS, type CarId, type CarSetup } from '../types';
import { upgradeMultipliers, type UpgradeMul } from './upgrades';

export type CarConfig = (typeof CONFIG.cars)[CarId];

export type Drive = 'FWD' | 'RWD' | 'AWD';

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
  wheels: readonly [WheelDef, WheelDef, WheelDef, WheelDef]; // FL, FR, RL, RR always
}

function buildWheels(cfg: CarConfig): CarDef['wheels'] {
  const s = CONFIG.suspension;
  const drive: Drive = cfg.drive;
  const front = drive === 'FWD' ? 1 : drive === 'AWD' ? CONFIG.drivetrain.awdFrontShare : 0;
  const fShare = front / 2;
  const rShare = (1 - front) / 2;
  // Softer springs sag more: a longer strut keeps every car at the same ride height.
  const rest = s.restLength + (-CONFIG.physics.gravity / (4 * s.stiffness)) * (1 / cfg.spring - 1);
  // Chassis local frame: +X forward, +Y up, +Z right (so left wheels have negative z).
  const mk = (x: number, z: number, front: boolean): WheelDef => ({
    pos: { x, y: 0, z },
    restLength: rest,
    radius: s.radius,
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

const DEFS = new Map<CarId, CarDef>();
for (const id of ALL_CARS) {
  const cfg = CONFIG.cars[id];
  DEFS.set(id, { id, name: cfg.name, cfg, wheels: buildWheels(cfg) });
}

export function getCarDef(id: CarId): CarDef {
  const d = DEFS.get(id);
  if (!d) throw new Error(`Unknown car id: ${id}`);
  return d;
}

/** The numbers a car drives with. A rival (`setup.like`) has engine, weight, tyres, brakes and drive of the
 *  player's car; only its size and where its wheels stand are its own. */
export function defFor(setup: Pick<CarSetup, 'carId' | 'like'>): CarDef {
  const own = getCarDef(setup.carId);
  if (!setup.like) return own;
  const o = own.cfg;
  const cfg = { ...getCarDef(setup.like.carId).cfg, name: o.name, dims: o.dims, wheelX: o.wheelX, track: o.track, comOffsetY: o.comOffsetY, comShiftX: o.comShiftX } as CarConfig;
  return { id: own.id, name: own.name, cfg, wheels: buildWheels(cfg) };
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
