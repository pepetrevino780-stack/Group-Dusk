// Default setups and looks (pure).
import type { CarId, CarLook, CarSetup } from '../types';
import { stockLevels } from './upgrades';

/** Each car's factory two-tone (invented liveries only). */
export const FACTORY_COLORS: Record<CarId, { primary: string; secondary: string }> = {
  comet: { primary: '#f2e6c9', secondary: '#e8604c' },
  vagn: { primary: '#2f6f73', secondary: '#f2e6c9' },
  lucciola: { primary: '#ffb04a', secondary: '#2b1055' },
  mule: { primary: '#d9792b', secondary: '#fff4e0' },
  ferro: { primary: '#c8344a', secondary: '#f2e6c9' },
  blitz: { primary: '#1f3a6b', secondary: '#ffd27a' },
  zero: { primary: '#f7f3ea', secondary: '#3aa7a3' },
  kaze: { primary: '#2a2438', secondary: '#ff6f91' },
};

export function defaultLook(carId: CarId): CarLook {
  const c = FACTORY_COLORS[carId];
  return {
    primary: c.primary,
    secondary: c.secondary,
    finish: 'gloss',
    rimId: 'rim-classic',
    rimColor: '#d9d9d9',
    rimScale: 1,
    tint: 1,
    decalIds: [],
    raceNumber: 7,
    liveryId: null,
  };
}

export function defaultSetup(carId: CarId): CarSetup {
  return { carId, upgrades: stockLevels(), chassisChoice: 'armour', tyre: 'gravel', look: defaultLook(carId) };
}
