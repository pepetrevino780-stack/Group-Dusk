// Career progress beyond medals: which races were won on which difficulty, and what that earns. Pure.
//
//  - A win is first place against rivals; second and third do not count. Every difficulty is kept on its own, so an
//    easier win never takes a harder one away.
//  - Every reward has an id and is handed over once: `claimed` in the save decides, however often a race is won.
//  - settleCareer() may run at any time (after a race, in the menu, on an old save): it gives what is due, no more.
import { CONFIG } from '../config';
import { liveryArt, poolOf, type LiveryPool } from '../car/liveries';
import { DIFFICULTIES, SECRET_CAR, type Biome, type CarId, type Difficulty } from '../types';
import { BIOMES, CAREER_IDS, careerStages, findStage } from '../stage/stages';
import { addCoins } from './economy';
import { raceDone, type ProgressView } from './progression';
import { grantEarned, isOwned, type ShopState } from './shop';

const C = CONFIG.career;

export interface CareerState {
  /** What the next race is driven on. */
  difficulty: Difficulty;
  /** Race id -> difficulties it was won on. */
  wins: Record<string, Difficulty[]>;
  /** Rewards already handed over. */
  claimed: string[];
  /** Livery reward id -> the design that was drawn for it. Never drawn again. */
  liveries: Record<string, string>;
  /** Claimed, but the player has not seen the unlocking yet. */
  unseen: string[];
}

export type RewardKind = 'hardWin' | 'milestone' | 'livery' | 'landHard' | 'legend';

export interface CareerReward {
  id: string;
  kind: RewardKind;
  coins: number;
  /** Shop item handed over. */
  item?: string;
  land?: Biome;
  stageId?: string;
  /** Milestone: this many Hard wins. */
  wins?: number;
  car?: CarId;
}

/** What settleCareer needs of the save. */
export interface CareerSave {
  coins: number;
  ownedCars: CarId[];
  shop: ShopState;
  career: CareerState;
}

export const LEGEND_REWARD = 'legend';
export const hardWinId = (stageId: string): string => `hard:${stageId}`;
export const liveryRewardId = (land: Biome): string => `livery:${land}`;
export const landHardId = (land: Biome): string => `land-hard:${land}`;
export const milestoneId = (wins: number): string => `milestone:${wins}`;

export function newCareer(): CareerState {
  return { difficulty: 'normal', wins: {}, claimed: [], liveries: {}, unseen: [] };
}

const obj = (x: unknown): Record<string, unknown> => (typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
const ids = (x: unknown): string[] => (Array.isArray(x) ? [...new Set(x.filter((v): v is string => typeof v === 'string' && v.length <= 48))].slice(0, 200) : []);

/** From a save: anything odd is dropped, wins and claims of races that exist stay. */
export function cleanCareer(x: unknown): CareerState {
  const o = obj(x);
  const out = newCareer();
  if ((DIFFICULTIES as readonly unknown[]).includes(o.difficulty)) out.difficulty = o.difficulty as Difficulty;
  const wins = obj(o.wins);
  for (const id of CAREER_IDS) {
    const w = wins[id];
    const good = Array.isArray(w) ? DIFFICULTIES.filter((d) => w.includes(d)) : [];
    if (good.length > 0) out.wins[id] = good;
  }
  out.claimed = ids(o.claimed);
  const liveries = obj(o.liveries);
  for (const b of BIOMES) for (const id of [liveryRewardId(b), landHardId(b)]) {
    const l = liveries[id];
    if (typeof l === 'string' && liveryArt(l)) out.liveries[id] = l;
  }
  out.unseen = ids(o.unseen).filter((id) => out.claimed.includes(id));
  return out;
}

export function hasWon(c: CareerState, stageId: string, d: Difficulty): boolean {
  return c.wins[stageId]?.includes(d) ?? false;
}

/** The hardest win of a race, or null. */
export function highestWin(c: CareerState, stageId: string): Difficulty | null {
  for (let i = DIFFICULTIES.length - 1; i >= 0; i--) {
    const d = DIFFICULTIES[i];
    if (d && hasWon(c, stageId, d)) return d;
  }
  return null;
}

/** First place on this difficulty. True when it is the first time. */
export function addWin(c: CareerState, stageId: string, d: Difficulty): boolean {
  if (!CAREER_IDS.includes(stageId) || hasWon(c, stageId, d)) return false;
  c.wins[stageId] = DIFFICULTIES.filter((x) => x === d || hasWon(c, stageId, x));
  return true;
}

export const winCount = (c: CareerState, d: Difficulty): number => CAREER_IDS.filter((id) => hasWon(c, id, d)).length;

/** Finished once, or won (which takes finishing). */
const finished = (id: string, c: CareerState, p: ProgressView): boolean => raceDone(id, p) || highestWin(c, id) !== null;

export interface LandStatus {
  total: number;
  done: number;
  /** Races won, on any difficulty / on Hard. */
  won: number;
  hard: number;
  complete: boolean;
  livery: string | null;
}

export function landStatus(land: Biome, c: CareerState, p: ProgressView): LandStatus {
  const list = careerStages(land).map((s) => s.def.id);
  const done = list.filter((id) => finished(id, c, p)).length;
  return {
    total: list.length,
    done,
    won: list.filter((id) => highestWin(c, id) !== null).length,
    hard: list.filter((id) => hasWon(c, id, 'hard')).length,
    complete: done === list.length,
    livery: c.liveries[liveryRewardId(land)] ?? null,
  };
}

export interface CareerTotals {
  races: number;
  finished: number;
  victories: number;
  byDifficulty: Record<Difficulty, number>;
  lands: number;
  landsDone: number;
  liveries: number;
  liveriesAll: number;
  /** Hard rewards: how many were handed over, and the coins among them. */
  hardRewards: number;
  hardCoins: number;
  /** 0..1: races finished and won on every difficulty. */
  overall: number;
  hard: number;
  legend: boolean;
}

export function careerTotals(s: CareerSave, p: ProgressView): CareerTotals {
  const c = s.career;
  const n = CAREER_IDS.length;
  const by = { easy: winCount(c, 'easy'), normal: winCount(c, 'normal'), hard: winCount(c, 'hard') };
  const victories = CAREER_IDS.filter((id) => highestWin(c, id) !== null).length;
  const hardRewards = c.claimed.filter((id) => id.startsWith('hard:') || id.startsWith('milestone:') || id.startsWith('land-hard:') || id === LEGEND_REWARD);
  const all = BIOMES.flatMap((b) => poolOf(b));
  return {
    races: n,
    finished: CAREER_IDS.filter((id) => finished(id, c, p)).length,
    victories,
    byDifficulty: by,
    lands: BIOMES.length,
    landsDone: BIOMES.filter((b) => landStatus(b, c, p).complete).length,
    liveries: all.filter((l) => isOwned(s.shop, l.id)).length,
    liveriesAll: all.length,
    hardRewards: hardRewards.length,
    hardCoins: hardRewards.reduce((a, id) => a + coinsOf(id), 0),
    // A win on a harder level is worth the easier ones
    overall: CAREER_IDS.reduce((a, id) => a + (finished(id, c, p) ? 1 : 0) + { none: 0, easy: 1, normal: 2, hard: 3 }[highestWin(c, id) ?? 'none'], 0) / (4 * n),
    hard: by.hard / n,
    legend: c.claimed.includes(LEGEND_REWARD),
  };
}

const tierCoins = (stageId: string): number => C.hardWinCoins[(findStage(stageId)?.def.tier ?? 1) - 1] ?? C.hardWinCoins[0];

/** Coins a reward is worth (what the save says was handed over). */
export function coinsOf(id: string): number {
  if (id.startsWith('hard:')) return tierCoins(id.slice(5));
  if (id.startsWith('milestone:')) return C.milestones.find((m) => milestoneId(m.wins) === id)?.coins ?? 0;
  if (id.startsWith('land-hard:')) return C.landHardCoins;
  return 0;
}

/** Every race won on Hard. That takes finishing every race, so every land is complete too. */
export function legendDue(c: CareerState): boolean {
  return CAREER_IDS.every((id) => hasWon(c, id, 'hard'));
}

/** One design of a pool that the player does not have yet, by chance. null: he has them all. */
function drawLivery(pool: LiveryPool, shop: ShopState, rnd: () => number): string | null {
  const left = poolOf(pool).filter((l) => !isOwned(shop, l.id));
  return left[Math.min(left.length - 1, Math.floor(rnd() * left.length))]?.id ?? null;
}

/** Hands over everything that is due and was not handed over before. Changes the save; returns what is new. */
export function settleCareer(s: CareerSave, p: ProgressView, rnd: () => number = Math.random): CareerReward[] {
  const c = s.career;
  const out: CareerReward[] = [];
  const give = (r: CareerReward, show: boolean): void => {
    if (c.claimed.includes(r.id)) return;
    c.claimed.push(r.id);
    s.coins = addCoins(s.coins, r.coins);
    if (r.item) grantEarned(s.shop, r.item);
    if (show) c.unseen.push(r.id);
    out.push(r);
  };
  for (const id of CAREER_IDS) if (hasWon(c, id, 'hard')) give({ id: hardWinId(id), kind: 'hardWin', coins: tierCoins(id), stageId: id }, false);
  const hard = winCount(c, 'hard');
  for (const m of C.milestones) if (hard >= m.wins) give({ id: milestoneId(m.wins), kind: 'milestone', coins: m.coins, wins: m.wins, ...(m.item ? { item: m.item } : {}) }, m.item !== '');
  for (const land of BIOMES) {
    const l = landStatus(land, c, p);
    if (l.complete && !c.claimed.includes(liveryRewardId(land))) {
      const item = drawLivery(land, s.shop, rnd);
      if (item) c.liveries[liveryRewardId(land)] = item;
      give({ id: liveryRewardId(land), kind: 'livery', land, coins: item ? 0 : C.liveryInstead, ...(item ? { item } : {}) }, item !== null);
    }
    if (l.hard === l.total && !c.claimed.includes(landHardId(land))) {
      const item = drawLivery(land, s.shop, rnd);
      if (item) c.liveries[landHardId(land)] = item;
      give({ id: landHardId(land), kind: 'landHard', land, coins: C.landHardCoins + (item ? 0 : C.liveryInstead), ...(item ? { item } : {}) }, item !== null);
    }
  }
  if (legendDue(c) && !c.claimed.includes(LEGEND_REWARD)) {
    if (!s.ownedCars.includes(SECRET_CAR)) s.ownedCars.push(SECRET_CAR);
    give({ id: LEGEND_REWARD, kind: 'legend', coins: 0, car: SECRET_CAR, item: C.legendItem }, true);
  }
  return out;
}

/** The next milestone and how far it is, or null after the last. */
export function nextMilestone(c: CareerState): { wins: number; coins: number; item: string; left: number } | null {
  const hard = winCount(c, 'hard');
  const m = C.milestones.find((x) => x.wins > hard && x.wins <= CAREER_IDS.length);
  return m ? { ...m, left: m.wins - hard } : null;
}

/** What the main menu says is coming next. */
export interface NextReward {
  kind: 'milestone' | 'livery' | 'landHard' | 'legend';
  /** Races still to win on Hard; for a livery: races of the land still to finish. */
  left: number;
  coins: number;
  /** Shop item, where it is known already (a livery is drawn by luck). */
  item: string;
  land?: Biome;
}

/** The Career reward that takes the fewest more races, seen from the land of the next race. `rivals`: they are switched on,
 *  so that a race can be won at all. */
export function nextReward(c: CareerState, p: ProgressView, land: Biome, rivals = true): NextReward | null {
  const list: NextReward[] = [];
  const l = landStatus(land, c, p);
  if (rivals) {
    const m = nextMilestone(c);
    if (m) list.push({ kind: 'milestone', left: m.left, coins: m.coins, item: m.item });
  }
  if (!l.complete && !c.claimed.includes(liveryRewardId(land))) list.push({ kind: 'livery', left: l.total - l.done, coins: 0, item: '', land });
  if (rivals) {
    if (l.hard < l.total && !c.claimed.includes(landHardId(land))) list.push({ kind: 'landHard', left: l.total - l.hard, coins: C.landHardCoins, item: '', land });
    if (!c.claimed.includes(LEGEND_REWARD)) list.push({ kind: 'legend', left: CAREER_IDS.length - winCount(c, 'hard'), coins: 0, item: '' });
  }
  return list.reduce<NextReward | null>((a, b) => (a && a.left <= b.left ? a : b), null);
}
