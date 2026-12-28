// Roads written for the 80 maps, leg by leg (course.ts): savanna. Fitted with `npm run probe -- fit`.
import { L, R, S, type Leg } from '../course';

/** Grass to the horizon and a road that hardly ever makes up its mind to turn. */
export const GOLDEN_PLAINS: readonly Leg[] = [
  S(160), L(36, 180), S(140, { hump: 2 }), R(60, 130), S(110), L(80, 90), S(130, { jump: 1, at: 0.28 }), R(70, 110), S(90), R(40, 160), L(70, 100), S(120, { hump: 2.4 }), L(30, 200), S(132),
];

/** Slalom between giants: every bend goes round a tree. */
export const BAOBAB_VALLEY: readonly Leg[] = [
  S(118), L(42, 60), R(84, 60), L(84, 60), R(42, 60), S(60, { hump: 2 }), R(120, 46), S(50), L(100, 44, { r2: 64 }), R(45, 52), L(90, 52), R(45, 52), S(116, { jump: 0.8, at: 0.3 }), L(70, 60),
  R(60, 80), S(132),
];

/** Out to the great rock, round it, and back through the dust. */
export const ELEPHANT_ROCK: readonly Leg[] = [
  S(118), R(50, 90), S(80, { zone: 'dust' }), L(70, 60), S(60, { dh: 4 }), R(170, 50, { r2: 60 }), S(60, { dh: -3 }), L(80, 50), S(80, { zone: 'dust', rough: 0.03 }), R(90, 44),
  S(124, { jump: 1, at: 0.29 }), L(110, 46), R(50, 100), S(132),
];

/** Down into the riverbed, along it, up the bank, and down again. */
export const DRY_RIVERBED: readonly Leg[] = [
  S(118), L(60, 60), S(50, { dh: -6 }), R(70, 50, { ground: 'loose' }), L(30, 56, { ground: 'loose', rough: 0.03 }), R(60, 56, { ground: 'loose', rough: 0.03 }),
  L(30, 56, { ground: 'loose', rough: 0.03 }), S(60, { dh: 6 }), R(110, 38), S(70, { hump: 2.6 }), L(80, 50, { dh: -3 }), S(50, { dh: -5, ground: 'loose' }), L(90, 42, { ground: 'loose' }),
  S(80, { ground: 'loose', rough: 0.05 }), R(80, 44, { ground: 'loose' }), S(60, { dh: 7 }), R(90, 40), S(132),
];

/** Ruts, waterholes and a trail that winds like the animals walked it. */
export const SAFARI_TRAIL: readonly Leg[] = [
  S(118), R(60, 50), S(60, { rough: 0.04 }), L(100, 40), S(28, { dh: -1.8 }), S(44, { zone: 'wade' }), S(32, { dh: 1.8 }), R(80, 46), S(50, { rough: 0.05 }), L(70, 50),
  R(130, 34, { bales: 'L' }), S(70, { hump: 2.6 }), L(120, 36), S(28, { dh: -1.8 }), S(42, { zone: 'wade' }), S(32, { dh: 1.8 }), R(60, 60), L(46, 34, { bales: 'R' }), R(92, 34), L(46, 34),
  S(60), L(40, 90), S(132),
];

/** A lap on red ground: wide, slippery, made for long slides. */
export const RED_EARTH: readonly Leg[] = [
  S(150, { flex: true }), L(100, 60), S(60, { flex: true }), R(60, 60), L(80, 54), S(90, { flex: true, hump: 2.4 }), L(120, 44, { r2: 60 }), S(50, { flex: true }), R(70, 56),
  S(40, { flex: true }), L(120, 50), S(70, { flex: true }), L(70, 80),
];

/** From village to village: past the market, through the river, through the gate. */
export const TRIBAL_VILLAGE: readonly Leg[] = [
  S(118), L(70, 60), S(64, { zone: 'village' }), R(90, 32, { zone: 'village', bank: 0 }), S(56), L(60, 56), S(28, { dh: -1.6 }), S(42, { zone: 'wade' }), S(32, { dh: 1.6 }),
  R(110, 38, { bales: 'L' }), S(80, { hump: 2.2 }), L(90, 46), S(64, { zone: 'village' }), L(70, 40, { zone: 'village' }), S(50), R(120, 36), S(116, { jump: 0.9, at: 0.3 }), L(60, 80), S(132),
];

/** Up onto the ridge, along the edge, and a jump back to the plain. */
export const LIONS_RIDGE: readonly Leg[] = [
  S(118), R(60, 64, { dh: 3 }), S(80, { dh: 8 }), L(110, 36, { dh: 3, rocks: 'L' }), S(60, { dh: 6 }), R(70, 60), S(90, { hump: 3 }), L(60, 70), R(90, 44), S(70, { hump: 2.4 }),
  L(80, 50, { dh: -3 }), S(130, { jump: 1.3, at: 0.28, dh: -4 }), R(120, 40, { dh: -3, bales: 'L' }), S(80, { dh: -7 }), L(70, 70, { dh: -3 }), S(132),
];

/** Straight into the evening sun, long bends, long shadows. */
export const SUNSET_SAVANNAH: readonly Leg[] = [
  S(170), R(50, 140), S(110), L(100, 76, { r2: 100 }), S(120, { hump: 2.6 }), R(80, 90), L(40, 140), S(130, { jump: 1.1, at: 0.28 }), R(110, 56, { r2: 76 }), S(90), L(80, 80), S(60),
  R(30, 180), S(132),
];

/** Down the wall of the rift, across its floor, and up the other side. */
export const GREAT_RIFT: readonly Leg[] = [
  S(118), L(70, 60, { dh: -3 }), S(70, { dh: -8 }), R(150, 32, { dh: -4, bales: 'L' }), S(70, { dh: -8 }), L(140, 34, { dh: -4, bales: 'R' }), S(80, { dh: -6 }), R(60, 80),
  S(90, { zone: 'dust' }), S(24), S(66, { zone: 'bridge', w: 11.5 }), S(24), L(80, 60), S(124, { jump: 1.2, at: 0.29 }), R(100, 44), S(70, { dh: 7 }), L(150, 34, { dh: 5, bales: 'R' }),
  S(70, { dh: 8 }), R(130, 38, { dh: 4 }), S(60, { dh: 5 }), L(50, 90), S(132),
];
