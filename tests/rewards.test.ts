// Daily goals and mystery boxes: fair, once each, always worth something.
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { defaultSave, parseSave, serializeSave } from '../src/core/save';
import { mulberry32 } from '../src/core/rng';
import { adBoxReady, boxReady, countRace, goalState, goalsFor, openBox, type GoalRace } from '../src/game/rewards';
import { newRunStats } from '../src/game/runStats';
import { CATALOGUE, isOwned } from '../src/game/shop';
import { CAR_IDS, PART_IDS } from '../src/types';

const DAY = '2026-12-23';
const best = (): GoalRace => ({ run: { ...newRunStats(), leadS: 60, bigJumps: 3, topSpeedKmh: 170 }, place: 1, rivals: 5, gold: true });

describe('daily goals', () => {
  it('three different goals a day, the same for everyone, easy to hard', () => {
    for (let d = 1; d <= 28; d++) {
      const day = `2027-02-${String(d).padStart(2, '0')}`;
      const g = goalsFor(day);
      expect(goalsFor(day)).toEqual(g);
      expect(new Set(g.map((q) => q.kind)).size).toBe(3);
      expect(g.map((q) => q.coins)).toEqual([...CONFIG.rewards.goalCoins]);
    }
  });
  it('good races complete them, each pays once, then the extra box opens once', () => {
    const s = defaultSave();
    let done = 0;
    for (let k = 0; k < 4; k++) done += countRace(s, DAY, best()).length;
    expect(done).toBe(3);
    expect(s.coins).toBe(CONFIG.rewards.goalCoins.reduce((a, b) => a + b, 0));
    expect(openBox(s, 'goals', DAY)).toBeNull(); // the free box comes first
    expect(openBox(s, 'free', DAY)).not.toBeNull();
    expect(boxReady(s, DAY)).toBe('goals');
    expect(openBox(s, 'goals', DAY)).not.toBeNull();
    expect(boxReady(s, DAY)).toBeNull();
    // Next day: empty goals, a new free box
    expect(goalState(s, '2026-12-24').progress).toEqual([0, 0, 0]);
    expect(boxReady(s, '2026-12-24')).toBe('free');
  });
});

describe('mystery box', () => {
  it('one free and one for an ad per day', () => {
    const s = defaultSave();
    expect(openBox(s, 'free', DAY)).not.toBeNull();
    expect(openBox(s, 'free', DAY)).toBeNull();
    expect(adBoxReady(s, DAY)).toBe(true);
    expect(openBox(s, 'ad', DAY)).not.toBeNull();
    expect(openBox(s, 'ad', DAY)).toBeNull();
    expect(parseSave(serializeSave(s)).box).toEqual({ freeDay: DAY, adDay: DAY, opened: 2 });
  });
  it('the odds shown are the odds used', () => {
    expect(CONFIG.rewards.odds.reduce((a, o) => a + o.weight, 0)).toBe(100);
    const rnd = mulberry32(5);
    const n = { coins: 0, item: 0, upgrade: 0, jackpot: 0 };
    const N = 6000;
    for (let k = 0; k < N; k++) {
      const p = openBox(defaultSave(), 'free', DAY, rnd);
      if (!p) throw new Error('no prize');
      if (p.kind === 'coins' && p.jackpot) n.jackpot++;
      else n[p.kind]++;
    }
    expect(n.item / N).toBeCloseTo(0.25, 1);
    expect(n.upgrade / N).toBeCloseTo(0.12, 1);
    expect(Math.abs(n.jackpot / N - 0.03)).toBeLessThan(0.012);
  });
  it('with everything owned and maxed it still pays coins', () => {
    const rnd = mulberry32(9);
    for (let k = 0; k < 200; k++) {
      const s = defaultSave();
      s.shop.owned = CATALOGUE.map((i) => i.id);
      for (const id of CAR_IDS) for (const p of PART_IDS) s.setups[id].upgrades[p] = 5;
      expect(CATALOGUE.every((i) => isOwned(s.shop, i.id))).toBe(true);
      expect(openBox(s, 'free', DAY, rnd)?.kind).toBe('coins');
      expect(s.coins).toBeGreaterThan(0);
      for (const id of CAR_IDS) for (const p of PART_IDS) expect(s.setups[id].upgrades[p]).toBe(5);
    }
  });
});
