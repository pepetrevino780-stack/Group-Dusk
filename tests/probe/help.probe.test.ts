// A clumsy keyboard player (keys only, late, no feathering) with and without steering help, and a
// drive down every alternative path. npm run probe -- help   [STAGES=..] [SIDES=1] [CAR=blitz]
import { it } from 'vitest';
import { CONFIG } from '../../src/config';
import { emptyInput, smoothDigital } from '../../src/core/input';
import { createPhysicsWorld, initRapier } from '../../src/core/physics';
import { Vehicle } from '../../src/car/vehicle';
import { defaultSetup } from '../../src/car/setup';
import { buildStagePhysics, type StagePhysics } from '../../src/stage/stagePhysics';
import { RaceState } from '../../src/game/race';
import { probeStages } from '../helpers/probeStages';
import { bestTyre } from '../../src/game/ai/aiSetup';
import { makeRoadHit, type RoadLine } from '../../src/stage/roadIndex';
import { bendHelp, crossing, easeHelp, forkRoom, helpedSteer, roadSteer, sideRoadUnder } from '../../src/game/steerHelp';
import type { SideRoad } from '../../src/stage/sideRoads';
import type { CarId } from '../../src/types';

const hit = makeRoadHit();

interface Run { ms: number; off: number; respawns: number; air: number; bump: number; onSide: number; maxS: number; top: number; low: number; miss: string }

function drive(st: StagePhysics, pw: ReturnType<typeof createPhysicsWorld>, help: boolean, side: SideRoad | null, late = 14): Run {
  const d = st.data;
  const setup = { ...defaultSetup((process.env['CAR'] ?? 'comet') as CarId), tyre: bestTyre(d) };
  if (process.env['MAX']) for (const k of Object.keys(setup.upgrades) as Array<keyof typeof setup.upgrades>) setup.upgrades[k] = 3;
  const v = new Vehicle({ world: pw.world, surfaces: pw.surfaces, setup, spawn: st.spawn, easy: true, stageGripMul: d.params.gripMul ?? 1, waterAt: st.waterAt });
  const race = new RaceState(st, 0, 2.5);
  const a = v.collider.handle;
  const b = v.cabin.handle;
  const inp = emptyInput();
  let digital = 0;
  const bend = { hold: 0, ease: 0 };
  const keys: number[] = [];
  const out: Run = { ms: -1, off: 0, respawns: 0, air: 0, bump: 0, onSide: 0, maxS: 0, top: 0, low: 999, miss: '' };
  let vy = 0;
  if (side) {
    const i = Math.max(0, Math.round((side.def.from - (process.env['FLAT'] ? 110 : 60)) / 1.5));
    v.respawn({ pos: { x: d.pos[i * 3]!, y: d.pos[i * 3 + 1]! + 0.7, z: d.pos[i * 3 + 2]! }, rot: { x: 0, y: Math.sin(Math.atan2(-d.tan[i * 3 + 2]!, d.tan[i * 3]!) / 2), z: 0, w: Math.cos(Math.atan2(-d.tan[i * 3 + 2]!, d.tan[i * 3]!) / 2) } });
    if (process.env['FLAT']) { const g = v.def.cfg.vmax * 0.95; v.chassis.setLinvel({ x: d.tan[i * 3]! * g, y: d.tan[i * 3 + 1]! * g, z: d.tan[i * 3 + 2]! * g }, true); v.captureCurrent(); }
    race.progress.update(v.currPos.x, v.currPos.z);
  }
  for (let t = 0; t < (side ? 30 : 200) * 60; t++) {
    const q = v.currQuat;
    const fx = 1 - 2 * (q.y * q.y + q.z * q.z);
    const fz = 2 * (q.x * q.z - q.w * q.y);
    const l = Math.hypot(fx, fz) || 1;
    const car = { x: v.currPos.x, z: v.currPos.z, fx: fx / l, fz: fz / l, speed: v.speed, maxYaw: v.maxYaw };
    race.preTick();
    // What the player wants: the middle of the road (or of the side road), seen a bit ahead
    let line: RoadLine = d;
    let i = race.progress.sample;
    if (side && race.progress.s > side.def.from - 12 && race.progress.s < side.def.to - 4) {
      side.index.nearest(car.x, car.z, 60, hit);
      line = side.line;
      i = hit.i;
      if (race.progress.s > side.def.from + 60 && race.progress.s < side.def.to - 60) {
        out.onSide = Math.max(out.onSide, hit.dist);
        if (v.wheelOffroad.every((x) => x) && !out.miss) out.miss = `off@${race.progress.s.toFixed(0)}`;
      }
    }
    const want = roadSteer(line, i, 0, car);
    keys.push(want > 0.22 ? 1 : want < -0.22 ? -1 : 0);
    const key = keys.length > late ? keys[keys.length - 1 - (side ? 6 : late)]! : 0;
    digital = smoothDigital(digital, key, 1 / 60);
    const flatSide = !!side && !!process.env['FLAT'];
    let steer = side && !flatSide ? want : digital;
    bend.hold = bend.ease = 0;
    if (help && (!side || flatSide) && v.speed > CONFIG.steerHelp.minSpeed) {
      const on = sideRoadUnder(st.sides, car.x, car.z, race.progress.edge);
      if (on) { on.index.nearest(car.x, car.z, 12, hit); steer = helpedSteer(steer, roadSteer(on.line, hit.i, hit.lateral, car), car.speed, crossing(on.line, hit.i, car)); }
      else if (race.progress.edge <= 9) {
        if (!process.env['OLD']) bendHelp(d, d.curvature, race.progress.sample, race.progress.hit.lateral, v.speed, v.maxYaw / (1 + CONFIG.steerHelp.holdGrip * v.mods.hold), steer, bend);
        steer = helpedSteer(steer, roadSteer(d, race.progress.sample, race.progress.hit.lateral, car), car.speed, crossing(d, race.progress.sample, car), forkRoom(st.sides, race.progress.s, crossing(d, race.progress.sample, car)));
      }
    }
    easeHelp(v.mods, bend, 1 / 60);
    // Brakes for what is coming like a player who reads the pace notes: GLAT = how hard he dares to corner
    let vmax = side ? 24 : 999;
    if (!side && !process.env['FLAT']) {
      const lat = Number(process.env['GLAT'] ?? 1.5) * 9.81;
      const dec = Number(process.env['GDEC'] ?? 0.75) * 9.81;
      for (let k = 0; k < 150; k += 2) {
        const j = d.closed ? (race.progress.sample + k) % d.count : Math.min(d.count - 1, race.progress.sample + k);
        const c = Math.abs(d.curvature[j]!);
        vmax = Math.min(vmax, Math.sqrt(lat / Math.max(c, 1e-4) + 2 * dec * Math.max(0, k * 1.5 - 8)));
      }
    }
    if (process.env['FLAT']) vmax = 999;
    inp.steer = steer;
    inp.throttle = v.speed < vmax ? 1 : 0;
    inp.brake = v.speed > vmax + 3 ? 0.8 : 0;
    inp.boost = !!process.env['NITRO'] && t > 300;
    if (race.running) { out.top = Math.max(out.top, v.speed); if (race.progress.s > 700) out.low = Math.min(out.low, v.speed); }
    v.savePrev();
    v.fixedUpdate(inp, 1 / 60);
    pw.world.step(pw.eventQueue);
    pw.eventQueue.drainCollisionEvents((h1, h2, s) => race.onCollision(h1, h2, s, a, b));
    v.captureCurrent();
    { const k = race.progress.sample * 3; if (!side && race.running && car.fx * d.tan[k]! + car.fz * d.tan[k + 2]! < -0.2) race.respawn(v); }
    const s0 = race.progress.s;
    if (process.env['TRACE'] && s0 > Number(process.env['TRACE']) && s0 < Number(process.env['TO'] ?? 1e9) && t % 6 === 0 && t < 60 * 90) { const r = v.chassis.rotation(); console.log('T', (t / 60).toFixed(1), 's', s0.toFixed(0), 'v', v.speed.toFixed(1), 'lat', race.progress.hit.lateral.toFixed(1), 'edge', race.progress.edge.toFixed(1), 'air', v.airTime.toFixed(2), 'steer', inp.steer.toFixed(2), 'key', key, 'want', want.toFixed(2), 'up', (1 - 2 * (r.x * r.x + r.z * r.z)).toFixed(2), 'slide', (v.slideAngle * 57).toFixed(0), 'vy', v.vel.y.toFixed(1), 'hold', v.mods.hold.toFixed(2), 'ease', v.mods.ease.toFixed(2), 'curvR', (1 / Math.max(1e-4, Math.abs(d.curvature[race.progress.sample]!))).toFixed(0), 'maxYaw', v.maxYaw.toFixed(2), 'g', (Math.abs(v.yawNow) * v.speed / 9.81).toFixed(2), 'thr', inp.throttle, 'br', inp.brake); }
    race.postTick(v);
    if (race.events.respawned) { out.respawns++; if (!out.miss) out.miss = `${race.lastRespawnReason}@${s0.toFixed(0)}`; }
    if (race.progress.edge > 0 && !side) out.off++;
    if (v.airTime > 0) out.air++;
    if (Math.abs(v.vel.y - vy) > 1.2 && v.events.airTimeOnLand === 0) out.bump = Math.max(out.bump, Math.abs(v.vel.y - vy));
    vy = v.vel.y;
    out.maxS = Math.max(out.maxS, race.progress.s);
    if (race.phase === 'finished' || (side && race.progress.s > side.def.to + 14)) { out.ms = (t / 60) * 1000; break; }
  }
  v.dispose();
  return out;
}

it('steering help', async () => {
  await initRapier();
  for (const p of probeStages()) {
    const pw = createPhysicsWorld();
    const st = buildStagePhysics(pw, p);
    if (process.env['SIDES']) {
      st.sides.forEach((s, k) => {
        const r = drive(st, pw, !!process.env['FLAT'], s);
        console.log(`SIDE ${p.def.id} #${k} v ${(r.top * 3.6).toFixed(0)}/${(r.low * 3.6).toFixed(0)} ${s.def.kind} ${s.line.lengthM.toFixed(0)}m ${r.ms < 0 ? 'NOT DONE at ' + r.maxS.toFixed(0) : (r.ms / 1000).toFixed(1) + 's'} respawns ${r.respawns} wide ${r.onSide.toFixed(1)} air ${(r.air / 60).toFixed(1)}s bump ${r.bump.toFixed(1)} ${r.miss} cell ${st.terrain.cell.toFixed(1)}`);
      });
    } else {
      for (const h of [false, true]) {
        const r = drive(st, pw, h, null, Number(process.env['LATE'] ?? 14));
        console.log(`HELP ${p.def.id.padEnd(12)} ${h ? 'help' : 'none'} ${r.ms < 0 ? 'DNF' : (r.ms / 1000).toFixed(1) + 's'} off road ${(r.off / 60).toFixed(1)}s respawns ${r.respawns} ${r.miss} | top ${(r.top * 3.6).toFixed(0)} low ${(r.low * 3.6).toFixed(0)}`);
      }
    }
    st.dispose();
    pw.world.free();
  }
}, 600000);
