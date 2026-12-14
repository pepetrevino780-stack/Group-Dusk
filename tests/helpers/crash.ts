// Crash rig shared by damage tests and probes: open gravel floor + a wall, car + damage system.
import { CONFIG, COLLISION } from '../../src/config';
import { createPhysicsWorld, initRapier, RAPIER, type PhysicsWorld } from '../../src/core/physics';
import { Vehicle, poseFromYaw } from '../../src/car/vehicle';
import { CarDamage, DamageSystem } from '../../src/car/damage';
import { defaultSetup } from '../../src/car/setup';
import { ScriptedInput } from '../../src/core/input';
import type { CarId, InputState } from '../../src/types';

export interface CrashRig {
  pw: PhysicsWorld;
  system: DamageSystem;
  cars: Vehicle[];
  damages: CarDamage[];
  input: ScriptedInput;
  /** One fixed tick for every car, in loop order (fixedUpdate, step, drain, postPhysics). */
  tick(inp?: InputState): void;
  /** Teleport car i to (x, z) with yaw, then give it a velocity (m/s) along world (vx, vz). */
  launch(i: number, x: number, z: number, yaw: number, vx: number, vz: number): void;
  dispose(): void;
}

/** Walls: a long wall across +X at x = wallX (face at wallX - 0.5) and one along +Z at z = wallZ. */
export async function makeCrashRig(carIds: CarId[] = ['comet'], opts: { wallX?: number; wallZ?: number; maxDebris?: number } = {}): Promise<CrashRig> {
  await initRapier();
  const pw = createPhysicsWorld();
  const fixed = pw.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const g = pw.world.createCollider(RAPIER.ColliderDesc.cuboid(800, 0.5, 800).setTranslation(0, -0.5, 0).setCollisionGroups(COLLISION.world), fixed);
  pw.surfaces.set(g.handle, 'gravel');
  const wallX = opts.wallX ?? 40;
  const wallZ = opts.wallZ ?? 40;
  pw.world.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 2, 400).setTranslation(wallX, 2, 0).setCollisionGroups(COLLISION.world), fixed);
  pw.world.createCollider(RAPIER.ColliderDesc.cuboid(400, 2, 0.5).setTranslation(-500, 2, wallZ).setCollisionGroups(COLLISION.world), fixed);
  const system = new DamageSystem(opts.maxDebris);
  const cars: Vehicle[] = [];
  const damages: CarDamage[] = [];
  carIds.forEach((id, i) => {
    const car = new Vehicle({ world: pw.world, surfaces: pw.surfaces, setup: defaultSetup(id), spawn: poseFromYaw(-30 - i * 12, 0.75, -60 - i * 12, 0) });
    const dmg = new CarDamage(pw.world, car, system.debris);
    system.add(dmg);
    cars.push(car);
    damages.push(dmg);
  });
  const input = new ScriptedInput();
  const idle = input.set(0, 0, 0, false);
  return {
    pw,
    system,
    cars,
    damages,
    input,
    tick(inp?: InputState) {
      for (let i = 0; i < cars.length; i++) {
        cars[i]?.savePrev();
        damages[i]?.savePrev();
        cars[i]?.fixedUpdate(inp ?? idle, CONFIG.physics.step);
        damages[i]?.fixedUpdate();
      }
      pw.world.step(pw.eventQueue);
      system.drain(pw.eventQueue);
      pw.eventQueue.drainCollisionEvents(() => {});
      for (let i = 0; i < cars.length; i++) {
        cars[i]?.captureCurrent();
        damages[i]?.captureCurrent();
      }
    },
    launch(i, x, z, yaw, vx, vz) {
      const car = cars[i];
      if (!car) return;
      car.reset(poseFromYaw(x, 0.75, z, yaw));
      car.chassis.setLinvel({ x: vx, y: 0, z: vz }, true);
    },
    dispose() {
      for (const d of damages) d.dispose();
      for (const c of cars) c.dispose();
      pw.eventQueue.free();
      pw.world.free();
    },
  };
}
