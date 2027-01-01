import { it } from 'vitest';
import { generateStageGeometry } from '../../src/stage/stagePhysics';
import { STAGES, getStage } from '../../src/stage/stages';
it('zones', () => {
  for (const s of STAGES) {
    const g = generateStageGeometry(getStage(s.def.id));
    const G = g.events.groups;
    console.log('Z', s.def.id.padEnd(13), 'cell', g.terrain.cell, 'len', Math.round(g.data.lengthM), 'stands', G.filter((x) => x.people[0]?.sits).length, 'zones', G.filter((x) => !x.people[0]?.sits).length, 'people', G.reduce((a, x) => a + x.people.length, 0), 'corners', g.data.notes.filter((n) => n.dir !== 'S' && n.severity <= 3).length, 'jumps', g.data.params.jumps.length);
  }
});
