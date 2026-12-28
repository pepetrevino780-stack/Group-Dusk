// Roads written for the 80 maps, leg by leg (course.ts): city. Fitted with `npm run probe -- fit`.
import { L, R, S, type Leg } from '../course';

/** Avenues between glass towers: right angles taken wide, a whole turn round the plaza. */
export const DOWNTOWN: readonly Leg[] = [
  S(150), R(90, 32, { bank: 0 }), S(120), L(90, 34, { bank: 0, bales: 'R' }), S(140, { hump: 2 }), L(60, 70), R(60, 70), S(90), R(90, 30, { bank: 0, bales: 'L' }), S(100),
  R(90, 28, { bank: 0 }), S(70), L(180, 46), S(110), R(90, 34, { bank: 0, bales: 'L' }), S(130, { hump: 2 }), L(90, 31, { bank: 0 }), S(96), R(46, 90), S(132),
];

/** A lap through wet side streets, never straight for long. */
export const NEON: readonly Leg[] = [
  S(130, { flex: true }), L(90, 28, { bank: 0 }), S(70, { flex: true }), R(60, 44), L(60, 44), S(60, { flex: true }), L(90, 26, { bank: 0, bales: 'R' }), S(110, { flex: true }),
  L(120, 34, { r2: 50 }), R(50, 60), L(90, 40), S(50, { flex: true }), R(40, 70), L(60, 60),
];

/** Between the works: loose yards, a drive through a hall, kerbs of bales. */
export const INDUSTRIAL: readonly Leg[] = [
  S(118), L(70, 52), S(70, { ground: 'loose' }), R(90, 30, { ground: 'loose', bales: 'L' }), S(56, { rough: 0.04, ground: 'loose' }), R(44, 32, { bales: 'L' }), L(88, 32), R(44, 32), S(80),
  L(90, 27, { bank: 0 }), S(30), S(64, { zone: 'tunnel', w: 13 }), S(30), R(120, 38), S(116, { jump: 0.9, at: 0.3 }), L(76, 58), R(90, 29, { bales: 'L', bank: 0 }), S(64, { ground: 'loose' }),
  L(110, 34, { ground: 'loose' }), S(70), R(94, 36, { ground: 'loose', r2: 52 }), S(60, { ground: 'loose', rough: 0.04 }), L(90, 30, { bales: 'R' }), S(88), R(50, 80), S(132),
];

/** Up the hill between leaning houses, over the old bridge, down again to the market. */
export const OLD_QUARTER: readonly Leg[] = [
  S(118), L(50, 60, { dh: 3 }), S(46, { dh: 4, zone: 'village' }), R(90, 22, { zone: 'village', bank: 0, bales: 'L' }), S(60, { zone: 'village' }), L(76, 30), S(40, { dh: 4, w: 12 }),
  L(60, 40, { dh: 2, w: 12 }), R(110, 26, { w: 12.5 }), S(50, { hump: 2.2 }), L(40, 60), S(58, { zone: 'bridge', w: 10.5 }), R(84, 34, { dh: -3 }), L(30, 46, { dh: -2 }), R(60, 46, { dh: -2 }),
  L(30, 46, { dh: -2 }), S(50, { dh: -5 }), L(90, 23, { bank: 0, zone: 'village' }), S(66, { zone: 'village' }), R(90, 22, { zone: 'village', bank: 0, bales: 'L' }), S(54, { zone: 'village' }),
  L(70, 44), S(60, { dh: 4 }), R(128, 28, { dh: 3, bales: 'L' }), S(52, { hump: 2 }), L(82, 40, { dh: 3 }), R(42, 32, { bales: 'L' }), L(84, 32), R(42, 32), S(56, { dh: -4 }),
  L(54, 60, { dh: -3 }), S(132),
];

/** The fast road above the roofs: long banked bends, foot down. */
export const SKYLINE: readonly Leg[] = [
  S(160), R(50, 180), S(120, { dh: 7 }), L(76, 120, { bank: 9 }), S(90, { zone: 'bridge', w: 14 }), R(64, 140), S(150, { dh: -4 }), L(110, 90, { bank: 10 }), S(140, { jump: 1.1, at: 0.28 }),
  R(120, 70, { r2: 110, bank: 9 }), S(90, { hump: 3 }), L(60, 160), R(40, 200), S(132),
];

/** Quay after quay: right angles between containers, one bridge over the lock. */
export const HARBOR: readonly Leg[] = [
  S(118), R(90, 36, { bank: 0 }), S(130), L(90, 30, { bales: 'R', bank: 0 }), S(60, { ground: 'loose' }), L(90, 28, { ground: 'loose' }), S(90, { ground: 'loose' }), R(90, 30),
  L(44, 32, { bales: 'R' }), R(88, 32), L(44, 32), S(70), R(90, 32, { bank: 0 }), S(54, { zone: 'bridge', w: 12 }), L(60, 60), S(90, { hump: 2.4 }), L(130, 30, { r2: 46 }), R(70, 60),
  S(110, { ground: 'loose' }), R(90, 30, { ground: 'loose', bales: 'L' }), S(84, { ground: 'loose' }), L(90, 32), S(70), L(48, 90), S(132),
];

/** Down one tube, up through the next: three tunnels a lap. */
export const UNDERGROUND: readonly Leg[] = [
  S(130, { flex: true }), S(90, { zone: 'tunnel', w: 13.5 }), S(24), L(90, 40), S(60, { flex: true }), L(90, 34, { dh: -3 }), S(24), S(80, { zone: 'tunnel', w: 13.5 }), S(30, { flex: true }),
  R(70, 50), L(110, 38, { dh: 1 }), S(70, { flex: true }), S(70, { zone: 'tunnel', w: 13.5 }), S(24), L(80, 60), R(60, 60), L(120, 44, { dh: 2 }), S(40, { flex: true }),
];

/** Wide, straight and lit from both sides, with one big roundabout. */
export const BOULEVARD: readonly Leg[] = [
  S(170), L(34, 220), S(160, { hump: 2 }), R(60, 130), S(140), L(90, 44, { bales: 'R' }), S(80), R(180, 60, { r2: 48 }), S(170), L(90, 50), R(50, 160), S(140, { jump: 1, at: 0.28 }),
  L(44, 180), S(132),
];

/** All of the city in one go: tunnel, ramp up, jump, building site, bridge, avenues. */
export const METROPOLIS: readonly Leg[] = [
  S(118), L(90, 34, { bank: 0 }), S(90), R(90, 30, { bales: 'L', bank: 0 }), S(30), S(64, { zone: 'tunnel', w: 13 }), S(24), L(70, 70, { dh: 4 }), S(120, { dh: 5 }),
  R(150, 50, { bank: 8, dh: 3 }), S(130, { jump: 1.1, at: 0.28 }), L(90, 28, { bank: 0, bales: 'R' }), S(60, { ground: 'loose' }), R(90, 30, { ground: 'loose' }), L(35, 54), R(70, 54),
  L(70, 54), R(35, 54), S(58, { zone: 'bridge', w: 12 }), L(110, 38), S(80, { dh: -6 }), R(90, 30, { bank: 0, bales: 'L' }), S(70), L(60, 80), S(132),
];
