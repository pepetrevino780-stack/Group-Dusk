import { it } from 'vitest';
import { makeOpenSim } from '../helpers/sim';
import { CAR_IDS } from '../../src/types';

function stats(sim: Awaited<ReturnType<typeof makeOpenSim>>) {
  const lv = sim.car.chassis.linvel(); const r = sim.car.chassis.rotation();
  const fx = 1 - 2 * (r.y * r.y + r.z * r.z), fz = 2 * (r.x * r.z - r.w * r.y);
  const sp = Math.hypot(lv.x, lv.z); const beta = Math.atan2(fx * lv.z - fz * lv.x, fx * lv.x + fz * lv.z) * 57.3;
  const yr = sim.car.chassis.angvel().y;
  return { sp, beta, lat: Math.abs(yr) * sp };
}

it('corner probe', async () => {
  for (const id of CAR_IDS) {
    const out: string[] = [];
    for (const [v0, steer, thr, hb] of [[25, 1, 1, false], [25, 0.4, 1, false], [25, 0.4, 0, false], [20, 0.6, 0.3, true], [40, 1, 1, false]] as const) {
      const sim = await makeOpenSim(id);
      for (let t = 0; t < 1200 && sim.car.speed < v0; t++) sim.tick(sim.input.set(0, 1));
      let maxBeta = 0, sumLat = 0, n = 0, spun = false;
      for (let t = 0; t < 150; t++) {
        sim.tick(sim.input.set(steer, thr, 0, hb && t < 40));
        const s = stats(sim); maxBeta = Math.max(maxBeta, Math.abs(s.beta)); if (Math.abs(s.beta) > 90) spun = true;
        if (t > 60) { sumLat += s.lat; n++; }
      }
      // release and see if it straightens
      for (let t = 0; t < 120; t++) sim.tick(sim.input.set(0, 0.5));
      const end = stats(sim);
      out.push(`v${v0} s${steer} t${thr}${hb ? ' HB' : ''}: maxβ=${maxBeta.toFixed(0)}° lat=${(sumLat / n).toFixed(1)} spun=${spun} endβ=${end.beta.toFixed(0)} endV=${end.sp.toFixed(1)}`);
      sim.dispose();
    }
    console.log(id + '\n  ' + out.join('\n  '));
  }
});
