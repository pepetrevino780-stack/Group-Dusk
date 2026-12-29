// Roads written for the 80 maps, leg by leg (course.ts): coast. Fitted with `npm run probe -- fit`.
import { L, R, S, type Leg } from '../course';

/** The long road above the ocean: wide sweepers, one tall bridge, foot down. */
export const PACIFIC_HIGHWAY: readonly Leg[] = [
  S(160), L(44, 170), S(120, { dh: 4 }), R(80, 120, { bank: 6 }), S(30), S(96, { zone: 'bridge', w: 14 }), S(24), L(84, 100, { bank: 6 }), S(140, { hump: 2.4 }), R(70, 130, { bank: 5 }),
  S(90, { dh: 4 }), L(60, 160), S(120, { dh: -5 }), R(46, 110), S(80), L(30, 200), S(132),
];

/** Sand tracks round the lagoon, twice through warm shallow water. */
export const TROPICAL_PARADISE: readonly Leg[] = [
  S(118), R(50, 80), S(60), L(90, 60, { r2: 80 }), S(28, { dh: -1.6 }), S(46, { zone: 'wade' }), S(32, { dh: 1.6 }), R(100, 56), S(90, { hump: 2 }), L(110, 50, { r2: 70 }), S(50), R(80, 64),
  S(28, { dh: -1.6 }), S(42, { zone: 'wade' }), S(32, { dh: 1.6 }), L(60, 90), S(116, { jump: 0.9, at: 0.3 }), R(56, 76), S(132),
];

/** Up the headland, right round the lighthouse, and down to the bay. */
export const LIGHTHOUSE_POINT: readonly Leg[] = [
  S(118), L(50, 70, { dh: 3 }), S(70, { dh: 6 }), R(80, 50, { dh: 3 }), S(60, { dh: 5 }), L(60, 60, { dh: 2 }), S(50, { hump: 2 }), R(176, 34, { bales: 'L' }), S(70, { dh: -4 }),
  L(90, 46, { dh: -3 }), R(30, 54, { dh: -2 }), L(60, 54, { dh: -2 }), R(30, 54, { dh: -2 }), S(60, { dh: -4 }), L(80, 58), S(124, { jump: 1, at: 0.29 }), R(70, 80), S(132),
];

/** Between nets and painted houses, over the harbour mouth, along the quay. */
export const FISHERMANS_VILLAGE: readonly Leg[] = [
  S(118), R(60, 60), S(60, { zone: 'village' }), L(90, 24, { zone: 'village', bank: 0, bales: 'R' }), S(54, { zone: 'village' }), R(90, 26, { bank: 0 }), S(24),
  S(56, { zone: 'bridge', w: 11 }), S(24), L(70, 44), R(44, 32, { bales: 'L' }), L(88, 32), R(44, 32), S(60), R(110, 32, { bales: 'L' }), S(70, { hump: 2.2 }), L(90, 30),
  S(60, { zone: 'village' }), L(50, 40, { zone: 'village' }), S(50), R(90, 36), S(80, { dh: 3 }), R(40, 90), S(132),
];

/** A narrow road cut into the cliff: up, blind, and down again. */
export const OCEAN_CLIFFS: readonly Leg[] = [
  S(118), R(60, 60, { dh: 4 }), S(60, { dh: 6 }), L(110, 34, { dh: 3, rocks: 'L' }), S(50, { dh: 5 }), R(80, 40, { dh: 2 }), S(60, { hump: 2.6 }), L(60, 46), R(100, 30, { bales: 'L' }), S(24),
  S(56, { zone: 'bridge', w: 10.5 }), S(24), L(130, 30, { dh: -2 }), S(70, { dh: -7 }), R(90, 38, { dh: -4, rocks: 'R' }), S(116, { jump: 0.9, at: 0.3 }), L(70, 44), R(33, 44, { dh: -2 }),
  L(66, 44, { dh: -2 }), R(33, 44, { dh: -2 }), S(60, { dh: -4 }), L(40, 90), S(132),
];

/** Once round the island, water on the outside all the way. */
export const ISLAND_ESCAPE: readonly Leg[] = [
  S(140, { flex: true }), L(70, 70), S(80, { flex: true }), L(60, 60), R(70, 54), S(60, { flex: true, hump: 2 }), L(100, 48), S(24), S(56, { zone: 'bridge', w: 12 }), S(30, { flex: true }),
  L(80, 60), R(60, 60), S(70, { flex: true }), L(110, 52), S(60, { flex: true }), L(70, 80),
];

/** Flat and flowing, from sandbank to sandbank over two long jetties. */
export const CORAL_COAST: readonly Leg[] = [
  S(118), L(60, 90), S(30), S(76, { zone: 'bridge', w: 12 }), S(24), R(90, 66), L(35, 64), R(70, 64), L(70, 64), R(35, 64), S(60, { hump: 2 }), R(80, 56), S(30),
  S(70, { zone: 'bridge', w: 12 }), S(24), L(110, 58, { r2: 80 }), S(124, { jump: 1.1, at: 0.29 }), R(70, 70), L(50, 100), S(132),
];

/** The storm is on land: wet gravel, two flooded dips and a jump into the wind. */
export const STORMFRONT: readonly Leg[] = [
  S(118), R(80, 50), S(60, { dh: 4 }), L(120, 36, { bales: 'R' }), S(30, { dh: -2 }), S(46, { zone: 'wade' }), S(34, { dh: 2 }), R(90, 42), S(70, { dh: 4, rough: 0.03 }), L(60, 60),
  R(130, 32, { r2: 46 }), S(120, { jump: 1, at: 0.3 }), L(80, 50), S(30, { dh: -2 }), S(44, { zone: 'wade' }), S(34, { dh: 2 }), L(80, 36), R(70, 44, { bales: 'L' }), S(60), R(70, 70), S(132),
];

/** Laps along the promenade: fast front, tight back streets. */
export const SEASIDE_RESORT: readonly Leg[] = [
  S(170, { flex: true }), L(90, 40), S(70, { flex: true }), L(90, 34, { bank: 0, bales: 'R' }), S(50, { flex: true }), R(80, 36), S(40), L(90, 32, { bank: 0 }), S(60, { flex: true, hump: 2 }),
  R(44, 32, { bales: 'L' }), L(88, 32), R(44, 32), S(50, { flex: true }), L(100, 44), S(40, { flex: true }), L(70, 70),
];

/** Cliff, beach, village, bridge and headland in one long rally. */
export const GRAND_COASTAL: readonly Leg[] = [
  S(118), L(60, 90, { dh: 3 }), S(80, { dh: 6 }), R(100, 48, { dh: 2 }), S(70, { hump: 2.6 }), L(80, 50, { dh: -3 }), S(24), S(70, { zone: 'bridge', w: 12 }), S(24), R(70, 80, { dh: -3 }),
  S(60, { ground: 'dirt', dh: -3 }), L(110, 46, { ground: 'dirt' }), S(28, { ground: 'dirt', dh: -1.6 }), S(44, { zone: 'wade' }), S(32, { ground: 'dirt', dh: 1.6 }),
  R(33, 60, { ground: 'dirt' }), L(66, 60, { ground: 'dirt' }), R(33, 60, { ground: 'dirt' }), S(124, { jump: 1.1, at: 0.29, ground: 'dirt' }), R(90, 40), S(60, { zone: 'village' }),
  L(90, 28, { zone: 'village', bank: 0, bales: 'R' }), S(56, { zone: 'village' }), R(60, 60, { dh: 4 }), S(80, { dh: 6 }), L(150, 36, { bales: 'R' }), S(90, { dh: -5 }), R(110, 60, { dh: -2 }),
  S(132),
];
