// One lap of a race per land with every car, same driver: where is each car at home? s, and % against the mean of the
// cars listed. npm run probe -- tour   [CARS=..] [STAGES=..] [GRIP=1.0]
import { it } from 'vitest';
import { makeStageRig } from '../helpers/stageRig';
import { CAR_IDS, type CarId } from '../../src/types';

const cars = (process.env['CARS']?.split(',') ?? [...CAR_IDS]) as CarId[];
const stages = (process.env['STAGES'] ?? 'forest-02,forest-05,desert-01,desert-05,snow-02,snow-05,city-02,city-07,tunnel-02,tunnel-05,coast-02,coast-06,volcano-02,volcano-05,savanna-02,savanna-07').split(',');

it('tour', async () => {
  const sum = cars.map(() => 0);
  console.log(`${'stage'.padEnd(12)}${cars.map((c) => c.padStart(9)).join('')}`);
  for (const id of stages) {
    const ms: number[] = [];
    const extra: string[] = [];
    for (const carId of cars) {
      const rig = await makeStageRig(id, { carId, gripUse: Number(process.env['GRIP'] ?? 1), seed: 3 });
      const t = rig.run(260);
      ms.push(t > 0 ? t / 1000 : Number.NaN);
      if (rig.respawns) extra.push(`${carId}: ${rig.respawnLog.join(' ')}`);
      rig.dispose();
    }
    const ok = ms.filter((x) => !Number.isNaN(x));
    const mean = ok.reduce((a, b) => a + b, 0) / ok.length;
    ms.forEach((x, i) => (sum[i]! += (x / mean - 1) * 100));
    console.log(`${id.padEnd(12)}${ms.map((x) => `${((x / mean - 1) * 100).toFixed(1)}`.padStart(9)).join('')}   mean ${mean.toFixed(1)} s ${extra.join(' | ')}`);
  }
  console.log(`${'all'.padEnd(12)}${sum.map((x) => (x / stages.length).toFixed(1).padStart(9)).join('')}`);
}, 20_000_000);
