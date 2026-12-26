// Three stages are made to be driven flat out: gas down from start to finish, keys only, and late ones.
import { beforeAll, describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { emptyInput, smoothDigital } from '../src/core/input';
import { createPhysicsWorld, initRapier } from '../src/core/physics';
import { Vehicle } from '../src/car/vehicle';
import { defaultSetup } from '../src/car/setup';
import { RaceState } from '../src/game/race';
import { crossing, forkRoom, helpedSteer, roadSteer } from '../src/game/steerHelp';
import { bestTyre } from '../src/game/ai/aiSetup';
import { buildStagePhysics } from '../src/stage/stagePhysics';
import { getStage } from '../src/stage/stages';
import { makeStageRig } from './helpers/stageRig';
import type { CarId } from '../src/types';

beforeAll(async () => {
  await initRapier();
});

/** One race with the gas never lifted; every key press comes 14 ticks (0.23 s) late. */
function flatOut(id: string, carId: CarId): { finished: boolean; offS: number; resets: number; slowest: number } {
  const pw = createPhysicsWorld();
  const st = buildStagePhysics(pw, getStage(id));
  const d = st.data;
  const v = new Vehicle({ world: pw.world, surfaces: pw.surfaces, setup: { ...defaultSetup(carId), tyre: bestTyre(d) }, spawn: st.spawn, easy: true, stageGripMul: d.params.gripMul ?? 1, waterAt: st.waterAt });
  const race = new RaceState(st, 0);
  const inp = emptyInput();
  const keys: number[] = [];
  const out = { finished: false, offS: 0, resets: 0, slowest: Infinity };
  let steer = 0;
  for (let t = 0; t < 200 * 60 && !out.finished; t++) {
    const q = v.currQuat;
    const fx = 1 - 2 * (q.y * q.y + q.z * q.z);
    const fz = 2 * (q.x * q.z - q.w * q.y);
    const l = Math.hypot(fx, fz) || 1;
    const car = { x: v.currPos.x, z: v.currPos.z, fx: fx / l, fz: fz / l, speed: v.speed, maxYaw: v.maxYaw };
    race.preTick();
    const p = race.progress;
    const want = roadSteer(d, p.sample, 0, car);
    keys.push(want > 0.22 ? 1 : want < -0.22 ? -1 : 0);
    steer = smoothDigital(steer, keys[keys.length - 15] ?? 0, 1 / 60);
    const cross = crossing(d, p.sample, car);
    inp.steer = v.speed > CONFIG.steerHelp.minSpeed ? helpedSteer(steer, roadSteer(d, p.sample, p.hit.lateral, car), car.speed, cross, forkRoom(st.sides, p.s, cross)) : steer;
    inp.throttle = 1;
    v.savePrev();
    v.fixedUpdate(inp, 1 / 60);
    pw.world.step(pw.eventQueue);
    pw.eventQueue.drainCollisionEvents((h1, h2, s) => race.onCollision(h1, h2, s, v.collider.handle, v.cabin.handle));
    v.captureCurrent();
    race.postTick(v);
    if (race.events.respawned) out.resets++;
    if (p.edge > 0) out.offS += 1 / 60;
    if (p.s > 700) out.slowest = Math.min(out.slowest, v.speed);
    out.finished = race.phase === 'finished';
  }
  v.dispose();
  st.dispose();
  pw.world.free();
  return out;
}

describe('flat out', () => {
  for (const [id, car] of [['forest-01', 'comet'], ['desert-01', 'comet'], ['loop-mesa', 'comet'], ['desert-01', 'kaze']] as const) {
    it(`${id} in the ${car}: the gas never comes up, the car stays on the road`, () => {
      const r = flatOut(id, car);
      expect(r.finished).toBe(true);
      expect(r.resets).toBe(0);
      expect(r.offS).toBeLessThan(1.5);
      expect(r.slowest).toBeGreaterThan(CONFIG.cars[car].vmax * 0.8);
    }, 60000);
  }

  it('a key held at speed takes the car across the road, not off it; a nudge is all yours', () => {
    const [soft, full] = CONFIG.steerHelp.crossMs;
    expect(helpedSteer(1, 0, 70, soft)).toBe(helpedSteer(1, 0, 70, 0));
    expect(helpedSteer(1, 0, 70, full)).toBeCloseTo(0);
    expect(helpedSteer(-1, 0, 70, full)).toBe(-1); // coming back: everything
    expect(helpedSteer(1, 0, 30, full)).toBe(1); // slower: no limit
    expect(helpedSteer(1, 0, 70, full, CONFIG.steerHelp.crossFork)).toBeGreaterThan(0.3); // toward a side path
  });

  it('wedged with the gas held: back to the checkpoint; standing still on purpose: left alone', async () => {
    const rig = await makeStageRig('forest-01');
    const race = new RaceState(rig.stage, 0); // the player's: no timer that resets a parked car
    for (let k = 0; k < 30; k++) rig.tick();
    const wait = (trying: boolean): boolean => {
      for (let k = 0; k < (CONFIG.race.wedgedS + 0.3) * 60; k++) {
        race.trying = trying;
        race.preTick();
        race.postTick(rig.vehicle);
        if (race.events.respawned) return true;
      }
      return false;
    };
    expect(wait(false)).toBe(false);
    expect(wait(true)).toBe(true);
    expect(race.lastRespawnReason).toBe('stuck');
    rig.dispose();
  });
});

describe('car against car', () => {
  it('a side swipe at speed shoves, it does not launch', async () => {
    const rig = await makeStageRig('forest-01');
    for (let k = 0; k < 400; k++) rig.tick();
    const v = rig.vehicle;
    const was = { ...v.chassis.linvel() };
    v.chassis.setLinvel({ x: was.x, y: 9, z: was.z + 25 }, true);
    v.chassis.setAngvel({ x: 0, y: 8, z: 0 }, true);
    v.softenHit();
    const lv = v.chassis.linvel();
    expect(Math.hypot(lv.x - was.x, lv.z - was.z)).toBeLessThan(CONFIG.carHit.sideMs + CONFIG.carHit.alongMs);
    expect(lv.y).toBeLessThan(Math.max(0, was.y) + CONFIG.carHit.upMs + 0.01);
    expect(Math.abs(v.chassis.angvel().y - v.yawNow)).toBeLessThan(CONFIG.carHit.spin + 0.01);
    rig.dispose();
  });
});
