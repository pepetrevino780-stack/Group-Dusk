import { it } from 'vitest';
import { poseFromYaw } from '../../src/car/vehicle';
import { CAR_IDS } from '../../src/types';
import { makeSim } from '../helpers/sim';

it('handling probe', async () => {
  for (const id of CAR_IDS) {
    const sim = await makeSim(id);
    sim.car.reset(poseFromYaw(0, 1.2, -150, -Math.PI / 2));
    let t100 = -1, vmax = 0;
    for (let t = 0; t < 1200; t++) { sim.tick(sim.input.set(0, 1)); if (t100 < 0 && sim.car.speed > 27.78) t100 = t / 60; vmax = Math.max(vmax, sim.car.speed); if (sim.car.chassis.translation().z > 180) break; }
    // cornering: get to 22 m/s then full lock
    sim.car.reset(poseFromYaw(0, 1.2, 0, -Math.PI / 2));
    for (let t = 0; t < 600 && sim.car.speed < 22; t++) sim.tick(sim.input.set(0, 1));
    let minUp = 1, flips = 0;
    let latAccMax = 0;
    for (let t = 0; t < 180; t++) {
      sim.tick(sim.input.set(1, 0.6));
      const r = sim.car.chassis.rotation();
      const upY = 1 - 2 * (r.x * r.x + r.z * r.z);
      minUp = Math.min(minUp, upY);
      if (upY < 0) flips++;
      const av = sim.car.chassis.angvel();
      latAccMax = Math.max(latAccMax, Math.abs(av.y * sim.car.speed));
    }
    // steady-state circle at constant steer 0.4 and throttle 0.5
    sim.car.reset(poseFromYaw(0, 1.2, 0, -Math.PI / 2));
    for (let t = 0; t < 600 && sim.car.speed < 18; t++) sim.tick(sim.input.set(0, 1));
    let la = 0; for (let t = 0; t < 120; t++) { sim.tick(sim.input.set(0.5, 0.45)); const av = sim.car.chassis.angvel(); la = Math.abs(av.y * sim.car.speed); }
    console.log(`${id.padEnd(9)} 0-100=${t100.toFixed(2)}s vmax=${(vmax*3.6).toFixed(0)}km/h fullLock: minUpY=${minUp.toFixed(2)} flippedTicks=${flips} latAccPeak=${latAccMax.toFixed(1)} steady=${la.toFixed(1)}m/s2 speedAfter=${sim.car.speed.toFixed(1)}`);
    sim.dispose();
  }
});
