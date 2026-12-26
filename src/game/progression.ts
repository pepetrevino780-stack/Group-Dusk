// Unlock rules (CLAUDE.md sections 8, 20, 21). Pure: no Three.js / DOM.
//
// Counting (see NOTES "Progression"):
//  - "medals" (stage unlocks such as "8 medals"): medal points over every career stage and loop,
//    bronze 1, silver 2, gold 3, author 4 (earning gold earns the bronze and silver too). With one
//    medal per stage, 8 medals before the desert would be impossible (4 forest stages + 1 loop).
//  - "gold medals" (car unlocks 6/12/18/24/30): stages (career + loops) with gold or author, plus
//    Challenge races won. One gold per stage alone caps at 16, below kaze's 30.
import { CONFIG } from '../config';
import { CAR_IDS, type CarId, type Medal } from '../types';
import { MEDAL_RANK } from './medals';
import { STAGES, findStage, type StageParams, type Unlock } from '../stage/stages';

export interface ProgressView {
  medals: Record<string, Medal>;
  tutorialDone: boolean;
  challenge: { tier: number; won: string[] };
}

const STAGE_IDS = new Set(STAGES.map((s) => s.def.id));

export function medalPoints(medals: Record<string, Medal>): number {
  let n = 0;
  for (const id of Object.keys(medals)) {
    if (!STAGE_IDS.has(id)) continue; // daily stages do not count
    n += CONFIG.unlocks.medalPoints[medals[id] ?? 'none'];
  }
  return n;
}

export function goldCount(p: ProgressView): number {
  let n = 0;
  for (const id of Object.keys(p.medals)) {
    if (STAGE_IDS.has(id) && MEDAL_RANK[p.medals[id] ?? 'none'] >= MEDAL_RANK.gold) n++;
  }
  return n + p.challenge.won.length;
}

/** The private test page opens every stage (it sets this before the game loads); the real game never does. */
const allOpen = (): boolean => (globalThis as { groupDuskAllOpen?: boolean }).groupDuskAllOpen === true;

function unlockMet(u: Unlock, p: ProgressView): boolean {
  if (allOpen()) return true;
  switch (u.kind) {
    case 'start':
      return true;
    case 'stage':
      // forest-02 also opens when the tutorial was skipped/done (section 20).
      return (p.medals[u.id] ?? 'none') !== 'none' || (u.id === 'forest-01' && p.tutorialDone);
    case 'medals':
      return medalPoints(p.medals) >= u.n;
    case 'challenge':
      return p.challenge.tier >= u.tier;
  }
}

export function stageUnlocked(s: StageParams, p: ProgressView): boolean {
  return unlockMet(s.unlock, p);
}

export function stageUnlockedById(id: string, p: ProgressView): boolean {
  const s = findStage(id);
  return s !== undefined && stageUnlocked(s, p);
}

/** "8 medals to unlock" / "Finish Lumber Line to unlock" / "Reach Challenge tier 3". */
export function unlockText(s: StageParams, p: ProgressView): string {
  const u = s.unlock;
  switch (u.kind) {
    case 'start':
      return '';
    case 'stage':
      return `Finish ${findStage(u.id)?.name ?? u.id} to unlock`;
    case 'medals': {
      const left = Math.max(0, u.n - medalPoints(p.medals));
      return `${left} more medal${left === 1 ? '' : 's'} to unlock`;
    }
    case 'challenge':
      return `Reach Challenge tier ${u.tier} to unlock`;
  }
}

/** Coins a car costs in the garage. */
export function carPrice(id: CarId): number {
  return CONFIG.cars[id].price;
}

/** The cheapest car still to buy (null: all owned). */
export function nextCar(owned: readonly CarId[]): CarId | null {
  let best: CarId | null = null;
  for (const id of CAR_IDS) if (!owned.includes(id) && (best === null || carPrice(id) < carPrice(best))) best = id;
  return best;
}

/** Cars you can afford now but could not before (finish screen). */
export function newlyAffordable(owned: readonly CarId[], before: number, now: number): CarId[] {
  return CAR_IDS.filter((id) => !owned.includes(id) && carPrice(id) > before && carPrice(id) <= now);
}
