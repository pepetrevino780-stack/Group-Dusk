// Stage list (CLAUDE.md section 21). Stages are generated from fixed seeds + these parameters.
// Seeds are hashString(id) unless `seedSalt` is set (a salt picked for good flow, recorded here).
import { hashString, hashCombine } from '../core/rng';
import { medalTimesFromAuthor } from '../game/medals';
import type { Biome, Ground, StageDef, Surface } from '../types';
import { CONFIG } from '../config';
import type { SideRoadDef } from './sideRoads';
import { IGLOO, SAWMILL, SCORPION, corkscrew, switchbacks, type PlanPoint } from './layouts';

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
  /** Hand-drawn control points (layouts.ts), open or closed. */
  plan?: readonly PlanPoint[];
  walk?: WalkParams;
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
 * Author times (ms). PROVISIONAL: 1.05 x a fast rival's lap on the main road (`npm run probe -- fox`). Replace with the developer's own times after
 * playtesting (section 21). Loops: total time over all laps. Where the alternative paths are much
 * quicker (`npm run probe -- fox`) most of that gain is taken off.
 */
export const AUTHOR_MS: Record<string, number> = {
  'forest-01': 46_500,
  'forest-02': 70_000,
  'forest-03': 78_500,
  'forest-04': 75_000,
  'forest-05': 83_500,
  'forest-06': 77_000,
  'desert-01': 60_000,
  'desert-02': 75_000,
  'desert-03': 71_500,
  'desert-04': 85_000,
  'desert-05': 84_000,
  'desert-06': 84_000,
  'snow-01': 55_500,
  'snow-02': 92_500,
  'snow-03': 74_500,
  'snow-04': 81_000,
  'snow-05': 108_500,
  'snow-06': 69_000,
  'loop-quarry': 132_000,
  'loop-mesa': 138_000,
  'loop-lake': 144_000,
  'loop-stadium': 49_500,
};

/** Jump lips (m, full size): only where the landing is straight. Found by `npm run probe -- sideroads`;
 *  stages not listed keep the jumps of their draft. */
const JUMPS: Readonly<Record<string, readonly number[]>> = {
  'forest-05': [],
  'forest-02': [190, 850, 1955],
  'forest-03': [360, 1435, 1925],
  'forest-06': [1010, 1720],
  'forest-04': [785, 1070],
  'desert-01': [645, 930, 1675],
  'desert-02': [260, 1460, 1980],
  'desert-03': [190, 1920],
  'desert-06': [375, 665, 1190],
  'desert-04': [1255, 1550, 1955, 2355],
  'snow-01': [310, 1570],
  'snow-05': [],
  'snow-02': [1045, 1660],
  'snow-03': [240, 1050, 2015],
  'snow-06': [760, 1380],
  'snow-04': [200, 715, 1965],
  'loop-quarry': [795, 1275],
  'loop-mesa': [650, 1375],
  'loop-lake': [585, 1145],
  'loop-stadium': [],
};

const TIER: Record<Biome, 1 | 2 | 3> = { forest: 1, desert: 2, snow: 3 };

function def(id: string, biome: Biome, lengthM: number, opts: { kind?: 'point' | 'loop'; laps?: number; seedSalt?: number; guaranteedBronze?: boolean } = {}): StageDef {
  const seed = opts.seedSalt ? hashCombine(hashString(id), opts.seedSalt) : hashString(id);
  return {
    id,
    seed,
    biome,
    kind: opts.kind ?? 'point',
    laps: opts.laps ?? 1,
    lengthM,
    tier: TIER[biome],
    medalTimesMs: medalTimesFromAuthor(AUTHOR_MS[id] ?? lengthM * 50, opts.guaranteedBronze ?? false),
  };
}

const gravel = [{ from: 0, surface: 'gravel' as Surface }];
const snow = [{ from: 0, surface: 'snow' as Surface }];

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

/** snow-02 "Ice Ladder": a climbing series of alternating hairpins between short straights. */
function ladder(): Piece[] {
  const out: Piece[] = [
    { len: 120 },
    { len: 60, turnDeg: 30, dh: 1 },
    { len: 70, dh: 2 },
  ];
  const rungs = 6;
  for (let k = 0; k < rungs; k++) {
    const dir = k % 2 === 0 ? 1 : -1;
    out.push({ len: 55, turnDeg: 180 * dir, dh: 1.5 }); // r 17.5: rungs 35 m apart, parallel
    out.push({ len: 85, dh: 3.5 });
  }
  out.push({ len: 70, turnDeg: -35, dh: 1 }, { len: 120, dh: -2 }, { len: 60, turnDeg: 40 }, { len: 110 });
  return out;
}

/** The stages at drawing-board size; every distance in here is before enlarging. */
const DRAFTS: readonly StageParams[] = [
  // ---------------- forest ----------------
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
    character: 'Wide, gentle, tutorial',
  },
  {
    def: def('forest-05', 'forest', 700, { kind: 'loop', laps: 2 }),
    name: 'Sawmill Circuit',
    widthM: 8.5,
    narrow: [],
    surfaces: gravel,
    jumps: [],
    plan: SAWMILL,
    barriers: [],
    treeDensity: 0.9,
    tutorial: false,
    targetS: 60,
    stars: 2,
    unlock: { kind: 'stage', id: 'forest-01' },
    surfaceLabel: 'gravel',
    character: 'Short circuit, 2 laps',
  },
  {
    def: def('forest-02', 'forest', 1500),
    name: 'Lumber Line',
    widthM: 7,
    narrow: [
      { from: 0.3, to: 0.42, widthM: 5 },
      { from: 0.7, to: 0.8, widthM: 5 },
    ],
    surfaces: [{ from: 0, surface: 'gravel' }, { from: 0.55, surface: 'gravel', ground: 'dirt' }],
    jumps: [],
    barriers: [],
    treeDensity: 1.15,
    tutorial: false,
    targetS: 60,
    stars: 2,
    unlock: { kind: 'stage', id: 'forest-01' },
    surfaceLabel: 'gravel → dirt',
    character: 'Narrow sections',
  },
  {
    def: def('forest-03', 'forest', 1650),
    name: 'Fern Crest',
    widthM: 7,
    narrow: [],
    surfaces: [{ from: 0, surface: 'gravel' }, { from: 0.4, surface: 'gravel', ground: 'mud' }, { from: 0.56, surface: 'gravel', ground: 'dirt' }],
    jumps: [420, 900, 1330],
    walk: { heightMaxM: 7 },
    barriers: [],
    treeDensity: 1,
    tutorial: false,
    targetS: 70,
    stars: 2,
    unlock: { kind: 'stage', id: 'forest-02' },
    surfaceLabel: 'gravel → mud → dirt',
    character: 'Crests, jumps and a mud hole',
  },
  {
    def: def('forest-06', 'forest', 1300),
    name: 'Eagle Switchbacks',
    widthM: 7.5,
    narrow: [],
    surfaces: [{ from: 0, surface: 'gravel', ground: 'dirt' }],
    jumps: [],
    plan: switchbacks([120, 150, 110, 160, 120, 150], 11, 44),
    barriers: [],
    treeDensity: 0.9,
    tutorial: false,
    targetS: 60,
    stars: 3,
    unlock: { kind: 'stage', id: 'forest-03' },
    surfaceLabel: 'dirt',
    character: 'Mountain climb, 5 hairpins',
  },
  {
    def: def('forest-04', 'forest', 1850),
    name: 'Old Mill Run',
    widthM: 7,
    narrow: [{ from: 0.58, to: 0.72, widthM: 6 }],
    surfaces: [{ from: 0, surface: 'gravel' }, { from: 0.26, surface: 'gravel', ground: 'mud' }, { from: 0.4, surface: 'gravel' }, { from: 0.5, surface: 'tarmac' }],
    jumps: [],
    barriers: [
      { from: 1080, to: 1150, side: 'L' },
      { from: 1180, to: 1250, side: 'R' },
    ],
    treeDensity: 0.9,
    tutorial: false,
    targetS: 80,
    stars: 3,
    unlock: { kind: 'stage', id: 'forest-03' },
    surfaceLabel: 'gravel → mud → tarmac',
    character: 'Mud, then the village road',
  },
  // ---------------- desert ----------------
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
    character: 'Wide and fast',
  },
  {
    def: def('desert-05', 'desert', 860, { kind: 'loop', laps: 2 }),
    name: 'Scorpion Bowl',
    widthM: 9.5,
    narrow: [],
    surfaces: [{ from: 0, surface: 'gravel', ground: 'sand' }],
    jumps: [470],
    plan: SCORPION,
    barriers: [],
    treeDensity: 0.9,
    tutorial: false,
    targetS: 60,
    stars: 3,
    unlock: { kind: 'stage', id: 'desert-01' },
    surfaceLabel: 'sand',
    character: 'Fast sand circuit with a jump, 2 laps',
  },
  {
    def: def('desert-02', 'desert', 1550),
    name: 'Dry Wash',
    widthM: 8,
    narrow: [],
    surfaces: [{ from: 0, surface: 'gravel' }, { from: 0.28, surface: 'gravel', ground: 'sand' }, { from: 0.62, surface: 'gravel' }],
    jumps: [500, 1050],
    walk: { heightMaxM: 8 },
    barriers: [],
    treeDensity: 1,
    tutorial: false,
    targetS: 65,
    stars: 3,
    unlock: { kind: 'stage', id: 'desert-01' },
    surfaceLabel: 'gravel → sand',
    character: 'Dips, jumps and a dry river',
  },
  {
    def: def('desert-03', 'desert', 1600),
    name: 'Canyon Echo',
    widthM: 6.5,
    narrow: [
      { from: 0.25, to: 0.38, widthM: 5 },
      { from: 0.62, to: 0.75, widthM: 5 },
    ],
    surfaces: gravel,
    jumps: [],
    barriers: [
      { from: 400, to: 610, side: 'L', kind: 'rock' },
      { from: 400, to: 610, side: 'R', kind: 'rock' },
      { from: 990, to: 1200, side: 'L', kind: 'rock' },
      { from: 990, to: 1200, side: 'R', kind: 'rock' },
    ],
    treeDensity: 1.2,
    tutorial: false,
    targetS: 75,
    stars: 3,
    unlock: { kind: 'stage', id: 'desert-02' },
    surfaceLabel: 'gravel',
    character: 'Narrow rock walls',
  },
  {
    def: def('desert-06', 'desert', 1650),
    name: 'Corkscrew Butte',
    widthM: 8,
    narrow: [],
    surfaces: [{ from: 0, surface: 'gravel' }, { from: 0.5, surface: 'gravel', ground: 'sand' }],
    jumps: [],
    plan: corkscrew(),
    barriers: [],
    treeDensity: 0.9,
    tutorial: false,
    targetS: 60,
    stars: 4,
    unlock: { kind: 'stage', id: 'desert-03' },
    surfaceLabel: 'gravel → sand',
    character: 'Round and round to the summit',
  },
  {
    def: def('desert-04', 'desert', 2200),
    name: 'Sundown Plateau',
    widthM: 8,
    narrow: [],
    surfaces: [
      { from: 0, surface: 'gravel' },
      { from: 0.6, surface: 'tarmac' },
    ],
    jumps: [520, 1100, 1650],
    walk: { headingMaxDeg: 30, segmentM: [60, 100] },
    barriers: [],
    treeDensity: 0.9,
    tutorial: false,
    targetS: 90,
    stars: 4,
    unlock: { kind: 'stage', id: 'desert-03' },
    surfaceLabel: 'gravel → tarmac',
    character: 'Long, fast, big jumps',
  },
  // ---------------- snow ----------------
  {
    def: def('snow-01', 'snow', 1250),
    name: 'Pine Frost',
    widthM: 8,
    narrow: [],
    surfaces: [{ from: 0, surface: 'snow' }, { from: 0.8, surface: 'tarmac' }],
    jumps: [],
    walk: { headingMaxDeg: 28 },
    barriers: [],
    treeDensity: 1,
    tutorial: false,
    targetS: 60,
    stars: 3,
    unlock: { kind: 'medals', n: 16 },
    surfaceLabel: 'snow → tarmac',
    character: 'Gentle, then a cleared road',
  },
  {
    def: def('snow-05', 'snow', 760, { kind: 'loop', laps: 2 }),
    name: 'Igloo Ring',
    widthM: 8.5,
    narrow: [],
    surfaces: snow,
    jumps: [],
    plan: IGLOO,
    barriers: [],
    treeDensity: 0.9,
    tutorial: false,
    targetS: 60,
    stars: 4,
    unlock: { kind: 'stage', id: 'snow-01' },
    surfaceLabel: 'snow',
    character: 'Twisty ice circuit, 2 laps',
  },
  {
    def: def('snow-02', 'snow', 1450),
    name: 'Ice Ladder',
    widthM: 7,
    narrow: [],
    surfaces: snow,
    jumps: [],
    script: ladder(),
    barriers: [],
    treeDensity: 0.9,
    tutorial: false,
    targetS: 70,
    stars: 4,
    unlock: { kind: 'stage', id: 'snow-01' },
    surfaceLabel: 'snow',
    character: 'Hairpin series',
  },
  {
    def: def('snow-03', 'snow', 1550),
    name: 'Avalanche Gully',
    widthM: 6,
    narrow: [
      { from: 0.2, to: 0.35, widthM: 5 },
      { from: 0.55, to: 0.7, widthM: 5 },
    ],
    surfaces: snow,
    jumps: [],
    bankMul: 2.5,
    barriers: [],
    treeDensity: 1.1,
    tutorial: false,
    targetS: 80,
    stars: 4,
    unlock: { kind: 'stage', id: 'snow-02' },
    surfaceLabel: 'snow',
    character: 'Narrow, banked',
  },
  {
    def: def('snow-06', 'snow', 1300),
    name: 'Glacier Drop',
    widthM: 7.5,
    narrow: [],
    surfaces: snow,
    jumps: [],
    plan: switchbacks([150, 120, 170, 120, 150], -11, 46),
    barriers: [],
    treeDensity: 0.9,
    tutorial: false,
    targetS: 60,
    stars: 5,
    unlock: { kind: 'stage', id: 'snow-03' },
    surfaceLabel: 'snow',
    character: 'Downhill hairpins on ice',
  },
  {
    def: def('snow-04', 'snow', 1800),
    name: 'Summit Night',
    widthM: 7,
    narrow: [],
    surfaces: [
      { from: 0, surface: 'snow' },
      { from: 0.65, surface: 'tarmac' },
    ],
    jumps: [700],
    barriers: [],
    treeDensity: 1,
    tutorial: false,
    night: 1,
    targetS: 90,
    stars: 5,
    unlock: { kind: 'stage', id: 'snow-03' },
    surfaceLabel: 'snow → tarmac',
    character: 'Finale, darkest sky',
  },
  // ---------------- loops (Time Attack / Challenge) ----------------
  {
    def: def('loop-quarry', 'forest', 1050, { kind: 'loop', laps: 3 }),
    name: 'Quarry Ring',
    widthM: 8,
    narrow: [],
    surfaces: gravel,
    jumps: [],
    loop: { aspect: 1.3, wobble: 0.14, heightAmpM: 5, points: 18 },
    barriers: [],
    treeDensity: 0.9,
    tutorial: false,
    targetS: 45,
    stars: 2,
    unlock: { kind: 'stage', id: 'forest-02' },
    surfaceLabel: 'gravel',
    character: 'Time Attack',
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
    character: 'Fast, flowing',
  },
  {
    def: def('loop-lake', 'snow', 1000, { kind: 'loop', laps: 3 }),
    name: 'Frozen Lake',
    widthM: 10,
    narrow: [],
    surfaces: snow,
    jumps: [],
    loop: { aspect: 1.2, wobble: 0.16, heightAmpM: 0.6, points: 20 },
    gripMul: 0.9,
    barriers: [],
    treeDensity: 0.7,
    tutorial: false,
    targetS: 50,
    stars: 4,
    unlock: { kind: 'stage', id: 'snow-01' },
    surfaceLabel: 'ice',
    character: 'Drifting',
  },
  {
    def: def('loop-stadium', 'forest', 560, { kind: 'loop', laps: 2 }),
    name: 'Stadium Superspecial',
    widthM: 9,
    narrow: [],
    surfaces: [
      { from: 0, surface: 'tarmac' },
      { from: 0.5, surface: 'gravel' },
    ],
    jumps: [],
    loop: { aspect: 1.6, wobble: 0.08, heightAmpM: 1, points: 14 },
    barriers: [],
    treeDensity: 0.6,
    tutorial: false,
    targetS: 45,
    stars: 3,
    unlock: { kind: 'challenge', tier: 3 },
    surfaceLabel: 'tarmac + gravel',
    character: 'Challenge duels',
  },
];

/** Same layout, bigger world: longer, wider, with rounder corners. */
export function enlarge(p: StageParams): StageParams {
  const { length: L, width: W, height: H } = CONFIG.stageScale;
  const seg = p.walk?.segmentM ?? CONFIG.stage.segmentM;
  return {
    ...p,
    def: { ...p.def, lengthM: Math.round(p.def.lengthM * L) },
    targetS: Math.round((p.targetS * 1.25) / 5) * 5,
    widthM: p.widthM * W,
    narrow: p.narrow.map((n) => ({ ...n, widthM: n.widthM * W })),
    jumps: [...(JUMPS[p.def.id] ?? p.jumps.map((j) => Math.round(j * L)))],
    barriers: p.barriers.map((b) => ({ ...b, from: b.from * L, to: b.to * L })),
    walk: { ...p.walk, segmentM: [seg[0] * L, seg[1] * L], heightMaxM: (p.walk?.heightMaxM ?? CONFIG.stage.heightMaxM) * H },
    ...(p.script ? { script: p.script.map((q) => ({ ...q, len: q.len * L, dh: (q.dh ?? 0) * H })) } : {}),
    ...(p.plan ? { plan: p.plan.map(([e, n, h]): PlanPoint => [e * L, n * L, h * H]) } : {}),
  };
}

export const STAGES: readonly StageParams[] = DRAFTS.map(enlarge);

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
