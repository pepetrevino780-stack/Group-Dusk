// Where do the rivals plan to slow down? npm run probe -- plan
import { it } from 'vitest';
import { STAGES } from '../../src/stage/stages';
import { generateStage } from '../../src/stage/stageGen';
import { planDriver, bestTyre } from '../../src/game/ai/aiSetup';
import { defaultSetup } from '../../src/car/setup';
import { CONFIG } from '../../src/config';

it('plan', () => {
  for (const p of STAGES) {
    const d = generateStage(p);
    const pl = planDriver(d, { ...defaultSetup('comet'), tyre: bestTyre(d) }, { gripUse: 1 });
    const v = [...pl.profile].slice(250).sort((a, b) => a - b);
    const q = (x: number): string => (v[Math.floor(x * (v.length - 1))] ?? 0).toFixed(1);
    let worst = 250;
    for (let i = 250; i < d.count; i++) if ((pl.profile[i] ?? 0) < (pl.profile[worst] ?? 0)) worst = i;
    console.log('PLAN', p.def.id.padEnd(12), 'vmax', CONFIG.cars.comet.vmax, 'min', q(0), '10%', q(0.1), '30%', q(0.3), 'median', q(0.5), '| slowest at', (d.dist[worst] ?? 0).toFixed(0), 'R', (1 / Math.abs(pl.line.curvature[worst] ?? 1)).toFixed(0), 'vcurv', (d.vcurv[worst] ?? 0).toFixed(4), 'mu', (pl.muScale[worst] ?? 0).toFixed(2), 'jumps', d.jumps.join(','));
  }
}, 60000);
