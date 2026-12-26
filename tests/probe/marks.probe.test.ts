// Notes, zones, barriers and boulders of a stage. STAGES=desert-02 npm run probe -- marks
import { it } from 'vitest';
import { generateStage } from '../../src/stage/stageGen';
import { getStage } from '../../src/stage/stages';
it('marks', () => { for (const id of (process.env['STAGES'] ?? 'desert-02').split(',')) { const d = generateStage(getStage(id)); const m = d.params.course?.marks; console.log('MARKS', id, d.notes.map((n) => `${n.dir}${n.severity}${n.extras.length ? '(' + n.extras.join('+') + ')' : ''}@${n.distanceM.toFixed(0)}`).join(' '), '\n zones', m?.zones.map((z) => `${z.kind} ${z.from.toFixed(0)}-${z.to.toFixed(0)}`).join(', '), '\n rocks', m?.barriers.map((b) => `${b.kind}${b.side} ${b.from.toFixed(0)}-${b.to.toFixed(0)}`).join(', '), '\n boulders', m?.boulders.map((b) => `${b.side}${b.s.toFixed(0)}`).join(' '), 'jumps', d.jumps.map((j) => j.toFixed(0)).join(' '), 'gates', d.gates.map((g) => d.dist[g]?.toFixed(0)).join(' '), 'sides', d.params.def.id); } });
