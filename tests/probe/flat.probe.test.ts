// How open is each track, and how much of it can be driven flat out? npm run probe -- flat   [CAR=..]
import { it } from 'vitest';
import { STAGES } from '../../src/stage/stages';
import { generateStage } from '../../src/stage/stageGen';

it('flat', () => {
  for (const p of STAGES) {
    const d = generateStage(p);
    const r: number[] = [];
    for (let i = d.spawnIndex; i < d.count; i++) r.push(1 / Math.max(1e-5, Math.abs(d.curvature[i] ?? 0)));
    r.sort((a, b) => a - b);
    const q = (x: number): string => (r[Math.floor(x * (r.length - 1))] ?? 0).toFixed(0);
    const g = (v: number): string => ((100 * r.filter((x) => (v * v) / x / 9.81 > 2.2).length) / r.length).toFixed(0);
    const v = 74; // flies where the road falls away faster than gravity and downforce pull
    let fly = 0;
    let last = -99;
    for (let i = d.spawnIndex; i < d.count; i++) {
      const s = d.dist[i] ?? 0;
      if (d.jumps.some((j) => s > j - 40 && s < j + 130)) continue;
      if (-(d.vcurv[i] ?? 0) * v * v > 9.81 * 1.6 && s - last > 40) { fly++; last = s; }
    }
    console.log(`FLAT ${p.def.id.padEnd(12)} ${p.def.kind} len ${d.lengthM.toFixed(0).padStart(5)} x${p.def.laps} w ${p.widthM.toFixed(0)} | radius min ${q(0)} 5% ${q(0.05)} 20% ${q(0.2)} median ${q(0.5)} | too tight at 40 m/s ${g(40)}% at 60 ${g(60)}% at 89 ${g(89)}% | y ${(d.bounds.maxY - d.bounds.minY).toFixed(0)} box ${(d.bounds.maxX - d.bounds.minX).toFixed(0)}x${(d.bounds.maxZ - d.bounds.minZ).toFixed(0)} jumps ${d.jumps.length} crests ${fly}`);
  }
}, 100000);
