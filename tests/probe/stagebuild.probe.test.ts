import { it } from 'vitest';
import { generateStageGeometry } from '../../src/stage/stagePhysics';
import { STAGES } from '../../src/stage/stages';
import { treeHasCollider } from '../../src/stage/decoration';
it('stage build stats', () => {
  for (const p of STAGES) {
    const t0 = performance.now();
    const g = generateStageGeometry(p);
    const ms = performance.now() - t0;
    let cols = 0;
    for (let i = 0; i < g.trees.count; i++) if (treeHasCollider(g.trees, i)) cols++;
    const t = g.terrain;
    console.log(p.def.id, 'ms', ms.toFixed(0), 'terrain', t.ncols, 'x', t.nrows, 'cell', t.cell.toFixed(2), 'h', t.minH.toFixed(1), t.maxH.toFixed(1), 'trees', g.trees.count, 'treeCols', cols, 'bales', g.bales.length, 'posts', g.posts.length, 'roadChunks', g.road.length);
  }
});
