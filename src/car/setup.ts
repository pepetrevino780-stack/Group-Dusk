// Default setups and looks (pure).
import { SECRET_CAR, type CarId, type CarLook, type CarSetup } from '../types';
import { stockLevels } from './upgrades';

/** Each car's factory two-tone (invented liveries only). */
export const FACTORY_COLORS: Record<CarId, { primary: string; secondary: string }> = {
  comet: { primary: '#f2e6c9', secondary: '#e8604c' },
  vagn: { primary: '#2f6f73', secondary: '#f2e6c9' },
  lucciola: { primary: '#ffb04a', secondary: '#2b1055' },
  mule: { primary: '#d9792b', secondary: '#fff4e0' },
  spectra: { primary: '#6a3fb5', secondary: '#ff8fb0' },
  ferro: { primary: '#c8344a', secondary: '#f2e6c9' },
  titan: { primary: '#d8b98a', secondary: '#1f7a78' },
  blitz: { primary: '#1f3a6b', secondary: '#ffd27a' },
  sturm: { primary: '#2f6fd6', secondary: '#ff8a3a' },
  zero: { primary: '#f7f3ea', secondary: '#3aa7a3' },
  tempest: { primary: '#eef4f6', secondary: '#18a5a0' },
  kaze: { primary: '#2a2438', secondary: '#ff6f91' },
  leggenda: { primary: '#f7f3ea', secondary: '#e8604c' },
};

const FACTORY_RIMS: Record<CarId, string> = { comet: '#f4f2ee', vagn: '#d9d9d9', lucciola: '#d9d9d9', mule: '#f4f2ee', spectra: '#fff0dc', ferro: '#c9a24a', titan: '#2c2a33', blitz: '#f4f2ee', sturm: '#f7f3ea', zero: '#f4f2ee', tempest: '#e9edf2', kaze: '#c9a24a', leggenda: '#f7f3ea' };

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
