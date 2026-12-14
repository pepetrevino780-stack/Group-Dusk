import { it } from 'vitest';
import { makeStageRig } from '../helpers/stageRig';
import { Rng } from '../../src/core/rng';
import { CONFIG } from '../../src/config';
import { terrainHeightAt } from '../../src/stage/terrain';
import type { CarId } from '../../src/types';
it('50 laps', async () => {
  const cars: CarId[] = ['comet', 'lucciola', 'ferro', 'blitz', 'zero', 'kaze'];
  const rng = new Rng(50);
  let laps = 0;
  for (const id of ['forest-01', 'forest-02']) {
    for (const car of cars) {
      const rig = await makeStageRig(id, { carId: car });
      const res: string[] = [];
      let falls = 0;
      for (let k = 0; k < (id === 'forest-01' ? 5 : 4); k++) {
        const g = CONFIG.ai.gripUse[rng.int(0, 4)] ?? 0.9;
        const bias = rng.range(-1.5, 1.5);
        rig.restart();
        rig.setDriver(g, bias);
        let resp = 0;
        let ms = -1;
        let logged = 0;
        for (let t = 0; t < 60 * 120; t++) {
          rig.tick();
          if (rig.race.events.respawned) resp++;
          if (rig.race.events.fellThrough) { falls++; console.log('FELL', id, car, t); }
          const v = rig.vehicle; const p = v.currPos;
          const gap = p.y - terrainHeightAt(rig.stage.terrain, p.x, p.z);
          if (gap < 0.2 && logged < 8) { logged++; console.log('LOW', id, car, 't', t, 'gap', gap.toFixed(2), 'pos', p.x.toFixed(1), p.y.toFixed(1), p.z.toFixed(1), 's', rig.race.progress.s.toFixed(0), 'edge', rig.race.progress.edge.toFixed(1), 'spd', (v.speed * 3.6).toFixed(0), 'vy', v.vel.y.toFixed(1), 'contact', v.wheelContact.join(',')); }
          if (rig.race.phase === 'finished') { ms = rig.race.timeMs; break; }
        }
        laps++;
        res.push(`${g}/${bias.toFixed(1)}:${ms < 0 ? 'DNF@' + Math.round(rig.race.progress.s) : (ms / 1000).toFixed(1)}${resp ? ' r' + resp : ''}`);
      }
      console.log(id, car, 'falls', falls, 'minAbove', rig.minAboveTerrain.toFixed(2), res.join('  '));
      rig.dispose();
    }
  }
  console.log('laps', laps);
}, 600000);
