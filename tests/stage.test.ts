// Phase 5 stage acceptance: determinism, heightfield orientation, road above terrain, gate order.
import { beforeAll, describe, expect, it } from 'vitest';
import { COLLISION } from '../src/config';
import { createPhysicsWorld, initRapier, RAPIER } from '../src/core/physics';
import { GateTracker } from '../src/stage/checkpoints';
import { buildStagePhysics, generateStageGeometry } from '../src/stage/stagePhysics';
import { STAGES, getStage } from '../src/stage/stages';
import { terrainHeightAt } from '../src/stage/terrain';
import { Rng } from '../src/core/rng';

beforeAll(async () => {
  await initRapier();
});

describe('stage generation', () => {
  it('same seed -> identical buffers; different seed -> different', () => {
    const p = getStage('forest-02');
    const a = generateStageGeometry(p).hash();
    const b = generateStageGeometry(p).hash();
    expect(a).toBe(b);
    const c = generateStageGeometry({ ...p, def: { ...p.def, seed: p.def.seed + 1 } }).hash();
    expect(c).not.toBe(a);
  });

  it('gates every ~620 m (3..10), finish last; pace notes present', () => {
    for (const p of STAGES) {
      const g = generateStageGeometry(p);
      const d = g.data;
      expect(d.gates.length).toBeGreaterThanOrEqual(3);
      expect(d.gates.length).toBeLessThanOrEqual(10);
      for (let k = 1; k < d.gates.length; k++) expect(d.gates[k]).toBeGreaterThan(d.gates[k - 1] ?? 0);
      // Point stages have many corners; an oval loop (Mesa Oval) legitimately has only a few.
      if (p.def.kind === 'point') expect(d.notes.length).toBeGreaterThan(3);
      else expect(d.notes.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('the menu shows the real length; the fast stages have no bend too tight for full speed, the others hairpins a car gets round', () => {
    for (const p of STAGES) {
      const d = generateStageGeometry(p).data;
      expect(Math.abs(d.lengthM - p.def.lengthM), p.def.id).toBeLessThan(12);
      let tight = 0;
      for (let i = d.spawnIndex; i < d.count - 12; i++) tight = Math.max(tight, Math.abs(d.curvature[i] ?? 0));
      if (!p.course) expect(1 / tight, p.def.id).toBeGreaterThan(210);
      else {
        expect(1 / tight, p.def.id).toBeGreaterThan(18);
        // (four maps are all long bends: over the roofs, the metro, the ocean road, the plains)
        expect(1 / tight, p.def.id).toBeLessThan(['city-05', 'tunnel-03', 'coast-01', 'savanna-01'].includes(p.def.id) ? 115 : 60);
      }
    }
  });

  it('gate tracker only counts gates in order', () => {
    const t = new GateTracker(4);
    expect(t.pass(1, 10)).toBe('ignored'); // skipped gate 0
    expect(t.pass(0, 20)).toBe('split');
    expect(t.pass(0, 25)).toBe('ignored'); // same gate twice
    expect(t.pass(2, 30)).toBe('ignored');
    expect(t.pass(1, 40)).toBe('split');
    expect(t.pass(2, 50)).toBe('split');
    expect(t.pass(3, 60)).toBe('finish');
    expect(t.splitTicks).toEqual([20, 40, 50, 60]);
    expect(t.pass(3, 70)).toBe('ignored');
    const loop = new GateTracker(2, 2);
    expect(loop.pass(0, 5)).toBe('split');
    expect(loop.pass(1, 10)).toBe('lap');
    expect(loop.pass(0, 15)).toBe('split');
    expect(loop.pass(1, 22)).toBe('finish');
    expect(loop.lapTicks).toEqual([10, 12]);
  });
});

describe('stage physics', () => {
  for (const id of ['forest-01', 'forest-02']) {
    it(`${id}: heightfield matches terrainHeightAt (orientation regression)`, () => {
      const pw = createPhysicsWorld();
      const st = buildStagePhysics(pw, getStage(id));
      pw.world.step(pw.eventQueue); // build the query pipeline
      const t = st.terrain;
      const rng = new Rng(7);
      const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
      const onlyTerrain = (c: RAPIER.Collider): boolean => c.handle === st.terrainHandle;
      let worst = 0;
      for (let k = 0; k < 400; k++) {
        const x = t.minX + rng.float() * t.ncols * t.cell;
        const z = t.minZ + rng.float() * t.nrows * t.cell;
        ray.origin = { x, y: t.maxH + 10, z };
        const hit = pw.world.castRay(ray, t.maxH - t.minH + 50, true, undefined, undefined, undefined, undefined, onlyTerrain);
        expect(hit).not.toBeNull();
        if (!hit) continue;
        const y = t.maxH + 10 - hit.timeOfImpact;
        worst = Math.max(worst, Math.abs(y - terrainHeightAt(t, x, z)));
      }
      expect(worst).toBeLessThan(1e-3);
      st.dispose();
      pw.world.free();
    });

    it(`${id}: road collider sits >= 0.05 m above the terrain collider everywhere`, () => {
      const pw = createPhysicsWorld();
      const st = buildStagePhysics(pw, getStage(id));
      pw.world.step(pw.eventQueue);
      const d = st.data;
      const roadSet = new Set(st.roadHandles);
      const onlyRoad = (c: RAPIER.Collider): boolean => roadSet.has(c.handle);
      const onlyTerrain = (c: RAPIER.Collider): boolean => c.handle === st.terrainHandle;
      const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
      let minGap = Infinity;
      let checked = 0;
      for (let i = 0; i < d.count; i++) {
        const w = d.width[i] ?? 0;
        for (let l = -w / 2 + 0.05; l <= w / 2 - 0.05; l += 0.5) {
          const x = (d.pos[i * 3] ?? 0) + (d.right[i * 3] ?? 0) * l;
          const y = (d.pos[i * 3 + 1] ?? 0) + (d.right[i * 3 + 1] ?? 0) * l;
          const z = (d.pos[i * 3 + 2] ?? 0) + (d.right[i * 3 + 2] ?? 0) * l;
          ray.origin = { x, y: y + 5, z };
          const r = pw.world.castRay(ray, 30, true, undefined, COLLISION.worldQuery, undefined, undefined, onlyRoad);
          const tt = pw.world.castRay(ray, 60, true, undefined, COLLISION.worldQuery, undefined, undefined, onlyTerrain);
          if (!r || !tt) continue;
          minGap = Math.min(minGap, tt.timeOfImpact - r.timeOfImpact);
          checked++;
        }
      }
      expect(checked).toBeGreaterThan(d.count * 10);
      expect(minGap).toBeGreaterThanOrEqual(0.05);
      st.dispose();
      expect(pw.world.colliders.len()).toBe(0);
      pw.world.free();
    });
  }
});
