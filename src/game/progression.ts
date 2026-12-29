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
import { landWord } from '../stage/biomes';
import { MEDAL_RANK } from './medals';
import { CAREER_IDS, STAGES, careerStages, findStage, type StageParams, type Unlock } from '../stage/stages';

export interface ProgressView {
  medals: Record<string, Medal>;
  tutorialDone: boolean;
  challenge: { tier: number; won: string[] };
  /** Best times: a race with one was finished, medal or not. */
  bestMs?: Record<string, number>;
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

/** Finished at least once, however slowly: the pink diamond. */
export function raceDone(id: string, p: ProgressView): boolean {
  return (p.medals[id] ?? 'none') !== 'none' || p.bestMs?.[id] !== undefined;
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
      return raceDone(u.id, p) || (u.id === 'forest-01' && p.tutorialDone);
    case 'medals':
      // Enough medals, or simply every race of the land before: finishing always leads on.
      return medalPoints(p.medals) >= u.n || careerStages(u.land).every((s) => raceDone(s.def.id, p));
  }
}

export function stageUnlocked(s: StageParams, p: ProgressView): boolean {
  // Whatever was finished stays open, and so does its land, however the way there changed since
  if (unlockMet(s.unlock, p) || raceDone(s.def.id, p)) return true;
  return s.unlock.kind === 'medals' && careerStages(s.def.biome).some((q) => raceDone(q.def.id, p));
}

export function stageUnlockedById(id: string, p: ProgressView): boolean {
  const s = findStage(id);
  return s !== undefined && stageUnlocked(s, p);
}

/** Career races finished. */
export function careerDone(p: ProgressView): number {
  return CAREER_IDS.filter((id) => raceDone(id, p)).length;
}

/** The Career race to drive after `from`: the first open one still to finish, onward from there and then from the
 *  start. Everything finished: the next one not won yet (`won`), or simply the next one round. */
export function nextRace(p: ProgressView, from: string, won?: (id: string) => boolean): string {
  const n = CAREER_IDS.length;
  const at = CAREER_IDS.indexOf(from);
  const id = (k: number): string => CAREER_IDS[(Math.max(0, at) + k) % n] ?? 'forest-01';
  for (let k = 0; k < n; k++) if (!raceDone(id(k), p) && stageUnlockedById(id(k), p)) return id(k);
  if (won) for (let k = 1; k <= n; k++) if (!won(id(k)) && stageUnlockedById(id(k), p)) return id(k);
  for (let k = 1; k < n; k++) if (stageUnlockedById(id(k), p)) return id(k);
  return id(0);
}

/** "8 more medals or every Forest race to unlock" / "Finish Jungle Serpent to unlock". */
export function unlockText(s: StageParams, p: ProgressView): string {
  const u = s.unlock;
  switch (u.kind) {
    case 'start':
      return '';
    case 'stage':
      return `Finish ${findStage(u.id)?.name ?? u.id} to unlock`;
    case 'medals': {
      const left = Math.max(0, u.n - medalPoints(p.medals));
      return `${left} more medal${left === 1 ? '' : 's'} or every ${landWord(u.land)} race to unlock`;
    }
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
