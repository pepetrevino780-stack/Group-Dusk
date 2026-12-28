// The land, woods, landmarks and rally dressing beyond the track limit: always the same, never where a car
// can be, and really in view.
import type { Biome } from '../src/types';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { hashArrays } from '../src/core/rng';
import { dailyRallyParams, dailyRecordParams } from '../src/game/daily';
import { carveZones } from '../src/stage/features';
import { LOW, TALL } from '../src/stage/flora';
import { freeFrom, hasShore, LandBase } from '../src/stage/land';
import { makeRoadHit } from '../src/stage/roadIndex';
import { ALL_MAPS, findMap } from '../src/stage/maps';
import { MARKS } from '../src/stage/scenery';
import { sideEdge, stampSideRoads } from '../src/stage/sideRoads';
import { sightM } from '../src/stage/sight';
import { generateStageGeometry } from '../src/stage/stagePhysics';
import { BIOMES, STAGES } from '../src/stage/stages';
import { blendEdges, buildTerrain, terrainHeightAt } from '../src/stage/terrain';

type Geo = ReturnType<typeof generateStageGeometry>;
const all = new Map<string, Geo>();
const geo = (id: string): Geo => {
  let g = all.get(id);
  if (!g) all.set(id, (g = generateStageGeometry(STAGES.find((s) => s.def.id === id) ?? (STAGES[0] as (typeof STAGES)[number]))));
  return g;
};
const ids = STAGES.map((s) => s.def.id);
/** Share of the road that may have something built beside it. */
const BUILT_MOST: Readonly<Record<Biome, number>> = { forest: 0.7, desert: 0.7, snow: 0.75, city: 1.01, tunnel: 1.01, coast: 0.8, volcano: 0.7, savanna: 0.7 };
const hit = makeRoadHit();
const edgeOf = (g: Geo, x: number, z: number): number => Math.min(g.index.nearest(x, z, 90, hit) ? hit.dist - hit.width / 2 : 90, sideEdge(g.sides, x, z, 60));

describe('scenery', () => {
  it('has a map file entry for every stage and no other', () => {
    expect(ALL_MAPS.map((m) => m.id).sort()).toEqual([...ids].sort());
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
        // Beside the sea the verge falls away toward the water, but never at the road itself and never by a step
        const down = terrainHeightAt(plain, x, z) - terrainHeightAt(g.terrain, x, z);
        if (g.scenery.sea && hasShore(g.scenery.sea) && edgeOf(g, x, z) > 1.5) {
          expect(down).toBeGreaterThan(-0.05);
          expect(down).toBeLessThan(3.3);
        } else expect(diff).toBeLessThan(g.scenery.sea ? 0.15 : 1e-4);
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
    const soft = new Set(['bigLeaf', 'redGinger', 'mushBit', 'duneGrass', 'ashBush', 'ember', 'goldGrass', 'aloe', 'bush', 'fern', 'reeds', 'flowers', 'grass', 'dryGrass', 'scrub', 'agave', 'pear', 'cactusRound', 'snowBush', 'drift']);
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
    for (const biome of BIOMES) {
      // First and second together: no two maps of a land are known by the same pair
      const first = STAGES.filter((s) => s.def.biome === biome).map((s) => findMap(s.def.id)?.scene.marks.slice(0, 2).join('+'));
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

  it.each(ids)('%s: groups and arches stand past the limit, and there is wild land between them', (id) => {
    const g = geo(id);
    const limit = CONFIG.boundary.resetM;
    for (const q of g.scenery.props) expect(edgeOf(g, q.x, q.z) - q.r, q.kind).toBeGreaterThan(limit);
    for (const o of g.scenery.overs) {
      expect(o.half, o.kind).toBeGreaterThan(limit + (g.data.params.widthM * 0.7) / 2);
      // Local +X is the left foot
      for (const s of [-1, 1]) expect(edgeOf(g, o.x + Math.cos(o.yaw) * o.half * s, o.z - Math.sin(o.yaw) * o.half * s), o.kind).toBeGreaterThan(limit);
    }
    const scene = findMap(id)?.scene;
    // (parts that lie over each other count once: street lamps along the whole city)
    const built = Array.from({ length: 200 }, (_, q) => (q + 0.5) / 200).filter((f) => (scene?.along ?? []).some((s) => f > s.from && f < s.to)).length / 200;
    expect(built).toBeLessThan(BUILT_MOST[g.data.params.def.biome]);
    if (scene?.over?.length) expect(g.scenery.overs.length, 'arches found a place').toBeGreaterThanOrEqual(Math.ceil(scene.over.length / 2));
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
