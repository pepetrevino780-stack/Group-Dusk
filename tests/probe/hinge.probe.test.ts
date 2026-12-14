// Probe: hanging-part hinge directions + crash speeds -> part states. `npm run probe`.
import { describe, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { makeCrashRig } from '../helpers/crash';

const kmh = (v: number): number => v / 3.6;

function local(rig: Awaited<ReturnType<typeof makeCrashRig>>, p: Vector3): Vector3 {
  const car = rig.cars[0];
  if (!car) return p;
  const q = new Quaternion().copy(car.currQuat).invert();
  return p.clone().sub(car.currPos).applyQuaternion(q);
}

describe('hinge probe', () => {
  it('front hits at several speeds', async () => {
    for (const s of [40, 50, 60, 70, 80, 90, 100, 110, 120, 140, 165]) {
      const rig = await makeCrashRig();
      rig.launch(0, 20, 0, 0, kmh(s), 0);
      for (let t = 0; t < 120; t++) rig.tick();
      const d = rig.damages[0];
      if (!d) continue;
      const st = d.list.map((p) => `${p.id}:${p.state[0]}${Math.round(p.health)}`).join(' ');
      console.log(`${s} km/h -> ${st} engine ${Math.round(d.engineHealth)} debris ${rig.system.debris.count}`);
      rig.dispose();
    }
  });

  it('hanging parts settle the right way', async () => {
    const rig = await makeCrashRig();
    rig.launch(0, 20, 0, 0, kmh(80), 0);
    const d = rig.damages[0];
    for (let t = 0; t < 240; t++) rig.tick();
    if (!d) return;
    for (const p of d.list) {
      if (!p.body) continue;
      // free end of the panel = collider centre * 2 in part space
      const c = p.layout.center;
      const h = p.layout.half;
      const ends = p.id.startsWith('bumper') ? [new Vector3(0, 0, h.z), new Vector3(0, 0, -h.z)] : [new Vector3(c.x * 2, c.y * 2, c.z * 2)];
      const lp = local(rig, p.currPos.clone());
      const txt = ends.map((e) => { const l = local(rig, e.applyQuaternion(p.currQuat).add(p.currPos)); return `(${l.x.toFixed(2)},${l.y.toFixed(2)},${l.z.toFixed(2)})`; }).join(' ');
      console.log(`${p.id} ${p.state} pivot(${lp.x.toFixed(2)},${lp.y.toFixed(2)},${lp.z.toFixed(2)}) ends ${txt}`);
    }
    rig.dispose();
  });

  it('hood flaps up at speed', async () => {
    const rig = await makeCrashRig();
    rig.launch(0, 20, 0, 0, kmh(70), 0);
    const d = rig.damages[0];
    for (let t = 0; t < 60; t++) rig.tick();
    // turn around and drive away from the wall
    rig.launch(0, 0, 0, Math.PI, -kmh(110), 0);
    d?.snapHanging();
    const hood = d?.parts.hood;
    let maxUp = -9;
    for (let t = 0; t < 120; t++) {
      rig.tick(rig.input.set(0, 1, 0, false));
      if (hood?.body) {
        const c = hood.layout.center;
        const free = local(rig, new Vector3(c.x * 2, 0, 0).applyQuaternion(hood.currQuat).add(hood.currPos));
        maxUp = Math.max(maxUp, free.y);
      }
    }
    console.log(`hood ${hood?.state} max free-end y while driving ${maxUp.toFixed(2)} (closed = 0.18)`);
    rig.dispose();
  });

  it('side hit opens doors outward', async () => {
    const rig = await makeCrashRig();
    // car facing +X, moving +Z (its right side) into the z = 40 wall
    rig.launch(0, -500, 38.5, 0, 0, kmh(52));
    const d = rig.damages[0];
    for (let t = 0; t < 30; t++) rig.tick();
    // drive forward then brake hard so the door swings
    for (let t = 0; t < 120; t++) rig.tick(rig.input.set(0, 1, 0, false));
    for (let t = 0; t < 30; t++) rig.tick(rig.input.set(0, 0, 1, false));
    if (!d) return;
    console.log('side:', d.list.map((p) => `${p.id}:${p.state[0]}${Math.round(p.health)}`).join(' '), 'engine', Math.round(d.engineHealth));
    for (const p of d.list) {
      if (!p.body) continue;
      const c = p.layout.center;
      const free = new Vector3(c.x * 2, c.y * 2, c.z * 2).applyQuaternion(p.currQuat).add(p.currPos);
      const lf = local(rig, free);
      console.log(`${p.id} ${p.state} h${Math.round(p.health)} free(${lf.x.toFixed(2)},${lf.y.toFixed(2)},${lf.z.toFixed(2)}) layout z ${p.layout.pivot.z.toFixed(2)}`);
    }
    rig.dispose();
  });
});
