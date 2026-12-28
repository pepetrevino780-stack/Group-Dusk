// Stage list (CLAUDE.md section 21). Stages are generated from fixed seeds + these parameters.
// Seeds are hashString(id) unless `seedSalt` is set (a salt picked for good flow, recorded here).
import { hashString, hashCombine } from '../core/rng';
import { medalTimesFromAuthor } from '../game/medals';
import type { Biome, Ground, StageDef, Surface } from '../types';
import { CONFIG } from '../config';
import type { SideRoadDef } from './sideRoads';
import type { OpenParams } from './openUp';
import { SURFACE_OF, compileCourse, estimateMs, type Course, type Leg } from './course';
import { WEATHER_GRIP, type WeatherId } from './weather';
import { BIOME_INFO } from './biomes';
import { LANDS, type MapDef } from './maps';
import { MAP_TABLE } from './maps/table';

/** A piece of a hand-made layout: an arc when turnDeg is set (+ = left), else a straight. */
export interface Piece {
  len: number;
  turnDeg?: number;
  dh?: number; // height change over the piece (m)
}

/** Random-walk overrides (defaults: CONFIG.stage). */
export interface WalkParams {
  headingMaxDeg?: number;
  segmentM?: readonly [number, number];
  heightMaxM?: number;
}

/** Closed circuit shape: polar r(theta) = R0 (1 + sum a_k sin(k theta + phase_k)), stretched. */
export interface LoopShape {
  aspect: number; // x / z stretch (1 = round, 1.8 = oval)
  wobble: number; // harmonic amplitude 0..0.2
  heightAmpM: number;
  points: number; // control points (12..30)
}

export type Unlock =
  | { kind: 'start' }
  | { kind: 'stage'; id: string } // that race finished (medal or not)
  | { kind: 'medals'; n: number; land: Biome }; // medal points (see NOTES "Progression"), or every race of that land finished

export interface StageParams {
  def: StageDef;
  name: string;
  widthM: number;
  /** Narrow sections as fractions of the length. */
  narrow: Array<{ from: number; to: number; widthM: number }>;
  /** Surface by share of length (first entry from 0). */
  surfaces: Array<{ from: number; surface: Surface; ground?: Ground }>;
  /** Jump lips, metres along the centerline. */
  jumps: number[];
  /** Hand-made layout (tutorial, hairpin ladder). Without it: seeded random walk / loop. */
  script?: Piece[];
  walk?: WalkParams;
  /** Bends opened up for full speed (openUp.ts). */
  open?: OpenParams;
  /** A course written leg by leg (course.ts): its centre line and everything that stands along it. */
  course?: Course;
  /** What the sky does here: always the same, so best times stay comparable. */
  weather?: WeatherId;
  /** Trees stand this close to the road edge (m; default CONFIG.trees.clearRoadM). */
  treeClearM?: number;
  /** Length on the drawing board (m), before opening up. Default: def.lengthM. */
  drawM?: number;
  loop?: LoopShape;
  /** Soft barrier rows (hay bales) or rock walls along one side, in metres. */
  barriers: Array<{ from: number; to: number; side: 'L' | 'R'; kind?: 'bale' | 'rock' }>;
  /** Alternative paths (default: stage/sideRoadTable.ts). */
  sideRoads?: readonly SideRoadDef[];
  treeDensity: number;
  tutorial: boolean;
  /** Bank multiplier (still clamped to +-8 deg). */
  bankMul?: number;
  /** Extra grip multiplier for the whole stage (ice). */
  gripMul?: number;
  /** 0 = normal dusk, 1 = darkest night sky. */
  night?: number;
  /** Section 21 target time (s; per lap for loops) and difficulty stars: menu display only. */
  targetS: number;
  stars: number;
  unlock: Unlock;
  /** Display surface label ("gravel → tarmac", "sand-gravel", "ice"). */
  surfaceLabel: string;
  character: string;
}

/** Jump lips (m) of the flat-out stages: only where the landing is straight. */
const JUMPS: Readonly<Record<string, readonly number[]>> = {
  'forest-01': [865],
  'desert-01': [1095, 1955, 2730],
  'loop-mesa': [1440],
};

function def(id: string, biome: Biome, lengthM: number, opts: { kind?: 'point' | 'loop'; laps?: number; technical?: boolean; authorMs?: number; seedSalt?: number; guaranteedBronze?: boolean } = {}): StageDef {
  const seed = opts.seedSalt ? hashCombine(hashString(id), opts.seedSalt) : hashString(id);
  return {
    id,
    seed,
    biome,
    kind: opts.kind ?? 'point',
    laps: opts.laps ?? 1,
    lengthM,
    tier: BIOME_INFO[biome].tier,
    medalTimesMs: medalTimesFromAuthor(MAP_TABLE[id]?.[1] ?? opts.authorMs ?? lengthM * 50, opts.guaranteedBronze ?? false, opts.technical ?? false),
  };
}

const gravel = [{ from: 0, surface: 'gravel' as Surface }];

// forest-01 "Pinewood Sprint": wide and gentle, every tutorial beat at its section-20 distance.
const FOREST_01: Piece[] = [
  { len: 130 }, // start straight (prompt 1: hold gas)
  { len: 70, turnDeg: 40, dh: 2 }, // ~130 m gentle left, r 100 "5" (prompt 2: steer)
  { len: 55, dh: 1 },
  { len: 60, turnDeg: -55, dh: -1 }, // ~255 m medium right "4" (prompt 3: pace note)
  { len: 155 }, // straight with the jump lip at 400 m (prompt 4)
  { len: 60, dh: -1 }, // braking zone
  { len: 40, turnDeg: -165 }, // ~530 m hairpin right, r 14 (prompt 5: handbrake)
  { len: 40 },
  { len: 55, turnDeg: 70, dh: 1 }, // ~616 m left with hay bales outside (step 6)
  { len: 80, dh: -2 },
  { len: 70, turnDeg: -45 },
  { len: 67, turnDeg: 35, dh: 1 },
  { len: 110 }, // finish straight
];

/**
 * Opened up for full speed (openUp.ts): smallest bend radius, share of the drawn turning that is kept,
 * lap length of the circuits.
 */
const OPEN: Readonly<Record<string, OpenParams>> = {
  'forest-01': { radiusM: 220, turn: 0.62 },
  'desert-01': { radiusM: 230 },
  'loop-mesa': { radiusM: 230, lapM: 2800 },
};

/** Real lengths once opened up (m; per lap), from `npm run probe -- flat`. Checked by tests/stage.test.ts. */
const LENGTH_M: Readonly<Record<string, number>> = {
  'forest-01': 2635,
  'desert-01': 3264,
  'loop-mesa': 2800,
};

/** The drawing made big enough for 300 km/h: longer, wider, every bend opened up. */
export function enlarge(p: StageParams): StageParams {
  const { length, width: W, height: H, minWidthM, minNarrowM } = CONFIG.stageScale;
  const open = OPEN[p.def.id] ?? { radiusM: 230 };
  const L = length;
  const seg = p.walk?.segmentM ?? CONFIG.stage.segmentM;
  const real = LENGTH_M[p.def.id] ?? Math.round(p.def.lengthM * L);
  return {
    ...p,
    def: { ...p.def, lengthM: real },
    drawM: p.def.lengthM * L,
    open,
    widthM: Math.max(minWidthM, p.widthM * W),
    narrow: p.narrow.map((n) => ({ ...n, widthM: Math.max(minNarrowM, n.widthM * W) })),
    jumps: [...(JUMPS[p.def.id] ?? [])],
    // Drawn along the old length; the share of the stage stays the same
    barriers: p.barriers.map((b) => ({ ...b, from: (b.from / p.def.lengthM) * real, to: (b.to / p.def.lengthM) * real })),
    walk: { ...p.walk, segmentM: [seg[0] * L, seg[1] * L], heightMaxM: (p.walk?.heightMaxM ?? CONFIG.stage.heightMaxM) * H },
    ...(p.script ? { script: p.script.map((q) => ({ ...q, len: q.len * L, dh: (q.dh ?? 0) * H })) } : {}),
  };
}

/** The flat-out stages at drawing-board size; every distance in here is before enlarging. */
const FAST: Readonly<Record<string, StageParams>> = Object.fromEntries([
  {
    def: def('forest-01', 'forest', 990, { guaranteedBronze: true }),
    name: 'Pinewood Sprint',
    widthM: 8,
    narrow: [],
    surfaces: gravel,
    jumps: [400],
    script: FOREST_01,
    barriers: [{ from: 622, to: 662, side: 'R' }],
    treeDensity: 1,
    tutorial: true,
    targetS: 45,
    stars: 1,
    unlock: { kind: 'start' },
    surfaceLabel: 'gravel',
    character: 'Flat out, start to finish',
    weather: 'clear',
  },
  {
    def: def('desert-01', 'desert', 1450),
    name: 'Mesa Dash',
    widthM: 9,
    narrow: [],
    surfaces: [{ from: 0, surface: 'gravel' }, { from: 0.6, surface: 'gravel', ground: 'sand' }, { from: 0.82, surface: 'gravel' }],
    jumps: [],
    walk: { headingMaxDeg: 26, segmentM: [60, 100] },
    barriers: [],
    treeDensity: 1,
    tutorial: false,
    targetS: 55,
    stars: 2,
    unlock: { kind: 'medals', n: 8, land: 'forest' },
    surfaceLabel: 'gravel → sand',
    character: 'Flat out across the mesa',
    weather: 'clear',
  },
  {
    def: def('loop-mesa', 'desert', 1100, { kind: 'loop', laps: 3 }),
    name: 'Mesa Oval',
    widthM: 10,
    narrow: [],
    surfaces: gravel,
    jumps: [],
    loop: { aspect: 1.9, wobble: 0.05, heightAmpM: 3, points: 16 },
    barriers: [],
    treeDensity: 0.8,
    tutorial: false,
    targetS: 40,
    stars: 3,
    unlock: { kind: 'stage', id: 'desert-01' },
    surfaceLabel: 'sand-gravel',
    character: 'Flat-out oval',
    weather: 'clear',
  },
].map((p) => [p.def.id, enlarge(p as StageParams)]));

interface RallyStage {
  name: string;
  legs: readonly Leg[];
  widthM: number;
  ground?: Ground;
  weather: WeatherId;
  character: string;
  stars: number;
  unlock: Unlock;
  laps?: number;
  night?: number;
  bankMul?: number;
  gripMul?: number;
  treeDensity?: number;
  treeClearM?: number;
}

const GROUND_WORD: Readonly<Record<Ground, string>> = { tarmac: 'tarmac', gravel: 'gravel', loose: 'loose gravel', dirt: 'dirt', sand: 'sand', mud: 'mud', snow: 'snow', ice: 'ice' };
/** What the roads of a land are made of unless a map says otherwise. */
const ROAD_OF: Readonly<Record<Biome, Ground>> = { forest: 'gravel', desert: 'gravel', snow: 'snow', city: 'tarmac', tunnel: 'gravel', coast: 'tarmac', volcano: 'loose', savanna: 'dirt' };

/**
 * A stage from its written road: grounds and features come from the notes. The road itself is worked out the first
 * time somebody asks for it (`course`, `jumps`, `barriers`); lists and menus only need the table of lengths.
 */
export function rally(id: string, biome: Biome, r: RallyStage, seed?: number): StageParams {
  const ground = r.ground ?? ROAD_OF[biome];
  const loop = r.laps !== undefined;
  let made: Course | null = null;
  const course = (): Course => (made ??= compileCourse(r.legs, loop, { widthM: r.widthM, ground }));
  const known = MAP_TABLE[id];
  const lengthM = known?.[0] ?? Math.round(course().marks.lengthM);
  const authorMs = known?.[1] ?? estimateMs(course()) * (r.laps ?? 1);
  const d = def(id, biome, lengthM, { technical: true, authorMs, ...(loop ? { kind: 'loop' as const, laps: r.laps ?? 1 } : {}) });
  const kinds = [...new Set(r.legs.map((l) => l.ground ?? ground))];
  return {
    def: seed === undefined ? d : { ...d, seed },
    name: r.name,
    widthM: r.widthM,
    narrow: [],
    surfaces: [{ from: 0, surface: SURFACE_OF[ground], ground }],
    get jumps() {
      return course().marks.jumps;
    },
    get course() {
      return course();
    },
    weather: r.weather,
    get barriers() {
      return course().marks.barriers;
    },
    treeDensity: r.treeDensity ?? 1,
    tutorial: false,
    ...(r.treeClearM !== undefined ? { treeClearM: r.treeClearM } : {}),
    ...(r.night !== undefined ? { night: r.night } : {}),
    ...(r.bankMul !== undefined ? { bankMul: r.bankMul } : {}),
    gripMul: r.gripMul ?? WEATHER_GRIP[r.weather],
    targetS: Math.round((authorMs / 1000 / (r.laps ?? 1)) * 1.1),
    stars: r.stars,
    unlock: r.unlock,
    surfaceLabel: kinds.slice(0, 3).map((g) => GROUND_WORD[g]).join(' → '),
    character: r.character,
  };
}

/** Lands that have maps, in Career order. */
export const BIOMES: readonly Biome[] = LANDS.map((l) => l.biome);

/** Medal points that open a land early, without every race of the land before it (in the order of the lands). */
const LAND_MEDALS = [0, 8, 16, 24, 32, 40, 50, 60];

/** When a map opens. The first of a land: with medals, or when the land before is finished. Then two ahead: a race
 *  opens when the one two places before it is finished, so there is always a choice. */
function unlockOf(maps: readonly MapDef[], k: number, land: number): Unlock {
  if (k === 0) return land === 0 ? { kind: 'start' } : { kind: 'medals', n: LAND_MEDALS[land] ?? 60, land: BIOMES[land - 1] ?? 'forest' };
  return { kind: 'stage', id: maps[Math.max(0, k - 2)]?.id ?? '' };
}

function stageOf(m: MapDef, biome: Biome, unlock: Unlock): StageParams {
  if (!m.road) {
    const f = FAST[m.id];
    if (!f) throw new Error(`Map "${m.id}" has no road`);
    return { ...f, name: m.name, stars: m.stars, character: m.character, weather: m.weather, unlock };
  }
  const { road, laps, ground, widthM, night, treeDensity, treeClearM, grip } = m;
  return rally(m.id, biome, {
    name: m.name, legs: road, widthM: widthM ?? 15, weather: m.weather, character: m.character, stars: m.stars, unlock,
    ...(laps !== undefined ? { laps } : {}), ...(ground !== undefined ? { ground } : {}), ...(night !== undefined ? { night } : {}), ...(treeDensity !== undefined ? { treeDensity } : {}), ...(treeClearM !== undefined ? { treeClearM } : {}), ...(grip !== undefined ? { gripMul: grip } : {}),
  });
}

export const STAGES: readonly StageParams[] = LANDS.flatMap((l, n) => l.maps.map((m, k) => stageOf(m, l.biome, unlockOf(l.maps, k, n))));

/** Every map is a Career race. */
export const CAREER_IDS: readonly string[] = STAGES.map((s) => s.def.id);
/** Circuits: Time Attack counts their laps, Challenge races on them. */
export const LOOP_IDS: readonly string[] = STAGES.filter((s) => s.def.kind === 'loop').map((s) => s.def.id);

export function careerStages(biome: Biome): StageParams[] {
  return STAGES.filter((s) => s.def.biome === biome);
}

const BY_ID = new Map(STAGES.map((s) => [s.def.id, s]));
export function findStage(id: string): StageParams | undefined {
  return BY_ID.get(id);
}

export function getStage(id: string): StageParams {
  const s = findStage(id);
  if (!s) throw new Error(`Unknown stage "${id}"`);
  return s;
}
