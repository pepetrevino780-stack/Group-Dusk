// Daily content (CLAUDE.md sections 10, 13.7). Pure: no Three.js / DOM.
// Daily Record: 1 seeded stage, fixed car (rotating by day), stock upgrades, the day's tyre.
// Daily Rally: 3 seeded stages with the player's own car; damage carries over between stages.
import { CONFIG } from '../config';
import { Rng, hashString, utcDateString, utcDayIndex } from '../core/rng';
import { CAR_IDS, DAMAGE_PARTS, type Biome, type CarId, type DamagePart, type PartState, type Surface, type TyreType } from '../types';
import { randomCourse } from '../stage/randomCourse';
import { rally, type StageParams } from '../stage/stages';
import { WEATHER_OF } from '../stage/weather';

/** Lands the daily stages are written for. */
const DAILY_LANDS: readonly Biome[] = ['forest', 'desert', 'snow'];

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
  return DAILY_LANDS[seed % DAILY_LANDS.length] ?? 'forest';
}

function mainSurface(b: Biome): Surface {
  return b === 'snow' ? 'snow' : 'gravel';
}

/** The day's tyre: matches the stage's main surface. */
export function dailyTyre(day: string): TyreType {
  return mainSurface(biomeFor(dailySeed(day)));
}

const made = new Map<string, StageParams>();

/** A stage written by the date: its own course, its own weather. Kept, because menus ask for it often. */
function seededParams(id: string, seed: number, biome: Biome, lengthRange: readonly [number, number], name: string): StageParams {
  const old = made.get(id);
  if (old) return old;
  const rng = new Rng(seed);
  const lengthM = rng.range(lengthRange[0], lengthRange[1]);
  const weather = rng.pick(WEATHER_OF[biome]);
  const { legs, widthM } = randomCourse(rng, biome, lengthM, Math.round(rng.range(14, 16.5) * 2) / 2);
  const p = rally(id, biome, {
    name,
    legs,
    widthM,
    weather,
    ...(weather === 'night' || weather === 'aurora' ? { night: 0.85 } : weather === 'storm' ? { night: 0.6 } : {}),
    character: 'Written by today\'s date: every player drives the same road in the same weather.',
    stars: 3,
    unlock: { kind: 'start' },
  }, seed);
  if (made.size > 12) made.clear();
  made.set(id, p);
  return p;
}

export function dailyRecordParams(day: string): StageParams {
  const seed = dailySeed(day);
  return seededParams(dailyRecordId(day), seed, biomeFor(seed), D.lengthM, `Daily Record ${day}`);
}

export function dailyRallyParams(day: string, k: number): StageParams {
  const seed = hashString(`daily-${compactDay(day)}-rally-${k}`);
  return seededParams(dailyRallyId(day, k), seed, DAILY_LANDS[k % DAILY_LANDS.length] ?? 'forest', D.rallyLengthM, `Daily Rally ${k + 1}/${D.rallyStages}`);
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
