// Where is the car along the stage? Local search around the last sample each tick, global
// fallback through the RoadIndex after a teleport. No allocation per tick.
import { makeRoadHit, type RoadHit, type RoadIndex } from './roadIndex';

export class ProgressTracker {
  private readonly index: RoadIndex;
  readonly hit: RoadHit = makeRoadHit();
  /** Distance along the stage (m). */
  s = 0;
  sample = 0;
  /** Horizontal distance from the road edge (negative = on the road). */
  edge = 0;

  constructor(index: RoadIndex) {
    this.index = index;
  }

  reset(sample: number): void {
    this.sample = sample;
    this.s = this.index.data.dist[sample] ?? 0;
  }

  update(x: number, z: number): void {
    const d = this.index.data;
    const n = d.count;
    let best = this.sample;
    let bestD = Infinity;
    for (let o = -12; o <= 30; o++) {
      let i = this.sample + o;
      if (d.closed) i = ((i % n) + n) % n;
      else if (i < 0 || i >= n) continue;
      const dx = (d.pos[i * 3] ?? 0) - x;
      const dz = (d.pos[i * 3 + 2] ?? 0) - z;
      const dd = dx * dx + dz * dz;
      if (dd < bestD) {
        bestD = dd;
        best = i;
      }
    }
    if (bestD > 25 * 25) {
      if (this.index.nearest(x, z, 400, this.hit)) best = this.hit.i;
    }
    this.sample = best;
    this.index.refine(best, x, z, this.hit);
    this.s = this.hit.s;
    this.edge = this.hit.dist - this.hit.width / 2;
  }
}
