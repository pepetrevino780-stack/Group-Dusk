// How far is the best rival away? Times of the real Career grids at each difficulty, next to what one car of the
// player's kind does alone on the road (no tow, no catch-up boost) in the hands of drivers of rising skill.
// npm run probe -- reach   [STAGES=..|all] [CAR=comet] [UP=0] [SKILL=0.9,1,1.1,1.2]
import { it } from 'vitest';
import * as THREE from 'three';
import { CONFIG } from '../../src/config';
import { createPhysicsWorld, initRapier } from '../../src/core/physics';
import { defaultSetup } from '../../src/car/setup';
import { buildStagePhysics } from '../../src/stage/stagePhysics';
import { CAREER_IDS, getStage } from '../../src/stage/stages';
import { Opponent } from '../../src/game/ai/opponent';
import { bestTyre } from '../../src/game/ai/aiSetup';
import { gaps, inTow, packMove, type PackCar, type PackMove } from '../../src/game/ai/pack';
import { addGrudges, buildField } from '../../src/game/field';
import { careerPace, tuneField } from '../../src/game/difficulty';
import { RIVAL_IDS, type RivalId } from '../../src/game/grudge';
import { gridPoses } from '../../src/game/session';
import { DIFFICULTIES, type CarId, type CarSetup } from '../../src/types';

const env = (k: string, d: string): string => process.env[k] ?? d;
const IDS = env('STAGES', 'all') === 'all' ? CAREER_IDS : env('STAGES', '').split(',');
const UP = Number(env('UP', '0'));
const SKILL = env('SKILL', '0.9,1,1.1,1.2').split(',').map(Number);

it('reach', async () => {
  await initRapier();
  const ahead: Record<string, number[]> = {};
  for (const id of IDS) {
    const pw = createPhysicsWorld();
    const stage = buildStagePhysics(pw, getStage(id));
    const d = stage.data;
    const tier = d.params.def.tier;
    const tyre = bestTyre(d);
    const mine: CarSetup = { ...defaultSetup(env('CAR', 'comet') as CarId), tyre, upgrades: { engine: UP, turbo: UP, suspension: UP, tyres: UP, brakes: UP, chassis: UP } };
    const run = (cars: Opponent[]): number[] => {
      const pack: PackCar[] = cars.map(() => ({ u: 0, lat: 0, speed: 0 }));
      const out: PackMove = { shift: 0, cap: Infinity };
      for (let t = 0; t < 200 * 60 && cars.some((x) => !x.finished); t++) {
        cars.forEach((x, i) => Object.assign(pack[i]!, { u: x.finished ? -1e6 : x.u, lat: x.lateral, speed: x.speed }));
        const top = Math.max(0, ...cars.map((x) => (x.finished ? 0 : x.u)));
        cars.forEach((x, i) => {
          packMove(pack, i, x.lineOffset, x.halfRoad, out, x.bendAhead);
          x.setPack(out.shift, out.cap);
          x.setDraft(inTow(pack, i));
          gaps(pack, i, x.near);
          x.savePrev();
          x.fixedUpdate(true, t, x.position, x.u, true, top);
        });
        pw.world.step(pw.eventQueue);
        cars.forEach((x) => x.postPhysics(t + 1, true));
      }
      const r = cars.map((x) => (x.finished ? x.finishMs / 1000 : 999)).sort((a, b) => a - b);
      cars.forEach((x) => x.dispose());
      return r;
    };
    const grid = gridPoses(d, 6);
    const scene = new THREE.Scene();
    const best: Record<string, number> = {};
    const text: string[] = [];
    for (const diff of DIFFICULTIES) {
      const o = { key: id, tyre, pace: careerPace(diff, tier, id) };
      const k0 = CAREER_IDS.indexOf(id);
      const who = [0, 2, 4].map((k) => RIVAL_IDS[(k0 + k) % RIVAL_IDS.length] as RivalId);
      const field = tuneField(addGrudges(buildField({ ...o, count: 5 }), who, { roxy: 0, silas: 0, wren: 0, juno: 0, greta: 0 }, o), mine, diff, id);
      const r = run(field.map((f, i) => new Opponent({ pw, stage, scene, ...f, explore: f.explore ?? CONFIG.rivalPaths.others, rubber: false, tier, ghost: false, grid: grid[i + 1]! })));
      best[diff] = r[0]!;
      text.push(`${diff} ${r[0]!.toFixed(1)}-${r[4]!.toFixed(1)} (${((1000 * r[0]!) / d.params.def.medalTimesMs.author).toFixed(3)})`);
    }
    const solo = SKILL.map((s) => run([new Opponent({ pw, stage, scene, rival: { name: 'You', carId: mine.carId, personality: { lineNoiseM: 0.5, mistakeChancePerCorner: 0, reactionDelayS: 0.2, aggression: 0.6 } }, setup: mine, gripUse: s, drift: Number(env('DRIFT', '0.8')), explore: Number(env('EXPLORE', '0')), rubber: false, seed: Number(env('SEED', '11')), tier, ghost: false, grid: grid[0]! })])[0]!);
    for (const diff of DIFFICULTIES) SKILL.forEach((s, i) => (ahead[`${diff} ${s}`] ??= []).push(best[diff]! - solo[i]!));
    console.log(`REACH ${id.padEnd(9)} ${text.join('  ')}  | alone ${SKILL.map((s, i) => `${s}: ${solo[i]!.toFixed(1)}`).join('  ')}`);
    stage.dispose();
    pw.world.free();
  }
  for (const [k, v] of Object.entries(ahead)) console.log(`SUM ${k.padEnd(12)} ahead of the best rival on ${v.filter((x) => x > 0).length}/${v.length}, by ${(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1)} s on average (${v.map((x) => x.toFixed(1)).join(' ')})`);
}, 7_200_000);
