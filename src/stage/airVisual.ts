// Life in the air: birds that circle over the hills, dust devils that wander through the desert, snow blowing
// off the ridges. A handful of instances moved in the vertex shader; far from the road, never in the way.
import * as THREE from 'three';
import { Rng } from '../core/rng';
import type { StagePhysics } from './stagePhysics';
import { hIndex } from './terrain';

export class AirVisual {
  private readonly own: Array<{ dispose(): void }> = [];
  private readonly time = { value: 0 };
  private readonly group = new THREE.Group();

  constructor(parent: THREE.Object3D, st: StagePhysics) {
    this.group.name = 'air';
    const def = st.data.params.def;
    const rng = new Rng((def.seed ^ 0xa1f0) >>> 0);
    const wild = ['storm', 'blizzard', 'sandstorm', 'fog', 'ashfall'].includes(st.data.params.weather ?? '');
    if (!wild && !st.scenery.scene.cave) this.birds(st, rng, def.biome === 'snow' ? 1 : 3);
    if (def.biome === 'desert') this.devils(st, rng);
    if (def.biome === 'snow') this.spindrift(st, rng);
    parent.add(this.group);
  }

  private keep<T extends { dispose(): void }>(x: T): T {
    this.own.push(x);
    return x;
  }

  private add(g: THREE.BufferGeometry, m: THREE.MeshBasicMaterial, body: string, key: string, at: number[], order: number): void {
    const time = this.time;
    m.onBeforeCompile = (s) => {
      s.uniforms['uTime'] = time;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; attribute vec2 aK;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${body}`);
    };
    m.customProgramCacheKey = () => key;
    const n = at.length / 4;
    const im = this.keep(new THREE.InstancedMesh(this.keep(g), this.keep(m), n));
    const k = new Float32Array(n * 2);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      im.setMatrixAt(i, m4.makeTranslation(at[i * 4] ?? 0, at[i * 4 + 1] ?? 0, at[i * 4 + 2] ?? 0));
      k.set([at[i * 4 + 3] ?? 0, i], i * 2);
    }
    g.setAttribute('aK', new THREE.InstancedBufferAttribute(k, 2));
    im.computeBoundingSphere();
    if (im.boundingSphere) im.boundingSphere.radius += 60;
    im.renderOrder = order;
    im.name = key;
    this.group.add(im);
  }

  /** Places at least `from` metres from the road, as x, ground, z. */
  private places(st: StagePhysics, rng: Rng, n: number, from: number, to: number): Array<readonly [number, number, number]> {
    const t = st.terrain;
    const out: Array<readonly [number, number, number]> = [];
    for (let q = 0; q < n * 60 && out.length < n; q++) {
      const c = rng.int(3, t.ncols - 3);
      const r = rng.int(3, t.nrows - 3);
      const e = t.edge[hIndex(t, r, c)] ?? 0;
      if (e < from || e > to) continue;
      const [x, z] = [t.minX + c * t.cell, t.minZ + r * t.cell];
      if (out.some((o) => Math.hypot(o[0] - x, o[2] - z) < 90)) continue;
      out.push([x, t.heights[hIndex(t, r, c)] ?? 0, z]);
    }
    return out;
  }

  private birds(st: StagePhysics, rng: Rng, flocks: number): void {
    const at: number[] = [];
    for (const [x, y, z] of this.places(st, rng, flocks, 24, 110)) {
      const h = y + rng.range(26, 40);
      for (let q = 0; q < rng.int(5, 9); q++) at.push(x + rng.signed() * 7, h + rng.signed() * 3, z + rng.signed() * 7, rng.float());
    }
    if (!at.length) return;
    // Two wings; the tips are marked by |x|
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.34, 0, 0, -0.3, 1.25, 0, -0.16, 0, 0, 0.34, -1.25, 0, -0.16, 0, 0, -0.3], 3));
    this.add(g, new THREE.MeshBasicMaterial({ color: 0x2a2036, side: THREE.DoubleSide }), `
      float ph = aK.x * 6.283;
      transformed.y += abs(position.x) * 0.75 * sin(uTime * (7.0 + aK.x * 2.0) + ph) * step(-0.35, sin(uTime * 0.7 + ph));
      float a = uTime * 0.16 + instanceMatrix[3].x * 0.01 + aK.x * 0.5;
      float ca = cos(a); float sa = sin(a);
      transformed = vec3(transformed.x * ca + transformed.z * sa, transformed.y, -transformed.x * sa + transformed.z * ca);
      transformed += vec3(-ca * 34.0, 2.0 * sin(uTime * 0.4 + ph), sa * 34.0);`, 'birds', at, 0);
  }

  private devils(st: StagePhysics, rng: Rng): void {
    const at: number[] = [];
    for (const [x, y, z] of this.places(st, rng, 5, 27, 95)) for (let q = 0; q < 7; q++) at.push(x, y + q * 2.3 - 0.6, z, q);
    if (!at.length) return;
    const g = new THREE.CylinderGeometry(1, 0.8, 2.6, 9, 1, true);
    this.add(g, new THREE.MeshBasicMaterial({ color: 0xe8b888, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }), `
      float up = aK.x;
      float w = (0.5 + up * 0.26) * (0.92 + 0.14 * sin(uTime * 3.0 + up * 1.9));
      float a = -uTime * (5.5 - up * 0.45) + up * 1.3;
      float ca = cos(a); float sa = sin(a);
      vec3 p0 = vec3(position.x * (1.0 + 0.2 * sin(position.z * 4.0)), position.y, position.z);
      transformed = vec3((p0.x * ca + p0.z * sa) * w, p0.y, (-p0.x * sa + p0.z * ca) * w);
      float seed = instanceMatrix[3].z * 0.13;
      transformed.x += sin(uTime * 0.21 + seed) * 13.0 + sin(uTime * 1.3 + up * 0.55 + seed) * up * 0.24;
      transformed.z += cos(uTime * 0.17 + seed * 1.7) * 13.0 + cos(uTime * 1.1 + up * 0.5) * up * 0.24;`, 'devils', at, 4);
  }

  /** Thin veils that slide off the high ground. */
  private spindrift(st: StagePhysics, rng: Rng): void {
    const at: number[] = [];
    for (const [x, y, z] of this.places(st, rng, 16, 30, 110)) for (let q = 0; q < 3; q++) at.push(x + rng.signed() * 5, y + 0.8 + q * 0.8, z + rng.signed() * 5, rng.float());
    if (!at.length) return;
    const g = new THREE.PlaneGeometry(1, 1, 5, 1);
    this.add(g, new THREE.MeshBasicMaterial({ color: 0xe8ecff, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }), `
      float f = fract(uTime * 0.16 + aK.x);
      float s = sin(f * 3.14159);
      transformed = vec3(position.x * 15.0 * s, position.y * 1.5 * s * (1.0 - abs(position.x) * 1.4), 0.0);
      transformed.y += f * 3.4 + 0.5 * sin(position.x * 5.0 + uTime * 2.0 + aK.x * 9.0);
      transformed += vec3(f * 26.0 - 8.0, 0.0, f * 12.0 + position.x * 7.0 * s);`, 'spindrift', at, 4);
  }

  update(dt: number): void {
    this.time.value += dt;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const o of this.own) o.dispose();
  }
}
