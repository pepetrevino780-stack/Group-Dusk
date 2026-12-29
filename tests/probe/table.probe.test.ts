// Length and author time of maps -> src/stage/maps/table.ts. Known times stay unless named.
// [STAGES=a,b] npm run probe -- table      (KNOWN=/tmp/x.json: times to take over as they are; PART=0/2: every 2nd; OUT=file)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import * as THREE from 'three';
import { createPhysicsWorld, initRapier } from '../../src/core/physics';
import { Opponent } from '../../src/game/ai/opponent';
import { bestTyre } from '../../src/game/ai/aiSetup';
import { grudgeEntry } from '../../src/game/field';
import { buildStagePhysics } from '../../src/stage/stagePhysics';
import { MAP_TABLE } from '../../src/stage/maps/table';
import { STAGES, type StageParams } from '../../src/stage/stages';

function drive(p: StageParams, pace: number): { s: number; resets: number; where: string } {
  const pw = createPhysicsWorld();
  const stage = buildStagePhysics(pw, p);
  const f = grudgeEntry('wren', 0, { key: p.def.id, pace: [0.92, 1], tyre: bestTyre(stage.data) });
  const o = new Opponent({ pw, stage, scene: new THREE.Scene(), ...f, gripUse: pace, explore: 0, tier: p.def.tier, ghost: false, rubber: false, grid: stage.spawn });
  let t = 0;
  let resets = 0;
  let where = '';
  for (; t < 300 * 60 && !o.finished; t++) {
    o.savePrev();
    o.fixedUpdate(true, t, o.position, o.u, true, o.u);
    pw.world.step(pw.eventQueue);
    const u = o.u;
    o.postPhysics(t + 1, true);
    if (u - o.u > 5) {
      resets++;
      where += ` @${u.toFixed(0)}`;
    }
  }
  o.dispose();
  stage.dispose();
  pw.world.free();
  return { s: o.finished ? t / 60 : Infinity, resets, where };
}

it('table', async () => {
  await initRapier();
  const only = process.env['STAGES']?.split(',');
  const known = process.env['KNOWN'] && existsSync(process.env['KNOWN']) ? (JSON.parse(readFileSync(process.env['KNOWN'], 'utf8')) as Record<string, number>) : {};
  const [part, of] = (process.env['PART'] ?? '0/1').split('/').map(Number) as [number, number];
  const out: Record<string, [number, number]> = {};
  STAGES.forEach((p, k) => {
    const id = p.def.id;
    const old = MAP_TABLE[id];
    const lengthM = p.course ? Math.round(p.course.marks.lengthM) : p.def.lengthM;
    if (k % of !== part && !only) return;
    if (only ? !only.includes(id) : old || known[id]) {
      const ms = old?.[1] ?? known[id];
      if (ms) out[id] = [lengthM, ms];
      return;
    }
    let best = { s: Infinity, resets: 0, where: '' };
    let used = 0;
    // The quickest clean drive counts
    for (const pace of [1.05, 1]) {
      const r = drive(p, pace);
      console.log(`TABLE ${id.padEnd(12)} pace ${pace} ${r.s.toFixed(1)} s resets ${r.resets}${r.where}`);
      if (r.s < best.s && (r.resets === 0 || best.s === Infinity)) [best, used] = [r, pace];
      if (r.resets === 0) break;
    }
    out[id] = [lengthM, Math.round((best.s * 1.045 * 1000) / 500) * 500];
    console.log(`TABLE ${id.padEnd(12)} ${lengthM} m author ${(out[id][1] / 1000).toFixed(1)} s (pace ${used}, ${((lengthM * p.def.laps * 3.6) / best.s).toFixed(0)} km/h)`);
  });
  writeFileSync(process.env['OUT'] ?? '/tmp/table.json', JSON.stringify(out));
}, 3_600_000);
