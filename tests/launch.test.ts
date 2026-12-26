// Phase 8 pure modules: run statistics, sponsor contracts, achievements, replay planning (13.8).
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { RunTracker, newRunStats, type RunStats, type RunTick } from '../src/game/runStats';
import { SPONSORS, contractBonus, contractMet, contractText, pickContracts, type Contract } from '../src/game/contracts';
import { applyContracts, applyRunBonuses, applyStageResult, stageFinishReward } from '../src/game/results';
import { defaultSave } from '../src/core/save';
import { CAREER_IDS, getStage } from '../src/stage/stages';
import { ACHIEVEMENTS, evaluateAchievements, unlockedCount, type FinishInfo } from '../src/game/achievements';
import { CAR_IDS } from '../src/types';
import { advanceReplay, pickSpot, tracksideFov, tracksideSpots, type RoadSamples } from '../src/game/replayPlan';

function tick(over: Partial<RunTick> = {}): RunTick {
  return { running: true, speedMs: 0, airTimeOnLand: 0, hitN: 0, respawned: false, autoRight: false, handbrake: false, ...over };
}

describe('RunTracker', () => {
  it('counts big jumps, top speed, handbrake pulls, damaging hits and respawns', () => {
    const t = new RunTracker();
    t.tick(tick({ speedMs: 30 }));
    t.tick(tick({ speedMs: 20, airTimeOnLand: CONFIG.contracts.jumpAirS - 0.01 }));
    t.tick(tick({ airTimeOnLand: CONFIG.contracts.jumpAirS }));
    t.tick(tick({ airTimeOnLand: 1.4 }));
    t.tick(tick({ handbrake: true }));
    t.tick(tick({ handbrake: true })); // held: same pull
    t.tick(tick({ handbrake: false }));
    t.tick(tick({ handbrake: true }));
    t.tick(tick({ hitN: CONFIG.damage.damageThresholdN - 1 }));
    t.tick(tick({ hitN: CONFIG.damage.damageThresholdN + 1 }));
    t.tick(tick({ respawned: true, autoRight: true }));
    t.tick(tick({ respawned: true }));
    t.tick(tick({ running: false, speedMs: 99 })); // countdown / not running: no top speed
    const s = t.stats;
    expect(s.topSpeedKmh).toBeCloseTo(108 * CONFIG.hud.speedShown, 5);
    expect(s.bigJumps).toBe(2);
    expect(s.longestAirS).toBe(1.4);
    expect(s.handbrakeUses).toBe(2);
    expect(s.damagingHits).toBe(1);
    expect(s.maxHitN).toBe(CONFIG.damage.damageThresholdN + 1);
    expect([s.respawns, s.autoRights]).toEqual([2, 1]);
    t.setParts('hanging', ['hanging', 'detached', 'ok', 'ok', 'detached']);
    expect([t.stats.hood, t.stats.partsDetached, t.stats.partsDamaged]).toEqual(['hanging', 2, 3]);
    const snap = t.snapshot();
    t.reset();
    expect(t.stats).toEqual(newRunStats());
    expect(snap.bigJumps).toBe(2); // the snapshot is a copy
  });
});

describe('sponsor contracts', () => {
  const stage = { id: 'forest-03', tier: 1 as const, jumpSpots: 3 };

  it('picks 1–2 different contracts, deterministic per roll, invented sponsors only', () => {
    const counts = new Set<number>();
    for (let roll = 0; roll < 200; roll++) {
      const a = pickContracts(stage, roll);
      expect(pickContracts(stage, roll)).toEqual(a);
      expect(a.length === 1 || a.length === 2).toBe(true);
      counts.add(a.length);
      expect(new Set(a.map((c) => c.kind)).size).toBe(a.length);
      for (const c of a) {
        expect(SPONSORS).toContain(c.sponsor);
        expect(contractText(c).length).toBeGreaterThan(5);
      }
    }
    expect([...counts].sort()).toEqual([1, 2]);
  });

  it('offers a jump contract only where the stage has enough jump lips; top speed by tier', () => {
    const kinds = (jumpSpots: number, tier: 1 | 2 | 3): Contract[] => {
      const out: Contract[] = [];
      for (let roll = 0; roll < 300; roll++) out.push(...pickContracts({ id: 'x', tier, jumpSpots }, roll));
      return out;
    };
    expect(kinds(2, 1).some((c) => c.kind === 'jumps')).toBe(false);
    const withJumps = kinds(3, 2);
    expect(withJumps.some((c) => c.kind === 'jumps' && c.target === CONFIG.contracts.jumpsTarget)).toBe(true);
    expect(withJumps.filter((c) => c.kind === 'topSpeed').every((c) => c.target === CONFIG.contracts.topSpeedKmh[1])).toBe(true);
  });

  it('judges each kind from the run', () => {
    const run: RunStats = { ...newRunStats(), topSpeedKmh: 130, bigJumps: 3 };
    const c = (kind: Contract['kind'], target = 0): Contract => ({ kind, sponsor: 'Duskvale Oil', target });
    expect(contractMet(c('hoodIntact'), run)).toBe(true);
    expect(contractMet(c('hoodIntact'), { ...run, hood: 'hanging' })).toBe(false);
    expect(contractMet(c('cleanRun'), run)).toBe(true);
    expect(contractMet(c('cleanRun'), { ...run, damagingHits: 1 })).toBe(false);
    expect(contractMet(c('jumps', 3), run)).toBe(true);
    expect(contractMet(c('jumps', 3), { ...run, bigJumps: 2 })).toBe(false);
    expect(contractMet(c('topSpeed', 125), run)).toBe(true);
    expect(contractMet(c('topSpeed', 140), run)).toBe(false);
    expect(contractMet(c('noRespawn'), run)).toBe(true);
    expect(contractMet(c('noRespawn'), { ...run, respawns: 1 })).toBe(false);
  });

  it('pays +50% of the finish coins per fulfilled contract, floored at half the finish reward', () => {
    expect(contractBonus(200, 50)).toBe(100);
    expect(contractBonus(0, 150)).toBe(75);
    const s = defaultSave();
    const def = getStage('forest-02').def;
    const r = applyStageResult(s, def, def.medalTimesMs.gold, []);
    const before = s.coins;
    const finishCoins = r.coins;
    const run: RunStats = { ...newRunStats(), topSpeedKmh: 200 };
    applyContracts(s, r, [
      { kind: 'noRespawn', sponsor: 'Pinecrest FM', target: 0 },
      { kind: 'cleanRun', sponsor: 'Embercola', target: 0 },
      { kind: 'jumps', sponsor: 'Sundrift Snacks', target: 3 },
    ], run, def);
    const each = Math.round(Math.max(finishCoins, stageFinishReward(def)) * CONFIG.contracts.bonusFrac);
    expect(r.contracts.map((c) => [c.met, c.coins])).toEqual([[true, each], [true, each], [false, 0]]);
    expect(s.coins - before).toBe(2 * each);
    expect(r.coins).toBe(finishCoins + 2 * each);
    expect(r.coinLines.filter((l) => l.label.startsWith('Contract')).length).toBe(2);
  });
});

describe('achievements', () => {
  const fin = (over: Partial<FinishInfo> = {}): FinishInfo => ({
    mode: 'career',
    stageId: 'forest-02',
    biome: 'forest',
    tier: 1,
    tutorial: false,
    testDrive: false,
    carId: 'comet',
    medal: 'bronze',
    restarts: 0,
    run: newRunStats(),
    result: null,
    ...over,
  });

  it('defines 30-50 achievements with unique ids and positive rewards', () => {
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(30);
    expect(ACHIEVEMENTS.length).toBeLessThanOrEqual(50);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    for (const a of ACHIEVEMENTS) expect(a.reward).toBeGreaterThan(0);
    expect(ACHIEVEMENTS.some((a) => a.hidden)).toBe(true);
    expect(ACHIEVEMENTS.filter((a) => a.rare).length).toBeGreaterThan(0);
    expect(ACHIEVEMENTS.filter((a) => a.rare).length).toBeLessThan(ACHIEVEMENTS.length / 4);
  });

  it('a fresh save unlocks nothing on the menu event', () => {
    const s = defaultSave();
    expect(evaluateAchievements({ event: 'menu', save: s, finish: null })).toEqual([]);
    expect(s.achievements).toEqual([]);
  });

  it('unlocks once and pays the reward once', () => {
    const s = defaultSave();
    const coins0 = s.coins;
    const got = evaluateAchievements({ event: 'finish', save: s, finish: fin() });
    expect(got.map((a) => a.id)).toContain('first_finish');
    const paid = got.reduce((n, a) => n + a.reward, 0);
    expect(s.coins).toBe(coins0 + paid);
    expect(evaluateAchievements({ event: 'finish', save: s, finish: fin() })).toEqual([]);
    expect(s.coins).toBe(coins0 + paid);
  });

  it('a test drive does not count as a stage finish', () => {
    const s = defaultSave();
    const ids = evaluateAchievements({ event: 'finish', save: s, finish: fin({ testDrive: true }) }).map((a) => a.id);
    expect(ids).toContain('test_drive');
    expect(ids).not.toContain('first_finish');
  });

  it('run-based and hidden achievements read the run stats', () => {
    const s = defaultSave();
    const run = { ...newRunStats(), longestAirS: 1.2, topSpeedKmh: CONFIG.achievements.tonKmh + 5, hood: 'detached' as const, autoRights: 1 };
    const ids = evaluateAchievements({ event: 'finish', save: s, finish: fin({ run }) }).map((a) => a.id);
    expect(ids).toEqual(expect.arrayContaining(['big_air', 'ton', 'bonnet', 'topsy']));
    expect(ids).not.toContain('vmax');
  });

  it('progress achievements follow the save (medals, cars, ladder)', () => {
    const s = defaultSave();
    for (const id of CAREER_IDS) s.medals[id] = 'gold';
    s.ownedCars = [...CAR_IDS];
    s.challenge.tier = 6;
    const got = evaluateAchievements({ event: 'menu', save: s, finish: null });
    const ids = got.map((a) => a.id);
    expect(ids).toEqual(expect.arrayContaining(['first_gold', 'career_all', 'career_gold', 'forest_gold', 'car_all', 'tier_5']));
    expect(ids).not.toContain('first_author');
    expect(got.some((a) => a.rare)).toBe(true);
    expect(unlockedCount(s)).toBe(got.length);
  });

  it('photo and replay unlock only on their events', () => {
    const s = defaultSave();
    expect(evaluateAchievements({ event: 'photo', save: s, finish: null }).map((a) => a.id)).toEqual(['photo']);
    expect(evaluateAchievements({ event: 'replay', save: s, finish: null }).map((a) => a.id)).toEqual(['replay']);
  });
});

describe('replay planning', () => {
  // A straight 600 m road along +X, 1.5 m samples, 8 m wide, gates at 0 and 300 m.
  const n = 401;
  const road: RoadSamples = {
    count: n,
    lengthM: 600,
    pos: new Float32Array(n * 3).map((_, k) => (k % 3 === 0 ? (k / 3) * 1.5 : 0)),
    right: new Float32Array(n * 3).map((_, k) => (k % 3 === 2 ? 1 : 0)),
    width: new Float32Array(n).fill(8),
    gates: [0, 200],
  };

  it('places trackside cameras beside the road, alternating sides, clear of gates', () => {
    const s = tracksideSpots(road);
    expect(s.length / 3).toBeGreaterThanOrEqual(4);
    for (let k = 0; k < s.length / 3; k++) {
      const z = s[k * 3 + 2] ?? 0;
      expect(Math.abs(z)).toBeCloseTo(4 + CONFIG.replay.tracksideSideM, 4);
      expect(Math.sign(z)).toBe(k % 2 === 0 ? 1 : -1);
      expect(s[k * 3 + 1]).toBeCloseTo(CONFIG.replay.tracksideHeightM, 4);
      for (const g of road.gates) expect(Math.abs((s[k * 3] ?? 0) - g * 1.5)).toBeGreaterThanOrEqual(CONFIG.replay.tracksideGateClearM - 1.5);
    }
  });

  it('cuts to the nearest camera with hysteresis', () => {
    const s = tracksideSpots(road);
    const x0 = s[0] ?? 0;
    const x1 = s[3] ?? 0;
    expect(pickSpot(s, x0, 0, 0, -1)).toBe(0);
    const mid = (x0 + x1) / 2;
    expect(pickSpot(s, mid + 1, 0, 0, 0)).toBe(0); // just past halfway: keep the current one
    expect(pickSpot(s, x1, 0, 0, 0)).toBe(1);
  });

  it('frames the car with a narrower lens when it is far away, and loops after the end hold', () => {
    expect(tracksideFov(80)).toBeLessThan(tracksideFov(10));
    expect(tracksideFov(1000)).toBe(CONFIG.replay.tracksideFov[0]);
    expect(tracksideFov(0.5)).toBe(CONFIG.replay.tracksideFov[1]);
    expect(advanceReplay(10, 0.5, 0.5, 60)).toBeCloseTo(10.25);
    expect(advanceReplay(60, 0.1, 1, 60)).toBeCloseTo(60.1);
    expect(advanceReplay(60 + CONFIG.replay.endHoldS, 0.1, 1, 60)).toBe(0);
  });
});

describe('racing bonuses', () => {
  it('pays for time in 1st (capped) and for a run without a crash', () => {
    const E = CONFIG.economy;
    const def = getStage('forest-02').def;
    const mul = E.tierMul[def.tier - 1] ?? 1;
    const go = (over: Partial<RunStats>): number => {
      const s = defaultSave();
      const r = applyStageResult(s, def, def.medalTimesMs.gold, [], 4);
      const before = s.coins;
      applyRunBonuses(s, r, { ...newRunStats(), ...over }, def);
      return s.coins - before;
    };
    expect(go({ leadS: 10 })).toBe((10 * E.leadCoinsPerS + E.cleanCoins) * mul);
    expect(go({ leadS: 500 })).toBe((E.leadCoinsMax + E.cleanCoins) * mul);
    expect(go({ leadS: 0, respawns: 1 })).toBe(0);
    expect(go({ leadS: 5, maxHitN: E.cleanMaxHitN + 1 })).toBe(5 * E.leadCoinsPerS * mul);
    expect(go({ maxHitN: E.cleanMaxHitN - 1 })).toBe(E.cleanCoins * mul); // rubbing is fine
  });
});
