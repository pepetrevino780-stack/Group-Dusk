// Daily content (CLAUDE.md sections 10, 13.7). Pure: no Three.js / DOM.
// Daily Record: 1 seeded stage, fixed car (rotating by day), stock upgrades, the day's tyre.
// Daily Rally: 3 seeded stages with the player's own car; damage carries over between stages.
import { CONFIG } from '../config';
import { Rng, hashString, utcDateString, utcDayIndex } from '../core/rng';
import { CAR_IDS, DAMAGE_PARTS, type Biome, type CarId, type DamagePart, type PartState, type Surface, type TyreType } from '../types';
import { BIOMES, type StageParams } from '../stage/stages';
import { medalTimesFromAuthor } from './medals';

const D = CONFIG.daily;

/** 'YYYY-MM-DD' (UTC) for a Date. */
export function utcDay(now: Date = new Date()): string {
  return utcDateString(now);
}

/** 'YYYYMMDD' */
export function compactDay(day: string): string {
  return day.replace(/-/g, '');
}

/** Spec: seed = hashString('daily-' + yyyymmddUTC). */
export function dailySeed(day: string): number {
  return hashString('daily-' + compactDay(day));
}

export function dailyRecordId(day: string): string {
  return 'daily-' + compactDay(day);
}

export function dailyRallyId(day: string, k: number): string {
  return `daily-${compactDay(day)}-r${k + 1}`;
}

export function isDailyId(id: string): boolean {
  return /^daily-\d{8}(-r[1-3])?$/.test(id);
}

/** Car of the day: cars[dayIndex % 6]. */
export function dailyCar(day: string): CarId {
  const i = utcDayIndex(day);
  return CAR_IDS[((i % CAR_IDS.length) + CAR_IDS.length) % CAR_IDS.length] ?? 'comet';
}

function biomeFor(seed: number): Biome {
  return BIOMES[seed % BIOMES.length] ?? 'forest';
}

function mainSurface(b: Biome): Surface {
  return b === 'snow' ? 'snow' : 'gravel';
}

/** The day's tyre: matches the stage's main surface. */
export function dailyTyre(day: string): TyreType {
  return mainSurface(biomeFor(dailySeed(day)));
}

/** Seeded stage parameters (medal times are placeholders until the loader simulates them). */
function seededParams(id: string, seed: number, biome: Biome, lengthRange: readonly [number, number], name: string): StageParams {
  const rng = new Rng(seed);
  const lengthM = Math.round(rng.range(lengthRange[0], lengthRange[1]));
  const surf = mainSurface(biome);
  const tarmacFrom = rng.chance(0.35) ? rng.range(0.5, 0.7) : null;
  const jumps: number[] = [];
  if (rng.chance(0.5)) jumps.push(Math.round(lengthM * rng.range(0.3, 0.6)));
  const narrow = rng.chance(0.4) ? [{ from: 0.4, to: 0.52, widthM: 12.5 }] : [];
  const tier: 1 | 2 | 3 = biome === 'forest' ? 1 : biome === 'desert' ? 2 : 3;
  return {
    def: {
      id,
      seed,
      biome,
      kind: 'point',
      laps: 1,
      lengthM,
      tier,
      medalTimesMs: medalTimesFromAuthor(lengthM * 40),
    },
    name,
    widthM: rng.range(15, 18),
    open: { radiusM: 235 },
    narrow,
    surfaces: tarmacFrom === null ? [{ from: 0, surface: surf }] : [{ from: 0, surface: surf }, { from: tarmacFrom, surface: 'tarmac' }],
    jumps,
    walk: { headingMaxDeg: rng.range(26, 36), segmentM: [CONFIG.stage.segmentM[0] * CONFIG.stageScale.length, CONFIG.stage.segmentM[1] * CONFIG.stageScale.length] },
    barriers: [],
    treeDensity: 1,
    tutorial: false,
    targetS: Math.round(lengthM / 55),
    stars: 3,
    unlock: { kind: 'start' },
    surfaceLabel: tarmacFrom === null ? surf : `${surf} → tarmac`,
    character: 'Seeded from today\'s date (UTC): every player drives the same stage.',
  };
}

export function dailyRecordParams(day: string): StageParams {
  const seed = dailySeed(day);
  return seededParams(dailyRecordId(day), seed, biomeFor(seed), D.lengthM, `Daily Record ${day}`);
}

export function dailyRallyParams(day: string, k: number): StageParams {
  const seed = hashString(`daily-${compactDay(day)}-rally-${k}`);
  return seededParams(dailyRallyId(day, k), seed, BIOMES[k % BIOMES.length] ?? 'forest', D.rallyLengthM, `Daily Rally ${k + 1}/${D.rallyStages}`);
}

/** Parse any daily id back into parameters (null for non-daily ids). */
export function dailyParamsFor(id: string): StageParams | null {
  const m = /^daily-(\d{4})(\d{2})(\d{2})(?:-r([1-3]))?$/.exec(id);
  if (!m) return null;
  const day = `${m[1]}-${m[2]}-${m[3]}`;
  return m[4] ? dailyRallyParams(day, Number(m[4]) - 1) : dailyRecordParams(day);
}

// ---------- streak (gentle: missing a day freezes it, never resets) ----------
export interface DailyStreak {
  lastDay: string;
  streak: number;
}

/** Call when the Daily Record is played on `day`. Returns true if the streak grew. */
export function touchStreak(s: DailyStreak, day: string): boolean {
  if (s.lastDay === day) return false;
  if (s.lastDay !== '' && s.lastDay > day) return false; // clock went backwards: ignore
  s.streak++;
  s.lastDay = day;
  return true;
}

// ---------- Daily Rally state ----------
export interface PartSnapshot {
  health: number;
  state: PartState;
}

export interface CarDamageSnapshot {
  parts: Record<DamagePart, PartSnapshot>;
  engine: number;
}

export interface DailyRallyState {
  day: string;
  /** Next stage to drive (0..rallyStages); rallyStages = finished. */
  stage: number;
  carId: CarId;
  totalMs: number;
  splitsMs: number[];
  damage: CarDamageSnapshot;
  freeRepairsUsed: number;
  adRepairsUsed: number;
}

export function pristineDamage(): CarDamageSnapshot {
  const parts = {} as Record<DamagePart, PartSnapshot>;
  for (const p of DAMAGE_PARTS) parts[p] = { health: 100, state: 'ok' };
  return { parts, engine: 100 };
}

export function newRally(day: string, carId: CarId): DailyRallyState {
  return { day, stage: 0, carId, totalMs: 0, splitsMs: [], damage: pristineDamage(), freeRepairsUsed: 0, adRepairsUsed: 0 };
}

export function rallyFinished(r: DailyRallyState): boolean {
  return r.stage >= D.rallyStages;
}

export function isDamaged(d: CarDamageSnapshot): boolean {
  if (d.engine < 100) return true;
  return DAMAGE_PARTS.some((p) => d.parts[p].state !== 'ok' || d.parts[p].health < 100);
}

export type RepairKind = 'free' | 'ad';

export function repairAvailable(r: DailyRallyState, kind: RepairKind): boolean {
  if (!isDamaged(r.damage) || rallyFinished(r)) return false;
  return kind === 'free' ? r.freeRepairsUsed < D.freeRepairs : r.freeRepairsUsed >= D.freeRepairs && r.adRepairsUsed < D.adRepairs;
}

/** Apply a repair (the ad variant only after a fully watched rewarded ad). */
export function repair(r: DailyRallyState, kind: RepairKind): boolean {
  if (!repairAvailable(r, kind)) return false;
  r.damage = pristineDamage();
  if (kind === 'free') r.freeRepairsUsed++;
  else r.adRepairsUsed++;
  return true;
}

/** Record a finished rally stage. */
export function completeRallyStage(r: DailyRallyState, timeMs: number, damage: CarDamageSnapshot): void {
  if (rallyFinished(r)) return;
  r.totalMs += Math.max(0, Math.round(timeMs));
  r.splitsMs.push(r.totalMs);
  r.damage = damage;
  r.stage++;
}

export function dailyRallyBestKey(day: string): string {
  return `rally-${compactDay(day)}`;
}
