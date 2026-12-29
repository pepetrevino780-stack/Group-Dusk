// The three Career difficulties. Every rival's car is built from the player's own (its model and upgrades, whatever
// he drives today), a few per cent better or worse, with a strong and a weak side. Made once when the race is
// loaded and never touched while it runs. Pure.
import { CONFIG } from '../config';
import { Rng, hashString } from '../core/rng';
import { DIFFICULTIES, type CarSetup, type CarTune, type Difficulty } from '../types';
import { RIVALS } from './grudge';
import type { FieldEntry } from './field';
import { PACE_TABLE } from './paceTable';

const C = CONFIG.difficulty;

export type ProfileId = keyof typeof C.profiles;
export const PROFILE_IDS = Object.keys(C.profiles) as readonly ProfileId[];

export const DIFFICULTY_LABEL: Readonly<Record<Difficulty, string>> = { easy: 'EASY', normal: 'NORMAL', hard: 'HARD' };
/** Shown on the grid: what this car is good at. */
export const PROFILE_LABEL: Readonly<Record<ProfileId, string>> = { accel: 'QUICK OUT OF CORNERS', speed: 'TOP SPEED', corners: 'CORNERS', grip: 'GRIP', allround: 'ALL-ROUNDER' };

/** How the drivers of a grid drive: slowest and quickest. */
export function careerPace(d: Difficulty, tier: number, stageId = ''): [number, number] {
  const add = (tier - 1) * C[d].perTier + (PACE_TABLE[stageId]?.[DIFFICULTIES.indexOf(d)] ?? 0);
  return [C[d].pace[0] + add, C[d].pace[1] + add];
}

/** What n cars are worth against the player's, best first.
 *  Easy and Hard: spread over the range. Normal: some better, some the same, some worse. */
export function carLevels(d: Difficulty, n: number): number[] {
  const [lo, hi] = C[d].level;
  if (n <= 0) return [];
  if (d !== 'normal') return Array.from({ length: n }, (_v, i) => (n === 1 ? (lo + hi) / 2 : hi - ((hi - lo) * i) / (n - 1)));
  if (n === 1) return [1];
  const above = Math.max(1, Math.round(n * 0.36));
  const below = Math.max(1, Math.floor(n * 0.3));
  return Array.from({ length: n }, (_v, i) => (i < above ? hi - (i * (hi - 1)) / (above + 1) : i >= n - below ? lo + ((n - 1 - i) * (1 - lo)) / (below + 1) : 1));
}

/** The five numbers of a car worth `level`, relative to that level: its strong and weak side (`shape` 0..1 = how
 *  pronounced), and less of the difference in the top speed than in the rest. They add up to 5. */
export function tuneOf(p: ProfileId, shape: number, level = 1): CarTune {
  const s = C.profiles[p];
  const top = ((level - 1) * (C.topShare - 1)) / level;
  const other = -top / 4;
  return { accel: 1 + s.accel * shape + other, top: 1 + s.top * shape + top, handling: 1 + s.handling * shape + other, brakes: 1 + s.brakes * shape + other, traction: 1 + s.traction * shape + other };
}

/** A car's worth against the player's: the mean of its five numbers. */
export function overall(level: number, t: CarTune): number {
  return (level * (t.accel + t.top + t.handling + t.brakes + t.traction)) / 5;
}

/** Gives every rival of a Career grid the player's car, as good as the difficulty says. The quickest drivers get the
 *  best cars; the five who remember always have the same strong side, the others get one each per race. */
export function tuneField(field: FieldEntry[], player: CarSetup, d: Difficulty, key: string): FieldEntry[] {
  const levels = carLevels(d, field.length);
  const order = field.map((_, i) => i).sort((a, b) => (field[b]?.gripUse ?? 0) - (field[a]?.gripUse ?? 0));
  const taken = new Set(field.flatMap((f) => (f.grudge ? [RIVALS[f.grudge.id].profile] : [])));
  // First the sides nobody on this grid has yet
  const rng = new Rng(hashString(`profiles-${key}`));
  const pool = [...rng.shuffle(PROFILE_IDS.filter((p) => !taken.has(p))), ...rng.shuffle([...PROFILE_IDS])];
  order.forEach((i, rank) => {
    const f = field[i];
    if (!f) return;
    const profile = f.grudge ? RIVALS[f.grudge.id].profile : (pool.shift() ?? 'allround');
    f.profile = profile;
    f.setup = { ...f.setup, like: { carId: player.carId, upgrades: { ...player.upgrades }, chassisChoice: player.chassisChoice, level: levels[rank] ?? 1, tune: tuneOf(profile, C[d].shape, levels[rank] ?? 1) } };
  });
  return field;
}
