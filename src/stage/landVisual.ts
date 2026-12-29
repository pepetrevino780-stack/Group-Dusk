// Draws the land: the fine ground in chunks (same triangles as the collider), the coarse land out to the
// haze, rivers and lakes.
import * as THREE from 'three';
import { CONFIG } from '../config';
import { Rng } from '../core/rng';
import type { StagePhysics } from './stagePhysics';
import { GroundPaint } from './landColor';
import { makeRoadHit } from './roadIndex';
import { hIndex, type TerrainData } from './terrain';
import { lightWater, openWater, seaSheet, waterMaterial } from './waterVisual';

const PAVING = { forest: 0x8a7e94, desert: 0xd8b494, snow: 0xc4c8e4, city: 0x7e7a8e, tunnel: 0x5a5262, coast: 0xd8c8ae, volcano: 0x4a424a, savanna: 0xc8885a } as const;

export class LandVisual {
  private readonly own: Array<{ dispose(): void }> = [];
  readonly group = new THREE.Group();
  readonly time = { value: 0 };
  readonly waterMat: THREE.ShaderMaterial | null = null;
  private readonly seaMat: THREE.ShaderMaterial | null = null;

  constructor(parent: THREE.Object3D, st: StagePhysics) {
    this.group.name = 'land';
    const def = st.data.params.def;
    const paint = new GroundPaint(def.biome, def.seed, st.scenery.scene.meadow ?? 0.3, st.scenery.scene.jungle, st.scenery.scene.cave?.tone);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0 });
    this.own.push(mat);
    this.fine(st, paint, def.seed, mat);
    this.outer(st, paint, mat);
    const w = openWater(st.scenery);
    if (w) {
      this.waterMat = waterMaterial(def.biome, this.time, 1, 0.16, def.biome === 'snow' ? 0.82 : 0, st.scenery.scene.fluid);
      const m = new THREE.Mesh(w, this.waterMat);
      m.name = 'open_water';
      m.receiveShadow = false;
      this.own.push(w, this.waterMat);
      this.group.add(m);
    }
    const sea = st.scenery.sea;
    if (sea) {
      const m = new THREE.Mesh(seaSheet(sea, st.terrain), (this.seaMat = waterMaterial(def.biome, this.time, 1, 0.05, 0, st.scenery.scene.fluid)));
      if (this.seaMat.uniforms['uSea'] && (this.seaMat.uniforms['uHot']?.value ?? 0) === 0) this.seaMat.uniforms['uSea'].value = 1;
      m.name = 'sea';
      this.own.push(m.geometry, this.seaMat);
      this.group.add(m);
    }
    parent.add(this.group);
  }

  private fine(st: StagePhysics, paint: GroundPaint, seed: number, mat: THREE.Material): void {
    const t: TerrainData = st.terrain;
    const rng = new Rng((seed ^ 0xc010) >>> 0);
    const towns = st.data.zones.filter((z) => z.kind === 'village');
    const hit = makeRoadHit();
    const paving = new THREE.Color(PAVING[st.data.params.def.biome]);
    const all = new Float32Array((t.nrows + 1) * (t.ncols + 1) * 3);
    const c = new THREE.Color();
    for (let q = 0; q <= t.ncols; q++) for (let r = 0; r <= t.nrows; r++) {
      const i = hIndex(t, r, q);
      const at = (rr: number, cc: number): number => t.heights[hIndex(t, Math.max(0, Math.min(t.nrows, rr)), Math.max(0, Math.min(t.ncols, cc)))] ?? 0;
      const slope = Math.hypot(at(r + 1, q) - at(r - 1, q), at(r, q + 1) - at(r, q - 1)) / (2 * t.cell);
      paint.at(c, t.minX + q * t.cell, t.heights[i] ?? 0, t.minZ + r * t.cell, slope, t.wet[i] ?? 0, t.verge[i] ?? 0, t.edge[i] ?? 0, rng.float());
      // Paved ground between the houses
      if (towns.length && (t.edge[i] ?? 99) < 34 && st.index.nearest(t.minX + q * t.cell, t.minZ + r * t.cell, 60, hit) && towns.some((z) => hit.s > z.from - 4 && hit.s < z.to + 4)) c.lerp(paving, 0.72 * (0.8 + 0.2 * rng.float()));
      all.set([c.r, c.g, c.b], i * 3);
    }
    const K = CONFIG.terrain.meshChunkCells;
    for (let c0 = 0; c0 < t.ncols; c0 += K) for (let r0 = 0; r0 < t.nrows; r0 += K) {
      const c1 = Math.min(t.ncols, c0 + K);
      const r1 = Math.min(t.nrows, r0 + K);
      const nr = r1 - r0 + 1;
      const n = (c1 - c0 + 1) * nr;
      const pos = new Float32Array(n * 3);
      const col = new Float32Array(n * 3);
      const vi = (r: number, q: number): number => (q - c0) * nr + (r - r0);
      for (let q = c0; q <= c1; q++) for (let r = r0; r <= r1; r++) {
        const k = vi(r, q) * 3;
        const i = hIndex(t, r, q);
        pos[k] = t.minX + q * t.cell;
        pos[k + 1] = t.heights[i] ?? 0;
        pos[k + 2] = t.minZ + r * t.cell;
        col.set(all.subarray(i * 3, i * 3 + 3), k);
      }
      const idx = new Uint16Array((c1 - c0) * (r1 - r0) * 6);
      let o = 0;
      for (let q = c0; q < c1; q++) for (let r = r0; r < r1; r++) {
        const v00 = vi(r, q);
        const v01 = vi(r, q + 1); // x+
        const v10 = vi(r + 1, q); // z+
        idx.set([v00, v10, v01, v01, v10, vi(r + 1, q + 1)], o);
        o += 6;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.computeBoundingSphere();
      this.own.push(g);
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true;
      m.name = `terrain_${c0}_${r0}`;
      this.group.add(m);
    }
  }

  /** Far hills: one colour per triangle, cut into eight sectors so half of them is never drawn. */
  private outer(st: StagePhysics, paint: GroundPaint, mat: THREE.Material): void {
    const o = st.scenery.outer;
    const rng = new Rng((st.data.params.def.seed ^ 0x0ae7) >>> 0);
    const p = o.positions;
    const sectors: Array<{ pos: number[]; col: number[] }> = Array.from({ length: 8 }, () => ({ pos: [], col: [] }));
    const c = new THREE.Color();
    for (let k = 0; k < o.indices.length; k += 3) {
      const v = [o.indices[k] ?? 0, o.indices[k + 1] ?? 0, o.indices[k + 2] ?? 0];
      const P = v.map((i) => [p[i * 3] ?? 0, p[i * 3 + 1] ?? 0, p[i * 3 + 2] ?? 0]) as [number[], number[], number[]];
      const [a, b, q] = P as unknown as [[number, number, number], [number, number, number], [number, number, number]];
      const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const [vx, vy, vz] = [q[0] - a[0], q[1] - a[1], q[2] - a[2]];
      const ny = uz * vx - ux * vz;
      const flat = Math.abs(ny) || 0.001;
      const slope = Math.hypot(uy * vz - uz * vy, ux * vy - uy * vx) / flat;
      const s = sectors[Math.floor((((v[0] ?? 0) % o.around) / o.around) * 8)];
      if (!s) continue;
      const m = [(a[0] + b[0] + q[0]) / 3, (a[1] + b[1] + q[1]) / 3, (a[2] + b[2] + q[2]) / 3] as const;
      // Big triangles look flatter than the land they stand for
      paint.at(c, m[0], m[1], m[2], slope * 1.25, 0, 0, 100, rng.float());
      for (const w of [a, b, q]) {
        s.pos.push(...w);
        s.col.push(c.r, c.g, c.b);
      }
    }
    for (const s of sectors) {
      if (!s.pos.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(s.col, 3));
      g.computeBoundingSphere();
      this.own.push(g);
      const m = new THREE.Mesh(g, mat);
      m.name = 'outer_land';
      this.group.add(m);
    }
  }

  setSky(sky: THREE.Color, light: THREE.Color): void {
    if (this.waterMat) lightWater(this.waterMat, sky, light);
    if (this.seaMat) lightWater(this.seaMat, sky, light);
  }

  update(dt: number): void {
    this.time.value += dt;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const o of this.own) o.dispose();
  }
}
