// The thirteen bodies, as data: profile, plan, flank section, cabin, faces and arches. All original
// shapes in the style of 80s / 90s rally cars. Chassis space, metres: nose +X, floor y = -0.42,
// ground y = -0.63, wheels at x = +-1.3. No three.js, no DOM, headless-safe.
import type { CarId } from '../types';

export type Pt = readonly [number, number];
export type LampKind = 'quad' | 'rect' | 'pods' | 'blade' | 'sleek' | 'stack' | 'works' | 'squares' | 'broad' | 'slit' | 'raid';
export type TailKind = 'blocks' | 'tower' | 'bar' | 'wrap' | 'rounds' | 'pickup' | 'ladder' | 'twin' | 'cut' | 'posts';
export type BumperKind = 'beam' | 'chin' | 'mould' | 'slim' | 'works' | 'own';

export interface BodySpec {
  belt: number;
  /** Top edge of the flank, tail to nose. */
  deck: readonly Pt[];
  /** Rounding of the profile's corners, m. */
  soft: number;
  /** Half width, tail to nose. */
  plan: readonly Pt[];
  /** Corner radius seen from above: tail, nose. */
  corner: Pt;
  /** Flank: height -> offset from the half width (folds are sharp). */
  section: readonly Pt[];
  shoulder: number;
  crown: number;
  /** Wings stand this far above the hood at the nose. */
  dip: number;
  /** Hood half width as a share of the body. */
  hoodHalf: number;
  /** Hood shut line this far behind the nose. */
  noseCut: number;
  /** Lean of the front / rear face: metres back per metre up. */
  rake: Pt;
  /** Bow of the front / rear face (centre ahead of the corners). */
  bow: Pt;
  roof: readonly Pt[]; // roof line, front to rear
  /** Rear edge of the cabin: share of the height -> x. */
  back: readonly Pt[];
  zBelt: number;
  zRoof: number;
  /** The cabin narrows this much toward the rear. */
  tuck: number;
  /** Side window posts: [x at the belt, x at the roof, width]. */
  posts: ReadonlyArray<readonly [number, number, number]>;
  pillarA: number;
  pillarC: number;
  rearGlass: Pt; // share of the height
  /** Second pair of doors (shut lines only). */
  doors4: boolean;
  arch: { out: number; w: number; n: number; flat: number; h: number };
  lamps: LampKind;
  tail: TailKind;
  bumper: BumperKind;
  /** Colour split / strips: black lower cladding height above the floor. */
  cladding: number;
}

const FLAT: readonly Pt[] = [[-0.42, -0.045], [-0.34, -0.012], [-0.2, 0], [-0.075, 0.006], [-0.055, -0.006], [0.09, 0.0], [0.105, -0.016], [0.24, -0.03]];
const ROUND: readonly Pt[] = [[-0.42, -0.09], [-0.36, -0.045], [-0.27, -0.012], [-0.15, 0.004], [-0.03, 0.006], [0.08, -0.006], [0.16, -0.026], [0.24, -0.05]];

export const BODY: Record<CarId, BodySpec> = {
  // Upright five-door hatchback: straight folds, four round lamps in a black band.
  comet: {
    belt: 0.24, deck: [[-1.95, 0.2], [-1.84, 0.235], [0.8, 0.24], [1.45, 0.185], [1.86, 0.125], [1.95, 0.085]], soft: 0.035,
    plan: [[-1.95, 0.8], [-1.3, 0.83], [1.2, 0.83], [1.95, 0.775]], corner: [0.09, 0.1], section: FLAT, shoulder: 0.035, crown: 0.03, dip: 0, hoodHalf: 0.86, noseCut: 0.1, rake: [0.12, 0.1], bow: [0.035, 0.05],
    roof: [[0.2, 0.7], [-0.4, 0.73], [-1.5, 0.695]], back: [[0, -1.86], [0.5, -1.74], [1, -1.5]], zBelt: 0.755, zRoof: 0.6, tuck: 0.03,
    posts: [[-0.4, -0.42, 0.075], [-1.16, -1.12, 0.05]], pillarA: 0.06, pillarC: 0.2, rearGlass: [0.1, 0.9], doors4: true,
    arch: { out: 0.035, w: 0.1, n: 3, flat: 0.55, h: 0 }, lamps: 'quad', tail: 'blocks', bumper: 'beam', cladding: 0.07,
  },
  // Long square estate.
  vagn: {
    belt: 0.24, deck: [[-2.05, 0.2], [-1.99, 0.24], [0.76, 0.24], [1.6, 0.205], [1.98, 0.175], [2.05, 0.14]], soft: 0.025,
    plan: [[-2.05, 0.81], [-1.4, 0.835], [1.4, 0.835], [2.05, 0.8]], corner: [0.06, 0.07], section: FLAT, shoulder: 0.03, crown: 0.022, dip: 0, hoodHalf: 0.87, noseCut: 0.08, rake: [0.06, 0.05], bow: [0.02, 0.03],
    roof: [[0.22, 0.735], [-0.6, 0.77], [-1.8, 0.745]], back: [[0, -2.0], [1, -1.82]], zBelt: 0.765, zRoof: 0.63, tuck: 0.015,
    posts: [[-0.42, -0.44, 0.075], [-1.2, -1.2, 0.07]], pillarA: 0.06, pillarC: 0.09, rearGlass: [0.06, 0.9], doors4: true,
    arch: { out: 0.03, w: 0.075, n: 2.4, flat: 0.5, h: 0 }, lamps: 'rect', tail: 'tower', bumper: 'beam', cladding: 0.1,
  },
  // Lifted sixties coupe: round lamps on tall wings, sloping back, wide hips.
  lucciola: {
    belt: 0.21, deck: [[-1.8, -0.1], [-1.72, 0.02], [-1.45, 0.14], [-1.05, 0.21], [0.7, 0.215], [1.25, 0.2], [1.55, 0.155], [1.74, 0.07], [1.8, -0.06]], soft: 0.13,
    plan: [[-1.8, 0.66], [-1.6, 0.76], [-1.2, 0.855], [-0.6, 0.83], [0.4, 0.8], [1.2, 0.81], [1.6, 0.76], [1.8, 0.68]], corner: [0.2, 0.18], section: ROUND, shoulder: 0.11, crown: 0.035, dip: 0.075, hoodHalf: 0.6, noseCut: 0.12, rake: [0.1, 0.1], bow: [0.1, 0.09],
    roof: [[0.22, 0.635], [-0.15, 0.665], [-0.62, 0.62]], back: [[0, -1.34], [0.3, -1.16], [0.65, -0.92], [1, -0.62]], zBelt: 0.7, zRoof: 0.53, tuck: 0.12,
    posts: [[-0.4, -0.34, 0.05]], pillarA: 0.055, pillarC: 0.16, rearGlass: [0.34, 0.92], doors4: false,
    arch: { out: 0.035, w: 0.15, n: 2, flat: 0.12, h: 0 }, lamps: 'pods', tail: 'rounds', bumper: 'slim', cladding: 0,
  },
  // Square pickup.
  mule: {
    belt: 0.3, deck: [[-2.05, 0.28], [-1.99, 0.3], [0.74, 0.3], [1.5, 0.275], [1.98, 0.245], [2.05, 0.21]], soft: 0.03,
    plan: [[-2.05, 0.83], [-1.4, 0.845], [1.4, 0.845], [2.05, 0.82]], corner: [0.05, 0.08], section: [[-0.42, -0.05], [-0.33, -0.012], [-0.1, 0], [0.09, 0.002], [0.11, -0.02], [0.17, -0.02], [0.185, -0.002], [0.3, -0.02]], shoulder: 0.035, crown: 0.028, dip: 0, hoodHalf: 0.86, noseCut: 0.08, rake: [0, 0.03], bow: [0.01, 0.03],
    roof: [[0.3, 0.83], [-0.1, 0.85], [-0.5, 0.835]], back: [[0, -0.64], [1, -0.54]], zBelt: 0.76, zRoof: 0.63, tuck: 0.01,
    posts: [[0.42, 0.24, 0.035]], pillarA: 0.055, pillarC: 0.09, rearGlass: [0.16, 0.86], doors4: false,
    arch: { out: 0.045, w: 0.11, n: 4, flat: 0.65, h: 0 }, lamps: 'stack', tail: 'pickup', bumper: 'beam', cladding: 0.09,
  },
  // Short, low wedge: a visor of glass over the front axle, hips far wider than the nose, tail cut off high.
  spectra: {
    belt: 0.2, deck: [[-1.82, 0.27], [-1.74, 0.305], [-1.1, 0.29], [-0.5, 0.2], [0.55, 0.165], [0.95, 0.175], [1.2, 0.165], [1.5, 0.055], [1.82, -0.1]], soft: 0.05,
    plan: [[-1.82, 0.83], [-1.12, 0.9], [-0.45, 0.82], [0.35, 0.77], [1.12, 0.815], [1.6, 0.76], [1.82, 0.67]], corner: [0.07, 0.14],
    section: [[-0.42, -0.1], [-0.34, -0.035], [-0.2, 0.004], [-0.06, 0.012], [-0.04, -0.012], [0.1, -0.016], [0.2, -0.04], [0.3, -0.075]], shoulder: 0.05, crown: 0.03, dip: 0.045, hoodHalf: 0.62, noseCut: 0.1, rake: [-0.1, 0.34], bow: [0.02, 0.13],
    roof: [[0.02, 0.505], [-0.14, 0.52], [-0.4, 0.505]], back: [[0, -1.24], [0.35, -0.98], [0.7, -0.68], [1, -0.44]], zBelt: 0.7, zRoof: 0.46, tuck: 0.05,
    posts: [[-0.28, -0.22, 0.05]], pillarA: 0.045, pillarC: 0.3, rearGlass: [0.32, 0.92], doors4: false,
    arch: { out: 0.05, w: 0.15, n: 2.2, flat: 0.3, h: 0.015 }, lamps: 'slit', tail: 'cut', bumper: 'own', cladding: 0.06,
  },
  // Low wedge, engine behind the seats, raised for gravel.
  ferro: {
    belt: 0.19, deck: [[-1.95, 0.17], [-1.86, 0.215], [-1.2, 0.225], [-0.4, 0.17], [0.7, 0.16], [1.0, 0.185], [1.32, 0.18], [1.62, 0.075], [1.95, -0.1]], soft: 0.06,
    plan: [[-1.95, 0.8], [-1.3, 0.865], [-0.55, 0.835], [0.3, 0.79], [1.2, 0.84], [1.7, 0.79], [1.95, 0.68]], corner: [0.1, 0.12],
    section: [[-0.42, -0.1], [-0.34, -0.03], [-0.22, 0.01], [-0.205, -0.004], [-0.06, 0.0], [0.05, 0.012], [0.065, -0.004], [0.22, -0.06]], shoulder: 0.04, crown: 0.03, dip: 0.05, hoodHalf: 0.66, noseCut: 0.1, rake: [-0.12, 0.35], bow: [0.05, 0.12],
    roof: [[0.08, 0.5], [-0.15, 0.52], [-0.52, 0.505]], back: [[0, -1.6], [0.35, -1.25], [0.7, -0.88], [1, -0.55]], zBelt: 0.72, zRoof: 0.48, tuck: 0.14,
    posts: [[-0.34, -0.3, 0.05]], pillarA: 0.05, pillarC: 0.22, rearGlass: [0.3, 0.94], doors4: false,
    arch: { out: 0.05, w: 0.12, n: 2.8, flat: 0.5, h: 0 }, lamps: 'blade', tail: 'bar', bumper: 'mould', cladding: 0.09,
  },
  // Rally-raid pickup: tall flanks, short overhangs, cab far forward, big round openings for big tyres.
  titan: {
    belt: 0.42, deck: [[-2.14, 0.42], [-2.06, 0.445], [0.86, 0.43], [1.5, 0.395], [1.98, 0.32], [2.14, 0.25]], soft: 0.045,
    plan: [[-2.14, 0.8], [-1.5, 0.855], [1.4, 0.85], [1.9, 0.82], [2.14, 0.76]], corner: [0.08, 0.14],
    section: [[-0.42, -0.06], [-0.32, -0.015], [-0.1, 0], [0.06, 0.006], [0.085, -0.014], [0.2, -0.012], [0.3, 0.002], [0.43, -0.02]], shoulder: 0.05, crown: 0.035, dip: 0, hoodHalf: 0.82, noseCut: 0.1, rake: [0.02, 0.12], bow: [0.02, 0.07],
    roof: [[0.36, 0.99], [-0.05, 1.01], [-0.5, 0.99]], back: [[0, -0.66], [1, -0.54]], zBelt: 0.775, zRoof: 0.64, tuck: 0.01,
    posts: [[0.0, -0.04, 0.05]], pillarA: 0.055, pillarC: 0.09, rearGlass: [0.16, 0.86], doors4: false,
    arch: { out: 0.05, w: 0.15, n: 3, flat: 0.6, h: 0 }, lamps: 'raid', tail: 'posts', bumper: 'own', cladding: 0.14,
  },
  // Short coupe with boxed arches, deep chin and a rack of lamps.
  blitz: {
    belt: 0.24, deck: [[-2.0, 0.19], [-1.9, 0.235], [-1.3, 0.245], [0.72, 0.24], [1.4, 0.195], [1.9, 0.135], [2.0, 0.09]], soft: 0.03,
    plan: [[-2.0, 0.82], [-1.4, 0.85], [1.3, 0.85], [2.0, 0.8]], corner: [0.07, 0.08], section: FLAT, shoulder: 0.035, crown: 0.026, dip: 0, hoodHalf: 0.84, noseCut: 0.09, rake: [0.1, 0.08], bow: [0.03, 0.04],
    roof: [[0.2, 0.68], [-0.25, 0.705], [-0.78, 0.68]], back: [[0, -1.4], [0.55, -1.12], [1, -0.76]], zBelt: 0.765, zRoof: 0.61, tuck: 0.05,
    posts: [[-0.42, -0.34, 0.07]], pillarA: 0.06, pillarC: 0.13, rearGlass: [0.08, 0.92], doors4: false,
    arch: { out: 0.055, w: 0.17, n: 7, flat: 0.82, h: 0.02 }, lamps: 'rect', tail: 'blocks', bumper: 'chin', cladding: 0.06,
  },
  // Square-shouldered works coupe: long nose, upright cabin, arches like boxes, a tail built to carry its wing.
  sturm: {
    belt: 0.25, deck: [[-1.96, 0.225], [-1.88, 0.27], [-1.2, 0.275], [0.62, 0.255], [1.35, 0.225], [1.86, 0.185], [1.96, 0.14]], soft: 0.025,
    plan: [[-1.96, 0.84], [-1.4, 0.855], [1.35, 0.85], [1.96, 0.82]], corner: [0.05, 0.06], section: FLAT, shoulder: 0.03, crown: 0.022, dip: 0, hoodHalf: 0.85, noseCut: 0.08, rake: [0.04, 0.03], bow: [0.02, 0.025],
    roof: [[0.12, 0.7], [-0.3, 0.72], [-0.86, 0.695]], back: [[0, -1.36], [0.5, -1.16], [1, -0.84]], zBelt: 0.77, zRoof: 0.625, tuck: 0.03,
    posts: [[-0.5, -0.44, 0.09]], pillarA: 0.065, pillarC: 0.2, rearGlass: [0.1, 0.9], doors4: false,
    arch: { out: 0.075, w: 0.2, n: 9, flat: 0.86, h: 0.03 }, lamps: 'squares', tail: 'ladder', bumper: 'own', cladding: 0.05,
  },
  // Tiny mid-engined hatch: cab forward, side pods, blistered tail.
  zero: {
    belt: 0.22, deck: [[-1.9, 0.18], [-1.8, 0.225], [0.85, 0.22], [1.3, 0.19], [1.65, 0.11], [1.9, 0.0]], soft: 0.055,
    plan: [[-1.9, 0.82], [-1.2, 0.86], [-0.5, 0.84], [0.6, 0.8], [1.3, 0.825], [1.9, 0.735]], corner: [0.12, 0.13], section: FLAT, shoulder: 0.05, crown: 0.03, dip: 0, hoodHalf: 0.8, noseCut: 0.12, rake: [0.16, 0.22], bow: [0.05, 0.08],
    roof: [[0.2, 0.665], [-0.3, 0.69], [-1.12, 0.64]], back: [[0, -1.78], [0.5, -1.55], [1, -1.12]], zBelt: 0.745, zRoof: 0.57, tuck: 0.05,
    posts: [[-0.36, -0.3, 0.08]], pillarA: 0.055, pillarC: 0.3, rearGlass: [0.12, 0.9], doors4: false,
    arch: { out: 0.05, w: 0.14, n: 4.5, flat: 0.7, h: 0 }, lamps: 'rect', tail: 'rounds', bumper: 'mould', cladding: 0.05,
  },
  // Nineties turbo saloon, the sharp one: crisp shoulders, broad lamps, blistered arches over four doors.
  tempest: {
    belt: 0.25, deck: [[-2.08, 0.2], [-2.0, 0.262], [-1.3, 0.275], [0.84, 0.25], [1.4, 0.215], [1.82, 0.15], [2.08, 0.06]], soft: 0.045,
    plan: [[-2.08, 0.79], [-1.75, 0.835], [-1.2, 0.845], [1.2, 0.84], [1.8, 0.815], [2.08, 0.74]], corner: [0.1, 0.12],
    section: [[-0.42, -0.06], [-0.35, -0.02], [-0.22, 0.004], [-0.06, 0.008], [-0.045, -0.006], [0.08, 0.002], [0.13, 0.01], [0.15, -0.008], [0.26, -0.03]], shoulder: 0.045, crown: 0.03, dip: 0, hoodHalf: 0.82, noseCut: 0.14, rake: [0.08, 0.14], bow: [0.05, 0.09],
    roof: [[0.2, 0.7], [-0.25, 0.73], [-1.0, 0.7]], back: [[0, -1.5], [0.5, -1.32], [1, -0.98]], zBelt: 0.765, zRoof: 0.6, tuck: 0.05,
    posts: [[-0.32, -0.28, 0.075], [-1.08, -0.98, 0.05]], pillarA: 0.055, pillarC: 0.12, rearGlass: [0.05, 0.93], doors4: true,
    arch: { out: 0.055, w: 0.15, n: 3.4, flat: 0.62, h: 0.01 }, lamps: 'broad', tail: 'twin', bumper: 'own', cladding: 0,
  },
  // Nineties four-door saloon: smooth nose, big scoop, tall wing.
  kaze: {
    belt: 0.24, deck: [[-2.05, 0.18], [-1.96, 0.24], [-1.4, 0.262], [0.78, 0.24], [1.3, 0.212], [1.75, 0.13], [2.05, 0.02]], soft: 0.075,
    plan: [[-2.05, 0.76], [-1.7, 0.83], [-1.2, 0.85], [1.2, 0.845], [1.75, 0.8], [2.05, 0.7]], corner: [0.16, 0.18],
    section: [[-0.42, -0.07], [-0.35, -0.025], [-0.25, 0.002], [-0.13, 0.012], [-0.112, -0.002], [0.02, 0.004], [0.13, 0.002], [0.145, -0.01], [0.24, -0.035]], shoulder: 0.06, crown: 0.035, dip: 0, hoodHalf: 0.8, noseCut: 0.17, rake: [0.12, 0.16], bow: [0.07, 0.12],
    roof: [[0.14, 0.685], [-0.3, 0.715], [-0.88, 0.68]], back: [[0, -1.46], [0.55, -1.2], [1, -0.86]], zBelt: 0.755, zRoof: 0.575, tuck: 0.07,
    posts: [[-0.38, -0.32, 0.07], [-1.0, -0.86, 0.04]], pillarA: 0.055, pillarC: 0.13, rearGlass: [0.05, 0.93], doors4: true,
    arch: { out: 0.03, w: 0.12, n: 2.3, flat: 0.35, h: 0 }, lamps: 'sleek', tail: 'wrap', bumper: 'mould', cladding: 0,
  },
  // The reward: a wide, low homologation coupe with the engine behind the seats and boxed hips.
  leggenda: {
    belt: 0.2, deck: [[-2.0, 0.215], [-1.93, 0.262], [-1.15, 0.27], [-0.62, 0.215], [0.72, 0.2], [1.02, 0.21], [1.4, 0.19], [1.78, 0.125], [2.0, 0.07]], soft: 0.045,
    plan: [[-2.0, 0.85], [-1.35, 0.9], [-0.62, 0.86], [0.35, 0.815], [1.2, 0.865], [1.75, 0.845], [2.0, 0.8]], corner: [0.08, 0.1],
    section: [[-0.42, -0.07], [-0.35, -0.02], [-0.24, 0.006], [-0.1, 0.012], [-0.085, 0.0], [0.05, 0.004], [0.13, -0.004], [0.145, -0.02], [0.26, -0.04]], shoulder: 0.05, crown: 0.03, dip: 0.022, hoodHalf: 0.74, noseCut: 0.12, rake: [0.04, 0.16], bow: [0.03, 0.06],
    roof: [[0.14, 0.555], [-0.2, 0.58], [-0.68, 0.56]], back: [[0, -1.62], [0.35, -1.3], [0.7, -0.98], [1, -0.72]], zBelt: 0.735, zRoof: 0.53, tuck: 0.1,
    posts: [[-0.4, -0.34, 0.06]], pillarA: 0.05, pillarC: 0.24, rearGlass: [0.26, 0.93], doors4: false,
    arch: { out: 0.058, w: 0.16, n: 4.2, flat: 0.72, h: 0.018 }, lamps: 'works', tail: 'rounds', bumper: 'works', cladding: 0.05,
  },
};

/** Piecewise linear lookup. */
export function lookup(p: readonly Pt[], x: number): number {
  const n = p.length;
  const first = p[0] ?? [0, 0];
  if (x <= first[0]) return first[1];
  for (let i = 1; i < n; i++) {
    const b = p[i] ?? first;
    if (x > b[0]) continue;
    const a = p[i - 1] ?? first;
    return a[1] + ((b[1] - a[1]) * (x - a[0])) / Math.max(1e-9, b[0] - a[0]);
  }
  return (p[n - 1] ?? first)[1];
}

/** The same with its corners rounded over +-r. */
export function smoothAt(p: readonly Pt[], x: number, r: number): number {
  if (r <= 0) return lookup(p, x);
  let sum = 0;
  for (let k = -3; k <= 3; k++) sum += lookup(p, x + (k / 3) * r);
  return sum / 7;
}
