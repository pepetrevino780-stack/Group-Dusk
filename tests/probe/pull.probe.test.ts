// How far bent steering turns the car hands-off (npm run probe -- pull).
import { it } from 'vitest';
import { CONFIG } from '../../src/config';
import { makeOpenSim } from '../helpers/sim';

it('pull probe', async () => {
  for (const easy of [false, true]) {
    for (const off of [0, CONFIG.damage.steerPullRad]) {
      const sim = await makeOpenSim('comet', 'gravel', easy);
      sim.car.mods.steerOffset = off;
      for (let t = 0; t < 60; t++) sim.tick(sim.input.set(0, 0, 0, true));
      const x0 = sim.car.currPos.x;
      const z0 = sim.car.currPos.z;
      for (let t = 0; t < 240; t++) sim.tick(sim.input.set(0, 1, 0, false));
      const q = sim.car.currQuat;
      const yaw = (Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z)) * 180) / Math.PI;
      console.log('PULL', easy ? 'easy ' : 'sport', 'offset', off, 'after 4 s: turned', yaw.toFixed(0), 'deg, sideways', (sim.car.currPos.z - z0).toFixed(1), 'm of', (sim.car.currPos.x - x0).toFixed(0));
      sim.dispose();
    }
  }
});
