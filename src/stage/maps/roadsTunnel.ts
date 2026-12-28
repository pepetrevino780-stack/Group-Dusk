// Roads written for the 80 maps, leg by leg (course.ts): tunnel. Fitted with `npm run probe -- fit`.
import { L, R, S, type Leg } from '../course';

/** Down the main gallery, round the shaft, and up again with a jump over the ore line. */
export const DEEP_MINE: readonly Leg[] = [
  S(118), L(60, 50, { dh: -3 }), S(50, { dh: -5 }), R(90, 32, { dh: -2, bales: 'L' }), S(60, { ground: 'loose', rough: 0.04 }), L(120, 30, { ground: 'loose' }), S(24, { ground: 'loose' }),
  S(64, { zone: 'tunnel', w: 12.5, ground: 'loose' }), S(24), R(70, 44), L(32, 46), R(64, 46), L(32, 46), S(70, { dh: 5 }), R(150, 26, { dh: 3, bales: 'L' }), S(56, { dh: 4 }), L(80, 40),
  S(116, { jump: 0.9, at: 0.3 }), R(60, 60), L(90, 34), S(132),
];

/** One flowing bend after the other between the crystals. */
export const CRYSTAL_CAVERN: readonly Leg[] = [
  S(118), R(70, 80), L(120, 60, { r2: 90 }), S(80, { hump: 2.6 }), R(100, 54), L(60, 70), S(30), S(58, { zone: 'bridge', w: 11.5 }), S(24), L(100, 46, { r2: 70 }), R(140, 40, { r2: 60 }),
  S(124, { jump: 1.1, at: 0.29 }), L(80, 64), R(35, 62), L(70, 62), R(70, 62), L(35, 62), S(50), L(110, 36), R(60, 90), S(132),
];

/** The metro line as a race track: long, banked, fast. */
export const EXPRESS: readonly Leg[] = [
  S(160), L(50, 150), S(130), R(80, 90, { bank: 8 }), S(30), S(90, { zone: 'tunnel', w: 14 }), S(24), L(110, 80, { bank: 9 }), S(150, { hump: 2 }), R(60, 130), S(30),
  S(80, { zone: 'tunnel', w: 14 }), S(24), L(70, 70), R(130, 60, { bank: 9 }), S(140), L(80, 110), S(132),
];

/** Over old sleepers, across the viaduct and through the collapsed tunnel. */
export const FORGOTTEN_RAILWAY: readonly Leg[] = [
  S(118), L(40, 90), S(120, { rough: 0.04, ground: 'loose' }), R(70, 56), S(24), S(56, { zone: 'bridge', w: 10.5 }), S(24), R(90, 34, { dh: -2 }), S(100, { ground: 'loose', rough: 0.04 }),
  L(140, 32, { bales: 'R' }), S(24), S(70, { zone: 'tunnel', w: 12.5 }), S(24), L(60, 50), R(100, 44, { r2: 30 }), S(90, { hump: 2.4 }), L(80, 58), R(50, 70), S(114, { jump: 0.8, at: 0.3 }),
  L(60, 60), S(132),
];

/** Three bridges over lava, and the road between them never straight. */
export const LAVA_PASSAGE: readonly Leg[] = [
  S(118), R(60, 62, { dh: -3 }), S(60, { dh: -5 }), L(110, 38), S(24), S(56, { zone: 'bridge', w: 11 }), S(24), R(80, 46), S(50), L(70, 40, { dh: 3 }), S(24), S(54, { zone: 'bridge', w: 11 }),
  S(24), R(150, 28, { bales: 'L' }), S(80, { dh: 6 }), L(44, 32, { bales: 'R' }), R(88, 32), L(44, 32), S(124, { jump: 1.1, at: 0.29 }), L(90, 52), R(70, 60), S(24),
  S(54, { zone: 'bridge', w: 11 }), S(24), L(50, 80), S(132),
];

/** Corridors and halls, all in right angles, two of them with a roof just over the car. */
export const BUNKER: readonly Leg[] = [
  S(120, { flex: true }), S(70, { zone: 'tunnel', w: 13.5 }), S(24), L(90, 28, { bank: 0 }), S(80, { flex: true }), L(90, 28, { bank: 0, bales: 'R' }), S(50, { flex: true }),
  R(90, 30, { bank: 0 }), S(60), L(90, 30, { bank: 0 }), S(70, { flex: true }), S(70, { zone: 'tunnel', w: 13.5 }), S(24), L(90, 32), S(60, { flex: true }), R(42, 30, { bales: 'L' }),
  L(84, 30), R(42, 30), L(90, 30, { bales: 'R' }),
];

/** From round hall to round hall, each one circled almost completely. */
export const ECHO_CHAMBERS: readonly Leg[] = [
  S(118), L(160, 64, { dh: -3 }), S(60, { hump: 2 }), R(170, 58, { dh: 3 }), S(70), L(90, 40), S(30, { dh: -3 }), S(46, { zone: 'wade' }), S(34, { dh: 3 }), R(130, 52, { r2: 80 }),
  S(80, { hump: 3 }), L(175, 48, { r2: 66 }), S(60), R(90, 60), L(40, 90), S(132),
];

/** Through pipes and basins: wet tyres in every second corner. */
export const SEWER_RUN: readonly Leg[] = [
  S(118), R(90, 30, { bank: 0 }), S(28, { dh: -2 }), S(44, { zone: 'wade' }), S(36, { dh: 2 }), L(90, 28, { bales: 'R', bank: 0 }), S(24), S(80, { zone: 'tunnel', w: 12.5 }), S(24), R(60, 44),
  L(60, 44), S(28, { dh: -2 }), S(44, { zone: 'wade' }), S(32, { dh: 2 }), R(120, 30), S(70), L(90, 30, { bank: 0 }), S(24), S(70, { zone: 'tunnel', w: 12.5 }), S(24), L(80, 40),
  R(100, 36, { r2: 50 }), S(28, { dh: -2 }), S(40, { zone: 'wade' }), S(40, { dh: 2 }), L(60, 60), S(132),
];

/** A shelf of rock above nothing: down, across, and up on the other side. */
export const THE_ABYSS: readonly Leg[] = [
  S(118), L(70, 70, { dh: -4 }), S(60, { dh: -6 }), R(110, 44, { dh: -3 }), S(24), S(60, { zone: 'bridge', w: 11.5 }), S(24), L(150, 36, { dh: -3, r2: 50 }), S(116, { jump: 1, at: 0.3 }),
  R(80, 56), S(60, { dh: 5 }), L(33, 50, { dh: 2 }), R(66, 50, { dh: 2 }), L(33, 50, { dh: 2 }), S(24), S(58, { zone: 'bridge', w: 11.5 }), S(24), R(140, 32, { bales: 'L', dh: 3 }),
  S(70, { dh: 7 }), L(100, 48, { dh: 3 }), R(60, 70), S(132),
];

/** Clean floors, tight airlocks, one jump through the test hall. */
export const SUBTERRANEAN_LAB: readonly Leg[] = [
  S(118), L(90, 34, { bank: 0 }), S(70), R(90, 32, { bales: 'L', bank: 0 }), S(24), S(80, { zone: 'tunnel', w: 13.5 }), S(24), L(60, 60), S(120, { jump: 1, at: 0.29 }), R(120, 40, { r2: 60 }),
  L(90, 36), S(60, { ground: 'loose' }), R(70, 46, { ground: 'loose' }), S(24), S(56, { zone: 'bridge', w: 12 }), S(24), L(140, 34), S(24), S(70, { zone: 'tunnel', w: 13.5 }), S(24), R(80, 52),
  L(30, 56), R(60, 56), L(30, 56), S(132),
];
