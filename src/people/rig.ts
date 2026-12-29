// Bones of a figure: names, parents and rest places (metres, a driver of 1.78 m standing with the arms down).
export const BONES = [
  'body', 'hips', 'spine', 'chest', 'neck', 'head',
  'eyes', 'gaze', 'browL', 'browR', 'smile', 'grin', 'shout', 'flat', 'sad', 'proud', 'sway',
  'clavL', 'upL', 'elbL', 'lowL', 'handL', 'thumbL', 'idxL', 'idx2L', 'finL', 'fin2L',
  'clavR', 'upR', 'elbR', 'lowR', 'handR', 'thumbR', 'idxR', 'idx2R', 'finR', 'fin2R',
  'legL', 'kneeL', 'shinL', 'footL', 'legR', 'kneeR', 'shinR', 'footR',
] as const;
export type BoneName = (typeof BONES)[number];
export const B = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<BoneName, number>;

export const HIP_Y = 0.955;
export const LEG_Y = 0.915;
export const THIGH = 0.43;
export const SHIN = 0.42;
export const SPINE_Y = 1.055;
export const CHEST_Y = 1.2;
export const NECK_Y = 1.485;
export const HEAD_Y = 1.555;
/** Chin of the unscaled head, and the height of the whole figure. */
export const CHIN_Y = 1.538;
export const FULL = 1.86;
export const ARM_Y = 1.425;
export const UPPER = 0.28;
export const LOWER = 0.25;
/** Size of the hands. */
export const HAND = 1.14;
/** From the wrist to the middle of a closed fist, along the hand and toward the palm. */
export const FIST = 0.088 * HAND;
export const PALM = 0.034 * HAND;
/** Eye line and brow line in the head. */
export const EYE_Y = 0.158;
export const BROW_Y = 0.196;

export type Side = 1 | -1;
export const side = (name: string, s: Side): number => B[`${name}${s > 0 ? 'L' : 'R'}` as BoneName];
