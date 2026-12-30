// How the car answers the wheel, Sport next to Easy. npm run probe -- sport    env CARS, GROUND, KMH
//   lag: s until half of the full turn rate; full: s until 90%; deg: turned after 0.25 / 0.5 / 1 s of a key;
//   flick: s from pressing the other way until the car turns that way; stop: s after letting go until it runs straight;
//   slip: largest slide angle; g: steady cornering; spin: turned round
import { it } from 'vitest';
import { makeOpenSim } from '../helpers/sim';
import { emptyInput, smoothDigital } from '../../src/core/input';
import { helpedSteer } from '../../src/game/steerHelp';
import { ALL_CARS } from '../../src/types';
import type { CarId, Ground } from '../../src/types';

const DT = 1 / 60;
it('sport', async () => {
  const cars = (process.env['CARS']?.split(',') ?? ALL_CARS) as CarId[];
  const ground = (process.env['GROUND'] ?? 'gravel') as Ground;
  const sum: Record<string, number[]> = {};
  for (const car of cars) for (const easy of [true, false]) {
    const out: string[] = [];
    for (const kmh of (process.env['KMH'] ?? '60,100,140,180').split(',').map(Number)) {
      const s = await makeOpenSim(car, ground, easy);
      const v = s.car;
      const inp = emptyInput();
      let t = 0;
      while (v.speed * 3.6 < kmh && t++ < 2000) { inp.throttle = 1; s.tick(inp); }
      let d = 0;
      let turned = 0;
      const at: number[] = [];
      const yaw: number[] = [];
      let slip = 0;
      const run = (dir: number, n: number, f?: (k: number) => void): void => {
        for (let k = 1; k <= n; k++) {
          d = smoothDigital(d, dir, DT, v.tuning.keys);
          inp.steer = easy ? helpedSteer(d, 0, v.speed) : d;
          inp.throttle = 0.6;
          s.tick(inp);
          turned += -v.yawNow * DT * 57.3;
          slip = Math.max(slip, Math.abs(v.slideAngle) * 57.3);
          f?.(k);
        }
      };
      run(1, 72, (k) => { yaw.push(-v.yawNow); if (k === 15 || k === 30 || k === 60) at.push(turned); });
      const full = yaw.slice(42).reduce((a, b) => a + b, 0) / 30;
      const lag = (yaw.findIndex((y) => y > full * 0.5) + 1) * DT;
      const f90 = (yaw.findIndex((y) => y > full * 0.9) + 1) * DT;
      let flick = 0;
      run(-1, 60, (k) => { if (!flick && v.yawNow > full * 0.5) flick = k * DT; });
      let stop = 0;
      run(0, 90, (k) => { if (Math.abs(v.yawNow) > full * 0.12) stop = k * DT; });
      const g = (full * v.speed) / 9.81;
      out.push(`${kmh}: lag ${lag.toFixed(2)} full ${f90.toFixed(2)} deg ${at.map((x) => x.toFixed(0)).join('/')} flick ${flick.toFixed(2)} stop ${stop.toFixed(2)} slip ${slip.toFixed(0)} g ${g.toFixed(1)}`);
      const key = `${easy ? 'easy ' : 'sport'} ${String(kmh).padStart(3)}`;
      const m = (sum[key] ??= []);
      [lag, f90, at[0] ?? 0, at[1] ?? 0, at[2] ?? 0, flick || 1, stop, slip, g].forEach((x, i) => (m[i] = (m[i] ?? 0) + x / cars.length));
      s.dispose();
    }
    if (process.env['ALL']) console.log(`${car.padEnd(9)} ${easy ? 'easy ' : 'sport'} ${out.join('\n                ')}`);
  }
  console.log(`${ground}, mean of ${cars.length} cars\n` + Object.keys(sum).sort().map((k) => { const m = sum[k] ?? []; const n = (i: number, p = 2): string => (m[i] ?? 0).toFixed(p); return `${k} km/h  lag ${n(0)}  full ${n(1)}  deg ${n(2, 0)}/${n(3, 0)}/${n(4, 0)}  flick ${n(5)}  stop ${n(6)}  slip ${n(7, 0)}  g ${n(8, 1)}`; }).join('\n'));
}, 600000);
