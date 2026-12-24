// Held drifts: do they start, hold their angle and speed, and end cleanly? (npm run probe -- drift)
import { it } from 'vitest';
import { poseFromYaw } from '../../src/car/vehicle';
import { CAR_IDS } from '../../src/types';
import { makeOpenSim } from '../helpers/sim';

it('drift probe', async () => {
  for (const surf of ['gravel', 'tarmac', 'snow'] as const) for (const id of CAR_IDS) {
    if (surf !== 'gravel' && id !== 'comet' && id !== 'kaze') continue;
    const sim = await makeOpenSim(id, surf, true);
    const out: string[] = [];
    for (const steer of [1, 0.4, -0.25]) {
      sim.car.reset(poseFromYaw(0, 1.2, -100, -Math.PI / 2));
      for (let t = 0; t < 900 && (t < 20 || sim.car.speed < 25); t++) sim.tick(sim.input.set(0, 1));
      const v0 = sim.car.vel.length();
      let ang = 0;
      let n = 0;
      const head: number[] = [];
      let held = 0;
      for (let t = 0; t < 120; t++) {
        sim.tick(sim.input.set(t < 18 ? 1 : steer, 1, 0, t < 12));
        if (sim.car.driftDir !== 0) held++;
        if (t > 40 && sim.car.driftDir !== 0) { ang += (Math.abs(sim.car.slideAngle) * 180) / Math.PI; n++; }
        head.push(Math.atan2(sim.car.vel.z, sim.car.vel.x));
      }
      const v1 = sim.car.vel.length();
      let dh = (head[100] ?? 0) - (head[60] ?? 0);
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      const radius = v1 / Math.max(1e-3, Math.abs(dh) / (40 / 60));
      // Exit: opposite lock a moment, then straight
      const was = sim.car.driftDir;
      let settle = -1;
      let kick = 0;
      for (let t = 0; t < 120; t++) {
        sim.tick(sim.input.set(t < 14 ? -1 : 0, 1));
        kick = Math.max(kick, sim.car.kickS);
        if ((Math.abs(sim.car.slideAngle) * 180) / Math.PI > 4) settle = -1;
        else if (settle < 0) settle = t / 60;
      }
      out.push(`steer ${steer}: held ${(held / 60).toFixed(1)}s angle ${(ang / Math.max(1, n)).toFixed(0)} r ${radius.toFixed(0)}m v ${(v0 * 3.6).toFixed(0)}->${(v1 * 3.6).toFixed(0)} dir ${was} settle ${settle.toFixed(2)} kick ${kick.toFixed(2)} out ${(sim.car.speed * 3.6).toFixed(0)}`);
    }
    console.log(`DRIFT ${surf} ${id}\n   ${out.join('\n   ')}`);
    sim.dispose();
  }
});
