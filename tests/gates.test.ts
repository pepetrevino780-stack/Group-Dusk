// Checkpoints are light only: nothing solid stands in or beside a gate, and driving off the
// racing line but inside the track limits still counts.
import { beforeAll, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { initRapier, RAPIER } from '../src/core/physics';
import { makeStageRig } from './helpers/stageRig';

beforeAll(async () => {
  await initRapier();
});

it('a car-sized box passes through the gate line from edge to edge without touching anything', async () => {
  const rig = await makeStageRig('forest-01');
  const d = rig.stage.data;
  rig.tick();
  const box = new RAPIER.Cuboid(1, 0.4, 0.4);
  for (const i of [d.startLineIndex, ...d.gates]) {
    const k = i * 3;
    const w = (d.width[i] ?? 6) / 2 + CONFIG.gates.ghost.edgeM;
    const yaw = Math.atan2(-(d.tan[k + 2] ?? 0), d.tan[k] ?? 1);
    for (let f = -1; f <= 1; f += 0.1) {
      const p = { x: (d.pos[k] ?? 0) + (d.right[k] ?? 0) * w * f, y: (d.pos[k + 1] ?? 0) + (d.right[k + 1] ?? 0) * w * f + 1.4, z: (d.pos[k + 2] ?? 0) + (d.right[k + 2] ?? 1) * w * f };
      const hits: number[] = [];
      rig.pw.world.intersectionsWithShape(p, { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, box, (c) => {
        if (!c.isSensor() && c.parent()?.handle !== rig.vehicle.chassis.handle) hits.push(c.handle);
        return true;
      });
      expect(hits).toEqual([]);
    }
  }
  expect(CONFIG.gates.sensorMarginM).toBeGreaterThanOrEqual(CONFIG.boundary.edgeM - 1);
  rig.dispose();
});
