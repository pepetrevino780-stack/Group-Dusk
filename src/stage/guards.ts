// The solid side of rails, walls, rocks and bales as one smooth face per row. A row of separate boxes has
// little steps where a car sliding along it catches a corner and stops dead; along this it just slides.
// It lies right on the road side of what is drawn. Pure.
import type { Box } from './decoration';
import { makeRoadHit, type RoadIndex } from './roadIndex';

/** Boxes further apart than this are not one row (m). */
const GAP_M = 3.4;
/** The boxes themselves stand this far behind the face (m). */
export const BEHIND_M = 0.16;

interface Face {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  /** Toward the road. */
  nx: number;
  nz: number;
  side: number;
  lo: number;
  hi: number;
}

export interface Guard {
  positions: Float32Array;
  indices: Uint32Array;
  /** Per box: how far it is moved back (x, z). */
  shift: Float32Array;
}

export function buildGuard(rows: ReadonlyArray<readonly Box[]>, index: RoadIndex): Guard {
  const hit = makeRoadHit();
  const pos: number[] = [];
  const idx: number[] = [];
  const shift: number[] = [];
  /** Toward the road, per piece (two triangles). */
  const out: Array<readonly [number, number]> = [];
  for (const row of rows) {
    let last: Face | null = null;
    let prev: Box | null = null;
    for (const b of row) {
      if (prev && Math.hypot(b.x - prev.x, b.z - prev.z) < 0.2) {
        // Stacked on the one before: only the face gets higher
        const n = pos.length / 3;
        const hi = b.y + b.hy + 0.8;
        pos[(n - 1) * 3 + 1] = Math.max(pos[(n - 1) * 3 + 1] ?? hi, hi);
        shift.push(shift[shift.length - 2] ?? 0, shift[shift.length - 1] ?? 0);
        continue;
      }
      prev = b;
      const c = Math.cos(b.yaw);
      const s = -Math.sin(b.yaw);
      let [nx, nz] = [-s, c];
      const d0 = index.nearest(b.x + nx, b.z + nz, 60, hit) ? hit.dist : 0;
      const side = Math.sign(hit.lateral) || 1;
      if (index.nearest(b.x - nx, b.z - nz, 60, hit) && hit.dist < d0) [nx, nz] = [-nx, -nz];
      shift.push(-nx * BEHIND_M, -nz * BEHIND_M);
      const fx = b.x + nx * b.hz;
      const fz = b.z + nz * b.hz;
      const f: Face = { ax: fx - c * b.hx, az: fz - s * b.hx, bx: fx + c * b.hx, bz: fz + s * b.hx, nx, nz, side, lo: b.y - b.hy - 0.4, hi: b.y + b.hy + 0.8 };
      // Same direction along the row as the box before
      if (last && Math.hypot(f.bx - last.bx, f.bz - last.bz) < Math.hypot(f.ax - last.bx, f.az - last.bz)) [f.ax, f.az, f.bx, f.bz] = [f.bx, f.bz, f.ax, f.az];
      const joins = last !== null && last.side === side && Math.hypot(f.ax - last.bx, f.az - last.bz) < GAP_M && last.nx * nx + last.nz * nz > 0.5;
      const n = pos.length / 3;
      if (joins) {
        // The corner between two boxes: half way
        const mx = (f.ax + (pos[(n - 2) * 3] ?? 0)) / 2;
        const mz = (f.az + (pos[(n - 2) * 3 + 2] ?? 0)) / 2;
        for (const k of [n - 2, n - 1]) {
          pos[k * 3] = mx;
          pos[k * 3 + 2] = mz;
        }
        pos.push(f.bx, f.lo, f.bz, f.bx, f.hi, f.bz);
        idx.push(n - 2, n, n - 1, n - 1, n, n + 1);
      } else {
        pos.push(f.ax, f.lo, f.az, f.ax, f.hi, f.az, f.bx, f.lo, f.bz, f.bx, f.hi, f.bz);
        idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
      }
      out.push([nx, nz]);
      last = f;
    }
  }
  // Every triangle looks at the road: the physics engine needs to know which side is out
  for (let k = 0; k < idx.length; k += 3) {
    const [i, j, l] = [(idx[k] ?? 0) * 3, (idx[k + 1] ?? 0) * 3, (idx[k + 2] ?? 0) * 3];
    const [ux, uy, uz] = [(pos[j] ?? 0) - (pos[i] ?? 0), (pos[j + 1] ?? 0) - (pos[i + 1] ?? 0), (pos[j + 2] ?? 0) - (pos[i + 2] ?? 0)];
    const [vx, vy, vz] = [(pos[l] ?? 0) - (pos[i] ?? 0), (pos[l + 1] ?? 0) - (pos[i + 1] ?? 0), (pos[l + 2] ?? 0) - (pos[i + 2] ?? 0)];
    const n = out[Math.floor(k / 6)];
    if (n && (uy * vz - uz * vy) * n[0] + (ux * vy - uy * vx) * n[1] < 0) [idx[k + 1], idx[k + 2]] = [idx[k + 2] ?? 0, idx[k + 1] ?? 0];
  }
  return { positions: new Float32Array(pos), indices: new Uint32Array(idx), shift: new Float32Array(shift) };
}
