// Versioned SaveData (CLAUDE.md section 16). Pure: no Three.js / DOM imports.
// migrate() validates every field: bad or missing values fall back to defaults; corrupt JSON
// never crashes the game.
import type { BoxState, GoalState } from '../game/rewards';
import { cleanKit } from '../car/kit';
import { MEMORIES, RIVAL_IDS, newGrudges, type Grudges } from '../game/grudge';
import { CONFIG } from '../config';
import { defaultLook, defaultSetup } from '../car/setup';
import { defaultSettings, type Settings } from '../game/settings';
import { LEGEND_REWARD, cleanCareer, newCareer, type CareerState } from '../game/career';
import { cleanSaid, newSaid, type Said } from '../game/talk';
import { cleanDriver, newDriver, type Driver } from '../people/player';
import { newRally, type CarDamageSnapshot, type DailyRallyState, type PartSnapshot } from '../game/daily';
import { ALL_CARS, CAMERA_MODES, DAMAGE_PARTS, MEDALS, SECRET_CAR, SURFACES, type CarId, type CarLook, type CarSetup, type DamagePart, type Medal, type UpgradeLevels } from '../types';

export interface SaveData {
  v: 2;
  coins: number;
  ownedCars: CarId[];
  setups: Record<CarId, CarSetup>;
  medals: Record<string, Medal>;
  bestMs: Record<string, number>;
  ghosts: Record<string, string>; // base64, budgeted
  shop: { owned: string[]; adProgress: Record<string, number>; lastFreeDay: string };
  daily: { lastDay: string; streak: number; bestMs: Record<string, number> };
  challenge: { tier: number; race: number; losses: Record<string, number>; won: string[] };
  achievements: string[];
  settings: Settings;
  // --- additions ---
  tutorialDone: boolean;
  /** stageId -> play counter value when its ghost was last raced (LRU eviction). */
  ghostPlayed: Record<string, number>;
  playCounter: number;
  // --- v2 (phase 6) ---
  selectedCar: CarId;
  /** Last stage driven (main menu "Continue"), '' = none. */
  lastStage: string;
  /** Best single lap per loop circuit (Time Attack). */
  lapBestMs: Record<string, number>;
  dailyRally: DailyRallyState | null;
  /** One-time UI hints already shown ('medalGrid', ...). */
  hints: string[];
  /** Nitro bottle bought (offered after CONFIG.nitro.unlockRaces finishes). */
  nitro: boolean;
  /** Races finished, any mode but test drives. */
  races: number;
  goals: GoalState;
  box: BoxState;
  /** Difficulty, wins per difficulty, rewards already handed over. */
  career: CareerState;
  /** What the two named rivals think of you. */
  grudges: Grudges;
  /** Stages whose hidden find was collected. */
  eggs: string[];
  /** The player's own driver: name and look. */
  driver: Driver;
  /** What the rivals said lately, so that they do not repeat themselves. */
  said: Said;
  /** Stage layouts these times were set on; times from smaller tracks are dropped. */
  layoutV: number;
}

export const LAYOUT_VERSION = 4;

export const SAVE_VERSION = 2;

export function defaultSave(isMobile = false, lowEnd = false): SaveData {
  const setups = {} as Record<CarId, CarSetup>;
  for (const id of ALL_CARS) setups[id] = defaultSetup(id);
  return {
    v: 2,
    coins: 0,
    ownedCars: ['comet'],
    setups,
    medals: {},
    bestMs: {},
    ghosts: {},
    shop: { owned: [], adProgress: {}, lastFreeDay: '' },
    daily: { lastDay: '', streak: 0, bestMs: {} },
    challenge: { tier: 1, race: 1, losses: {}, won: [] },
    achievements: [],
    settings: defaultSettings(isMobile, lowEnd),
    tutorialDone: false,
    ghostPlayed: {},
    playCounter: 0,
    selectedCar: 'comet',
    lastStage: '',
    lapBestMs: {},
    dailyRally: null,
    hints: [],
    nitro: false,
    races: 0,
    goals: { day: '', progress: [0, 0, 0], boxTaken: false },
    box: { freeDay: '', adDay: '', opened: 0 },
    career: newCareer(),
    grudges: newGrudges(),
    eggs: [],
    driver: newDriver(),
    said: newSaid(),
    layoutV: LAYOUT_VERSION,
  };
}

// ---------- validators ----------
type Obj = Record<string, unknown>;
function obj(x: unknown): Obj | null {
  return typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Obj) : null;
}
function num(x: unknown, def: number, min = -Infinity, max = Infinity): number {
  return typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : def;
}
function int(x: unknown, def: number, min: number, max: number): number {
  return Math.round(num(x, def, min, max));
}
function bool(x: unknown, def: boolean): boolean {
  return typeof x === 'boolean' ? x : def;
}
function str(x: unknown, def: string, maxLen = 64): string {
  return typeof x === 'string' && x.length <= maxLen ? x : def;
}
function oneOf<T extends string | number>(x: unknown, allowed: readonly T[], def: T): T {
  return (allowed as readonly unknown[]).includes(x) ? (x as T) : def;
}
function strArray(x: unknown, maxLen = 64): string[] {
  return Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string' && v.length <= maxLen).slice(0, 1000) : [];
}
function record<T>(x: unknown, val: (v: unknown) => T | undefined): Record<string, T> {
  const o = obj(x);
  const out: Record<string, T> = {};
  if (!o) return out;
  for (const k of Object.keys(o)) {
    if (k.length > 64) continue;
    const v = val(o[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
}
const posNum = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined);
const nonNegInt = (v: unknown): number | undefined => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : undefined);
const HEX = /^#[0-9a-fA-F]{6}$/;

function migrateLook(x: unknown, carId: CarId): CarLook {
  const d = defaultLook(carId);
  const o = obj(x);
  if (!o) return d;
  const kit = cleanKit(o.kit);
  return {
    ...(Object.keys(kit).length > 0 ? { kit } : {}),
    primary: typeof o.primary === 'string' && HEX.test(o.primary) ? o.primary : d.primary,
    secondary: typeof o.secondary === 'string' && HEX.test(o.secondary) ? o.secondary : d.secondary,
    finish: oneOf(o.finish, ['gloss', 'matte', 'metallic', 'pearl', 'chrome', 'flip'] as const, d.finish),
    rimId: str(o.rimId, d.rimId),
    rimColor: typeof o.rimColor === 'string' && HEX.test(o.rimColor) ? o.rimColor : d.rimColor,
    rimScale: oneOf(o.rimScale, [0.95, 1, 1.05] as const, d.rimScale),
    tint: oneOf(o.tint, [0, 1, 2, 3] as const, d.tint),
    decalIds: strArray(o.decalIds).slice(0, 16),
    raceNumber: int(o.raceNumber, d.raceNumber, 0, 99),
    liveryId: o.liveryId === null ? null : str(o.liveryId, d.liveryId ?? '') || null,
  };
}

function migrateSetup(x: unknown, carId: CarId): CarSetup {
  const d = defaultSetup(carId);
  const o = obj(x);
  if (!o) return d;
  const u = obj(o.upgrades);
  const lvl = (k: keyof UpgradeLevels): number => int(u?.[k], 0, 0, 5);
  return {
    carId,
    upgrades: { engine: lvl('engine'), turbo: lvl('turbo'), suspension: lvl('suspension'), tyres: lvl('tyres'), brakes: lvl('brakes'), chassis: lvl('chassis') },
    chassisChoice: oneOf(o.chassisChoice, ['armour', 'light'] as const, d.chassisChoice),
    tyre: oneOf(o.tyre, SURFACES, d.tyre),
    look: migrateLook(o.look, carId),
  };
}

function migrateSettings(x: unknown, isMobile: boolean, lowEnd: boolean): Settings {
  const d = defaultSettings(isMobile, lowEnd);
  const o = obj(x);
  if (!o) return d;
  return {
    quality: oneOf(o.quality, ['low', 'high'] as const, d.quality),
    autoQuality: bool(o.autoQuality, d.autoQuality),
    pixels: num(o.pixels, d.pixels, 0, 2),
    realSnow: bool(o.realSnow, d.realSnow),
    realPixels: num(o.realPixels, d.realPixels, 0, 2),
    units: oneOf(o.units, ['kmh', 'mph'] as const, d.units),
    reduceMotion: bool(o.reduceMotion, d.reduceMotion),
    rivals: bool(o.rivals, d.rivals),
    handling: oneOf(o.handling, ['easy', 'sport'] as const, d.handling),
    steerHelp: bool(o.steerHelp, d.steerHelp),
    intro: bool(o.intro, d.intro),
    podium: bool(o.podium, d.podium),
    autoNext: bool(o.autoNext, d.autoNext),
    raceLine: oneOf(o.raceLine, ['auto', 'on', 'off'] as const, d.raceLine),
    volume: num(o.volume, d.volume, 0, 1),
    camera: oneOf(o.camera, CAMERA_MODES, d.camera),
    autoAccel: bool(o.autoAccel, d.autoAccel),
    music: bool(o.music, d.music),
    musicWhileDriving: bool(o.musicWhileDriving, d.musicWhileDriving),
    voice: bool(o.voice, d.voice),
    colorBlind: bool(o.colorBlind, d.colorBlind),
    textSize: oneOf(o.textSize, [100, 125] as const, d.textSize),
    buttonSize: oneOf(o.buttonSize, ['S', 'M', 'L'] as const, d.buttonSize),
    leftHanded: bool(o.leftHanded, d.leftHanded),
    tilt: bool(o.tilt, d.tilt),
  };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function migrateDamage(x: unknown): CarDamageSnapshot {
  const o = obj(x);
  const partsIn = obj(o?.parts);
  const parts = {} as Record<DamagePart, PartSnapshot>;
  for (const p of DAMAGE_PARTS) {
    const q = obj(partsIn?.[p]);
    const state = oneOf(q?.state, ['ok', 'hanging', 'detached'] as const, 'ok');
    parts[p] = { health: num(q?.health, 100, 0, 100), state };
  }
  return { parts, engine: num(o?.engine, 100, 0, 100) };
}

function migrateGoals(x: unknown): GoalState {
  const o = obj(x);
  const p = Array.isArray(o?.progress) ? o.progress : [];
  return { day: str(o?.day, ''), progress: [0, 1, 2].map((i) => num(p[i], 0, 0, 1000)), boxTaken: bool(o?.boxTaken, false) };
}

function migrateGrudges(x: unknown): Grudges {
  const o = obj(x);
  const out = newGrudges();
  for (const id of RIVAL_IDS) {
    const g = obj(o?.[id]);
    if (!g) continue;
    out[id] = {
      heat: int(g.heat, 0, CONFIG.grudge.heatMin, CONFIG.grudge.heatMax),
      beat: int(g.beat, 0, 0, 1e6),
      lost: int(g.lost, 0, 0, 1e6),
      duel: bool(g.duel, false),
      duelsWon: int(g.duelsWon, 0, 0, 1e6),
      met: bool(g.met, false),
      last: oneOf(g.last, MEMORIES, 'none'),
    };
  }
  return out;
}

function migrateRally(x: unknown, owned: readonly CarId[]): DailyRallyState | null {
  const o = obj(x);
  if (!o || typeof o.day !== 'string' || !DAY.test(o.day)) return null;
  const carId = oneOf(o.carId, ALL_CARS, 'comet');
  const r = newRally(o.day, owned.includes(carId) ? carId : 'comet');
  r.stage = int(o.stage, 0, 0, CONFIG.daily.rallyStages);
  r.totalMs = int(o.totalMs, 0, 0, 1e9);
  r.splitsMs = Array.isArray(o.splitsMs) ? o.splitsMs.filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0).slice(0, CONFIG.daily.rallyStages) : [];
  r.damage = migrateDamage(o.damage);
  r.freeRepairsUsed = int(o.freeRepairsUsed, 0, 0, CONFIG.daily.freeRepairs);
  r.adRepairsUsed = int(o.adRepairsUsed, 0, 0, CONFIG.daily.adRepairs);
  return r;
}

/** Validate anything (parsed JSON, garbage, older versions) into a current SaveData. */
export function migrate(raw: unknown, isMobile = false, lowEnd = false): SaveData {
  const d = defaultSave(isMobile, lowEnd);
  const o = obj(raw);
  if (!o) return d;
  // v1 -> v2: every v1 field keeps its meaning; v2 adds fields that default when missing
  // (selectedCar, lastStage, lapBestMs, dailyRally, hints, challenge.won). v is checked, not
  // trusted: a newer or unknown version is still validated field by field.
  const owned = strArray(o.ownedCars).filter((c): c is CarId => (ALL_CARS as readonly string[]).includes(c));
  const ownedCars: CarId[] = owned.includes('comet') ? Array.from(new Set(owned)) : ['comet', ...new Set(owned)];
  const career = cleanCareer(o.career);
  // The secret car belongs to whoever earned it, and to nobody else
  const at = ownedCars.indexOf(SECRET_CAR);
  if (career.claimed.includes(LEGEND_REWARD) && at < 0) ownedCars.push(SECRET_CAR);
  else if (!career.claimed.includes(LEGEND_REWARD) && at >= 0) ownedCars.splice(at, 1);
  const selected = oneOf(o.selectedCar, ALL_CARS, 'comet');
  const setupsIn = obj(o.setups);
  const setups = {} as Record<CarId, CarSetup>;
  for (const id of ALL_CARS) setups[id] = migrateSetup(setupsIn?.[id], id);
  const shop = obj(o.shop);
  const daily = obj(o.daily);
  const ch = obj(o.challenge);
  // Times and ghosts from before the tracks grew would be impossible to beat. Medals stay.
  const sameLayout = o.layoutV === LAYOUT_VERSION;
  const ghosts = !sameLayout ? {} : record(o.ghosts, (v) => (typeof v === 'string' && v.length < CONFIG.ghost.storageBudgetBytes ? v : undefined));
  return {
    v: 2,
    coins: int(o.coins, 0, 0, 1e9),
    ownedCars,
    setups,
    medals: record(o.medals, (v) => (MEDALS.includes(v as Medal) ? (v as Medal) : undefined)),
    bestMs: sameLayout ? record(o.bestMs, posNum) : {},
    ghosts,
    shop: {
      owned: strArray(shop?.owned),
      adProgress: record(shop?.adProgress, nonNegInt),
      lastFreeDay: str(shop?.lastFreeDay, ''),
    },
    daily: {
      lastDay: str(daily?.lastDay, ''),
      streak: int(daily?.streak, 0, 0, 100000),
      bestMs: record(daily?.bestMs, posNum),
    },
    challenge: {
      tier: int(ch?.tier, 1, 1, CONFIG.challenge.tiers + 1),
      race: int(ch?.race, 1, 1, CONFIG.challenge.racesPerTier),
      losses: record(ch?.losses, nonNegInt),
      won: strArray(ch?.won, 16).filter((id) => /^c\d-\d$/.test(id)),
    },
    achievements: strArray(o.achievements),
    settings: migrateSettings(o.settings, isMobile, lowEnd),
    tutorialDone: bool(o.tutorialDone, false),
    ghostPlayed: record(o.ghostPlayed, nonNegInt),
    playCounter: int(o.playCounter, 0, 0, Number.MAX_SAFE_INTEGER),
    selectedCar: ownedCars.includes(selected) ? selected : 'comet',
    lastStage: str(o.lastStage, ''),
    lapBestMs: sameLayout ? record(o.lapBestMs, posNum) : {},
    dailyRally: migrateRally(o.dailyRally, ownedCars),
    hints: strArray(o.hints, 32).slice(0, 64),
    nitro: bool(o.nitro, false),
    goals: migrateGoals(o.goals),
    box: { freeDay: str(obj(o.box)?.freeDay, ''), adDay: str(obj(o.box)?.adDay, ''), opened: int(obj(o.box)?.opened, 0, 0, 1e6) },
    career,
    grudges: migrateGrudges(o.grudges),
    eggs: strArray(o.eggs, 32).slice(0, 64),
    driver: cleanDriver(o.driver),
    said: cleanSaid(o.said),
    layoutV: LAYOUT_VERSION,
    // Older saves have no counter: every stage with a time is one race.
    races: int(o.races, Object.keys(record(o.bestMs, posNum)).length, 0, Number.MAX_SAFE_INTEGER),
  };
}

/** Parse + migrate a stored string. Never throws. */
export function parseSave(json: string | null, isMobile = false, lowEnd = false): SaveData {
  if (json === null) return defaultSave(isMobile, lowEnd);
  try {
    return migrate(JSON.parse(json) as unknown, isMobile, lowEnd);
  } catch {
    return defaultSave(isMobile, lowEnd);
  }
}

export function serializeSave(s: SaveData): string {
  return JSON.stringify(s);
}

/** Total stored ghost bytes. */
export function ghostTotal(s: SaveData): number {
  let t = 0;
  for (const k of Object.keys(s.ghosts)) t += s.ghosts[k]?.length ?? 0;
  return t;
}

/** Store a PB ghost, then evict least-recently-raced ghosts until within the budget. */
export function putGhost(s: SaveData, stageId: string, b64: string, budget: number = CONFIG.ghost.storageBudgetBytes): void {
  s.ghosts[stageId] = b64;
  touchGhost(s, stageId);
  while (ghostTotal(s) > budget) {
    let victim: string | null = null;
    let oldest = Infinity;
    for (const k of Object.keys(s.ghosts)) {
      if (k === stageId) continue;
      const t = s.ghostPlayed[k] ?? 0;
      if (t < oldest) {
        oldest = t;
        victim = k;
      }
    }
    if (victim === null) break; // only the new ghost is left
    delete s.ghosts[victim];
    delete s.ghostPlayed[victim];
  }
}

export function touchGhost(s: SaveData, stageId: string): void {
  s.playCounter++;
  s.ghostPlayed[stageId] = s.playCounter;
}
