// Draws the landmarks, the houses behind the villages and everything on them that moves: wheels, pumps, cable
// cars, flags, smoke, falling water. One solid mesh and one shining mesh per landmark, shared materials.
import * as THREE from 'three';
import { Rng } from '../core/rng';
import type { Biome } from '../types';
import { block } from './buildings';
import { Kit, signAtlas, signGeometry } from './kit';
import { buildMark, villageHouse } from './marks';
import { buildOver, buildProp } from './models/wayside';
import { paint, type Painted } from './shapes';
import type { Fluid } from './scenery';
import type { StagePhysics } from './stagePhysics';
import { terrainHeightAt } from './terrain';
import { lightWater, waterMaterial } from './waterVisual';

interface Turning {
  o: THREE.Object3D;
  kind: Kit['movers'][number]['kind'];
  speed: number;
  amount: number;
  base: THREE.Vector3;
  way: THREE.Vector3 | null;
  at: number;
}

/** Shared by everything built with a Kit: materials, clock, moving parts. */
export class KitVisual {
  readonly group = new THREE.Group();
  readonly glows: number[] = [];
  private readonly own: Array<{ dispose(): void }> = [];
  private readonly time = { value: 0 };
  private readonly solid: THREE.MeshStandardMaterial;
  private readonly light: THREE.MeshBasicMaterial;
  private readonly beam: THREE.MeshBasicMaterial;
  private readonly turning: Turning[] = [];
  private readonly signs: Kit['signs'] = [];
  private readonly flags: number[] = [];
  private readonly smoke: number[] = [];
  private readonly falling: THREE.ShaderMaterial[] = [];
  private readonly shadows: boolean;

  constructor(name: string, shadows: boolean) {
    this.group.name = name;
    this.shadows = shadows;
    this.solid = this.keep(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92, metalness: 0 }));
    this.light = this.keep(new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.beam = this.keep(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  }

  private keep<T extends { dispose(): void }>(x: T): T {
    this.own.push(x);
    return x;
  }

  private mesh(parts: Painted[], mat: THREE.Material, rng: Rng, jitter: number): THREE.Mesh | null {
    const g = paint(parts, jitter, rng);
    if (!g) return null;
    const m = new THREE.Mesh(this.keep(g), mat);
    this.group.add(m);
    return m;
  }

  /** Bakes a finished tray into meshes. */
  put(k: Kit, biome: Biome, name: string, fluid?: Fluid): void {
    const s = this.mesh(k.solid, this.solid, k.rng, 0.1);
    if (s) {
      s.castShadow = this.shadows;
      s.receiveShadow = true;
      s.name = name;
    }
    const l = this.mesh(k.light, this.light, k.rng, 0);
    if (l) l.name = `${name}_lights`;
    this.glows.push(...k.glows);
    this.signs.push(...k.signs);
    this.flags.push(...k.flags);
    this.smoke.push(...k.smoke);
    for (const v of k.movers) {
      const m = this.mesh(v.parts, v.shine ? this.beam : this.solid, k.rng, 0.08);
      if (!m) continue;
      m.name = `${name}_${v.kind}`;
      if (v.shine) m.renderOrder = 5;
      m.applyMatrix4(v.m);
      this.turning.push({ o: m, kind: v.kind, speed: v.speed, amount: v.amount, base: m.position.clone(), way: v.way ?? null, at: v.at ?? 0 });
      m.userData['yaw'] = m.quaternion.clone();
    }
    for (const f of k.falls) {
      const [nx, ny] = [4, 7];
      const g = this.keep(new THREE.PlaneGeometry(f.w, f.h, nx, ny).translate(0, -f.h / 2, 0));
      const p = g.getAttribute('position');
      const flow = new Float32Array(p.count * 4);
      for (let i = 0; i < p.count; i++) {
        const down = Math.max(0, -p.getY(i) / f.h);
        const side = Math.abs(p.getX(i)) / (f.w / 2);
        p.setZ(i, f.out * Math.sqrt(down) + (f.ice ? 0.35 * Math.sin(i * 2.7) : 0));
        p.setX(i, p.getX(i) * (0.86 + 0.24 * down));
        // Long streaks: the pattern is pulled out in the direction it falls
        flow.set([p.getX(i) * 3.1, down * f.h * 0.42, 0.3 + side * 0.7, f.ice ? 0 : 0.42], i * 4);
      }
      g.setAttribute('aFlow', new THREE.BufferAttribute(flow, 4));
      const mat = this.keep(waterMaterial(biome, this.time, 1, f.ice ? 0 : 0.3, f.ice ? 1 : 0, f.fluid ?? fluid));
      this.falling.push(mat);
      mat.side = THREE.DoubleSide;
      const m = new THREE.Mesh(g, mat);
      m.applyMatrix4(f.m);
      m.name = `${name}_fall`;
      this.group.add(m);
    }
  }

  /** After the last put(): signs, flags and smoke in one mesh each. */
  finish(): void {
    const sg = signGeometry(this.signs);
    if (sg) {
      const m = new THREE.Mesh(this.keep(sg), this.keep(new THREE.MeshBasicMaterial({ map: this.keep(signAtlas()), toneMapped: false })));
      m.name = 'signs';
      this.group.add(m);
    }
    const nf = this.flags.length / 6;
    if (nf) {
      const g = this.keep(new THREE.PlaneGeometry(1.6, 1, 6, 1).translate(0.8, 0, 0));
      const mat = this.keep(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, flatShading: true, roughness: 0.9 }));
      const time = this.time;
      mat.onBeforeCompile = (s) => {
        s.uniforms['uTime'] = time;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
          float ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z;
          float wv = sin(position.x * 3.6 - uTime * 7.0 + ph) * 0.2 * position.x;
          transformed.z += wv; transformed.y -= 0.1 * position.x * position.x * (0.6 + 0.4 * sin(uTime * 1.7 + ph));`);
      };
      mat.customProgramCacheKey = () => 'flag';
      const im = this.keep(new THREE.InstancedMesh(g, mat, nf));
      const m4 = new THREE.Matrix4();
      const c = new THREE.Color();
      for (let i = 0; i < nf; i++) {
        const v = this.flags.slice(i * 6, i * 6 + 6);
        const z = v[3] ?? 1;
        im.setMatrixAt(i, m4.makeRotationY(0.5 + (v[5] ?? 0) * 0.5).scale(new THREE.Vector3(z, z, z)).setPosition(v[0] ?? 0, v[1] ?? 0, v[2] ?? 0));
        im.setColorAt(i, c.setHex(v[4] ?? 0xffffff));
      }
      im.computeBoundingSphere();
      im.name = 'flags';
      this.group.add(im);
    }
    const ns = this.smoke.length / 3;
    if (ns) {
      const each = 5;
      const g = this.keep(new THREE.IcosahedronGeometry(0.7, 0));
      const mat = this.keep(new THREE.MeshStandardMaterial({ color: 0xb8aec0, transparent: true, opacity: 0.42, flatShading: true, roughness: 1, depthWrite: false }));
      const time = this.time;
      mat.onBeforeCompile = (s) => {
        s.uniforms['uTime'] = time;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
          float ph = instanceMatrix[0][0];
          float f = fract(uTime * 0.13 + ph);
          transformed = position * (0.4 + 1.9 * f) * smoothstep(0.0, 0.12, f) * (1.0 - smoothstep(0.72, 1.0, f));
          transformed += vec3(3.2 * f * f + 0.4 * sin(f * 9.0 + ph * 20.0), 7.5 * f, 2.0 * f * f);
          transformed.x /= max(ph, 0.001);`);
      };
      mat.customProgramCacheKey = () => 'smoke';
      const im = this.keep(new THREE.InstancedMesh(g, mat, ns * each));
      const m4 = new THREE.Matrix4();
      for (let i = 0; i < ns; i++) for (let q = 0; q < each; q++) {
        // Its phase rides in the first matrix entry
        m4.identity().setPosition(this.smoke[i * 3] ?? 0, this.smoke[i * 3 + 1] ?? 0, this.smoke[i * 3 + 2] ?? 0);
        m4.elements[0] = (((i * 0.37) % 1) + q / each) % 1 || 0.01;
        im.setMatrixAt(i * each + q, m4);
      }
      im.computeBoundingSphere();
      im.renderOrder = 3;
      im.name = 'smoke';
      this.group.add(im);
    }
  }

  setSky(sky: THREE.Color, light: THREE.Color): void {
    for (const m of this.falling) lightWater(m, sky, light);
  }

  update(dt: number): void {
    this.time.value += dt;
    const t = this.time.value;
    for (const m of this.turning) {
      const q = m.o.userData['yaw'] as THREE.Quaternion;
      const a = m.kind === 'nod' || m.kind === 'sway' ? Math.sin(t * m.speed + m.base.x) * m.amount : t * m.speed;
      if (m.kind === 'cable' && m.way) {
        const l = m.way.length();
        const f = (((t * m.speed) / l + m.at) % 1 + 1) % 1;
        m.o.position.copy(m.base).addScaledVector(m.way, f);
      } else if (m.kind === 'bob') m.o.position.y = m.base.y + Math.sin(t * m.speed + m.base.x) * m.amount;
      else m.o.quaternion.copy(q).multiply(_q.setFromAxisAngle(m.kind === 'spinX' ? _x : m.kind === 'spinY' || m.kind === 'sway' ? _y : _z, a));
    }
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const o of this.own) o.dispose();
  }
}
const _q = new THREE.Quaternion();
const _x = new THREE.Vector3(1, 0, 0);
const _y = new THREE.Vector3(0, 1, 0);
const _z = new THREE.Vector3(0, 0, 1);

export function buildSceneryVisual(parent: THREE.Object3D, st: StagePhysics, shadows: boolean): KitVisual {
  const def = st.data.params.def;
  const v = new KitVisual('scenery', shadows);
  for (const m of st.scenery.marks) {
    const k = new Kit(new Rng(m.seed));
    k.snow = def.biome === 'snow';
    const [c, s] = [Math.cos(m.yaw), Math.sin(m.yaw)];
    const gy = (x: number, z: number): number => terrainHeightAt(st.terrain, m.x + x * c + z * s, m.z - x * s + z * c) - m.y;
    k.at(m.x, m.y, m.z, m.yaw, () => buildMark(k, m.kind, def.biome, m.r, gy, m.up));
    v.put(k, def.biome, `mark_${m.kind}`, st.scenery.scene.fluid);
  }
  // Groups beside the road: one mesh per stretch, so what is far behind is not drawn
  const bins = new Map<number, Kit>();
  for (const q of st.scenery.props) {
    const key = Math.floor(q.s / 180);
    let k = bins.get(key);
    if (!k) {
      bins.set(key, (k = new Kit(new Rng(q.seed))));
      k.snow = def.biome === 'snow';
    }
    const kit = k;
    const [c, s] = [Math.cos(q.yaw), Math.sin(q.yaw)];
    kit.at(q.x, q.y, q.z, q.yaw, () => buildProp(kit, q.kind, q.r, def.biome, (x, z) => terrainHeightAt(st.terrain, q.x + x * c + z * s, q.z - x * s + z * c) - q.y));
  }
  for (const [key, k] of bins) v.put(k, def.biome, `wayside_${key}`);
  for (const o of st.scenery.overs) {
    const k = new Kit(new Rng(o.seed));
    k.snow = def.biome === 'snow';
    k.at(o.x, o.y, o.z, o.yaw, () => buildOver(k, o.kind, o.half, o.feet, def.biome));
    v.put(k, def.biome, `over_${o.kind}`);
  }
  // Streets behind the village's front row
  const back = new Kit(new Rng((def.seed ^ 0xbac4) >>> 0));
  back.snow = def.biome === 'snow';
  st.scenery.back.forEach((b, q) => {
    back.at(b.x, b.y, b.z, b.yaw, () => {
      if (b.floors > 3) block(back, b.w, b.d, b.floors, [0x8a7a98, 0xa86a5a, 0x7a8aa0, 0xb08a70][q % 4] ?? 0x8a7a98, 0xe8dcd8, q % 5 === 1 ? 'HOTEL' : q % 5 === 3 ? 'CINEMA' : undefined);
      else villageHouse(back, st.scenery.scene.houses ?? def.biome, b.w, b.d, b.floors, q, false, undefined, 2.5);
    });
  });
  if (st.scenery.back.length) v.put(back, def.biome, 'back_streets');
  v.finish();
  parent.add(v.group);
  return v;
}
