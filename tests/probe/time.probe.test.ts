// How long does each step of building a track take? npm run probe -- time
import { it } from 'vitest';
import { getStage } from '../../src/stage/stages';
import { generateStage } from '../../src/stage/stageGen';
import { generateStageGeometry } from '../../src/stage/stagePhysics';
it('time', () => {
  for (let k = 0; k < 2; k++) for (const id of ['forest-05', 'snow-05', 'desert-02', 'snow-02']) {
    const p = getStage(id);
    let t = performance.now();
    generateStage(p);
    const a = performance.now() - t;
    t = performance.now();
    const g = generateStageGeometry(p);
    console.log('TIME', id, 'layout', a.toFixed(0), 'all', (performance.now() - t).toFixed(0), 'terrain', g.terrain.ncols, 'x', g.terrain.nrows, 'cell', g.terrain.cell.toFixed(1), 'trees', g.trees.count);
  }
}, 60000);
