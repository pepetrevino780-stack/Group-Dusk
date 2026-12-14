import { it } from 'vitest';
import { makeStageRig } from '../helpers/stageRig';
import type { CarId } from '../../src/types';
it('ride height', async () => {
  for (const car of ['comet', 'lucciola', 'ferro', 'blitz', 'zero', 'kaze'] as CarId[]) {
    const rig = await makeStageRig('desert-01', { carId: car });
    for (let t = 0; t < 120; t++) rig.tick();
    const p = rig.race.progress;
    p.update(rig.vehicle.currPos.x, rig.vehicle.currPos.z);
    console.log(car, 'height above road plane', (rig.vehicle.currPos.y - p.hit.planeY).toFixed(3));
    rig.dispose();
  }
});
