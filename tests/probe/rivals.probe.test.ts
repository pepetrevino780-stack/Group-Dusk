// How hard are the rivals? A stand-in player (Easy handling, nitro) at three skill levels races the
// real Career grid. Prints the place, the gap to the best rival and how close it was.
// npm run probe -- rivals   [STAGES=forest-01,snow-02] [DIFF=easy,normal,hard] [CAR=comet UP=0] [SKILL=0.9,1.0] [RUBBER=1]
import { it } from 'vitest';
import * as THREE from 'three';
import { CONFIG } from '../../src/config';
import { emptyInput } from '../../src/core/input';
import { createPhysicsWorld, initRapier } from '../../src/core/physics';
import { Vehicle } from '../../src/car/vehicle';
import { defaultSetup } from '../../src/car/setup';
import { buildStagePhysics } from '../../src/stage/stagePhysics';
import { ProgressTracker } from '../../src/stage/progress';
import { getStage } from '../../src/stage/stages';
import { Opponent } from '../../src/game/ai/opponent';
import { bestTyre, makeAutoDriver, planDriver } from '../../src/game/ai/aiSetup';
import { catchUp, defend, draftStep, gaps, inTow, packMove, type PackCar, type PackMove } from '../../src/game/ai/pack';
import { addGrudges, buildField } from '../../src/game/field';
import { careerPace, tuneField } from '../../src/game/difficulty';
import type { Difficulty } from '../../src/types';
import { RIVAL_IDS, type RivalId } from '../../src/game/grudge';
import { gridPoses } from '../../src/game/session';

const SKILL: Record<string, number> = process.env['SKILL'] ? Object.fromEntries(process.env['SKILL'].split(',').map((x) => [x, Number(x)])) : { novice: 0.82, decent: 0.92, good: 1.04 };
/** Upgrade level of every part of the player's car. */
const UP = Number(process.env['UP'] ?? 0);
const STAGES = (process.env['STAGES'] ?? 'forest-01,desert-01,snow-01,forest-02,forest-03,desert-05,snow-05,snow-06').split(',');

it('rivals', async () => {
  await initRapier();
  const tally: Record<string, number[]> = {};
  for (const diff of (process.env['DIFF'] ?? 'easy,normal,hard').split(',') as Difficulty[]) for (const id of STAGES) for (const [name, skill] of Object.entries(SKILL)) {
    const pw = createPhysicsWorld();
    const stage = buildStagePhysics(pw, getStage(id));
    const d = stage.data;
    const tier = d.params.def.tier;
    const tyre = bestTyre(d);
    const fo = { key: id, tyre, pace: careerPace(diff, tier, id) };
    const k0 = STAGES.indexOf(id);
    const who = [0, 2, 4].map((k) => RIVAL_IDS[(k0 + k) % RIVAL_IDS.length] as RivalId); // three named rivals, changing by stage
    const field = addGrudges(buildField({ ...fo, count: 5 }), who, { roxy: 0, silas: 0, wren: 0, juno: 0, greta: 0 }, fo).map((f) => ({ ...f, explore: f.explore ?? CONFIG.rivalPaths.others, ...(process.env['RUBBER'] ? { rubber: process.env['RUBBER'] === '1' } : {}) }));
    const grid = gridPoses(d, 6);
    const scene = new THREE.Scene();
    const setup = { ...defaultSetup((process.env['CAR'] ?? 'comet') as 'comet'), tyre, upgrades: { engine: UP, turbo: UP, suspension: UP, tyres: UP, brakes: UP, chassis: UP } };
    const me = new Vehicle({ world: pw.world, surfaces: pw.surfaces, setup, spawn: grid[0]!, easy: true, stageGripMul: d.params.gripMul ?? 1, waterAt: stage.waterAt });
    const plan = planDriver(d, setup, { gripUse: skill, seed: 5 });
    const drv = makeAutoDriver(plan, setup);
    drv.relocate(grid[0]!.pos.x, grid[0]!.pos.z);
    const prog = new ProgressTracker(stage.index);
    prog.reset(d.spawnIndex);
    prog.update(grid[0]!.pos.x, grid[0]!.pos.z);
    tuneField(field, setup, diff, id);
    const opp = field.map((f, i) => new Opponent({ pw, stage, scene, ...f, tier, ghost: false, grid: grid[i + 1]! }));
    let u = prog.s;
    let last = prog.s;
    const finishU = (d.dist[d.gates[d.gates.length - 1]!] ?? d.lengthM) + (d.closed ? d.lengthM * (d.params.def.laps - 1) : 0);
    let mine = -1;
    const inp = emptyInput();
    const cars: PackCar[] = [0, ...opp].map(() => ({ u: 0, lat: 0, speed: 0 }));
    const out: PackMove = { shift: 0, cap: Infinity };
    let close = 0;
    let running = 0;
    let swaps = 0;
    let lead = -1;
    const resp = opp.map(() => 0);
    let t = 0;
    let markU = u;
    let markT = 0;
    let resets = 0;
    let knocks = 0;
    let knockT = -999;
    let pushed = 0;
    let vPrev = 0;
    for (; t < 240 * 60 && (mine < 0 || opp.some((o) => !o.finished)); t++) {
      Object.assign(cars[0]!, { u: mine >= 0 ? -1e6 : u, lat: prog.hit.lateral, speed: me.speed });
      opp.forEach((o, i) => Object.assign(cars[i + 1]!, { u: o.finished ? -1e6 : o.u, lat: o.lateral, speed: o.speed }));
      const top = Math.max(mine < 0 ? u : 0, ...opp.map((o) => (o.finished ? 0 : o.u)));
      const half = (d.width[prog.sample] ?? 6) / 2;
      packMove(cars, 0, plan.line.offset[prog.sample] ?? 0, half, out, 0);
      drv.lateral += Math.max(-0.05, Math.min(0.05, out.shift - drv.lateral));
      drv.speedCap = out.cap;
      const q = me.currQuat;
      const fx = 1 - 2 * (q.y * q.y + q.z * q.z);
      const fz = 2 * (q.x * q.z - q.w * q.y);
      const l = Math.hypot(fx, fz) || 1;
      me.savePrev();
      drv.update({ x: me.currPos.x, z: me.currPos.z, fx: fx / l, fz: fz / l, speed: me.speed, slip: Math.max(me.wheelSlip[2]!, me.wheelSlip[3]!) }, 1 / 60, inp);
      inp.boost = mine < 0 && inp.throttle > 0.9 && me.nitro > (me.boosting ? 0.1 : 0.6);
      if (mine >= 0) { inp.throttle = 0; inp.brake = 1; }
      me.mods.catchUp = catchUp(top - u);
      me.mods.draft = draftStep(me.mods.draft, inTow(cars, 0), 1 / 60);
      me.fixedUpdate(inp, 1 / 60);
      opp.forEach((o, i) => {
        packMove(cars, i + 1, o.lineOffset, o.halfRoad, out, o.bendAhead);
        o.setPack(defend(cars[i + 1]!, cars[0]!, o.lineOffset, o.halfRoad, out.shift, o.aggression, o.bendAhead), out.cap);
        o.setDraft(inTow(cars, i + 1));
        gaps(cars, i + 1, o.near);
        o.savePrev();
        o.fixedUpdate(true, t, me.currPos, u, true, top);
      });
      pw.world.step(pw.eventQueue);
      me.captureCurrent();
      prog.update(me.currPos.x, me.currPos.z);
      let ds = prog.s - last;
      if (d.closed) ds += ds < -d.lengthM / 2 ? d.lengthM : ds > d.lengthM / 2 ? -d.lengthM : 0;
      last = prog.s;
      u += ds;
      if (mine < 0 && u >= finishU) mine = t + 1;
      // A knock: speed changes far faster than tyres can do it, with a rival close by
      const dv = Math.abs(me.vel.length() - vPrev);
      vPrev = me.vel.length();
      if (mine < 0 && dv > 0.9 && opp.some((o) => o.position.distanceTo(me.currPos) < 4.6)) {
        knocks++;
        knockT = t;
      }
      if (mine < 0 && (t - markT > 150 || Math.abs(prog.hit.lateral) > half + 11)) {
        if (u - markU < 9 || Math.abs(prog.hit.lateral) > half + 11) {
          resets++;
          if (t - knockT < 420) pushed++;
          const i = Math.max(0, prog.sample - 4);
          me.respawn({ pos: { x: d.pos[i * 3]!, y: d.pos[i * 3 + 1]! + 0.6, z: d.pos[i * 3 + 2]! }, rot: { x: 0, y: Math.sin(Math.atan2(-d.tan[i * 3 + 2]!, d.tan[i * 3]!) / 2), z: 0, w: Math.cos(Math.atan2(-d.tan[i * 3 + 2]!, d.tan[i * 3]!) / 2) } });
          drv.relocate(me.currPos.x, me.currPos.z);
          vPrev = 0;
        }
        markU = u;
        markT = t;
      }
      opp.forEach((o, i) => {
        const u0 = o.u;
        o.postPhysics(t + 1, true);
        if (u0 - o.u > 5) resp[i]!++;
      });
      if (mine < 0) {
        running++;
        if (opp.some((o) => Math.abs(o.u - u) < 25)) close++;
        const p = opp.filter((o) => o.u > u).length;
        if (p !== lead) { swaps++; lead = p; }
      }
    }
    const times = opp.map((o) => o.finishMs / 1000).sort((a, b) => a - b);
    const m = mine / 60;
    const place = 1 + times.filter((x) => x > 0 && x < m).length;
    (tally[`${diff} ${name}`] ??= []).push(place);
    console.log(`RIV ${diff.padEnd(6)} ${id.padEnd(10)} ${name.padEnd(7)} P${place} me ${m.toFixed(1)}s best ${(times[0]! - m).toFixed(1)} last ${(times[4]! - m).toFixed(1)} | near a rival ${Math.round((close / running) * 100)}% | places changed ${swaps} | resets ${resets} knocks ${knocks} pushed ${pushed} | rivals reset ${resp.reduce((a, b) => a + b, 0)} boosts ${opp.map((o) => `${o.boosts}/${o.boostS.toFixed(0)}s`).join(' ')} drifts ${opp.map((o) => o.drifts).join(' ')}`);
    opp.forEach((o) => o.dispose());
    me.dispose();
    stage.dispose();
    pw.world.free();
  }
  for (const [k, v] of Object.entries(tally)) console.log(`SUM ${k.padEnd(16)} places ${v.join(' ')}  mean ${(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1)}  wins ${v.filter((x) => x === 1).length}/${v.length}`);
}, 3_600_000);
