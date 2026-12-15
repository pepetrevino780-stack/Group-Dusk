import { it } from 'vitest';
import { makeStageRig } from '../helpers/stageRig';
import { STAGES } from '../../src/stage/stages';
import type { CarId } from '../../src/types';
const only = process.env.STAGES?.split(',');
const car = (process.env.CAR ?? 'comet') as CarId;
const grip = Number(process.env.GRIP ?? 0.985);
it('author times (autopilot, top tier)', async () => {
  for (const p of STAGES) {
    const id = p.def.id;
    if (only && !only.includes(id)) continue;
    const t0 = performance.now();
    const rig = await makeStageRig(id, { carId: car, gripUse: grip, lineBias: 0 });
    const ms = rig.run(300);
    console.log(id.padEnd(13), car, 'ms', String(ms).padStart(7), 'respawns', rig.respawns, rig.respawnLog.join(' '), 'falls', rig.race.fallCount, 'len', rig.stage.data.lengthM.toFixed(0), 'laps', p.def.laps, 'wall', (performance.now() - t0).toFixed(0));
    rig.dispose();
  }
}, 600000);
