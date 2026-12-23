// Car part layout shared by the model builder (node pivots) and the damage system (part
// bodies, hinges). Pure data + math: no three.js, no DOM, headless-safe.
import { CONFIG } from '../config';
import type { CarId, DamagePart } from '../types';
import { getCarDef } from './carDefs';

export type LampStyle = 'rect' | 'round' | 'quad' | 'slim';
export type Trait = 'rack' | 'louvres' | 'snorkel' | 'bullbar' | 'bed' | 'vents' | 'grille' | 'splitter' | 'spare'
  | 'aero' | 'skirtColour' | 'skirtBlade' | 'diffuser' | 'flaps' | 'ducts' | 'lightBar' | 'roofScoop';

/** Shape parameters per car (silhouette only; physics dims come from CONFIG.cars). */
export interface Silhouette {
  cabinFront: number; // x of windscreen base
  cabinRear: number; // x of rear window base
  wsRun: number; // windscreen slope run
  rearRun: number; // rear window slope run (negative = hatch overhang)
  roof: number; // roof height (chassis space)
  noseDrop: number; // how much the nose slopes down
  tailUp: number;
  wing: 0 | 1 | 2 | 3; // none / lip / big wing / two decks
  flares: 'round' | 'box' | 'rolled' | 'blister' | 'wide'; // stock round / stock box, then the three kits
  lamps: LampStyle;
  lightPod: 0 | 2 | 4; // extra round lamps on the nose
  scoop: boolean;
  traits: readonly Trait[];
}

// Eight original shapes in the style of the reference pack: chunky 80s boxes, round lamps, wings.
export const SIL: Record<CarId, Silhouette> = {
  comet: { cabinFront: 0.35, cabinRear: -1.55, wsRun: 0.5, rearRun: 0.42, roof: 0.72, noseDrop: 0.08, tailUp: 0, wing: 0, flares: 'round', lamps: 'round', lightPod: 0, scoop: false, traits: ['grille'] },
  vagn: { cabinFront: 0.4, cabinRear: -1.92, wsRun: 0.45, rearRun: 0.12, roof: 0.76, noseDrop: 0.05, tailUp: 0, wing: 0, flares: 'round', lamps: 'rect', lightPod: 4, scoop: false, traits: ['rack', 'grille', 'spare'] },
  lucciola: { cabinFront: 0.72, cabinRear: -0.75, wsRun: 0.68, rearRun: 0.22, roof: 0.6, noseDrop: 0.15, tailUp: 0.03, wing: 1, flares: 'box', lamps: 'slim', lightPod: 0, scoop: false, traits: ['louvres', 'vents'] },
  mule: { cabinFront: 0.55, cabinRear: -0.62, wsRun: 0.4, rearRun: 0.1, roof: 0.86, noseDrop: 0.03, tailUp: 0, wing: 0, flares: 'box', lamps: 'round', lightPod: 4, scoop: true, traits: ['bed', 'snorkel', 'bullbar', 'grille', 'spare'] },
  ferro: { cabinFront: 0.75, cabinRear: -0.7, wsRun: 0.75, rearRun: 0.4, roof: 0.6, noseDrop: 0.17, tailUp: 0.05, wing: 2, flares: 'round', lamps: 'slim', lightPod: 4, scoop: false, traits: ['louvres', 'vents', 'splitter'] },
  blitz: { cabinFront: 0.4, cabinRear: -1.2, wsRun: 0.5, rearRun: 0.45, roof: 0.72, noseDrop: 0.08, tailUp: 0.04, wing: 2, flares: 'box', lamps: 'quad', lightPod: 2, scoop: true, traits: ['vents', 'grille', 'splitter'] },
  zero: { cabinFront: 0.62, cabinRear: -1.45, wsRun: 0.62, rearRun: 0.28, roof: 0.7, noseDrop: 0.13, tailUp: 0, wing: 2, flares: 'box', lamps: 'rect', lightPod: 0, scoop: false, traits: ['vents', 'louvres', 'splitter'] },
  kaze: { cabinFront: 0.45, cabinRear: -1.15, wsRun: 0.55, rearRun: 0.35, roof: 0.74, noseDrop: 0.1, tailUp: 0.06, wing: 2, flares: 'round', lamps: 'quad', lightPod: 4, scoop: true, traits: ['vents', 'splitter', 'snorkel'] },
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
  const yBelt = m.beltline;
  const hoodLen = Math.max(0.3, xf - m.noseLen - sil.cabinFront);
  const doorLen = Math.min(1.1, sil.cabinFront - sil.cabinRear - 0.1);
  const doorH = yBelt - (yb + 0.12);
  const doorPivot = (side: number): V3 => ({ x: sil.cabinFront - 0.05, y: yb + 0.12, z: side * (W / 2 + 0.006) });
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
