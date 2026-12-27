// Everything a car can touch, written to a file, to compare two versions of the scenery.
//   OUT=/tmp/a.json npm run probe -- keep      then the other version, then BASE=/tmp/a.json npm run probe -- keep
import { readFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { hashArrays } from '../../src/core/rng';
import { treeHasCollider } from '../../src/stage/decoration';
import { makeRoadHit } from '../../src/stage/roadIndex';
import { sideEdge } from '../../src/stage/sideRoads';
import { generateStageGeometry } from '../../src/stage/stagePhysics';
import { terrainHeightAt } from '../../src/stage/terrain';
import { probeStages } from '../helpers/probeStages';

interface Print { road: number; sides: number; solid: number; ground: number[]; trees: number[] }

it('keep', () => {
  const out: Record<string, Print> = {};
  const base = process.env['BASE'] ? (JSON.parse(readFileSync(process.env['BASE'], 'utf8')) as Record<string, Print>) : null;
  const hit = makeRoadHit();
  for (const p of probeStages()) {
    const g = generateStageGeometry(p);
    const d = g.data;
    const f = g.features;
    const solid = [...g.bales, ...g.rocks, ...f.rails, ...f.walls, ...f.boulders, ...f.houses].flatMap((b) => [b.x, b.y, b.z, b.yaw, b.hx, b.hy, b.hz]);
    solid.push(...f.lamps.flatMap((l) => [l.x, l.y, l.z]), ...f.waters.flatMap((w) => [w.x, w.y, w.z, w.yaw, w.along, w.across]));
    const ground: number[] = [];
    const b = d.bounds;
    for (let x = b.minX - 24; x < b.maxX + 24; x += 3.1) for (let z = b.minZ - 24; z < b.maxZ + 24; z += 3.1) {
      const e = Math.min(g.index.nearest(x, z, 40, hit) ? hit.dist - hit.width / 2 : 99, sideEdge(g.sides, x, z, 30));
      if (e < 15.6) ground.push(Math.round(terrainHeightAt(g.terrain, x, z) * 1000) / 1000);
    }
    const trees: number[] = [];
    for (let i = 0; i < g.trees.count; i++) if (treeHasCollider(g.trees, i)) trees.push(...[g.trees.pos[i * 3], g.trees.pos[i * 3 + 1], g.trees.pos[i * 3 + 2], g.trees.scale[i]].map((v) => Math.round((v ?? 0) * 1000) / 1000));
    out[p.def.id] = { road: hashArrays(d.pos, d.right, d.up, d.width, d.curvature, Float32Array.from(d.gates)), sides: hashArrays(...g.sides.map((s) => s.chunk.positions)), solid: hashArrays(Float32Array.from(solid)), ground, trees };
    const o = out[p.def.id] as Print;
    const q = base?.[p.def.id];
    if (!q) continue;
    let worst = 0;
    let n = 0;
    o.ground.forEach((h, i) => {
      const w = Math.abs(h - (q.ground[i] ?? 0));
      if (w > 0.002) n++;
      worst = Math.max(worst, w);
    });
    const treesSame = o.trees.length === q.trees.length && o.trees.every((v, i) => Math.abs(v - (q.trees[i] ?? 0)) < 0.003);
    console.log(`KEEP ${p.def.id} road ${o.road === q.road ? 'same' : 'CHANGED'} paths ${o.sides === q.sides ? 'same' : 'CHANGED'} solid ${o.solid === q.solid ? 'same' : 'CHANGED'} ground ${o.ground.length === q.ground.length && n === 0 ? 'same' : `CHANGED ${n}/${o.ground.length} max ${worst.toFixed(2)}`} trees ${treesSame ? 'same' : `CHANGED ${o.trees.length / 4} was ${q.trees.length / 4}`}`);
  }
  if (process.env['OUT']) writeFileSync(process.env['OUT'], JSON.stringify(out));
}, 600000);
