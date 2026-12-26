// How far every side path's jump is from the main road. npm run probe -- sidejump
import { it } from 'vitest';
import { createPhysicsWorld, initRapier } from '../../src/core/physics';
import { buildStagePhysics } from '../../src/stage/stagePhysics';
import { makeRoadHit } from '../../src/stage/roadIndex';
import { probeStages } from '../helpers/probeStages';

it('sidejump', async () => {
  await initRapier();
  const hit = makeRoadHit();
  for (const p of probeStages()) {
    const pw = createPhysicsWorld();
    const st = buildStagePhysics(pw, p);
    st.sides.forEach((s, k) => {
      const near: string[] = [];
      const n = s.line.count;
      let run = 0;
      for (let i = 0; i < n; i++) {
        const ok = st.index.nearest(s.line.pos[i * 3]!, s.line.pos[i * 3 + 2]!, 60, hit);
        const e = ok ? hit.dist - hit.width / 2 : 99;
        const f = i / n;
        if (s.def.jump && Math.abs(f - s.def.jump) < 20 / s.line.lengthM) run = Math.max(run, 30 - e);
        if (i % 12 === 0) near.push(e.toFixed(0));
      }
      if (s.def.jump) console.log(`SJ ${p.def.id} #${k} ${s.def.kind} jump ${s.def.jump} edge at jump ${(30 - run).toFixed(1)} | ${near.join(' ')}`);
    });
    st.dispose();
    pw.world.free();
  }
}, 600000);
