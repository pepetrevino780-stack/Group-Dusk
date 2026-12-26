// Where does the ground show through an alternative path? npm run probe -- poke
import { it } from 'vitest';
import { generateStageGeometry } from '../../src/stage/stagePhysics';
import { STAGES } from '../../src/stage/stages';
import { terrainHeightAt } from '../../src/stage/terrain';
import { makeRoadHit } from '../../src/stage/roadIndex';

it('poke', () => {
  for (const p of STAGES) {
    const g = generateStageGeometry(p);
    const hit = makeRoadHit();
    g.sides.forEach((s, k) => {
      const c = s.chunk;
      let n = 0, worst = 0, where = '';
      for (let i = 0; i < s.line.count; i++) for (const [a, b, f] of [[1, 2, 0.02], [1, 2, 0.25], [1, 2, 0.5], [1, 2, 0.75], [1, 2, 0.98]] as const) {
        const q = (j: number, o: number): number => c.positions[(i * 4 + j) * 3 + o] ?? 0;
        const x = q(a, 0) + (q(b, 0) - q(a, 0)) * f, y = q(a, 1) + (q(b, 1) - q(a, 1)) * f, z = q(a, 2) + (q(b, 2) - q(a, 2)) * f;
        const over = terrainHeightAt(g.terrain, x, z) - y;
        g.index.nearest(x, z, 90, hit);
        const e = hit.dist - hit.width / 2;
        if (over > 0 && e > 0.3) { n++; if (over > worst) { worst = over; where = `i ${i}/${s.line.count} f ${f} edge ${e.toFixed(1)} s ${hit.s.toFixed(0)}`; } }
      }
      if (n) console.log('POKE', p.def.id, k, s.def.kind, 'cell', g.terrain.cell.toFixed(1), 'points', n, 'worst', worst.toFixed(2), where);
    });
  }
}, 200000);
