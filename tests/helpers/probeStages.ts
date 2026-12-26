// The stages a probe runs over: all of them, STAGES=a,b, or DAYS=n for the daily stages of n days.
import { dailyRallyParams, dailyRecordParams } from '../../src/game/daily';
import { STAGES, type StageParams } from '../../src/stage/stages';

export function probeStages(): StageParams[] {
  const only = process.env['STAGES']?.split(',');
  const days = Number(process.env['DAYS'] ?? 0);
  if (!days) return STAGES.filter((p) => !only || only.includes(p.def.id));
  const out: StageParams[] = [];
  for (let d = Number(process.env['DAY0'] ?? 0); d < days + Number(process.env['DAY0'] ?? 0); d++) {
    const day = new Date(Date.UTC(2026, 11, 26 + d)).toISOString().slice(0, 10);
    out.push(dailyRecordParams(day), ...[0, 1, 2].map((k) => dailyRallyParams(day, k)));
  }
  return out;
}
