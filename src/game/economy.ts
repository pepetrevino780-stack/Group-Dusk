// Coins, upgrade prices and performance rating (CLAUDE.md section 13.4). Pure: no Three.js / DOM.
import { CONFIG } from '../config';
import { clampLevel, type UpgradeMul } from '../car/upgrades';
import type { CarId, Medal, PartId, StageDef } from '../types';
import { MEDAL_RANK } from './medals';

const E = CONFIG.economy;

export type PerfClass = 'D' | 'C' | 'B' | 'A' | 'S';

export interface StageReward {
  finish: number;
  medalBonus: number;
  total: number;
}

/**
 * Coins for one finish: (finish 50 + medal bonus) x tier. The medal bonus is paid only for an
 * improved medal, and only the difference to the bonus already paid for this stage, so the
 * total medal bonus per stage can never exceed the author bonus (no farming the same gold).
 */
export function stageReward(tier: StageDef['tier'], previous: Medal, earned: Medal): StageReward {
  const mul = E.tierMul[tier - 1] ?? 1;
  const improved = MEDAL_RANK[earned] > MEDAL_RANK[previous];
  const bonus = improved ? E.medalBonus[earned] - E.medalBonus[previous] : 0;
  const finish = E.finishCoins * mul;
  const medalBonus = Math.max(0, bonus) * mul;
  return { finish, medalBonus, total: finish + medalBonus };
}

/** Coin balance after a change: never negative, never above the cap, always an integer. */
export function addCoins(balance: number, delta: number): number {
  const b = Number.isFinite(balance) ? balance : 0;
  const d = Number.isFinite(delta) ? delta : 0;
  return Math.max(0, Math.min(E.maxCoins, Math.round(b + d)));
}

/** The first nitro bottle can always be paid for: never more than the player has. */
export function nitroPrice(coins: number): number {
  return Math.min(CONFIG.nitro.price, Math.max(0, coins));
}

/** Pay `cost` if affordable: the new balance, or null (balance unchanged by the caller). */
export function trySpend(balance: number, cost: number): number | null {
  if (!Number.isFinite(cost) || cost < 0) return null;
  if (balance < cost) return null;
  return addCoins(balance, -cost);
}

/**
 * Price of upgrade level L (1..5) of a part:
 * round(250 x 1.45^(L-1)) x (1.5 for engine/turbo) x carEraMul, rounded to whole coins.
 * Returns null for levels outside 1..maxLevel.
 */
export function upgradeCost(part: PartId, level: number, carId: CarId): number | null {
  if (!Number.isInteger(level) || level < 1 || level > CONFIG.upgrades.maxLevel) return null;
  const base = Math.round(E.upgradeBase * Math.pow(E.upgradeGrowth, level - 1));
  const partMul = part === 'engine' || part === 'turbo' ? E.powerPartMul : 1;
  return Math.round(base * partMul * CONFIG.cars[carId].eraMul);
}

/** Cost of the next level of a part at its current level, or null when maxed. */
export function nextUpgradeCost(part: PartId, currentLevel: number, carId: CarId): number | null {
  const l = clampLevel(currentLevel);
  return l >= CONFIG.upgrades.maxLevel ? null : upgradeCost(part, l + 1, carId);
}

/** Performance rating = round(100 x power x grip x topSpeed multipliers). */
export function performanceRating(mul: Pick<UpgradeMul, 'engine' | 'grip' | 'topSpeed'>): number {
  return Math.round(100 * mul.engine * mul.grip * mul.topSpeed);
}

/** Class from rating: D < 110, C < 125, B < 140, A < 155, S >= 155. */
export function performanceClass(rating: number): PerfClass {
  for (const c of E.ratingClasses) if (rating < c.below) return c.cls as PerfClass;
  return E.topClass as PerfClass;
}
