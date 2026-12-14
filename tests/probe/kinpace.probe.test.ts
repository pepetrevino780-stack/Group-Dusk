// Calibrate CONFIG.challenge.kinPace: physics AI time vs kinematic time for the same plan.
import { it } from 'vitest';
import { makeStageRig } from '../helpers/stageRig';
import { CAREER_IDS, LOOP_IDS, getStage } from '../../src/stage/stages';
import { generateStage } from '../../src/stage/stageGen';
import { bestTyre, makeKinematic, planDriver } from '../../src/game/ai/aiSetup';
import { defaultSetup } from '../../src/car/setup';
import { CONFIG } from '../../src/config';
import type { CarId } from '../../src/types';
it('kinematic pace', async () => {
  const ratios: number[] = [];
  for (const car of ['comet', 'blitz'] as CarId[]) {
    for (const id of [...CAREER_IDS, ...LOOP_IDS]) {
      const rig = await makeStageRig(id, { carId: car, gripUse: 0.91 });
      const phys = rig.run(400);
      const d = generateStage(getStage(id));
      const setup = { ...defaultSetup(car), tyre: bestTyre(d) };
      const plan = planDriver(d, setup, { gripUse: 0.91 });
      const k = makeKinematic(plan, 0.91);
      const L = plan.line.lengthM * d.params.def.laps;
      const dt = CONFIG.physics.step;
      let t = 0;
      k.set(plan.line.s[d.spawnIndex] ?? 0, 0);
      const finish = (plan.line.s[d.gates[d.gates.length - 1] ?? 0] ?? 0) + (d.closed ? plan.line.lengthM * (d.params.def.laps - 1) : 0);
      while (k.ls < finish && t < 400) { k.step(dt, 1); t += dt; }
      const r = phys / 1000 / t;
      ratios.push(r);
      console.log(car, id.padEnd(13), 'phys', (phys / 1000).toFixed(1), 'kin', t.toFixed(1), 'ratio', r.toFixed(3), 'L', L.toFixed(0));
      rig.dispose();
    }
  }
  const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
  console.log('mean phys/kin', mean.toFixed(3), 'min', Math.min(...ratios).toFixed(3), 'max', Math.max(...ratios).toFixed(3));
}, 600000);
