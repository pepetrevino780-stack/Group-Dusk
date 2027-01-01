// People, streets, houses and galleries: where they stand, and that none of it is ever in the way of a car.
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { buildEdge } from '../src/real/edge';
import { buildLamps } from '../src/real/lamps';
import { inWater } from '../src/stage/features';
import { placeHoles } from '../src/stage/gallery';
import { makeRoadHit } from '../src/stage/roadIndex';
import { sideEdge } from '../src/stage/sideRoads';
import { generateStageGeometry, type StagePhysics } from '../src/stage/stagePhysics';
import { STAGES } from '../src/stage/stages';
import { buildStreets } from '../src/stage/streets';
import { terrainHeightAt } from '../src/stage/terrain';

type Geo = ReturnType<typeof generateStageGeometry>;
const all = new Map<string, Geo>();
const geo = (id: string): Geo => {
  let g = all.get(id);
  if (!g) all.set(id, (g = generateStageGeometry(STAGES.find((s) => s.def.id === id) ?? (STAGES[0] as (typeof STAGES)[number]))));
  return g;
};
const ids = STAGES.map((s) => s.def.id);
const of = (biome: string): string[] => STAGES.filter((s) => s.def.biome === biome).map((s) => s.def.id);
const hit = makeRoadHit();
const edgeOf = (g: Geo, x: number, z: number): number => Math.min(g.index.nearest(x, z, 90, hit) ? hit.dist - hit.width / 2 : 90, sideEdge(g.sides, x, z, 60));
const LIMIT = CONFIG.boundary.resetM;

describe('people', () => {
  it.each(ids)('%s: watch from stands and fan zones behind the limit, never in between', (id) => {
    const g = geo(id);
    const G = g.events.groups;
    expect(G.length).toBeGreaterThan(1);
    expect(G.reduce((a, x) => a + x.people.length, 0)).toBeGreaterThan(40);
    for (const q of G) {
      // A crowd, in one place
      expect(q.people.length).toBeGreaterThanOrEqual(CONFIG.crowd.zone.least);
      expect(q.r).toBeLessThan(25);
      const stands = q.people[0]?.sits ?? false;
      if (stands) expect(g.events.props.some((p) => p.kind === 'stand' && Math.hypot(p.x - q.x, p.z - q.z) < 4)).toBe(true);
      else expect(g.events.rows.some((r) => r.kind === 'pen' && r.pts.some((p) => Math.hypot(p[0] - q.x, p[2] - q.z) < 14))).toBe(true);
      for (const p of q.people) {
        expect(edgeOf(g, p.x, p.z)).toBeGreaterThan(LIMIT + 0.5);
        if (!stands) expect(Math.abs(p.y - terrainHeightAt(g.terrain, p.x, p.z))).toBeLessThan(0.02);
        expect(g.features.waters.some((w) => inWater(w, p.x, p.z, 0.5))).toBe(false);
        expect(g.scenery.plots?.near(p.x, p.z, 0.1) ?? false).toBe(false);
        // Room for the head
        const roof = g.scenery.cave?.roof.at(p.x, p.z);
        if (roof !== undefined) expect(roof - p.y).toBeGreaterThan(1.9);
      }
    }
  });
});

describe('streets of a town', () => {
  it.each(of('city'))('%s: lamps stand on the pavement, crossings on asphalt', (id) => {
    const g = geo(id);
    const s = buildStreets(g);
    expect(s.items.filter((i) => i.kind === 'lamp').length).toBeGreaterThan(11);
    for (const i of s.items) {
      expect(edgeOf(g, i.x, i.z), i.kind).toBeGreaterThan(0.7);
      expect(Math.abs(i.y - terrainHeightAt(g.terrain, i.x, i.z))).toBeLessThan(1e-4);
    }
    for (const z of s.zebras) expect(Math.abs(g.data.curvature[z] ?? 1)).toBeLessThan(1 / 60);
    expect(buildStreets(g)).toEqual(s);
  });
  it.each(of('city'))('%s: no house reaches over the limit', (id) => {
    const g = geo(id);
    for (const t of g.scenery.towers) {
      const [c, n] = [Math.cos(t.yaw), Math.sin(t.yaw)];
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1]] as const) {
        const [x, z] = [t.x + (c * a * t.w) / 2 + (n * b * t.d) / 2, t.z - (n * a * t.w) / 2 + (c * b * t.d) / 2];
        expect(edgeOf(g, x, z)).toBeGreaterThan(LIMIT + 1);
      }
    }
  });
  it('other lands have none', () => {
    for (const id of ['forest-01', 'snow-04', 'tunnel-01']) expect(buildStreets(geo(id)).items.length).toBe(0);
  });
});

describe('galleries', () => {
  it.each(of('tunnel'))('%s: high enough to fly over the whole road, closed behind the limit', (id) => {
    const g = geo(id);
    const d = g.data;
    const C = g.scenery.cave;
    const o = g.scenery.scene.cave;
    if (!C || !o) throw new Error('no cave');
    for (let i = 0; i < d.count; i += 5) for (const u of [-1, -0.5, 0, 0.5, 1]) {
      const k = i * 3;
      const lat = u * ((d.width[i] ?? 14) / 2 + 9);
      const y = C.roof.at((d.pos[k] ?? 0) + (d.right[k] ?? 0) * lat, (d.pos[k + 2] ?? 0) + (d.right[k + 2] ?? 0) * lat);
      expect(y - (d.pos[k + 1] ?? 0)).toBeGreaterThan(12.9);
    }
    // Where no room opens, the vault has come down
    let shut = 0;
    for (let i = 10; i < d.count; i += 11) for (const side of [-1, 1]) {
      const k = i * 3;
      const lat = side * ((d.width[i] ?? 14) / 2 + o.reach + 4);
      const [x, z] = [(d.pos[k] ?? 0) + (d.right[k] ?? 0) * lat, (d.pos[k + 2] ?? 0) + (d.right[k + 2] ?? 0) * lat];
      if (edgeOf(g, x, z) < o.reach + 3.5 || C.roof.rooms.some((r) => Math.hypot(r.x - x, r.z - z) < r.r * 1.1)) continue;
      const y = C.roof.at(x, z);
      if (Number.isFinite(y)) expect(y - (d.pos[k + 1] ?? 0)).toBeLessThan(4 + o.rough);
      shut++;
    }
    if (o.reach < 60) expect(shut).toBeGreaterThan(4);
    for (const h of placeHoles(g as unknown as StagePhysics, o)) expect(h.y - h.floor).toBeGreaterThan(9);
  });
});

describe('pictures of the map for the ground', () => {
  it.each(['forest-01', 'city-02', 'loop-lake', 'coast-04'])('%s: the distance to the road is right to a hand', (id) => {
    const g = geo(id);
    const m = buildEdge(g);
    const at = (x: number, z: number, c: number): number => {
      const [u, v] = [(x - m.at[0]) * m.at[2] * m.w - 0.5, (z - m.at[1]) * m.at[3] * m.h - 0.5];
      const [i, k] = [Math.floor(u), Math.floor(v)];
      const q = (a: number, b: number): number => m.data[(Math.max(0, Math.min(m.h - 1, b)) * m.w + Math.max(0, Math.min(m.w - 1, a))) * 2 + c] ?? 0;
      return (q(i, k) * (1 - u + i) + q(i + 1, k) * (u - i)) * (1 - v + k) + (q(i, k + 1) * (1 - u + i) + q(i + 1, k + 1) * (u - i)) * (v - k);
    };
    const d = g.data;
    let worst = 0;
    for (let i = 3; i < d.count - 3; i += 7) for (const off of [0.5, 3, 9, 15]) for (const side of [-1, 1]) {
      const k = i * 3;
      const lat = side * ((d.width[i] ?? 14) / 2 + off);
      const [x, z] = [(d.pos[k] ?? 0) + (d.right[k] ?? 0) * lat, (d.pos[k + 2] ?? 0) + (d.right[k + 2] ?? 0) * lat];
      const e = g.index.nearest(x, z, 60, hit) ? hit.dist - hit.width / 2 : 60;
      worst = Math.max(worst, Math.abs(at(x, z, 0) - e));
    }
    expect(worst).toBeLessThan(0.45);
  });
  it('a lamp is brightest right below it and reaches no further than it should', () => {
    const g = geo('city-02');
    const [x, z] = [g.data.pos[300] ?? 0, g.data.pos[302] ?? 0];
    const m = buildLamps(g, [x, terrainHeightAt(g.terrain, x, z) + 7, z, 5, 1, 0.8, 0.5], 1);
    const at = (px: number, pz: number): number => m.data[(Math.floor((pz - m.at[1]) * m.at[3] * m.h) * m.w + Math.floor((px - m.at[0]) * m.at[2] * m.w)) * 4] ?? 0;
    expect(at(x, z)).toBeGreaterThan(at(x + 8, z));
    expect(at(x + 8, z)).toBeGreaterThan(at(x + 16, z));
    expect(at(x + 27, z)).toBe(0);
    expect(m.data.every((v) => Number.isFinite(v))).toBe(true);
  });
});
