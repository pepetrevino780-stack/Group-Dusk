// Roads written for the 80 maps, leg by leg (course.ts): volcano. Fitted with `npm run probe -- fit`.
import { L, R, S, type Leg } from '../course';

/** Up the pass between lava falls, over the saddle with a jump, down the far side. */
export const INFERNO_PASS: readonly Leg[] = [
  S(118), R(60, 70, { dh: 3 }), S(80, { dh: 7 }), L(90, 44, { dh: 3 }), S(50, { dh: 5 }), R(120, 34, { dh: 3, bales: 'L' }), S(60, { dh: 5 }), L(80, 46), S(124, { jump: 1.2, at: 0.29 }),
  R(70, 60, { dh: -3 }), S(24), S(56, { zone: 'bridge', w: 11.5 }), S(24), L(120, 36, { dh: -4 }), S(70, { dh: -7 }), R(100, 50, { dh: -3 }), L(50, 80), S(132),
];

/** Wide open bends through black stone: the calm way into this land. */
export const BLACKSTONE_VALLEY: readonly Leg[] = [
  S(118), L(60, 100), S(80), R(90, 70, { r2: 90 }), S(100, { hump: 2.4 }), L(70, 80), R(50, 90), S(70, { rough: 0.03 }), L(110, 60), S(120, { jump: 0.9, at: 0.3 }), R(100, 56, { r2: 80 }),
  S(60), L(50, 110), S(132),
];

/** The road follows the river of lava and crosses it three times. */
export const LAVA_RIVER: readonly Leg[] = [
  S(118), L(50, 70), S(24), S(58, { zone: 'bridge', w: 11.5 }), S(24), R(100, 46), L(32, 56), R(64, 56), L(32, 56), S(24), S(60, { zone: 'bridge', w: 11.5 }), S(24), L(130, 38, { r2: 56 }),
  S(80, { hump: 2.4 }), R(80, 50), S(60), R(60, 44, { bales: 'L' }), S(24), S(56, { zone: 'bridge', w: 11 }), S(24), L(90, 58), S(116, { jump: 1, at: 0.3 }), L(40, 90), S(132),
];

/** Grey dust to the axles, and nothing ahead but the next marker. */
export const ASHFALL: readonly Leg[] = [
  S(118), R(70, 64), S(90, { zone: 'dust' }), L(110, 44, { zone: 'dust' }), S(70, { rough: 0.05 }), R(60, 60), S(80, { zone: 'dust', hump: 2 }), R(100, 38), L(140, 36, { r2: 54 }),
  S(100, { zone: 'dust', rough: 0.04 }), R(80, 46), L(46, 34, { bales: 'R' }), R(92, 34), L(46, 34), S(60), L(60, 70), S(132),
];

/** Two long caves with a glow at the end, and hairpins between them. */
export const MAGMA_CAVERNS: readonly Leg[] = [
  S(118), L(80, 52, { dh: -3 }), S(24), S(96, { zone: 'tunnel', w: 13 }), S(24), R(150, 30, { bales: 'L' }), S(60), L(150, 32, { bales: 'R', dh: 2 }), S(24), S(100, { zone: 'tunnel', w: 13 }),
  S(24), R(80, 48), S(70, { dh: 5 }), L(60, 60), S(116, { jump: 0.9, at: 0.3 }), R(110, 40), S(24), S(70, { zone: 'tunnel', w: 13 }), S(24), L(60, 80), S(132),
];

/** Round the rim of the crater, once, with the glow on the inside. */
export const CRATER_EDGE: readonly Leg[] = [
  S(140, { flex: true }), L(60, 80, { bank: 6 }), S(60, { flex: true }), L(70, 56), R(50, 60), S(60, { flex: true, hump: 2.4 }), L(80, 50), S(50, { flex: true }), L(60, 70), R(40, 80),
  S(116, { jump: 0.9, at: 0.3 }), L(90, 46), S(50, { flex: true }), L(90, 60),
];

/** Along a glassy ridge: fast, exposed, up and down like a saw. */
export const OBSIDIAN_RIDGE: readonly Leg[] = [
  S(118), R(40, 120), S(120, { dh: 8 }), L(70, 70, { dh: 2 }), S(70, { hump: 3 }), R(110, 48), S(80, { dh: -6 }), L(60, 80), S(130, { jump: 1.2, at: 0.28 }), R(80, 60, { dh: 3 }),
  S(70, { dh: 6 }), L(120, 38, { rocks: 'L' }), R(30, 62, { dh: -2 }), L(60, 62, { dh: -2 }), R(30, 62, { dh: -2 }), S(80, { dh: -6 }), L(50, 90), S(132),
];

/** Into the research station, through its yard, and out in a hurry. */
export const ABANDONED_OUTPOST: readonly Leg[] = [
  S(118), L(70, 56), S(80), R(90, 30, { bank: 0 }), S(60, { ground: 'tarmac' }), L(90, 28, { bank: 0, bales: 'R', ground: 'tarmac' }), S(70, { ground: 'tarmac' }),
  L(90, 30, { bank: 0, ground: 'tarmac' }), S(40), R(44, 32, { bales: 'L' }), L(88, 32), R(44, 32), S(24), S(64, { zone: 'tunnel', w: 13 }), S(24), R(120, 36), S(124, { jump: 1, at: 0.29 }),
  R(70, 60), S(60, { rough: 0.04 }), L(130, 34, { bales: 'R' }), S(70), R(60, 80), S(132),
];

/** Hairpin on hairpin to the shoulder of the volcano, then straight down. */
export const FIRE_MOUNTAIN: readonly Leg[] = [
  S(118), L(60, 60, { dh: 4 }), S(60, { dh: 6 }), R(160, 27, { dh: 3, bales: 'L' }), S(70, { dh: 7 }), L(160, 27, { dh: 3, bales: 'R' }), S(70, { dh: 7 }), R(150, 28, { dh: 3, bales: 'L' }),
  S(60, { dh: 5 }), L(80, 46), S(50, { hump: 2.4 }), L(70, 60, { dh: -4 }), S(120, { dh: -12 }), R(70, 80, { dh: -6 }), S(130, { jump: 1.2, at: 0.28 }), L(60, 90, { dh: -5 }),
  S(80, { dh: -7 }), R(40, 110), S(132),
];

/** The mountain is awake: everything this land has, one after the other. */
export const ERUPTION_RALLY: readonly Leg[] = [
  S(118), R(80, 50), S(70, { dh: 5 }), L(100, 40, { dh: 2 }), S(24), S(60, { zone: 'bridge', w: 11.5 }), S(24), R(140, 32, { bales: 'L' }), S(80, { zone: 'dust', rough: 0.03 }), L(80, 56),
  S(24), S(80, { zone: 'tunnel', w: 13 }), S(24), L(90, 40, { dh: 3 }), S(130, { jump: 1.3, at: 0.28 }), R(110, 44), L(33, 50, { dh: -2 }), R(66, 50, { dh: -2 }), L(33, 50, { dh: -2 }), S(24),
  S(56, { zone: 'bridge', w: 11 }), S(24), R(120, 34), S(80, { dh: -6 }), L(150, 36, { r2: 50 }), S(60), R(60, 80), S(132),
];
