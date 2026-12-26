// The 6 cars (CLAUDE.md section 8). All numbers come from CONFIG.cars. Invented names only.
import { CONFIG } from '../config';
import { CAR_IDS, type CarId } from '../types';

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
