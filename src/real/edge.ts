// How far every piece of ground is from the edge of the road, as a picture the ground shader can look up: kerbs, paving and
// worn verges follow the road exactly, though the ground itself is made of triangles five metres wide. Two distances: to the
// main road and to the nearest path beside it. Negative on the road.
import * as THREE from 'three';
import type { StagePhysics } from '../stage/stagePhysics';

/** Metres up to which distances are known; further out it stays at this. */
export const EDGE_REACH = 26;
const TEXEL = 1.25;

export interface EdgeMap {
  w: number;
  h: number;
  /** x, z of the first corner, 1 / metres across. */
  at: readonly [number, number, number, number];
  /** Two numbers per point. */
  data: Float32Array;
}

interface Line {
  count: number;
  pos: Float32Array;
  width: Float32Array;
  closed?: boolean;
}

/** Writes the distance to the edges of one road into channel `c`. */
function stamp(m: EdgeMap, l: Line, c: 0 | 1): void {
  const { w, h, data } = m;
  const [x0, z0] = m.at;
  const n = l.closed ? l.count : l.count - 1;
  for (let i = 0; i < n; i += 2) {
    const k = l.closed ? (i + 2) % l.count : Math.min(l.count - 1, i + 2);
    const [ax, az] = [l.pos[i * 3] ?? 0, l.pos[i * 3 + 2] ?? 0];
    const [dx, dz] = [(l.pos[k * 3] ?? 0) - ax, (l.pos[k * 3 + 2] ?? 0) - az];
    const len = dx * dx + dz * dz || 1;
    const [ha, hb] = [(l.width[i] ?? 0) / 2, (l.width[k] ?? 0) / 2];
    const r = Math.max(ha, hb) + EDGE_REACH;
    const i0 = Math.max(0, Math.floor((Math.min(ax, ax + dx) - r - x0) / TEXEL - 0.5));
    const i1 = Math.min(w - 1, Math.ceil((Math.max(ax, ax + dx) + r - x0) / TEXEL - 0.5));
    const k0 = Math.max(0, Math.floor((Math.min(az, az + dz) - r - z0) / TEXEL - 0.5));
    const k1 = Math.min(h - 1, Math.ceil((Math.max(az, az + dz) + r - z0) / TEXEL - 0.5));
    for (let q = k0; q <= k1; q++) {
      const pz = z0 + (q + 0.5) * TEXEL - az;
      for (let p = i0; p <= i1; p++) {
        const px = x0 + (p + 0.5) * TEXEL - ax;
        const t = Math.max(0, Math.min(1, (px * dx + pz * dz) / len));
        const [ex, ez] = [px - dx * t, pz - dz * t];
        const e = Math.sqrt(ex * ex + ez * ez) - ha - (hb - ha) * t;
        const o = (q * w + p) * 2 + c;
        if (e < (data[o] ?? 0)) data[o] = e;
      }
    }
  }
}

export function buildEdge(st: Pick<StagePhysics, 'data' | 'terrain' | 'sides'>): EdgeMap {
  const t = st.terrain;
  const [sx, sz] = [t.ncols * t.cell, t.nrows * t.cell];
  const [w, h] = [Math.ceil(sx / TEXEL), Math.ceil(sz / TEXEL)];
  const m: EdgeMap = { w, h, at: [t.minX, t.minZ, 1 / (w * TEXEL), 1 / (h * TEXEL)], data: new Float32Array(w * h * 2).fill(EDGE_REACH) };
  stamp(m, st.data, 0);
  for (const s of st.sides) stamp(m, s.line, 1);
  return m;
}

export function edgeTexture(m: EdgeMap): THREE.DataTexture {
  const half = new Uint16Array(m.data.length);
  for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(m.data[i] ?? 0);
  const t = new THREE.DataTexture(half, m.w, m.h, THREE.RGFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
