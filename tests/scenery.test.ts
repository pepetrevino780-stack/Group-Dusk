// The land, woods, landmarks and rally dressing beyond the track limit: always the same, never where a car
// can be, and really in view.
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { hashArrays } from '../src/core/rng';
import { dailyRallyParams, dailyRecordParams } from '../src/game/daily';
import { carveZones } from '../src/stage/features';
import { LOW, TALL } from '../src/stage/flora';
import { freeFrom, LandBase } from '../src/stage/land';
import { makeRoadHit } from '../src/stage/roadIndex';
import { MARKS, SCENES } from '../src/stage/scenery';
import { sideEdge, stampSideRoads } from '../src/stage/sideRoads';
import { sightM } from '../src/stage/sight';
import { generateStageGeometry } from '../src/stage/stagePhysics';
import { STAGES } from '../src/stage/stages';
import { blendEdges, buildTerrain, terrainHeightAt } from '../src/stage/terrain';

type Geo = ReturnType<typeof generateStageGeometry>;
const all = new Map<string, Geo>();
const geo = (id: string): Geo => {
  let g = all.get(id);
  if (!g) all.set(id, (g = generateStageGeometry(STAGES.find((s) => s.def.id === id) ?? (STAGES[0] as (typeof STAGES)[number]))));
  return g;
};
const ids = STAGES.map((s) => s.def.id);
const hit = makeRoadHit();
const edgeOf = (g: Geo, x: number, z: number): number => Math.min(g.index.nearest(x, z, 90, hit) ? hit.dist - hit.width / 2 : 90, sideEdge(g.sides, x, z, 60));

describe('scenery', () => {
  it('has a written scene for every stage and no other', () => {
    expect(Object.keys(SCENES).sort()).toEqual([...ids].sort());
  });

  it.each(ids)('%s: leaves the ground inside the limit exactly as it was', (id) => {
    const g = geo(id);
    const seed = g.data.params.def.seed;
    const plain = buildTerrain(g.data, g.index, seed, new LandBase(g.data));
    const { near, far } = blendEdges(plain.cell);
    stampSideRoads(plain, g.index, g.sides, near, far);
    carveZones(plain, g.data, g.index);
    const b = g.data.bounds;
    let inside = 0;
    let raised = 0;
    for (let x = b.minX - 60; x < b.maxX + 60; x += 7.3) for (let z = b.minZ - 60; z < b.maxZ + 60; z += 7.3) {
      const diff = Math.abs(terrainHeightAt(plain, x, z) - terrainHeightAt(g.terrain, x, z));
      if (edgeOf(g, x, z) <= CONFIG.boundary.resetM + 0.5) {
        inside++;
        expect(diff).toBeLessThan(1e-4);
      } else if (diff > 2) raised++;
    }
    expect(inside).toBeGreaterThan(200);
    // ... and is not flat any more beyond it
    expect(raised).toBeGreaterThan(200);
  });

  it.each(ids)('%s: keeps everything solid past the limit', (id) => {
    const g = geo(id);
    const limit = CONFIG.boundary.resetM;
    for (const m of g.scenery.marks) expect(edgeOf(g, m.x, m.z) - m.r, m.kind).toBeGreaterThan(limit);
    for (const h of g.scenery.back) expect(edgeOf(g, h.x, h.z) - Math.hypot(h.w, h.d) / 2).toBeGreaterThan(limit);
    for (const e of g.events.props) {
      if (e.kind === 'gantry') expect(e.size).toBeGreaterThan(2 * limit);
      else expect(edgeOf(g, e.x, e.z), e.kind).toBeGreaterThan(limit + (e.kind === 'stand' ? 3 : 0.5));
    }
    for (const r of g.events.rows) for (const p of r.pts) expect(edgeOf(g, p[0], p[2]), r.kind).toBeGreaterThan(limit);
    const low = LOW[g.data.params.def.biome];
    const soft = new Set(['bush', 'fern', 'reeds', 'flowers', 'grass', 'dryGrass', 'scrub', 'agave', 'pear', 'cactusRound', 'snowBush', 'drift']);
    const P = g.lowPlants;
    for (let i = 0; i < P.count; i++) {
      const e = edgeOf(g, P.pos[i * 3] ?? 0, P.pos[i * 3 + 2] ?? 0);
      const k = low[P.kind[i] ?? 0] ?? 'grass';
      expect(e, k).toBeGreaterThan(soft.has(k) ? 0.6 : limit);
    }
    const F = g.farPlants;
    for (let i = 0; i < F.count; i++) expect(edgeOf(g, F.pos[i * 3] ?? 0, F.pos[i * 3 + 2] ?? 0), TALL[g.data.params.def.biome][F.kind[i] ?? 0]).toBeGreaterThan(limit);
  });

  it.each(ids)('%s: shows its landmarks to the driver', (id) => {
    const g = geo(id);
    expect(g.scenery.marks.length).toBeGreaterThanOrEqual(2);
    const fog = CONFIG.weather[g.data.params.weather ?? 'clear'].fog;
    const seen = g.scenery.marks.map((m) => sightM(g, m, Math.min(300, (fog?.[1] ?? 900) * 0.85)));
    expect(Math.max(...seen)).toBeGreaterThan(90);
    expect(seen.filter((s) => s > 40).length).toBeGreaterThanOrEqual(2);
  });

  it('gives every stage of a land another first landmark', () => {
    for (const biome of ['forest', 'desert', 'snow'] as const) {
      const first = STAGES.filter((s) => s.def.biome === biome && !s.def.id.startsWith('loop')).map((s) => SCENES[s.def.id]?.marks[0]);
      expect(new Set(first).size).toBe(first.length);
    }
  });

  it('is the same every time', () => {
    for (const id of ['forest-04', 'desert-02', 'snow-04']) {
      const a = geo(id);
      const b = generateStageGeometry(a.data.params);
      const print = (g: Geo): number => hashArrays(g.terrain.heights, g.lowPlants.pos, g.farPlants.pos, g.trees.pos, g.scenery.outer.positions, Float32Array.from(g.scenery.marks.flatMap((m) => [m.x, m.y, m.z, m.yaw])), Float32Array.from(g.events.props.flatMap((e) => [e.x, e.y, e.z, e.yaw])));
      expect(print(b)).toBe(print(a));
    }
  });

  it('dresses the daily stages too', () => {
    for (const p of ['2026-12-27', '2026-12-28', '2027-01-03', '2027-02-14'].flatMap((day) => [dailyRecordParams(day), dailyRallyParams(day, 0), dailyRallyParams(day, 1), dailyRallyParams(day, 2)])) {
      const g = generateStageGeometry(p);
      expect(g.scenery.marks.length, p.def.id).toBeGreaterThanOrEqual(2);
      for (const m of g.scenery.marks) {
        expect(MARKS[m.kind].r).toBe(m.r);
        expect(edgeOf(g, m.x, m.z) - m.r).toBeGreaterThan(CONFIG.boundary.resetM);
      }
    }
  });

  it('starts changing the ground only a whole cell past the limit', () => {
    for (const id of ids) expect(freeFrom(geo(id).terrain.cell)).toBeGreaterThan(CONFIG.boundary.resetM + geo(id).terrain.cell);
  });
});
