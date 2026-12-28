// Default setups and looks (pure).
import { SECRET_CAR, type CarId, type CarLook, type CarSetup } from '../types';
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
  leggenda: { primary: '#f7f3ea', secondary: '#e8604c' },
};

const FACTORY_RIMS: Record<CarId, string> = { comet: '#f4f2ee', vagn: '#d9d9d9', lucciola: '#d9d9d9', mule: '#f4f2ee', ferro: '#c9a24a', blitz: '#f4f2ee', zero: '#f4f2ee', kaze: '#c9a24a', leggenda: '#f7f3ea' };

export function defaultLook(carId: CarId): CarLook {
  const c = FACTORY_COLORS[carId];
  return {
    primary: c.primary,
    secondary: c.secondary,
    finish: 'gloss',
    rimId: carId === SECRET_CAR ? 'rim-legend' : 'rim-classic',
    rimColor: FACTORY_RIMS[carId],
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
