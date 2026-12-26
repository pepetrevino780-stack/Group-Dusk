// Spatial hash over the centerline samples (XZ): nearest road point, lateral offset and the
// height of the (banked) road plane at any world point. Pure (no Three/DOM); used by the terrain
// blend, tree scatter, progress tracking and tests.
import { CONFIG } from '../config';
import type { StageData } from './stageGen';

/** What the index needs to know of a road (the stage itself or a side road). */
export type RoadLine = Pick<StageData, 'count' | 'lengthM' | 'closed' | 'pos' | 'right' | 'dist' | 'width' | 'bounds'>;

export interface RoadHit {
  /** Segment start sample (segment i .. i+1). */
  i: number;
  /** 0..1 along the segment. */
  t: number;
  /** Arc distance of the nearest point. */
  s: number;
  /** Signed horizontal offset along the road's horizontal right axis (+ = right). */
  lateral: number;
  /** Horizontal distance to the nearest centerline point. */
  dist: number;
  /** Height of the banked road plane, extended, at the query point. */
  planeY: number;
  /** Road width at the nearest point. */
  width: number;
}

export function makeRoadHit(): RoadHit {
  return { i: 0, t: 0, s: 0, lateral: 0, dist: Infinity, planeY: 0, width: 0 };
}

export class RoadIndex {
  readonly data: RoadLine;
  private readonly bin: number;
  private readonly minX: number;
  private readonly minZ: number;
  private readonly nx: number;
  private readonly nz: number;
  private readonly start: Int32Array;
  private readonly items: Int32Array;

  constructor(data: RoadLine, binM = CONFIG.terrain.indexBinM) {
    this.data = data;
    this.bin = binM;
    const b = data.bounds;
    this.minX = b.minX - binM;
    this.minZ = b.minZ - binM;
    this.nx = Math.max(1, Math.ceil((b.maxX - this.minX + binM) / binM));
    this.nz = Math.max(1, Math.ceil((b.maxZ - this.minZ + binM) / binM));
    const counts = new Int32Array(this.nx * this.nz + 1);
    const cellOf = (i: number): number => {
      const cx = Math.floor(((data.pos[i * 3] ?? 0) - this.minX) / binM);
      const cz = Math.floor(((data.pos[i * 3 + 2] ?? 0) - this.minZ) / binM);
      return cz * this.nx + cx;
    };
    for (let i = 0; i < data.count; i++) counts[cellOf(i) + 1] = (counts[cellOf(i) + 1] ?? 0) + 1;
    for (let c = 0; c < this.nx * this.nz; c++) counts[c + 1] = (counts[c + 1] ?? 0) + (counts[c] ?? 0);
    this.start = counts.slice();
    this.items = new Int32Array(data.count);
    const fill = counts.slice();
    for (let i = 0; i < data.count; i++) {
      const c = cellOf(i);
      const k = fill[c] ?? 0;
      this.items[k] = i;
      fill[c] = k + 1;
    }
  }

  /**
   * Nearest road point within maxR (horizontal). Samples whose arc distance is within skipRange
   * of skipS are ignored (to find a second, separate stretch of road). Returns false if none.
   */
  nearest(x: number, z: number, maxR: number, out: RoadHit, skipS = Number.NaN, skipRange = 0): boolean {
    const d = this.data;
    const b = this.bin;
    const r = Math.ceil(maxR / b);
    const cx = Math.floor((x - this.minX) / b);
    const cz = Math.floor((z - this.minZ) / b);
    let best = -1;
    let bestD2 = maxR * maxR;
    const skip = skipRange > 0 && !Number.isNaN(skipS);
    for (let j = Math.max(0, cz - r); j <= Math.min(this.nz - 1, cz + r); j++) {
      for (let i = Math.max(0, cx - r); i <= Math.min(this.nx - 1, cx + r); i++) {
        const c = j * this.nx + i;
        const e = this.start[c + 1] ?? 0;
        for (let k = this.start[c] ?? 0; k < e; k++) {
          const s = this.items[k] ?? 0;
          if (skip && this.arcGap(d.dist[s] ?? 0, skipS) < skipRange) continue;
          const dx = (d.pos[s * 3] ?? 0) - x;
          const dz = (d.pos[s * 3 + 2] ?? 0) - z;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestD2) {
            bestD2 = d2;
            best = s;
          }
        }
      }
    }
    if (best < 0) return false;
    this.refine(best, x, z, out);
    return true;
  }

  /** Project onto the segments either side of sample k and fill out. */
  refine(k: number, x: number, z: number, out: RoadHit): void {
    const n = this.data.count;
    out.dist = Infinity;
    const closed = this.data.closed;
    const a = closed ? (k - 1 + n) % n : k - 1;
    if (a >= 0) this.project(a, x, z, out);
    if (closed || k + 1 < n) this.project(k, x, z, out);
    if (out.dist === Infinity) this.project(Math.max(0, Math.min(n - 2, k)), x, z, out);
  }

  arcGap(s1: number, s2: number): number {
    const g = Math.abs(s1 - s2);
    return this.data.closed ? Math.min(g, this.data.lengthM - g) : g;
  }

  private project(i: number, x: number, z: number, out: RoadHit): void {
    const d = this.data;
    const n = d.count;
    const j = (i + 1) % n;
    const ax = d.pos[i * 3] ?? 0;
    const az = d.pos[i * 3 + 2] ?? 0;
    const ex = (d.pos[j * 3] ?? 0) - ax;
    const ez = (d.pos[j * 3 + 2] ?? 0) - az;
    const l2 = ex * ex + ez * ez || 1;
    let t = ((x - ax) * ex + (z - az) * ez) / l2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = ax + ex * t;
    const pz = az + ez * t;
    const dx = x - px;
    const dz = z - pz;
    const dist = Math.hypot(dx, dz);
    if (dist >= out.dist) return;
    const l = Math.sqrt(l2);
    const rx = -ez / l; // horizontal right of the segment
    const rz = ex / l;
    const lateral = dx * rx + dz * rz;
    const y = (d.pos[i * 3 + 1] ?? 0) * (1 - t) + (d.pos[j * 3 + 1] ?? 0) * t;
    // Banked plane: slope = right.y / |right.xz|, interpolated along the segment.
    const sl = this.slope(i) * (1 - t) + this.slope(j) * t;
    const s0 = d.dist[i] ?? 0;
    const s1 = j === 0 ? d.lengthM : (d.dist[j] ?? 0);
    out.i = i;
    out.t = t;
    out.s = s0 + (s1 - s0) * t;
    out.lateral = lateral;
    out.dist = dist;
    out.planeY = y + lateral * sl;
    out.width = (d.width[i] ?? 0) * (1 - t) + (d.width[j] ?? 0) * t;
  }

  private slope(k: number): number {
    const d = this.data;
    const ry = d.right[k * 3 + 1] ?? 0;
    return ry / (Math.hypot(d.right[k * 3] ?? 0, d.right[k * 3 + 2] ?? 0) || 1);
  }
}
