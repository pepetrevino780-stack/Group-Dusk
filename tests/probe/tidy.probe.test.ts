// Does the help for bends taken too fast slow a good driver down? npm run probe -- tidy
import { it } from 'vitest';
import { CONFIG } from '../../src/config';
import { emptyInput } from '../../src/core/input';
import { createPhysicsWorld, initRapier } from '../../src/core/physics';
import { Vehicle } from '../../src/car/vehicle';
import { defaultSetup } from '../../src/car/setup';
import { buildStagePhysics } from '../../src/stage/stagePhysics';
import { ProgressTracker } from '../../src/stage/progress';
import { getStage } from '../../src/stage/stages';
import { bestTyre, makeAutoDriver, planDriver } from '../../src/game/ai/aiSetup';
import { bendHelp, easeHelp } from '../../src/game/steerHelp';

it('tidy', async () => {
  await initRapier();
  let [sumA, sumB] = [0, 0];
  for (const car of ['comet', 'blitz', 'lucciola'] as const) {
    for (const id of ['forest-01', 'forest-06', 'forest-03', 'desert-04', 'desert-06', 'snow-03', 'snow-04']) {
      const ms = [false, true].map((help) => {
        const pw = createPhysicsWorld();
        const st = buildStagePhysics(pw, getStage(id));
        const d = st.data;
        const setup = { ...defaultSetup(car), tyre: bestTyre(d) };
        const v = new Vehicle({ world: pw.world, surfaces: pw.surfaces, setup, spawn: st.spawn, easy: true });
        const drv = makeAutoDriver(planDriver(d, setup, { gripUse: 1.1 }), setup);
        drv.relocate(v.currPos.x, v.currPos.z);
        const prog = new ProgressTracker(st.index);
        prog.reset(d.spawnIndex);
        const inp = emptyInput();
        const bend = { hold: 0, ease: 0 };
        let t = 0;
        for (; t < 200 * 60 && prog.s < d.lengthM - 30; t++) {
          const q = v.currQuat;
          const fx = 1 - 2 * (q.y * q.y + q.z * q.z);
          const fz = 2 * (q.x * q.z - q.w * q.y);
          const l = Math.hypot(fx, fz) || 1;
          drv.update({ x: v.currPos.x, z: v.currPos.z, fx: fx / l, fz: fz / l, speed: v.speed, slip: 0 }, 1 / 60, inp);
          if (help) {
            bendHelp(d, d.curvature, prog.sample, prog.hit.lateral, v.speed, v.maxYaw / (1 + CONFIG.steerHelp.holdGrip * v.mods.hold), inp.steer, bend);
            easeHelp(v.mods, bend, 1 / 60);
          }
          v.savePrev();
          v.fixedUpdate(inp, 1 / 60);
          pw.world.step(pw.eventQueue);
          v.captureCurrent();
          prog.update(v.currPos.x, v.currPos.z);
        }
        v.dispose();
        st.dispose();
        pw.world.free();
        return t / 60;
      });
      sumA += ms[0] ?? 0;
      sumB += ms[1] ?? 0;
      console.log(`TIDY ${car.padEnd(9)} ${id.padEnd(10)} without ${ms[0]?.toFixed(1)} s, with ${ms[1]?.toFixed(1)} s`);
    }
  }
  console.log(`TIDY all ${sumA.toFixed(1)} -> ${sumB.toFixed(1)} s (${(((sumB - sumA) / sumA) * 100).toFixed(2)}%)`);
}, 300000);
