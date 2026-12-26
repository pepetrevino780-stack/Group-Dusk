// J: can you see the road? The chase camera behind a fast rival-style lap. npm run probe -- cam
// OLD=1 turns the corner lead, the jump and the drift moves off.
import { it } from 'vitest';
import * as THREE from 'three';
import { CameraRig } from '../../src/camera/cameras';
import { emptyInput } from '../../src/core/input';
import { createPhysicsWorld, initRapier } from '../../src/core/physics';
import { Vehicle } from '../../src/car/vehicle';
import { defaultSetup } from '../../src/car/setup';
import { buildStagePhysics } from '../../src/stage/stagePhysics';
import { terrainHeightAt } from '../../src/stage/terrain';
import { ProgressTracker } from '../../src/stage/progress';
import { getStage } from '../../src/stage/stages';
import { bestTyre, makeAutoDriver, planDriver } from '../../src/game/ai/aiSetup';

it('camera', async () => {
  await initRapier();
  const old = !!process.env['OLD'];
  for (const id of ['forest-06', 'forest-05', 'desert-06', 'snow-05', 'forest-03', 'desert-04']) {
    const pw = createPhysicsWorld();
    const st = buildStagePhysics(pw, getStage(id));
    const d = st.data;
    const setup = { ...defaultSetup('comet'), tyre: bestTyre(d) };
    const v = new Vehicle({ world: pw.world, surfaces: pw.surfaces, setup, spawn: st.spawn, easy: true });
    const drv = makeAutoDriver(planDriver(d, setup, { gripUse: 1.15 }), setup);
    drv.relocate(v.currPos.x, v.currPos.z);
    const prog = new ProgressTracker(st.index);
    prog.reset(d.spawnIndex);
    const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 1400);
    const rig = new CameraRig(cam);
    rig.setWorld(pw.world);
    const obj = new THREE.Object3D();
    const inp = emptyInput();
    const p = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const last = new THREE.Vector3();
    let lastRate = 0;
    let n = 0;
    let seen = 0;
    let off = 0;
    let jerk = 0;
    let spin = 0;
    let low = Infinity;
    let carOff = 0;
    for (let t = 0; t < 70 * 60 && prog.s < d.lengthM - 60; t++) {
      const q = v.currQuat;
      const fx = 1 - 2 * (q.y * q.y + q.z * q.z);
      const fz = 2 * (q.x * q.z - q.w * q.y);
      const l = Math.hypot(fx, fz) || 1;
      drv.update({ x: v.currPos.x, z: v.currPos.z, fx: fx / l, fz: fz / l, speed: v.speed, slip: 0 }, 1 / 60, inp);
      v.savePrev();
      v.fixedUpdate(inp, 1 / 60);
      pw.world.step(pw.eventQueue);
      v.captureCurrent();
      prog.update(v.currPos.x, v.currPos.z);
      obj.position.copy(v.currPos);
      obj.quaternion.copy(v.currQuat);
      const h = (m: number): number => {
        const j = Math.min(d.count - 1, prog.sample + Math.round(m / 1.5)) * 3;
        return Math.atan2(-(d.tan[j + 2] ?? 0), d.tan[j] ?? 1);
      };
      const a = h(18 + v.speed * 0.9) - h(4);
      rig.update(1 / 60, { object: obj, eye: obj, speed: Math.abs(v.speed), vel: v.vel, accel: 0, yawRate: v.yawNow, rough: 0, boost: 0, ...(old ? {} : { turn: Math.atan2(Math.sin(a), Math.cos(a)), air: v.airTime, slide: Math.min(1, Math.max(0, Math.abs(v.slideAngle) - 0.1) * 3) }) });
      cam.updateMatrixWorld();
      if (t < 90) continue;
      const k = Math.min(d.count - 1, prog.sample + Math.round((22 + v.speed * 0.6) / 1.5)) * 3;
      p.set(d.pos[k] ?? 0, (d.pos[k + 1] ?? 0) + 0.3, d.pos[k + 2] ?? 0).project(cam);
      n++;
      if (Math.abs(p.x) < 0.85 && p.z < 1) seen++;
      off += Math.min(2, Math.abs(p.x));
      p.copy(v.currPos).project(cam);
      carOff = Math.max(carOff, Math.abs(p.x));
      cam.getWorldDirection(dir);
      if (last.lengthSq() > 0) {
        const rate = Math.atan2(dir.x * last.z - dir.z * last.x, dir.x * last.x + dir.z * last.z) * 60;
        jerk = Math.max(jerk, Math.abs(rate - lastRate));
        spin = Math.max(spin, Math.abs(rate));
        lastRate = rate;
      }
      last.copy(dir);
      low = Math.min(low, cam.position.y - terrainHeightAt(st.terrain, cam.position.x, cam.position.z));
    }
    console.log(`J ${id.padEnd(10)} road ahead in view ${((100 * seen) / n).toFixed(1)}% of the time, on average ${((50 * off) / n).toFixed(0)}% from the middle | fastest pan ${((spin * 180) / Math.PI).toFixed(0)} deg/s, biggest jump ${((jerk * 180) / Math.PI).toFixed(1)} deg/s per frame | car at most ${(carOff * 50).toFixed(0)}% from the middle | lowest ${low.toFixed(2)} m above ground`);
    v.dispose();
    st.dispose();
    pw.world.free();
  }
}, 300000);
