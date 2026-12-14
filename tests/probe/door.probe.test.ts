import { describe, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { makeCrashRig } from '../helpers/crash';

describe('door probe', () => {
  for (const dir of [1, -1]) {
    it(`push doorR free end ${dir > 0 ? 'outward' : 'inward'}`, async () => {
      const rig = await makeCrashRig();
      rig.launch(0, -500, 38.5, 0, 0, 52 / 3.6);
      for (let t = 0; t < 60; t++) rig.tick();
      const d = rig.damages[0];
      const car = rig.cars[0];
      const p = d?.parts.doorR;
      if (!p?.body || !car) return;
      rig.launch(0, -500, 0, 0, 0, 0);
      d?.snapHanging();
      for (let t = 0; t < 30; t++) rig.tick();
      const c = p.layout.center;
      const free = new Vector3(c.x * 2, c.y, c.z * 2).applyQuaternion(p.currQuat).add(p.currPos);
      const out = new Vector3(0, 0, dir * 40).applyQuaternion(car.currQuat);
      p.body.applyImpulseAtPoint({ x: out.x, y: out.y, z: out.z }, { x: free.x, y: free.y, z: free.z }, true);
      let maxZ = -9, minZ = 9;
      const qi = new Quaternion();
      for (let t = 0; t < 40; t++) {
        rig.tick();
        qi.copy(car.currQuat).invert();
        const f = new Vector3(c.x * 2, c.y, c.z * 2).applyQuaternion(p.currQuat).add(p.currPos).sub(car.currPos).applyQuaternion(qi);
        maxZ = Math.max(maxZ, f.z); minZ = Math.min(minZ, f.z);
      }
      console.log(`push ${dir > 0 ? 'out' : 'in'}: free-end local z range ${minZ.toFixed(2)}..${maxZ.toFixed(2)} (closed 0.75, outward = larger)`);
      rig.dispose();
    });
  }
});
