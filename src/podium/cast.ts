// Who stands on the podium and what they look like. Pure.
import { hashString } from '../core/rng';
import type { RivalId } from '../game/grudge';
import type { CarId } from '../types';
import { CLAP_ACT, FILLER_ACTS, NEAR_ACT, PLAYER_ACTS, RIVAL_ACTS, type Act } from './acts';
import type { FigureLook, HeadKind } from './figure';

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

const RIVAL_LOOK: Readonly<Record<RivalId, FigureLook>> = {
  roxy: { head: 'roxy', skin: 0xc98a62, hair: 0x2a1430, suit: 0xd8362a, trim: 0x2a1a2e, dark: 0x15101f, height: 1.8, build: 1.16 },
  silas: { head: 'silas', skin: 0xf0cdb0, hair: 0xdfe6f2, suit: 0xe8f0ff, trim: 0x1f3a8b, dark: 0x1a2444, height: 1.88, build: 0.95 },
  wren: { head: 'wren', skin: 0xf2c6a0, hair: 0xe8782a, suit: 0x2f6245, trim: 0xe8782a, dark: 0x1c2e22, height: 1.62, build: 0.9 },
  juno: { head: 'juno', skin: 0x8a5a3c, hair: 0x5a1f9a, suit: 0xf2c81e, trim: 0x5a1f9a, dark: 0x1c1430, height: 1.72, build: 0.96 },
  greta: { head: 'greta', skin: 0xefc7a8, hair: 0xf4f0ea, suit: 0x8a2442, trim: 0xf0e6d6, dark: 0x3a1424, height: 1.64, build: 0.98 },
};
const SKIN = [0xf2cba8, 0xe0a87c, 0xc68a5e, 0x9a6440, 0x6a4028] as const;
const HAIR = [0x2a1c18, 0x5a3420, 0xb8763a, 0xe0c070, 0x3a3440, 0xa8a4b0] as const;
const HEADS: readonly HeadKind[] = ['short', 'bun', 'beard', 'cap'];

const num = (c: string): number => Number.parseInt(c.slice(1), 16) || 0;
function luma(c: number): number {
  return (0.3 * ((c >> 16) & 255) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255)) / 255;
}

export function lookOf(r: Racer): FigureLook {
  if (r.id) return RIVAL_LOOK[r.id];
  const suit = num(r.primary);
  const trim = num(r.secondary);
  const dark = luma(trim) < 0.3 ? trim : 0x201830;
  if (r.you) return { head: 'helmet', skin: 0xf2cba8, hair: 0, suit, trim: Math.abs(luma(suit) - luma(trim)) < 0.12 ? 0xffd166 : trim, dark, height: 1.76, build: 1.02 };
  const k = hashString(r.name);
  return {
    head: HEADS[k % HEADS.length] ?? 'short',
    skin: SKIN[(k >>> 4) % SKIN.length] ?? SKIN[0],
    hair: HAIR[(k >>> 8) % HAIR.length] ?? HAIR[0],
    suit, trim, dark,
    height: 1.66 + ((k >>> 12) % 20) / 100,
    build: 0.93 + ((k >>> 17) % 16) / 100,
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
