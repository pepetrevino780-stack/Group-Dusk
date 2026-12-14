// Challenge ladder (CLAUDE.md sections 13.6, 13.7). Pure: no Three.js / DOM.
// 5 tiers x 4 races. Tiers 1-2: simulated rival times + a ghost rival (no contact); tiers 3-4:
// duel against one full-physics AI; tier 5: 3-car heat. A named rival per tier.
import { CONFIG } from '../config';
import { hashString } from '../core/rng';
import type { CarId } from '../types';

const C = CONFIG.challenge;

export type ChallengeFormat = 'ghost' | 'duel' | 'heat';

export interface Personality {
  /** Lateral noise on the racing line (m). */
  lineNoiseM: number;
  mistakeChancePerCorner: number;
  reactionDelayS: number;
  /** 0..1: how much of the grip budget it uses on corner entry (and how late it brakes). */
  aggression: number;
}

export interface Rival {
  name: string;
  carId: CarId;
  personality: Personality;
}

export interface ChallengeTier {
  tier: number;
  name: string;
  format: ChallengeFormat;
  rivals: Rival[];
  stages: readonly [string, string, string, string];
  /** Shop item granted when the tier is completed (Earned tab). */
  rewardItem: string | null;
}

export interface ChallengeRace {
  id: string; // 'c3-2'
  tier: number;
  race: number; // 1..4
  stageId: string;
  format: ChallengeFormat;
  rivals: Rival[];
  /** AI grip use for this tier (0.80 .. 0.985). */
  gripUse: number;
  seed: number;
}

const P = (lineNoiseM: number, mistakeChancePerCorner: number, reactionDelayS: number, aggression: number): Personality => ({
  lineNoiseM,
  mistakeChancePerCorner,
  reactionDelayS,
  aggression,
});

export const TIERS: readonly ChallengeTier[] = [
  {
    tier: 1,
    name: 'Club Night',
    format: 'ghost',
    rivals: [{ name: 'Dot Harlow', carId: 'comet', personality: P(0.6, 0.12, 0.35, 0.3) }],
    stages: ['forest-01', 'forest-02', 'loop-quarry', 'forest-03'],
    rewardItem: 'rim-fan',
  },
  {
    tier: 2,
    name: 'Regional Cup',
    format: 'ghost',
    rivals: [{ name: 'Rex Vane', carId: 'lucciola', personality: P(0.5, 0.1, 0.3, 0.45) }],
    stages: ['forest-04', 'desert-01', 'loop-mesa', 'desert-02'],
    rewardItem: null,
  },
  {
    tier: 3,
    name: 'National Series',
    format: 'duel',
    rivals: [{ name: 'Mika Sorel', carId: 'ferro', personality: P(0.4, 0.08, 0.25, 0.6) }],
    stages: ['desert-03', 'loop-stadium', 'desert-04', 'snow-01'],
    rewardItem: 'paint-gold',
  },
  {
    tier: 4,
    name: 'Continental Trophy',
    format: 'duel',
    rivals: [{ name: 'Ines Kade', carId: 'blitz', personality: P(0.3, 0.06, 0.2, 0.7) }],
    stages: ['snow-02', 'loop-lake', 'snow-03', 'loop-stadium'],
    rewardItem: 'livery-dusk',
  },
  {
    tier: 5,
    name: 'Dusk Masters',
    format: 'heat',
    rivals: [
      { name: 'Aurelio Vance', carId: 'kaze', personality: P(0.2, 0.05, 0.18, 0.85) },
      { name: 'Juno Pike', carId: 'zero', personality: P(0.25, 0.06, 0.2, 0.8) },
    ],
    stages: ['snow-04', 'loop-quarry', 'desert-04', 'loop-mesa'],
    rewardItem: 'decal-crown',
  },
];

export function raceId(tier: number, race: number): string {
  return `c${tier}-${race}`;
}

export function challengeRace(tier: number, race: number): ChallengeRace | null {
  const t = TIERS[tier - 1];
  const stageId = t?.stages[race - 1];
  if (!t || !stageId) return null;
  const id = raceId(tier, race);
  return {
    id,
    tier,
    race,
    stageId,
    format: t.format,
    rivals: t.rivals,
    gripUse: CONFIG.ai.gripUse[tier - 1] ?? 0.9,
    seed: hashString('challenge-' + id), // same seed every attempt: results repeat
  };
}

export interface ChallengeProgress {
  tier: number; // current tier 1..5 (6 = ladder complete)
  race: number; // next race in the tier, 1..4
  losses: Record<string, number>;
  won: string[];
}

export function raceUnlocked(p: ChallengeProgress, tier: number, race: number): boolean {
  return tier < p.tier || (tier === p.tier && race <= p.race);
}

export function ladderComplete(p: ChallengeProgress): boolean {
  return p.tier > C.tiers;
}

export interface ChallengeOutcome {
  firstWin: boolean;
  coins: number;
  tierCompleted: number | null;
  rewardItem: string | null;
}

/** Apply a race result. Winning the current race advances the ladder. */
export function recordResult(p: ChallengeProgress, tier: number, race: number, won: boolean): ChallengeOutcome {
  const id = raceId(tier, race);
  const out: ChallengeOutcome = { firstWin: false, coins: 0, tierCompleted: null, rewardItem: null };
  if (!won) {
    p.losses[id] = (p.losses[id] ?? 0) + 1;
    return out;
  }
  delete p.losses[id];
  if (p.won.includes(id)) return out;
  p.won.push(id);
  out.firstWin = true;
  out.coins = CONFIG.economy.challengeWinCoins[tier - 1] ?? 0;
  if (tier === p.tier && race === p.race) {
    if (race >= C.racesPerTier) {
      out.tierCompleted = tier;
      out.rewardItem = TIERS[tier - 1]?.rewardItem ?? null;
      p.tier = tier + 1;
      p.race = 1;
    } else {
      p.race = race + 1;
    }
  }
  return out;
}

/** After 3 losses: offer an easier attempt (gripUse -3%) or a rewarded skip. */
export function offerHelp(p: ChallengeProgress, tier: number, race: number): boolean {
  return (p.losses[raceId(tier, race)] ?? 0) >= C.lossesForOffer;
}

/** Hidden help, tiers 1-2 only: the AI is more than 10 s ahead -> gripUse -2%. */
export function behindAssist(tier: number, aiAheadS: number): number {
  return tier <= 2 && aiAheadS > C.behindGripDropS ? -C.behindGripDrop : 0;
}

/** Biorhythm: gripUse x (1 + 0.01 sin(2 pi t / 100)). */
export function biorhythm(gripUse: number, tS: number): number {
  return gripUse * (1 + C.biorhythmAmp * Math.sin((2 * Math.PI * tS) / C.biorhythmPeriodS));
}
