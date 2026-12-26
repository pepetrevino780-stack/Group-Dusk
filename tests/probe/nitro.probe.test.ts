// Launch with and without nitro (npm run probe -- nitro).
import { it } from 'vitest';
import { CAR_IDS } from '../../src/types';
import { makeOpenSim } from '../helpers/sim';

it('nitro probe', async () => {
  for (const id of CAR_IDS) {
    const row: string[] = [];
    for (const boost of [false, true]) {
      const sim = await makeOpenSim(id, 'gravel', true);
      for (let t = 0; t < 60; t++) sim.tick(sim.input.set(0, 0, 0, true));
      for (let t = 1; t <= 240; t++) {
        sim.tick(sim.input.set(0, 1, 0, false, boost));
        if (t % 60 === 0) row.push((sim.car.speed * 3.6).toFixed(0));
      }
      row.push('|');
      sim.dispose();
    }
    console.log('NITRO', id.padEnd(9), 'km/h at 1,2,3,4 s:', row.join(' '));
  }
});
