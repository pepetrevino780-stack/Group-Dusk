// Headless simulation helpers shared by physics tests.
import { CONFIG } from '../../src/config';
import { createPhysicsWorld, initRapier, type PhysicsWorld } from '../../src/core/physics';
import { Vehicle } from '../../src/car/vehicle';
import { defaultSetup } from '../../src/car/setup';
import { buildTestGround, type TestGround } from '../../src/stage/testGround';
import type { CarId, Ground, InputState } from '../../src/types';
import { ScriptedInput } from '../../src/core/input';

export interface Sim {
  pw: PhysicsWorld;
  ground: TestGround;
  car: Vehicle;
  input: ScriptedInput;
  tick(inp: InputState): void;
  dispose(): void;
}

export async function makeSim(carId: CarId = 'comet', easy = false): Promise<Sim> {
  await initRapier();
  const pw = createPhysicsWorld();
  const ground = buildTestGround(pw);
  const car = new Vehicle({ world: pw.world, surfaces: pw.surfaces, setup: defaultSetup(carId), spawn: ground.spawn, easy });
  const input = new ScriptedInput();
  return {
    pw,
    ground,
    car,
    input,
    tick(inp: InputState) {
      car.savePrev();
      car.fixedUpdate(inp, CONFIG.physics.step);
      pw.world.step(pw.eventQueue);
      pw.eventQueue.drainContactForceEvents(() => {});
      pw.eventQueue.drainCollisionEvents(() => {});
      car.captureCurrent();
    },
    dispose() {
      car.dispose();
      ground.dispose();
      pw.eventQueue.free();
      pw.world.free();
    },
  };
}

/** A fixed, varied input script: throttle, steer both ways, brake, handbrake. */
export function scriptedInput(tick: number, input: ScriptedInput): InputState {
  const t = tick / 60;
  const steer = t < 2 ? 0 : Math.sin(t * 1.3) * 0.8;
  const throttle = t < 7 ? 1 : 0.4;
  const brake = t > 8 && t < 8.6 ? 1 : 0;
  const hb = t > 5 && t < 5.4;
  return input.set(steer, throttle, brake, hb);
}

/** A huge flat gravel floor with nothing on it (handling probes). */
export async function makeOpenSim(carId: CarId = 'comet', ground: Ground = 'gravel', easy = false): Promise<Sim> {
  await initRapier();
  const { RAPIER } = await import('../../src/core/physics');
  const { COLLISION } = await import('../../src/config');
  const { poseFromYaw } = await import('../../src/car/vehicle');
  const pw = createPhysicsWorld();
  const body = pw.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const col = pw.world.createCollider(RAPIER.ColliderDesc.cuboid(3000, 0.5, 3000).setTranslation(0, -0.5, 0).setCollisionGroups(COLLISION.world), body);
  const surface = CONFIG.grounds[ground].base;
  pw.surfaces.set(col.handle, surface, false, ground);
  const spawn = poseFromYaw(0, 1.2, 0, 0);
  const setup = defaultSetup(carId);
  setup.tyre = surface;
  const car = new Vehicle({ world: pw.world, surfaces: pw.surfaces, setup, spawn, easy });
  const input = new ScriptedInput();
  return {
    pw,
    ground: { spawn, wedges: [], dispose: () => pw.world.removeRigidBody(body) },
    car,
    input,
    tick(inp: InputState) {
      car.savePrev();
      car.fixedUpdate(inp, CONFIG.physics.step);
      pw.world.step(pw.eventQueue);
      pw.eventQueue.drainContactForceEvents(() => {});
      pw.eventQueue.drainCollisionEvents(() => {});
      car.captureCurrent();
    },
    dispose() {
      car.dispose();
      pw.eventQueue.free();
      pw.world.free();
    },
  };
}
