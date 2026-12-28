// Crash dents (visual only): a hit pushes the bodywork in around the point of impact, crumples it a
// little and scuffs the paint. Works on the car's own copy of the meshes; restart irons it out.
import * as THREE from 'three';
import { CONFIG } from '../config';
import { mulberry32 } from '../core/rng';
import { bumpNoise } from '../core/noise';

const D = CONFIG.dents;

interface Panel {
  geo: THREE.BufferGeometry;
  /** Position of the mesh in chassis space (panels are only ever offset, not rotated). */
  ox: number;
  oy: number;
  oz: number;
  pos0: Float32Array;
  nor0: Float32Array;
  col0: Float32Array | null;
}

const _box = new THREE.Vector3();

export class Dents {
  private readonly panels: Panel[] = [];
  private rand = mulberry32(D.seed);
  private readonly half: { x: number; y: number; z: number };
  /** Total damage drawn so far (0 = clean). */
  amount = 0;

  /** sprung: everything carried by the springs, still in its home position. */
  constructor(sprung: THREE.Object3D, half: { hx: number; hz: number }) {
    this.half = { x: half.hx, y: D.halfHeight, z: half.hz };
    sprung.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !(o.geometry instanceof THREE.BufferGeometry)) return;
      _box.set(0, 0, 0);
      for (let p: THREE.Object3D | null = o; p && p !== sprung; p = p.parent) _box.add(p.position);
      const pos = o.geometry.getAttribute('position').array as Float32Array;
      const nor = o.geometry.getAttribute('normal').array as Float32Array;
      this.panels.push({ geo: o.geometry, ox: _box.x, oy: _box.y, oz: _box.z, pos0: pos.slice(), nor0: nor.slice(), col0: (o.geometry.getAttribute('color') as THREE.BufferAttribute | undefined)?.array.slice() as Float32Array ?? null });
    });
  }

  /** Hit from chassis direction (dx, dy, dz: from the car toward what it hit) with force (N). */
  hit(force: number, dx: number, dy: number, dz: number): void {
    const k = Math.min(1, (force - D.fromN) / (D.fullN - D.fromN));
    if (k <= 0) return;
    const h = this.half;
    const m = Math.max(Math.abs(dx) / h.x, Math.abs(dy) / h.y, Math.abs(dz) / h.z, 1e-3);
    // Where that direction leaves the body, moved about a bit so repeated hits differ.
    const side = Math.abs(dx) / h.x < Math.abs(dz) / h.z;
    const px = dx / m + (side ? (this.rand() - 0.5) * h.x * 1.1 : 0);
    const py = Math.max(-0.25, Math.min(0.3, dy / m)) + (this.rand() - 0.4) * 0.2;
    const pz = dz / m + (side ? 0 : (this.rand() - 0.5) * h.z * 0.9);
    this.push(px, py, pz, -dx, -dy * 0.4, -dz, D.depthM * (0.35 + 0.65 * k), D.radiusM * (0.75 + 0.45 * k));
    this.amount += k;
  }

  /** Old damage carried in (Daily Rally): wear 0..1 at the nose, tail and doors. */
  wear(front: number, rear: number, left: number, right: number): void {
    const f = (v: number): number => D.fromN + (D.fullN - D.fromN) * v;
    if (front > 0.05) this.hit(f(front), 1, 0, 0.1);
    if (rear > 0.05) this.hit(f(rear), -1, 0, 0.1);
    if (left > 0.05) this.hit(f(left), 0, 0, -1);
    if (right > 0.05) this.hit(f(right), 0, 0, 1);
  }

  private push(px: number, py: number, pz: number, ix: number, iy: number, iz: number, depth: number, radius: number): void {
    const r2 = radius * radius;
    const seed = this.rand() * 100;
    for (const p of this.panels) {
      const attr = p.geo.getAttribute('position');
      const pos = attr.array as Float32Array;
      const nor = p.geo.getAttribute('normal').array as Float32Array;
      const colA = p.geo.getAttribute('color') as THREE.BufferAttribute | undefined;
      const col = colA ? (colA.array as Float32Array) : null;
      const tri = p.geo.index === null;
      let touched = false;
      for (let i = 0; i < pos.length; i += 3) {
        // Everything is measured on the clean car, so shared edges move together.
        const x = (p.pos0[i] ?? 0) + p.ox;
        const y = (p.pos0[i + 1] ?? 0) + p.oy;
        const z = (p.pos0[i + 2] ?? 0) + p.oz;
        const d2 = (x - px) ** 2 + (y - py) ** 2 * 0.7 + (z - pz) ** 2;
        if (d2 >= r2) continue;
        touched = true;
        const w = (1 - d2 / r2) ** 2;
        const n1 = bumpNoise(x * 7 + seed + z * 3);
        const n2 = bumpNoise(z * 9 - seed + y * 5 + x * 2);
        const push = depth * w * (0.8 + 0.4 * n1);
        const cr = depth * D.crumple * w;
        let ex = (pos[i] ?? 0) + ix * push + n2 * cr - (p.pos0[i] ?? 0);
        let ey = (pos[i + 1] ?? 0) + iy * push + n1 * cr - (p.pos0[i + 1] ?? 0);
        let ez = (pos[i + 2] ?? 0) + iz * push + bumpNoise(x * 8 + y * 6 + seed) * cr - (p.pos0[i + 2] ?? 0);
        const e = Math.hypot(ex, ey, ez);
        if (e > D.maxM) {
          ex *= D.maxM / e;
          ey *= D.maxM / e;
          ez *= D.maxM / e;
        }
        pos[i] = (p.pos0[i] ?? 0) + ex;
        pos[i + 1] = (p.pos0[i + 1] ?? 0) + ey;
        pos[i + 2] = (p.pos0[i + 2] ?? 0) + ez;
      }
      if (!touched) continue;
      if (tri) this.facets(p, pos, nor, col, px, py, pz, r2, seed);
      else p.geo.computeVertexNormals();
      attr.needsUpdate = true;
      p.geo.getAttribute('normal').needsUpdate = true;
      if (colA) colA.needsUpdate = true;
    }
  }

  /** Bent triangles get sharp facets (crumpled metal) and scuffed paint. */
  private facets(p: Panel, pos: Float32Array, nor: Float32Array, col: Float32Array | null, px: number, py: number, pz: number, r2: number, seed: number): void {
    for (let t = 0; t + 8 < pos.length; t += 9) {
      const ax = pos[t] ?? 0;
      const ay = pos[t + 1] ?? 0;
      const az = pos[t + 2] ?? 0;
      const cx = ax + p.ox;
      const cy = ay + p.oy;
      const cz = az + p.oz;
      const d2 = (cx - px) ** 2 + (cy - py) ** 2 * 0.7 + (cz - pz) ** 2;
      if (d2 >= r2) continue;
      const ux = (pos[t + 3] ?? 0) - ax;
      const uy = (pos[t + 4] ?? 0) - ay;
      const uz = (pos[t + 5] ?? 0) - az;
      const vx = (pos[t + 6] ?? 0) - ax;
      const vy = (pos[t + 7] ?? 0) - ay;
      const vz = (pos[t + 8] ?? 0) - az;
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l;
      ny /= l;
      nz /= l;
      const w = 1 - d2 / r2;
      const scuff = col && w > 0.25 && bumpNoise(cx * 11 + cz * 13 + cy * 17 + seed) * 0.5 + 0.5 < w * D.scuff ? D.scuffDark : 1;
      for (let k = 0; k < 9; k += 3) {
        // Blend toward the facet: soft at the rim of the dent, sharp in the middle.
        const f = Math.min(1, w * 1.6);
        nor[t + k] = (nor[t + k] ?? 0) * (1 - f) + nx * f;
        nor[t + k + 1] = (nor[t + k + 1] ?? 0) * (1 - f) + ny * f;
        nor[t + k + 2] = (nor[t + k + 2] ?? 0) * (1 - f) + nz * f;
        if (col && scuff < 1) for (let c = 0; c < 3; c++) col[t + k + c] = Math.max(D.scuffMin * (p.col0?.[t + k + c] ?? 1), (col[t + k + c] ?? 1) * scuff);
      }
    }
  }

  /** Good as new. */
  reset(): void {
    if (this.amount === 0) return;
    this.amount = 0;
    this.rand = mulberry32(D.seed);
    for (const p of this.panels) {
      (p.geo.getAttribute('position').array as Float32Array).set(p.pos0);
      (p.geo.getAttribute('normal').array as Float32Array).set(p.nor0);
      p.geo.getAttribute('position').needsUpdate = true;
      p.geo.getAttribute('normal').needsUpdate = true;
      const c = p.geo.getAttribute('color') as THREE.BufferAttribute | undefined;
      if (c && p.col0) {
        (c.array as Float32Array).set(p.col0);
        c.needsUpdate = true;
      }
    }
  }
}
