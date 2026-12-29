// Finds a place for the car in the picture behind the main menu: npm run probe -- homeSpots   (STAGES=id,id  TOP=3)
// Good: a flat, fairly straight, open piece of road with the map's landmark to the right of the car's roof.
import { it } from 'vitest';
import { generateStageGeometry } from '../../src/stage/stagePhysics';
import { terrainHeightAt } from '../../src/stage/terrain';
import { CAREER_IDS, getStage } from '../../src/stage/stages';

const RAD = Math.PI / 180;
it('homeSpots', () => {
  const ids = process.env['STAGES'] ? process.env['STAGES'].split(',') : CAREER_IDS;
  const top = Number(process.env['TOP'] ?? 1);
  for (const id of ids) {
    const g = generateStageGeometry(getStage(id));
    const d = g.data;
    const at = (a: Float32Array, i: number, k: number): number => a[i * 3 + k] ?? 0;
    const zones = d.params.course?.marks.zones ?? [];
    const things = [
      ...g.scenery.marks.map((m, n) => ({ x: m.x, y: m.y, z: m.z, r: m.r, w: 1 - n * 0.07, name: m.kind as string })),
      ...g.scenery.overs.map((o) => ({ x: o.x, y: o.y, z: o.z, r: 14, w: 0.62, name: `over ${o.kind}` })),
      ...g.scenery.towers.filter((_, n) => n % 9 === 0).map((t) => ({ x: t.x, y: t.y, z: t.z, r: t.h / 2, w: 0.3, name: 'tower' })),
    ];
    const found: Array<{ s: number; turn: number; u: number; score: number; name: string }> = [];
    const step = d.lengthM / (d.count - 1);
    for (let i = 20; i < d.count - 40; i += 3) {
      const s = i * step;
      const slope = Math.abs(at(d.tan, i, 1));
      if (slope > 0.09) continue;
      if (zones.some((z) => (z.kind === 'tunnel' && s > z.from - 25 && s < z.to + 16) || (z.kind !== 'village' && z.kind !== 'tunnel' && s > z.from - 14 && s < z.to + 14))) continue;
      const [tx, tz] = [at(d.tan, i, 0), at(d.tan, i, 2)];
      const j = Math.min(d.count - 1, i + Math.round(36 / step));
      const bend = Math.atan2(tx * at(d.tan, j, 2) - tz * at(d.tan, j, 0), tx * at(d.tan, j, 0) + tz * at(d.tan, j, 2)) / RAD;
      if (Math.abs(bend) > 50) continue;
      const b = Math.max(0, i - Math.round(12 / step));
      const back = Math.abs(Math.atan2(tx * at(d.tan, b, 2) - tz * at(d.tan, b, 0), tx * at(d.tan, b, 0) + tz * at(d.tan, b, 2)) / RAD);
      const rise = (at(d.pos, j, 1) - at(d.pos, i, 1)) / 36;
      for (const turn of [-14, -7, 0, 7, 14]) {
        const az = Math.atan2(tz, tx) + turn * RAD; // the way the camera looks at the car
        const mid = az - 8 * RAD; // middle of the picture
        const [cx, cz] = [at(d.pos, i, 0) - Math.cos(az) * 10.6, at(d.pos, i, 2) - Math.sin(az) * 10.6];
        const cy = at(d.pos, i, 1) + 1.75;
        let best = 0;
        let name = '';
        for (const m of things) {
          const [dx, dz] = [m.x - cx, m.z - cz];
          const q = Math.hypot(dx, dz);
          if (q < m.r + 14 || q > 330) continue;
          let a = (Math.atan2(dz, dx) - mid) / RAD;
          a = ((a + 540) % 360) - 180;
          if (a < -10 || a > 24) continue;
          const want = 44 + m.r * 3.9;
          let k = m.w * Math.exp(-(((q - want) / (want * 0.8)) ** 2)) * Math.exp(-(((a - 4) / 11) ** 2));
          for (let f = 0.15; f < 0.92; f += 0.09) if (terrainHeightAt(g.terrain, cx + dx * f, cz + dz * f) > cy + (m.y + m.r * 0.5 - cy) * f) k *= 0.6;
          // Trees in the way
          let trees = 0;
          for (let t = 0; t < g.trees.count; t++) {
            const [ex, ez] = [(g.trees.pos[t * 3] ?? 0) - cx, (g.trees.pos[t * 3 + 2] ?? 0) - cz];
            const f = (ex * dx + ez * dz) / (q * q);
            if (f > 0.05 && f < 0.85 && Math.abs(ex * dz - ez * dx) / q < 1.5 + m.r * 0.35 * f) trees += (1 - f) * (1 / (0.4 + m.r * 0.08));
          }
          k *= Math.exp(-trees * 0.35);
          if (k > best) { best = k; name = `${m.name} ${q.toFixed(0)}m ${a.toFixed(0)}deg`; }
        }
        const score = best * 2 - Math.abs(bend) * 0.008 - back * 0.01 - slope * 2.5 - Math.abs(rise) * 1.6 - Math.abs(turn) * 0.006;
        found.push({ s, turn, u: turn > 0 ? 0.8 : -0.2, score, name });
      }
    }
    found.sort((a, b) => b.score - a.score);
    const out: typeof found = [];
    for (const f of found) if (out.length < top && out.every((o) => Math.abs(o.s - f.s) > 40)) out.push(f);
    console.log('SPOT', id, out.map((o) => `[${o.s.toFixed(0)}, ${o.u}, ${o.turn}] ${o.score.toFixed(2)} ${o.name}`).join(' | '));
  }
}, 1e6);
