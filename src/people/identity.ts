// Who the drivers are: one entry per rival with everything that makes them recognisable. The flat portraits
// (portraits.ts) and the 3D figures (figure.ts) are both drawn from it, so they are always the same person.
// A new rival = one entry here, a head in heads.ts, a face in portraits.ts and three acts in podium/acts.ts. Pure data.
import type { RivalId } from '../game/grudge';

export type HeadKind = RivalId | 'helmet' | 'short' | 'bun' | 'beard' | 'cap' | 'long' | 'loose' | 'curls' | 'buzz';
/** Worn on top of the hair. */
export type Extra = 'glasses' | 'shades' | 'headphones';
/** Cut of the race suit. */
export type SuitCut = 'yoke' | 'centre' | 'hood' | 'split' | 'sash' | 'arrow' | 'bands' | 'vest';

export interface Face {
  /** Width of the head, of the jaw, and length of the chin; 1 = average. */
  width: number;
  jaw: number;
  chin: number;
  /** Eye size, and how far the outer corners rise (rad). */
  eye: number;
  slant: number;
  iris: number;
  /** Eyebrows: thickness and colour. */
  brow: number;
  browColor: number;
  nose: number;
  lips: number;
}

export interface Suit {
  cut: SuitCut;
  main: number;
  /** Second and third colour of the suit. */
  second: number;
  third: number;
  gloves: number;
  boots: number;
  sole: number;
}

export interface Shape {
  /** Metres, and widths against the average. */
  height: number;
  shoulders: number;
  waist: number;
  hips: number;
  limbs: number;
  head: number;
}

export interface FigureLook {
  head: HeadKind;
  skin: number;
  hair: number;
  /** Lighter or second hair colour. */
  hair2: number;
  face: Face;
  suit: Suit;
  shape: Shape;
  extra?: Extra;
  /** Start number on chest and back. */
  number?: number;
  /** Words on the chest and the leg: the game's own made-up sponsors. */
  sponsors: readonly [string, string];
}

export const INK = 0x15101f;
export const CREAM = 0xfff4e0;

export const FACE: Face = { width: 1, jaw: 1, chin: 1, eye: 1, slant: 0.04, iris: 0x4a2f1c, brow: 1, browColor: INK, nose: 1, lips: 0x9a4a42 };
export const SHAPE: Shape = { height: 1.76, shoulders: 1, waist: 1, hips: 1, limbs: 1, head: 1 };

export const IDENTITY: Readonly<Record<RivalId, FigureLook>> = {
  // Broad shoulders, a yellow band with goggles, a red streak and a plaster on the cheek.
  roxy: {
    head: 'roxy', skin: 0xc98a62, hair: 0x2a1430, hair2: 0xff5a4a,
    face: { ...FACE, width: 1.02, jaw: 1.04, eye: 1.06, slant: 0.16, iris: 0x3a1c10, brow: 1.1, nose: 0.94, lips: 0xa8322e },
    suit: { cut: 'yoke', main: 0xd8362a, second: 0x21142a, third: 0xffc24a, gloves: 0x21142a, boots: 0x21142a, sole: 0xffc24a },
    shape: { ...SHAPE, height: 1.79, shoulders: 1.06, waist: 0.92, hips: 1.02, limbs: 1.05 },
    sponsors: ['OKTRA', 'KITE'],
  },
  // Tall and narrow, silver hair combed to one side, black glasses, a tie of navy down the front.
  silas: {
    head: 'silas', skin: 0xf0cdb0, hair: 0xdfe6f2, hair2: 0xb8c4dc,
    face: { ...FACE, width: 0.95, jaw: 1.02, chin: 1.1, eye: 0.92, slant: 0, iris: 0x3a6a9a, brow: 1.05, browColor: 0x3a3a4c, nose: 1.12, lips: 0xb07a6a },
    suit: { cut: 'centre', main: 0xe8f0ff, second: 0x1f3a8b, third: 0x5fd8ff, gloves: 0x1f3a8b, boots: 0x16224a, sole: 0xe8f0ff },
    shape: { ...SHAPE, height: 1.9, shoulders: 0.98, waist: 0.93, hips: 0.92, limbs: 0.94, head: 0.98 },
    sponsors: ['NOVALUBE', 'OKTRA'],
  },
  // Slim, two angular orange tufts, freckles, a green hood with a cream front.
  wren: {
    head: 'wren', skin: 0xf2c6a0, hair: 0xe8782a, hair2: 0xc45a1a,
    face: { ...FACE, width: 0.98, jaw: 0.92, chin: 0.98, eye: 1.02, slant: 0.1, iris: 0x2f7a4a, brow: 1.15, browColor: 0x8a3c12, nose: 0.98, lips: 0xb8705a },
    suit: { cut: 'hood', main: 0x2f6a48, second: 0x1f3a2c, third: 0xff9a3c, gloves: 0x1f3a2c, boots: 0x3a2618, sole: 0xff9a3c },
    shape: { ...SHAPE, height: 1.69, shoulders: 0.95, waist: 0.92, hips: 0.92, limbs: 0.95, head: 1.02 },
    sponsors: ['KITE', 'OKTRA'],
  },
  // Violet quiff, yellow headphones, one violet sleeve and one violet leg.
  juno: {
    head: 'juno', skin: 0x8a5a3c, hair: 0x5a1f9a, hair2: 0xb46aff,
    face: { ...FACE, width: 0.98, jaw: 0.94, eye: 1.1, slant: 0.08, iris: 0x2a160c, nose: 1.02, lips: 0x7a3a34 },
    suit: { cut: 'split', main: 0xf2c81e, second: 0x5a1f9a, third: 0x1c1430, gloves: 0x5a1f9a, boots: 0xf2c81e, sole: 0xfff4e0 },
    shape: { ...SHAPE, height: 1.73, shoulders: 0.97, waist: 0.92, hips: 0.97, limbs: 0.96 },
    sponsors: ['OKTRA', 'NOVALUBE'],
  },
  // Small and upright, white curls, red glasses, a lilac scarf over a purple suit.
  greta: {
    head: 'greta', skin: 0xf0cbb0, hair: 0xf4f0ea, hair2: 0xdcd6e4,
    face: { ...FACE, width: 0.99, jaw: 0.92, eye: 0.96, slant: -0.06, iris: 0x4a7a9a, brow: 0.72, browColor: 0x9a93a8, nose: 1.02, lips: 0xb0524e },
    suit: { cut: 'sash', main: 0x7a3fc0, second: 0x3c1f6e, third: 0xc79bff, gloves: 0xf0e6d6, boots: 0x3c1f6e, sole: 0xf0e6d6 },
    shape: { ...SHAPE, height: 1.63, shoulders: 0.9, waist: 0.98, hips: 1, limbs: 0.93, head: 1.03 },
    sponsors: ['NOVALUBE', 'KITE'],
  },
};

/** Marshals beside the podium: orange vests over dark trousers, a pass round the neck. */
export function marshalLook(i: number): FigureLook {
  const suit: Suit = { cut: 'vest', main: 0xff8a3d, second: 0x2f2748, third: CREAM, gloves: 0x2a2140, boots: 0x1c1628, sole: 0x4a4260 };
  return i === 0
    ? { head: 'cap', skin: 0xc68a5e, hair: 0x2a1c18, hair2: 0x44302a, suit, sponsors: ['OKTRA', 'KITE'], face: { ...FACE, jaw: 1.06 }, shape: { ...SHAPE, height: 1.77, shoulders: 1.04, waist: 1.06 } }
    : { head: 'bun', skin: 0xf2cba8, hair: 0x5a3420, hair2: 0x7a4a2c, suit, sponsors: ['NOVALUBE', 'KITE'], face: { ...FACE, jaw: 0.93, eye: 1.08, browColor: 0x4a2a1a }, shape: { ...SHAPE, height: 1.69, shoulders: 0.93, waist: 0.92 } };
}
