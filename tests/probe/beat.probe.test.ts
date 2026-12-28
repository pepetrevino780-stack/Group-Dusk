// Can it be won? A driver of a given skill in the player's own car (he drifts and uses nitro like the rivals do, and
// gets the same tow and catch-up boost) races the real Career grids. Prints places and gaps, and a summary.
// npm run probe -- beat   [DIFF=easy,normal,hard] [STAGES=..|all] [CAR=comet] [UP=0] [SKILL=0.9,1,1.1] [RUBBER=1] [DRIFT=1]
import { it } from 'vitest';
import * as THREE from 'three';
import { CONFIG } from '../../src/config';
import { createPhysicsWorld, initRapier } from '../../src/core/physics';
import { defaultSetup } from '../../src/car/setup';
import { buildStagePhysics } from '../../src/stage/stagePhysics';
import { CAREER_IDS, getStage } from '../../src/stage/stages';
import { Opponent } from '../../src/game/ai/opponent';
import { bestTyre } from '../../src/game/ai/aiSetup';
import { defend, gaps, inTow, packMove, type PackCar, type PackMove } from '../../src/game/ai/pack';
import { addGrudges, buildField } from '../../src/game/field';
import { careerPace, tuneField } from '../../src/game/difficulty';
import { RIVAL_IDS, type RivalId } from '../../src/game/grudge';
import { gridPoses } from '../../src/game/session';
import type { CarId, CarSetup, Difficulty } from '../../src/types';

const env = (k: string, d: string): string => process.env[k] ?? d;
const STAGES = env('STAGES', 'forest-02,forest-06,desert-01,desert-03,snow-02,snow-06');
const IDS = STAGES === 'all' ? CAREER_IDS : STAGES.split(',');
const UP = Number(env('UP', '0'));

it('beat', async () => {
  await initRapier();
  const sum: Record<string, { places: number[]; gap: number[] }> = {};
  for (const diff of env('DIFF', 'easy,normal,hard').split(',') as Difficulty[]) for (const id of IDS) for (const skill of env('SKILL', '0.9,1,1.1').split(',').map(Number)) {
    const pw = createPhysicsWorld();
    const stage = buildStagePhysics(pw, getStage(id));
    const d = stage.data;
    const tier = d.params.def.tier;
    const tyre = bestTyre(d);
    const mine: CarSetup = { ...defaultSetup(env('CAR', 'comet') as CarId), tyre, upgrades: { engine: UP, turbo: UP, suspension: UP, tyres: UP, brakes: UP, chassis: UP } };
    const o = { key: id, tyre, pace: careerPace(diff, tier, id) };
    const k0 = CAREER_IDS.indexOf(id);
    const who = [0, 2, 4].map((k) => RIVAL_IDS[(k0 + k) % RIVAL_IDS.length] as RivalId);
    const field = tuneField(addGrudges(buildField({ ...o, count: 5 }), who, { roxy: 0, silas: 0, wren: 0, juno: 0, greta: 0 }, o), mine, diff, id);
    const grid = gridPoses(d, 6);
    const scene = new THREE.Scene();
    const rubber = env('RUBBER', '0') === '1';
    const me = new Opponent({ pw, stage, scene, rival: { name: 'You', carId: mine.carId, personality: { lineNoiseM: 0.5, mistakeChancePerCorner: Number(env('MISS', '0.05')), reactionDelayS: 0.22, aggression: 0.6 } }, setup: mine, gripUse: skill, drift: Number(env('DRIFT', '0.8')), explore: Number(env('EXPLORE', '0')), rubber: false, seed: Number(env('SEED', '11')), tier, ghost: false, grid: grid[0]! });
    const opp = field.map((f, i) => new Opponent({ pw, stage, scene, ...f, explore: f.explore ?? CONFIG.rivalPaths.others, rubber, tier, ghost: false, grid: grid[i + 1]! }));
    const all = [me, ...opp];
    const cars: PackCar[] = all.map(() => ({ u: 0, lat: 0, speed: 0 }));
    const out: PackMove = { shift: 0, cap: Infinity };
    let [t, close, lead] = [0, 0, 0];
    for (; t < 260 * 60 && !(me.finished && opp.some((x) => x.finished) && t % 600 === 0) && all.some((x) => !x.finished); t++) {
      all.forEach((x, i) => Object.assign(cars[i]!, { u: x.finished ? -1e6 : x.u, lat: x.lateral, speed: x.speed }));
      const top = Math.max(0, ...all.map((x) => (x.finished ? 0 : x.u)));
      all.forEach((x, i) => {
        packMove(cars, i, x.lineOffset, x.halfRoad, out, i === 0 ? 0 : x.bendAhead);
        // A person goes for gaps the pack rules leave alone
        if (i === 0 && out.cap < Infinity && x.near.ahead > 5.2) out.cap = Infinity;
        x.setPack(i === 0 ? out.shift : defend(cars[i]!, cars[0]!, x.lineOffset, x.halfRoad, out.shift, x.aggression, x.bendAhead), out.cap);
        x.setDraft(inTow(cars, i));
        gaps(cars, i, x.near);
        x.savePrev();
        x.fixedUpdate(true, t, me.position, me.u, true, top);
      });
      pw.world.step(pw.eventQueue);
      all.forEach((x) => x.postPhysics(t + 1, true));
      if (!me.finished) {
        if (opp.some((x) => Math.abs(x.u - me.u) < 25)) close++;
        if (opp.every((x) => x.u < me.u)) lead++;
      }
    }
    const m = me.finished ? me.finishMs / 1000 : 999;
    const times = opp.map((x) => (x.finished ? x.finishMs / 1000 : 999)).sort((a, b) => a - b);
    const place = 1 + times.filter((x) => x < m).length;
    const s = (sum[`${diff} ${skill}`] ??= { places: [], gap: [] });
    s.places.push(place);
    s.gap.push(m - times[0]!);
    if (env('QUIET', '') === '') console.log(`BEAT ${diff.padEnd(6)} ${id.padEnd(9)} skill ${skill} P${place} ${m.toFixed(1)}s, best rival ${(times[0]! - m).toFixed(1)}, near ${Math.round((close / m / 60) * 100)}%, led ${Math.round((lead / m / 60) * 100)}%  rivals ${times.map((x) => x.toFixed(1)).join(' ')}`);
    all.forEach((x) => x.dispose());
    stage.dispose();
    pw.world.free();
  }
  for (const [k, v] of Object.entries(sum)) console.log(`SUM ${k.padEnd(13)} wins ${v.places.filter((p) => p === 1).length}/${v.places.length}  mean place ${(v.places.reduce((a, b) => a + b, 0) / v.places.length).toFixed(1)}  behind the best rival by ${(v.gap.reduce((a, b) => a + b, 0) / v.gap.length).toFixed(1)} s  (${v.places.join(' ')})`);
}, 7_200_000);
