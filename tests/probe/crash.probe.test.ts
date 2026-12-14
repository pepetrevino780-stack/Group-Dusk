// Probe: contact force magnitudes + direction convention for crashes into a wall.
// Run with `npm run probe`. Not part of `npm test`.
import { describe, it } from 'vitest';
import { CONFIG, COLLISION } from '../../src/config';
import { createPhysicsWorld, initRapier, RAPIER } from '../../src/core/physics';
import { Vehicle, poseFromYaw } from '../../src/car/vehicle';
import { defaultSetup } from '../../src/car/setup';
import { ScriptedInput } from '../../src/core/input';

async function crash(speedKmh: number, wallInFront: boolean, angleDeg = 0): Promise<void> {
  await initRapier();
  const pw = createPhysicsWorld();
  const fixed = pw.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const g = pw.world.createCollider(RAPIER.ColliderDesc.cuboid(500, 0.5, 500).setTranslation(0, -0.5, 0).setCollisionGroups(COLLISION.world), fixed);
  pw.surfaces.set(g.handle, 'gravel');
  const wallX = wallInFront ? 20 : -20;
  pw.world.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 2, 20).setTranslation(wallX, 2, 0).setCollisionGroups(COLLISION.world), fixed);
  const yaw = (angleDeg * Math.PI) / 180;
  const car = new Vehicle({ world: pw.world, surfaces: pw.surfaces, setup: defaultSetup('comet'), spawn: poseFromYaw(0, 0.75, 0, yaw) });
  const v = (speedKmh / 3.6) * (wallInFront ? 1 : -1);
  car.chassis.setLinvel({ x: v, y: 0, z: 0 }, true);
  const input = new ScriptedInput();
  const lines: string[] = [];
  let peak = 0;
  let sum = 0;
  for (let t = 0; t < 240; t++) {
    car.savePrev();
    car.fixedUpdate(input.set(0, 0, 0, false), CONFIG.physics.step);
    pw.world.step(pw.eventQueue);
    pw.eventQueue.drainContactForceEvents((e) => {
      const mine1 = car.isColliderMine(e.collider1());
      const mine2 = car.isColliderMine(e.collider2());
      if (!mine1 && !mine2) return;
      const d = e.maxForceDirection();
      const f = e.totalForceMagnitude();
      peak = Math.max(peak, f);
      sum += f;
      if (lines.length < 6) lines.push(`t${t} car=c${mine1 ? 1 : 2} f=${Math.round(f)} max=${Math.round(e.maxForceMagnitude())} dir=(${d.x.toFixed(2)},${d.y.toFixed(2)},${d.z.toFixed(2)})`);
    });
    car.captureCurrent();
  }
  console.log(`${speedKmh} km/h ${wallInFront ? 'front' : 'rear'} angle ${angleDeg}: peak ${Math.round(peak)} sum ${Math.round(sum)} events:\n  ${lines.join('\n  ')}`);
  car.dispose();
  pw.world.free();
}

describe('crash probe', () => {
  it('logs forces', async () => {
    for (const s of [5, 15, 30, 50, 80, 120, 165]) await crash(s, true);
    await crash(50, false);
    await crash(60, true, 45);
  });
});
