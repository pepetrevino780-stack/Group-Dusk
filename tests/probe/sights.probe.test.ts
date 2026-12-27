// Which landmarks a driver sees, for how many metres of road. npm run probe -- sights
import { describe, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { sightM } from '../../src/stage/sight';
import { generateStageGeometry } from '../../src/stage/stagePhysics';
import { STAGES } from '../../src/stage/stages';
import { getStage } from '../../src/stage/stages';

describe('sights', () => {
  it('prints', () => {
    for (const s of STAGES) {
      const t0 = performance.now();
      const g = generateStageGeometry(getStage(s.def.id));
      const ms = performance.now() - t0;
      console.log('SEEN', s.def.id.padEnd(13), `${Math.round(ms)}ms`, 'trees', g.trees.count, 'low', g.lowPlants.count, 'far', g.farPlants.count, 'rivers', g.scenery.rivers.length, 'lakes', g.scenery.lakes.length, 'back', g.scenery.back.length, 'props', g.events.props.length, 'rows', g.events.rows.length, '|', g.scenery.marks.map((m) => `${m.kind}:${sightM(g, m, Math.min(300, (CONFIG.weather[g.data.params.weather ?? 'clear'].fog?.[1] ?? 900) * 0.8))}`).join(' '));
    }
  });
});
