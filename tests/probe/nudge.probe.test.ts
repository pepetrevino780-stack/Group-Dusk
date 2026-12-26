// How far does the car move when you press a steering key? npm run probe -- nudge
import { it } from 'vitest';
import { makeOpenSim } from '../helpers/sim';
import { emptyInput, smoothDigital } from '../../src/core/input';
import { helpedSteer } from '../../src/game/steerHelp';

it('nudge', async () => {
  for (const car of ['comet', 'vagn', 'mule', 'lucciola', 'ferro', 'blitz', 'zero', 'kaze'] as const) {
    const out: string[] = [];
    for (const kmh of [60, 100, 140]) {
      const s = await makeOpenSim(car, 'gravel', true);
      const v = s.car;
      const inp = emptyInput();
      let t = 0;
      while (v.speed * 3.6 < kmh && t++ < 1500) { inp.throttle = 1; s.tick(inp); }
      const head = (): number => { const q = v.currQuat; return Math.atan2(2 * (q.x * q.z - q.w * q.y), 1 - 2 * (q.y * q.y + q.z * q.z)); };
      const h0 = head(); const x0 = v.currPos.x; const z0 = v.currPos.z;
      let d = 0; const at: string[] = [];
      for (let k = 1; k <= 60; k++) {
        d = smoothDigital(d, 1, 1 / 60);
        inp.steer = helpedSteer(d, 0, v.speed); inp.throttle = 0.6;
        s.tick(inp);
        if (k === 15 || k === 30 || k === 60) at.push(`${(Math.abs(head() - h0) * 57.3).toFixed(0)}deg ${Math.abs(-(v.currPos.x - x0) * Math.sin(h0) + (v.currPos.z - z0) * Math.cos(h0)).toFixed(1)}m`);
      }
      out.push(`${kmh}: ${at.join(' / ')}`);
      s.dispose();
    }
    console.log(`N ${car.padEnd(9)} ${out.join(' | ')}`);
  }
}, 120000);
