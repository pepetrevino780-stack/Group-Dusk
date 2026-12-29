// How the first nine cars drive and look, in a few numbers: anything that changes them by accident changes these.
import { emptyInput } from '../../src/core/input';
import { buildCarModel } from '../../src/car/carModel';
import { defaultLook } from '../../src/car/setup';
import type { CarId, Ground, InputState } from '../../src/types';
import { makeOpenSim } from './sim';

export const FIRST_NINE: readonly CarId[] = ['comet', 'vagn', 'lucciola', 'mule', 'ferro', 'blitz', 'zero', 'kaze', 'leggenda'];
export const OLD_GROUNDS: readonly Ground[] = ['tarmac', 'gravel', 'loose', 'snow', 'mud'];

/** 11 s of gas, bends, a handbrake slide, nitro, lifting and braking; where the car ends up. */
export async function drivePrint(id: CarId, ground: Ground, easy: boolean): Promise<string> {
  const sim = await makeOpenSim(id, ground, easy);
  const i: InputState = emptyInput();
  for (let t = 0; t < 660; t++) {
    const s = t / 60;
    i.throttle = s < 6.5 || s > 8.5 ? 1 : 0;
    i.steer = s < 2 ? 0 : s < 3.5 ? 1 : s < 5 ? -0.6 : s < 6.5 ? 0.9 : s < 7.6 ? -1 : 0.3;
    i.handbrake = s > 4.9 && s < 5.4;
    i.boost = s > 3 && s < 4.2;
    i.brake = s > 7.7 && s < 8.5 ? 1 : 0;
    sim.tick(i);
  }
  const c = sim.car;
  const out = [c.currPos.x, c.currPos.z, c.currQuat.y, c.speed, c.nitro].map((v) => v.toFixed(3)).join(' ');
  sim.dispose();
  return out;
}

/** Sum over all points of a model (with a few body parts bolted on as well). */
export function shapePrint(id: CarId): string {
  const out: string[] = [];
  for (const kit of [undefined, { flares: 'wide', front: 'bullbar', wing: 'double', lights: 'bar', roof: 'rack' }] as const) {
    const b = buildCarModel(id, defaultLook(id).rimId, 1, kit);
    let n = 0;
    let sum = 0;
    for (const g of b.geometries) {
      const p = g.getAttribute('position').array;
      n += p.length;
      for (let k = 0; k < p.length; k++) sum = (sum + (p[k] ?? 0) * ((k % 97) + 1)) % 1e6;
      g.dispose();
    }
    out.push(`${n} ${sum.toFixed(1)}`);
  }
  return out.join(' / ');
}
