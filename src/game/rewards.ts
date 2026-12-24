// Daily goals and the mystery box (pure). Boxes are only ever free, earned or for an ad: never sold
// for coins or money. The odds below are shown to the player as they are.
import { CONFIG } from '../config';
import { Rng, hashString } from '../core/rng';
import { PART_IDS, type CarId, type CarSetup, type PartId } from '../types';
import { addCoins } from './economy';
import { cleanRun, type RunStats } from './runStats';
import { CATALOGUE, grantEarned, isOwned, type ShopItem, type ShopState } from './shop';

const R = CONFIG.rewards;

export type GoalKind = 'races' | 'podium' | 'win' | 'lead' | 'clean' | 'gold' | 'jumps' | 'speed' | 'drift' | 'combo';

export interface Goal {
  kind: GoalKind;
  target: number;
  coins: number;
  text: string;
}

export interface GoalState {
  day: string;
  /** Progress per goal, in the order of goalsFor(day). */
  progress: number[];
  /** The box for finishing all three was opened. */
  boxTaken: boolean;
}

export interface BoxState {
  freeDay: string;
  adDay: string;
  opened: number;
}

const POOL: ReadonlyArray<Omit<Goal, 'coins'> & { tier: 0 | 1 | 2 }> = [
  { kind: 'races', target: 3, text: 'Finish 3 races', tier: 0 },
  { kind: 'clean', target: 1, text: 'Finish a race without a crash', tier: 0 },
  { kind: 'jumps', target: 3, text: 'Land 3 big jumps', tier: 0 },
  { kind: 'podium', target: 2, text: 'Finish in the top 3 twice', tier: 1 },
  { kind: 'lead', target: 20, text: 'Lead for 20 seconds in total', tier: 1 },
  { kind: 'speed', target: 1, text: 'Reach 150 km/h', tier: 1 },
  { kind: 'drift', target: 10, text: 'Drift for 10 seconds in total', tier: 0 },
  { kind: 'combo', target: 1, text: 'Chain 3 drifts in a row', tier: 1 },
  { kind: 'win', target: 1, text: 'Win a race', tier: 2 },
  { kind: 'gold', target: 1, text: 'Drive a gold medal time', tier: 2 },
  { kind: 'lead', target: 45, text: 'Lead for 45 seconds in total', tier: 2 },
];

/** Three goals for a day, easy to hard; the same for everyone. */
export function goalsFor(day: string): Goal[] {
  const rng = new Rng(hashString(`goals-${day}`));
  const used = new Set<GoalKind>();
  return ([0, 1, 2] as const).map((tier) => {
    const g = rng.pick(POOL.filter((p) => p.tier === tier && !used.has(p.kind)));
    used.add(g.kind);
    return { kind: g.kind, target: g.target, text: g.text, coins: R.goalCoins[tier] ?? 50 };
  });
}

/** Today's progress (a new day starts empty). */
export function goalState(s: { goals: GoalState }, day: string): GoalState {
  if (s.goals.day !== day) s.goals = { day, progress: [0, 0, 0], boxTaken: false };
  return s.goals;
}

export interface GoalRace {
  run: RunStats;
  place: number;
  rivals: number;
  gold: boolean;
}

/** Count a finished race. Pays and returns the goals completed by it. */
export function countRace(s: { goals: GoalState; coins: number }, day: string, r: GoalRace): Goal[] {
  const st = goalState(s, day);
  const done: Goal[] = [];
  goalsFor(day).forEach((g, i) => {
    const before = st.progress[i] ?? 0;
    if (before >= g.target) return;
    const real = r.rivals > 0;
    const add =
      g.kind === 'races' ? 1
      : g.kind === 'clean' ? Number(cleanRun(r.run))
      : g.kind === 'jumps' ? r.run.bigJumps
      : g.kind === 'podium' ? Number(real && r.place <= 3)
      : g.kind === 'win' ? Number(real && r.place === 1)
      : g.kind === 'lead' ? r.run.leadS
      : g.kind === 'drift' ? Math.round(r.run.driftS * 10) / 10
      : g.kind === 'combo' ? Number(r.run.driftCombo >= 3)
      : g.kind === 'speed' ? Number(r.run.topSpeedKmh >= 150)
      : Number(r.gold);
    st.progress[i] = Math.min(g.target, before + add);
    if ((st.progress[i] ?? 0) >= g.target) {
      s.coins = addCoins(s.coins, g.coins);
      done.push(g);
    }
  });
  return done;
}

export type BoxKind = 'free' | 'goals' | 'ad';

/** The box that can be opened now without an ad, or null. */
export function boxReady(s: { goals: GoalState; box: BoxState }, day: string): 'free' | 'goals' | null {
  if (s.box.freeDay !== day) return 'free';
  const st = goalState(s, day);
  if (!st.boxTaken && goalsFor(day).every((g, i) => (st.progress[i] ?? 0) >= g.target)) return 'goals';
  return null;
}

export function adBoxReady(s: { box: BoxState }, day: string): boolean {
  return s.box.adDay !== day;
}

export type Prize =
  | { kind: 'coins'; coins: number; jackpot: boolean }
  | { kind: 'item'; item: ShopItem }
  | { kind: 'upgrade'; part: PartId; level: number };

interface BoxSave {
  coins: number;
  shop: ShopState;
  selectedCar: CarId;
  setups: Record<CarId, CarSetup>;
  goals: GoalState;
  box: BoxState;
}

/** Open a box: marks it used, rolls and hands over the prize. null if that box is not available. */
export function openBox(s: BoxSave, kind: BoxKind, day: string, rnd: () => number = Math.random): Prize | null {
  if (kind === 'ad' ? !adBoxReady(s, day) : boxReady(s, day) !== kind) return null;
  if (kind === 'free') s.box.freeDay = day;
  else if (kind === 'ad') s.box.adDay = day;
  else goalState(s, day).boxTaken = true;
  s.box.opened++;

  const coins = (n: number, jackpot = false): Prize => {
    s.coins = addCoins(s.coins, n);
    return { kind: 'coins', coins: n, jackpot };
  };
  let roll = rnd() * R.odds.reduce((a, o) => a + o.weight, 0);
  const hit = R.odds.find((o) => (roll -= o.weight) < 0) ?? R.odds[0];
  switch (hit.prize) {
    case 'item': {
      const left = CATALOGUE.filter((i) => i.priceCoins > 0 && !isOwned(s.shop, i.id));
      const it = left[Math.floor(rnd() * left.length)];
      if (it && grantEarned(s.shop, it.id)) return { kind: 'item', item: it };
      return coins(R.bigCoins);
    }
    case 'upgrade': {
      const st = s.setups[s.selectedCar];
      const open = PART_IDS.filter((p) => st.upgrades[p] < R.maxFreeLevel);
      const part = open[Math.floor(rnd() * open.length)];
      if (!part) return coins(R.bigCoins);
      st.upgrades[part]++;
      return { kind: 'upgrade', part, level: st.upgrades[part] };
    }
    case 'jackpot':
      return coins(R.jackpotCoins, true);
    case 'big':
      return coins(R.bigCoins);
    default:
      return coins(R.smallCoins[0] + Math.floor(rnd() * ((R.smallCoins[1] - R.smallCoins[0]) / 10 + 1)) * 10);
  }
}

/** Whole hours until the next UTC day (new goals and a new box). */
export function hoursToNewDay(now: Date = new Date()): number {
  return 24 - now.getUTCHours();
}
