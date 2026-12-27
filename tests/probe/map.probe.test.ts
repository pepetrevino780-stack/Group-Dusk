// Writes every stage's centre line and marks to /tmp/maps.json (drawn by tools). npm run probe -- map [STAGES=..]
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import * as C from '../../src/stage/courses';
import { probeStages } from '../helpers/probeStages';
import { compileCourse, type Leg } from '../../src/stage/course';

it('map', () => {
  const out: Record<string, unknown> = {};
  const loops = ['SAWMILL', 'SCORPION', 'IGLOO', 'QUARRY', 'LAKE', 'STADIUM'];
  for (const [name, legs] of Object.entries(C) as Array<[string, readonly Leg[]]>) {
    try {
      const c = compileCourse(legs, loops.includes(name), { widthM: 15, ground: 'gravel' });
      out[name] = { pts: c.pts.map((p) => [p.x, p.y, p.z]), marks: c.marks, closed: loops.includes(name) };
      console.log('MAP', name, c.marks.lengthM.toFixed(0), 'jumps', c.marks.jumps.map((j) => j.toFixed(0)).join(','));
    } catch (e) {
      console.log('MAP', name, 'ERR', (e as Error).message);
    }
  }
  if (process.env['DAYS']) {
    for (const k of Object.keys(out)) delete out[k];
    for (const p of probeStages()) out[p.def.id.slice(6)] = { pts: p.course!.pts.map((q) => [q.x, q.y, q.z]), marks: p.course!.marks, closed: false };
  }
  writeFileSync('/tmp/maps.json', JSON.stringify(out));
});
