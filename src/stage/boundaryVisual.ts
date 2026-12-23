// Draws the track limits (boundary.ts): red and white tape on short posts plus a painted line on
// the ground, in chunks so culling works. One material and one tiny texture for the whole stage.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { BoundaryRun } from './boundary';

const B = CONFIG.boundary;

export class BoundaryVisual {
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly tex: THREE.DataTexture;
  private readonly mat: THREE.MeshBasicMaterial;

  constructor(parent: THREE.Object3D, runs: readonly BoundaryRun[]) {
    const px = new Uint8Array(8);
    [B.colorA, B.colorB].forEach((c, i) => px.set([(c >> 16) & 255, (c >> 8) & 255, c & 255, 255], i * 4));
    this.tex = new THREE.DataTexture(px, 2, 1);
    this.tex.wrapS = THREE.RepeatWrapping;
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.minFilter = THREE.LinearMipmapLinearFilter; // far stripes blend instead of flickering
    this.tex.generateMipmaps = true;
    this.tex.needsUpdate = true;
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });

    let pos: number[] = [];
    let uv: number[] = [];
    let idx: number[] = [];
    const flush = (): void => {
      if (idx.length === 0) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeBoundingSphere();
      this.geos.push(g);
      const m = new THREE.Mesh(g, this.mat);
      m.name = 'boundary';
      m.matrixAutoUpdate = false;
      parent.add(m);
      pos = [];
      uv = [];
      idx = [];
    };
    const quad = (p: readonly number[], u0: number, u1: number): void => {
      const o = pos.length / 3;
      pos.push(...p);
      uv.push(u0, 0, u0, 1, u1, 0, u1, 1);
      idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3);
    };
    const [lo, hi] = B.tapeY;
    for (const r of runs) {
      let s = 0;
      let chunk = 0;
      let nextPost = 0;
      for (let i = 0; i + 5 < r.length; i += 3) {
        const ax = r[i] ?? 0;
        const ay = r[i + 1] ?? 0;
        const az = r[i + 2] ?? 0;
        const bx = r[i + 3] ?? 0;
        const by = r[i + 4] ?? 0;
        const bz = r[i + 5] ?? 0;
        const l = Math.hypot(bx - ax, bz - az) || 1;
        const nx = (-(bz - az) / l) * B.lineHalfM;
        const nz = ((bx - ax) / l) * B.lineHalfM;
        const u0 = s / (2 * B.stripeM);
        const u1 = (s + l) / (2 * B.stripeM);
        quad([ax, ay + lo, az, ax, ay + hi, az, bx, by + lo, bz, bx, by + hi, bz], u0, u1);
        quad([ax - nx, ay + 0.1, az - nz, ax + nx, ay + 0.1, az + nz, bx - nx, by + 0.1, bz - nz, bx + nx, by + 0.1, bz + nz], u0, u1);
        if (s >= nextPost) {
          nextPost = s + B.postEveryM;
          const w = 0.07;
          for (const [dx, dz] of [[w, 0], [0, w]] as const) quad([ax - dx, ay - 0.3, az - dz, ax - dx, ay + B.postH, az - dz, ax + dx, ay - 0.3, az + dz, ax + dx, ay + B.postH, az + dz], 0.75, 0.75);
        }
        s += l;
        chunk += l;
        if (chunk > B.chunkM) {
          flush();
          chunk = 0;
        }
      }
      flush();
    }
  }

  dispose(): void {
    for (const g of this.geos) g.dispose();
    this.mat.dispose();
    this.tex.dispose();
  }
}
