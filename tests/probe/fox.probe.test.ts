// A rival that takes every alternative path, against the same one that stays on the main road.
// npm run probe -- fox   [STAGES=..]
import { it } from 'vitest';
import * as THREE from 'three';
import { createPhysicsWorld, initRapier } from '../../src/core/physics';
import { buildStagePhysics } from '../../src/stage/stagePhysics';
import { probeStages } from '../helpers/probeStages';
import { Opponent } from '../../src/game/ai/opponent';
import { bestTyre } from '../../src/game/ai/aiSetup';
import { grudgeEntry } from '../../src/game/field';


it('fox', async () => {
  await initRapier();
  for (const p of probeStages()) {
    const pw = createPhysicsWorld();
    const stage = buildStagePhysics(pw, p);
    const res: string[] = [];
    let total = 0;
    for (const explore of [0, 1]) {
      const f = grudgeEntry('wren', 0, { key: p.def.id, pace: [0.92, 1], reference: 'comet', tyre: bestTyre(stage.data) });
      const o = new Opponent({ pw, stage, scene: new THREE.Scene(), ...f, ...(process.env['PACE'] ? { gripUse: Number(process.env['PACE']) } : {}), explore, tier: p.def.tier, ghost: false, rubber: false, grid: stage.spawn });
      let resets = 0;
      let where = '';
      let wide = 0;
      let t = 0;
      let v0 = 0;
      let [sq, worst, offs] = [0, 0, 0];
      const plan0 = (o as unknown as { plan: { line: { offset: Float32Array } } }).plan;
      for (; t < 240 * 60 && !o.finished; t++) {
        o.savePrev();
        o.fixedUpdate(true, t, o.position, o.u, true, o.u);
        pw.world.step(pw.eventQueue);
        const u0 = o.u;
        const on = o.onPath;
        o.postPhysics(t + 1, true);
        if (process.env['HITS'] && o.vehicle) {
          const q = o.vehicle.vel.length();
          if (v0 - q > 12) {
            const p0 = o.vehicle.currPos;
            const X = stage.features;
            const all = Object.entries({ bales: stage.bales, rocks: stage.rocks, rails: X.rails, walls: X.walls, boulders: X.boulders, houses: X.houses, lamps: X.lamps.map((l) => ({ ...l, hx: 0.1, hz: 0.1 })) }).flatMap(([k, l]) => (l as Array<{ x: number; z: number }>).map((b) => ({ k, d: Math.hypot(b.x - p0.x, b.z - p0.z) })));
            for (let i = 0; i < stage.trees.count; i++) all.push({ k: 'tree', d: Math.hypot(stage.trees.pos[i * 3]! - p0.x, stage.trees.pos[i * 3 + 2]! - p0.z) });
            all.sort((a, b) => a.d - b.d);
            console.log('HIT', p.def.id, explore, 'u', o.u.toFixed(0), 'lat', o.lateral.toFixed(1), 'edge', (Math.abs(o.lateral) - o.halfRoad).toFixed(1), `${v0.toFixed(0)}>${q.toFixed(0)}`, all.slice(0, 3).map((a) => `${a.k} ${a.d.toFixed(1)}`).join(', '));
          }
          v0 = q;
        }
        if (process.env['FROM'] && u0 > Number(process.env['FROM']) && u0 < Number(process.env['TO']) && t % 6 === 0 && o.vehicle && explore === Number(process.env['EXPLORE'] ?? 0)) {
          const v = o.vehicle;
          const { plan, input: inp } = o as unknown as { plan: { profile: Float32Array; line: { offset: Float32Array; curvature: Float32Array } }; input: { steer: number; throttle: number; brake: number } };
          console.log('T', (t / 60).toFixed(1), 'u', u0.toFixed(0), 'v', v.speed.toFixed(1), 'lat', o.lateral.toFixed(1), 'y', v.currPos.y.toFixed(1), 'air', v.airTime.toFixed(2), 'slide', (v.slideAngle * 57).toFixed(0), 'off', v.wheelOffroad.filter((x) => x).length, 'vy', v.vel.y.toFixed(1), 'want', plan.profile[o.sample]?.toFixed(1), 'line', plan.line.offset[o.sample]?.toFixed(1), 'R', (1 / Math.max(1e-4, Math.abs(plan.line.curvature[o.sample] ?? 0))).toFixed(0), 'road', (1 / Math.max(1e-4, Math.abs(stage.data.curvature[o.sample] ?? 0))).toFixed(0), 'st', inp.steer.toFixed(2), 'th', inp.throttle, 'br', inp.brake.toFixed(1));
        }
        if (u0 - o.u > 5) {
          resets++;
          where += ` ${on ? 'path' : 'road'}@${u0.toFixed(0)}`;
        }
        if (o.onPath && o.vehicle?.wheelOffroad.every((x) => x)) wide++;
        if (!o.onPath) {
          const e = Math.abs(o.lateral - (plan0.line.offset[o.sample] ?? 0));
          sq += e * e;
          worst = Math.max(worst, e);
          if (Math.abs(o.lateral) > o.halfRoad) offs++;
        }
      }
      res.push(`${explore ? 'paths' : 'road '} ${(t / 60).toFixed(1)}s resets ${resets}${where} err ${Math.sqrt(sq / t).toFixed(2)} max ${worst.toFixed(1)} off ${(offs / 60).toFixed(1)}s${explore ? ` taken ${o.pathsTaken} off it ${(wide / 60).toFixed(1)}s` : ''}`);
      total += explore ? -t / 60 : t / 60;
      o.dispose();
    }
    console.log(`FOX ${p.def.id.padEnd(12)} paths ${stage.sides.length} | ${res.join(' | ')} | gain ${total.toFixed(1)}s`);
    stage.dispose();
    pw.world.free();
  }
}, 600000);
