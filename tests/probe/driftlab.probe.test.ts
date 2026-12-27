// The drift laboratory: the owner's tests A-J on flat ground, in numbers. npm run probe -- driftlab [CARS=comet,vagn] [SURF=snow] [TRACE=1]
import { it } from 'vitest';
import { poseFromYaw } from '../../src/car/vehicle';
import type { CarId, Ground } from '../../src/types';
import { makeOpenSim } from '../helpers/sim';

const DEG = 180 / Math.PI;
const cars = (process.env['CARS'] ?? 'comet,vagn,kaze,lucciola').split(',') as CarId[];
const grounds = (process.env['SURF'] ?? 'snow,gravel,tarmac').split(',') as Ground[];
const V = Number(process.env['V'] ?? 20);

type Keys = (t: number, angle: number) => [steer: number, gas: number, brake: number, hand: boolean];
interface Row { t15: number; t30: number; max: number; mean: number; r: number; vMin: number; v1: number; shownMin: number; revS: number; gearMin: number; turned: number; t180: number; v180: number; driftS: number; ends: number; jerk: number }

it('drift lab', async () => {
  for (const g of grounds) for (const id of cars) {
    const sim = await makeOpenSim(id, g, true);
    const car = sim.car;
    const run = (v: number, ticks: number, keys: Keys, name = ''): Row => {
      car.reset(poseFromYaw(0, 1.2, 0, -Math.PI / 2));
      for (let t = 0; t < 30; t++) sim.tick(sim.input.set(0, 0));
      for (let t = 0; t < 1200 && car.speed < v; t++) sim.tick(sim.input.set(0, 1));
      const o: Row = { t15: -1, t30: -1, max: 0, mean: 0, r: 0, vMin: 99, v1: 0, shownMin: 99, revS: 0, gearMin: 9, turned: 0, t180: -1, v180: 0, driftS: 0, ends: 0, jerk: 0 };
      let head = Math.atan2(car.vel.z, car.vel.x);
      let yaw0 = 0;
      let was: number = 0;
      let arc = 0;
      let arcS = 0;
      let sum = 0;
      let n = 0;
      for (let t = 0; t < ticks; t++) {
        const [s, gas, brake, hand] = keys(t, car.slideAngle * DEG);
        sim.tick(sim.input.set(s, gas, brake, hand));
        const sp = car.vel.length();
        const a = Math.abs(car.slideAngle) * DEG;
        const h = Math.atan2(car.vel.z, car.vel.x);
        const dh = Math.atan2(Math.sin(h - head), Math.cos(h - head));
        head = h;
        o.turned += dh * DEG;
        if (o.t15 < 0 && a > 15) o.t15 = t / 60;
        if (o.t30 < 0 && a > 30) o.t30 = t / 60;
        if (o.t180 < 0 && Math.abs(o.turned) > 180) { o.t180 = t / 60; o.v180 = sp; }
        o.max = Math.max(o.max, a);
        o.vMin = Math.min(o.vMin, sp);
        o.shownMin = Math.min(o.shownMin, car.speed);
        o.gearMin = Math.min(o.gearMin, car.gear);
        if (car.speed < -0.5) o.revS += 1 / 60;
        if (t >= 30 && t < 90) { arc += Math.abs(dh); arcS += sp / 60; sum += a; n++; }
        if (car.driftDir !== 0) o.driftS += 1 / 60;
        if (was !== 0 && car.driftDir === 0) o.ends = t / 60;
        if (t > 0) o.jerk = Math.max(o.jerk, Math.abs(car.yawNow - yaw0) * 60);
        yaw0 = car.yawNow;
        was = car.driftDir;
        o.v1 = sp;
        if (process.env['TRACE'] === name && t % 6 === 0) console.log(name, 't', (t / 60).toFixed(1), 'v', sp.toFixed(1), 'shown', car.speed.toFixed(1), 'gear', car.gear, 'slide', (car.slideAngle * DEG).toFixed(0), 'yaw', car.yawNow.toFixed(2), 'dir', car.driftDir, 'hold', car.driftHold.toFixed(2));
      }
      o.r = arcS / Math.max(1e-3, arc);
      o.mean = sum / Math.max(1, n);
      return o;
    };
    const f = (x: number, d = 1): string => x.toFixed(d);
    const line = (name: string, o: Row): void => console.log(`  ${name.padEnd(26)} 15° ${f(o.t15, 2)}s 30° ${f(o.t30, 2)}s max ${f(o.max, 0)}° mean ${f(o.mean, 0)}° | r ${f(o.r)}m | v end ${f(o.v1)} min ${f(o.vMin)} shown min ${f(o.shownMin)} | 180° in ${f(o.t180, 2)}s at ${f(o.v180)} | drift ${f(o.driftS)}s ended ${f(o.ends, 2)} | gear≥${o.gearMin} R ${f(o.revS)}s jerk ${f(o.jerk, 0)}`);
    console.log(`\n=== ${g} ${id} (${car.def.cfg.drive}) from ${V} m/s`);
    line('A grip, full lock', run(V, 200, () => [1, 1, 0, false], 'A'));
    line('C tap 0.2 s, steer in', run(V, 200, (t) => [1, 1, 0, t < 12], 'C'));
    line('B hand held 0.8 s', run(V, 200, (t) => [1, 1, 0, t < 48], 'B'));
    line('B slow hairpin 13 m/s', run(13, 200, (t) => [1, 1, 0, t < 24], 'BS'));
    line('D half steer', run(V, 200, (t) => [t < 20 ? 1 : 0.4, 1, 0, t < 12], 'D4'));
    line('D hands off after 0.6 s', run(V, 200, (t) => [t < 36 ? 1 : 0, 1, 0, t < 12], 'D0'));
    line('E counter after 1 s', run(V, 160, (t) => [t < 60 ? 1 : t < 78 ? -1 : 0, 1, 0, t < 12], 'E'));
    line('E counter 0.15 s, back in', run(V, 160, (t) => [t < 60 ? 1 : t < 69 ? -1 : 1, 1, 0, t < 12], 'E2'));
    line('F lift off the gas', run(V, 160, (t) => [1, t < 40 ? 1 : 0, 0, t < 12], 'F'));
    line('G brake in the slide', run(V, 200, (t) => [1, t < 40 ? 1 : 0, t < 40 ? 0 : 1, t < 12], 'G'));
    line('J flick right-left', run(V, 220, (t) => [t < 50 ? 1 : t < 110 ? -1 : 0, 1, 0, t < 12 || (t >= 62 && t < 74)], 'J'));
    sim.dispose();
  }
}, 600000);
