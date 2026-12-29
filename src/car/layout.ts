// Car part layout shared by the model builder (node pivots) and the damage system (part
// bodies, hinges). Pure data + math: no three.js, no DOM, headless-safe.
import { CONFIG } from '../config';
import type { CarId, DamagePart } from '../types';
import { BODY } from './bodySpec';
import { getCarDef } from './carDefs';

export type Trait = 'rack' | 'louvres' | 'snorkel' | 'bullbar' | 'bed' | 'vents' | 'splitter' | 'spare'
  | 'aero' | 'gills' | 'skirtColour' | 'skirtBlade' | 'diffuser' | 'flaps' | 'ducts' | 'lightBar' | 'roofScoop' | 'roofPod' | 'armour';

/** What the kit slots can change (looks only; physics dims come from CONFIG.cars). */
export interface Silhouette {
  cabinFront: number; // x of windscreen base
  wing: 0 | 1 | 2 | 3; // none / lip / big wing / two decks
  flares: 'stock' | 'rolled' | 'blister' | 'wide'; // the car's own, then the three kits
  lightPod: 0 | 2 | 4; // extra round lamps on the nose
  scoop: boolean;
  traits: readonly Trait[];
  /** A rear wing of its own shape (gone with any wing from the kit). */
  ownWing?: 'tower' | 'swan' | 'hoop';
  /** Its four lamps are built in: a row before the grille, or a housing on the hood. */
  pod?: 'panel' | 'nacelle';
}

// What each car carries (its body shape is in bodySpec.ts).
export const SIL: Record<CarId, Silhouette> = {
  comet: { cabinFront: 0.8, wing: 1, flares: 'stock', lightPod: 0, scoop: false, traits: ['ducts'] },
  vagn: { cabinFront: 0.76, wing: 0, flares: 'stock', lightPod: 4, scoop: false, traits: ['rack', 'spare'] },
  lucciola: { cabinFront: 0.7, wing: 1, flares: 'stock', lightPod: 0, scoop: false, traits: ['louvres', 'flaps'] },
  mule: { cabinFront: 0.74, wing: 0, flares: 'stock', lightPod: 4, scoop: true, traits: ['bed', 'snorkel', 'bullbar', 'spare'] },
  spectra: { cabinFront: 0.92, wing: 2, ownWing: 'hoop', flares: 'stock', lightPod: 4, pod: 'nacelle', scoop: false, traits: ['louvres', 'vents'] },
  ferro: { cabinFront: 0.98, wing: 0, flares: 'stock', lightPod: 0, scoop: false, traits: ['louvres', 'vents', 'splitter', 'lightBar'] },
  titan: { cabinFront: 0.86, wing: 0, flares: 'stock', lightPod: 0, scoop: false, traits: ['bed', 'bullbar', 'spare', 'flaps', 'roofPod', 'armour'] },
  blitz: { cabinFront: 0.72, wing: 2, flares: 'stock', lightPod: 4, scoop: false, traits: ['vents'] },
  sturm: { cabinFront: 0.62, wing: 2, ownWing: 'tower', flares: 'stock', lightPod: 4, pod: 'panel', scoop: false, traits: ['gills', 'skirtColour', 'flaps'] },
  zero: { cabinFront: 0.85, wing: 2, flares: 'stock', lightPod: 0, scoop: false, traits: ['vents', 'splitter', 'roofScoop'] },
  tempest: { cabinFront: 0.84, wing: 2, ownWing: 'swan', flares: 'stock', lightPod: 4, pod: 'nacelle', scoop: true, traits: ['flaps', 'skirtColour'] },
  kaze: { cabinFront: 0.78, wing: 2, flares: 'stock', lightPod: 0, scoop: true, traits: ['flaps', 'ducts'] },
  leggenda: { cabinFront: 0.9, wing: 2, flares: 'stock', lightPod: 4, scoop: false, traits: ['louvres', 'vents', 'ducts', 'diffuser'] },
};

export interface V3 {
  x: number;
  y: number;
  z: number;
}

/**
 * Where each detachable part sits (chassis space) and its box in part space. The visual node's
 * pivot IS the part body's origin, so physics and mesh share one transform. Used by the model
 * builder (node positions) and by damage.ts (part bodies + hinges), headless-safe.
 */
export interface PartLayout {
  /** Node pivot / part body origin, chassis space. */
  pivot: V3;
  /** Collider centre and half extents, part space (relative to pivot). */
  center: V3;
  half: V3;
}

export interface CarLayout {
  parts: Record<DamagePart, PartLayout>;
  /** Engine bay (smoke source), chassis space. */
  engine: V3;
  width: number;
  /** Hood panel length (from the windscreen hinge forward). */
  hoodLen: number;
  doorLen: number;
  doorH: number;
}

export function carLayout(carId: CarId): CarLayout {
  const def = getCarDef(carId);
  const c = def.cfg;
  const m = CONFIG.carModel;
  const sil = SIL[carId];
  const W = c.dims.hz * 2;
  const xf = c.dims.hx;
  const xr = -c.dims.hx;
  const yb = m.bodyBottom;
  const spec = BODY[carId];
  const yBelt = spec.belt;
  const hoodLen = Math.max(0.3, xf - spec.noseCut - sil.cabinFront);
  const doorLen = Math.min(1.12, sil.cabinFront - 0.1 - (spec.back[0]?.[1] ?? -1.5));
  const doorH = yBelt - (yb + 0.12);
  const doorPivot = (side: number): V3 => ({ x: sil.cabinFront - 0.05, y: yb + 0.12, z: side * (W / 2 + 0.03) });
  const door = (side: number): PartLayout => ({
    pivot: doorPivot(side),
    center: { x: -doorLen / 2, y: doorH / 2, z: -side * 0.03 },
    half: { x: doorLen / 2, y: doorH / 2, z: 0.03 },
  });
  // Bumper colliders sit just inside the chassis box so a part spawned against a wall does not
  // start inside it.
  const bumperHalf = { x: 0.07, y: 0.09, z: W / 2 };
  return {
    parts: {
      hood: {
        pivot: { x: sil.cabinFront, y: yBelt, z: 0 },
        center: { x: hoodLen / 2, y: 0, z: 0 },
        half: { x: hoodLen / 2, y: 0.03, z: W * 0.45 },
      },
      doorL: door(-1),
      doorR: door(1),
      bumperF: { pivot: { x: xf, y: yb + 0.12, z: 0 }, center: { x: -0.08, y: 0, z: 0 }, half: bumperHalf },
      bumperR: { pivot: { x: xr, y: yb + 0.12, z: 0 }, center: { x: 0.08, y: 0, z: 0 }, half: bumperHalf },
    },
    engine: c.layout === 'MR' ? { x: xr * 0.55, y: yBelt, z: 0 } : { x: xf * 0.6, y: yBelt, z: 0 },
    width: W,
    hoodLen,
    doorLen,
    doorH,
  };
}
