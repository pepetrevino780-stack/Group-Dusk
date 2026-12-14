// The 6 cars (CLAUDE.md section 8). All numbers come from CONFIG.cars. Invented names only.
import { CONFIG } from '../config';
import { CAR_IDS, type CarId } from '../types';

export type CarConfig = (typeof CONFIG.cars)[CarId];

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
  const awd = cfg.drive === 'AWD';
  const fShare = awd ? CONFIG.drivetrain.awdFrontShare / 2 : 0;
  const rShare = awd ? (1 - CONFIG.drivetrain.awdFrontShare) / 2 : 0.5;
  // Chassis local frame: +X forward, +Y up, +Z right (so left wheels have negative z).
  const mk = (x: number, z: number, front: boolean): WheelDef => ({
    pos: { x, y: 0, z },
    restLength: s.restLength,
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
for (const id of CAR_IDS) {
  const cfg = CONFIG.cars[id];
  DEFS.set(id, { id, name: cfg.name, cfg, wheels: buildWheels(cfg) });
}

export function getCarDef(id: CarId): CarDef {
  const d = DEFS.get(id);
  if (!d) throw new Error(`Unknown car id: ${id}`);
  return d;
}

export function allCarDefs(): CarDef[] {
  return CAR_IDS.map(getCarDef);
}

export function carUnlocked(id: CarId, goldMedals: number): boolean {
  return goldMedals >= CONFIG.cars[id].unlockGolds;
}
