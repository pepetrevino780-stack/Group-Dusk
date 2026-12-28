// Upgrade math (pure: no Three.js / DOM). CLAUDE.md section 13.4.
import { CONFIG } from '../config';
import type { ChassisChoice, PartId, UpgradeLevels } from '../types';

export interface UpgradeMul {
  engine: number; // engine force
  topSpeed: number;
  suspension: number; // stiffness + damping
  grip: number;
  brakes: number;
  armour: number; // damage divisor
  mass: number;
  /** Share of the engine the driven wheels can put down (rivals only; 1 for the player). */
  traction: number;
}

export function clampLevel(l: number): number {
  if (!Number.isFinite(l)) return 0;
  return Math.max(0, Math.min(CONFIG.upgrades.maxLevel, Math.floor(l)));
}

export function stockLevels(): UpgradeLevels {
  return { engine: 0, turbo: 0, suspension: 0, tyres: 0, brakes: 0, chassis: 0 };
}

/**
 * Part -> stat mapping: engine = engine force, turbo = top speed, suspension = stiffness/damping,
 * tyres = grip, brakes = brake force, chassis = armour OR mass (by chassisChoice).
 */
export function upgradeMultipliers(levels: UpgradeLevels, chassis: ChassisChoice): UpgradeMul {
  const u = CONFIG.upgrades;
  const L = (p: PartId): number => clampLevel(levels[p]);
  return {
    engine: 1 + u.engineForcePerL * L('engine'),
    topSpeed: 1 + u.topSpeedPerL * L('turbo'),
    suspension: 1 + u.suspensionPerL * L('suspension'),
    grip: 1 + u.gripPerL * L('tyres'),
    brakes: 1 + u.brakesPerL * L('brakes'),
    armour: chassis === 'armour' ? 1 + u.armourPerL * L('chassis') : 1,
    mass: chassis === 'light' ? 1 + u.massPerL * L('chassis') : 1,
    traction: 1,
  };
}
