// Sets the pace of the Career grids: for every race and difficulty, the drivers get quicker or calmer until the best of
// them finishes in CONFIG.difficulty.target x the author time. Writes the table the game reads (src/game/paceTable.ts);
// races that are not measured keep their row. On flat-out tracks the pace hardly matters, so it stays within limits. Run it after a track or the driving changed.
// npm run probe -- balance   [STAGES=..|all] [DIFF=easy,normal,hard] [TRIES=5] [OUT=file]
import { it } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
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
import { DIFFICULTIES, type Difficulty } from '../../src/types';

const env = (k: string, d: string): string => process.env[k] ?? d;
const IDS = env('STAGES', 'all') === 'all' ? CAREER_IDS : env('STAGES', '').split(',');
const DIFFS = env('DIFF', 'easy,normal,hard').split(',') as Difficulty[];
const TRIES = Number(env('TRIES', '5'));
const OUT = env('OUT', 'src/game/paceTable.ts');

it('balance', async () => {
  await initRapier();
  const table: Record<string, number[]> = {};
  if (existsSync(OUT)) for (const m of readFileSync(OUT, 'utf8').matchAll(/'([\w-]+)': \[([^\]]+)\]/g)) table[m[1]!] = m[2]!.split(',').map(Number);
  for (const id of IDS) {
    const pw = createPhysicsWorld();
    const stage = buildStagePhysics(pw, getStage(id));
    const d = stage.data;
    const tier = d.params.def.tier;
    const tyre = bestTyre(d);
    const mine = { ...defaultSetup('comet'), tyre };
    const grid = gridPoses(d, 6);
    const scene = new THREE.Scene();
    const author = d.params.def.medalTimesMs.author / 1000;
    /** Best finish of the grid with this trim, over the author time. */
    const race = (diff: Difficulty, trim: number): number => {
      const base = careerPace(diff, tier);
      const o = { key: id, tyre, pace: [base[0] + trim, base[1] + trim] as [number, number] };
      const k0 = Math.max(0, CAREER_IDS.indexOf(id));
      const who = [0, 2, 4].map((k) => RIVAL_IDS[(k0 + k) % RIVAL_IDS.length] as RivalId);
      const field = tuneField(addGrudges(buildField({ ...o, count: 5 }), who, { roxy: 0, silas: 0, wren: 0, juno: 0, greta: 0 }, o), mine, diff, id);
      const cars = field.map((f, i) => new Opponent({ pw, stage, scene, ...f, explore: f.explore ?? CONFIG.rivalPaths.others, rubber: false, tier, ghost: false, grid: grid[i + 1]! }));
      const pack: PackCar[] = cars.map(() => ({ u: 0, lat: 0, speed: 0 }));
      const out: PackMove = { shift: 0, cap: Infinity };
      for (let t = 0; t < 240 * 60 && !cars.some((x) => x.finished); t++) {
        cars.forEach((x, i) => Object.assign(pack[i]!, { u: x.u, lat: x.lateral, speed: x.speed }));
        const top = Math.max(0, ...cars.map((x) => x.u));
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
      const r = Math.min(...cars.map((x) => (x.finished ? x.finishMs / 1000 : 999)));
      cars.forEach((x) => x.dispose());
      return r / author;
    };
    const row = (table[id] ??= [0, 0, 0]);
    const text: string[] = [];
    for (const diff of DIFFS) {
      const want = CONFIG.difficulty.target[diff];
      const seen: Array<[number, number]> = [];
      let x = row[DIFFICULTIES.indexOf(diff)] ?? 0;
      for (let k = 0; k < TRIES; k++) {
        const r = race(diff, x);
        seen.push([x, r]);
        if (Math.abs(r - want) < 0.008) break;
        // Between the two nearest on either side, or a step along the usual slope
        const lo = seen.filter((s) => s[1] > want).sort((a, b) => a[1] - b[1])[0]; // too slow
        const hi = seen.filter((s) => s[1] <= want).sort((a, b) => b[1] - a[1])[0]; // too fast
        x = lo && hi ? lo[0] + ((hi[0] - lo[0]) * (lo[1] - want)) / Math.max(1e-6, lo[1] - hi[1]) : x + Math.max(-0.12, Math.min(0.12, (r - want) * 0.9));
        x = Math.round(Math.max(-0.2, Math.min(0.2, x)) * 1000) / 1000;
        if (seen.some((s) => Math.abs(s[0] - x) < 0.002)) break;
      }
      const best = seen.sort((a, b) => Math.abs(a[1] - want) - Math.abs(b[1] - want))[0]!;
      row[DIFFICULTIES.indexOf(diff)] = best[0];
      text.push(`${diff} ${best[0].toFixed(3)} -> ${best[1].toFixed(3)} (${seen.length})`);
    }
    console.log(`PACE ${id.padEnd(12)} ${text.join('   ')}`);
    stage.dispose();
    pw.world.free();
    const ids = [...CAREER_IDS.filter((k) => table[k]), ...Object.keys(table).filter((k) => !CAREER_IDS.includes(k))];
    writeFileSync(OUT, `// Made by tests/probe/balance.probe.test.ts: do not edit. How much quicker the drivers of a race are than their
// difficulty's usual pace (easy, normal, hard), so that every race is as hard as the others.
export const PACE_TABLE: Readonly<Record<string, readonly [number, number, number]>> = {\n${ids.map((k) => `  '${k}': [${(table[k] ?? [0, 0, 0]).join(', ')}],`).join('\n')}\n};\n`);
  }
}, 20_000_000);
