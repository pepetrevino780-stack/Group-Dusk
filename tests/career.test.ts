// Career: the three difficulties, wins and what they earn, liveries by luck, the secret car, and that nothing is lost.
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { LIVERY_ART, liveryArt, poolOf } from '../src/car/liveries';
import { defFor, getCarDef, mulFor } from '../src/car/carDefs';
import { defaultSetup } from '../src/car/setup';
import { upgradeMultipliers } from '../src/car/upgrades';
import { defaultSave, parseSave, type SaveData } from '../src/core/save';
import { evaluateAchievements } from '../src/game/achievements';
import { LEGEND_REWARD, addWin, careerTotals, cleanCareer, hasWon, highestWin, landHardId, landStatus, liveryRewardId, newCareer, nextMilestone, winCount } from '../src/game/career';
import { careerPace, carLevels, overall, tuneField, tuneOf, PROFILE_IDS } from '../src/game/difficulty';
import { addGrudges, buildField } from '../src/game/field';
import { nextRace } from '../src/game/progression';
import { applyCareerWin, applyStageResult, doubleCoins, progressView, settleRewards } from '../src/game/results';
import { CATALOGUE, buyWithCoins, featuredItems, isOwned, itemFor, lookWith, sanitizeLook, shopItem } from '../src/game/shop';
import { BIOMES, CAREER_IDS, careerStages, getStage } from '../src/stage/stages';
import { ALL_CARS, CAR_IDS, DIFFICULTIES, SECRET_CAR, type CarId, type CarSetup, type Difficulty } from '../src/types';

const mine = (carId: CarId, l: number): CarSetup => ({ ...defaultSetup(carId), upgrades: { engine: l, turbo: l, suspension: l, tyres: l, brakes: l, chassis: l } });
const grid = (me: CarSetup, d: Difficulty, id = 'forest-02', n = 5) => {
  const o = { key: id, pace: careerPace(d, 1, id), tyre: 'gravel' as const };
  return tuneField(addGrudges(buildField({ ...o, count: n }), ['roxy', 'silas', 'juno'], { roxy: 0, silas: 0, wren: 0, juno: 0, greta: 0 }, o), me, d, id);
};
const worth = (s: CarSetup): number => (s.like?.tune ? overall(s.like.level, s.like.tune) : NaN);
/** A finished Career race. */
const race = (s: SaveData, id: string, d: Difficulty, place = 1, rnd = Math.random) => {
  const r = applyStageResult(s, getStage(id).def, 200_000, [], place);
  applyCareerWin(s, r, id, d, place, 1);
  return { r, got: settleRewards(s, r, rnd) };
};
/** Through JSON and back, as after a restart. */
const reload = (s: SaveData): SaveData => parseSave(JSON.stringify(s));

describe('difficulty', () => {
  const cars: Array<[CarId, number]> = [['comet', 0], ['mule', 2], ['kaze', 5], [SECRET_CAR, 3]];
  it.each(cars)('builds every rival from a %s with level %i parts, inside the range of each difficulty', (car, l) => {
    const me = mine(car, l);
    const range = { easy: [0.95, 0.98], normal: [0.97, 1.03], hard: [1.05, 1.1] } as const;
    for (const d of DIFFICULTIES) for (const id of ['forest-02', 'desert-05', 'snow-03']) for (const f of grid(me, d, id)) {
      expect(f.setup.like?.carId).toBe(car);
      expect(f.setup.like?.upgrades).toEqual(me.upgrades);
      expect(worth(f.setup)).toBeGreaterThanOrEqual(range[d][0] - 1e-6);
      expect(worth(f.setup)).toBeLessThanOrEqual(range[d][1] + 1e-6);
      expect(defFor(f.setup).cfg.engineForce).toBe(CONFIG.cars[car].engineForce);
    }
  });
  it('mixes on Normal: some better, some worse, each with a strong side', () => {
    const f = grid(mine('comet', 1), 'normal');
    const w = f.map((x) => worth(x.setup));
    expect(w.some((x) => x > 1.001)).toBe(true);
    expect(w.some((x) => x < 0.999)).toBe(true);
    expect(new Set(f.map((x) => x.profile)).size).toBeGreaterThanOrEqual(4);
    for (const x of f) for (const v of Object.values(x.setup.like?.tune ?? {})) expect(Math.abs((v as number) * (x.setup.like?.level ?? 1) - 1)).toBeLessThan(0.075);
  });
  it('profiles move a car sideways, never up', () => {
    for (const p of PROFILE_IDS) for (const l of [0.95, 1, 1.1]) expect(overall(l, tuneOf(p, 1, l))).toBeCloseTo(l, 9);
  });
  it('is stronger from level to level, for any size of grid', () => {
    for (let n = 1; n <= 7; n++) {
      const m = (d: Difficulty): number => carLevels(d, n).reduce((a, b) => a + b, 0) / n;
      expect(carLevels('hard', n)).toHaveLength(n);
      expect(m('easy')).toBeLessThan(m('normal'));
      expect(m('normal')).toBeLessThan(m('hard'));
    }
    for (const id of CAREER_IDS) {
      const t = getStage(id).def.tier;
      expect(careerPace('easy', t, id)[1]).toBeLessThan(careerPace('normal', t, id)[1] + 0.06);
    }
  });
  it('leaves the player alone and is the same on every attempt', () => {
    const me = mine('ferro', 2);
    const before = JSON.stringify(me);
    const a = grid(me, 'hard').map((f) => f.setup.like);
    expect(JSON.stringify(me)).toBe(before);
    expect(mulFor(me)).toEqual(upgradeMultipliers(me.upgrades, me.chassisChoice));
    expect(grid(me, 'hard').map((f) => f.setup.like)).toEqual(a);
  });
});

describe('wins', () => {
  it('counts only first place, keeps every difficulty and never loses the hardest', () => {
    const c = newCareer();
    expect(addWin(c, 'forest-02', 'hard')).toBe(true);
    expect(addWin(c, 'forest-02', 'easy')).toBe(true);
    expect(addWin(c, 'forest-02', 'easy')).toBe(false);
    expect(highestWin(c, 'forest-02')).toBe('hard');
    expect(hasWon(c, 'forest-02', 'normal')).toBe(false);
    const s = defaultSave();
    race(s, 'forest-02', 'normal', 2);
    expect(highestWin(s.career, 'forest-02')).toBeNull();
    race(s, 'forest-02', 'normal', 1);
    race(s, 'forest-02', 'easy', 1);
    expect(highestWin(reload(s).career, 'forest-02')).toBe('normal');
  });
  it('sends you on to what is not won yet once everything is finished', () => {
    const s = defaultSave();
    for (const id of CAREER_IDS) s.bestMs[id] = 90_000;
    for (const id of CAREER_IDS.slice(0, 4)) addWin(s.career, id, 'hard');
    expect(nextRace(progressView(s), CAREER_IDS[0] ?? '', (id) => hasWon(s.career, id, 'hard'))).toBe(CAREER_IDS[4]);
    expect(nextRace(progressView(s), CAREER_IDS[7] ?? '', (id) => hasWon(s.career, id, 'hard'))).toBe(CAREER_IDS[8]);
  });
});

describe('Hard rewards', () => {
  it('pays once per race, whatever happens after', () => {
    const s = defaultSave();
    const a = race(s, 'forest-02', 'hard');
    expect(a.got.map((g) => g.id)).toEqual(['hard:forest-02']);
    expect(a.got[0]?.coins).toBe(CONFIG.career.hardWinCoins[0]);
    const coins = s.coins;
    const b = race(s, 'forest-02', 'hard');
    expect(b.got).toEqual([]);
    expect(s.coins - coins).toBe(b.r.coins);
    const s2 = reload(s);
    const had = s2.coins;
    expect(settleRewards(s2)).toEqual([]);
    expect(s2.coins).toBe(had);
  });
  it('is not doubled by the rewarded ad', () => {
    const s = defaultSave();
    const { r } = race(s, 'forest-02', 'hard');
    const before = s.coins;
    expect(doubleCoins(s, r)).toBe(r.coins);
    expect(s.coins - before).toBe(r.coins);
    expect(r.coinLines.some((l) => l.label.includes('HARD'))).toBe(false);
  });
  it('gives nothing for Easy, Normal or a second place', () => {
    const s = defaultSave();
    expect([race(s, 'forest-02', 'easy').got, race(s, 'forest-02', 'normal').got, race(s, 'forest-02', 'hard', 2).got]).toEqual([[], [], []]);
  });
  it('hands over the milestones, each once', () => {
    const s = defaultSave();
    const got: string[] = [];
    for (const id of CAREER_IDS) got.push(...race(s, id, 'hard').got.map((g) => g.id));
    expect(new Set(got).size).toBe(got.length);
    for (const m of CONFIG.career.milestones) {
      const due = m.wins <= CAREER_IDS.length;
      expect(got.includes(`milestone:${m.wins}`)).toBe(due);
      if (m.item && due) expect(isOwned(s.shop, m.item)).toBe(true);
    }
    expect(nextMilestone(s.career)).toBeNull();
  });
});

describe('land liveries', () => {
  const land = 'forest' as const;
  const ids = careerStages(land).map((p) => p.def.id);
  it('gives one design of that land when its last race is finished, and keeps it', () => {
    const s = defaultSave();
    for (const id of ids.slice(0, -1)) expect(race(s, id, 'easy', 4).got).toEqual([]);
    expect(landStatus(land, s.career, progressView(s)).complete).toBe(false);
    const { got } = race(s, ids[ids.length - 1] ?? '', 'easy', 4);
    expect(got.map((g) => g.id)).toEqual([liveryRewardId(land)]);
    const item = got[0]?.item ?? '';
    expect(liveryArt(item)?.pool).toBe(land);
    expect(isOwned(s.shop, item)).toBe(true);
    expect(s.career.unseen).toContain(liveryRewardId(land));
    const s2 = reload(s);
    expect(s2.career.liveries[liveryRewardId(land)]).toBe(item);
    expect(race(s2, ids[0] ?? '', 'hard').got.some((g) => g.kind === 'livery')).toBe(false);
    expect(s2.career.liveries[liveryRewardId(land)]).toBe(item);
    expect(s2.shop.owned.filter((x) => liveryArt(x))).toHaveLength(1);
  });
  it('is luck: every design can come up, for each player on his own', () => {
    const seen = new Set<string>();
    poolOf(land).forEach((_l, k) => {
      const s = defaultSave();
      for (const id of ids) s.bestMs[id] = 90_000;
      settleRewards(s, null, () => (k + 0.5) / poolOf(land).length);
      seen.add(s.career.liveries[liveryRewardId(land)] ?? '');
    });
    expect(seen.size).toBe(poolOf(land).length);
  });
  it('gives a second, different one for the land on Hard, and coins when none is left', () => {
    const s = defaultSave();
    for (const id of ids) race(s, id, 'hard', 1, () => 0);
    const [a, b] = [s.career.liveries[liveryRewardId(land)], s.career.liveries[landHardId(land)]];
    expect(a && b && a !== b).toBe(true);
    const full = defaultSave();
    full.shop.owned.push(...poolOf(land).map((l) => l.id));
    const coins = full.coins;
    for (const id of ids) full.bestMs[id] = 90_000;
    const [g] = settleRewards(full);
    expect(g?.item).toBeUndefined();
    expect(full.coins - coins).toBe(CONFIG.career.liveryInstead);
    expect(settleRewards(full)).toEqual([]);
  });
  it('reaches players who finished the land before there were liveries', () => {
    const old = parseSave(JSON.stringify({ v: 2, layoutV: 4, coins: 500, medals: { 'forest-01': 'gold' }, bestMs: Object.fromEntries(ids.map((id) => [id, 80_000])) }));
    expect(old.career.claimed).toEqual([]);
    expect(settleRewards(old).map((g) => g.id)).toEqual([liveryRewardId(land)]);
    expect(old.coins).toBe(500);
    expect(old.medals['forest-01']).toBe('gold');
  });
  it('has at least five designs per land, all drawable on every car, none for sale', () => {
    for (const b of BIOMES) expect(poolOf(b).length).toBeGreaterThanOrEqual(5);
    const hex = /^#[0-9a-f]{6}$/;
    for (const l of LIVERY_ART) {
      const it = shopItem(l.id);
      expect(it?.earnedBy && it.priceCoins === 0).toBe(true);
      expect(l.base).toMatch(hex);
      expect(l.second).toMatch(hex);
      for (const c of [l.base, l.second]) expect(itemFor('paint', c)?.priceCoins ?? 0).toBe(0);
      const s = defaultSave();
      expect(buyWithCoins(s.shop, 1e6, l.id, '2026-12-27').ok).toBe(false);
      s.shop.owned.push(l.id);
      const look = lookWith(s.setups.comet.look, it ?? CATALOGUE[0]!);
      expect(sanitizeLook(look, s.shop, s.setups.comet.look)).toEqual(look);
    }
    for (let d = 1; d < 29; d++) for (const it of featuredItems(`2026-02-${String(d).padStart(2, '0')}`)) expect(it.earnedBy).toBeUndefined();
  });
});

describe('the secret car', () => {
  it('comes only with a win on Hard in every race, and stays', () => {
    const s = defaultSave();
    const last = CAREER_IDS[CAREER_IDS.length - 1] ?? '';
    for (const id of CAREER_IDS.slice(0, -1)) race(s, id, 'hard');
    race(s, last, 'normal');
    race(s, last, 'hard', 2);
    expect(s.ownedCars).not.toContain(SECRET_CAR);
    const { got } = race(s, last, 'hard');
    expect(got.map((g) => g.id)).toContain(LEGEND_REWARD);
    expect(s.ownedCars.filter((c) => c === SECRET_CAR)).toHaveLength(1);
    const ach = evaluateAchievements({ event: 'finish', save: s, finish: null }).find((a) => a.id === 'legend');
    expect(ach?.name).toBe('Legend of the Rally');
    s.selectedCar = SECRET_CAR;
    s.setups[SECRET_CAR].look.primary = '#1f3a6b';
    const s2 = reload(s);
    expect(s2.ownedCars).toContain(SECRET_CAR);
    expect(s2.selectedCar).toBe(SECRET_CAR);
    expect(s2.setups[SECRET_CAR].look.primary).toBe('#1f3a6b');
    expect(careerTotals(s2, progressView(s2))).toMatchObject({ legend: true, overall: 1, hard: 1, victories: CAREER_IDS.length });
    expect(settleRewards(s2)).toEqual([]);
  });
  it('cannot be had by writing it into the list of cars, and is not for sale', () => {
    const cheat = parseSave(JSON.stringify({ v: 2, ownedCars: ['comet', SECRET_CAR], selectedCar: SECRET_CAR }));
    expect(cheat.ownedCars).toEqual(['comet']);
    expect(cheat.selectedCar).toBe('comet');
    expect(CAR_IDS).not.toContain(SECRET_CAR);
    for (const id of CAREER_IDS) for (const f of grid(mine('comet', 0), 'normal', id)) expect(f.setup.carId).not.toBe(SECRET_CAR);
  });
  it('is among the best without leaving the others behind', () => {
    const c = CONFIG.cars[SECRET_CAR];
    const all = CAR_IDS.map((id) => CONFIG.cars[id]);
    expect(c.engineForce / c.massKg).toBeGreaterThan(Math.max(...all.map((x) => x.engineForce / x.massKg)) * 0.9);
    expect(c.vmax).toBeLessThanOrEqual(Math.max(...all.map((x) => x.vmax)) * 1.03);
    expect(c.baseGrip).toBeLessThanOrEqual(Math.max(...all.map((x) => x.baseGrip)) * 1.06);
    expect(ALL_CARS).toContain(getCarDef(SECRET_CAR).id);
  });
});

describe('saves', () => {
  it('survive rubbish', () => {
    expect(cleanCareer(null)).toEqual(newCareer());
    const c = cleanCareer({ difficulty: 'extreme', wins: { 'forest-01': ['hard', 'x', 3], nowhere: ['easy'] }, claimed: ['hard:forest-01', 'hard:forest-01', 7], liveries: { 'livery:forest': 'nothing', x: 'y' }, unseen: ['never-claimed'] });
    expect(c).toEqual({ difficulty: 'normal', wins: { 'forest-01': ['hard'] }, claimed: ['hard:forest-01'], liveries: {}, unseen: [] });
    expect(winCount(c, 'hard')).toBe(1);
  });
  it('remember the chosen difficulty', () => {
    const s = defaultSave();
    s.career.difficulty = 'hard';
    expect(reload(s).career.difficulty).toBe('hard');
  });
});
