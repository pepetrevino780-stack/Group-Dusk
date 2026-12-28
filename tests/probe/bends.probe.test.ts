// The tight bends of every stage: radius, how far they turn, ground, road width. npm run probe -- bends
import { it } from 'vitest';
import { generateStage } from '../../src/stage/stageGen';
import { probeStages } from '../helpers/probeStages';
import { groundAt } from '../../src/game/ai/aiSetup';
import { CONFIG } from '../../src/config';

it('bends', () => {
  const ds = CONFIG.stage.sampleM;
  const hist: Record<string, number> = {};
  for (const p of probeStages()) {
    const d = generateStage(p);
    const out: string[] = [];
    for (let i = 0; i < d.count; i++) {
      const c = d.curvature[i] ?? 0;
      if (Math.abs(c) < 1 / 60) continue;
      let [j, ang, tight] = [i, 0, 0];
      while (j < d.count && Math.abs(d.curvature[j] ?? 0) > 1 / 60 && (d.curvature[j] ?? 0) > 0 === c > 0) { ang += Math.abs(d.curvature[j] ?? 0) * ds; tight = Math.max(tight, Math.abs(d.curvature[j] ?? 0)); j++; }
      const deg = (ang * 180) / Math.PI;
      const r = 1 / tight;
      if (deg > 40) { out.push(`${c > 0 ? 'L' : 'R'}${deg.toFixed(0)}/r${r.toFixed(0)}/w${(d.width[(i + j) >> 1] ?? 0).toFixed(0)}${groundAt(d, (i + j) >> 1)[0]}`); const k = `${Math.floor(r / 5) * 5}`; hist[k] = (hist[k] ?? 0) + 1; }
      i = j;
    }
    console.log(`BENDS ${p.def.id.padEnd(11)} ${out.join(' ')}`);
  }
  console.log('HIST', JSON.stringify(hist));
});
