// Roads written for the 80 maps, leg by leg (course.ts). Drafts were fitted with `npm run probe -- fit` so that no
// two stretches come near each other. The first 22 roads are in courses.ts.
import { L, R, S, type Leg } from '../course';

/** The procession road: an avenue, a great arc round the temple, then down through the mud. */
export const TEMPLE_RUSH: readonly Leg[] = [
  S(118), L(30, 120), S(150, { dh: 4 }), R(62, 70, { dh: 3 }), L(150, 92, { dh: 6, r2: 78 }), S(120, { jump: 1.1, at: 0.3, dh: -3 }), R(84, 44, { ground: 'dirt' }),
  S(60, { dh: -6, ground: 'dirt' }), L(70, 52, { ground: 'dirt' }), S(48, { zone: 'bridge', w: 11, ground: 'dirt' }), R(46, 80, { ground: 'dirt' }), L(30, 64, { ground: 'dirt' }),
  R(60, 64, { ground: 'dirt' }), L(60, 64, { ground: 'dirt' }), R(30, 64, { ground: 'dirt' }), S(70, { hump: 3, ground: 'dirt' }), L(118, 30, { bales: 'R', ground: 'dirt' }),
  S(56, { ground: 'mud', rough: 0.04 }), R(74, 58, { ground: 'mud' }), S(134, { jump: 1.3, at: 0.28, dh: -4 }), L(52, 96), R(96, 60, { r2: 90 }), S(132),
];

/** Streets that nobody has swept for a thousand years: square corners, a passage through a wall, a round plaza. */
export const FORGOTTEN_CITY: readonly Leg[] = [
  S(118), L(46, 60), S(40, { w: 12.5, rocks: 'LR' }), R(90, 26, { bank: 0, boulder: 'in' }), S(84, { w: 12.5 }), L(90, 25, { bank: 0, bales: 'R' }), S(60, { hump: 2 }), L(90, 28, { bank: 0 }),
  S(52, { zone: 'tunnel', w: 12.5 }), R(90, 24, { bales: 'L', bank: 0 }), S(96, { ground: 'dirt' }), R(90, 27, { bank: 0, ground: 'dirt' }), S(70, { ground: 'dirt', rough: 0.04 }),
  L(180, 40, { r2: 32, ground: 'dirt' }), S(62, { dh: 4, ground: 'dirt' }), R(60, 50), L(42, 30, { bales: 'R' }), R(84, 30), L(42, 30), S(58, { dh: -4 }), L(80, 46), S(44, { zone: 'wade' }),
  S(36, { dh: 4 }), R(88, 36, { r2: 60 }), S(70, { hump: 2.6 }), L(44, 80), S(132),
];

/** Three hairpins between fires, a jump, a bridge and a tunnel, all of it by night. */
export const LOST_CIVILIZATION: readonly Leg[] = [
  S(118), R(64, 66, { dh: 3 }), L(88, 40, { dh: 3 }), S(64, { dh: 6 }), R(170, 24, { dh: 2, bales: 'L' }), S(80, { dh: 7 }), L(168, 23, { dh: 2 }), S(52, { hump: 3 }), R(58, 62),
  S(134, { jump: 1.4, at: 0.28 }), L(74, 56, { ground: 'dirt' }), S(56, { zone: 'bridge', w: 10.5, ground: 'dirt' }), R(52, 48, { ground: 'mud', rough: 0.04 }),
  L(96, 36, { ground: 'mud', r2: 50 }), S(46, { dh: -5, ground: 'dirt' }), R(33, 48, { ground: 'dirt', dh: -1 }), L(66, 48, { ground: 'dirt', dh: -1 }), R(66, 48, { ground: 'dirt', dh: -1 }),
  L(66, 48, { ground: 'dirt', dh: -1 }), R(33, 48, { ground: 'dirt', dh: -1 }), S(60, { zone: 'tunnel', w: 12.5, ground: 'dirt' }), S(24), R(164, 25, { bales: 'L' }), S(72, { dh: -6 }),
  L(62, 72), R(80, 44, { boulder: 'in' }), S(56, { hump: 2.4 }), L(54, 84), S(132),
];

/** Main street, a railway bridge overhead, the creek, and wide bends made for showing off. */
export const WILD_WEST: readonly Leg[] = [
  S(118), R(40, 90), S(170, { hump: 1.5, ground: 'sand' }), L(90, 30, { bales: 'R', ground: 'sand' }), S(76, { ground: 'sand' }), R(66, 58), L(58, 64, { dh: 3 }),
  S(150, { jump: 1.2, at: 0.27 }), R(108, 34, { r2: 52 }), S(36, { dh: -4 }), S(44, { zone: 'wade' }), S(36, { dh: 4 }), L(70, 76, { ground: 'loose' }), R(35, 60, { ground: 'loose' }),
  L(70, 60, { ground: 'loose' }), R(35, 60, { ground: 'loose' }), S(82, { dh: 5, ground: 'loose' }), L(150, 27, { bales: 'R' }), S(64, { dh: -4 }), R(76, 62), S(60, { hump: 3.2 }), L(60, 110),
  R(46, 120), S(132),
];

/** Short straights between empty houses, then through the old mine and out over loose stones. */
export const GHOST_TOWN: readonly Leg[] = [
  S(118), L(58, 54), S(52, { hump: 2 }), R(90, 25, { bank: 0, bales: 'L' }), S(64), L(90, 24, { bank: 0, boulder: 'in' }), S(46, { rough: 0.05 }), L(62, 44), R(118, 30), S(74, { dh: 4 }),
  R(44, 30, { bales: 'L' }), L(88, 30), R(44, 30), S(40, { w: 12, rocks: 'L' }), L(156, 25), S(30), S(66, { zone: 'tunnel', w: 12.5 }), S(24), R(78, 46),
  S(52, { ground: 'loose', rough: 0.04 }), L(84, 38, { ground: 'loose' }), R(70, 50, { ground: 'loose' }), S(112, { jump: 0.9, at: 0.3 }), L(46, 88), R(100, 40, { r2: 28 }), S(44), L(72, 60),
  S(132),
];

/** Between the walls up a staircase of bends, through the tomb, and out over the biggest jump of the desert. */
export const ANCIENT_PASSAGE: readonly Leg[] = [
  S(150), R(36, 130), L(50, 90, { dh: 3 }), S(46, { w: 12, rocks: 'LR' }), L(92, 36, { w: 12.5, rocks: 'R' }), S(56, { dh: 5 }), R(92, 34, { dh: 3 }), S(40, { dh: 4 }), L(92, 32, { dh: 3 }),
  S(40, { dh: 4 }), R(92, 30, { dh: 3, boulder: 'out' }), S(30), S(64, { zone: 'tunnel', w: 13 }), S(30), S(164, { jump: 1.5, at: 0.26, dh: -5 }), L(66, 120),
  R(120, 58, { r2: 38, ground: 'sand' }), S(70, { ground: 'sand', zone: 'dust' }), L(88, 64, { ground: 'sand' }), S(60, { hump: 3.4, ground: 'sand' }),
  R(160, 26, { bales: 'L', ground: 'sand' }), S(90, { dh: -5 }), L(70, 70), R(32, 56), L(64, 56), R(32, 56), S(132),
];

/** Round the village: past the front doors, along the shore, home over the ice. */
export const ARCTIC_VILLAGE: readonly Leg[] = [
  S(130, { flex: true, zone: 'village' }), L(90, 30, { zone: 'village', bank: 0, bales: 'R' }), S(60, { zone: 'village' }), R(70, 40), S(70, { flex: true, hump: 2 }), L(110, 34),
  S(60, { flex: true }), L(150, 28, { bales: 'R', ground: 'ice' }), R(80, 60, { ground: 'ice' }), S(90, { flex: true, ground: 'ice' }), L(80, 50, { ground: 'ice' }), R(60, 70), L(90, 56),
  S(50, { flex: true }), L(50, 80),
];

/** Long blue arcs, one flowing into the next: whoever brakes has lost. */
export const ICE_CATHEDRAL: readonly Leg[] = [
  S(118), L(80, 110, { r2: 80 }), R(110, 90), S(60), L(140, 70, { r2: 100 }), S(90, { hump: 2.2 }), R(96, 64), L(42, 90), R(84, 90), L(84, 90), R(42, 90), S(54, { zone: 'bridge', w: 12 }),
  L(150, 48, { r2: 70 }), S(70, { ground: 'snow' }), R(170, 30, { ground: 'snow', bales: 'L' }), S(60, { ground: 'snow', dh: -3 }), L(70, 100), R(84, 76), S(132),
];

/** Up two hairpins to the castle, across the moat, through the gate and down again. */
export const FROZEN_KINGDOM: readonly Leg[] = [
  S(118), L(44, 90, { dh: 3 }), S(60, { dh: 5 }), R(150, 28, { dh: 3, bales: 'L' }), S(66, { dh: 6 }), L(150, 28, { dh: 3 }), S(50, { hump: 2.6 }), R(56, 62), S(130, { jump: 1.2, at: 0.28 }),
  L(96, 44, { r2: 64 }), S(58, { zone: 'bridge', w: 11, ground: 'ice' }), R(62, 70, { ground: 'ice' }), L(70, 56, { ground: 'ice' }), S(72, { dh: 5 }), R(44, 32, { bales: 'L' }), L(88, 32),
  R(44, 32), S(40, { w: 12.5, rocks: 'LR' }), L(110, 36, { w: 12.5, rocks: 'R' }), S(24), S(60, { zone: 'tunnel', w: 12.5 }), S(24), R(170, 30, { r2: 24 }), S(60, { dh: -5 }),
  L(66, 80, { dh: -4 }), R(50, 90), S(132),
];
