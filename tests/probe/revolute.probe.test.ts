import { describe, it } from 'vitest';
import { initRapier, RAPIER } from '../../src/core/physics';

describe('revolute sign probe', () => {
  it('limit [0, 1] on each axis, torque both ways', async () => {
    await initRapier();
    for (const axis of ['x', 'y', 'z'] as const) {
      const out: string[] = [];
      for (const sign of [1, -1]) {
        const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
        const b1 = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
        const b2 = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic());
        world.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 0.5, 0.5).setMass(1), b2);
        const ax = { x: axis === 'x' ? 1 : 0, y: axis === 'y' ? 1 : 0, z: axis === 'z' ? 1 : 0 };
        const j = world.createImpulseJoint(RAPIER.JointData.revolute({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, ax), b1, b2, true);
        if (j instanceof RAPIER.RevoluteImpulseJoint) j.setLimits(0, 1);
        b2.applyTorqueImpulse({ x: ax.x * sign, y: ax.y * sign, z: ax.z * sign }, true);
        for (let i = 0; i < 60; i++) world.step();
        const r = b2.rotation();
        const comp = axis === 'x' ? r.x : axis === 'y' ? r.y : r.z;
        const ang = 2 * Math.atan2(comp, r.w); // right-hand angle about +axis
        out.push(`torque ${sign > 0 ? '+' : '-'} -> ${ang.toFixed(2)} rad`);
        world.free();
      }
      console.log(`axis ${axis}: ${out.join(', ')}`);
    }
  });
});
