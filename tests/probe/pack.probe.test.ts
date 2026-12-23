// Pack racing check (npm run probe): full grids on every stage, no player. Prints finish spread,
// respawns and time off the road.
import { it } from 'vitest';
import * as THREE from 'three';
import { CONFIG } from '../../src/config';
import { createPhysicsWorld, initRapier } from '../../src/core/physics';
import { buildStagePhysics } from '../../src/stage/stagePhysics';
import { getStage, CAREER_IDS } from '../../src/stage/stages';
import { Opponent } from '../../src/game/ai/opponent';
import { bestTyre } from '../../src/game/ai/aiSetup';
import { packMove, type PackCar, type PackMove } from '../../src/game/ai/pack';
import { buildField } from '../../src/game/field';
import { gridPoses } from '../../src/game/session';
import { TIERS, challengeRace } from '../../src/game/challenge';
import { defaultSetup } from '../../src/car/setup';

const out: PackMove = { shift: 0, cap: Infinity };
const PACK = !process.env['NOPACK'];

it('pack', async () => {
  await initRapier();
  const only = process.env['STAGE'];
  const runs: Array<{ id: string; tier: number; ch: boolean }> = [];
  for (const id of CAREER_IDS) runs.push({ id, tier: getStage(id).def.tier, ch: false });
  for (const t of TIERS) for (let r = 1; r <= 4; r++) runs.push({ id: challengeRace(t.tier, r)!.stageId, tier: t.tier, ch: true });
  for (const run of runs) {
    if (only && run.id !== only) continue;
    const pw = createPhysicsWorld();
    const stage = buildStagePhysics(pw, getStage(run.id));
    const tyre = bestTyre(stage.data);
    const pace = CONFIG.field.careerPace;
    const g = CONFIG.ai.gripUse[run.tier - 1]!;
    const n = run.ch ? CONFIG.field.challengeCars[run.tier - 1]! - 1 : 5;
    const named = run.ch ? TIERS[run.tier - 1]!.rivals.map((rival, i) => ({ rival, setup: { ...defaultSetup(rival.carId), tyre }, gripUse: g, seed: 99 + i, rubber: false })) : [];
    const field = [...named, ...buildField({ key: run.id, count: n - named.length, reference: named[0]?.rival.carId ?? 'comet', tyre, pace: run.ch ? [g * CONFIG.field.fillerPace[0], g * CONFIG.field.fillerPace[1]] : [pace[0], pace[1]] })];
    const grid = gridPoses(stage.data, n + 1);
    const scene = new THREE.Scene();
    const opp = field.map((f, i) => new Opponent({ pw, stage, scene, ...f, rubber: false, tier: run.tier, ghost: false, grid: grid[i + 1]! }));
    const cars: PackCar[] = opp.map(() => ({ u: 0, lat: 0, speed: 0 }));
    const off = opp.map(() => 0);
    const resp = opp.map(() => 0);
    const where = opp.map(() => [] as string[]);
    let t = 0;
    for (; t < 200 * 60 && opp.some((o) => !o.finished); t++) {
      opp.forEach((o, i) => Object.assign(cars[i]!, { u: o.finished ? -1e6 : o.u, lat: o.lateral, speed: o.speed }));
      opp.forEach((o, i) => {
        if (PACK) {
          packMove(cars, i, o.lineOffset, o.halfRoad, out, o.curvAhead);
          o.setPack(out.shift, out.cap);
        }
        o.savePrev();
        o.fixedUpdate(true, t, o.position, o.u, true, Math.max(...opp.map((q) => (q.finished ? 0 : q.u))));
      });
      pw.world.step(pw.eventQueue);
      opp.forEach((o, i) => {
        const u0 = o.u;
        o.postPhysics(t + 1, true);
        if (u0 - o.u > 5) {
          resp[i]!++;
          where[i]!.push(`${u0.toFixed(0)}@${(t / 60).toFixed(0)}s`);
        }
        if (Math.abs(o.lateral) > o.halfRoad + 1.5) off[i]!++;
      });
    }
    console.log(`${run.ch ? 'CH' + run.tier : 'car'} ${run.id.padEnd(13)} ` + opp.map((o, i) => `${o.setup.carId.slice(0, 5)} ${(o.finishMs / 1000).toFixed(0)}s off${(off[i]! / 60).toFixed(0)} r${resp[i]}${where[i]!.length ? '[' + where[i]!.slice(0, 3).join(',') + ']' : ''}`).join(' | '));
    opp.forEach((o) => o.dispose());
    stage.dispose();
    pw.world.free();
  }
}, 900_000);
