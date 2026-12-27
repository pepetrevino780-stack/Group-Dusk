// Rivals that drift: does it cost or win time, do they stay on the road? Alone on the stage, no paths.
// npm run probe -- slide   [STAGES=..] [PACE=1] [CAR=comet] [TRACE=1]
import { it } from 'vitest';
import * as THREE from 'three';
import { CONFIG } from '../../src/config';
import { createPhysicsWorld, initRapier } from '../../src/core/physics';
import { defaultSetup } from '../../src/car/setup';
import { buildStagePhysics } from '../../src/stage/stagePhysics';
import { probeStages } from '../helpers/probeStages';
import { Opponent } from '../../src/game/ai/opponent';
import { bestTyre } from '../../src/game/ai/aiSetup';
import { grudgeEntry, matchCars } from '../../src/game/field';

if (process.env['SET']) for (const [k, v] of Object.entries(JSON.parse(process.env['SET']) as Record<string, Record<string, unknown>>)) Object.assign(CONFIG[k as 'aiDrift'], v);

it('slide', async () => {
  await initRapier();
  const car = (process.env['CAR'] ?? 'comet') as 'comet';
  for (const p of probeStages()) {
    const pw = createPhysicsWorld();
    const stage = buildStagePhysics(pw, p);
    const res: string[] = [];
    const times: number[] = [];
    for (const drift of process.env['FAR'] ? [0.6, 2] : [0, 1]) {
      const far = drift === 2; // beyond the simulation bubble
      const f = grudgeEntry('silas', 0, { key: p.def.id, pace: [1, 1], tyre: bestTyre(stage.data) });
      matchCars([f], defaultSetup(car));
      if (f.setup.like) f.setup.like.level = 1;
      const o = new Opponent({ pw, stage, scene: new THREE.Scene(), ...f, gripUse: Number(process.env['PACE'] ?? 1), drift: far ? 0.6 : drift, explore: 0, tier: p.def.tier, ghost: false, rubber: false, grid: stage.spawn, nitro: process.env['NITRO'] !== '0' });
      const pilot = (o as unknown as { pilot: { zones: Array<{ from: number; to: number; speed: number }>; sliding: boolean } }).pilot;
      let wasB = false;
      let [t, resets, slideT, worst, off, kicks, wasKick] = [0, 0, 0, 0, 0, 0, false];
      for (; t < 240 * 60 && !o.finished; t++) {
        o.savePrev();
        o.fixedUpdate(true, t, o.position, o.u, !(far && t > 300), o.u);
        pw.world.step(pw.eventQueue);
        const u0 = o.u;
        o.postPhysics(t + 1, true);
        const v = o.vehicle!;
        if (process.env['BT'] && v.boosting !== wasB) { const q = o as unknown as { input: { throttle: number; brake: number }; freeS: number; driver: { index: number; speedCap: number }; plan: { profile: Float32Array } }; console.log('B', v.boosting ? 'ON ' : 'off', (t / 60).toFixed(2), 'u', o.u.toFixed(0), 'v', v.speed.toFixed(1), 'tank', v.nitro.toFixed(2), 'thr', q.input.throttle.toFixed(2), 'br', q.input.brake.toFixed(2), 'free', q.freeS.toFixed(2), 'want', (q.plan.profile[q.driver.index] ?? 0).toFixed(1), 'cap', q.driver.speedCap, 'gnd', v.groundedCount); }
        wasB = v.boosting;
        if (u0 - o.u > 5) resets++;
        const out = Math.abs(o.lateral) - o.halfRoad;
        if (v.driftDir !== 0) {
          slideT++;
          worst = Math.max(worst, out);
          if (process.env['TRACE'] && t % 6 === 0) console.log('T', (t / 60).toFixed(1), 'u', o.u.toFixed(0), 'v', v.speed.toFixed(1), 'lat', o.lateral.toFixed(1), 'half', o.halfRoad.toFixed(1), 'line', o.lineOffset.toFixed(1), 'slide', (v.slideAngle * 57).toFixed(0), 'hold', v.driftHold.toFixed(2), 'st', (o as unknown as { input: { steer: number } }).input.steer.toFixed(2));
        }
        if (out > 0) off++;
        if (v.kickS > 0 && !wasKick) kicks++;
        wasKick = v.kickS > 0;
      }
      times.push(t / 60);
      res.push(`${drift ? 'drift' : 'grip '} ${(t / 60).toFixed(1)}s boosts ${o.boosts}/${o.boostS.toFixed(0)}s${drift ? ` zones ${pilot.zones.length} [${pilot.zones.map((z) => z.speed.toFixed(0)).join(',')}] slides ${o.drifts} ${(slideT / 60).toFixed(1)}s kicks ${kicks} out ${worst.toFixed(1)}` : ''} off ${(off / 60).toFixed(1)}s resets ${resets}`);
      o.dispose();
    }
    console.log(`SLIDE ${p.def.id.padEnd(12)} ${res.join(' | ')} | costs ${((times[1] ?? 0) - (times[0] ?? 0)).toFixed(1)}s`);
    stage.dispose();
    pw.world.free();
  }
}, 600000);
