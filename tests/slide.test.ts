// The owner's drift tests A-K (NOTES "Slides you hold yourself"): flat ground in numbers, plus a real hairpin stage.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CONFIG } from '../src/config';
import { createPhysicsWorld, initRapier } from '../src/core/physics';
import { poseFromYaw, type Vehicle } from '../src/car/vehicle';
import { defaultSetup } from '../src/car/setup';
import { driftMaxAngle, scrubAt, steerForShare, turnShare } from '../src/car/drift';
import { defFor } from '../src/car/carDefs';
import { DriftScore } from '../src/game/driftScore';
import { Opponent } from '../src/game/ai/opponent';
import { bestTyre } from '../src/game/ai/aiSetup';
import { grudgeEntry, matchCars } from '../src/game/field';
import { buildStagePhysics } from '../src/stage/stagePhysics';
import { generateStage } from '../src/stage/stageGen';
import { getStage } from '../src/stage/stages';
import { slideRoom } from '../src/game/steerHelp';
import type { CarId, Ground } from '../src/types';
import { makeOpenSim, type Sim } from './helpers/sim';

const DEG = 180 / Math.PI;
const STEP = CONFIG.physics.step;
type Keys = (t: number) => { steer?: number; gas?: number; brake?: number; hand?: boolean };

interface Look { t: number; car: Vehicle; turned: number; speed: number; deg: number; signed: number }

/** Up to speed `v` on open ground, then these keys for `ticks`; `see` after every tick. */
async function slide(id: CarId, g: Ground, v: number, ticks: number, keys: Keys, see: (l: Look) => void = () => {}): Promise<Look> {
  const sim: Sim = await makeOpenSim(id, g, true);
  const car = sim.car;
  car.reset(poseFromYaw(0, 1.2, 0, -Math.PI / 2));
  for (let t = 0; t < 1500 && (t < 30 || car.speed < v); t++) sim.tick(sim.input.set(0, t < 30 ? 0 : 1));
  let head = Math.atan2(car.vel.z, car.vel.x);
  const l: Look = { t: 0, car, turned: 0, speed: 0, deg: 0, signed: 0 };
  for (let t = 0; t < ticks; t++) {
    const k = keys(t);
    sim.tick(sim.input.set(k.steer ?? 0, k.gas ?? 1, k.brake ?? 0, k.hand ?? false));
    const h = Math.atan2(car.vel.z, car.vel.x);
    l.t = t;
    l.turned += Math.abs(Math.atan2(Math.sin(h - head), Math.cos(h - head))) * DEG;
    head = h;
    l.speed = car.vel.length();
    l.signed = car.slideAngle * DEG;
    l.deg = Math.abs(l.signed);
    see(l);
  }
  sim.dispose();
  return l;
}

const tap = (t: number): boolean => t < 12;
/** Mean radius (m) and cornering (m/s^2) over the ticks 35..75 at about this speed. */
async function arc(id: CarId, g: Ground, v: number, hand: boolean): Promise<{ r: number; lat: number }> {
  let [a, d, from] = [0, 0, 0];
  await slide(id, g, v, 75, (t) => ({ steer: 1, hand: hand && tap(t) }), (l) => {
    if (l.t === 35) from = l.turned;
    if (l.t > 35) d += l.speed * STEP;
    a = l.turned - from;
  });
  const r = d / (a / DEG);
  return { r, lat: (d / (39 * STEP)) ** 2 / r };
}

describe('A normal cornering', () => {
  it('stays on its tyres without the handbrake', async () => {
    for (const g of ['snow', 'gravel', 'tarmac'] as const) {
      let worst = 0;
      const l = await slide('comet', g, 20, 120, () => ({ steer: 1 }), (x) => (worst = Math.max(worst, x.deg)));
      expect(worst, g).toBeLessThan(12);
      expect(l.car.driftDir).toBe(0);
    }
  }, 60_000);
});

describe('B hairpins', () => {
  it('a slide goes round slow corners tighter than grip, fast ones not', async () => {
    for (const g of ['snow', 'gravel'] as const) for (const id of ['comet', 'vagn', 'kaze'] as const) {
      expect((await arc(id, g, 15, true)).r, `${id} ${g} slow`).toBeLessThan((await arc(id, g, 15, false)).r * 0.9);
      expect((await arc(id, g, 38, true)).lat, `${id} ${g} fast`).toBeLessThan((await arc(id, g, 38, false)).lat);
    }
  }, 120_000);

  it('takes more angle the slower the corner', () => {
    const c = defFor(defaultSetup('comet')).cfg;
    expect(driftMaxAngle(14, c, 1, 1, false)).toBeGreaterThan(driftMaxAngle(40, c, 1, 1, false) + 15);
    expect(driftMaxAngle(14, c, 1.2, 1, true)).toBeLessThanOrEqual(CONFIG.drift.angleMax);
  });
});

describe('C initiation', () => {
  it('answers at once and builds up, it does not snap round', async () => {
    for (const g of ['snow', 'gravel', 'tarmac'] as const) for (const id of ['comet', 'vagn', 'kaze'] as const) {
      let [first, yaw, jolt] = [-1, 0, 0];
      await slide(id, g, 20, 60, (t) => ({ steer: 1, hand: tap(t) }), (l) => {
        if (first < 0 && l.deg > 15) first = l.t / 60;
        if (l.t > 0) jolt = Math.max(jolt, Math.abs(l.car.yawNow - yaw));
        yaw = l.car.yawNow;
      });
      expect(first, `${id} ${g}`).toBeGreaterThan(0.1);
      expect(first, `${id} ${g}`).toBeLessThan(0.29);
      expect(jolt, `${id} ${g}`).toBeLessThan(1.1); // rad/s in one tick
    }
  }, 120_000);
});

describe('D angle', () => {
  it('follows the steering all the way: in opens it, half holds less, in again opens it again', async () => {
    const at: Record<number, number> = {};
    await slide('comet', 'gravel', 22, 200, (t) => ({ steer: t < 50 ? 1 : t < 110 ? 0.45 : 1, hand: tap(t) }), (l) => (at[l.t] = l.deg));
    expect(at[49]).toBeGreaterThan(38);
    expect(at[109]).toBeLessThan(at[49]! - 12);
    expect(at[109]).toBeGreaterThan(10);
    expect(at[180]).toBeGreaterThan(at[109]! + 12);
  }, 60_000);

  it('lifting off brings a rear-driven car back, the handbrake throws it out', async () => {
    const run = (gas: number, hand: boolean): Promise<Look> => slide('lucciola', 'gravel', 22, 80, (t) => ({ steer: 1, gas: t < 35 ? 1 : gas, hand: tap(t) || (hand && t > 35) }));
    const [plain, lift, hand] = [await run(1, false), await run(0, false), await run(1, true)];
    expect(lift.deg).toBeLessThan(plain.deg - 10);
    expect(hand.deg).toBeGreaterThan(plain.deg);
  }, 60_000);
});

describe('E opposite lock', () => {
  it('catches the slide without throwing the car the other way', async () => {
    for (const id of ['comet', 'vagn', 'kaze', 'lucciola'] as const) {
      let past = 0;
      const l = await slide(id, 'snow', 20, 170, (t) => ({ steer: t < 60 ? 1 : t < 85 ? -1 : 0, hand: tap(t) }), (x) => {
        if (x.t > 60) past = Math.max(past, x.signed); // turning right: the slide is negative
      });
      expect(past, id).toBeLessThan(9);
      expect(l.deg, id).toBeLessThan(5);
      expect(l.car.driftDir, id).toBe(0);
    }
  }, 60_000);
});

describe('F speed', () => {
  it('a tidy slide keeps most of its speed through 180 degrees, a wild one less', async () => {
    const at180 = async (g: Ground, wild: boolean): Promise<number> => {
      let v = 0;
      await slide('comet', g, 20, 260, (t) => ({ steer: 1, hand: wild ? t < 90 : tap(t) }), (l) => { if (!v && l.turned > 180) v = l.speed; });
      return v / 20;
    };
    for (const [g, least] of [['gravel', 0.88], ['tarmac', 0.88], ['snow', 0.74]] as const) {
      const tidy = await at180(g, false);
      expect(tidy, g).toBeGreaterThan(least);
      expect(tidy, g).toBeLessThan(1.02);
      expect(await at180(g, true), g).toBeLessThan(tidy - 0.05);
    }
    expect(scrubAt(1, 1, 35)).toBeGreaterThan(scrubAt(1, 1, 20) * 1.3); // taken too fast it slows down
  }, 60_000);
});

describe('G reverse', () => {
  it('never comes in while the car moves, also with the brake held in a slide; and waits a moment', async () => {
    let [bad, stood, since] = [0, -1, -1];
    await slide('comet', 'snow', 18, 420, (t) => ({ steer: 1, gas: t < 40 ? 1 : 0, brake: t < 40 ? 0 : 1, hand: tap(t) }), (l) => {
      if (l.car.reversing && since < 0) since = l.t;
      if (stood < 0 && l.speed < 0.4) stood = l.t;
      if (l.car.reversing && since === l.t && l.speed > 1) bad++;
    });
    expect(bad).toBe(0);
    expect(stood).toBeGreaterThan(40);
    expect(since - stood).toBeGreaterThan(6);
  }, 60_000);

  it('a car pushed backwards is not in reverse, and the brake stops it', async () => {
    const sim = await makeOpenSim('comet', 'gravel', true);
    sim.car.reset(poseFromYaw(0, 0.75, 0, 0));
    for (let t = 0; t < 20; t++) sim.tick(sim.input.set(0, 0));
    sim.car.chassis.setLinvel({ x: -9, y: 0, z: 0 }, true);
    let fastest = 0;
    for (let t = 0; t < 40; t++) {
      sim.tick(sim.input.set(0, 0, 1));
      fastest = Math.max(fastest, sim.car.vel.length());
      expect(sim.car.reversing).toBe(false);
    }
    expect(fastest).toBeLessThan(9.2);
    expect(sim.car.vel.length()).toBeLessThan(6);
    // From standing still the brake is reverse at once, as ever
    for (let t = 0; t < 240; t++) sim.tick(sim.input.set(0, 0));
    for (let t = 0; t < 70; t++) sim.tick(sim.input.set(0, 0, 1));
    expect(sim.car.reversing).toBe(true);
    expect(sim.car.speed).toBeLessThan(-2);
    sim.tick(sim.input.set(0, 1));
    expect(sim.car.reversing).toBe(false);
    sim.dispose();
  }, 60_000);
});

describe('H recovery', () => {
  it('grip comes back little by little, sooner on asphalt than on snow, and nothing snaps', async () => {
    const back: Record<string, number> = {};
    for (const g of ['snow', 'gravel', 'tarmac'] as const) {
      let [yaw, jolt, ended, bites] = [0, 0, -1, -1];
      await slide('comet', g, 20, 260, (t) => ({ steer: t < 60 ? 1 : 0, hand: tap(t) }), (l) => {
        if (l.t > 60) jolt = Math.max(jolt, Math.abs(l.car.yawNow - yaw));
        yaw = l.car.yawNow;
        if (ended < 0 && l.t > 60 && l.car.driftDir === 0) ended = l.t;
        if (bites < 0 && ended > 0 && l.car.loose === 0) bites = l.t;
      });
      expect(jolt, g).toBeLessThan(0.5);
      expect(bites - ended, g).toBeGreaterThan(8);
      back[g] = bites - 60;
    }
    expect(back['tarmac']!).toBeLessThan(back['gravel']!);
    expect(back['gravel']!).toBeLessThan(back['snow']!);
  }, 60_000);
});

describe('I grounds', () => {
  it('the same corner is three different slides on snow, gravel and asphalt', async () => {
    const m: Record<string, { deg: number; r: number }> = {};
    for (const g of ['snow', 'gravel', 'tarmac'] as const) m[g] = { deg: (await slide('comet', g, 20, 70, (t) => ({ steer: 1, hand: tap(t) }))).deg, r: (await arc('comet', g, 20, true)).r };
    expect(m['snow']!.deg).toBeGreaterThan(m['gravel']!.deg + 3);
    expect(m['gravel']!.deg).toBeGreaterThan(m['tarmac']!.deg + 5);
    expect(m['snow']!.r).toBeGreaterThan(m['gravel']!.r * 1.1);
    expect(m['gravel']!.r).toBeGreaterThan(m['tarmac']!.r * 1.1);
  }, 60_000);
});

describe('J corner after corner', () => {
  it('handbrake and the other way swings straight over, and it stays in hand', async () => {
    for (const id of ['comet', 'vagn', 'kaze', 'lucciola'] as const) {
      let [right, left, most] = [0, 0, 0];
      const l = await slide(id, 'snow', 22, 260, (t) => ({ steer: t < 50 ? 1 : t < 110 ? -1 : 0, hand: tap(t) || (t >= 52 && t < 66) }), (x) => {
        if (x.t < 55) right = Math.max(right, -x.signed);
        else if (x.t < 125) left = Math.max(left, x.signed);
        most = Math.max(most, x.deg);
      });
      expect(right, id).toBeGreaterThan(28);
      expect(left, id).toBeGreaterThan(28);
      expect(most, id).toBeLessThan(75);
      expect(l.deg, id).toBeLessThan(5);
    }
  }, 60_000);
});

describe('K on the road', () => {
  it('sliding through the snow hairpins stays on the road and is quicker than gripping', async () => {
    await initRapier();
    const time: number[] = [];
    for (const drift of [0, 1]) {
      const pw = createPhysicsWorld();
      const stage = buildStagePhysics(pw, getStage('snow-02'));
      const f = grudgeEntry('silas', 0, { key: 'snow-02', pace: [1, 1], tyre: bestTyre(stage.data) });
      matchCars([f], defaultSetup('comet'));
      const o = new Opponent({ pw, stage, scene: new THREE.Scene(), ...f, gripUse: 1, drift, explore: 0, tier: 2, ghost: false, rubber: false, grid: stage.spawn, nitro: true });
      let [t, out, resets] = [0, -99, 0];
      for (; t < 120 * 60 && !o.finished; t++) {
        o.savePrev();
        o.fixedUpdate(true, t, o.position, o.u, true, o.u);
        pw.world.step(pw.eventQueue);
        const was = o.u;
        o.postPhysics(t + 1, true);
        if (was - o.u > 5) resets++;
        if (o.vehicle!.driftDir !== 0) out = Math.max(out, Math.abs(o.lateral) - o.halfRoad);
      }
      if (drift) {
        expect(o.drifts).toBeGreaterThan(4);
        expect(out).toBeLessThan(0.5);
      }
      expect(resets).toBe(0);
      time.push(t / 60);
      o.dispose();
      stage.dispose();
      pw.world.free();
    }
    expect(time[1]!).toBeLessThan(time[0]! - 1);
  }, 120_000);
});

describe('the corner decides too', () => {
  it('a wide bend opens the slide less than a hairpin', async () => {
    const run = async (tight: number): Promise<number> => (await slide('lucciola', 'gravel', 22, 70, (t) => ({ steer: 1, hand: tap(t) }), (l) => (l.car.mods.tight = tight))).deg;
    expect(await run(0)).toBeLessThan((await run(1)) - 8);
  }, 60_000);

  it('knows hairpins from open bends, and leaves the inside edge alone', () => {
    const d = generateStage(getStage('snow-02'));
    const out = { tight: 0, pullMax: 0 };
    const at = (i: number, dir: number, lateral: number, turnIn: number, room = 1): typeof out => {
      const [tx, tz] = [d.tan[i * 3]!, d.tan[i * 3 + 2]!];
      const [c, s] = [Math.cos(turnIn * dir), Math.sin(turnIn * dir)];
      slideRoom(d, d.curvature, i, lateral, 20 * (tx * c - tz * s), 20 * (tz * c + tx * s), dir, room, out);
      return { ...out };
    };
    let hair = 0;
    for (let i = 0; i < d.count; i++) if (Math.abs(d.curvature[i]!) > Math.abs(d.curvature[hair]!)) hair = i;
    const dir = d.curvature[hair]! > 0 ? -1 : 1;
    expect(at(hair, dir, 0, 0).tight).toBeGreaterThan(0.95);
    expect(at(10, 1, 0, 0).tight).toBeLessThan(0.3);
    // In the middle of the road: plenty. On the inside and still turning in: no more pull. A path leaves here: no limit
    expect(at(hair, dir, 0, 0).pullMax).toBeGreaterThan(30);
    expect(at(hair, dir, dir * 5, 0.4).pullMax).toBeLessThan(5);
    expect(at(hair, dir, dir * 5, 0.4, 1.8).pullMax).toBe(Infinity);
  });

  it('holding the key does not take the car off on the inside, and without help nothing is held back', async () => {
    const free = await slide('comet', 'snow', 20, 90, (t) => ({ steer: 1, hand: tap(t) }));
    const held = await slide('comet', 'snow', 20, 90, (t) => ({ steer: 1, hand: tap(t) }), (l) => (l.car.mods.pullMax = l.t > 40 ? 0 : Infinity));
    expect(held.turned).toBeLessThan(free.turned - 15);
    expect(held.deg).toBeGreaterThan(20); // still the driver's angle
  }, 60_000);
});

describe('points for control', () => {
  const run = (deg: (t: number) => number, s: number, end: { gas: boolean; speed: number }): number => {
    const d = new DriftScore();
    for (let t = 0; t < s * 60; t++) d.tick(STEP, true, deg(t), 24, false, false, { dir: 1, gas: true });
    return d.tick(STEP, false, 0, end.speed, false, false, { dir: 0, gas: end.gas })?.points ?? 0;
  };

  it('a steady slide with a clean exit pays most, a spin nothing', () => {
    const exit = { gas: true, speed: 22 };
    const best = run(() => 40, 2, exit);
    expect(best).toBeGreaterThan(run((t) => 40 + (t % 12 < 6 ? 14 : -14), 2, exit));
    expect(best).toBeGreaterThan(run(() => 40, 2, { gas: false, speed: 22 }));
    expect(best).toBeGreaterThan(run(() => 40, 2, { gas: true, speed: 10 }));
    expect(run(() => 100, 2, exit)).toBe(0);
  });

  it('swinging over banks the slide and chains the next one', () => {
    const d = new DriftScore();
    for (let t = 0; t < 70; t++) d.tick(STEP, true, 40, 22, false, false, { dir: 1, gas: true });
    const r = d.tick(STEP, true, 10, 22, false, false, { dir: -1, gas: true });
    expect(r?.kind).toBe('banked');
    expect(d.combo).toBe(1);
    for (let t = 0; t < 70; t++) d.tick(STEP, true, 40, 22, false, false, { dir: -1, gas: true });
    expect(d.tick(STEP, false, 0, 22, false, false, { dir: 0, gas: true })?.combo).toBe(2);
  });

  it('the steering for a wanted pull is the pull for that steering', () => {
    for (const s of [0.3, 0.5, 0.8, 0.97]) expect(turnShare(steerForShare(s))).toBeCloseTo(s, 2);
  });
});
