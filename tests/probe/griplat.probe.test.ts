// Cornering (m/s^2) with plain grip against a full slide at a held speed, and what a wall does to the gear display.
import { it } from 'vitest';
import { poseFromYaw } from '../../src/car/vehicle';
import type { CarId, Ground } from '../../src/types';
import { makeOpenSim } from '../helpers/sim';
import { makeCrashRig } from '../helpers/crash';

it('grip against slide', async () => {
  for (const g of ['snow', 'gravel', 'tarmac'] as Ground[]) for (const id of (process.env['CARS'] ?? 'comet,vagn,kaze').split(',') as CarId[]) {
    const sim = await makeOpenSim(id, g, true);
    const car = sim.car;
    const out: string[] = [];
    for (const v of [12, 16, 20, 25, 30, 38]) {
      const lat: number[] = [];
      for (const slide of [false, true]) {
        car.reset(poseFromYaw(0, 1.2, 0, -Math.PI / 2));
        for (let t = 0; t < 1500 && (t < 30 || car.speed < v); t++) sim.tick(sim.input.set(0, t < 30 ? 0 : 1));
        let head = Math.atan2(car.vel.z, car.vel.x);
        let turned = 0;
        let sp = 0;
        for (let t = 0; t < 75; t++) {
          sim.tick(sim.input.set(1, slide || car.vel.length() < v ? 1 : 0, 0, slide && t < 12));
          const h = Math.atan2(car.vel.z, car.vel.x);
          if (t >= 35) { turned += Math.abs(Math.atan2(Math.sin(h - head), Math.cos(h - head))); sp += car.vel.length() / 40; }
          head = h;
        }
        lat.push(sp * (turned / (40 / 60)), sp);
      }
      out.push(`${v}: ${lat[0]!.toFixed(0)} (r${((lat[1]! ** 2) / lat[0]!).toFixed(0)}) / ${lat[2]!.toFixed(0)} (r${((lat[3]! ** 2) / lat[2]!).toFixed(0)})`);
    }
    console.log(`LAT ${g.padEnd(6)} ${id.padEnd(6)} grip/slide  ${out.join('  ')}`);
    sim.dispose();
  }
  // Into a wall at an angle, gas and steering held: does it "reverse"?
  for (const deg of [20, 45, 80]) {
    const rig = await makeCrashRig(['comet']);
    const a = (deg * Math.PI) / 180;
    const car = rig.cars[0]!;
    rig.launch(0, 20, 0, -Math.PI / 2 + a, 20 * Math.sin(a), 20 * Math.cos(a));
    let r = 0;
    let min = 9;
    for (let t = 0; t < 150; t++) { rig.tick(rig.input.set(1, 1)); if (car.speed < -0.5) r++; min = Math.min(min, car.speed); }
    console.log(`WALL ${deg} deg, full gas: shows R for ${(r / 60).toFixed(2)} s, lowest speed ${min.toFixed(1)}`);
    rig.dispose();
  }
}, 300000);
