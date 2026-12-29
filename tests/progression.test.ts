// Phase 6 pure modules: economy, shop, daily, challenge, unlocks, ad policy, SaveData v2.
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { addCoins, nextUpgradeCost, performanceClass, performanceRating, stageReward, trySpend, upgradeCost, nitroPrice } from '../src/game/economy';
import { stockLevels, upgradeMultipliers } from '../src/car/upgrades';
import { CAR_IDS, PART_IDS, type CarId, type Medal, type UpgradeLevels } from '../src/types';
import { CATALOGUE, addAdProgress, adsRequiredFor, buyWithCoins, canClaimFree, claimFree, featuredItems, isOwned, priceToday, sanitizeLook, shopItem } from '../src/game/shop';
import { completeRallyStage, dailyCar, dailyParamsFor, dailyRallyId, dailyRecordId, dailyRecordParams, dailySeed, isDailyId, newRally, pristineDamage, repair, repairAvailable, touchStreak } from '../src/game/daily';
import { hashString } from '../src/core/rng';
import { TIERS, behindAssist, biorhythm, challengeRace, ladderComplete, offerHelp, raceUnlocked, recordResult, type ChallengeProgress } from '../src/game/challenge';
import { careerDone, carPrice, goldCount, newlyAffordable, medalPoints, nextRace, raceDone, stageUnlockedById, unlockText, type ProgressView } from '../src/game/progression';
import { CAREER_IDS, LOOP_IDS, STAGES, getStage } from '../src/stage/stages';
import { nextMedal } from '../src/game/medals';
import { canShowMidgame, newAdClock, noteMidgame } from '../src/game/adPolicy';
import { SAVE_VERSION, defaultSave, migrate, parseSave, serializeSave } from '../src/core/save';
import { defaultLook } from '../src/car/setup';
import { generateStage } from '../src/stage/stageGen';
import { applyChallenge, applyDailyRallyStage, applyDailyRecord, applyStageResult, doubleCoins } from '../src/game/results';

describe('economy', () => {
  it('upgrade cost table follows round(250 x 1.45^(L-1)) x part x era', () => {
    const base = [250, 363, 526, 762, 1105];
    for (let L = 1; L <= 5; L++) {
      expect(upgradeCost('tyres', L, 'comet')).toBe(base[L - 1]);
      expect(upgradeCost('engine', L, 'comet')).toBe(Math.round((base[L - 1] ?? 0) * 1.5));
      expect(upgradeCost('turbo', L, 'kaze')).toBe(Math.round((base[L - 1] ?? 0) * 1.5 * 3));
      expect(upgradeCost('brakes', L, 'blitz')).toBe(Math.round((base[L - 1] ?? 0) * 2.25));
    }
    expect(upgradeCost('brakes', 1, 'lucciola')).toBe(375);
  });

  it('caps at level 5', () => {
    expect(upgradeCost('engine', 0, 'comet')).toBeNull();
    expect(upgradeCost('engine', 6, 'comet')).toBeNull();
    expect(upgradeCost('engine', 2.5, 'comet')).toBeNull();
    expect(nextUpgradeCost('engine', 5, 'comet')).toBeNull();
    expect(nextUpgradeCost('engine', 9, 'comet')).toBeNull();
    expect(nextUpgradeCost('engine', 4, 'comet')).toBe(upgradeCost('engine', 5, 'comet'));
    const lv: UpgradeLevels = { engine: 9, turbo: -3, suspension: 5, tyres: 5, brakes: 5, chassis: 5 };
    const m = upgradeMultipliers(lv, 'armour');
    expect(m.engine).toBeCloseTo(1 + 0.05 * 5);
    expect(m.topSpeed).toBe(1);
  });

  it('coins are never negative, never fractional', () => {
    expect(addCoins(10, -50)).toBe(0);
    expect(addCoins(Number.NaN, 5)).toBe(5);
    expect(addCoins(5, Number.POSITIVE_INFINITY)).toBe(5);
    expect(addCoins(1.4, 0.4)).toBe(2);
    expect(trySpend(100, 150)).toBeNull();
    expect(trySpend(100, -5)).toBeNull();
    expect(trySpend(100, 100)).toBe(0);
    expect(addCoins(CONFIG.economy.maxCoins, 1e12)).toBe(CONFIG.economy.maxCoins);
  });

  it('pays the medal bonus only for an improved medal (difference), times tier', () => {
    expect(stageReward(1, 'none', 'none').total).toBe(50);
    expect(stageReward(1, 'none', 'bronze').total).toBe(75);
    expect(stageReward(2, 'none', 'gold').total).toBe((50 + 100) * 2);
    expect(stageReward(3, 'gold', 'gold').total).toBe(150); // no farming the same gold
    expect(stageReward(1, 'gold', 'silver').medalBonus).toBe(0);
    expect(stageReward(1, 'bronze', 'gold').medalBonus).toBe(75);
    // Total bonus over any improvement path equals the best medal's bonus.
    const path: Medal[] = ['bronze', 'silver', 'gold', 'author'];
    let prev: Medal = 'none';
    let sum = 0;
    for (const m of path) {
      sum += stageReward(1, prev, m).medalBonus;
      prev = m;
    }
    expect(sum).toBe(150);
  });

  it('rating is monotonic in every upgrade and classes follow the thresholds', () => {
    let last = performanceRating(upgradeMultipliers(stockLevels(), 'armour'));
    expect(last).toBe(100);
    expect(performanceClass(last)).toBe('D');
    const lv = stockLevels();
    for (let L = 1; L <= 5; L++) {
      for (const p of PART_IDS) {
        lv[p] = L;
        const r = performanceRating(upgradeMultipliers(lv, 'light'));
        expect(r).toBeGreaterThanOrEqual(last);
        last = r;
      }
    }
    expect(performanceClass(109)).toBe('D');
    expect(performanceClass(110)).toBe('C');
    expect(performanceClass(139)).toBe('B');
    expect(performanceClass(154)).toBe('A');
    expect(performanceClass(155)).toBe('S');
    expect(performanceClass(last)).toBe('S');
  });
});

describe('shop', () => {
  const day = '2026-12-14';
  it('ads required by price band; every item is cosmetic look data', () => {
    expect(adsRequiredFor(250)).toBe(1);
    expect(adsRequiredFor(400)).toBe(1);
    expect(adsRequiredFor(401)).toBe(2);
    expect(adsRequiredFor(800)).toBe(2);
    expect(adsRequiredFor(1500)).toBe(3);
    for (const it of CATALOGUE) {
      expect(['paint', 'finish', 'rim', 'decal', 'livery', 'body']).toContain(it.category);
      expect(it.priceCoins).toBeLessThanOrEqual(1500);
    }
    expect(new Set(CATALOGUE.map((i) => i.id)).size).toBe(CATALOGUE.length);
  });

  it('featured rotation is seeded by the UTC date, 4 distinct buyable items, 20% off', () => {
    const a = featuredItems(day);
    expect(a.map((i) => i.id)).toEqual(featuredItems(day).map((i) => i.id));
    expect(a).toHaveLength(4);
    expect(new Set(a.map((i) => i.id)).size).toBe(4);
    for (const it of a) {
      expect(it.priceCoins).toBeGreaterThan(0);
      expect(it.earnedBy).toBeUndefined();
      expect(priceToday(it, day)).toBe(Math.round(it.priceCoins * 0.8));
    }
    const days = ['2026-12-15', '2026-12-16', '2026-12-17'].map((d) => featuredItems(d).map((i) => i.id).join());
    expect(new Set(days).size).toBeGreaterThan(1);
  });

  it('buy with coins, ad progress, free featured item once a day', () => {
    const shop = { owned: [] as string[], adProgress: {} as Record<string, number>, lastFreeDay: '' };
    expect(isOwned(shop, 'rim-classic')).toBe(true);
    expect(isOwned(shop, 'rim-fan')).toBe(false); // earned, not free
    const chrome = shopItem('finish-chrome');
    expect(chrome).toBeDefined();
    expect(buyWithCoins(shop, 100, 'finish-chrome', day)).toEqual({ ok: false, reason: 'coins' });
    expect(shop.owned).toEqual([]);
    const r = buyWithCoins(shop, 5000, 'finish-chrome', day);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.coins).toBe(5000 - priceToday(chrome!, day));
    expect(buyWithCoins(shop, 5000, 'finish-chrome', day)).toEqual({ ok: false, reason: 'owned' });
    expect(buyWithCoins(shop, 5000, 'rim-fan', day)).toEqual({ ok: false, reason: 'earned' });
    // 1500-coin livery needs 3 ads unless featured today.
    const sunset = shopItem('livery-sunset')!;
    const need = priceToday(sunset, day) <= 800 ? 2 : 3;
    for (let k = 1; k < need; k++) expect(addAdProgress(shop, 'livery-sunset', day)).toBe(false);
    expect(addAdProgress(shop, 'livery-sunset', day)).toBe(true);
    expect(isOwned(shop, 'livery-sunset')).toBe(true);
    expect(shop.adProgress['livery-sunset']).toBeUndefined();
    const free = featuredItems(day).find((i) => !isOwned(shop, i.id))!;
    expect(canClaimFree(shop, day)).toBe(true);
    expect(claimFree(shop, free.id, day)).toBe(true);
    expect(canClaimFree(shop, day)).toBe(false);
    expect(canClaimFree(shop, '2026-12-15')).toBe(true);
  });

  it('sanitizeLook drops unowned cosmetics', () => {
    const shop = { owned: ['decal-star'], adProgress: {}, lastFreeDay: '' };
    const d = defaultLook('comet');
    const look = { ...d, finish: 'chrome' as const, rimId: 'rim-mesh', decalIds: ['decal-star', 'decal-wings'], liveryId: 'livery-hoops', primary: '#ff2d95' };
    const s = sanitizeLook(look, shop, d);
    expect(s.finish).toBe('gloss');
    expect(s.rimId).toBe('rim-classic');
    expect(s.decalIds).toEqual(['decal-star']);
    expect(s.liveryId).toBeNull();
    expect(s.primary).toBe(d.primary);
  });
});

describe('daily', () => {
  it('seed and ids follow the spec', () => {
    expect(dailySeed('2026-12-13')).toBe(hashString('daily-20261213'));
    expect(dailyRecordId('2026-12-13')).toBe('daily-20261213');
    expect(dailyRallyId('2026-12-13', 2)).toBe('daily-20261213-r3');
    expect(isDailyId('daily-20261213')).toBe(true);
    expect(isDailyId('daily-20261213-r2')).toBe(true);
    expect(isDailyId('forest-01')).toBe(false);
    expect(dailyParamsFor('daily-20261213')?.def.seed).toBe(hashString('daily-20261213'));
    expect(dailyParamsFor('daily-20261213-r1')?.def.id).toBe('daily-20261213-r1');
    expect(dailyParamsFor('nope')).toBeNull();
  });

  it('car of the day rotates through every car', () => {
    const seen = new Set<CarId>();
    const day = (n: number): string => `2026-12-${String(n).padStart(2, '0')}`;
    for (let d = 1; d <= CAR_IDS.length; d++) seen.add(dailyCar(day(d)));
    expect(seen.size).toBe(CAR_IDS.length);
    expect(dailyCar(day(CAR_IDS.length + 1))).toBe(dailyCar(day(1)));
  });

  it('daily stages generate deterministically', () => {
    const a = generateStage(dailyRecordParams('2026-12-14'));
    const b = generateStage(dailyRecordParams('2026-12-14'));
    expect(a.count).toBe(b.count);
    expect(Array.from(a.pos.slice(0, 30))).toEqual(Array.from(b.pos.slice(0, 30)));
    for (let k = 0; k < 3; k++) expect(() => generateStage(dailyParamsFor(dailyRallyId('2026-12-14', k))!)).not.toThrow();
  });

  it('gentle streak: grows once per day, missing a day freezes it', () => {
    const s = { lastDay: '', streak: 0 };
    expect(touchStreak(s, '2026-12-10')).toBe(true);
    expect(touchStreak(s, '2026-12-10')).toBe(false);
    expect(touchStreak(s, '2026-12-11')).toBe(true);
    expect(touchStreak(s, '2026-12-14')).toBe(true); // missed 2 days: not reset
    expect(s.streak).toBe(3);
    expect(touchStreak(s, '2026-12-01')).toBe(false);
  });

  it('rally: damage carries over, 1 free repair then 1 ad repair', () => {
    const r = newRally('2026-12-14', 'comet');
    expect(repairAvailable(r, 'free')).toBe(false); // nothing to repair
    const dmg = pristineDamage();
    dmg.parts.hood = { health: 30, state: 'hanging' };
    completeRallyStage(r, 61_234, dmg);
    expect(r.stage).toBe(1);
    expect(r.damage.parts.hood.state).toBe('hanging');
    expect(repairAvailable(r, 'ad')).toBe(false);
    expect(repair(r, 'free')).toBe(true);
    expect(r.damage.parts.hood.state).toBe('ok');
    const dmg2 = pristineDamage();
    dmg2.engine = 70;
    completeRallyStage(r, 60_000, dmg2);
    expect(repairAvailable(r, 'free')).toBe(false);
    expect(repair(r, 'ad')).toBe(true);
    expect(repair(r, 'ad')).toBe(false);
    completeRallyStage(r, 59_000, pristineDamage());
    expect(r.totalMs).toBe(61_234 + 60_000 + 59_000);
    expect(r.splitsMs).toEqual([61_234, 121_234, 180_234]);
    completeRallyStage(r, 1, pristineDamage()); // already finished: ignored
    expect(r.stage).toBe(3);
  });
});

describe('challenge', () => {
  it('5 tiers x 4 races, grids that grow to 8 cars, valid stages', () => {
    expect(TIERS).toHaveLength(5);
    expect(TIERS.map((t) => challengeRace(t.tier, 1)?.gridCars)).toEqual([4, 5, 6, 6, 8]);
    for (const t of TIERS) {
      expect(t.rivals.length).toBe(t.tier === 5 ? 2 : 1);
      for (const s of t.stages) expect(() => getStage(s)).not.toThrow();
    }
    const r = challengeRace(5, 4)!;
    expect(r.gripUse).toBe(0.985);
    expect(r.seed).toBe(challengeRace(5, 4)!.seed);
    expect(challengeRace(6, 1)).toBeNull();
  });

  it('ladder advances on wins, losses count, help after 3 losses', () => {
    const p: ChallengeProgress = { tier: 1, race: 1, losses: {}, won: [] };
    expect(raceUnlocked(p, 1, 2)).toBe(false);
    for (let k = 0; k < 3; k++) recordResult(p, 1, 1, false);
    expect(offerHelp(p, 1, 1)).toBe(true);
    const w = recordResult(p, 1, 1, true);
    expect(w.firstWin).toBe(true);
    expect(w.coins).toBe(CONFIG.economy.challengeWinCoins[0]);
    expect(offerHelp(p, 1, 1)).toBe(false);
    expect(recordResult(p, 1, 1, true).coins).toBe(0); // replay: no second reward
    for (let race = 2; race <= 4; race++) recordResult(p, 1, race, true);
    expect(p.tier).toBe(2);
    expect(p.race).toBe(1);
    for (let t = 2; t <= 5; t++) for (let race = 1; race <= 4; race++) recordResult(p, t, race, true);
    expect(ladderComplete(p)).toBe(true);
    expect(p.won).toHaveLength(20);
  });

  it('hidden assist only in tiers 1-2; biorhythm stays within 1%', () => {
    expect(behindAssist(1, 11)).toBe(-0.02);
    expect(behindAssist(2, 9)).toBe(0);
    expect(behindAssist(3, 30)).toBe(0);
    for (let t = 0; t < 200; t += 7) {
      const g = biorhythm(0.9, t);
      expect(Math.abs(g / 0.9 - 1)).toBeLessThanOrEqual(0.01 + 1e-12);
    }
  });
});

describe('unlocks', () => {
  const view = (medals: Record<string, Medal>, extra: Partial<ProgressView> = {}): ProgressView => ({
    medals,
    tutorialDone: false,
    challenge: { tier: 1, won: [] },
    ...extra,
  });
  it('stage chain, medal points', () => {
    expect(stageUnlockedById('forest-01', view({}))).toBe(true);
    expect(stageUnlockedById('forest-02', view({}))).toBe(false);
    expect(stageUnlockedById('forest-02', view({}, { tutorialDone: true }))).toBe(true);
    expect(stageUnlockedById('forest-02', view({ 'forest-01': 'bronze' }))).toBe(true);
    const m: Record<string, Medal> = { 'forest-01': 'silver', 'forest-02': 'silver', 'forest-03': 'silver', 'forest-04': 'bronze' };
    expect(medalPoints(m)).toBe(7);
    expect(stageUnlockedById('desert-01', view(m))).toBe(false);
    expect(unlockText(getStage('desert-01'), view(m))).toBe('1 more medal or every Forest race to unlock');
    m['forest-04'] = 'silver';
    expect(stageUnlockedById('desert-01', view(m))).toBe(true);
    expect(medalPoints({ 'daily-20261213': 'author' })).toBe(0);
  });

  it('cars are bought: prices rise through the garage, the first one is free', () => {
    const allGold: Record<string, Medal> = {};
    for (const s of STAGES) allGold[s.def.id] = 'gold';
    const won = Array.from({ length: 20 }, (_v, i) => `c${Math.floor(i / 4) + 1}-${(i % 4) + 1}`);
    const p = view(allGold, { challenge: { tier: 6, won } });
    expect(goldCount(p)).toBe(STAGES.length + 20);
    const prices = CAR_IDS.map(carPrice);
    expect(prices[0]).toBe(0);
    for (let i = 1; i < prices.length; i++) expect(prices[i]!).toBeGreaterThan(prices[i - 1]!);
    expect(newlyAffordable(['comet'], 700, 1700)).toEqual(['vagn', 'lucciola']);
    expect(newlyAffordable(['comet', 'vagn'], 800, 1700)).toEqual(['lucciola']);
  });

  it('a finished race opens the next one, medal or not', () => {
    expect(raceDone('forest-01', view({}))).toBe(false);
    const slow = view({}, { bestMs: { 'forest-01': 400_000 } });
    expect(raceDone('forest-01', slow)).toBe(true);
    expect(stageUnlockedById('forest-05', slow)).toBe(true);
    expect(stageUnlockedById('forest-03', slow)).toBe(false);
  });

  it('driving race after race leads through every map of every land, without a single medal', () => {
    const bestMs: Record<string, number> = {};
    const p = view({}, { bestMs });
    let id = nextRace(p, '');
    const order: string[] = [];
    for (let k = 0; k < CAREER_IDS.length; k++) {
      expect(stageUnlockedById(id, p), id).toBe(true);
      order.push(id);
      bestMs[id] = 999_000;
      id = nextRace(p, id);
    }
    expect(order).toEqual([...CAREER_IDS]);
    expect(careerDone(p)).toBe(CAREER_IDS.length);
    // All finished: round again, one by one
    expect(nextRace(p, 'forest-01')).toBe('forest-05');
    expect(nextRace(p, CAREER_IDS[CAREER_IDS.length - 1]!)).toBe('forest-01');
  });

  it('the next race is the first one left: from here on, then the ones skipped earlier', () => {
    const p = view({ 'forest-01': 'gold', 'forest-02': 'bronze' });
    expect(nextRace(p, 'forest-01')).toBe('forest-05');
    expect(nextRace(p, 'forest-02')).toBe('forest-03');
    // Not finished yet (left halfway): that same race
    expect(nextRace(p, 'forest-05')).toBe('forest-05');
    // The way on is locked: back to the one skipped
    expect(nextRace(view({ 'forest-01': 'bronze', 'forest-02': 'bronze', 'forest-03': 'bronze', 'forest-04': 'bronze', 'forest-06': 'bronze' }), 'forest-04')).toBe('forest-05');
    expect(nextRace(p, 'loop-mesa')).toBe('forest-05');
    expect(LOOP_IDS.length).toBeGreaterThanOrEqual(4);
  });

  it('a race that was finished stays open, and its land with it, whatever leads there now', () => {
    const p = view({}, { bestMs: { 'forest-04': 90_000, 'snow-05': 99_000 } });
    expect(stageUnlockedById('forest-04', p)).toBe(true);
    expect(stageUnlockedById('snow-05', p)).toBe(true);
    expect(stageUnlockedById('snow-01', p)).toBe(true);
    expect(stageUnlockedById('desert-01', p)).toBe(false);
  });

  it('every medal has a next one up to the crown', () => {
    expect(['none', 'bronze', 'silver', 'gold', 'author'].map((m) => nextMedal(m as Medal))).toEqual(['bronze', 'silver', 'gold', 'author', null]);
  });
});

describe('ad policy', () => {
  it('no midgame in the first 2 minutes, then 3 minutes apart', () => {
    const c = newAdClock(1000);
    expect(canShowMidgame(c, 1000 + 119)).toBe(false);
    expect(canShowMidgame(c, 1000 + 120)).toBe(true);
    noteMidgame(c, 1130);
    expect(canShowMidgame(c, 1130 + 179)).toBe(false);
    expect(canShowMidgame(c, 1130 + 180)).toBe(true);
  });
});

describe('SaveData v2', () => {
  /** A save written by phase 5 (v1 shape, no v2 fields). */
  function v1Save(): Record<string, unknown> {
    const s = defaultSave() as unknown as Record<string, unknown>;
    const out: Record<string, unknown> = { ...s, v: 1, coins: 1234, ownedCars: ['comet', 'lucciola'], medals: { 'forest-01': 'gold' }, bestMs: { 'forest-01': 36_000 }, ghosts: { 'forest-01': 'AAAA' }, tutorialDone: true };
    for (const k of ['selectedCar', 'lastStage', 'lapBestMs', 'dailyRally', 'hints']) delete out[k];
    out.challenge = { tier: 2, race: 3, losses: { 'c2-3': 1 } };
    return out;
  }

  it('migrates v1 to v2 keeping every v1 field', () => {
    const json = JSON.stringify(v1Save());
    const m = parseSave(json);
    expect(m.v).toBe(SAVE_VERSION);
    expect(m.v).toBe(2);
    expect(m.coins).toBe(1234);
    expect(m.ownedCars).toEqual(['comet', 'lucciola']);
    expect(m.medals).toEqual({ 'forest-01': 'gold' });
    expect(m.bestMs['forest-01']).toBe(36_000);
    expect(m.ghosts['forest-01']).toBe('AAAA');
    expect(m.tutorialDone).toBe(true);
    expect(m.challenge).toEqual({ tier: 2, race: 3, losses: { 'c2-3': 1 }, won: [] });
    expect(m.selectedCar).toBe('comet');
    expect(m.lastStage).toBe('');
    expect(m.dailyRally).toBeNull();
    expect(m.hints).toEqual([]);
  });

  it('survives a reload (serialize -> parse is lossless)', () => {
    const s = defaultSave();
    s.coins = 777;
    s.selectedCar = 'comet';
    s.lastStage = 'forest-02';
    s.lapBestMs['loop-quarry'] = 41_000;
    s.hints.push('medalGrid');
    s.challenge.won.push('c1-1');
    s.dailyRally = newRally('2026-12-14', 'comet');
    s.dailyRally.damage.parts.doorL = { health: 0, state: 'detached' };
    s.dailyRally.stage = 1;
    s.dailyRally.totalMs = 60_000;
    s.dailyRally.splitsMs = [60_000];
    expect(parseSave(serializeSave(s))).toEqual(s);
  });

  it('validates v2 fields against garbage', () => {
    const bad = {
      ...defaultSave(),
      selectedCar: 'kaze', // not owned
      lastStage: 42,
      lapBestMs: { a: -1, b: 'x', c: 40_000 },
      dailyRally: { day: 'yesterday', stage: 9 },
      hints: [1, 'ok', null],
      challenge: { tier: 99, race: -4, losses: { x: 1.5 }, won: ['c1-1', 'evil', 3] },
    };
    const m = migrate(JSON.parse(JSON.stringify(bad)) as unknown);
    expect(m.selectedCar).toBe('comet');
    expect(m.lastStage).toBe('');
    expect(m.lapBestMs).toEqual({ c: 40_000 });
    expect(m.dailyRally).toBeNull();
    expect(m.hints).toEqual(['ok']);
    expect(m.challenge).toEqual({ tier: 6, race: 1, losses: {}, won: ['c1-1'] });
    const r = migrate({ dailyRally: { day: '2026-12-14', stage: 7, carId: 'tank', totalMs: -5, damage: { parts: { hood: { health: 900, state: 'gone' } }, engine: 'x' } } });
    expect(r.dailyRally?.stage).toBe(3);
    expect(r.dailyRally?.carId).toBe('comet');
    expect(r.dailyRally?.totalMs).toBe(0);
    expect(r.dailyRally?.damage.parts.hood).toEqual({ health: 100, state: 'ok' });
    expect(r.dailyRally?.damage.engine).toBe(100);
  });

  it('a newer version is still validated, not discarded', () => {
    const future = { ...v1Save(), v: 3, coins: 50, somethingNew: { a: 1 } };
    const m = migrate(future);
    expect(m.v).toBe(2);
    expect(m.coins).toBe(50);
  });
});


describe('results', () => {
  it('career: PB, medal, coins only for improved medals, place bonus, cars become affordable', () => {
    const s = defaultSave();
    const def = getStage('forest-02').def;
    const r1 = applyStageResult(s, def, def.medalTimesMs.silver - 1, []);
    expect(r1.medal).toBe('silver');
    expect(r1.improved).toBe(true);
    expect(r1.coins).toBe(50 + 50 + CONFIG.economy.firstFinishCoins);
    const r2 = applyStageResult(s, def, def.medalTimesMs.silver + 100, []); // slower: no PB, no bonus
    expect(r2.improved).toBe(false);
    expect(r2.coins).toBe(50);
    expect(s.medals['forest-02']).toBe('silver');
    const r3 = applyStageResult(s, def, def.medalTimesMs.gold - 1, []);
    expect(r3.coins).toBe(50 + 50); // gold bonus 100 minus the silver bonus already paid
    expect(doubleCoins(s, r3)).toBe(100);
    expect(s.coins).toBe(100 + CONFIG.economy.firstFinishCoins + 50 + 100 + 100);
    // Podium in Career pays on top; a car that just became affordable is announced, not given.
    s.coins = carPrice('vagn') - 100;
    const r4 = applyStageResult(s, def, def.medalTimesMs.gold + 5000, [], 1);
    expect(r4.coins).toBe(50 + (CONFIG.economy.placeCoins[0] ?? 0));
    expect(r4.newCars).toEqual(['vagn']);
    expect(s.ownedCars).toEqual(['comet']);
  });

  it('the first new car comes after 2-4 races', () => {
    const races = ['forest-01', 'forest-02', 'desert-01', 'forest-03'];
    const need = (medal: 'bronze' | 'silver' | 'gold', place: number, achievements: number): number => {
      const s = defaultSave();
      s.coins += achievements;
      for (let k = 0; k < races.length; k++) {
        const def = getStage(races[k] ?? '').def;
        applyStageResult(s, def, def.medalTimesMs[medal] - 1, [], place);
        if (k === 1) s.coins -= nitroPrice(s.coins); // the forced nitro stop
        if (s.coins >= carPrice('vagn')) return k + 1;
      }
      return 99;
    };
    // Achievement coins of the very first races = one finish + Pinewood, + silver, + gold.
    expect(need('bronze', 6, 100)).toBeLessThanOrEqual(4);
    expect(need('silver', 2, 175)).toBe(3);
    expect(need('gold', 1, 325)).toBe(2);
  });

  it('nitro: locked on a new save, always affordable, kept in the save', () => {
    const s = defaultSave();
    expect(s.nitro).toBe(false);
    expect(nitroPrice(40)).toBe(40);
    expect(nitroPrice(5000)).toBe(CONFIG.nitro.price);
    s.nitro = true;
    s.races = 7;
    const back = parseSave(serializeSave(s));
    expect(back.nitro).toBe(true);
    expect(back.races).toBe(7);
    expect(parseSave(JSON.stringify({ v: 2, bestMs: { 'forest-01': 40000, 'forest-02': 60000 } })).races).toBe(2);
  });

  it('loops keep the best lap', () => {
    const s = defaultSave();
    const def = getStage('loop-quarry').def;
    const r = applyStageResult(s, def, 100_000, [34_000, 33_000, 33_000]);
    expect(r.bestLapMs).toBe(33_000);
    expect(r.lapImproved).toBe(true);
    expect(s.lapBestMs['loop-quarry']).toBe(33_000);
    expect(applyStageResult(s, def, 99_000, [33_500, 33_100, 32_400]).lapImproved).toBe(true);
    expect(s.lapBestMs['loop-quarry']).toBe(32_400);
  });

  it('daily record pays once per day; rally pays when complete', () => {
    const s = defaultSave();
    const def = dailyRecordParams('2026-12-14').def;
    expect(applyDailyRecord(s, def, 70_000).coins).toBeGreaterThan(0);
    expect(applyDailyRecord(s, def, 60_000).coins).toBe(0);
    expect(s.daily.bestMs[def.id]).toBe(60_000);
    s.dailyRally = newRally('2026-12-14', 'comet');
    const d0 = dailyParamsFor(dailyRallyId('2026-12-14', 0))!.def;
    let r = applyDailyRallyStage(s, d0, 50_000, pristineDamage());
    expect(r.rallyDone).toBe(false);
    r = applyDailyRallyStage(s, d0, 50_000, pristineDamage());
    r = applyDailyRallyStage(s, d0, 50_000, pristineDamage());
    expect(r.rallyDone).toBe(true);
    expect(r.rallyTotalMs).toBe(150_000);
    expect(r.coins).toBe(CONFIG.economy.dailyRallyCoins);
  });

  it('challenge wins advance the ladder and grant tier rewards', () => {
    const s = defaultSave();
    for (let race = 1; race <= 3; race++) applyChallenge(s, 1, race, true);
    const r = applyChallenge(s, 1, 4, true);
    expect(r.tierCompleted).toBe(1);
    expect(r.rewardItem).toBe('rim-fan');
    expect(s.shop.owned).toContain('rim-fan');
    expect(s.challenge.tier).toBe(2);
    expect(applyChallenge(s, 2, 1, false).coins).toBe(0);
    expect(s.challenge.losses['c2-1']).toBe(1);
  });
});
