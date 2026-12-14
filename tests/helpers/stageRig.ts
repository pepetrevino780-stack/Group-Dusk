// Headless stage run: real stage colliders + vehicle + race rules + the AI autopilot.
import { CONFIG } from '../../src/config';
import { createPhysicsWorld, initRapier, type PhysicsWorld } from '../../src/core/physics';
import { Vehicle } from '../../src/car/vehicle';
import { defaultSetup } from '../../src/car/setup';
import { getCarDef } from '../../src/car/carDefs';
import { emptyInput } from '../../src/core/input';
import { buildStagePhysics, type StagePhysics } from '../../src/stage/stagePhysics';
import { getStage } from '../../src/stage/stages';
import { RaceState } from '../../src/game/race';
import { buildRacingLine } from '../../src/game/ai/racingLine';
import { speedProfile } from '../../src/game/ai/speedProfile';
import { AutoDriver } from '../../src/game/ai/driver';
import { terrainHeightAt } from '../../src/stage/terrain';
import type { CarId } from '../../src/types';

const A = CONFIG.ai;
const H = CONFIG.handling;

export interface StageRig {
  pw: PhysicsWorld;
  stage: StagePhysics;
  vehicle: Vehicle;
  race: RaceState;
  driver: AutoDriver;
  /** Lowest (chassis y - terrain y) seen. */
  minAboveTerrain: number;
  tick(): void;
  /** Drive until finish or maxS; returns race ms or -1. */
  run(maxS: number): number;
  restart(): void;
  /** New racing line / profile (variation between laps). */
  setDriver(gripUse: number, lineBias: number): void;
  dispose(): void;
}

export interface RigOptions {
  carId?: CarId;
  gripUse?: number;
  lineBias?: number;
}

const noop = (): void => {};

export async function makeStageRig(stageId: string, o: RigOptions = {}): Promise<StageRig> {
  await initRapier();
  const pw = createPhysicsWorld();
  const stage = buildStagePhysics(pw, getStage(stageId));
  const carId = o.carId ?? 'comet';
  const def = getCarDef(carId);
  const vehicle = new Vehicle({ world: pw.world, surfaces: pw.surfaces, setup: defaultSetup(carId), spawn: stage.spawn });
  const race = new RaceState(stage, 0, CONFIG.race.aiStuckS);
  const d = stage.data;
  const makeDriver = (gripUse: number, lineBias: number): AutoDriver => {
    const line = buildRacingLine(d, {
      insideFrac: A.insideFrac,
      fullAtCurv: A.fullInsideCurv,
      smoothSamples: Math.round(A.lineSmoothM / CONFIG.stage.sampleM / 2),
      bias: lineBias,
    });
    const mu = A.profileMu * gripUse;
    const profile = speedProfile(line.curvature, line.s, line.count, line.closed, line.lengthM, { mu, g: A.gravity, accel: A.accelLimit, vmax: def.cfg.vmax });
    return new AutoDriver(line, profile, {
      wheelbase: def.wheels[0].pos.x - def.wheels[2].pos.x,
      maxSteerAt: (v) => H.maxSteerLow + (H.maxSteerHigh - H.maxSteerLow) * Math.min(1, v / def.cfg.vmax),
    });
  };
  let driver = makeDriver(o.gripUse ?? A.gripUse[4] ?? 1, o.lineBias ?? 0);
  const input = emptyInput();
  const kin = { x: 0, z: 0, fx: 1, fz: 0, speed: 0 };
  const step = CONFIG.physics.step;
  const chassis = vehicle.collider.handle;
  const cabin = vehicle.cabin.handle;
  const onEv = (h1: number, h2: number, started: boolean): void => race.onCollision(h1, h2, started, chassis, cabin);
  driver.relocate(stage.spawn.pos.x, stage.spawn.pos.z);
  const rig: StageRig = {
    pw,
    stage,
    vehicle,
    race,
    driver,
    minAboveTerrain: Infinity,
    tick() {
      const q = vehicle.currQuat;
      kin.x = vehicle.currPos.x;
      kin.z = vehicle.currPos.z;
      const fx = 1 - 2 * (q.y * q.y + q.z * q.z);
      const fz = 2 * (q.x * q.z - q.w * q.y);
      const fl2 = Math.hypot(fx, fz) || 1;
      kin.fx = fx / fl2;
      kin.fz = fz / fl2;
      kin.speed = vehicle.speed;
      driver.update(kin, step, input);
      vehicle.savePrev();
      race.preTick();
      vehicle.fixedUpdate(input, step);
      pw.world.step(pw.eventQueue);
      pw.eventQueue.drainCollisionEvents(onEv);
      pw.eventQueue.drainContactForceEvents(noop);
      vehicle.captureCurrent();
      race.postTick(vehicle);
      if (race.events.respawned) driver.relocate(vehicle.currPos.x, vehicle.currPos.z);
      const p = vehicle.currPos;
      const gap = p.y - terrainHeightAt(stage.terrain, p.x, p.z);
      if (gap < rig.minAboveTerrain) rig.minAboveTerrain = gap;
    },
    run(maxS) {
      const maxTicks = Math.round(maxS / step);
      for (let t = 0; t < maxTicks; t++) {
        rig.tick();
        if (race.phase === 'finished') return race.timeMs;
      }
      return -1;
    },
    setDriver(gripUse, lineBias) {
      driver = makeDriver(gripUse, lineBias);
      rig.driver = driver;
      driver.relocate(vehicle.currPos.x, vehicle.currPos.z);
    },
    restart() {
      vehicle.reset(stage.spawn);
      race.reset();
      driver.reset();
      driver.relocate(stage.spawn.pos.x, stage.spawn.pos.z);
    },
    dispose() {
      vehicle.dispose();
      stage.dispose();
      pw.world.free();
    },
  };
  return rig;
}
