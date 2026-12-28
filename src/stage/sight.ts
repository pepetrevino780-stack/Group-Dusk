// How long a landmark is in view: metres of road from which a driver looking ahead sees its upper part over the land.
import { CONFIG } from '../config';
import type { Placed } from './scenery';
import type { StagePhysics } from './stagePhysics';
import { terrainHeightAt } from './terrain';

export function sightM(st: Pick<StagePhysics, 'data' | 'terrain'>, m: Pick<Placed, 'x' | 'y' | 'z' | 'r' | 'up'>, reach: number): number {
  const d = st.data;
  const step = 6;
  let n = 0;
  for (let i = 0; i < d.count; i += step) {
    const k = i * 3;
    const [x, y, z] = [d.pos[k] ?? 0, (d.pos[k + 1] ?? 0) + 3, d.pos[k + 2] ?? 0];
    const [dx, dz] = [m.x - x, m.z - z];
    const l = Math.hypot(dx, dz);
    if (l > reach || l < 20) continue;
    const t = Math.hypot(d.tan[k] ?? 1, d.tan[k + 2] ?? 0) || 1;
    // Inside the picture: about 40 degrees to either side
    if ((dx * (d.tan[k] ?? 1) + dz * (d.tan[k + 2] ?? 0)) / (l * t) < 0.77) continue;
    const top = m.y + (m.up ?? 0) + 6;
    let clear = true;
    for (let s = 12; s < l - m.r * 0.6 && clear; s += 6) {
      const f = s / l;
      if (terrainHeightAt(st.terrain, x + dx * f, z + dz * f) > y + (top - y) * f) clear = false;
    }
    if (clear) n++;
  }
  return Math.round(n * step * CONFIG.stage.sampleM);
}
