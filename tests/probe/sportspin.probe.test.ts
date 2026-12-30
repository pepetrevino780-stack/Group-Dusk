// Does Sport surprise anybody? Every car, rough hands: full gas out of slow bends, gas off in a fast bend, brakes in a
// bend, quick left-right-left, one tap of the handbrake. npm run probe -- sportspin    env CARS, GROUND, EASY=1
//   slip: largest slide angle; SPIN: past 75 deg; back: s after letting go of everything until it runs straight
import { it } from 'vitest';
import { makeOpenSim } from '../helpers/sim';
import { emptyInput, smoothDigital } from '../../src/core/input';
import { ALL_CARS } from '../../src/types';
import type { CarId, Ground } from '../../src/types';

const DT = 1 / 60;
type Move = (k: number) => [steer: number, gas: number, brake: number, hand: boolean];
const MOVES: Record<string, { kmh: number; f: Move }> = {
  gas40: { kmh: 40, f: () => [1, 1, 0, false] },
  gas80: { kmh: 80, f: () => [1, 1, 0, false] },
  lift: { kmh: 150, f: (k) => [1, k < 35 ? 1 : 0, 0, false] },
  brake: { kmh: 150, f: (k) => [1, k < 35 ? 1 : 0, k < 35 ? 0 : 1, false] },
  flicks: { kmh: 130, f: (k) => [Math.floor(k / 22) % 2 ? -1 : 1, 1, 0, false] },
  tap: { kmh: 90, f: (k) => [1, 1, 0, k > 8 && k < 18] },
};
it('spins', async () => {
  const cars = (process.env['CARS']?.split(',') ?? ALL_CARS) as CarId[];
  for (const ground of (process.env['GROUND'] ?? 'gravel,tarmac,snow').split(',') as Ground[]) {
    console.log(`== ${ground} ${process.env['EASY'] ? 'easy' : 'sport'}`);
    for (const car of cars) {
      const out: string[] = [];
      for (const [name, m] of Object.entries(MOVES)) {
        const s = await makeOpenSim(car, ground, !!process.env['EASY']);
        const v = s.car;
        const inp = emptyInput();
        for (let t = 0; v.speed * 3.6 < m.kmh && t < 2000; t++) { inp.throttle = 1; s.tick(inp); }
        let [d, slip, back] = [0, 0, 0];
        for (let k = 1; k <= 110; k++) {
          const [steer, gas, brake, hand] = m.f(k);
          d = smoothDigital(d, steer, DT, v.tuning.keys);
          inp.steer = d; inp.throttle = gas; inp.brake = brake; inp.handbrake = hand;
          s.tick(inp);
          if (v.speed > 5) slip = Math.max(slip, Math.abs(v.slideAngle) * 57.3);
        }
        for (let k = 1; k <= 180; k++) {
          d = smoothDigital(d, 0, DT, v.tuning.keys);
          inp.steer = d; inp.throttle = 0.5; inp.brake = 0; inp.handbrake = false;
          s.tick(inp);
          if (v.speed > 5) slip = Math.max(slip, Math.abs(v.slideAngle) * 57.3);
          if (Math.abs(v.yawNow) > 0.08 || Math.abs(v.slideAngle) > 0.05) back = k * DT;
        }
        out.push(`${name} ${slip.toFixed(0)}${slip > 75 ? ' SPIN' : ''} ${back.toFixed(1)}`);
        s.dispose();
      }
      console.log(car.padEnd(10) + out.join(' | '));
    }
  }
}, 600000);
