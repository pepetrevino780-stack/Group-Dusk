import { it } from 'vitest';
import { makeStageRig } from '../helpers/stageRig';
it('author times (comet, top tier, centre line)', async () => {
  for (const id of ['forest-01', 'forest-02']) {
    const rig = await makeStageRig(id, { carId: 'comet', gripUse: 0.985, lineBias: 0 });
    const ms = rig.run(150);
    console.log(id, 'autopilot ms', ms, 'len', rig.stage.data.lengthM.toFixed(0), 'attempts', rig.stage.data.attempts, 'gates', rig.stage.data.gates.length);
    rig.dispose();
  }
}, 120000);
