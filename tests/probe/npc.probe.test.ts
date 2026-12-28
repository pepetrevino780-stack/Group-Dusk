// One rival at a time, in every body, with the numbers of the same player's car: does his drivetrain get him round?
// npm run probe -- npc   [CARS=..] [STAGES=..] [ME=comet UP=2] [GRIP=1]
import { it } from 'vitest';
import * as THREE from 'three';
import { createPhysicsWorld, initRapier } from '../../src/core/physics';
import { defaultSetup } from '../../src/car/setup';
import { Opponent } from '../../src/game/ai/opponent';
import { bestTyre } from '../../src/game/ai/aiSetup';
import { buildField, matchCars } from '../../src/game/field';
import { buildStagePhysics } from '../../src/stage/stagePhysics';
import { getStage } from '../../src/stage/stages';
import type { CarId } from '../../src/types';

const cars = (process.env['CARS'] ?? 'vagn,kaze,sturm,tempest,spectra,titan').split(',') as CarId[];
const stages = (process.env['STAGES'] ?? 'forest-04,snow-02,desert-03,city-03,tunnel-03,coast-04,volcano-04,savanna-05').split(',');
const l = Number(process.env['UP'] ?? 2);

it('npc', async () => {
  await initRapier();
  for (const id of stages) {
    const pw = createPhysicsWorld();
    const stage = buildStagePhysics(pw, getStage(id));
    const me = { ...defaultSetup((process.env['ME'] ?? 'comet') as CarId), upgrades: { engine: l, turbo: l, suspension: l, tyres: l, brakes: l, chassis: l } };
    const row: string[] = [];
    for (const car of cars) {
      const g = Number(process.env['GRIP'] ?? 1);
      const [f] = matchCars(buildField({ key: id, pace: [g, g], tyre: bestTyre(stage.data), count: 1, cars: [car] }), me);
      const r = new Opponent({ pw, stage, scene: new THREE.Scene(), ...f!, drift: Number(process.env['DRIFT'] ?? 1), explore: 0, rubber: false, tier: 1, ghost: false, grid: stage.spawn });
      let [off, back] = [0, 0];
      const where: number[] = [];
      for (let t = 0; t < 200 * 60 && !r.finished; t++) {
        r.savePrev();
        r.fixedUpdate(true, t, r.position, r.u, true, r.u);
        pw.world.step(pw.eventQueue);
        const u = r.u;
        r.postPhysics(t + 1, true);
        if (u - r.u > 5) {
          back++;
          if (process.env['WHERE']) where.push(-Math.round(u));
        }
        if (Math.abs(r.lateral) > r.halfRoad) {
          off++;
          if (process.env['WHERE'] && off % 20 === 1) where.push(Math.round(r.u));
        }
      }
      row.push(`${car} ${r.finished ? (r.finishMs / 1000).toFixed(1) : 'DNF'} off ${(off / 60).toFixed(1)} back ${back} dr ${r.drifts}${where.length ? ` @${where.join(',')}` : ''}`.padEnd(38));
      r.dispose();
    }
    console.log(`${id.padEnd(11)} ${row.join('| ')}`);
    stage.dispose();
    pw.world.free();
  }
}, 20_000_000);
