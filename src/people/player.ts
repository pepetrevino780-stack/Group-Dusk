// The player's own driver: a name and a look put together from short lists. The save keeps places in these lists, so new
// entries go at the end. Everything is free. Pure data.
import { CREAM, FACE, SHAPE, type Extra, type FigureLook, type HeadKind, type Suit, type SuitCut } from './identity';

export const HEADS = ['helmet', 'short', 'loose', 'long', 'bun', 'curls', 'buzz', 'beard', 'cap'] as const satisfies readonly HeadKind[];
export const EXTRAS = ['none', 'glasses', 'shades', 'headphones'] as const satisfies ReadonlyArray<Extra | 'none'>;
export const BUILDS = ['slim', 'medium', 'strong'] as const;
export const CUTS = ['arrow', 'bands', 'yoke', 'centre', 'split', 'sash'] as const satisfies readonly SuitCut[];

export const SKINS = [0xf2cba8, 0xfbdfca, 0xe0a87c, 0xc68a5e, 0x9a6440, 0x6a4028, 0x4a2c1e] as const;
/** Colour and its lighter or darker strands. */
export const HAIRS = [
  [0x5a3420, 0x7a4a2c], [0x2a1c18, 0x44302a], [0x9a5a2c, 0xb8763a], [0xe0c070, 0xf2dc9a], [0xd8642a, 0xf08a48], [0xb4b0bc, 0xd6d2de],
  [0xff5a9a, 0xff8fbc], [0x7a3fd8, 0xa86aff], [0x2f7ae0, 0x5fb0ff], [0x2fa866, 0x62d892],
] as const;
export const HAIR_NAMES = ['Brown', 'Black', 'Chestnut', 'Blond', 'Ginger', 'Silver', 'Pink', 'Purple', 'Blue', 'Green'] as const;
export const EYES = [0x3a6a4a, 0x4a2f1c, 0x3a6a9a, 0x5c6674, 0xa8701e] as const;
export const EYE_NAMES = ['Green', 'Brown', 'Blue', 'Grey', 'Amber'] as const;
export const SUITS = [0xd8362a, 0xff8a3d, 0xf2c81e, 0x2f8a48, 0x2fb8b0, 0x2f6bd8, 0x1f2f6b, 0x7a3fc0, 0xff5a9a, 0xf2f4fa, 0x241c30] as const;
export const SUIT_NAMES = ['Red', 'Orange', 'Yellow', 'Green', 'Teal', 'Blue', 'Navy', 'Purple', 'Pink', 'White', 'Black'] as const;

export interface Driver {
  /** '' = no name chosen: the game says YOU. */
  name: string;
  head: (typeof HEADS)[number];
  extra: (typeof EXTRAS)[number];
  build: (typeof BUILDS)[number];
  cut: (typeof CUTS)[number];
  /** Places in the lists above. */
  skin: number;
  hair: number;
  eyes: number;
  /** Suit colours; -1 = the colour of the car. */
  main: number;
  second: number;
}

export const NAME_MAX = 12;

export function newDriver(): Driver {
  return { name: '', head: 'helmet', extra: 'none', build: 'medium', cut: 'arrow', skin: 0, hair: 0, eyes: 0, main: -1, second: -1 };
}

/** Letters of every alphabet, digits and a few signs; one space at a time. `typing` keeps the space at the end. */
export function cleanName(x: unknown, typing = false): string {
  if (typeof x !== 'string') return '';
  const s = x.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} _.'-]/gu, '').replace(/\s+/g, ' ').trimStart();
  const cut = [...s].slice(0, NAME_MAX).join('');
  return typing ? cut : cut.trimEnd();
}

/** Anything from a save becomes a driver. */
export function cleanDriver(x: unknown): Driver {
  const o = typeof x === 'object' && x !== null ? (x as Record<string, unknown>) : {};
  const d = newDriver();
  const one = <T extends string>(v: unknown, list: readonly T[], def: T): T => ((list as readonly unknown[]).includes(v) ? (v as T) : def);
  const at = (v: unknown, list: readonly unknown[], min = 0): number => (typeof v === 'number' && Number.isInteger(v) && v >= min && v < list.length ? v : min);
  return {
    name: cleanName(o['name']),
    head: one(o['head'], HEADS, d.head),
    extra: one(o['extra'], EXTRAS, d.extra),
    build: one(o['build'], BUILDS, d.build),
    cut: one(o['cut'], CUTS, d.cut),
    skin: at(o['skin'], SKINS),
    hair: at(o['hair'], HAIRS),
    eyes: at(o['eyes'], EYES),
    main: at(o['main'], SUITS, -1),
    second: at(o['second'], SUITS, -1),
  };
}

/** What the game calls the player. */
export const driverName = (d: Driver): string => d.name.toUpperCase() || 'YOU';

export function luma(c: number): number {
  return (0.3 * ((c >> 16) & 255) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255)) / 255;
}

/** The colours of a suit from two: when they are too alike the second gives way. `chosen`: both were picked by hand. */
export function suitColors(main: number, other: number, chosen = false): Omit<Suit, 'cut'> {
  const near = chosen ? main === other : Math.abs(luma(main) - luma(other)) < 0.12;
  const second = near ? (luma(main) > 0.5 ? 0x201830 : 0xffd166) : other;
  const dark = luma(second) < 0.3 ? second : 0x201830;
  return { main, second, third: luma(main) > 0.6 ? 0xff7a3a : 0xffd166, gloves: dark, boots: dark, sole: CREAM };
}

const num = (c: string): number => Number.parseInt(c.slice(1), 16) || 0;
const SHAPES: Readonly<Record<Driver['build'], FigureLook['shape']>> = {
  slim: { ...SHAPE, height: 1.75, shoulders: 0.93, waist: 0.9, hips: 0.96, limbs: 0.93 },
  medium: { ...SHAPE, height: 1.77 },
  strong: { ...SHAPE, height: 1.82, shoulders: 1.08, waist: 1.04, hips: 1.02, limbs: 1.09 },
};
const JAW = { slim: 0.93, medium: 1, strong: 1.07 } as const;

/** The player's driver in the colours and with the number of this car. */
export function playerLook(d: Driver, car: { primary: string; secondary: string; number: number }): FigureLook {
  const [hair, hair2] = HAIRS[d.hair] ?? HAIRS[0];
  const c = suitColors(SUITS[d.main] ?? num(car.primary), SUITS[d.second] ?? num(car.secondary), d.main >= 0 && d.second >= 0);
  const brow = luma(hair) > 0.6 ? 0.62 : luma(hair) > 0.25 ? 0.6 : 0.8;
  const shade = (v: number): number => Math.round(v * brow);
  return {
    head: d.head,
    ...(d.extra !== 'none' && d.head !== 'helmet' ? { extra: d.extra } : {}),
    skin: SKINS[d.skin] ?? SKINS[0], hair, hair2, number: car.number, sponsors: ['OKTRA', 'KITE'],
    face: { ...FACE, eye: 1.06, jaw: JAW[d.build], iris: EYES[d.eyes] ?? EYES[0], browColor: (shade((hair >> 16) & 255) << 16) | (shade((hair >> 8) & 255) << 8) | shade(hair & 255) },
    suit: { cut: d.cut, ...c },
    shape: SHAPES[d.build],
  };
}

export const NAMES = [
  'Dusty', 'Turbo', 'Cosmo', 'Rocket', 'Pepper', 'Gravel', 'Blaze', 'Skid', 'Nova', 'Echo', 'Ziggy', 'Bolt',
  'Maple', 'Raven', 'Flint', 'Juniper', 'Moss', 'Pixel', 'Rusty', 'Storm', 'Vega', 'Waffles', 'Yeti', 'Zippy',
] as const;

/** Somebody new, never the same name twice in a row. `r`: 0..1. */
export function randomName(now: string, r: () => number): string {
  const list = NAMES.filter((n) => n !== now);
  return list[Math.floor(r() * list.length)] ?? NAMES[0];
}

/** A new face and suit; the name stays. */
export function randomDriver(now: Driver, r: () => number): Driver {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(r() * list.length)] as T;
  const at = (list: readonly unknown[]): number => Math.floor(r() * list.length);
  const heads = HEADS.filter((h) => h !== now.head && h !== 'helmet');
  const own = r() < 0.6;
  const main = own ? at(SUITS) : -1;
  return {
    name: now.name, head: pick(heads), extra: r() < 0.45 ? pick(EXTRAS) : 'none', build: pick(BUILDS), cut: pick(CUTS),
    skin: at(SKINS), hair: at(HAIRS), eyes: at(EYES), main, second: own ? (main + 1 + Math.floor(r() * (SUITS.length - 1))) % SUITS.length : -1,
  };
}
