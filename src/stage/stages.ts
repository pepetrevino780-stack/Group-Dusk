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
import * as C from './courses';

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
  | { kind: 'stage'; id: string } // previous stage finished (any medal)
  | { kind: 'medals'; n: number } // medal points (see NOTES "Progression")
  | { kind: 'challenge'; tier: number }; // Challenge ladder reached this tier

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

/**
 * Author times (ms). PROVISIONAL: 1.045 x the quickest rival's drive (`PACE=1.05 npm run probe -- fox`). Replace with the developer's own times after
 * playtesting (section 21). Loops: total time over all laps. Where the alternative paths are much
 * quicker (`npm run probe -- fox`) most of that gain is taken off.
 */
export const AUTHOR_MS: Record<string, number> = {
  'forest-01': 46_000,
  'forest-02': 75_000,
  'forest-03': 65_500,
  'forest-04': 67_000,
  'forest-05': 65_500,
  'forest-06': 56_000,
  'desert-01': 56_500,
  'desert-02': 58_000,
  'desert-03': 60_500,
  'desert-04': 76_000,
  'desert-05': 92_500,
  'desert-06': 44_000,
  'snow-01': 55_000,
  'snow-02': 67_000,
  'snow-03': 55_000,
  'snow-04': 65_500,
  'snow-05': 81_500,
  'snow-06': 53_500,
  'loop-quarry': 112_500,
  'loop-mesa': 148_500,
  'loop-lake': 144_000,
  'loop-stadium': 107_000,
};

/** Jump lips (m) of the flat-out stages: only where the landing is straight. */
const JUMPS: Readonly<Record<string, readonly number[]>> = {
  'forest-01': [865],
  'desert-01': [1095, 1955, 2730],
  'loop-mesa': [1440],
};

const TIER: Record<Biome, 1 | 2 | 3> = { forest: 1, desert: 2, snow: 3 };

function def(id: string, biome: Biome, lengthM: number, opts: { kind?: 'point' | 'loop'; laps?: number; technical?: boolean; authorMs?: number; seedSalt?: number; guaranteedBronze?: boolean } = {}): StageDef {
  const seed = opts.seedSalt ? hashCombine(hashString(id), opts.seedSalt) : hashString(id);
  return {
    id,
    seed,
    biome,
    kind: opts.kind ?? 'point',
    laps: opts.laps ?? 1,
    lengthM,
    tier: TIER[biome],
    medalTimesMs: medalTimesFromAuthor(AUTHOR_MS[id] ?? opts.authorMs ?? lengthM * 50, opts.guaranteedBronze ?? false, opts.technical ?? false),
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
    unlock: { kind: 'medals', n: 8 },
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

/** A stage from its written course (courses.ts): length, grounds and features come from the notes. */
export function rally(id: string, biome: Biome, r: RallyStage, seed?: number): StageParams {
  const ground = r.ground ?? (biome === 'snow' ? 'snow' : 'gravel');
  const loop = r.laps !== undefined;
  const course = compileCourse(r.legs, loop, { widthM: r.widthM, ground });
  const m = course.marks;
  const kinds = [...new Set(m.grounds.map((g) => g.ground))];
  const lengthM = Math.round(m.lengthM);
  const authorMs = AUTHOR_MS[id] ?? estimateMs(course) * (r.laps ?? 1);
  const d = def(id, biome, lengthM, { technical: true, authorMs, ...(loop ? { kind: 'loop' as const, laps: r.laps ?? 1 } : {}) });
  return {
    def: seed === undefined ? d : { ...d, seed },
    name: r.name,
    widthM: r.widthM,
    narrow: [],
    surfaces: [{ from: 0, surface: SURFACE_OF[ground], ground }],
    jumps: m.jumps,
    course,
    weather: r.weather,
    barriers: m.barriers,
    treeDensity: r.treeDensity ?? 1,
    tutorial: false,
    ...(r.treeClearM !== undefined ? { treeClearM: r.treeClearM } : {}),
    ...(r.night !== undefined ? { night: r.night } : {}),
    ...(r.bankMul !== undefined ? { bankMul: r.bankMul } : {}),
    gripMul: (r.gripMul ?? 1) * WEATHER_GRIP[r.weather],
    targetS: Math.round((authorMs / 1000 / (r.laps ?? 1)) * 1.1),
    stars: r.stars,
    unlock: r.unlock,
    surfaceLabel: kinds.slice(0, 3).map((g) => GROUND_WORD[g]).join(' → '),
    character: r.character,
  };
}

const after = (id: string): Unlock => ({ kind: 'stage', id });
const fast = (id: string): StageParams => FAST[id] as StageParams;

export const STAGES: readonly StageParams[] = [
  // ---------------- forest ----------------
  fast('forest-01'),
  rally('forest-05', 'forest', { name: 'Sawmill Circuit', legs: C.SAWMILL, laps: 2, widthM: 15, weather: 'clear', character: 'Technical circuit, one hairpin, 2 laps', stars: 2, unlock: after('forest-01') }),
  rally('forest-02', 'forest', { name: 'Lumber Line', legs: C.LUMBER, widthM: 14, treeClearM: 4.5, treeDensity: 1.15, weather: 'rain', character: 'S-bends in the rain, trees close to the road', stars: 2, unlock: after('forest-01') }),
  rally('forest-03', 'forest', { name: 'Fern Crest', legs: C.FERN, widthM: 15, weather: 'fog', character: 'Blind crests in the fog, jumps and a mud hole', stars: 3, unlock: after('forest-02') }),
  rally('forest-06', 'forest', { name: 'Eagle Switchbacks', legs: C.EAGLE, widthM: 14, treeClearM: 6, weather: 'clear', character: 'Steep climb, seven hairpins, a tunnel', stars: 3, unlock: after('forest-03') }),
  rally('forest-04', 'forest', { name: 'Old Mill Run', legs: C.OLD_MILL, widthM: 14, treeDensity: 0.9, night: 0.7, weather: 'storm', character: 'Mud, the mill stream, then square village corners', stars: 4, unlock: after('forest-03') }),
  // ---------------- desert ----------------
  fast('desert-01'),
  rally('desert-05', 'desert', { name: 'Scorpion Bowl', legs: C.SCORPION, laps: 2, widthM: 17, ground: 'sand', treeDensity: 0.9, weather: 'clear', character: 'Banked bends like walls, 2 laps', stars: 3, unlock: after('desert-01') }),
  rally('desert-02', 'desert', { name: 'Dry Wash', legs: C.DRY_WASH, widthM: 15, weather: 'rain', character: 'Not so dry: dips, water crossings and jumps', stars: 3, unlock: after('desert-01') }),
  rally('desert-03', 'desert', { name: 'Canyon Echo', legs: C.CANYON, widthM: 14.5, treeDensity: 1.2, weather: 'clear', character: 'Rock on both sides, chicanes, stone arches', stars: 4, unlock: after('desert-02') }),
  rally('desert-06', 'desert', { name: 'Corkscrew Butte', legs: C.CORKSCREW, widthM: 14, treeDensity: 0.9, weather: 'night', night: 0.8, character: 'One long climb that only gets tighter', stars: 4, unlock: after('desert-03') }),
  rally('desert-04', 'desert', { name: 'Sundown Plateau', legs: C.SUNDOWN, widthM: 16.5, treeDensity: 0.9, weather: 'sandstorm', character: 'Fast sweepers, big jumps, blind in the dust', stars: 4, unlock: after('desert-03') }),
  // ---------------- snow ----------------
  rally('snow-01', 'snow', { name: 'Pine Frost', legs: C.PINE_FROST, widthM: 16, weather: 'snowfall', character: 'Open bends, falling snow, one hairpin', stars: 3, unlock: { kind: 'medals', n: 16 } }),
  rally('snow-05', 'snow', { name: 'Igloo Ring', legs: C.IGLOO, laps: 2, widthM: 15, treeDensity: 0.9, weather: 'aurora', night: 0.9, character: 'Ice, hairpins and northern lights, 2 laps', stars: 4, unlock: after('snow-01') }),
  rally('snow-02', 'snow', { name: 'Ice Ladder', legs: C.ICE_LADDER, widthM: 15, treeDensity: 0.9, weather: 'clear', character: 'Seven hairpins, one after another', stars: 4, unlock: after('snow-01') }),
  rally('snow-03', 'snow', { name: 'Avalanche Gully', legs: C.GULLY, widthM: 13.5, treeClearM: 5, treeDensity: 1.1, weather: 'snowfall', character: 'A narrow, banked trench and a snow shed', stars: 4, unlock: after('snow-02') }),
  rally('snow-06', 'snow', { name: 'Glacier Drop', legs: C.GLACIER, widthM: 14.5, treeDensity: 0.9, weather: 'fog', character: 'Steep downhill on ice, a bridge over nothing', stars: 5, unlock: after('snow-03') }),
  rally('snow-04', 'snow', { name: 'Summit Night', legs: C.SUMMIT, widthM: 14.5, weather: 'blizzard', night: 1, character: 'Finale: everything, in a blizzard, in the dark', stars: 5, unlock: after('snow-03') }),
  // ---------------- loops (Time Attack / Challenge) ----------------
  rally('loop-quarry', 'forest', { name: 'Quarry Ring', legs: C.QUARRY, laps: 3, widthM: 15, treeDensity: 0.9, weather: 'rain', character: 'Loose gravel, down into the pit and out', stars: 3, unlock: after('forest-02') }),
  fast('loop-mesa'),
  rally('loop-lake', 'snow', { name: 'Frozen Lake', legs: C.LAKE, laps: 3, widthM: 18, ground: 'ice', treeDensity: 0.7, weather: 'aurora', night: 0.9, character: 'Long drifts on black ice', stars: 4, unlock: after('snow-01') }),
  rally('loop-stadium', 'forest', { name: 'Stadium Superspecial', legs: C.STADIUM, laps: 3, widthM: 15, ground: 'tarmac', treeDensity: 0.6, weather: 'rain', night: 0.9, character: 'Square corners under floodlights', stars: 3, unlock: { kind: 'challenge', tier: 3 } }),
];

/** Career stages run in the three regions, point to point or laps; 'loop-' circuits are Time Attack / Challenge. */
export const isCareer = (s: StageParams): boolean => !s.def.id.startsWith('loop-');

export const CAREER_IDS: readonly string[] = STAGES.filter(isCareer).map((s) => s.def.id);
export const LOOP_IDS: readonly string[] = STAGES.filter((s) => !isCareer(s)).map((s) => s.def.id);
export const BIOMES: readonly Biome[] = ['forest', 'desert', 'snow'];

export function careerStages(biome: Biome): StageParams[] {
  return STAGES.filter((s) => isCareer(s) && s.def.biome === biome);
}

export function findStage(id: string): StageParams | undefined {
  return STAGES.find((p) => p.def.id === id);
}

export function getStage(id: string): StageParams {
  const s = findStage(id);
  if (!s) throw new Error(`Unknown stage "${id}"`);
  return s;
}

/** Next career stage in the same biome (finish screen "Next"), or null. */
export function nextStageId(id: string): string | null {
  const s = findStage(id);
  if (!s || !isCareer(s)) return null;
  const list = careerStages(s.def.biome);
  const i = list.findIndex((p) => p.def.id === id);
  return list[i + 1]?.def.id ?? null;
}
