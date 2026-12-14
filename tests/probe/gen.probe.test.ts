import { it } from 'vitest';
import { generateStage } from '../../src/stage/stageGen';
import { STAGES } from '../../src/stage/stages';
it('gen', () => {
  for (const p of STAGES) {
    const t0 = performance.now();
    const d = generateStage(p);
    const ms = performance.now() - t0;
    console.log(p.def.id, 'len', d.lengthM.toFixed(0), 'n', d.count, 'attempts', d.attempts, 'ms', ms.toFixed(1), 'gates', d.gates.map(g => Math.round(d.dist[g] ?? 0)).join(','), 'bounds', JSON.stringify(d.bounds, (_k, v) => typeof v === 'number' ? Math.round(v) : v));
    console.log('  notes', d.notes.map(n => `${Math.round(n.distanceM)}:${n.dir}${n.severity}${n.extras.length ? '(' + n.extras.join(',') + ')' : ''}`).join(' '));
    let maxBank = 0, maxGrade = 0;
    for (let i = 0; i < d.count; i++) { maxBank = Math.max(maxBank, Math.abs(d.bank[i] ?? 0)); maxGrade = Math.max(maxGrade, Math.abs(d.grade[i] ?? 0)); }
    console.log('  maxBank deg', (maxBank * 180 / Math.PI).toFixed(1), 'maxGrade', maxGrade.toFixed(3));
  }
});
