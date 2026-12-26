// A rival that takes every alternative path, against the same one that stays on the main road.
// npm run probe -- fox   [STAGES=..]
import { it } from 'vitest';
import * as THREE from 'three';
import { createPhysicsWorld, initRapier } from '../../src/core/physics';
import { buildStagePhysics } from '../../src/stage/stagePhysics';
import { STAGES } from '../../src/stage/stages';
import { Opponent } from '../../src/game/ai/opponent';
import { bestTyre } from '../../src/game/ai/aiSetup';
import { grudgeEntry } from '../../src/game/field';

const only = process.env['STAGES']?.split(',');

it('fox', async () => {
  await initRapier();
  for (const p of STAGES) {
    if (only && !only.includes(p.def.id)) continue;
    const pw = createPhysicsWorld();
    const stage = buildStagePhysics(pw, p);
    const res: string[] = [];
    let total = 0;
    for (const explore of [0, 1]) {
      const f = grudgeEntry('wren', 0, { key: p.def.id, pace: [0.92, 1], reference: 'comet', tyre: bestTyre(stage.data) });
      const o = new Opponent({ pw, stage, scene: new THREE.Scene(), ...f, explore, tier: p.def.tier, ghost: false, rubber: false, grid: stage.spawn });
      let resets = 0;
      let where = '';
      let wide = 0;
      let t = 0;
      for (; t < 240 * 60 && !o.finished; t++) {
        o.savePrev();
        o.fixedUpdate(true, t, o.position, o.u, true, o.u);
        pw.world.step(pw.eventQueue);
        const u0 = o.u;
        const on = o.onPath;
        o.postPhysics(t + 1, true);
        if (u0 - o.u > 5) {
          resets++;
          where += ` ${on ? 'path' : 'road'}@${u0.toFixed(0)}`;
        }
        if (o.onPath && o.vehicle?.wheelOffroad.every((x) => x)) wide++;
      }
      res.push(`${explore ? 'paths' : 'road '} ${(t / 60).toFixed(1)}s resets ${resets}${where}${explore ? ` taken ${o.pathsTaken} off it ${(wide / 60).toFixed(1)}s` : ''}`);
      total += explore ? -t / 60 : t / 60;
      o.dispose();
    }
    console.log(`FOX ${p.def.id.padEnd(12)} paths ${stage.sides.length} | ${res.join(' | ')} | gain ${total.toFixed(1)}s`);
    stage.dispose();
    pw.world.free();
  }
}, 600000);
