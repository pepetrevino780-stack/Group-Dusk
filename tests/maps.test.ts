// The maps as a whole: who they are, that the tables fit their roads, and that nothing is built before it is needed.
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALL_BIOMES, BIOME_INFO } from '../src/stage/biomes';
import { compileCourse } from '../src/stage/course';
import { ALL_MAPS, findMap, LANDS } from '../src/stage/maps';
import { MAP_TABLE } from '../src/stage/maps/table';
import { MARKS } from '../src/stage/scenery';
import { PACE_TABLE } from '../src/game/paceTable';
import { SIDE_ROADS } from '../src/stage/sideRoadTable';
import { BIOMES, STAGES, careerStages, getStage } from '../src/stage/stages';

describe('maps', () => {
  it('every land has ten maps with names, ids and lines of their own', () => {
    expect(BIOMES).toEqual(ALL_BIOMES.slice(0, BIOMES.length));
    expect(ALL_MAPS.length).toBe(80);
    for (const l of LANDS) if (FULL.has(l.biome)) expect(l.maps.length, l.biome).toBe(10);
    for (const pick of ['id', 'name', 'character'] as const) expect(new Set(ALL_MAPS.map((m) => m[pick])).size, pick).toBe(ALL_MAPS.length);
    for (const m of ALL_MAPS) expect(m.character.length, m.id).toBeLessThan(80);
  });

  it('every map has its own road', () => {
    const roads = ALL_MAPS.filter((m) => m.road).map((m) => m.road);
    expect(new Set(roads).size).toBe(roads.length);
    // Not one that is another in disguise either: the runs of bends differ
    const print = roads.map((r) => (r ?? []).filter((l) => l.deg).map((l) => `${Math.round((l.deg ?? 0) / 10)}/${Math.round((l.r ?? 0) / 10)}`).join(' '));
    expect(new Set(print).size).toBe(print.length);
  });

  it('the table of lengths and times fits the roads', () => {
    for (const m of ALL_MAPS) {
      const t = MAP_TABLE[m.id];
      expect(t, m.id).toBeDefined();
      if (!t) continue;
      if (m.road) {
        const c = compileCourse(m.road, m.laps !== undefined, { widthM: m.widthM ?? 15, ground: m.ground ?? 'gravel' });
        expect(Math.abs(c.marks.lengthM - t[0]), m.id).toBeLessThan(1.5);
      }
      const kmh = (t[0] * (m.laps ?? getStage(m.id).def.laps) * 3600) / t[1];
      expect(kmh, m.id).toBeGreaterThan(85);
      expect(kmh, m.id).toBeLessThan(260);
      expect(PACE_TABLE[m.id], `${m.id}: npm run probe -- balance`).toBeDefined();
      expect(SIDE_ROADS[m.id]?.length ?? 0, `${m.id}: npm run probe -- sideroads`).toBeGreaterThan(NO_SIDE.has(m.id) ? -1 : 0);
    }
  });

  it('lengths, stars and weather differ within a land', () => {
    for (const b of BIOMES) {
      if (!FULL.has(b)) continue;
      const list = careerStages(b);
      expect(new Set(list.map((p) => p.stars)).size, b).toBeGreaterThanOrEqual(3);
      const km = list.map((p) => p.def.lengthM * p.def.laps);
      expect(Math.max(...km) / Math.min(...km), b).toBeGreaterThan(1.3);
      // Under the ground there is no weather: there the light tells them apart
      if (b === 'tunnel') expect(new Set(list.map((p) => findMap(p.def.id)?.scene.sky?.fog)).size, b).toBe(list.length);
      else expect(new Set(list.map((p) => `${p.weather} ${Math.round((p.night ?? 0) * 3)}`)).size, b).toBeGreaterThanOrEqual(3);
    }
  });

  it('reading the lists builds no road', () => {
    const t0 = performance.now();
    let km = 0;
    for (const p of STAGES) km += p.def.lengthM + p.stars + p.surfaceLabel.length;
    expect(km).toBeGreaterThan(0);
    expect(performance.now() - t0).toBeLessThan(5);
  });

  it('every map has a picture for its card, and every land a face', () => {
    for (const m of ALL_MAPS) expect(existsSync(`src/assets/maps/${m.id}.webp`), m.id).toBe(true);
    for (const b of BIOMES) if (FULL.has(b)) expect(ALL_MAPS.some((m) => m.id === BIOME_INFO[b].face), b).toBe(true);
  });

  it('every map starts with something to remember it by', () => {
    for (const m of ALL_MAPS) {
      expect(m.scene.marks.length, m.id).toBeGreaterThanOrEqual(2);
      for (const k of m.scene.marks) expect(MARKS[k], k).toBeDefined();
    }
  });
});

/** Lands that are finished. */
const FULL = new Set<string>(ALL_BIOMES);
/** No room for a second road beside the first (walls, lava, villages). */
const NO_SIDE = new Set(['loop-stadium', 'tunnel-05', 'tunnel-06', 'tunnel-08', 'volcano-05', 'savanna-07']);
