// Stage list (CLAUDE.md section 21). Stages are generated from fixed seeds + these parameters.
// Phase 5 ships forest-01 (tutorial); the rest of the list arrives in phase 6.
import { hashString } from '../core/rng';
import { medalTimesFromAuthor } from '../game/medals';
import type { Biome, StageDef, Surface } from '../types';

/** A piece of a hand-made layout: an arc when turnDeg is set (+ = left), else a straight. */
export interface Piece {
  len: number;
  turnDeg?: number;
  dh?: number; // height change over the piece (m)
}

export interface StageParams {
  def: StageDef;
  name: string;
  widthM: number;
  /** Narrow sections as fractions of the length. */
  narrow: Array<{ from: number; to: number; widthM: number }>;
  /** Surface by share of length (first entry from 0). */
  surfaces: Array<{ from: number; surface: Surface }>;
  /** Jump lips, metres along the centerline. */
  jumps: number[];
  /** Hand-made layout (tutorial). Without it the centerline is a seeded random walk. */
  script?: Piece[];
  /** Soft barrier rows (hay bales) on one side: tutorial step 6. */
  barriers: Array<{ from: number; to: number; side: 'L' | 'R' }>;
  treeDensity: number;
  tutorial: boolean;
}

/** Author times (ms). PROVISIONAL: the autopilot's time (comet, top tier, centre line, rounded
 *  up to 0.5 s), measured by tests/probe/author.probe.test.ts. Replace with the developer's own times
 *  after playtesting (section 21). */
const AUTHOR_MS = { 'forest-01': 36_500, 'forest-02': 50_500 } as const;

function def(id: string, biome: Biome, lengthM: number, tier: 1 | 2 | 3, authorMs: number, guaranteedBronze = false): StageDef {
  return { id, seed: hashString(id), biome, kind: 'point', laps: 1, lengthM, tier, medalTimesMs: medalTimesFromAuthor(authorMs, guaranteedBronze) };
}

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

export const STAGES: readonly StageParams[] = [
  {
    def: def('forest-01', 'forest', 990, 1, AUTHOR_MS['forest-01'], true),
    name: 'Pinewood Sprint',
    widthM: 8,
    narrow: [],
    surfaces: [{ from: 0, surface: 'gravel' }],
    jumps: [400],
    script: FOREST_01,
    barriers: [{ from: 622, to: 662, side: 'R' }],
    treeDensity: 1,
    tutorial: true,
  },
  {
    def: def('forest-02', 'forest', 1500, 1, AUTHOR_MS['forest-02']),
    name: 'Lumber Line',
    widthM: 7,
    narrow: [
      { from: 0.3, to: 0.42, widthM: 5 },
      { from: 0.7, to: 0.8, widthM: 5 },
    ],
    surfaces: [{ from: 0, surface: 'gravel' }],
    jumps: [],
    barriers: [],
    treeDensity: 1.15,
    tutorial: false,
  },
];

export function getStage(id: string): StageParams {
  const s = STAGES.find((p) => p.def.id === id);
  if (!s) throw new Error(`Unknown stage "${id}"`);
  return s;
}
