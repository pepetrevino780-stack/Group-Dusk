// Terrain heightfield (CLAUDE.md section 10 step 4). Pure data + the Rapier collider; the mesh is
// built from the SAME height array in stageVisual.ts.
//
// Layout (verified, NOTES Phase 2/5): heights[col * (nrows + 1) + row], rows along Z, columns along
// X, vertex (row 0, col 0) at the grid's min corner. Each cell (r, c) is split along the diagonal
// (r, c+1)-(r+1, c): triangles (v00, v10, v01) and (v01, v10, v11). terrainHeightAt() and the mesh
// use exactly this split.
import { CONFIG } from '../config';
import { fbm2, smoothstep } from '../core/noise';
import { RAPIER } from '../core/physics';
import { makeRoadHit, type RoadIndex } from './roadIndex';
import type { StageData } from './stageGen';

const T = CONFIG.terrain;
const S = CONFIG.stage;

export interface TerrainData {
  /** Cells along Z. */
  nrows: number;
  /** Cells along X. */
  ncols: number;
  cell: number;
  /** World position of vertex (row 0, col 0). */
  minX: number;
  minZ: number;
  heights: Float32Array;
  /** Per vertex: 0 = wild terrain .. 1 = stamped road verge (used for vertex colours). */
  verge: Float32Array;
  minH: number;
  maxH: number;
}

export function hIndex(t: TerrainData, row: number, col: number): number {
  return col * (t.nrows + 1) + row;
}

/** Height of the terrain surface at (x, z), using the collider's triangulation. */
export function terrainHeightAt(t: TerrainData, x: number, z: number): number {
  let u = (x - t.minX) / t.cell;
  let v = (z - t.minZ) / t.cell;
  u = u < 0 ? 0 : u > t.ncols ? t.ncols : u;
  v = v < 0 ? 0 : v > t.nrows ? t.nrows : v;
  const c = Math.min(t.ncols - 1, Math.floor(u));
  const r = Math.min(t.nrows - 1, Math.floor(v));
  const fu = u - c;
  const fv = v - r;
  const h = t.heights;
  const h00 = h[hIndex(t, r, c)] ?? 0;
  const h01 = h[hIndex(t, r, c + 1)] ?? 0; // x+
  const h10 = h[hIndex(t, r + 1, c)] ?? 0; // z+
  if (fu + fv <= 1) return h00 + fu * (h01 - h00) + fv * (h10 - h00);
  const h11 = h[hIndex(t, r + 1, c + 1)] ?? 0;
  return h11 + (1 - fu) * (h10 - h11) + (1 - fv) * (h01 - h11);
}

/** Distances (from the road edge) of the flat verge and the end of the blend. */
export function blendEdges(cell: number): { near: number; far: number } {
  // Spec: smoothstep(w/2 + 2, w/2 + 12, d). Moved out by one cell diagonal past the shoulder so
  // every heightfield triangle that reaches under the road has all three corners stamped.
  const near = Math.max(T.blendNearM, S.shoulderM + cell * Math.SQRT2);
  return { near, far: near + (T.blendFarM - T.blendNearM) };
}

export function buildTerrain(data: StageData, index: RoadIndex, seed: number): TerrainData {
  const b = data.bounds;
  const spanX = b.maxX - b.minX + T.marginM * 2;
  const spanZ = b.maxZ - b.minZ + T.marginM * 2;
  const cell = Math.max(T.cellM, Math.max(spanX, spanZ) / T.maxCells);
  const ncols = Math.ceil(spanX / cell);
  const nrows = Math.ceil(spanZ / cell);
  const minX = b.minX - T.marginM;
  const minZ = b.minZ - T.marginM;
  const nv = (nrows + 1) * (ncols + 1);
  const heights = new Float32Array(nv);
  const verge = new Float32Array(nv);
  const t: TerrainData = { nrows, ncols, cell, minX, minZ, heights, verge, minH: Infinity, maxH: -Infinity };

  // Sparse road samples for the far-field base height (inverse-distance weighted).
  const step = Math.max(1, Math.round(T.baseSampleStepM / S.sampleM));
  const bx: number[] = [];
  const by: number[] = [];
  const bz: number[] = [];
  for (let i = 0; i < data.count; i += step) {
    bx.push(data.pos[i * 3] ?? 0);
    by.push(data.pos[i * 3 + 1] ?? 0);
    bz.push(data.pos[i * 3 + 2] ?? 0);
  }
  const soft2 = T.baseSoftM * T.baseSoftM;
  const { near, far } = blendEdges(cell);
  const maxW = Math.max(data.params.widthM, ...data.params.narrow.map((n) => n.widthM));
  const reach = maxW / 2 + far + 1;
  const hit1 = makeRoadHit();
  const hit2 = makeRoadHit();
  const noiseSeed = (seed ^ 0x5eed) >>> 0;

  // The base height changes slowly: worked out every few cells, straight lines in between
  const every = 4;
  const gc = Math.ceil(ncols / every) + 1;
  const gr = Math.ceil(nrows / every) + 1;
  const coarse = new Float32Array(gc * gr);
  for (let c = 0; c < gc; c++) {
    const x = minX + c * every * cell;
    for (let r = 0; r < gr; r++) {
      const z = minZ + r * every * cell;
      let sw = 0;
      let sy = 0;
      for (let k = 0; k < bx.length; k++) {
        const dx = (bx[k] ?? 0) - x;
        const dz = (bz[k] ?? 0) - z;
        const w = 1 / (dx * dx + dz * dz + soft2);
        sw += w;
        sy += w * (by[k] ?? 0);
      }
      coarse[c * gr + r] = sy / sw;
    }
  }

  for (let c = 0; c <= ncols; c++) {
    const x = minX + c * cell;
    const c0 = Math.min(gc - 2, Math.floor(c / every));
    const fc = c / every - c0;
    for (let r = 0; r <= nrows; r++) {
      const z = minZ + r * cell;
      const r0 = Math.min(gr - 2, Math.floor(r / every));
      const fr = r / every - r0;
      const g0 = c0 * gr + r0;
      const base = ((coarse[g0] ?? 0) * (1 - fr) + (coarse[g0 + 1] ?? 0) * fr) * (1 - fc) + ((coarse[g0 + gr] ?? 0) * (1 - fr) + (coarse[g0 + gr + 1] ?? 0) * fr) * fc;
      const found = index.nearest(x, z, reach + T.rampM, hit1);
      const dRoad = found ? hit1.dist : Infinity;
      const edge = found ? dRoad - hit1.width / 2 : Infinity;
      const ampMul = T.nearAmpMul + (1 - T.nearAmpMul) * smoothstep(far, far + T.rampM, edge);
      let h = base + fbm2(x / T.noiseScaleM, z / T.noiseScaleM, noiseSeed, T.noiseOctaves, 0.5) * T.noiseAmpM * ampMul;
      h += T.valleyBiasM * smoothstep(near, far + T.rampM, edge);
      let vg = 0;
      if (found && edge < far) {
        // A second, separate stretch of road nearby: blend toward it first (farther first).
        const gap = 2 * (reach + 10);
        if (index.nearest(x, z, reach, hit2, hit1.s, gap)) {
          const e2 = hit2.dist - hit2.width / 2;
          const k2 = smoothstep(near, far, e2);
          h = hit2.planeY - S.roadAboveTerrainM + (h - (hit2.planeY - S.roadAboveTerrainM)) * k2;
          vg = Math.max(vg, 1 - k2);
        }
        const k1 = smoothstep(near, far, edge);
        h = hit1.planeY - S.roadAboveTerrainM + (h - (hit1.planeY - S.roadAboveTerrainM)) * k1;
        vg = Math.max(vg, 1 - k1);
      }
      const idx = hIndex(t, r, c);
      heights[idx] = h;
      verge[idx] = vg;
      if (h < t.minH) t.minH = h;
      if (h > t.maxH) t.maxH = h;
    }
  }
  return t;
}

/** Heightfield collider centred on the grid. Returns the collider. */
export function createTerrainCollider(world: RAPIER.World, t: TerrainData, body: RAPIER.RigidBody, groups: number): RAPIER.Collider {
  const sx = t.ncols * t.cell;
  const sz = t.nrows * t.cell;
  const desc = RAPIER.ColliderDesc.heightfield(t.nrows, t.ncols, t.heights, { x: sx, y: 1, z: sz }, RAPIER.HeightFieldFlags.FIX_INTERNAL_EDGES)
    .setTranslation(t.minX + sx / 2, 0, t.minZ + sz / 2)
    .setCollisionGroups(groups);
  return world.createCollider(desc, body);
}
