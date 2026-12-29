// What a finish does to the save, per mode (CLAUDE.md sections 13.4, 13.7). Pure: no Three/DOM.
// The session reports times; these functions update medals, PBs, coins, unlocks and mode state.
import { CONFIG } from '../config';
import type { SaveData } from '../core/save';
import type { CarId, Difficulty, Medal, StageDef } from '../types';
import { addWin, hasWon, highestWin, settleCareer, type CareerReward } from './career';
import { addCoins, stageReward } from './economy';
import { MEDAL_RANK, betterMedal, medalFor } from './medals';
import { newlyAffordable, type ProgressView } from './progression';
import { completeRallyStage, dailyRallyBestKey, rallyFinished, type CarDamageSnapshot } from './daily';
import { recordResult } from './challenge';
import { grantEarned } from './shop';
import { collectEgg } from '../stage/eggs';
import { contractBonus, contractMet, type Contract } from './contracts';
import { driftCoins } from './driftScore';
import { cleanRun, leadCoins, type RunStats } from './runStats';

export type GameMode = 'career' | 'timeAttack' | 'dailyRecord' | 'dailyRally' | 'challenge';

export interface AppliedResult {
  medal: Medal;
  prevMedal: Medal;
  /** New personal best (time). */
  improved: boolean;
  prevBestMs: number | null;
  /** Coins added by this finish (before any rewarded doubling). */
  coins: number;
  coinLines: Array<{ label: string; coins: number }>;
  /** Loops: best lap of this run and whether it is a new lap record. */
  bestLapMs: number | null;
  lapImproved: boolean;
  newCars: CarId[];
  /** Challenge only. */
  won: boolean | null;
  rewardItem: string | null;
  /** A hidden find was collected on this run. */
  egg: boolean;
  tierCompleted: number | null;
  /** Daily Rally only: rally total after this stage, and whether the rally is complete. */
  rallyTotalMs: number | null;
  rallyDone: boolean;
  /** Sponsor contracts of this run and what each paid. */
  contracts: ContractResult[];
  /** A Career race against rivals: how it counts, and what it unlocked. */
  career: CareerOutcome | null;
}

export interface CareerOutcome {
  difficulty: Difficulty;
  place: number;
  won: boolean;
  /** Won on this difficulty for the first time. */
  first: boolean;
  /** Hardest win of this race before. */
  before: Difficulty | null;
  /** Seconds to the second car (won) or to the winner (lost). */
  marginS: number;
}

export interface ContractResult {
  contract: Contract;
  met: boolean;
  coins: number;
}

export function progressView(s: SaveData): ProgressView {
  return { medals: s.medals, tutorialDone: s.tutorialDone, challenge: { tier: s.challenge.tier, won: s.challenge.won }, bestMs: s.bestMs };
}

function base(): AppliedResult {
  return {
    medal: 'none',
    prevMedal: 'none',
    improved: false,
    prevBestMs: null,
    coins: 0,
    coinLines: [],
    bestLapMs: null,
    lapImproved: false,
    newCars: [],
    won: null,
    rewardItem: null,
    egg: false,
    tierCompleted: null,
    rallyTotalMs: null,
    rallyDone: false,
    contracts: [],
    career: null,
  };
}

function pay(s: SaveData, r: AppliedResult, label: string, coins: number): void {
  if (coins <= 0) return;
  s.coins = addCoins(s.coins, coins);
  r.coins += coins;
  r.coinLines.push({ label, coins });
}

/** Won a duel: their colours the first time, coins every time. */
export function payDuel(s: SaveData, r: AppliedResult, prize: string): void {
  pay(s, r, 'DUEL', CONFIG.grudge.duelCoins);
  if (grantEarned(s.shop, prize)) r.rewardItem = prize;
  noteCars(s, r);
}

/** The hidden find of this stage. */
export function applyEgg(s: SaveData, r: AppliedResult, stageId: string): void {
  const coins = collectEgg(s, stageId);
  if (coins <= 0) return;
  r.egg = true;
  pay(s, r, 'SECRET', coins);
  noteCars(s, r);
}

/** Cars this result made affordable (the finish screen says so). */
function noteCars(s: SaveData, r: AppliedResult): void {
  r.newCars = newlyAffordable(s.ownedCars, s.coins - r.coins, s.coins);
}

/** Career and Time Attack: medal, PB, lap record, coins (finish + improved-medal bonus) x tier. */
export function applyStageResult(s: SaveData, def: StageDef, timeMs: number, lapMs: readonly number[], place = 0): AppliedResult {
  const r = base();
  const id = def.id;
  r.prevMedal = s.medals[id] ?? 'none';
  r.medal = medalFor(timeMs, def.medalTimesMs);
  const prev = s.bestMs[id];
  r.prevBestMs = prev ?? null;
  r.improved = prev === undefined || timeMs < prev;
  if (r.improved) s.bestMs[id] = timeMs;
  s.medals[id] = betterMedal(r.prevMedal, r.medal);
  if (lapMs.length > 0) {
    r.bestLapMs = Math.min(...lapMs);
    const prevLap = s.lapBestMs[id];
    r.lapImproved = prevLap === undefined || r.bestLapMs < prevLap;
    if (r.lapImproved) s.lapBestMs[id] = r.bestLapMs;
  }
  const reward = stageReward(def.tier, r.prevMedal, r.medal);
  pay(s, r, 'Finish', reward.finish);
  if (prev === undefined) pay(s, r, 'New stage', CONFIG.economy.firstFinishCoins * (CONFIG.economy.tierMul[def.tier - 1] ?? 1));
  pay(s, r, 'Medal bonus', reward.medalBonus);
  // Beating the pack pays too, every time.
  const E = CONFIG.economy;
  if (place > 0) pay(s, r, ['1st place', '2nd place', '3rd place'][place - 1] ?? '', (E.placeCoins[place - 1] ?? 0) * (E.tierMul[def.tier - 1] ?? 1));
  noteCars(s, r);
  return r;
}

/** Daily Record: best time of the day, coins on the first finish of the day. */
export function applyDailyRecord(s: SaveData, def: StageDef, timeMs: number): AppliedResult {
  const r = base();
  const prev = s.daily.bestMs[def.id];
  r.prevBestMs = prev ?? null;
  r.improved = prev === undefined || timeMs < prev;
  r.medal = medalFor(timeMs, def.medalTimesMs);
  if (r.improved) s.daily.bestMs[def.id] = timeMs;
  if (prev === undefined) pay(s, r, 'Daily Record', CONFIG.economy.dailyRecordCoins * (CONFIG.economy.tierMul[def.tier - 1] ?? 1));
  return r;
}

/** Daily Rally stage finished: carry damage, add the time; coins when the rally completes. */
export function applyDailyRallyStage(s: SaveData, def: StageDef, timeMs: number, damage: CarDamageSnapshot): AppliedResult {
  const r = base();
  const rally = s.dailyRally;
  r.medal = medalFor(timeMs, def.medalTimesMs);
  if (!rally) return r;
  completeRallyStage(rally, timeMs, damage);
  r.rallyTotalMs = rally.totalMs;
  if (rallyFinished(rally)) {
    r.rallyDone = true;
    const key = dailyRallyBestKey(rally.day);
    const prev = s.daily.bestMs[key];
    r.prevBestMs = prev ?? null;
    r.improved = prev === undefined || rally.totalMs < prev;
    if (r.improved) s.daily.bestMs[key] = rally.totalMs;
    if (prev === undefined) pay(s, r, 'Daily Rally', CONFIG.economy.dailyRallyCoins);
  }
  return r;
}

/** Challenge race: win/loss, ladder progress, coins and tier rewards on first wins. */
export function applyChallenge(s: SaveData, tier: number, race: number, won: boolean): AppliedResult {
  const r = base();
  r.won = won;
  const out = recordResult(s.challenge, tier, race, won);
  pay(s, r, `Tier ${tier} win`, out.coins);
  r.tierCompleted = out.tierCompleted;
  if (out.rewardItem && grantEarned(s.shop, out.rewardItem)) r.rewardItem = out.rewardItem;
  noteCars(s, r);
  return r;
}

/** Career race against rivals. Only first place counts, on the difficulty it was driven on. */
export function applyCareerWin(s: SaveData, r: AppliedResult, stageId: string, d: Difficulty, place: number, marginS: number): void {
  const before = highestWin(s.career, stageId);
  const won = place === 1;
  const first = won && !hasWon(s.career, stageId, d);
  if (won) addWin(s.career, stageId, d);
  r.career = { difficulty: d, place, won, first, before, marginS };
}

/** Hands over whatever Career rewards are due (also for saves from before there were any). Their coins stand apart from
 *  the race's own, so the rewarded doubling never doubles a one-time reward. */
export function settleRewards(s: SaveData, r: AppliedResult | null = null, rnd?: () => number): CareerReward[] {
  const before = s.coins;
  const out = settleCareer(s, progressView(s), rnd);
  if (r) for (const id of newlyAffordable(s.ownedCars, before, s.coins)) if (!r.newCars.includes(id)) r.newCars.push(id);
  return out;
}

/** Racing bonuses: time spent in 1st place, and a run without a crash. Paid every time. */
export function applyRunBonuses(s: SaveData, r: AppliedResult, run: RunStats, def: StageDef): void {
  const E = CONFIG.economy;
  const mul = E.tierMul[def.tier - 1] ?? 1;
  const before = s.coins;
  pay(s, r, `${Math.round(run.leadS)} s in 1st`, leadCoins(run.leadS) * mul);
  const drift = driftCoins(run.driftPoints) * mul;
  if (drift > 0) pay(s, r, `Drift ${run.driftPoints} pts`, drift);
  if (cleanRun(run)) pay(s, r, 'No crash', E.cleanCoins * mul);
  for (const id of newlyAffordable(s.ownedCars, before, s.coins)) if (!r.newCars.includes(id)) r.newCars.push(id);
}

/** Plain finish reward of a stage (finish coins x tier), the floor for contract bonuses. */
export function stageFinishReward(def: StageDef): number {
  return CONFIG.economy.finishCoins * (CONFIG.economy.tierMul[def.tier - 1] ?? 1);
}

/** Sponsor contracts (section 13.8): each fulfilled one pays +50% of this finish's coins. */
export function applyContracts(s: SaveData, r: AppliedResult, contracts: readonly Contract[], run: RunStats, def: StageDef): void {
  const base = r.coins;
  for (const c of contracts) {
    const met = contractMet(c, run);
    const coins = met ? contractBonus(base, stageFinishReward(def)) : 0;
    if (met) pay(s, r, `Contract: ${c.sponsor}`, coins);
    r.contracts.push({ contract: c, met, coins });
  }
}

/** Rewarded "2x coins" on the finish screen: pays this finish's coins once more. */
export function doubleCoins(s: SaveData, r: AppliedResult): number {
  const extra = r.coins * (CONFIG.economy.rewardedCoinMul - 1);
  s.coins = addCoins(s.coins, extra);
  return extra;
}

export function medalImproved(r: AppliedResult): boolean {
  return MEDAL_RANK[r.medal] > MEDAL_RANK[r.prevMedal];
}
