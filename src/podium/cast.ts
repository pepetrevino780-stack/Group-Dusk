// Who stands on the podium and what they look like. Pure.
import { hashString } from '../core/rng';
import type { RivalId } from '../game/grudge';
import type { CarId } from '../types';
import { CLAP_ACT, FILLER_ACTS, NEAR_ACT, PLAYER_ACTS, RIVAL_ACTS, type Act } from './acts';
import { CREAM, FACE, IDENTITY, SHAPE, type FigureLook, type HeadKind, type SuitCut } from '../people/identity';

export interface Racer {
  name: string;
  you: boolean;
  id?: RivalId;
  carId: CarId;
  primary: string;
  secondary: string;
  number: number;
  /** -1 = still on the road when the result was decided. */
  timeMs: number;
  /** Metres driven, for those still on the road. */
  u: number;
}

export interface CastMember {
  racer: Racer;
  place: number;
  look: FigureLook;
  act: Act;
  color: string;
}

const SKIN = [0xf2cba8, 0xe0a87c, 0xc68a5e, 0x9a6440, 0x6a4028] as const;
const HAIR = [[0x2a1c18, 0x44302a], [0x5a3420, 0x7a4a2c], [0xb8763a, 0xd6954e], [0xe0c070, 0xf2dc9a], [0x3a3440, 0x55505e], [0xa8a4b0, 0xc8c4d0]] as const;
const HEADS: readonly HeadKind[] = ['short', 'long', 'beard', 'cap', 'curls', 'bun', 'buzz'];
const CUTS: readonly SuitCut[] = ['arrow', 'bands', 'yoke', 'centre', 'split'];
const SPONSORS = [['OKTRA', 'KITE'], ['NOVALUBE', 'OKTRA'], ['KITE', 'NOVALUBE']] as const;

const num = (c: string): number => Number.parseInt(c.slice(1), 16) || 0;
function luma(c: number): number {
  return (0.3 * ((c >> 16) & 255) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255)) / 255;
}

/** Rivals look like their portrait; you wear your car's colours and a helmet; everyone else is put together from
 *  their name, in the colours of their car, so that they look the same in every race. */
export function lookOf(r: Racer): FigureLook {
  if (r.id) return { ...IDENTITY[r.id], number: r.number };
  const main = num(r.primary);
  const near = Math.abs(luma(main) - luma(num(r.secondary))) < 0.12;
  const second = near ? (luma(main) > 0.5 ? 0x201830 : 0xffd166) : num(r.secondary);
  const dark = luma(second) < 0.3 ? second : 0x201830;
  const k = hashString(r.name);
  const pick = <T>(list: readonly T[], bits: number): T => list[(k >>> bits) % list.length] as T;
  const third = luma(main) > 0.6 ? 0xff7a3a : 0xffd166;
  const sponsors = pick(SPONSORS, 6);
  if (r.you) {
    return {
      head: 'helmet', skin: 0xf2cba8, hair: 0, hair2: 0, number: r.number, sponsors: ['OKTRA', 'KITE'],
      face: { ...FACE, eye: 1.06, iris: 0x3a6a4a, browColor: 0x3a2418 },
      suit: { cut: 'arrow', main, second, third, gloves: dark, boots: dark, sole: CREAM },
      shape: { ...SHAPE, height: 1.77 },
    };
  }
  const [hair, hair2] = pick(HAIR, 8);
  const r1 = ((k >>> 12) % 16) / 15;
  const r2 = ((k >>> 17) % 16) / 15;
  const r3 = ((k >>> 22) % 16) / 15;
  const head = pick(HEADS, 0);
  return {
    head, skin: pick(SKIN, 4), hair, hair2, number: r.number, sponsors,
    face: { ...FACE, width: 0.94 + r1 * 0.1, jaw: (head === 'beard' ? 1 : 0.92) + r2 * 0.14, chin: 0.92 + r3 * 0.2, eye: 0.92 + r1 * 0.18, slant: r2 * 0.14 - 0.04, brow: 0.8 + r3 * 0.4, browColor: luma(hair) > 0.5 ? 0x7a6248 : 0x1c1218, nose: 0.88 + r2 * 0.3 },
    suit: { cut: pick(CUTS, 10), main, second, third, gloves: r3 > 0.5 ? dark : second, boots: dark, sole: r1 > 0.5 ? CREAM : third },
    shape: { height: 1.68 + r1 * 0.2, shoulders: 0.93 + r2 * 0.14, waist: 0.9 + r3 * 0.16, hips: 0.92 + r1 * 0.1, limbs: 0.93 + r3 * 0.12, head: 1 },
  };
}

export function actOf(r: Racer, place: 1 | 2 | 3): Act {
  if (r.id) return RIVAL_ACTS[r.id][place];
  if (r.you) return PLAYER_ACTS[place];
  return (FILLER_ACTS[(hashString(r.name) >>> 3) % FILLER_ACTS.length] ?? FILLER_ACTS[0] as (typeof FILLER_ACTS)[number])[place];
}

/** Finish order: those who finished by time, then the others by how far they got. */
export function classify(list: readonly Racer[]): Racer[] {
  return [...list].sort((a, b) => {
    if (a.timeMs >= 0 && b.timeMs >= 0) return a.timeMs - b.timeMs || (a.you ? -1 : b.you ? 1 : 0);
    if (a.timeMs >= 0) return -1;
    if (b.timeMs >= 0) return 1;
    return b.u - a.u;
  });
}

const FALLBACK: Readonly<Record<1 | 2 | 3, string>> = { 1: '#ffd166', 2: '#dfe6f2', 3: '#e0935a' };

/** The top three, and you beside the podium when you are not one of them. */
export function castOf(list: readonly Racer[], colorOf: (id: RivalId) => string): { top: CastMember[]; beside: CastMember | null; place: number } {
  const order = classify(list);
  const top = order.slice(0, 3).map((racer, i): CastMember => {
    const place = (i + 1) as 1 | 2 | 3;
    return { racer, place, look: lookOf(racer), act: actOf(racer, place), color: racer.id ? colorOf(racer.id) : racer.you ? '#ffd166' : FALLBACK[place] };
  });
  const at = order.findIndex((r) => r.you);
  const you = order[at];
  const beside = you && at >= 3 ? { racer: you, place: at + 1, look: lookOf(you), act: at === 3 ? NEAR_ACT : CLAP_ACT, color: '#ffd166' } : null;
  return { top, beside, place: at + 1 };
}
