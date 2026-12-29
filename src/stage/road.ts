// Road ribbon (CLAUDE.md section 10 step 3): one strip per <= 200 m chunk, 4 vertices per sample
// (outer-left shoulder, left edge, right edge, outer-right shoulder). The SAME arrays feed the
// render mesh and the trimesh collider. Pure data + Rapier (no Three/DOM).
import { CONFIG } from '../config';
import { RAPIER } from '../core/physics';
import type { Ground, Surface } from '../types';
import type { StageData } from './stageGen';
import type { RoadLine } from './roadIndex';

const S = CONFIG.stage;
/** Vertices across the ribbon. */
export const ROAD_COLS = 4;

export interface RoadChunk {
  index: number;
  surface: Surface;
  ground: Ground;
  /** First and last sample (inclusive; the last is shared with the next chunk). */
  first: number;
  last: number;
  positions: Float32Array;
  /** u across (0..1 incl. shoulders), v = distance / 10 (section 10). */
  uvs: Float32Array;
  /** 1 on the driving surface, 0 at the outer shoulder edge (vertex colour shade). */
  shade: Float32Array;
  indices: Uint32Array;
}

/** Lateral offsets (m, + = right) and drops of the 4 columns at width w. */
function columns(w: number, out: Float32Array): void {
  const h = w / 2;
  out[0] = -(h + S.shoulderM);
  out[1] = -h;
  out[2] = h;
  out[3] = h + S.shoulderM;
}

export function buildRoadChunks(d: RoadLine & Pick<StageData, 'up' | 'chunkSurface' | 'chunkGround'> & { chunkEnd?: Float32Array }, single = false): RoadChunk[] {
  const chunks: RoadChunk[] = [];
  const n = d.count;
  const lat = new Float32Array(ROAD_COLS);
  const ends = d.chunkEnd ?? Float32Array.of(d.lengthM);
  const count = single ? 1 : ends.length;
  let first = 0;
  for (let c = 0; c < count; c++) {
    let last = first;
    const endS = single ? d.lengthM : (ends[c] ?? d.lengthM);
    while (last < n - 1 && (d.dist[last] ?? 0) < endS) last++;
    if (c === count - 1) last = n - 1;
    const wrap = d.closed && c === count - 1; // loop: the last chunk re-joins sample 0
    const rows = last - first + 1 + (wrap ? 1 : 0);
    const positions = new Float32Array(rows * ROAD_COLS * 3);
    const uvs = new Float32Array(rows * ROAD_COLS * 2);
    const shade = new Float32Array(rows * ROAD_COLS);
    for (let r = 0; r < rows; r++) {
      const i = wrap && r === rows - 1 ? 0 : first + r;
      const s = wrap && r === rows - 1 ? d.lengthM : (d.dist[i] ?? 0);
      const px = d.pos[i * 3] ?? 0;
      const py = d.pos[i * 3 + 1] ?? 0;
      const pz = d.pos[i * 3 + 2] ?? 0;
      const rx = d.right[i * 3] ?? 0;
      const ry = d.right[i * 3 + 1] ?? 0;
      const rz = d.right[i * 3 + 2] ?? 1;
      const ux = d.up[i * 3] ?? 0;
      const uy = d.up[i * 3 + 1] ?? 1;
      const uz = d.up[i * 3 + 2] ?? 0;
      const w = d.width[i] ?? 0;
      columns(w, lat);
      const total = w + 2 * S.shoulderM;
      for (let k = 0; k < ROAD_COLS; k++) {
        const l = lat[k] ?? 0;
        const drop = k === 0 || k === ROAD_COLS - 1 ? S.shoulderDropM : 0;
        const v = (r * ROAD_COLS + k) * 3;
        positions[v] = px + rx * l - ux * drop;
        positions[v + 1] = py + ry * l - uy * drop;
        positions[v + 2] = pz + rz * l - uz * drop;
        const t = (r * ROAD_COLS + k) * 2;
        uvs[t] = (l + total / 2) / total;
        uvs[t + 1] = s / 10;
        shade[r * ROAD_COLS + k] = drop > 0 ? 0 : 1;
      }
    }
    // Two triangles per quad, wound counter-clockwise seen from above (normal = road up):
    // (a, b, c) and (b, d, c) with a = (row, k), b = (row, k+1) [to the right], c/d next row.
    const quads = (rows - 1) * (ROAD_COLS - 1);
    const indices = new Uint32Array(quads * 6);
    let o = 0;
    for (let r = 0; r < rows - 1; r++) {
      for (let k = 0; k < ROAD_COLS - 1; k++) {
        const a = r * ROAD_COLS + k;
        const b = a + 1;
        const cc = a + ROAD_COLS;
        const dd = cc + 1;
        indices[o++] = a;
        indices[o++] = b;
        indices[o++] = cc;
        indices[o++] = b;
        indices[o++] = dd;
        indices[o++] = cc;
      }
    }
    // (a road that ends exactly on a chunk's edge would leave an empty one)
    if (indices.length) chunks.push({ index: c, surface: d.chunkSurface[c] ?? 'gravel', ground: d.chunkGround[c] ?? 'gravel', first, last, positions, uvs, shade, indices });
    first = last;
  }
  return chunks;
}

/** One trimesh collider per chunk (FIX_INTERNAL_EDGES: no bumps at triangle seams). */
export function createRoadColliders(world: RAPIER.World, chunks: readonly RoadChunk[], body: RAPIER.RigidBody, groups: number): RAPIER.Collider[] {
  return chunks.map((ch) =>
    world.createCollider(
      RAPIER.ColliderDesc.trimesh(ch.positions, ch.indices, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setCollisionGroups(groups),
      body,
    ),
  );
}
