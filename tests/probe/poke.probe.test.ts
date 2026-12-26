// What lies on top of the alternative paths besides themselves. npm run probe -- poke
import { it } from 'vitest';
import { createPhysicsWorld, initRapier, RAPIER } from '../../src/core/physics';
import { buildStagePhysics } from '../../src/stage/stagePhysics';
import { probeStages } from '../helpers/probeStages';

it('poke', async () => {
  await initRapier();
  for (const p of probeStages()) {
    const pw = createPhysicsWorld();
    const st = buildStagePhysics(pw, p);
    pw.world.step(pw.eventQueue);
    const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
    const ok = new Set([...st.roadHandles, ...st.sideHandles, st.terrainHandle]);
    st.sides.forEach((s, k) => {
      const l = s.line;
      for (const lat of [-2.63, 0.07, 2.57]) for (let i = 0; i < l.count; i++) {
        const [x, z] = [l.pos[i * 3]! + l.right[i * 3]! * lat, l.pos[i * 3 + 2]! + l.right[i * 3 + 2]! * lat];
        ray.origin = { x, y: st.terrain.maxH + 20, z };
        const top = pw.world.castRay(ray, 400, true);
        if (!top) continue;
        const y = st.terrain.maxH + 20 - top.timeOfImpact;
        const t = top.collider.handle === st.terrainHandle;
        if (t || !ok.has(top.collider.handle)) console.log(`POKE ${p.def.id} #${k} at ${i}/${l.count} lat ${lat} ${t ? 'terrain' : ok.has(top.collider.handle) ? 'road' : `shape ${top.collider.shape.type}`} ${(y - l.pos[i * 3 + 1]!).toFixed(2)} m over`);
      }
    });
    st.dispose();
    pw.world.free();
  }
}, 600000);
