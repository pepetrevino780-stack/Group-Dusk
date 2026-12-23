// Writes every stage's plan and height profile to /tmp/maps.json (npm run probe -- maps).
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { STAGES } from '../../src/stage/stages';
import { generateStage } from '../../src/stage/stageGen';

it('maps', () => {
  const out = STAGES.map((p) => {
    try {
      const d = generateStage(p);
      let minR = Infinity;
      for (const c of d.curvature) minR = Math.min(minR, 1 / Math.max(1e-6, Math.abs(c)));
      const g = Math.max(...Array.from(d.grade, Math.abs));
      console.log('MAP', p.def.id, 'len', d.lengthM.toFixed(0), 'min radius', minR.toFixed(1), 'height', (d.bounds.maxY - d.bounds.minY).toFixed(0), 'max grade', (g * 100).toFixed(0) + '%', 'notes', d.notes.length);
      return { id: p.def.id, name: p.name, x: Array.from(d.pos.filter((_, i) => i % 3 === 0)), y: Array.from(d.pos.filter((_, i) => i % 3 === 1)), z: Array.from(d.pos.filter((_, i) => i % 3 === 2)), closed: d.closed };
    } catch (e) {
      console.log('MAP', p.def.id, String(e));
      return null;
    }
  });
  writeFileSync('/tmp/maps.json', JSON.stringify(out));
});
