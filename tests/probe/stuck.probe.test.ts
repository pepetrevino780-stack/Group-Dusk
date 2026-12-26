// Where and why a rival gets stuck, with the exact run of the AI ladder test.
// STAGE=forest-02 CAR=blitz TIER=4 FROM=1560 TO=1700 npm run probe -- stuck
import { it } from 'vitest';
import { makeStageRig } from '../helpers/stageRig';
import { TIERS } from '../../src/game/challenge';
import { CONFIG } from '../../src/config';
import { hashString } from '../../src/core/rng';

it('stuck', async () => {
  const id = process.env['STAGE'] ?? 'forest-02';
  const tier = TIERS[Number(process.env['TIER'] ?? 4) - 1];
  const rival = tier?.rivals.find((r) => r.carId === (process.env['CAR'] ?? 'blitz')) ?? tier?.rivals[0];
  if (!tier || !rival) throw new Error('no such rival');
  const from = Number(process.env['FROM'] ?? 1560);
  const to = Number(process.env['TO'] ?? 1700);
  const every = Number(process.env['EVERY'] ?? 6);
  const max = Number(process.env['LINES'] ?? 120);
  const rig = await makeStageRig(id, { carId: rival.carId, gripUse: CONFIG.ai.gripUse[tier.tier - 1] ?? 0.9, personality: rival.personality, seed: hashString(`${id}/${tier.tier}`) });
  const d = rig.stage.data;
  let lines = 0;
  for (let t = 0; t < 200 * 60 && lines < max && rig.race.phase !== 'finished'; t++) {
    rig.tick();
    const v = rig.vehicle;
    const p = rig.race.progress;
    if (p.s < from || p.s > to || t % every) continue;
    lines++;
    const q = v.currQuat;
    const k = p.sample * 3;
    const lat = (v.currPos.x - (d.pos[k] ?? 0)) * -(d.tan[k + 2] ?? 0) + (v.currPos.z - (d.pos[k + 2] ?? 0)) * (d.tan[k] ?? 0);
    const fx = 1 - 2 * (q.y * q.y + q.z * q.z);
    const fz = 2 * (q.x * q.z - q.w * q.y);
    const along = fx * (d.tan[k] ?? 0) + fz * (d.tan[k + 2] ?? 0);
    const i = rig.input;
    console.log(`S t${(t / 60).toFixed(1)} s ${p.s.toFixed(0)} lat ${lat.toFixed(1)}/${((d.width[p.sample] ?? 0) / 2).toFixed(1)} v ${(v.speed * 3.6).toFixed(0)} along ${along.toFixed(2)} thr ${i.throttle.toFixed(1)} br ${i.brake.toFixed(1)} st ${i.steer.toFixed(2)} drift ${v.driftDir} air ${v.airTime.toFixed(1)} up ${(1 - 2 * (q.x * q.x + q.z * q.z)).toFixed(2)} y ${(v.currPos.y - (d.pos[k + 1] ?? 0)).toFixed(2)} ${v.wheelContact.map((c, j) => (c ? (v.wheelGround[j] ?? '')[0] : '-')).join('')} ${rig.respawnLog.length}`);
  }
  console.log(`S end s ${rig.race.progress.s.toFixed(0)} of ${d.lengthM.toFixed(0)} | ${rig.respawnLog.join(' ')}`);
  rig.dispose();
}, 200000);
