// The ground of the real look, from the same data as the collider: smooth normals, metres across and along the road
// for the ruts, snow pushed up along both edges, frozen ponds in the hollows, and a map of the shade under and behind
// every tree (for what lies outside the sun's shadow map). Pure, except for the arrays going into geometries.
import * as THREE from 'three';
import { CONFIG } from '../config';
import { fbm2, smoothstep, valueNoise2 } from '../core/noise';
import { makeRoadHit } from '../stage/roadIndex';
import { sideEdge } from '../stage/sideRoads';
import { zoneAt } from '../stage/stageGen';
import type { StagePhysics } from '../stage/stagePhysics';
import { hIndex, terrainHeightAt, type TerrainData } from '../stage/terrain';

const R = CONFIG.real;

/** Normals of a piece of the height grid (vertices are grid points), seamless between chunks. */
export function gridNormals(g: THREE.BufferGeometry, t: TerrainData): void {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const n = new Float32Array(p.count * 3);
  const h = (r: number, c: number): number => t.heights[hIndex(t, Math.max(0, Math.min(t.nrows, r)), Math.max(0, Math.min(t.ncols, c)))] ?? 0;
  for (let i = 0; i < p.count; i++) {
    const c = Math.round((p.getX(i) - t.minX) / t.cell);
    const r = Math.round((p.getZ(i) - t.minZ) / t.cell);
    const dx = (h(r, c + 1) - h(r, c - 1)) / (2 * t.cell);
    const dz = (h(r + 1, c) - h(r - 1, c)) / (2 * t.cell);
    const l = Math.hypot(dx, 1, dz);
    n.set([-dx / l, 1 / l, -dz / l], i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
}

/** Same place, same normal (and colour, if asked for): rounds off a mesh that was made of single facets. */
export function smoothNormals(g: THREE.BufferGeometry, step = 0.01, colours = false): void {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  g.computeVertexNormals();
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  const c = colours ? (g.getAttribute('color') as THREE.BufferAttribute | undefined) : undefined;
  const sum = new Map<string, number[]>();
  const at: number[][] = [];
  for (let i = 0; i < p.count; i++) {
    const key = `${Math.round(p.getX(i) / step)}|${Math.round(p.getY(i) / step)}|${Math.round(p.getZ(i) / step)}`;
    let s = sum.get(key);
    if (!s) sum.set(key, (s = [0, 0, 0, 0, 0, 0, 0]));
    const q = [n.getX(i), n.getY(i), n.getZ(i), c?.getX(i) ?? 0, c?.getY(i) ?? 0, c?.getZ(i) ?? 0, 1];
    for (let k = 0; k < 7; k++) s[k] = (s[k] ?? 0) + (q[k] ?? 0);
    at.push(s);
  }
  at.forEach((s, i) => {
    const [x = 0, y = 1, z = 0, r = 0, gr = 0, b = 0, m = 1] = s;
    // Blades of grass have two sides that cancel out: they are lit like the ground they stand on
    const l = Math.hypot(x, y, z);
    if (l < m * 0.2) n.setXYZ(i, 0, 1, 0);
    else n.setXYZ(i, x / l, y / l, z / l);
    c?.setXYZ(i, r / m, gr / m, b / m);
  });
}

/** aRoad = metres right of the middle, metres along; aAcross = to the right, and 1 at the outer edge of the shoulder. Rows of four points (stage/road.ts). */
export function roadMetres(g: THREE.BufferGeometry): void {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const at = new Float32Array(p.count * 2);
  const ac = new Float32Array(p.count * 4);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (let r = 0; r + 3 < p.count; r += 4) {
    a.fromBufferAttribute(p, r + 1);
    b.fromBufferAttribute(p, r + 2).sub(a);
    const w = b.length();
    if (w > 0) b.multiplyScalar(1 / w);
    for (let k = 0; k < 4; k++) {
      at[(r + k) * 2] = [-w / 2 - CONFIG.stage.shoulderM, -w / 2, w / 2, w / 2 + CONFIG.stage.shoulderM][k] ?? 0;
      at[(r + k) * 2 + 1] = uv.getY(r + k) * 10;
      ac.set([b.x, b.y, b.z, k % 3 ? 0 : 1], (r + k) * 4);
    }
  }
  g.setAttribute('aRoad', new THREE.BufferAttribute(at, 2));
  g.setAttribute('aAcross', new THREE.BufferAttribute(ac, 4));
}

/** Snow banks along both edges, broken where a path branches off, on bridges and in tunnels. */
export function buildBanks(st: StagePhysics): THREE.BufferGeometry[] {
  const d = st.data;
  const B = R.bank;
  const hit = makeRoadHit();
  const out: THREE.BufferGeometry[] = [];
  const seed = d.params.def.seed;
  const every = Math.max(1, Math.round(B.stepM / CONFIG.stage.sampleM));
  const n = B.across;
  for (const side of [-1, 1]) {
    let pos: number[] = [];
    let rows = 0;
    const flush = (): void => {
      if (rows > 2) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        const idx: number[] = [];
        for (let r = 0; r + 1 < rows; r++) for (let k = 0; k + 1 < n; k++) {
          const a = r * n + k;
          idx.push(...(side > 0 ? [a, a + 1, a + n, a + 1, a + n + 1, a + n] : [a, a + n, a + 1, a + 1, a + n, a + n + 1]));
        }
        g.setIndex(idx);
        g.computeVertexNormals();
        g.computeBoundingSphere();
        out.push(g);
      }
      pos = [];
      rows = 0;
    };
    // Nothing where a path leaves, on a bridge, or on another stretch of the road; and it sinks before it gets there
    const rowsN = Math.ceil(d.count / every);
    const room = new Float32Array(rowsN);
    for (let j = 0; j < rowsN; j++) {
      const k = j * every * 3;
      const mid = (d.width[j * every] ?? 8) / 2 + B.fromM + B.widthM / 2;
      const [mx, mz] = [(d.pos[k] ?? 0) + (d.right[k] ?? 0) * side * mid, (d.pos[k + 2] ?? 0) + (d.right[k + 2] ?? 1) * side * mid];
      const free = !zoneAt(d, d.dist[j * every] ?? 0, 7) && sideEdge(st.sides, mx, mz, 30) > B.widthM && (!st.index.nearest(mx, mz, 40, hit) || hit.dist - hit.width / 2 > B.fromM);
      room[j] = free ? 1 : 0;
    }
    for (let j = 1; j < rowsN; j++) room[j] = Math.min(room[j] ?? 0, (room[j - 1] ?? 0) + 0.12);
    for (let j = rowsN - 2; j >= 0; j--) room[j] = Math.min(room[j] ?? 0, (room[j + 1] ?? 0) + 0.12);
    for (let i = 0; i < d.count; i += every) {
      const k = i * 3;
      const s = d.dist[i] ?? 0;
      const [px, py, pz] = [d.pos[k] ?? 0, d.pos[k + 1] ?? 0, d.pos[k + 2] ?? 0];
      const [rx, ry, rz] = [d.right[k] ?? 0, d.right[k + 1] ?? 0, d.right[k + 2] ?? 1];
      const half = (d.width[i] ?? 8) / 2;
      const open = room[i / every] ?? 0;
      if (open <= 0.01) {
        flush();
        continue;
      }
      const high = B.highM * open * (0.5 + 0.5 * smoothstep(-0.7, 0.7, valueNoise2(s * 0.045, side * 7, seed + 31)));
      for (let q = 0; q < n; q++) {
        const u = q / (n - 1);
        const lat = side * (half + B.fromM + B.widthM * u + 0.25 * valueNoise2(s * 0.21, side * 5 + q, seed + 33));
        const x = px + rx * lat;
        const z = pz + rz * lat;
        const road = py + ry * lat - 0.05;
        const land = terrainHeightAt(st.terrain, x, z);
        const base = Math.max(land, road + (land - road) * smoothstep(0.1, 0.55, u)) - 0.07 * (u < 0.01 || u > 0.99 ? 1 : 0);
        const shape = Math.sin(Math.PI * Math.min(1, u ** 0.72)) ** 1.15;
        const lump = 0.72 + 0.3 * fbm2(x * 0.62, z * 0.62, seed + 35, 3) + 0.16 * valueNoise2(x * 2.4, z * 2.4, seed + 37);
        pos.push(x, base + high * shape * lump, z);
      }
      rows++;
    }
    flush();
  }
  return out;
}

export interface Pond {
  y: number;
  x: number;
  z: number;
  r: number;
  geometry: THREE.BufferGeometry;
  /** Ice at this place (and no ground sticking out of it). */
  covers(x: number, z: number): boolean;
}

/** Fills the hollow beside the road at `s` (metres) with ice, `drop` metres below the road. */
export function buildPond(st: StagePhysics, s: number, side: number, drop: number): Pond | null {
  const d = st.data;
  const t = st.terrain;
  let i = 0;
  while (i < d.count - 1 && (d.dist[i] ?? 0) < s) i++;
  const k = i * 3;
  const y = (d.pos[k + 1] ?? 0) - drop;
  // The lowest place within reach is where it starts to fill
  let best = Infinity;
  let at: [number, number] = [0, 0];
  for (let l = 20; l <= 60; l += 4) {
    const x = (d.pos[k] ?? 0) + (d.right[k] ?? 0) * side * l;
    const z = (d.pos[k + 2] ?? 0) + (d.right[k + 2] ?? 1) * side * l;
    const h = terrainHeightAt(t, x, z);
    if (h < best) {
      best = h;
      at = [Math.floor((x - t.minX) / t.cell), Math.floor((z - t.minZ) / t.cell)];
    }
  }
  if (best > y) return null;
  const seen = new Set<number>();
  const todo: Array<[number, number]> = [at];
  const cells: Array<[number, number]> = [];
  while (todo.length && cells.length < 900) {
    const [c, r] = todo.pop() as [number, number];
    const id = c * 4096 + r;
    if (seen.has(id) || c < 0 || r < 0 || c >= t.ncols || r >= t.nrows) continue;
    seen.add(id);
    const low = Math.min(...([[0, 0], [1, 0], [0, 1], [1, 1]] as const).map(([a, b]) => t.heights[hIndex(t, r + b, c + a)] ?? 0));
    if (low >= y) continue;
    cells.push([c, r]);
    todo.push([c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]);
  }
  if (cells.length < 6 || cells.length >= 900) return null;
  const pos: number[] = [];
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [c, r] of cells) {
    const x = t.minX + c * t.cell;
    const z = t.minZ + r * t.cell;
    [x0, x1, z0, z1] = [Math.min(x0, x), Math.max(x1, x + t.cell), Math.min(z0, z), Math.max(z1, z + t.cell)];
    pos.push(x, y, z, x, y, z + t.cell, x + t.cell, y, z, x + t.cell, y, z, x, y, z + t.cell, x + t.cell, y, z + t.cell);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, j) => (j % 3 === 1 ? 1 : 0)), 3));
  g.computeBoundingSphere();
  const ids = new Set(cells.map(([c, r]) => c * 4096 + r));
  return {
    y, x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: Math.hypot(x1 - x0, z1 - z0) / 2, geometry: g,
    covers: (x, z) => ids.has(Math.floor((x - t.minX) / t.cell) * 4096 + Math.floor((z - t.minZ) / t.cell)) && terrainHeightAt(t, x, z) < y + 0.05,
  };
}

/** Every tree as x, z, crown radius, height. */
export type Crown = readonly [number, number, number, number];

export interface ShadeMap {
  size: number;
  minX: number;
  minZ: number;
  spanM: number;
  /** 0..255 pairs: shade under the crowns, shadow thrown by the evening sun. */
  data: Uint8Array;
}

/** `sun`: toward the sun (unit). One square map over the whole land. */
export function buildShade(t: TerrainData, crowns: readonly Crown[], sun: THREE.Vector3, size = 2048): ShadeMap {
  const spanM = Math.max(t.ncols, t.nrows) * t.cell;
  const k = size / spanM;
  const under = new Float32Array(size * size);
  const thrown = new Float32Array(size * size);
  const flat = Math.hypot(sun.x, sun.z) || 1;
  const [dx, dz] = [-sun.x / flat, -sun.z / flat];
  const long = flat / Math.max(0.05, sun.y);
  for (const [cx, cz, r, h] of crowns) {
    const x = (cx - t.minX) * k;
    const z = (cz - t.minZ) * k;
    const a = r * 1.5 * k;
    for (let j = Math.max(0, Math.floor(z - a)); j <= Math.min(size - 1, z + a); j++) for (let i = Math.max(0, Math.floor(x - a)); i <= Math.min(size - 1, x + a); i++) {
      const v = 1 - Math.hypot(i + 0.5 - x, j + 0.5 - z) / a;
      const q = j * size + i;
      if (v > 0) under[q] = 1 - (1 - (under[q] ?? 0)) * (1 - 0.75 * v);
    }
    // A cone's shadow: as wide as the crown at the foot, a point at the tip
    const len = h * long * k;
    const w0 = r * 0.85 * k;
    const [ex, ez] = [x + dx * len, z + dz * len];
    for (let j = Math.max(0, Math.floor(Math.min(z, ez) - w0)); j <= Math.min(size - 1, Math.max(z, ez) + w0); j++) for (let i = Math.max(0, Math.floor(Math.min(x, ex) - w0)); i <= Math.min(size - 1, Math.max(x, ex) + w0); i++) {
      const [px, pz] = [i + 0.5 - x, j + 0.5 - z];
      const along = px * dx + pz * dz;
      if (along < 0 || along > len) continue;
      const w = Math.max(0.8, w0 * (1 - along / len));
      const v = 1 - smoothstep(0.45, 1.15, Math.abs(px * dz - pz * dx) / w);
      const q = j * size + i;
      if (v > (thrown[q] ?? 0)) thrown[q] = v;
    }
  }
  const data = new Uint8Array(size * size * 2);
  for (let i = 0; i < size * size; i++) {
    data[i * 2] = Math.round(Math.min(1, under[i] ?? 0) * 255);
    data[i * 2 + 1] = Math.round(Math.min(1, thrown[i] ?? 0) * 255);
  }
  return { size, minX: t.minX, minZ: t.minZ, spanM, data };
}
