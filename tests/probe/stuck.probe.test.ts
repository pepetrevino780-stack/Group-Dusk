import { it } from 'vitest';
import { makeStageRig } from '../helpers/stageRig';
import type { CarId } from '../../src/types';
import { TIERS } from '../../src/game/challenge';
import { hashString } from '../../src/core/rng';
const id = process.env.STAGE ?? 'desert-03';
const car = (process.env.CAR ?? 'comet') as CarId;
const grip = Number(process.env.GRIP ?? 0.985);
it('stuck trace', async () => {
  const tier = Number(process.env.TIER ?? 0);
  const rival = TIERS[tier - 1]?.rivals[0];
  const rig = await makeStageRig(id, rival ? { carId: rival.carId, gripUse: grip, personality: rival.personality, seed: hashString(`${id}/${tier}`) } : { carId: car, gripUse: grip });
  if (rival) console.log('mistakes', 'n/a');
  const hist: string[] = [];
  const v = rig.vehicle;
  let gates = '';
  let lastX = 0, lastZ = 0;
  for (let t = 0; t < 300 * 60; t++) {
    rig.tick();
    if (rig.race.events.gate >= 0) gates += ` g${rig.race.events.gate}@${Math.round(rig.race.progress.s)}(t${(rig.race.timeMs / 1000).toFixed(1)})`;
    if (!rig.race.events.respawned) { lastX = v.currPos.x; lastZ = v.currPos.z; }
    if (t % 15 === 0) {
      const p = rig.race.progress;
      hist.push(`t${(t / 60).toFixed(2)} s${p.s.toFixed(0)} edge${p.edge.toFixed(1)} lat${p.hit.lateral.toFixed(1)} v${v.speed.toFixed(1)} y${v.currPos.y.toFixed(1)} air${v.airTime.toFixed(2)} gnd${v.groundedCount}`);
      if (hist.length > 24) hist.shift();
    }
    if (rig.race.events.respawned) {
      console.log('RESPAWN', rig.race.lastRespawnReason, '\n  ' + hist.join('\n  '));
      const st = rig.stage;
      const px = lastX, pz = lastZ;
      const near: string[] = [];
      for (const b of [...st.rocks, ...st.bales, ...st.posts]) { const d = Math.hypot(b.x - px, b.z - pz); if (d < 6) near.push(`box d${d.toFixed(1)} h${(b.hx*2).toFixed(1)}x${(b.hz*2).toFixed(1)} y${b.y.toFixed(1)}`); }
      const T = st.trees; for (let i = 0; i < T.count; i++) { const d = Math.hypot((T.pos[i*3] ?? 0) - px, (T.pos[i*3+2] ?? 0) - pz); if (d < 6) near.push(`tree d${d.toFixed(1)} edge${(T.edgeDist[i] ?? 0).toFixed(1)}`); }
      console.log('  near', near.join(' | '));
      hist.length = 0;
    }
    if (rig.race.phase === 'finished') break;
  }
  console.log(id, 'ms', rig.race.timeMs, 'gates', gates);
  rig.dispose();
}, 600000);
