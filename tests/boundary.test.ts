// Track limits: the drawn line covers the whole limit, never lies on a road, and crossing it
// sends the player back to the last checkpoint.
import { beforeAll, describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { createPhysicsWorld, initRapier } from '../src/core/physics';
import { Rng } from '../src/core/rng';
import { buildBoundary } from '../src/stage/boundary';
import { makeRoadHit } from '../src/stage/roadIndex';
import { sideEdge } from '../src/stage/sideRoads';
import { buildStagePhysics } from '../src/stage/stagePhysics';
import { zoneAt } from '../src/stage/stageGen';
import { STAGES } from '../src/stage/stages';
import { terrainHeightAt } from '../src/stage/terrain';
import { makeStageRig } from './helpers/stageRig';

const B = CONFIG.boundary;

beforeAll(async () => {
  await initRapier();
});

describe('track limits', () => {
  for (const p of STAGES) {
    it(`${p.def.id}: line drawn wherever the limit is, and nowhere on a road`, () => {
      const world = createPhysicsWorld();
      const st = buildStagePhysics(world, p);
      const runs = buildBoundary(st);
      const hit = makeRoadHit();
      const cells = new Map<string, number[]>();
      const C = 6;
      for (const r of runs) {
        for (let i = 0; i < r.length; i += 3) {
          const x = r[i] ?? 0;
          const z = r[i + 2] ?? 0;
          expect(st.index.nearest(x, z, 90, hit)).toBe(true);
          expect(Math.min(hit.dist - hit.width / 2, sideEdge(st.sides, x, z, 40))).toBeGreaterThan(B.edgeM - B.foldM - 0.01);
          const k = `${Math.floor(x / C)},${Math.floor(z / C)}`;
          (cells.get(k) ?? cells.set(k, []).get(k))?.push(x, z);
        }
      }
      // Walk outwards from the road at random; where the limit is crossed there must be a line.
      const rng = new Rng(7);
      const d = st.data;
      let checked = 0;
      let missing = 0;
      for (let n = 0; n < 1500; n++) {
        const i = rng.int(0, d.count - 1);
        const a = rng.float() * Math.PI * 2;
        for (let r = 4; r < 40; r += 0.25) {
          const x = (d.pos[i * 3] ?? 0) + Math.cos(a) * r;
          const z = (d.pos[i * 3 + 2] ?? 0) + Math.sin(a) * r;
          if (!st.index.nearest(x, z, 40, hit) || Math.min(hit.dist - hit.width / 2, sideEdge(st.sides, x, z, 40)) < B.edgeM) continue;
          // No tape through a river, a tunnel or a village: there the water, walls and houses are the limit
          const zone = zoneAt(d, hit.s, 9);
          if (zone && zone.kind !== 'dust') break;
          checked++;
          let near = Infinity;
          const cx = Math.floor(x / C);
          const cz = Math.floor(z / C);
          for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) {
            const c = cells.get(`${cx + u},${cz + v}`) ?? [];
            for (let q = 0; q < c.length; q += 2) near = Math.min(near, Math.hypot((c[q] ?? 0) - x, (c[q + 1] ?? 0) - z));
          }
          if (near > 5) missing++;
          break;
        }
      }
      console.log('LIMIT', p.def.id, 'runs', runs.length, 'checked', checked, 'missing', missing);
      expect(checked).toBeGreaterThan(200);
      expect(missing).toBe(0);
      world.eventQueue.free();
      world.world.free();
    });
  }

  it('crossing the line goes back to the last checkpoint; being near it does not', async () => {
    const rig = await makeStageRig('forest-01');
    const { stage, race, vehicle } = rig;
    const d = stage.data;
    while (race.tracker.next < 1 && race.ticks < 6000) rig.tick();
    const i = (d.gates[0] ?? 0) + 25;
    const put = (edge: number): void => {
      const k = i * 3;
      const h = Math.hypot(d.right[k] ?? 0, d.right[k + 2] ?? 1);
      const lat = ((d.width[i] ?? 6) / 2 + edge) / h;
      const x = (d.pos[k] ?? 0) + (d.right[k] ?? 0) * lat;
      const z = (d.pos[k + 2] ?? 0) + (d.right[k + 2] ?? 1) * lat;
      vehicle.respawn({ pos: { x, y: terrainHeightAt(stage.terrain, x, z) + 1, z }, rot: { x: 0, y: 0, z: 0, w: 1 } });
      rig.tick();
    };
    put(CONFIG.boundary.warnM + 1);
    expect(race.events.respawned).toBe(false);
    put(CONFIG.boundary.resetM + 1);
    expect(race.events.respawned).toBe(true);
    expect(race.lastRespawnReason).toBe('offTrack');
    const g = (d.gates[0] ?? 0) * 3;
    expect(Math.hypot(vehicle.currPos.x - (d.pos[g] ?? 0), vehicle.currPos.z - (d.pos[g + 2] ?? 0))).toBeLessThan(4);
    rig.dispose();
  });
});
