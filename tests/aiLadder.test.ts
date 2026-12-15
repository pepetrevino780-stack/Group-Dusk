// Phase 6 acceptance: the Challenge AI finishes all 12 career stages at every tier (each tier's
// rival car, personality, grip use and seeded mistakes) without getting stuck.
import { describe, expect, it } from 'vitest';
import { makeStageRig } from './helpers/stageRig';
import { CAREER_IDS, getStage } from '../src/stage/stages';
import { TIERS } from '../src/game/challenge';
import { CONFIG } from '../src/config';
import { hashString } from '../src/core/rng';

describe('AI finishes every career stage at every tier', () => {
  for (const tier of TIERS) {
    for (const rival of tier.rivals) {
      it(`tier ${tier.tier} ${rival.name} (${rival.carId})`, async () => {
        const gripUse = CONFIG.ai.gripUse[tier.tier - 1] ?? 0.9;
        const report: string[] = [];
        for (const id of CAREER_IDS) {
          const rig = await makeStageRig(id, { carId: rival.carId, gripUse, personality: rival.personality, seed: hashString(`${id}/${tier.tier}`) });
          const author = getStage(id).def.medalTimesMs.author;
          const ms = rig.run((author / 1000) * 3);
          const stuck = rig.respawnLog.filter((r) => r.startsWith('stuck')).length;
          report.push(`${id} ${ms} ${rig.respawnLog.join(',')}`);
          expect(ms, `${id}: did not finish (${rig.respawnLog.join(', ')})`).toBeGreaterThan(0);
          expect(rig.race.fallCount, `${id}: fell through`).toBe(0);
          expect(stuck, `${id}: stuck respawns ${rig.respawnLog.join(', ')}`).toBeLessThanOrEqual(1);
          rig.dispose();
        }
        if (process.env.AI_REPORT) console.log(`tier ${tier.tier} ${rival.carId}\n  ${report.join('\n  ')}`);
      }, 240_000);
    }
  }
});
