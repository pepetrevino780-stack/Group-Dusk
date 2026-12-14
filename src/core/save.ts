// Versioned SaveData (CLAUDE.md section 16). Pure: no Three.js / DOM imports.
// migrate() validates every field: bad or missing values fall back to defaults; corrupt JSON
// never crashes the game.
import { CONFIG } from '../config';
import { defaultLook, defaultSetup } from '../car/setup';
import { defaultSettings, type Settings } from '../game/settings';
import { CAMERA_MODES, CAR_IDS, MEDALS, SURFACES, type CarId, type CarLook, type CarSetup, type Medal, type UpgradeLevels } from '../types';

export interface SaveData {
  v: 1;
  coins: number;
  ownedCars: CarId[];
  setups: Record<CarId, CarSetup>;
  medals: Record<string, Medal>;
  bestMs: Record<string, number>;
  ghosts: Record<string, string>; // base64, budgeted
  shop: { owned: string[]; adProgress: Record<string, number>; lastFreeDay: string };
  daily: { lastDay: string; streak: number; bestMs: Record<string, number> };
  challenge: { tier: number; race: number; losses: Record<string, number> };
  achievements: string[];
  settings: Settings;
  // --- additions ---
  tutorialDone: boolean;
  /** stageId -> play counter value when its ghost was last raced (LRU eviction). */
  ghostPlayed: Record<string, number>;
  playCounter: number;
}

export const SAVE_VERSION = 1;

export function defaultSave(isMobile = false): SaveData {
  const setups = {} as Record<CarId, CarSetup>;
  for (const id of CAR_IDS) setups[id] = defaultSetup(id);
  return {
    v: 1,
    coins: 0,
    ownedCars: ['comet'],
    setups,
    medals: {},
    bestMs: {},
    ghosts: {},
    shop: { owned: [], adProgress: {}, lastFreeDay: '' },
    daily: { lastDay: '', streak: 0, bestMs: {} },
    challenge: { tier: 1, race: 1, losses: {} },
    achievements: [],
    settings: defaultSettings(isMobile),
    tutorialDone: false,
    ghostPlayed: {},
    playCounter: 0,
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
  return {
    primary: typeof o.primary === 'string' && HEX.test(o.primary) ? o.primary : d.primary,
    secondary: typeof o.secondary === 'string' && HEX.test(o.secondary) ? o.secondary : d.secondary,
    finish: oneOf(o.finish, ['gloss', 'matte', 'metallic', 'pearl', 'chrome'] as const, d.finish),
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

function migrateSettings(x: unknown, isMobile: boolean): Settings {
  const d = defaultSettings(isMobile);
  const o = obj(x);
  if (!o) return d;
  return {
    quality: oneOf(o.quality, ['low', 'high'] as const, d.quality),
    units: oneOf(o.units, ['kmh', 'mph'] as const, d.units),
    reduceMotion: bool(o.reduceMotion, d.reduceMotion),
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

/** Validate anything (parsed JSON, garbage, older versions) into a current SaveData. */
export function migrate(raw: unknown, isMobile = false): SaveData {
  const d = defaultSave(isMobile);
  const o = obj(raw);
  if (!o) return d;
  // Future versions: transform older shapes here before validating (v is checked, not trusted).
  const owned = strArray(o.ownedCars).filter((c): c is CarId => (CAR_IDS as readonly string[]).includes(c));
  const setupsIn = obj(o.setups);
  const setups = {} as Record<CarId, CarSetup>;
  for (const id of CAR_IDS) setups[id] = migrateSetup(setupsIn?.[id], id);
  const shop = obj(o.shop);
  const daily = obj(o.daily);
  const ch = obj(o.challenge);
  const ghosts = record(o.ghosts, (v) => (typeof v === 'string' && v.length < CONFIG.ghost.storageBudgetBytes ? v : undefined));
  return {
    v: 1,
    coins: int(o.coins, 0, 0, 1e9),
    ownedCars: owned.includes('comet') ? Array.from(new Set(owned)) : ['comet', ...new Set(owned)],
    setups,
    medals: record(o.medals, (v) => (MEDALS.includes(v as Medal) ? (v as Medal) : undefined)),
    bestMs: record(o.bestMs, posNum),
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
      tier: int(ch?.tier, 1, 1, 5),
      race: int(ch?.race, 1, 1, 4),
      losses: record(ch?.losses, nonNegInt),
    },
    achievements: strArray(o.achievements),
    settings: migrateSettings(o.settings, isMobile),
    tutorialDone: bool(o.tutorialDone, false),
    ghostPlayed: record(o.ghostPlayed, nonNegInt),
    playCounter: int(o.playCounter, 0, 0, Number.MAX_SAFE_INTEGER),
  };
}

/** Parse + migrate a stored string. Never throws. */
export function parseSave(json: string | null, isMobile = false): SaveData {
  if (json === null) return defaultSave(isMobile);
  try {
    return migrate(JSON.parse(json) as unknown, isMobile);
  } catch {
    return defaultSave(isMobile);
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
