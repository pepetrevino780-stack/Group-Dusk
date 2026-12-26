// Headless stage run: real stage colliders + vehicle + race rules + the AI autopilot.
import { CONFIG } from '../../src/config';
import { createPhysicsWorld, initRapier, type PhysicsWorld } from '../../src/core/physics';
import { Vehicle } from '../../src/car/vehicle';
import { defaultSetup } from '../../src/car/setup';
import { emptyInput } from '../../src/core/input';
import { buildStagePhysics, type StagePhysics } from '../../src/stage/stagePhysics';
import { getStage } from '../../src/stage/stages';
import { RaceState } from '../../src/game/race';
import type { AutoDriver } from '../../src/game/ai/driver';
import { bestTyre, makeAutoDriver, planDriver } from '../../src/game/ai/aiSetup';
import type { Personality } from '../../src/game/challenge';
import { terrainHeightAt } from '../../src/stage/terrain';
import type { CarId, InputState } from '../../src/types';

const A = CONFIG.ai;

export interface StageRig {
  pw: PhysicsWorld;
  stage: StagePhysics;
  vehicle: Vehicle;
  race: RaceState;
  driver: AutoDriver;
  input: InputState;
  /** Lowest (chassis y - terrain y) seen. */
  minAboveTerrain: number;
  /** Respawns since the last restart (stuck, off-track, auto-right, fall-through). */
  respawns: number;
  /** "reason@metres" per respawn. */
  respawnLog: string[];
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
  personality?: Personality;
  seed?: number;
  /** Handling of the car: rivals in the game always drive the easy one. */
  easy?: boolean;
}

const noop = (): void => {};

export async function makeStageRig(stageId: string, o: RigOptions = {}): Promise<StageRig> {
  await initRapier();
  const pw = createPhysicsWorld();
  const params = getStage(stageId);
  const stage = buildStagePhysics(pw, params);
  const carId = o.carId ?? 'comet';
  const d = stage.data;
  const setup = { ...defaultSetup(carId), tyre: bestTyre(d) };
  const vehicle = new Vehicle({ world: pw.world, surfaces: pw.surfaces, setup, spawn: stage.spawn, easy: o.easy ?? true, stageGripMul: params.gripMul ?? 1, waterAt: stage.waterAt });
  const race = new RaceState(stage, 0, CONFIG.race.aiStuckS);
  const makeDriver = (gripUse: number, lineBias: number): AutoDriver => {
    const opts = { gripUse, lineBias, ...(o.personality ? { personality: o.personality } : {}), ...(o.seed !== undefined ? { seed: o.seed } : {}) };
    return makeAutoDriver(planDriver(d, setup, opts), setup);
  };
  let driver = makeDriver(o.gripUse ?? A.gripUse[4] ?? 1, o.lineBias ?? 0);
  const input = emptyInput();
  const kin = { x: 0, z: 0, fx: 1, fz: 0, speed: 0, slip: 0 };
  const step = CONFIG.physics.step;
  const chassis = vehicle.collider.handle;
  const cabin = vehicle.cabin.handle;
  const onEv = (h1: number, h2: number, started: boolean): void => race.onCollision(h1, h2, started, chassis, cabin);
  driver.relocate(stage.spawn.pos.x, stage.spawn.pos.z);
  let lastS = 0;
  const rig: StageRig = {
    pw,
    stage,
    vehicle,
    race,
    driver,
    input,
    minAboveTerrain: Infinity,
    respawns: 0,
    respawnLog: [],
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
      kin.slip = Math.max(vehicle.wheelSlip[2] ?? 0, vehicle.wheelSlip[3] ?? 0);
      driver.update(kin, step, input);
      vehicle.savePrev();
      race.preTick();
      vehicle.fixedUpdate(input, step);
      pw.world.step(pw.eventQueue);
      pw.eventQueue.drainCollisionEvents(onEv);
      pw.eventQueue.drainContactForceEvents(noop);
      vehicle.captureCurrent();
      race.postTick(vehicle);
      if (race.events.respawned) {
        rig.respawns++;
        rig.respawnLog.push(`${race.lastRespawnReason}@${Math.round(lastS)}`);
        driver.relocate(vehicle.currPos.x, vehicle.currPos.z);
      }
      if (!race.events.respawned) lastS = race.progress.s;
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
      rig.respawns = 0;
      rig.respawnLog.length = 0;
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
