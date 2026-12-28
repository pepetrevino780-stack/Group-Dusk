// A clumsy keyboard player on a real map: keys only, 0.23 s late, no feathering, steering help on, brakes for what the
// pace notes say. If a car can be driven like this, people can drive it. (The long version: probe -- help.)
import { bestTyre } from '../../src/game/ai/aiSetup';
import { defaultSetup } from '../../src/car/setup';
import { Vehicle } from '../../src/car/vehicle';
import { CONFIG } from '../../src/config';
import { emptyInput, smoothDigital } from '../../src/core/input';
import { createPhysicsWorld, initRapier } from '../../src/core/physics';
import { RaceState } from '../../src/game/race';
import { bendHelp, crossing, easeHelp, forkRoom, helpedSteer, roadSteer } from '../../src/game/steerHelp';
import { buildStagePhysics } from '../../src/stage/stagePhysics';
import { getStage } from '../../src/stage/stages';
import type { CarId } from '../../src/types';

const DT = CONFIG.physics.step;

export interface Lap {
  finished: boolean;
  /** Seconds. */
  time: number;
  off: number;
  respawns: number;
}

export async function keyboardLap(map: string, car: CarId, lateTicks = 14): Promise<Lap> {
  await initRapier();
  const pw = createPhysicsWorld();
  const st = buildStagePhysics(pw, getStage(map));
  const d = st.data;
  const v = new Vehicle({ world: pw.world, surfaces: pw.surfaces, setup: { ...defaultSetup(car), tyre: bestTyre(d) }, spawn: st.spawn, easy: true, stageGripMul: d.params.gripMul ?? 1, waterAt: st.waterAt });
  const race = new RaceState(st, 0, 2.5);
  const input = emptyInput();
  const bend = { hold: 0, ease: 0 };
  const keys: number[] = [];
  let digital = 0;
  const out: Lap = { finished: false, time: 0, off: 0, respawns: 0 };
  for (let t = 0; t < 200 / DT && !out.finished; t++) {
    const q = v.currQuat;
    const [fx, fz] = [1 - 2 * (q.y * q.y + q.z * q.z), 2 * (q.x * q.z - q.w * q.y)];
    const l = Math.hypot(fx, fz) || 1;
    const me = { x: v.currPos.x, z: v.currPos.z, fx: fx / l, fz: fz / l, speed: v.speed, maxYaw: v.maxYaw };
    race.preTick();
    const { sample, edge, hit } = race.progress;
    const want = roadSteer(d, sample, 0, me);
    keys.push(want > 0.22 ? 1 : want < -0.22 ? -1 : 0);
    digital = smoothDigital(digital, keys[keys.length - 1 - lateTicks] ?? 0, DT);
    let steer = digital;
    bend.hold = bend.ease = 0;
    if (v.speed > CONFIG.steerHelp.minSpeed && edge <= 9) {
      const over = crossing(d, sample, me);
      bendHelp(d, d.curvature, sample, hit.lateral, v.speed, v.maxYaw / (1 + CONFIG.steerHelp.holdGrip * v.mods.hold), steer, bend);
      steer = helpedSteer(steer, roadSteer(d, sample, hit.lateral, me), v.speed, over, forkRoom(st.sides, race.progress.s, over));
    }
    easeHelp(v.mods, bend, DT);
    let dare = 999;
    for (let k = 0; k < 150; k += 2) {
      const j = d.closed ? (sample + k) % d.count : Math.min(d.count - 1, sample + k);
      dare = Math.min(dare, Math.sqrt((1.5 * 9.81) / Math.max(Math.abs(d.curvature[j] ?? 0), 1e-4) + 2 * 0.75 * 9.81 * Math.max(0, k * 1.5 - 8)));
    }
    input.steer = steer;
    input.throttle = v.speed < dare ? 1 : 0;
    input.brake = v.speed > dare + 3 ? 0.8 : 0;
    v.savePrev();
    v.fixedUpdate(input, DT);
    pw.world.step(pw.eventQueue);
    pw.eventQueue.drainCollisionEvents((a, b, on) => race.onCollision(a, b, on, v.collider.handle, v.cabin.handle));
    v.captureCurrent();
    const k = race.progress.sample * 3;
    if (race.running && me.fx * (d.tan[k] ?? 0) + me.fz * (d.tan[k + 2] ?? 0) < -0.2) race.respawn(v);
    race.postTick(v);
    if (race.events.respawned) out.respawns++;
    if (race.progress.edge > 0) out.off += DT;
    out.time += DT;
    out.finished = race.phase === 'finished';
  }
  v.dispose();
  st.dispose();
  pw.world.free();
  return out;
}
