// The written stages. Every one has its own idea; none shares its run of bends with another.
// Rules of thumb: hairpins 20-24 m, tight 28-40, medium 45-70, fast 90-160 (flat out in most cars above
// about 150). Two stretches of road stay at least 36 m apart (stageGen checks). `npm run probe -- map`
// draws them all.
import { L, R, S, chicane, esses, type Leg } from './course';

const START = 118;
const END = 132;

/** Forest circuit: long bottom straight, esses through the timber, a hairpin home. */
export const SAWMILL: readonly Leg[] = [
  S(150, { flex: true }), L(90, 60), S(60, { flex: true, dh: 3 }), R(60, 50, { dh: 1 }), L(120, 40, { r2: 28, dh: 2 }), S(70, { flex: true, hump: 1.8 }), R(80, 36, { boulder: 'in' }), L(110, 30, { dh: -1 }),
  S(100, { flex: true, ground: 'loose', rough: 0.03, dh: -2 }), L(130, 24, { ground: 'loose', bales: 'R' }), R(70, 46, { dh: -1 }), S(50, { flex: true, dh: -2 }), L(120, 62),
];

/** Rhythm: esses that tighten through dense wood, a log bridge, then a long closing bend. */
export const LUMBER: readonly Leg[] = [
  S(START), L(38, 84), R(74, 66), L(78, 58, { dh: 2 }), R(80, 50, { dh: 3 }), L(82, 42, { dh: 2 }), S(52, { hump: 2 }), R(94, 30, { boulder: 'in' }),
  S(58, { dh: -5 }), L(46, 70, { dh: -4 }), S(66, { zone: 'bridge', w: 10 }), R(40, 62, { dh: 4 }), L(88, 34, { dh: 5 }),
  ...esses(5, 70, 44, 'R', { w: 13 }), S(44), R(108, 30, { r2: 44 }), S(112, { jump: 0.9, at: 0.3 }),
  L(70, 72, { ground: 'dirt' }), L(66, 40, { ground: 'dirt' }), S(38, { ground: 'dirt' }), ...chicane('L', 32, 44, { ground: 'dirt' }), S(60, { dh: -3, ground: 'dirt' }),
  R(158, 23, { ground: 'mud' }), S(74, { dh: 4, ground: 'dirt' }), L(64, 58, { ground: 'dirt' }), R(52, 48, { ground: 'dirt', hump: 1.8 }), L(98, 74, { r2: 36, ground: 'dirt' }), S(48, { ground: 'dirt' }), R(62, 60, { ground: 'dirt' }),
  S(END, { ground: 'dirt' }),
];

/** Blind crests: the road goes over the top and only then shows the bend. */
export const FERN: readonly Leg[] = [
  S(START), R(48, 92), S(76, { hump: 4.2 }), L(82, 44), S(70, { dh: 7 }), S(46, { hump: 1.6 }), R(76, 46, { dh: -5 }), L(58, 64, { dh: -5 }),
  S(128, { jump: 1.25, at: 0.3 }), L(40, 90, { dh: 4 }), S(68, { hump: 3.8, dh: 2 }), R(104, 32), S(42), L(56, 50, { dh: -4, ground: 'mud' }), R(48, 58, { ground: 'mud', rough: 0.05 }), S(54, { ground: 'mud', rough: 0.06, dh: -2 }), L(92, 34, { ground: 'mud' }),
  S(64, { dh: 8, ground: 'dirt' }), S(58, { hump: 3.4, ground: 'dirt' }), L(66, 40, { ground: 'dirt', boulder: 'out' }), R(118, 46, { r2: 28, ground: 'dirt', dh: -4 }), S(134, { jump: 1.35, at: 0.28, ground: 'dirt', dh: -3 }),
  R(44, 76, { ground: 'dirt' }), L(72, 52, { ground: 'dirt', dh: 3 }), R(70, 48, { ground: 'dirt', dh: 3 }), S(74, { hump: 4, ground: 'dirt' }), L(86, 38, { ground: 'dirt' }), S(56, { ground: 'dirt', dh: -4 }), R(46, 64, { ground: 'dirt' }),
  S(END, { ground: 'dirt' }),
];

/** Up the mountain: hairpin after hairpin on a narrow road, rock on one side, a tunnel near the top. */
export const EAGLE: readonly Leg[] = [
  S(START, { dh: 2 }), L(40, 66, { dh: 4 }), R(40, 60, { dh: 4 }), S(46, { dh: 5 }), L(176, 22, { dh: 3, w: 15 }),
  S(58, { dh: 9, w: 12, rocks: 'L' }), R(24, 74, { dh: 3, w: 12 }), L(24, 74, { dh: 3, w: 12 }), S(40, { dh: 5, w: 12 }), R(178, 23, { dh: 3, w: 15 }),
  S(36, { dh: 5, w: 12 }), L(34, 56, { dh: 4, w: 12, boulder: 'in' }), R(34, 56, { dh: 4, w: 12 }), S(66, { dh: 9, w: 12, rocks: 'R' }), L(178, 22, { dh: 3, w: 15 }),
  S(92, { dh: 6, w: 12.5, zone: 'tunnel' }), S(30, { dh: 3, w: 12 }), R(182, 24, { dh: 3, w: 15, boulder: 'out' }), S(48, { dh: 7, w: 12 }), L(20, 80, { dh: 3, w: 12 }), R(20, 80, { dh: 3, w: 12 }), S(52, { dh: 6, w: 12, hump: 1.2 }), L(140, 25, { dh: 2, w: 15 }),
  S(56, { dh: 5 }), R(62, 46, { dh: 2 }), S(52, { hump: 3 }), L(76, 40, { r2: 60 }), S(END),
];

/** Mixed bag: gravel lanes, a mud hollow, through the mill stream, then square village corners on tarmac. */
export const OLD_MILL: readonly Leg[] = [
  S(START), L(58, 58), S(36), R(90, 36, { boulder: 'in' }), L(46, 70, { dh: -3 }), S(60, { dh: -4, ground: 'mud' }), R(52, 50, { ground: 'mud', rough: 0.05 }), L(84, 38, { ground: 'mud', rough: 0.05 }), S(52, { ground: 'mud', dh: 2 }),
  R(96, 42, { r2: 30, dh: 3 }), S(58, { dh: -4 }), S(42, { zone: 'wade', rough: 0.03 }), S(40, { dh: 4 }), L(70, 48, { dh: 3 }), S(48, { hump: 2.2 }), R(44, 66), S(56, { dh: -1 }), S(58, { zone: 'bridge', w: 9.5 }),
  S(48, { ground: 'tarmac', zone: 'village' }), L(90, 21, { ground: 'tarmac', zone: 'village', bales: 'R', bank: 0 }), S(78, { ground: 'tarmac', zone: 'village' }), R(90, 20, { ground: 'tarmac', zone: 'village', bales: 'L', bank: 0 }), S(56, { ground: 'tarmac', zone: 'village' }), R(90, 22, { ground: 'tarmac', zone: 'village', bank: 0 }), S(92, { ground: 'tarmac', zone: 'village' }), L(90, 20, { ground: 'tarmac', zone: 'village', bales: 'R', bank: 0 }), S(66, { ground: 'tarmac', zone: 'village' }), ...chicane('R', 30, 40, { ground: 'tarmac', zone: 'village', bank: 0 }),
  S(50, { ground: 'tarmac' }), L(64, 62, { ground: 'tarmac', dh: 3 }), R(112, 44, { ground: 'tarmac', r2: 62 }), S(40, { ground: 'tarmac' }), L(50, 70, { ground: 'tarmac' }), S(END, { ground: 'tarmac' }),
];

/** Sand bowl: four huge banked bends taken on the wall, one jump, one real stop. */
export const SCORPION: readonly Leg[] = [
  S(160, { flex: true }), L(100, 84, { bank: 14, dh: 2 }), S(120, { flex: true, jump: 1.1, at: 0.28 }), L(80, 66, { bank: 13 }), S(80, { flex: true, rough: 0.05 }), R(100, 58, { bank: 14, dh: 2 }), L(130, 62, { bank: 15, dh: -2 }),
  S(120, { flex: true, ground: 'loose' }), R(40, 60, { ground: 'loose' }), L(110, 30, { ground: 'loose', bales: 'R' }), L(80, 74, { bank: 12, dh: -2 }),
];

/** Along a river bed after the rain: dips, water to splash through, bends that open as they climb out. */
export const DRY_WASH: readonly Leg[] = [
  S(START), R(54, 80, { dh: -3 }), S(48, { dh: -5 }), S(40, { zone: 'wade' }), L(98, 34, { r2: 62, dh: 5 }), S(66, { hump: 3.4 }), R(70, 54, { dh: -4 }), L(50, 62, { dh: -4, ground: 'sand' }), S(36, { zone: 'wade', ground: 'sand' }),
  R(110, 30, { r2: 58, dh: 6, ground: 'sand' }), S(126, { jump: 1.2, at: 0.3, ground: 'sand' }), L(62, 72, { ground: 'sand' }), R(46, 48, { ground: 'sand', hump: -1.6 }), L(94, 40, { ground: 'sand', boulder: 'in' }), S(56, { dh: -6, ground: 'sand' }), S(46, { zone: 'wade', ground: 'sand' }),
  S(40, { dh: 6 }), R(84, 38, { r2: 26 }), S(62, { hump: 2.6 }), L(148, 25, { bales: 'R' }), S(84, { dh: 3 }), R(58, 66), L(74, 46, { r2: 80 }), S(118, { jump: 1.3, at: 0.28, dh: -3 }), R(50, 74), S(END),
];

/** Between the walls: rock on both sides, flicks through boulders, two arches of stone. */
export const CANYON: readonly Leg[] = [
  S(START), L(46, 60), S(40, { w: 12, rocks: 'LR' }), R(68, 38, { w: 12, rocks: 'LR' }), L(74, 34, { w: 12, rocks: 'LR' }), S(56, { w: 12, zone: 'tunnel' }), R(86, 32, { w: 12.5, rocks: 'L' }), S(68, { hump: 2.2 }),
  ...chicane('L', 30, 46), S(58, { dh: 4 }), L(112, 28, { boulder: 'in' }), S(74, { dh: 5 }), R(54, 60, { rough: 0.04 }), L(48, 50, { dh: -3 }), S(46, { w: 11.5, rocks: 'LR', dh: -3 }), R(102, 30, { w: 11.5, rocks: 'LR' }), S(38, { w: 11.5, rocks: 'LR' }), L(92, 32, { w: 11.5, rocks: 'LR' }), S(62, { w: 12, zone: 'tunnel', dh: -2 }),
  R(44, 70), S(60, { ground: 'loose' }), R(120, 40, { r2: 25, ground: 'loose' }), S(66, { hump: 2.8 }), L(78, 44), R(66, 40), ...chicane('R', 28, 42), S(54), L(64, 58), S(END),
];

/** One mountain, one road round it: the bend never ends, it only gets tighter, all the way up. */
export const CORKSCREW: readonly Leg[] = [
  S(START), R(28, 90, { dh: 2 }), S(40, { dh: 2 }), L(118, 176, { dh: 16, w: 14 }), R(26, 58, { dh: 2, w: 14, boulder: 'out' }), L(120, 150, { r2: 132, dh: 16, w: 13, rocks: 'L' }), R(24, 54, { dh: 2, w: 13 }), S(28, { hump: 1.6, w: 13 }),
  L(136, 122, { r2: 108, dh: 15, w: 13 }), R(22, 60, { dh: 2, w: 13, ground: 'sand' }), L(120, 92, { r2: 80, dh: 10, w: 13, ground: 'sand', rocks: 'L' }), S(40, { ground: 'sand', w: 12, zone: 'tunnel', dh: 2 }), L(130, 66, { r2: 50, dh: 6, ground: 'sand' }),
  S(30, { ground: 'sand' }), L(112, 40, { r2: 30, dh: 3, ground: 'sand' }), S(64, { ground: 'sand', dh: 1 }),
];

/** Wide open: big sweepers, bigger jumps, a wall of dust in the middle and one hairpin that waits for you. */
export const SUNDOWN: readonly Leg[] = [
  S(START), L(44, 210), S(150, { jump: 1.35, at: 0.26 }), R(62, 170, { dh: 4 }), S(70, { hump: 3.4 }), L(76, 130), R(54, 96), S(158, { jump: 1.5, at: 0.26, dh: -3 }), L(92, 62, { r2: 110, bank: 10 }),
  S(120, { zone: 'dust', dh: 2 }), R(70, 90, { zone: 'dust' }), L(64, 76, { zone: 'dust' }), S(80, { zone: 'dust', rough: 0.03 }), R(162, 24, { bales: 'L' }), S(110, { dh: 5 }), L(80, 120, { r2: 74 }), S(60, { hump: 3 }), R(48, 150),
  S(146, { jump: 1.3, at: 0.27, ground: 'tarmac' }), L(52, 180, { ground: 'tarmac' }), ...esses(3, 66, 84, 'R', { ground: 'tarmac' }), S(90, { ground: 'tarmac' }), R(98, 46, { ground: 'tarmac', r2: 90 }), S(END, { ground: 'tarmac' }),
];

/** A friendly first look at snow: open bends, one hairpin with room to slide. */
export const PINE_FROST: readonly Leg[] = [
  S(START), L(52, 120), S(60, { dh: 3 }), R(74, 86), L(58, 98, { dh: 3 }), S(80, { hump: 2.6 }), R(92, 58, { r2: 84 }), S(66, { dh: -4 }), L(46, 110), R(66, 74), S(56), L(152, 27, { bales: 'R' }), S(118, { jump: 0.9, at: 0.3 }),
  R(56, 92), L(80, 64, { dh: -3 }), S(54, { zone: 'bridge', w: 11 }), R(78, 70, { dh: 3 }), S(70), L(48, 130, { ground: 'tarmac' }), S(60, { ground: 'tarmac' }), R(62, 80, { ground: 'tarmac' }), S(END, { ground: 'tarmac' }),
];

/** Rung after rung: seven hairpins, and never the same way in. */
export const ICE_LADDER: readonly Leg[] = [
  S(START), L(174, 23, { bales: 'R' }), S(70, { dh: 3 }), R(28, 60), L(28, 60), S(30), R(180, 24, { dh: 2 }), S(118, { dh: 4, hump: 1.4 }), L(176, 22, { r2: 27, dh: 2 }), R(30, 48), L(30, 48), S(46, { dh: 3 }), R(178, 25, { ground: 'ice' }),
  S(92, { dh: 4 }), L(180, 23, { dh: 2, bales: 'R' }), ...esses(3, 52, 46, 'R'), S(34), R(176, 24, { ground: 'ice' }), S(64, { hump: 2.4 }), L(154, 26, { r2: 38 }), S(70), R(54, 60), S(END),
];

/** A narrow trench of snow: banked like a bob run, through a snow shed, no room for a wide line. */
export const GULLY: readonly Leg[] = [
  S(START), R(62, 56, { bank: 13, w: 12.5 }), L(86, 46, { bank: 15, w: 12.5, dh: 3 }), R(92, 42, { bank: 15, w: 12.5, dh: 3 }), S(50, { w: 12, rocks: 'LR', dh: 3 }), L(110, 34, { bank: 14, w: 12, rocks: 'R' }), S(84, { w: 12, zone: 'tunnel', dh: 2 }), R(58, 50, { bank: 12, w: 12 }),
  ...chicane('R', 32, 44, { w: 12 }), S(48, { hump: 2.8, w: 12 }), L(74, 40, { bank: 13, w: 12, dh: -4 }), R(134, 38, { bank: 16, r2: 28, w: 13, dh: -3 }), S(60, { w: 11.5, rocks: 'L', dh: -3 }), L(66, 58, { bank: 13, w: 12 }), R(64, 52, { bank: 13, w: 12 }), L(98, 44, { bank: 15, w: 12, ground: 'ice' }), S(56, { w: 12 }), R(82, 36, { bank: 13, w: 12, boulder: 'in' }), S(44, { hump: 2 }), L(60, 62, { bank: 12 }), R(40, 80), S(END),
];

/** Ring of ice: three hairpins and a chicane packed into a small space. */
export const IGLOO: readonly Leg[] = [
  S(140, { flex: true }), L(90, 40), S(40, { flex: true }), L(90, 32, { dh: 2 }), S(60, { flex: true, ground: 'ice' }), R(175, 25, { ground: 'ice', dh: 1.5 }), S(90, { flex: true, hump: 1.8 }), L(175, 27, { r2: 38, bales: 'R' }),
  S(60, { flex: true, ground: 'ice' }), ...chicane('L', 40, 34, { dh: -0.5 }), S(50, { flex: true }), L(100, 30, { dh: -2, bales: 'R' }), S(40, { flex: true }), L(80, 32),
];

/** Down off the glacier: steep, slippery and always one gear too fast. */
export const GLACIER: readonly Leg[] = [
  S(START, { dh: -1 }), R(56, 72, { dh: -5 }), S(64, { dh: -9 }), L(168, 25, { dh: -4, bales: 'R', w: 16 }), S(86, { dh: -13 }), R(40, 60, { dh: -5 }), L(40, 60, { dh: -5 }), S(34, { dh: -4 }), R(174, 24, { dh: -4, ground: 'ice', w: 16 }),
  S(60, { dh: -7 }), S(52, { hump: 2.2, dh: -5 }), L(82, 38, { dh: -6 }), S(58, { zone: 'bridge', w: 10, dh: -4 }), R(74, 46, { dh: -5 }), S(104, { jump: 1, at: 0.3, dh: -9 }), L(150, 28, { r2: 22, dh: -4, bales: 'R' }), S(72, { dh: -9, ground: 'ice' }), R(90, 44, { dh: -4 }), L(56, 54, { dh: -3 }), S(48, { dh: -4 }), R(68, 58, { dh: -2 }), S(END, { dh: -1 }),
];

/** Everything at once, in the dark: crests, a hairpin pair, the pass tunnel, wet tarmac to the finish. */
export const SUMMIT: readonly Leg[] = [
  S(START), L(66, 62, { dh: 3 }), R(84, 42, { dh: 4 }), S(68, { hump: 3.8, dh: 3 }), L(96, 36), S(52, { dh: 6, w: 12.5, rocks: 'R' }), R(170, 23, { dh: 2, bales: 'L' }), S(74, { dh: 7, w: 12.5 }), L(164, 24, { dh: 2 }), ...esses(3, 60, 44, 'R', { dh: 2 }), S(128, { jump: 1.2, at: 0.3 }), R(76, 54), L(60, 46, { boulder: 'in' }),
  S(40, { ground: 'tarmac', dh: 1 }), S(110, { zone: 'tunnel', ground: 'tarmac', w: 13, dh: -2 }), L(50, 90, { ground: 'tarmac', dh: -4 }), S(56, { ground: 'tarmac', dh: -7 }), R(118, 40, { r2: 27, ground: 'tarmac', dh: -5, bales: 'L' }), S(66, { ground: 'tarmac', dh: -7 }), L(88, 34, { ground: 'tarmac', dh: -3 }), S(48, { zone: 'bridge', ground: 'tarmac', w: 11 }), R(44, 76, { ground: 'tarmac' }), ...chicane('L', 36, 40, { ground: 'tarmac' }), S(44, { ground: 'tarmac' }), L(66, 70, { ground: 'tarmac', r2: 44 }), S(END, { ground: 'tarmac' }),
];

/** Round the pit: ploughed gravel, a drop to the floor and a hairpin back up. */
export const QUARRY: readonly Leg[] = [
  S(140, { flex: true }), L(84, 50), S(56, { flex: true, dh: -6 }), L(66, 36, { ground: 'loose', dh: -3 }), R(70, 42, { ground: 'loose' }), S(48, { flex: true, ground: 'loose', rough: 0.05 }), L(160, 24, { ground: 'loose', boulder: 'in', dh: 2 }), R(80, 48, { dh: 4 }),
  S(64, { flex: true, hump: 1.8 }), ...chicane('R', 30, 40, { dh: 0.5 }), S(40, { flex: true }), L(110, 34, { r2: 48 }), R(40, 60), S(50, { flex: true, dh: 1.5 }), L(130, 38, { bank: 10 }),
];

/** Long slides on black ice: radii that close up and open out, hardly a straight. */
export const LAKE: readonly Leg[] = [
  S(110, { flex: true }), L(110, 96, { r2: 60 }), S(40, { flex: true }), R(60, 78), L(110, 70, { r2: 120 }), S(70, { flex: true }), R(80, 56, { r2: 90 }), L(150, 48, { r2: 80 }), S(90, { flex: true }), R(50, 84), L(90, 64), S(40, { flex: true }), L(90, 58, { r2: 100 }),
];

/** Short and square under the floodlights: tarmac corners, one ramp, gravel infield. */
export const STADIUM: readonly Leg[] = [
  S(120, { flex: true, zone: 'village' }), L(90, 26, { bank: 0, bales: 'R', zone: 'village' }), S(46, { zone: 'village' }), L(90, 24, { bank: 0, bales: 'R', zone: 'village' }), S(44, { zone: 'village' }), R(90, 25, { bank: 0, zone: 'village' }), S(52, { flex: true, ground: 'loose' }), L(180, 24, { ground: 'loose', bales: 'R' }), S(106, { ground: 'loose', jump: 0.8, at: 0.32 }), R(90, 28, { ground: 'loose' }), S(40), L(90, 26, { bank: 0, zone: 'village' }), S(44, { zone: 'village' }), L(90, 30, { bank: 0, bales: 'R', zone: 'village' }),
];
