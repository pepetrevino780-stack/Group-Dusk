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
] as const;
export type Channel = (typeof CH)[number];
const IX = Object.fromEntries(CH.map((c, i) => [c, i])) as Record<Channel, number>;
export const N_CH = CH.length;
export const channel = (c: Channel): number => IX[c];

export type Arm = readonly [out: number, fwd: number, roll: number, bend: number];
export type Mood = 'smile' | 'shout' | 'flat' | 'sad' | 'grin';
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
  /** Seconds in which the bottle sprays. */
  spray?: readonly [number, number];
  line?: string;
}

// Arm poses
const REST: Arm = [9, 2, 0, 14];
const HIGH: Arm = [152, 0, 0, 12];
// Raised through the front, `o` turns the arm back over the shoulder: negative keeps it off the face.
const POINT_UP: Arm = [-9, 176, 0, 2];
const FLEX: Arm = [92, 0, -90, 112];
const HIP: Arm = [42, -18, 62, 92];
const HEAD: Arm = [96, 40, -78, 138];
const CHEST: Arm = [22, 38, 62, 118];
const CLAP: Arm = [6, 52, 34, 58];
const CROSS_L: Arm = [14, 42, 74, 92];
const CROSS_R: Arm = [12, 34, 78, 98];
const WAVE: Arm = [70, 28, -84, 92];
const WATCH: Arm = [14, 48, 66, 96];
const CHIN: Arm = [4, 58, 26, 128];
const AT: Arm = [6, 92, 0, 4];
const CUP_UP: Arm = [-26, 164, 0, 10];
const CUP_LOW: Arm = [16, 34, 16, 82];
const BACK: Arm = [16, -34, 40, 64];
const SHRUG: Arm = [34, 26, -46, 96];

const bounce = (amp = 0.05, hz = 2.6): Osc => ['up', amp, hz];

type Acts = Readonly<Record<1 | 2 | 3, Act>>;

export const RIVAL_ACTS: Readonly<Record<RivalId, Acts>> = {
  // Loud and heavy: stamps, beats her chest, sulks with crossed arms.
  roxy: {
    1: {
      mood: 'shout', loop: 0.5, end: 6.2, line: 'Told you to move.',
      keys: [
        { t: 0, crouch: 0.16, B: [20, 20, 0, 60] },
        { t: 0.5, B: HIGH, nod: -18, spread: 10, osc: [bounce(0.05, 2.2)] },
        { t: 1.7, B: CHEST, lean: 6, spread: 12, osc: [['Lb', 26, 3.2], ['Rb', 26, 3.2, 0.5], ['twist', 6, 1.6]] },
        { t: 3, B: FLEX, twist: 26, look: 20, spread: 12, crouch: 0.05, osc: [['Lb', 8, 1.8], ['Rb', 8, 1.8]] },
        { t: 4.1, B: FLEX, twist: -26, look: -20, spread: 12, crouch: 0.05, osc: [['Lb', 8, 1.8], ['Rb', 8, 1.8]] },
        { t: 5.1, B: [120, 0, 0, 40], rf: 58, rk: 80, lean: -4 },
        { t: 5.4, B: HIGH, crouch: 0.1, nod: -10, spread: 12 },
      ],
    },
    2: {
      mood: 'flat', loop: 0.8, end: 6.4, line: 'Second is just first with traffic.',
      keys: [
        { t: 0, B: REST },
        { t: 0.8, L: CROSS_L, R: CROSS_R, lean: -3, spread: 8, osc: [['rk', 9, 2.4]] },
        { t: 2, L: CROSS_L, R: CROSS_R, winner: 58, nod: 4, lean: -3, spread: 8, osc: [['rk', 9, 2.4]] },
        { t: 3.6, L: CROSS_L, R: CROSS_R, winner: 58, nod: 10, tilt: 3, spread: 8, osc: [['cock', 4, 1.2]] },
        { t: 4.4, L: CROSS_L, R: CROSS_R, nod: 8, spread: 8, osc: [['look', 16, 1.3]] },
        { t: 5.8, L: CROSS_L, R: CROSS_R, nod: -12, look: -14, spread: 8 },
      ],
    },
    3: {
      mood: 'sad', loop: 1.6, end: 7, line: 'Somebody fix this step. I broke it.',
      keys: [
        { t: 0, B: REST },
        { t: 0.5, rf: -28, rk: 40, B: [24, -20, 0, 40], lean: 8 },
        { t: 0.72, rf: 48, rk: 8, B: [34, 20, 0, 30], lean: -4 },
        { t: 1.1, B: REST, nod: 10 },
        { t: 1.6, B: HEAD, nod: -14, lean: -6, spread: 6 },
        { t: 2.9, B: HEAD, nod: 26, lean: 14, spread: 6, osc: [['twist', 4, 1.4]] },
        { t: 4, R: AT, L: HIP, winner: 60, twist: 0, lean: 6, spread: 8, mood: 'shout', osc: [['Rf', 9, 2.6]] },
        { t: 5.6, L: CROSS_L, R: CROSS_R, nod: 8, spread: 8 },
      ],
    },
  },
  // Exact and polite: watch, glasses, one small bow.
  silas: {
    1: {
      mood: 'smile', loop: 0.4, end: 7.6, line: 'Right on schedule.',
      keys: [
        { t: 0, B: REST },
        { t: 0.4, L: WATCH, R: REST, nod: 24, look: 12 },
        { t: 1.6, L: WATCH, R: [10, 46, 40, 104], nod: 24, look: 12, osc: [['Rb', 6, 3]] },
        { t: 2.5, B: REST, nod: -4 },
        { t: 3.1, B: [8, -10, 30, 60], lean: 32, nod: 14 },
        { t: 3.9, B: REST },
        { t: 4.5, R: POINT_UP, L: BACK, nod: -6 },
        { t: 6.4, R: POINT_UP, L: BACK, look: 16, nod: -4 },
      ],
    },
    2: {
      mood: 'flat', loop: 0.6, end: 6.8, line: 'I know exactly where I lost it.',
      keys: [
        { t: 0, B: REST },
        { t: 0.6, B: CLAP, winner: 42, osc: [['Lo', 11, 2.1], ['Ro', 11, 2.1]] },
        { t: 2.6, B: REST, winner: 10 },
        { t: 3.2, R: [4, 62, 34, 126], L: REST, nod: 6 },
        { t: 4.1, L: WATCH, R: REST, nod: 24, look: 10 },
        { t: 5.2, L: WATCH, R: REST, nod: 22, osc: [['look', 9, 1.5]] },
        { t: 6.2, B: REST },
      ],
    },
    3: {
      mood: 'sad', loop: 0.6, end: 7, line: 'My watch must be wrong.',
      keys: [
        { t: 0, B: REST },
        { t: 0.6, L: WATCH, R: REST, nod: 26, look: 10 },
        { t: 1.6, L: WATCH, R: [6, 50, 62, 92], nod: 28, look: 10, osc: [['Rb', 11, 4]] },
        { t: 3, L: [30, 96, 70, 118], R: REST, look: 34, cock: 14, nod: 4 },
        { t: 4.3, B: BACK, lean: -3, nod: 16 },
        { t: 6, B: BACK, lean: 2, nod: 22, winner: 14 },
      ],
    },
  },
  // Quick and sly: hops, fox ears, sneaks a look at the cup.
  wren: {
    1: {
      mood: 'grin', loop: 0.3, end: 6.2, line: 'Nobody saw how I did it. Good.',
      keys: [
        { t: 0, crouch: 0.14, B: REST },
        { t: 0.3, B: HIGH, crouch: 0.03, osc: [['up', 0.09, 2.9]] },
        { t: 1.5, B: [118, 22, -96, 128], cock: 12, osc: [['cock', 12, 1.6], ['up', 0.03, 3.2]] },
        { t: 3, B: [40, 20, 0, 50], crouch: 0.14 },
        { t: 3.25, B: [64, 20, 0, 30], up: 0.24, turn: 180 },
        { t: 3.5, B: [40, 20, 0, 50], crouch: 0.12, turn: 360 },
        { t: 4, R: WAVE, L: HIP, turn: 360, cock: 10, osc: [['Rr', 20, 2.6]] },
        { t: 5.7, R: WAVE, L: HIP, turn: 360, look: -20, cock: -8 },
      ],
    },
    2: {
      mood: 'grin', loop: 0.5, end: 6.6, line: 'Nice view from up here, too.',
      keys: [
        { t: 0, B: REST },
        { t: 0.5, B: SHRUG, cock: 14, mood: 'grin' },
        { t: 1.5, B: SHRUG, cock: -12, osc: [['up', 0.015, 2]] },
        { t: 2.3, B: BACK, winner: 66, lean: 8, nod: 4 },
        { t: 3.1, B: BACK, winner: 74, lean: 24, crouch: 0.06, nod: -8, cock: 6 },
        { t: 4.3, B: BACK, look: 0, lean: 2, nod: -10 },
        { t: 4.9, R: WAVE, L: BACK, cock: 10, osc: [['Rr', 16, 2.4]] },
        { t: 6, R: WAVE, L: BACK, cock: 6 },
      ],
    },
    3: {
      mood: 'smile', loop: 1.2, end: 7.4, line: 'I like this step. It is closest to the trees.',
      keys: [
        { t: 0, B: REST },
        { t: 0.6, crouch: 0.3, lean: 14, B: [18, 40, 0, 40] },
        { t: 1.2, crouch: 0.4, lean: 20, L: CHIN, R: [14, 58, 20, 40], spread: 14, cock: 12 },
        { t: 3, crouch: 0.4, lean: 20, L: CHIN, R: [14, 58, 20, 40], spread: 14, winner: 40, cock: 10, osc: [['cock', 4, 0.8]] },
        { t: 4.2, crouch: 0.12, B: [10, 30, 0, 70], look: -58, nod: 6 },
        { t: 5, crouch: 0.16, B: [10, 34, 10, 84], look: 58, nod: 6, side: 0.06 },
        { t: 5.8, B: SHRUG, cock: 12, mood: 'grin' },
      ],
    },
  },
  // A party on two legs: dances on every step.
  juno: {
    1: {
      mood: 'shout', loop: 0.2, end: 7.2, prop: 'bottle', spray: [3.1, 6], line: 'LOUDER! I cannot hear you!',
      keys: [
        { t: 0, crouch: 0.12, B: REST },
        { t: 0.2, L: [70, 60, -60, 80], R: [70, 60, -60, 80], crouch: 0.07, spread: 10, osc: [['up', 0.06, 2.4], ['Lf', 34, 1.2], ['Rf', 34, 1.2, 0.5], ['twist', 14, 1.2]] },
        { t: 2, L: [4, 92, 0, 2], R: [40, 70, 10, 132], twist: -34, look: 26, spread: 14, crouch: 0.06, osc: [['Rb', 8, 2]] },
        { t: 2.8, L: POINT_UP, R: [150, 0, 0, 10], twist: 0, up: 0.1, nod: -20 },
        { t: 3.1, L: [10, 74, 20, 60], R: [10, 78, 16, 64], crouch: 0.06, osc: [['Lb', 20, 5], ['Rb', 20, 5]] },
        { t: 3.7, L: [10, 96, 16, 30], R: [8, 104, 12, 24], twist: 24, lean: -8, spread: 12, osc: [['up', 0.03, 2.6]] },
        { t: 5, L: [10, 96, 16, 30], R: [8, 104, 12, 24], twist: -26, lean: -8, spread: 12, osc: [['up', 0.03, 2.6]] },
        { t: 6.2, B: HIGH, nod: -16, osc: [['up', 0.07, 2.4]] },
      ],
    },
    2: {
      mood: 'smile', loop: 0.3, end: 6.4, line: 'So close! Again! Again!',
      keys: [
        { t: 0, B: REST },
        { t: 0.3, L: [40, 34, 0, 74], R: [40, 34, 0, 74], crouch: 0.08, spread: 10, osc: [['Lb', 28, 2.4], ['Rb', 28, 2.4, 0.5], ['up', 0.045, 2.4], ['nod', 12, 2.4]] },
        { t: 2.4, L: [30, 48, 40, 60], R: [16, 30, 60, 78], tilt: 10, crouch: 0.1, spread: 14, osc: [['Rb', 24, 3.6], ['nod', 12, 1.8]] },
        { t: 4.2, B: [10, 82, 0, 30], winner: 60, spread: 8, mood: 'grin', osc: [['Lb', 12, 2.2], ['Rb', 12, 2.2, 0.5]] },
        { t: 5.6, B: HIGH, osc: [['up', 0.05, 2.4]] },
      ],
    },
    3: {
      mood: 'smile', loop: 0.4, end: 6.8, line: 'Still getting the loudest cheer!',
      keys: [
        { t: 0, B: REST },
        { t: 0.4, R: [8, 66, 36, 134], L: HIP, nod: 22, mood: 'sad', osc: [['look', 8, 1.6]] },
        { t: 1.8, B: SHRUG, nod: -8, cock: 10 },
        { t: 2.7, L: [40, 34, 0, 74], R: [40, 34, 0, 74], crouch: 0.07, spread: 10, osc: [['Lb', 26, 2.4], ['Rb', 26, 2.4, 0.5], ['up', 0.045, 2.4], ['twist', 12, 1.2]] },
        { t: 4.6, R: [70, 70, -90, 116], L: [70, 70, -90, 116], lean: 4, cock: 14, look: -20 },
        { t: 5.6, R: [70, 70, -90, 116], L: [70, 70, -90, 116], lean: 4, cock: -14, look: 20 },
      ],
    },
  },
  // Seventy-one and in no hurry: a royal wave, a blown kiss, a hand on the back.
  greta: {
    1: {
      mood: 'smile', loop: 0.5, end: 8, prop: 'cup', line: 'Not bad for seventy-one, hm?',
      keys: [
        { t: 0, R: CUP_LOW, L: REST, lean: 5 },
        { t: 0.5, R: CUP_LOW, L: [72, 24, -84, 86], lean: 4, osc: [['Lr', 13, 0.9]] },
        { t: 2.7, R: CUP_LOW, L: [8, 66, 34, 132], lean: 4, nod: 4 },
        { t: 3.3, R: CUP_LOW, L: [24, 82, 0, 22], lean: 6, nod: -6, look: 14 },
        { t: 4.1, R: CUP_UP, L: HIP, lean: -3, nod: -14 },
        { t: 6, R: CUP_UP, L: HIP, lean: -3, nod: -8, look: 18, osc: [['Rf', 4, 0.8]] },
        { t: 7.2, R: CUP_LOW, L: REST, lean: 5, nod: 6 },
      ],
    },
    2: {
      mood: 'smile', loop: 0.6, end: 7.2, line: 'Silver. Matches my hair, dear.',
      keys: [
        { t: 0, B: REST, lean: 5 },
        { t: 0.6, B: CLAP, winner: 44, lean: 5, osc: [['Lo', 10, 1.3], ['Ro', 10, 1.3], ['nod', 4, 0.65]] },
        { t: 3, R: [10, 76, 0, 84], L: HIP, winner: 52, lean: 5, osc: [['Rr', 20, 1.8]] },
        { t: 4.8, R: [44, 58, -40, 128], L: HIP, look: -16, cock: 10, lean: 3, osc: [['Rb', 7, 2]] },
        { t: 6.4, B: REST, lean: 5, nod: 4 },
      ],
    },
    3: {
      mood: 'flat', loop: 0.5, end: 7.4, line: 'My knees voted for the lowest step.',
      keys: [
        { t: 0, B: REST, lean: 6 },
        { t: 0.5, R: BACK, L: REST, lean: 16, nod: 6 },
        { t: 1.6, B: BACK, lean: -14, nod: -14 },
        { t: 2.8, B: REST, lean: 5 },
        { t: 3.4, R: [6, 48, 58, 116], L: REST, look: 22, nod: 14, lean: 4, osc: [['Rb', 12, 2.8]] },
        { t: 4.7, R: [16, 78, 0, 48], L: HIP, winner: 46, lean: 4, mood: 'smile' },
        { t: 6.4, R: [16, 78, 0, 48], L: HIP, winner: 30, lean: 4, nod: 6, mood: 'smile' },
      ],
    },
  },
};

/** The player: helmet on, so the body does the talking. */
export const PLAYER_ACTS: Acts = {
  1: {
    mood: 'smile', loop: 0.4, end: 7.4, prop: 'cup',
    keys: [
      { t: 0, crouch: 0.14, L: REST, R: CUP_LOW },
      { t: 0.4, L: POINT_UP, R: CUP_LOW, nod: -14, tilt: 4 },
      { t: 2.2, L: POINT_UP, R: CUP_LOW, nod: -10, look: 16, tilt: 4, osc: [bounce(0.03, 2.2)] },
      { t: 3, L: HIGH, R: CUP_UP, nod: -18, spread: 10, osc: [bounce(0.06, 2.4)] },
      { t: 4.8, L: HIGH, R: CUP_UP, nod: -12, twist: 18, spread: 10, osc: [['twist', 14, 0.8]] },
      { t: 6.4, L: CHEST, R: CUP_LOW, nod: 8, osc: [['Lb', 14, 2.4]] },
    ],
  },
  2: {
    mood: 'smile', loop: 0.4, end: 6.6,
    keys: [
      { t: 0, B: REST },
      { t: 0.4, R: [20, 60, -20, 110], L: REST, lean: 6, crouch: 0.05 },
      { t: 0.75, R: [14, 30, 0, 96], L: REST, lean: 10, crouch: 0.08, osc: [['Rf', 14, 2]] },
      { t: 1.9, B: CLAP, winner: 46, osc: [['Lo', 11, 2.4], ['Ro', 11, 2.4]] },
      { t: 3.8, R: WAVE, L: HIP, look: -18, osc: [['Rr', 18, 2.2]] },
      { t: 5.6, B: HIP, nod: 6 },
    ],
  },
  3: {
    mood: 'smile', loop: 0.4, end: 6.8,
    keys: [
      { t: 0, B: REST },
      { t: 0.4, R: HEAD, L: REST, nod: 20, lean: 4 },
      { t: 1.8, R: HEAD, L: HIP, nod: 24, tilt: -4, osc: [['look', 7, 1.4]] },
      { t: 2.8, R: [16, 78, 0, 50], L: REST, winner: 44 },
      { t: 4.2, B: HIGH, nod: -12, osc: [bounce(0.05, 2.4)] },
      { t: 5.6, B: HIP, nod: 4 },
    ],
  },
};

/** Everyone else, by temper: 0 cheerful, 1 cool, 2 shy. */
export const FILLER_ACTS: readonly Acts[] = [
  {
    1: { mood: 'shout', prop: 'cup', loop: 0.4, end: 5.4, keys: [{ t: 0, crouch: 0.12, L: REST, R: CUP_LOW }, { t: 0.4, L: HIGH, R: CUP_UP, nod: -16, osc: [bounce(0.08, 2.5)] }, { t: 2.4, L: WAVE, R: CUP_LOW, osc: [['Lr', 20, 2.6]] }, { t: 4.2, L: POINT_UP, R: CUP_UP, nod: -14 }] },
    2: { mood: 'smile', loop: 0.4, end: 5, keys: [{ t: 0, B: REST }, { t: 0.4, R: WAVE, L: REST, osc: [['Rr', 20, 2.5]] }, { t: 2.2, B: CLAP, winner: 40, osc: [['Lo', 11, 2.6], ['Ro', 11, 2.6]] }, { t: 4.2, B: HIGH }] },
    3: { mood: 'smile', loop: 0.4, end: 5, keys: [{ t: 0, B: REST }, { t: 0.4, B: HIGH, osc: [bounce(0.05, 2.4)] }, { t: 2, R: WAVE, L: HIP, osc: [['Rr', 18, 2.4]] }, { t: 4, B: CLAP, winner: 30, osc: [['Lo', 11, 2.4], ['Ro', 11, 2.4]] }] },
  },
  {
    1: { mood: 'grin', prop: 'cup', loop: 0.5, end: 6, keys: [{ t: 0, L: REST, R: CUP_LOW }, { t: 0.5, L: POINT_UP, R: CUP_LOW, nod: -8 }, { t: 2.4, L: HIP, R: CUP_UP, nod: -8, look: 14 }, { t: 4.6, L: HIP, R: CUP_LOW, nod: 6, look: -14 }] },
    2: { mood: 'flat', loop: 0.6, end: 6, keys: [{ t: 0, B: REST }, { t: 0.6, B: HIP, nod: 4 }, { t: 2.4, B: HIP, winner: 50, nod: 4 }, { t: 4, L: CROSS_L, R: CROSS_R, nod: 6 }] },
    3: { mood: 'flat', loop: 0.6, end: 6, keys: [{ t: 0, B: REST }, { t: 0.6, R: HEAD, L: HIP, nod: 20 }, { t: 2.6, B: HIP, nod: 10, look: 16 }, { t: 4.4, L: CROSS_L, R: CROSS_R, winner: 30 }] },
  },
  {
    1: { mood: 'smile', prop: 'cup', loop: 0.6, end: 6.4, keys: [{ t: 0, L: REST, R: CUP_LOW }, { t: 0.6, L: [12, 40, 40, 100], R: CUP_LOW, nod: 14, look: 12 }, { t: 2.4, L: [50, 24, -70, 96], R: CUP_LOW, osc: [['Lr', 12, 1.8]] }, { t: 4.4, L: [12, 40, 40, 100], R: CUP_UP, nod: -4 }] },
    2: { mood: 'smile', loop: 0.6, end: 6, keys: [{ t: 0, B: REST }, { t: 0.6, B: CLAP, winner: 46, osc: [['Lo', 9, 1.9], ['Ro', 9, 1.9]] }, { t: 3.4, B: BACK, nod: 10 }, { t: 4.8, R: [50, 24, -70, 96], L: BACK, osc: [['Rr', 10, 1.8]] }] },
    3: { mood: 'smile', loop: 0.6, end: 6, keys: [{ t: 0, B: REST }, { t: 0.6, B: BACK, nod: 14 }, { t: 2.4, R: [50, 24, -70, 96], L: BACK, osc: [['Rr', 10, 1.8]] }, { t: 4.4, B: CLAP, winner: 36, osc: [['Lo', 9, 1.9], ['Ro', 9, 1.9]] }] },
  },
];

/** Beside the podium: applause (fourth and lower, marshals). */
export const CLAP_ACT: Act = {
  mood: 'smile', loop: 0.3, end: 6,
  keys: [{ t: 0, B: REST }, { t: 0.3, B: CLAP, osc: [['Lo', 11, 2.2], ['Ro', 11, 2.2], ['nod', 3, 1.1]] }, { t: 3.4, B: [10, 74, 26, 60], nod: -8, osc: [['Lo', 11, 2.6], ['Ro', 11, 2.6]] }, { t: 5.2, B: CLAP, osc: [['Lo', 11, 2.2], ['Ro', 11, 2.2]] }],
};
/** Just missed it. */
export const NEAR_ACT: Act = {
  mood: 'flat', loop: 1.8, end: 6.6,
  keys: [{ t: 0, B: REST }, { t: 0.4, R: HEAD, L: REST, nod: 20 }, { t: 1.8, B: HIP, winner: 20, osc: [['look', 6, 1.2]] }, { t: 3.2, B: CLAP, winner: 24, osc: [['Lo', 11, 2.1], ['Ro', 11, 2.1]] }, { t: 5.6, B: HIP, nod: 4 }],
};

const STAND = new Float32Array(N_CH);
for (const [c, v] of [['Lo', REST[0]], ['Lf', REST[1]], ['Lr', REST[2]], ['Lb', REST[3]], ['Ro', REST[0]], ['Rf', REST[1]], ['Rr', REST[2]], ['Rb', REST[3]], ['spread', 4]] as const) STAND[IX[c]] = v;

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

/** Pose of an act at time t (s), written into `out`. Returns the face. */
export function sampleAct(a: Act, t: number, out: Float32Array): Mood {
  const tr = track(a);
  const n = a.keys.length;
  const at = actTime(a, t);
  let i = 0;
  while (i < n - 1 && (tr.t[i + 1] ?? Infinity) <= at) i++;
  const loopK = Math.max(0, a.keys.findIndex((k) => k.t >= a.loop - 1e-6));
  const last = i === n - 1;
  const t0 = tr.t[i] ?? 0;
  const t1 = last ? a.end : (tr.t[i + 1] ?? a.end);
  const p0 = tr.pose[i] ?? STAND;
  const p1 = (last ? tr.pose[loopK] : tr.pose[i + 1]) ?? p0;
  // Move, then hold: no key takes longer than 0.55 s to reach.
  const span = Math.max(1e-3, t1 - t0);
  const move = Math.min(span, 0.55);
  const u = Math.max(0, Math.min(1, (at - (t1 - move)) / move));
  const e = u * u * (3 - 2 * u);
  for (let c = 0; c < N_CH; c++) out[c] = (p0[c] ?? 0) + ((p1[c] ?? 0) - (p0[c] ?? 0)) * e;
  // A full turn ends where it began.
  const turn = IX.turn;
  if (last && Math.abs((p0[turn] ?? 0) - (p1[turn] ?? 0)) >= 359) out[turn] = p0[turn] ?? 0;
  const osc = a.keys[i]?.osc;
  if (osc) {
    const env = Math.min(1, (at - t0) / 0.25) * (1 - e);
    for (const [c, amp, hz, ph] of osc) {
      const s = Math.sin(2 * Math.PI * (hz * (at - t0) + (ph ?? 0)));
      out[IX[c]] = (out[IX[c]] ?? 0) + env * amp * (c === 'up' ? Math.abs(Math.sin(Math.PI * hz * (at - t0))) : s);
    }
  }
  return a.keys[i]?.mood ?? a.mood;
}
