// The main menu: a good place for the car on every Career map, and an honest "next reward".
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { defaultSave } from '../src/core/save';
import { addWin, landStatus, newCareer, nextReward, settleCareer, type CareerSave } from '../src/game/career';
import type { ProgressView } from '../src/game/progression';
import { progressView } from '../src/game/results';
import { SPOTS, spotOf } from '../src/home/spots';
import { BIOMES, CAREER_IDS, careerStages, getStage } from '../src/stage/stages';
import { generateStageGeometry } from '../src/stage/stagePhysics';
import { makeRoadHit } from '../src/stage/roadIndex';
import { terrainHeightAt } from '../src/stage/terrain';

const V = CONFIG.homeView;

describe('where the car stands in the menu', () => {
  it('is chosen for every Career map and no other', () => {
    expect(Object.keys(SPOTS).sort()).toEqual([...CAREER_IDS].sort());
  });

  for (const land of BIOMES) {
    it(`${land}: on open, nearly level road, with nothing between it and the camera`, () => {
      for (const { def } of careerStages(land)) {
        const g = generateStageGeometry(getStage(def.id));
        const d = g.data;
        const spot = spotOf(def.id);
        const i = Math.round((spot.s / d.lengthM) * (d.count - 1)) * 3;
        const at = (a: Float32Array, k: number): number => a[i + k] ?? 0;
        const l = Math.hypot(at(d.tan, 0), at(d.tan, 2)) || 1;
        const [tx, tz] = [at(d.tan, 0) / l, at(d.tan, 2) / l];
        const car = { x: at(d.pos, 0) - tz * spot.u, z: at(d.pos, 2) + tx * spot.u };
        const a = (spot.turn * Math.PI) / 180;
        // The way the camera looks at the car
        const [vx, vz] = [tx * Math.cos(a) - tz * Math.sin(a), tz * Math.cos(a) + tx * Math.sin(a)];
        const cam = { x: car.x - vx * V.distanceM, z: car.z - vz * V.distanceM };
        const hit = makeRoadHit();
        // All four wheels on the road
        for (const [f, r] of [[1.5, 1], [1.5, -1], [-1.5, 1], [-1.5, -1]] as const) {
          expect(g.index.nearest(car.x + vx * f - vz * r, car.z + vz * f + vx * r, 30, hit), def.id).toBe(true);
          expect(Math.abs(hit.lateral), `${def.id} wheel`).toBeLessThan(hit.width / 2);
        }
        expect(Math.abs(at(d.tan, 1)), `${def.id} slope`).toBeLessThan(0.1);
        for (const z of d.params.course?.marks.zones ?? []) if (z.kind !== 'village') expect(spot.s > z.from - 2 && spot.s < z.to + 2, `${def.id} in a ${z.kind}`).toBe(false);
        // The camera sees it: no bank, tree, rock or bale in the way
        const ground = at(d.pos, 1);
        for (let k = 0; k <= 1; k += 0.1) {
          const [x, z] = [cam.x + (car.x - cam.x) * k, cam.z + (car.z - cam.z) * k];
          expect(terrainHeightAt(g.terrain, x, z), `${def.id} land at ${k}`).toBeLessThan(ground + V.highM * (1 - k) + 0.5);
          for (let t = 0; t < g.trees.count; t++) expect(Math.hypot((g.trees.pos[t * 3] ?? 0) - x, (g.trees.pos[t * 3 + 2] ?? 0) - z), `${def.id} tree`).toBeGreaterThan(1.4);
          for (const b of [...g.bales, ...g.rocks]) expect(Math.hypot(b.x - x, b.z - z), `${def.id} block`).toBeGreaterThan(1.4);
        }
      }
    }, 60_000);
  }
});

describe('next reward', () => {
  const none: ProgressView = progressView(defaultSave());
  const done = (ids: readonly string[]): ProgressView => ({ ...none, bestMs: Object.fromEntries(ids.map((id) => [id, 60000])) });
  const forest = careerStages('forest').map((s) => s.def.id);

  it('starts with the first milestone and counts down', () => {
    const c = newCareer();
    const m = CONFIG.career.milestones[0];
    expect(nextReward(c, none, 'forest')).toMatchObject({ kind: 'milestone', left: m.wins, item: m.item });
    addWin(c, 'forest-01', 'hard');
    addWin(c, 'forest-05', 'hard');
    expect(nextReward(c, none, 'forest')).toMatchObject({ kind: 'milestone', left: m.wins - 2 });
    // Easier wins do not count for it
    addWin(c, 'forest-02', 'normal');
    expect(nextReward(c, none, 'forest')?.left).toBe(m.wins - 2);
  });

  it('is the livery of the land when that takes fewer races', () => {
    const c = newCareer();
    expect(nextReward(c, done(forest.slice(0, 8)), 'forest')).toMatchObject({ kind: 'livery', left: 2, land: 'forest' });
    // Without rivals nothing can be won: only finishing counts
    expect(nextReward(c, none, 'forest', false)).toMatchObject({ kind: 'livery', left: forest.length });
    expect(nextReward(c, done(forest), 'forest', false)).toBeNull();
  });

  it('never promises what was handed over already, and ends with the secret car', () => {
    const s: CareerSave = defaultSave();
    const p = done(CAREER_IDS);
    for (const [n, id] of CAREER_IDS.entries()) {
      const land = getStage(id).def.biome;
      const r = nextReward(s.career, p, land);
      settleCareer(s, p, () => 0.3);
      const before = s.career.claimed.length;
      expect(r, id).not.toBeNull();
      addWin(s.career, id, 'hard');
      settleCareer(s, p, () => 0.3);
      // "1 HARD WIN" means one
      const after = nextReward(s.career, p, land);
      if (n > 0 && r?.left === 1) expect(s.career.claimed.length, id).toBeGreaterThan(before + 1); // the win's own reward and this one
      if (after?.kind === 'landHard') expect(landStatus(land, s.career, p).hard).toBeLessThan(landStatus(land, s.career, p).total);
    }
    expect(nextReward(s.career, p, 'forest')).toBeNull();
  });
});
