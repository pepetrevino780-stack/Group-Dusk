// Sponsor contracts (CLAUDE.md section 13.8). Pure: no Three/DOM.
// 1–2 per stage from a pool (hood intact, no damaging hits, big jumps, top speed, no respawn).
// Each fulfilled contract pays +50% coins. One rewarded re-roll per stage (pre-stage screen).
// Sponsors are invented companies (section 1: no real sponsors or liveries).
import { CONFIG } from '../config';
import { Rng, hashCombine, hashString } from '../core/rng';
import type { RunStats } from './runStats';

export type ContractKind = 'hoodIntact' | 'cleanRun' | 'jumps' | 'topSpeed' | 'noRespawn';

export interface Contract {
  kind: ContractKind;
  sponsor: string;
  /** Jumps: how many; top speed: km/h; otherwise 0. */
  target: number;
}

export const SPONSORS: readonly string[] = [
  'Duskvale Oil',
  'Pinecrest FM',
  'Neonmile Tyres',
  'Embercola',
  'Larkspur Freight',
  'Velvetroad Insurance',
  'Copperjay Tools',
  'Sundrift Snacks',
];

/** What the stage offers (jump spots decide whether a jump contract is possible). */
export interface ContractStage {
  id: string;
  tier: 1 | 2 | 3;
  /** Jump spots on the stage, times laps for loops. */
  jumpSpots: number;
  /** A written, winding stage: lower top speed goals. */
  technical?: boolean;
}

export function contractText(c: Contract): string {
  switch (c.kind) {
    case 'hoodIntact':
      return 'Finish with the hood still fitted';
    case 'cleanRun':
      return 'Finish without a damaging hit';
    case 'jumps':
      return `Land ${c.target} jumps with ${CONFIG.contracts.jumpAirS.toFixed(1)} s of air`;
    case 'topSpeed':
      return `Reach ${c.target} km/h`;
    case 'noRespawn':
      return 'Finish without a respawn';
  }
}

/** 1–2 different contracts, deterministic for (stage, roll). `roll` changes per pre-stage visit
 *  and per re-roll. */
export function pickContracts(stage: ContractStage, roll: number): Contract[] {
  const C = CONFIG.contracts;
  const rng = new Rng(hashCombine(hashString(`contracts:${stage.id}`), roll >>> 0));
  const kinds: ContractKind[] = ['hoodIntact', 'cleanRun', 'topSpeed', 'noRespawn'];
  if (stage.jumpSpots >= C.jumpsTarget) kinds.push('jumps');
  const n = rng.chance(C.twoContractsChance) ? 2 : 1;
  const sponsors = rng.shuffle(SPONSORS);
  return rng
    .shuffle(kinds)
    .slice(0, n)
    .map((kind, i) => ({
      kind,
      sponsor: sponsors[i] ?? 'Duskvale Oil',
      target: kind === 'jumps' ? C.jumpsTarget : kind === 'topSpeed' ? ((stage.technical ? C.topSpeedTechnicalKmh : C.topSpeedKmh)[stage.tier - 1] ?? 120) : 0,
    }));
}

/** Judged at the finish (a run that did not finish fulfils nothing). */
export function contractMet(c: Contract, run: RunStats): boolean {
  switch (c.kind) {
    case 'hoodIntact':
      return run.hood === 'ok';
    case 'cleanRun':
      return run.damagingHits === 0;
    case 'jumps':
      return run.bigJumps >= c.target;
    case 'topSpeed':
      return run.topSpeedKmh >= c.target;
    case 'noRespawn':
      return run.respawns === 0;
  }
}

/** Coins for one fulfilled contract: +50% of this finish's coins, and never less than half the
 *  stage's plain finish reward (so a run that paid nothing else still earns something). */
export function contractBonus(finishCoins: number, stageFinishReward: number): number {
  return Math.round(Math.max(finishCoins, stageFinishReward) * CONFIG.contracts.bonusFrac);
}
