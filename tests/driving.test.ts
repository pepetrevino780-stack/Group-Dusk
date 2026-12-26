// The driving model: engines and gears, brakes and grip per ground, drivetrains, drifts, nitro.
import { beforeAll, describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { Gearbox, torqueAt } from '../src/car/engine';
import { allCarDefs } from '../src/car/carDefs';
import { initRapier } from '../src/core/physics';
import { emptyInput } from '../src/core/input';
import { helpedSteer } from '../src/game/steerHelp';
import { makeOpenSim, type Sim } from './helpers/sim';
import type { CarId, Ground, InputState } from '../src/types';

beforeAll(() => initRapier());

const DT = 1 / 60;
const press = (o: Partial<InputState>): InputState => Object.assign(emptyInput(), o);

function reach(sim: Sim, kmh: number, max = 40): number {
  let t = 0;
  while (sim.car.speed * 3.6 < kmh && t < max) {
    sim.tick(press({ throttle: 1 }));
    t += DT;
  }
  return t;
}

describe('engines and gears', () => {
  it('pull hardest in their own part of the rev range', async () => {
    const best = (kind: Parameters<typeof torqueAt>[0]): number => {
      let at = 0;
      let top = 0;
      for (let r = 0; r <= 1; r += 0.01) if (torqueAt(kind, r) > top) [top, at] = [torqueAt(kind, r), r];
      return at;
    };
    expect(best('peaky')).toBeGreaterThan(best('v8'));
    for (const c of allCarDefs()) expect(CONFIG.drivetrain.torque[c.cfg.engine]).toBeDefined();
  });

  it('shift up as the car gathers speed, with a short gap in the push', async () => {
    const sim = await makeOpenSim('comet', 'gravel', true);
    let gear = 0;
    let ups = 0;
    let falls = 0;
    for (let t = 0; t < 60 * 12; t++) {
      sim.tick(press({ throttle: 1 }));
      const g = sim.car.gear;
      if (g < gear) falls++;
      if (g > gear && t > 0) ups++;
      gear = g;
    }
    expect(gear).toBeGreaterThanOrEqual(4);
    expect(falls).toBe(0);
    expect(ups).toBeGreaterThanOrEqual(3);
    // The cut itself: less push for a tenth of a second after a change.
    const box = new Gearbox('na');
    let shifted = 0;
    for (let v = 0; v < 45 && !shifted; v += 0.1) if (box.step(v, 45, true, 1, DT)) shifted = box.pull;
    for (let t = 0; t < 10; t++) box.step(12, 45, true, 1, DT);
    expect(shifted).toBeGreaterThan(0);
    expect(shifted).toBeLessThan(box.pull * 0.8);
    sim.dispose();
  });

  it('slow the car when you lift, more than on its own rolling', async () => {
    const sim = await makeOpenSim('comet', 'gravel', true);
    reach(sim, 90);
    const v = sim.car.speed;
    for (let t = 0; t < 60; t++) sim.tick(press({}));
    const lost = (v - sim.car.speed) * 3.6;
    expect(lost).toBeGreaterThan(5);
    expect(lost).toBeLessThan(16);
    sim.dispose();
  });
});

async function stopFrom100(ground: Ground): Promise<number> {
  const sim = await makeOpenSim('comet', ground, true);
  reach(sim, 100);
  const x = sim.car.currPos.clone();
  let t = 0;
  while (sim.car.speed > 0.5 && t++ < 60 * 12) sim.tick(press({ brake: 1 }));
  const m = sim.car.currPos.distanceTo(x);
  sim.dispose();
  return m;
}

/** Fastest steady yaw x speed (g) at full lock near 80 km/h. */
async function cornerG(car: CarId, ground: Ground): Promise<number> {
  const sim = await makeOpenSim(car, ground, true);
  reach(sim, 82);
  let sum = 0;
  let n = 0;
  for (let t = 0; t < 100; t++) {
    sim.tick(press({ throttle: 0.45, steer: 1 }));
    if (t < 50) continue;
    sum += Math.abs(sim.car.yawNow) * Math.abs(sim.car.speed);
    n++;
  }
  sim.dispose();
  return sum / n / 9.81;
}

describe('grounds', () => {
  it('stop in different distances: tarmac first, mud and snow last', async () => {
    const m = { tarmac: 0, gravel: 0, dirt: 0, mud: 0, snow: 0 };
    for (const g of ['tarmac', 'gravel', 'dirt', 'mud', 'snow'] as const) m[g] = await stopFrom100(g);
    expect(m.tarmac).toBeLessThan(m.gravel * 0.9);
    expect(m.gravel).toBeLessThan(m.mud * 0.9);
    expect(m.dirt).toBeLessThan(m.snow);
  }, 60_000);

  it('corner differently: tarmac holds more than gravel, gravel more than mud', async () => {
    const [t, g, m] = [await cornerG('comet', 'tarmac'), await cornerG('comet', 'gravel'), await cornerG('comet', 'mud')];
    expect(t).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(m);
  }, 60_000);
});

/** Handbrake into a slide and hold it: mean angle (deg), speed kept (0..1). */
async function drift(car: CarId, ground: Ground, gas: number): Promise<{ deg: number; kept: number }> {
  const sim = await makeOpenSim(car, ground, true);
  reach(sim, 95);
  const v0 = sim.car.speed;
  let sum = 0;
  let n = 0;
  for (let t = 0; t < 130; t++) {
    sim.tick(press({ throttle: gas, steer: 1, handbrake: t < 24 }));
    if (t < 60 || sim.car.driftDir === 0) continue;
    sum += Math.abs(sim.car.slideAngle) * (180 / Math.PI);
    n++;
  }
  const r = { deg: n ? sum / n : 0, kept: sim.car.speed / v0 };
  sim.dispose();
  return r;
}

describe('steering', () => {
  it('moves the car at speed: one second of a key turns it at least 27 degrees at 140 km/h', async () => {
    for (const car of ['comet', 'vagn', 'blitz'] as const) {
      const sim = await makeOpenSim(car, 'gravel', true);
      reach(sim, 140);
      let turned = 0;
      for (let t = 0; t < 60; t++) {
        sim.tick(press({ throttle: 0.6, steer: helpedSteer(1, 0, sim.car.speed) }));
        turned += Math.abs(sim.car.yawNow) * DT * (180 / Math.PI);
      }
      expect(turned, car).toBeGreaterThan(27);
      expect(turned, car).toBeLessThan(48); // not twitchy either
      expect(Math.abs(sim.car.slideAngle), car).toBeLessThan(0.2);
      sim.dispose();
    }
  }, 60_000);

  it('is never cut by the steering help on a straight', () => {
    for (const v of [10, 25, 45]) expect(helpedSteer(1, 0, v)).toBe(1);
  });
});

describe('drifts', () => {
  it('differ by drivetrain, and the gas opens or closes the slide', async () => {
    const rwd = await drift('lucciola', 'gravel', 1);
    const fwd = await drift('vagn', 'gravel', 1);
    expect(rwd.deg).toBeGreaterThan(fwd.deg + 6);
    expect(rwd.deg).toBeGreaterThan((await drift('lucciola', 'gravel', 0.4)).deg + 4);
    for (const d of [rwd, fwd]) {
      expect(d.deg).toBeLessThan(70); // held, not spun
      expect(d.kept).toBeLessThan(1.02); // never faster than you went in
    }
  }, 60_000);

  it('end on their own once you steer straight and lift', async () => {
    const sim = await makeOpenSim('comet', 'gravel', true);
    reach(sim, 95);
    for (let t = 0; t < 70; t++) sim.tick(press({ throttle: 1, steer: 1, handbrake: t < 24 }));
    let t = 0;
    while (Math.abs(sim.car.slideAngle) > 0.09 && t < 240) {
      sim.tick(press({}));
      t++;
    }
    expect(t * DT).toBeLessThan(1.6);
    // ...and it does not snap the other way.
    let other = 0;
    const side = Math.sign(sim.car.slideAngle);
    for (let k = 0; k < 60; k++) {
      sim.tick(press({}));
      other = Math.max(other, -side * sim.car.slideAngle);
    }
    expect(other).toBeLessThan(0.2);
    sim.dispose();
  });
});

describe('nitro', () => {
  it('builds up and fades instead of switching', async () => {
    const sim = await makeOpenSim('comet', 'gravel', true);
    reach(sim, 60);
    sim.car.nitro = 1;
    const up: number[] = [];
    for (let t = 0; t < 40; t++) {
      sim.tick(press({ throttle: 1, boost: true }));
      up.push(sim.car.boostLevel);
    }
    expect(up[2] ?? 1).toBeLessThan(0.3);
    expect(up[39] ?? 0).toBeGreaterThan(0.95);
    for (let k = 1; k < up.length; k++) expect((up[k] ?? 0) - (up[k - 1] ?? 0)).toBeLessThan(0.08);
    sim.tick(press({ throttle: 1 }));
    expect(sim.car.boostLevel).toBeGreaterThan(0.8);
    for (let t = 0; t < 30; t++) sim.tick(press({ throttle: 1 }));
    expect(sim.car.boostLevel).toBe(0);
    sim.dispose();
  });
});
