// Phase-2 driving playground: flat ground + wedge ramps + walls. Physics only (Node-safe);
// visuals are built from the same data in testGroundVisual.ts.
import { COLLISION, CONFIG } from '../config';
import { RAPIER, type PhysicsWorld } from '../core/physics';
import { poseFromYaw, type Pose } from '../car/vehicle';

export interface Wedge {
  /** 6 corner points (x,y,z) in world space: bottom-front L/R, bottom-back L/R, top-back L/R */
  points: Float32Array;
}

export interface TestGround {
  spawn: Pose;
  wedges: Wedge[];
  dispose(): void;
}

/** Build the wedge vertex list for a ramp rising along its local +X. */
export function wedgePoints(x: number, z: number, len: number, width: number, height: number, yaw: number): Float32Array {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const hw = width / 2;
  const local: Array<[number, number, number]> = [
    [-len / 2, 0, -hw],
    [-len / 2, 0, hw],
    [len / 2, 0, -hw],
    [len / 2, 0, hw],
    [len / 2, height, -hw],
    [len / 2, height, hw],
  ];
  const out = new Float32Array(local.length * 3);
  local.forEach(([lx, ly, lz], i) => {
    // rotation about +Y by yaw: x' = x c + z s, z' = -x s + z c
    out[i * 3] = x + lx * c + lz * s;
    out[i * 3 + 1] = ly;
    out[i * 3 + 2] = z - lx * s + lz * c;
  });
  return out;
}

export function buildTestGround(pw: PhysicsWorld): TestGround {
  const g = CONFIG.testGround;
  const world = pw.world;
  const bodies: RAPIER.RigidBody[] = [];
  const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  bodies.push(fixed);

  const ground = world.createCollider(
    RAPIER.ColliderDesc.cuboid(g.size / 2, 0.5, g.size / 2).setTranslation(0, -0.5, 0).setCollisionGroups(COLLISION.world),
    fixed,
  );
  pw.surfaces.set(ground.handle, 'gravel');

  const wedges: Wedge[] = [];
  for (const r of g.ramps) {
    const pts = wedgePoints(r.x, r.z, r.len, r.width, r.height, r.yaw);
    const desc = RAPIER.ColliderDesc.convexHull(pts);
    if (!desc) throw new Error('ramp convex hull failed');
    const col = world.createCollider(desc.setCollisionGroups(COLLISION.world), fixed);
    pw.surfaces.set(col.handle, 'tarmac');
    wedges.push({ points: pts });
  }
  for (const w of g.walls) {
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(w.hx, w.hy, w.hz).setTranslation(w.x, w.hy, w.z).setCollisionGroups(COLLISION.world),
      fixed,
    );
  }
  const sp = g.spawn;
  return {
    spawn: poseFromYaw(sp.x, sp.y, sp.z, sp.yaw),
    wedges,
    dispose: () => {
      for (const b of bodies) world.removeRigidBody(b);
      pw.surfaces.clear();
    },
  };
}
