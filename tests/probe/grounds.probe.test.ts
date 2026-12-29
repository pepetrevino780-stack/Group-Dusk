// What the roads of each land are made of (share of their length). npm run probe -- grounds
import { it } from 'vitest';
import { generateStage } from '../../src/stage/stageGen';
import { CAREER_IDS, getStage } from '../../src/stage/stages';
it('grounds', () => {
  const land: Record<string, Record<string, number>> = {};
  for (const id of CAREER_IDS) {
    const d = generateStage(getStage(id));
    const l = (land[id.split('-')[0]!] ??= {});
    d.chunkGround.forEach((g, c) => (l[g] = (l[g] ?? 0) + (d.chunkEnd[c] ?? 0) - (d.chunkEnd[c - 1] ?? 0)));
  }
  for (const [k, l] of Object.entries(land)) {
    const all = Object.values(l).reduce((a, b) => a + b, 0);
    console.log(k.padEnd(9), Object.entries(l).sort((a, b) => b[1] - a[1]).map(([g, m]) => `${g} ${((100 * m) / all).toFixed(0)}%`).join('  '));
  }
}, 600_000);
