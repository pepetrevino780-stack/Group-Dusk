// Which diagonal does Rapier's heightfield use to split a cell? Mesh must match.
import { describe, it } from 'vitest';
import { initRapier, RAPIER } from '../../src/core/physics';

describe('heightfield triangulation probe', () => {
  it('diagonal', async () => {
    await initRapier();
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    // 1x1 cell, size 2x2 centred at origin. heights[col*(nrows+1)+row]; row along z, col along x.
    // Raise only the (row 1, col 1) corner = (x=+1, z=+1).
    const h = new Float32Array([0, 0, 0, 1]); // col0: row0,row1 ; col1: row0,row1
    const col = world.createCollider(RAPIER.ColliderDesc.heightfield(1, 1, h, { x: 2, y: 1, z: 2 }), body);
    const probe = (x: number, z: number): number => {
      const ray = new RAPIER.Ray({ x, y: 5, z }, { x: 0, y: -1, z: 0 });
      const hit = col.castRay(ray, 10, true);
      return hit === null ? NaN : 5 - hit;
    };
    // Points near the anti-diagonal (x=+0.5,z=-0.5 / x=-0.5,z=+0.5) distinguish the two splits.
    console.log('h(+0.5,-0.5)=', probe(0.5, -0.5).toFixed(3), ' h(-0.5,+0.5)=', probe(-0.5, 0.5).toFixed(3), ' h(0.5,0.5)=', probe(0.5, 0.5).toFixed(3), ' h(0,0)=', probe(0, 0).toFixed(3));
    // If split along (x-,z-)->(x+,z+) diagonal: h(0,0)=0.5 ; if split along the other: h(0,0)=0.
  });
});
