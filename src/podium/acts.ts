// What the drivers do on the podium: one act per rival and place, as key poses in degrees. Pure data and
// sampling; figure.ts turns the numbers into joints.
import type { RivalId } from '../game/grudge';

/** Channels of a pose. Arms: o = out to the side, f = forward / up, r = turn of the upper arm, b = elbow.
 *  L / R are the driver's own left and right; + means the same movement on both sides. */
export const CH = [
  'up', 'crouch', 'turn', 'side',
  'lean', 'twist', 'tilt', 'nod', 'look', 'winner', 'cock',
  'Lo', 'Lf', 'Lr', 'Lb', 'Ro', 'Rf', 'Rr', 'Rb',
  'lf', 'lk', 'rf', 'rk', 'spread',
  // p = palm turned (0 = facing the body, + = knuckles forward), g = grip (0 open, 1 fist), i = index finger out
  'Lp', 'Lg', 'Li', 'Rp', 'Rg', 'Ri',
  // Hips to the side (m), and the left hand on the cup too (0..1)
  'shift', 'both',
] as const;
export type Channel = (typeof CH)[number];
const IX = Object.fromEntries(CH.map((c, i) => [c, i])) as Record<Channel, number>;
export const N_CH = CH.length;
export const channel = (c: Channel): number => IX[c];

export type Arm = readonly [out: number, fwd: number, roll: number, bend: number, palm?: number, grip?: number, index?: number];
export type Mood = 'smile' | 'shout' | 'flat' | 'sad' | 'grin' | 'proud';
type Osc = readonly [Channel, amp: number, hz: number, phase?: number];

export interface Key extends Partial<Record<Channel, number>> {
  t: number;
  L?: Arm;
  R?: Arm;
  /** Both arms the same. */
  B?: Arm;
  /** Small repeated movement until the next key. */
  osc?: readonly Osc[];
  mood?: Mood;
}

export interface Act {
  keys: readonly Key[];
  /** Starts again from this time once it reaches `end`. */
  loop: number;
  end: number;
  mood: Mood;
  /** In the right hand. */
  prop?: 'cup' | 'bottle';
  /** In the left hand. */
  left?: 'bottle';
  /** Seconds in which the bottle sprays. */
  spray?: readonly [number, number];
  line?: string;
}

// Arm poses: out, forward, roll, elbow, palm, grip, index finger
const REST: Arm = [7, 3, 0, 16, 26, 0.24];
/** Open hands up, palms to the crowd. */
const HIGH: Arm = [150, 0, 0, 14, -82, 0.04];
const FISTS: Arm = [146, 4, 0, 34, -60, 1];
// Raised through the front, `out` turns the arm back over the shoulder: negative keeps it off the face.
const POINT_UP: Arm = [-9, 174, 0, 6, -30, 1, 1];
const FIST_UP: Arm = [100, 14, -86, 74, 10, 1];
const FLEX: Arm = [92, 0, -90, 112, 20, 1];
const HIP: Arm = [42, -18, 62, 92, 62, 0.6];
const HEAD: Arm = [96, 40, -78, 138, 40, 0.3];
const CHEST: Arm = [22, 38, 62, 118, 60, 1];
const HEART: Arm = [16, 30, 66, 112, 78, 0.12];
const CLAP: Arm = [6, 52, 34, 58, 4, 0.08];
const CROSS_L: Arm = [14, 42, 74, 92, 60, 0.3];
const CROSS_R: Arm = [12, 34, 78, 98, 60, 0.3];
const WAVE: Arm = [70, 28, -84, 92, -60, 0.04];
const WATCH: Arm = [14, 48, 66, 96, 74, 0.7];
const CHIN: Arm = [4, 58, 26, 128, 60, 0.7];
/** Straight at somebody. */
const AT: Arm = [6, 92, 0, 6, 70, 1, 1];
const THUMB: Arm = [26, 58, 6, 62, 0, 0.94];
const SALUTE: Arm = [74, 42, -72, 132, 34, 0.7, 1];
const SHH: Arm = [20, 62, 44, 134, 34, 1, 1];
/** Cup beside the shoulder, high in one hand, and high in the middle for two hands. */
const CUP_LOW: Arm = [28, 16, -2, 92, 0, 0.62];
const CUP_UP: Arm = [-26, 160, 0, 16, 0, 0.62];
const CUP_MID: Arm = [17, 146, 18, 34, 0, 0.62];
const CUP_SHOW: Arm = [6, 24, 22, 72, 0, 0.62];
const BACK: Arm = [16, -34, 40, 64, 50, 0.5];
const SHRUG: Arm = [34, 26, -46, 96, -70, 0.05];

const bounce = (amp = 0.05, hz = 2.6): Osc => ['up', amp, hz];

type Acts = Readonly<Record<1 | 2 | 3, Act>>;

export const RIVAL_ACTS: Readonly<Record<RivalId, Acts>> = {
  // Loud and cocky: shows the cup to everybody, flexes, points, stamps.
  roxy: {
    1: {
      mood: 'shout', loop: 0.5, end: 8.6, prop: 'cup', line: 'Told you to move.',
      keys: [
        { t: 0, crouch: 0.16, R: CUP_SHOW, L: [10, 30, 20, 70, 0, 0.5], both: 1, mood: 'grin' },
        { t: 0.5, R: CUP_MID, L: CUP_MID, both: 1, nod: -14, spread: 11, osc: [bounce(0.045, 2.1)] },
        { t: 2.1, R: CUP_UP, L: FLEX, twist: 16, look: 10, spread: 12, crouch: 0.04, shift: -0.03, mood: 'grin', osc: [['Lb', 9, 1.7]] },
        { t: 3.7, R: CUP_LOW, L: CHEST, lean: -4, nod: -8, cock: 6, spread: 11, shift: 0.035, mood: 'proud', osc: [['Lb', 20, 2.8]] },
        { t: 5.1, R: CUP_LOW, L: AT, twist: -14, look: 8, lean: 5, spread: 11, mood: 'grin', osc: [['Lf', 5, 2.2]] },
        { t: 6.5, R: CUP_UP, L: HIP, twist: -8, nod: -12, spread: 11, shift: -0.035, mood: 'proud' },
        { t: 8, crouch: 0.13, R: CUP_SHOW, L: [10, 30, 20, 70, 0, 0.5], both: 1, mood: 'grin' },
      ],
    },
    2: {
      mood: 'proud', loop: 0.8, end: 7.8, line: 'Second is just first with traffic.',
      keys: [
        { t: 0, B: REST },
        { t: 0.8, R: FIST_UP, L: HIP, nod: -6, spread: 9, shift: 0.03, mood: 'grin', osc: [['Rb', 14, 2]] },
        { t: 2.3, L: CROSS_L, R: CROSS_R, lean: -4, nod: -4, cock: 7, spread: 9, shift: -0.02 },
        { t: 3.9, L: CROSS_L, R: CROSS_R, winner: 58, nod: 5, lean: -4, spread: 9, shift: -0.02, osc: [['cock', 4, 1]] },
        { t: 5.2, R: [18, 52, 60, 104, 50, 0.12], L: HIP, look: 20, nod: 6, spread: 9, osc: [['Rb', 11, 3]] },
        { t: 6.5, R: WAVE, L: HIP, look: -8, cock: -6, spread: 9, shift: 0.03, mood: 'smile', osc: [['Rr', 15, 1.9]] },
      ],
    },
    3: {
      mood: 'shout', loop: 1.4, end: 8.4, line: 'Somebody fix this step. I broke it.',
      keys: [
        { t: 0, B: REST },
        { t: 0.5, rf: -28, rk: 40, B: [24, -20, 0, 40, 20, 1], lean: 8, mood: 'grin' },
        { t: 0.72, rf: 48, rk: 8, B: [34, 20, 0, 30, 0, 1], lean: -4, mood: 'grin' },
        { t: 1.4, B: SHRUG, nod: 12, cock: 8, spread: 8, mood: 'grin' },
        { t: 2.5, B: FLEX, twist: 20, look: 14, spread: 12, crouch: 0.05, osc: [['Lb', 9, 1.8], ['Rb', 9, 1.8]] },
        { t: 3.9, B: FISTS, nod: -14, spread: 12, osc: [bounce(0.06, 2.3), ['Lb', 14, 2.3], ['Rb', 14, 2.3]] },
        { t: 5.4, R: AT, L: HIP, winner: 60, lean: 5, spread: 9, mood: 'grin', osc: [['Rf', 7, 2.4]] },
        { t: 7, R: FIST_UP, L: CHEST, nod: -8, spread: 11, shift: 0.03, osc: [['Rb', 12, 2.2]] },
      ],
    },
  },
  // Exact and polite: watch, one small bow, the cup held level.
  silas: {
    1: {
      mood: 'proud', loop: 0.5, end: 9.2, prop: 'cup', line: 'Right on schedule.',
      keys: [
        { t: 0, R: CUP_LOW, L: REST },
        { t: 0.5, R: CUP_LOW, L: WATCH, nod: 22, look: 12, mood: 'flat' },
        { t: 1.9, R: CUP_LOW, L: REST, nod: -3, mood: 'smile' },
        { t: 2.7, R: CUP_SHOW, L: [10, 30, 20, 70, 0, 0.5], both: 1, nod: 10, mood: 'smile' },
        { t: 4, R: CUP_UP, L: BACK, nod: -8, shift: -0.02, osc: [['twist', 5, 0.5]] },
        { t: 6, R: CUP_LOW, L: HEART, lean: 18, nod: 10, mood: 'smile' },
        { t: 7.2, R: CUP_LOW, L: WAVE, look: 12, nod: -3, osc: [['Lr', 10, 1.3]] },
      ],
    },
    2: {
      mood: 'smile', loop: 0.6, end: 7.8, line: 'I know exactly where I lost it.',
      keys: [
        { t: 0, B: REST },
        { t: 0.6, B: CLAP, winner: 42, shift: 0.02, osc: [['Lo', 11, 2.1], ['Ro', 11, 2.1]] },
        { t: 2.6, R: [4, 62, 34, 126, 40, 1, 1], L: BACK, nod: 6, cock: 5, mood: 'proud' },
        { t: 3.9, R: [82, 30, -80, 98, 0, 1, 1], L: BACK, nod: -4, look: -14, mood: 'proud', osc: [['Rr', 9, 1.6]] },
        { t: 5.2, R: WAVE, L: BACK, look: -8, nod: -2, shift: -0.02, osc: [['Rr', 11, 1.5]] },
        { t: 7, B: REST, nod: 8 },
      ],
    },
    3: {
      mood: 'smile', loop: 0.6, end: 8.6, line: 'My watch must be wrong.',
      keys: [
        { t: 0, B: REST },
        { t: 0.6, L: WATCH, R: REST, nod: 26, look: 10, mood: 'flat' },
        { t: 1.6, L: WATCH, R: [6, 50, 62, 92, 60, 1, 1], nod: 28, look: 10, mood: 'flat', osc: [['Rb', 11, 3.4]] },
        { t: 2.9, B: SHRUG, look: 0, cock: 8, nod: -4, mood: 'grin' },
        { t: 4, R: FIST_UP, L: REST, nod: -8, spread: 7, osc: [['Rb', 13, 1.8], ['up', 0.02, 1.8]] },
        { t: 5.6, B: HIGH, nod: -10, spread: 7, mood: 'grin', osc: [['twist', 7, 0.9]] },
        { t: 7.2, B: CLAP, winner: 30, osc: [['Lo', 11, 2.1], ['Ro', 11, 2.1]] },
      ],
    },
  },
  // Serious, competitive, a bit of a rebel: short sharp moves, a finger on the lips, one fist.
  wren: {
    1: {
      mood: 'proud', loop: 0.45, end: 8.4, prop: 'cup', line: 'Nobody saw how I did it. Good.',
      keys: [
        { t: 0, crouch: 0.1, R: CUP_LOW, L: [20, 20, 0, 70, 0, 1], mood: 'flat' },
        { t: 0.45, R: CUP_UP, L: FIST_UP, nod: -8, spread: 9, twist: -8, mood: 'shout' },
        { t: 1.8, R: CUP_UP, L: HIP, nod: -4, cock: 7, spread: 8, shift: 0.035, osc: [['Rf', 4, 0.9]] },
        { t: 3.4, R: CUP_LOW, L: SHH, look: -10, nod: 6, cock: -6, shift: -0.02 },
        { t: 5, R: CUP_LOW, L: [74, 42, -72, 132, 34, 0.7, 1], look: 8, nod: -4, spread: 8, mood: 'grin' },
        { t: 5.7, R: CUP_LOW, L: [84, 52, -70, 84, 10, 0.7, 1], look: 8, nod: -6, spread: 8, mood: 'grin' },
        { t: 6.8, R: CUP_SHOW, L: BACK, nod: 12, spread: 8, shift: 0.03 },
        { t: 7.9, crouch: 0.08, R: CUP_LOW, L: [20, 20, 0, 70, 0, 1] },
      ],
    },
    2: {
      mood: 'proud', loop: 0.5, end: 7.8, line: 'Nice view from up here, too.',
      keys: [
        { t: 0, B: REST },
        { t: 0.5, R: FIST_UP, L: REST, nod: -5, spread: 7, osc: [['Rb', 12, 1.8]] },
        { t: 2, B: BACK, winner: 66, lean: 8, nod: 4, shift: 0.02 },
        { t: 2.9, B: BACK, winner: 74, lean: 20, crouch: 0.05, nod: -8, cock: 6, mood: 'grin' },
        { t: 4.2, L: CROSS_L, R: CROSS_R, lean: -3, nod: -5, cock: -6, spread: 8, shift: -0.03 },
        { t: 5.8, R: SALUTE, L: HIP, look: -8, nod: -3, spread: 7, mood: 'grin' },
        { t: 6.5, R: [84, 52, -70, 84, 10, 0.7, 1], L: HIP, look: -8, nod: -6, spread: 7, mood: 'grin' },
      ],
    },
    3: {
      mood: 'grin', loop: 1.2, end: 8.4, line: 'I like this step. It is closest to the trees.',
      keys: [
        { t: 0, B: REST },
        { t: 0.6, crouch: 0.3, lean: 14, B: [18, 40, 0, 40, 20, 0.4] },
        { t: 1.2, crouch: 0.4, lean: 20, L: CHIN, R: [14, 58, 20, 40, 40, 0.4], spread: 14, cock: 10, mood: 'proud' },
        { t: 2.8, crouch: 0.4, lean: 20, L: CHIN, R: AT, spread: 14, winner: 30, cock: 8 },
        { t: 4, crouch: 0, R: FIST_UP, L: FIST_UP, nod: -8, spread: 9, mood: 'shout', osc: [['Rb', 14, 2.2], ['Lb', 14, 2.2, 0.5], ['up', 0.03, 2.2]] },
        { t: 5.6, R: WAVE, L: HIP, cock: 8, spread: 8, shift: 0.03, osc: [['Rr', 16, 2.1]] },
        { t: 7.2, B: SHRUG, cock: -7, look: -10, spread: 8 },
      ],
    },
  },
  // A party on two legs: dances on every step.
  juno: {
    1: {
      mood: 'shout', loop: 0.2, end: 8.2, prop: 'cup', left: 'bottle', spray: [3.6, 6.4], line: 'LOUDER! I cannot hear you!',
      keys: [
        { t: 0, crouch: 0.12, R: CUP_LOW, L: [28, 16, -2, 92, 0, 0.7] },
        { t: 0.2, R: CUP_UP, L: [60, 50, -50, 80, 0, 0.7], crouch: 0.06, spread: 10, osc: [['up', 0.055, 2.3], ['twist', 12, 1.15], ['Lf', 16, 1.15]] },
        { t: 2.1, R: CUP_LOW, L: [40, 60, -40, 96, 0, 0.7], twist: -26, look: 22, cock: 10, spread: 13, crouch: 0.06, shift: 0.04, mood: 'grin', osc: [['nod', 8, 2.3]] },
        { t: 3.2, R: CUP_UP, L: [10, 74, 10, 66, 0, 0.7], crouch: 0.06, spread: 12, osc: [['Lb', 16, 4.4]] },
        { t: 3.9, R: CUP_UP, L: [8, 98, 6, 26, 0, 0.7], twist: 18, lean: -6, spread: 12, osc: [['up', 0.03, 2.3]] },
        { t: 5.2, R: CUP_UP, L: [8, 98, 6, 26, 0, 0.7], twist: -20, lean: -6, spread: 12, osc: [['up', 0.03, 2.3]] },
        { t: 6.6, R: CUP_UP, L: [140, 10, 0, 20, 0, 0.7], nod: -14, spread: 10, osc: [['up', 0.06, 2.3]] },
      ],
    },
    2: {
      mood: 'smile', loop: 0.3, end: 7.2, line: 'So close! Again! Again!',
      keys: [
        { t: 0, B: REST },
        { t: 0.3, L: [40, 34, 0, 74, 20, 1], R: [40, 34, 0, 74, 20, 1], crouch: 0.08, spread: 10, osc: [['Lb', 26, 2.3], ['Rb', 26, 2.3, 0.5], ['up', 0.04, 2.3], ['nod', 9, 2.3]] },
        { t: 2.4, L: WAVE, R: HIP, tilt: 7, crouch: 0.05, spread: 12, shift: 0.04, osc: [['Lr', 18, 2.3], ['cock', 7, 1.15]] },
        { t: 4.1, B: [10, 82, 0, 30, 60, 1, 1], winner: 60, spread: 8, mood: 'grin', osc: [['Lb', 12, 2.2], ['Rb', 12, 2.2, 0.5]] },
        { t: 5.6, B: HIGH, nod: -8, spread: 8, osc: [['up', 0.045, 2.3], ['twist', 8, 1.15]] },
      ],
    },
    3: {
      mood: 'grin', loop: 0.4, end: 7.8, line: 'Still getting the loudest cheer!',
      keys: [
        { t: 0, B: REST },
        { t: 0.4, B: HIGH, nod: -12, spread: 10, mood: 'shout', osc: [['up', 0.06, 2.3], ['twist', 9, 1.15]] },
        { t: 2.1, L: [70, 70, -90, 116, 40, 0.06], R: HIP, lean: 4, cock: 14, look: 22, spread: 9, shift: 0.03 },
        { t: 3.2, R: [70, 70, -90, 116, 40, 0.06], L: HIP, lean: 4, cock: -14, look: -22, spread: 9, shift: -0.03 },
        { t: 4.4, L: [40, 34, 0, 74, 20, 1], R: [40, 34, 0, 74, 20, 1], crouch: 0.07, spread: 11, osc: [['Lb', 26, 2.3], ['Rb', 26, 2.3, 0.5], ['up', 0.04, 2.3], ['twist', 12, 1.15]] },
        { t: 6.3, R: WAVE, L: WAVE, cock: 6, spread: 10, mood: 'smile', osc: [['Rr', 18, 2.3], ['Lr', 18, 2.3]] },
      ],
    },
  },
  // Seventy-one, composed and in no hurry: everything small, exact and meant.
  greta: {
    1: {
      mood: 'smile', loop: 0.6, end: 9.4, prop: 'cup', line: 'Not bad for seventy-one, hm?',
      keys: [
        { t: 0, R: CUP_LOW, L: REST, lean: 3 },
        { t: 0.6, R: CUP_SHOW, L: [10, 30, 20, 70, 0, 0.5], both: 1, lean: 2, nod: 12, mood: 'proud' },
        { t: 2.4, R: CUP_UP, L: HIP, lean: -3, nod: -9, shift: -0.02, mood: 'proud', osc: [['Rf', 3, 0.7]] },
        { t: 4.6, R: CUP_LOW, L: [72, 24, -84, 86, -50, 0.12], lean: 2, look: 10, osc: [['Lr', 10, 0.9]] },
        { t: 6.6, R: CUP_LOW, L: HEART, lean: 6, nod: 7 },
        { t: 8, R: CUP_LOW, L: [30, 70, 20, 118, 40, 0.8, 1], lean: 2, nod: -2, cock: 5, mood: 'proud' },
      ],
    },
    2: {
      mood: 'smile', loop: 0.6, end: 7.8, line: 'Silver. Matches my hair, dear.',
      keys: [
        { t: 0, B: REST, lean: 4 },
        { t: 0.6, B: CLAP, winner: 44, lean: 3, osc: [['Lo', 10, 1.4], ['Ro', 10, 1.4], ['nod', 3, 0.7]] },
        { t: 2.8, R: [44, 58, -40, 128, 40, 0.12], L: HIP, look: -12, cock: 9, lean: 2, mood: 'proud', osc: [['Rb', 6, 1.5]] },
        { t: 4.5, R: [72, 24, -84, 86, -50, 0.12], L: BACK, look: -6, lean: 1, shift: 0.02, osc: [['Rr', 10, 1]] },
        { t: 6.6, B: REST, lean: 4, nod: 8 },
      ],
    },
    3: {
      mood: 'smile', loop: 0.5, end: 8.4, line: 'My knees voted for the lowest step.',
      keys: [
        { t: 0, B: REST, lean: 5 },
        { t: 0.5, R: BACK, L: REST, lean: 14, nod: 6, mood: 'flat' },
        { t: 1.5, B: BACK, lean: -10, nod: -10, mood: 'flat' },
        { t: 2.5, B: SHRUG, lean: 2, cock: 7 },
        { t: 3.6, R: FIST_UP, L: HIP, lean: -1, nod: -7, shift: 0.02, mood: 'grin', osc: [['Rb', 10, 1.5]] },
        { t: 5.2, B: [128, 6, 0, 30, -70, 0.06], lean: -2, nod: -8, mood: 'grin', osc: [['twist', 5, 0.8]] },
        { t: 6.8, R: THUMB, L: HIP, winner: 46, lean: 3 },
      ],
    },
  },
};

/** The player: helmet on, so the body does the talking. */
export const PLAYER_ACTS: Acts = {
  1: {
    mood: 'smile', loop: 0.5, end: 9, prop: 'cup',
    keys: [
      { t: 0, crouch: 0.14, R: CUP_SHOW, L: [10, 30, 20, 70, 0, 0.5], both: 1 },
      { t: 0.5, R: CUP_MID, L: CUP_MID, both: 1, nod: -14, spread: 9, osc: [bounce(0.05, 2.2)] },
      { t: 2.3, L: POINT_UP, R: CUP_LOW, nod: -10, look: 12, tilt: 4, spread: 8, shift: 0.03 },
      { t: 3.6, L: HIGH, R: CUP_UP, nod: -16, spread: 10, osc: [bounce(0.055, 2.4)] },
      { t: 5.2, L: WAVE, R: CUP_UP, nod: -8, twist: 8, spread: 9, osc: [['Lr', 17, 1.9], ['twist', 6, 0.7]] },
      { t: 6.9, L: CHEST, R: CUP_LOW, nod: 6, spread: 8, osc: [['Lb', 15, 2.4]] },
      { t: 8.4, crouch: 0.12, R: CUP_SHOW, L: [10, 30, 20, 70, 0, 0.5], both: 1 },
    ],
  },
  2: {
    mood: 'smile', loop: 0.5, end: 7.4,
    keys: [
      { t: 0, B: REST },
      { t: 0.5, R: FIST_UP, L: REST, nod: -6, spread: 7, osc: [['Rb', 16, 2], ['up', 0.02, 2]] },
      { t: 2.2, B: CLAP, winner: 46, shift: 0.02, osc: [['Lo', 11, 2.3], ['Ro', 11, 2.3]] },
      { t: 4, R: WAVE, L: HIP, look: -14, shift: 0.03, osc: [['Rr', 17, 2]] },
      { t: 5.9, R: THUMB, L: HIP, nod: 5, shift: -0.02 },
    ],
  },
  3: {
    mood: 'smile', loop: 0.5, end: 7.8,
    keys: [
      { t: 0, B: REST },
      { t: 0.5, B: HIGH, nod: -12, spread: 9, osc: [bounce(0.055, 2.4)] },
      { t: 2.1, R: WAVE, L: HIP, look: -10, cock: 5, spread: 8, osc: [['Rr', 18, 2.2]] },
      { t: 3.7, R: [16, 78, 0, 50, 60, 1, 1], L: REST, winner: 44, spread: 7 },
      { t: 5, B: FISTS, nod: -10, spread: 10, osc: [['Lb', 16, 2.4], ['Rb', 16, 2.4], ['up', 0.03, 2.4]] },
      { t: 6.6, B: HIP, nod: 4, spread: 8, shift: 0.02 },
    ],
  },
};

/** Everyone else, by temper: 0 cheerful, 1 cool, 2 shy. */
export const FILLER_ACTS: readonly Acts[] = [
  {
    1: { mood: 'shout', prop: 'cup', loop: 0.4, end: 7, keys: [{ t: 0, crouch: 0.12, L: REST, R: CUP_LOW }, { t: 0.4, L: HIGH, R: CUP_UP, nod: -14, spread: 9, osc: [bounce(0.06, 2.4)] }, { t: 2.2, L: WAVE, R: CUP_LOW, shift: 0.03, mood: 'grin', osc: [['Lr', 18, 2.2]] }, { t: 3.9, R: CUP_MID, L: CUP_MID, both: 1, nod: -12, spread: 9 }, { t: 5.6, L: FIST_UP, R: CUP_UP, nod: -8, spread: 9, mood: 'grin', osc: [['Lb', 13, 2.1]] }] },
    2: { mood: 'smile', loop: 0.4, end: 6.4, keys: [{ t: 0, B: REST }, { t: 0.4, R: WAVE, L: REST, shift: 0.02, osc: [['Rr', 18, 2.2]] }, { t: 2.2, B: CLAP, winner: 40, osc: [['Lo', 11, 2.4], ['Ro', 11, 2.4]] }, { t: 4.2, R: FIST_UP, L: HIP, nod: -6, spread: 7, mood: 'grin', osc: [['Rb', 14, 2]] }] },
    3: { mood: 'grin', loop: 0.4, end: 6.8, keys: [{ t: 0, B: REST }, { t: 0.4, B: HIGH, nod: -10, spread: 9, mood: 'shout', osc: [bounce(0.055, 2.4)] }, { t: 2.1, R: WAVE, L: HIP, shift: 0.03, osc: [['Rr', 18, 2.2]] }, { t: 3.9, B: FISTS, spread: 9, osc: [['Lb', 15, 2.3], ['Rb', 15, 2.3]] }, { t: 5.5, B: CLAP, winner: 30, mood: 'smile', osc: [['Lo', 11, 2.3], ['Ro', 11, 2.3]] }] },
  },
  {
    1: { mood: 'proud', prop: 'cup', loop: 0.5, end: 7.8, keys: [{ t: 0, L: REST, R: CUP_LOW }, { t: 0.5, L: POINT_UP, R: CUP_LOW, nod: -8, spread: 7 }, { t: 2.2, L: HIP, R: CUP_UP, nod: -8, look: 12, spread: 8, shift: -0.03 }, { t: 4.4, L: HIP, R: CUP_LOW, nod: 4, look: -12, cock: 5, spread: 8, shift: 0.03, mood: 'grin' }, { t: 6, L: SALUTE, R: CUP_LOW, nod: -3, spread: 7 }] },
    2: { mood: 'proud', loop: 0.6, end: 7, keys: [{ t: 0, B: REST }, { t: 0.6, R: FIST_UP, L: HIP, nod: -4, spread: 7 }, { t: 2.2, B: HIP, winner: 50, nod: 4, spread: 8, shift: 0.03 }, { t: 3.9, L: CROSS_L, R: CROSS_R, nod: -4, cock: 5, spread: 8, mood: 'smile' }, { t: 5.6, R: SALUTE, L: HIP, spread: 7, mood: 'smile' }] },
    3: { mood: 'grin', loop: 0.6, end: 7.2, keys: [{ t: 0, B: REST }, { t: 0.6, B: FLEX, twist: 14, spread: 10, osc: [['Lb', 8, 1.8], ['Rb', 8, 1.8]] }, { t: 2.4, R: WAVE, L: HIP, look: 10, spread: 8, shift: 0.03, osc: [['Rr', 15, 2]] }, { t: 4.2, R: FIST_UP, L: HIP, nod: -8, spread: 8, mood: 'shout', osc: [['Rb', 14, 2.1]] }, { t: 5.8, L: CROSS_L, R: CROSS_R, winner: 30, spread: 8, mood: 'proud' }] },
  },
  {
    1: { mood: 'smile', prop: 'cup', loop: 0.6, end: 8, keys: [{ t: 0, L: REST, R: CUP_LOW }, { t: 0.6, R: CUP_SHOW, L: [10, 30, 20, 70, 0, 0.5], both: 1, nod: 14 }, { t: 2.6, L: [50, 24, -70, 96, -50, 0.1], R: CUP_LOW, look: 8, osc: [['Lr', 12, 1.8]] }, { t: 4.4, L: HEART, R: CUP_UP, nod: -6, spread: 7, mood: 'grin' }, { t: 6.4, L: REST, R: CUP_LOW, nod: 6, cock: 5 }] },
    2: { mood: 'smile', loop: 0.6, end: 7, keys: [{ t: 0, B: REST }, { t: 0.6, B: CLAP, winner: 46, osc: [['Lo', 9, 1.9], ['Ro', 9, 1.9]] }, { t: 2.6, R: [50, 24, -70, 96, -50, 0.1], L: BACK, look: -8, osc: [['Rr', 11, 1.8]] }, { t: 4.4, B: BACK, nod: 8, cock: 5 }, { t: 5.6, R: [84, 22, -80, 88, 10, 1], L: BACK, nod: -4, osc: [['Rb', 9, 1.8]] }] },
    3: { mood: 'smile', loop: 0.6, end: 7, keys: [{ t: 0, B: REST }, { t: 0.6, B: [128, 6, 0, 36, -70, 0.06], nod: -8, spread: 7, mood: 'grin', osc: [bounce(0.03, 2)] }, { t: 2.4, R: [50, 24, -70, 96, -50, 0.1], L: BACK, osc: [['Rr', 14, 2]] }, { t: 4.2, R: THUMB, L: REST, nod: 4, cock: 5, mood: 'grin' }, { t: 5.6, B: CLAP, winner: 36, osc: [['Lo', 9, 2], ['Ro', 9, 2]] }] },
  },
];

/** Beside the podium: applause (fourth and lower, marshals). */
export const CLAP_ACT: Act = {
  mood: 'smile', loop: 0.3, end: 6,
  keys: [{ t: 0, B: REST }, { t: 0.3, B: CLAP, osc: [['Lo', 11, 2.2], ['Ro', 11, 2.2], ['nod', 3, 1.1]] }, { t: 3.4, B: [10, 74, 26, 60, 4, 0.08], nod: -8, mood: 'grin', osc: [['Lo', 11, 2.5], ['Ro', 11, 2.5]] }, { t: 5.2, B: CLAP, osc: [['Lo', 11, 2.2], ['Ro', 11, 2.2]] }],
};
/** Nothing to do but be looked at: the page where the player's driver is put together. */
export const IDLE_ACT: Act = {
  mood: 'smile', loop: 0.6, end: 17,
  keys: [{ t: 0, B: REST }, { t: 0.6, B: REST, nod: -2 }, { t: 4.6, L: HIP, R: REST, shift: 0.025, look: -7, mood: 'proud' }, { t: 8.2, R: THUMB, L: HIP, nod: 4, cock: 4, mood: 'grin' }, { t: 10.4, B: HIP, shift: -0.02, nod: -4, spread: 7 }, { t: 13.8, R: WAVE, L: REST, look: 4, mood: 'grin', osc: [['Rr', 17, 1.9]] }, { t: 16.2, B: REST }],
};
/** Just missed it. */
export const NEAR_ACT: Act = {
  mood: 'flat', loop: 1.8, end: 6.6,
  keys: [{ t: 0, B: REST }, { t: 0.4, R: HEAD, L: REST, nod: 20 }, { t: 1.8, B: HIP, winner: 20, shift: 0.02, osc: [['look', 6, 1.2]] }, { t: 3.2, B: CLAP, winner: 24, mood: 'smile', osc: [['Lo', 11, 2.1], ['Ro', 11, 2.1]] }, { t: 5.6, B: HIP, nod: 4 }],
};

const STAND = new Float32Array(N_CH);
for (const [c, v] of [['Lo', REST[0]], ['Lf', REST[1]], ['Lr', REST[2]], ['Lb', REST[3]], ['Lp', 26], ['Lg', 0.24], ['Ro', REST[0]], ['Rf', REST[1]], ['Rr', REST[2]], ['Rb', REST[3]], ['Rp', 26], ['Rg', 0.24], ['spread', 4]] as const) STAND[IX[c]] = v;

interface Track {
  t: Float32Array;
  pose: Float32Array[];
}
const cache = new WeakMap<Act, Track>();

function track(a: Act): Track {
  let tr = cache.get(a);
  if (tr) return tr;
  const pose = a.keys.map((k) => {
    const p = STAND.slice();
    const arm = (s: 'L' | 'R', v: Arm | undefined): void => {
      if (!v) return;
      p[IX[`${s}o`]] = v[0];
      p[IX[`${s}f`]] = v[1];
      p[IX[`${s}r`]] = v[2];
      p[IX[`${s}b`]] = v[3];
      p[IX[`${s}p`]] = v[4] ?? 0;
      p[IX[`${s}g`]] = v[5] ?? 0.22;
      p[IX[`${s}i`]] = v[6] ?? 0;
    };
    arm('L', k.L ?? k.B);
    arm('R', k.R ?? k.B);
    for (const c of CH) if (k[c] !== undefined) p[IX[c]] = k[c] ?? 0;
    return p;
  });
  tr = { t: Float32Array.from(a.keys.map((k) => k.t)), pose };
  cache.set(a, tr);
  return tr;
}

/** Time inside the act, after looping. */
export const actTime = (a: Act, t: number): number => (t < a.end ? Math.max(0, t) : a.loop + ((t - a.loop) % (a.end - a.loop)));

/** Not everything moves at once: the head goes first, then the trunk, the arms, the forearms and the hands. */
const LATE: Readonly<Record<string, number>> = { nod: 0, look: 0, winner: 0, cock: 0, Lo: 0.07, Lf: 0.07, Lr: 0.07, Ro: 0.07, Rf: 0.07, Rr: 0.07, Lb: 0.11, Rb: 0.11, Lp: 0.13, Rp: 0.13, Lg: 0.14, Rg: 0.14, Li: 0.14, Ri: 0.14, both: 0.07 };
const GROUPS: ReadonlyArray<readonly [late: number, channels: readonly number[]]> = (() => {
  const m = new Map<number, number[]>();
  CH.forEach((c, i) => {
    // Feet, knees and the height of the body stay together, or the soles would slide
    const d = ['up', 'crouch', 'turn', 'side', 'lf', 'lk', 'rf', 'rk', 'spread', 'shift'].includes(c) ? 0.03 : (LATE[c] ?? 0.04);
    m.set(d, [...(m.get(d) ?? []), i]);
  });
  return [...m.entries()];
})();
/** Channels that swing a little past the new pose and settle. */
const SETTLE = new Set(['lean', 'twist', 'tilt', 'nod', 'look', 'cock', 'Lo', 'Lf', 'Lr', 'Lb', 'Ro', 'Rf', 'Rr', 'Rb'].map((c) => IX[c as Channel]));

function keyAt(tr: Track, n: number, at: number): number {
  let i = 0;
  while (i < n - 1 && (tr.t[i + 1] ?? Infinity) <= at) i++;
  return i;
}

/** Pose of an act at time t (s), written into `out`. Returns the face. */
export function sampleAct(a: Act, t: number, out: Float32Array): Mood {
  const tr = track(a);
  const n = a.keys.length;
  const loopK = Math.max(0, a.keys.findIndex((k) => k.t >= a.loop - 1e-6));
  for (const [late, channels] of GROUPS) {
    const at = actTime(a, Math.max(0, t - late));
    const i = keyAt(tr, n, at);
    const last = i === n - 1;
    const t0 = tr.t[i] ?? 0;
    const t1 = last ? a.end : (tr.t[i + 1] ?? a.end);
    const p0 = tr.pose[i] ?? STAND;
    const p1 = (last ? tr.pose[loopK] : tr.pose[i + 1]) ?? p0;
    // Where it came from: the key before, or the last one after a loop
    const from = tr.pose[i === loopK && t - late > a.end ? n - 1 : Math.max(0, i - 1)] ?? p0;
    // Move, then hold: no key takes longer than 0.6 s to reach.
    const span = Math.max(1e-3, t1 - t0);
    const move = Math.min(span, 0.6);
    const u = Math.max(0, Math.min(1, (at - (t1 - move)) / move));
    const e = u * u * (3 - 2 * u);
    const since = at - t0;
    const swing = 0.05 * Math.exp(-since * 5.5) * Math.sin(since * 9.5) * (1 - e);
    for (const c of channels) {
      const base = (p0[c] ?? 0) + ((p1[c] ?? 0) - (p0[c] ?? 0)) * e;
      out[c] = base + (SETTLE.has(c) ? ((p0[c] ?? 0) - (from[c] ?? 0)) * swing : 0);
    }
    const osc = a.keys[i]?.osc;
    if (!osc) continue;
    const env = Math.min(1, since / 0.3) * (1 - e);
    for (const [name, amp, hz, ph] of osc) {
      const c = IX[name];
      if (!channels.includes(c)) continue;
      const s = Math.sin(2 * Math.PI * (hz * since + (ph ?? 0)));
      out[c] = (out[c] ?? 0) + env * amp * (name === 'up' ? Math.abs(Math.sin(Math.PI * hz * since)) : s);
    }
  }
  return a.keys[keyAt(tr, n, actTime(a, t))]?.mood ?? a.mood;
}
