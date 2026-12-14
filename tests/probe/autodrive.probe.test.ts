import { it } from 'vitest';
import { makeStageRig } from '../helpers/stageRig';
it('autodrive', async () => {
  for (const id of ['forest-01', 'forest-02']) {
    const rig = await makeStageRig(id);
    const t0 = performance.now();
    let respawns = 0;
    let lastLog = 0;
    const trace: string[] = [];
    for (let t = 0; t < 60 * 150; t++) {
      rig.tick();
      if (rig.race.events.respawned) { respawns++; trace.push(`RESPAWN@${Math.round(rig.race.progress.s)}`); }
      if (rig.race.events.gate >= 0) trace.push(`G${rig.race.events.gate}@${(rig.race.timeMs / 1000).toFixed(1)}`);
      if (t - lastLog >= 120) { lastLog = t; trace.push(`${Math.round(rig.race.progress.s)}m:${Math.round(rig.vehicle.speed * 3.6)}`); }
      if (rig.race.phase === 'finished') break;
    }
    console.log(id, 'finished', rig.race.phase === 'finished', 'ms', rig.race.timeMs, 'respawns', respawns, 'falls', rig.race.fallCount, 'minAbove', rig.minAboveTerrain.toFixed(2), 'wall ms', (performance.now() - t0).toFixed(0));
    console.log('  ', trace.join(' '));
    rig.dispose();
  }
}, 300000);
