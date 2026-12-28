// Draws the roadside dressing (roadside.ts): instanced per 200 m of stage so culling works.
// Posts topple when a car clips them; spectators bob, cheer and step away from cars.
import { baseOf } from './biomes';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from '../config';
import type { Biome } from '../types';
import type { PropSet, Roadside } from './roadside';

const R = CONFIG.roadside;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _axis = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

function part(g: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  if (n !== g) g.dispose();
  n.deleteAttribute('uv');
  n.computeVertexNormals();
  const c = new THREE.Color(color);
  const a = new Float32Array(n.getAttribute('position').count * 3);
  for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
  n.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return n;
}

function join(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!g) throw new Error('roadside geometry merge failed');
  return g;
}

function tuftGeometry(biome: Biome): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  if (baseOf(biome) === 'forest') {
    for (let k = 0; k < 5; k++) {
      const a = k * 2.4;
      parts.push(part(new THREE.ConeGeometry(0.07, 0.55 + (k % 3) * 0.14, 3).translate(0, 0.28, 0).rotateZ(0.35).rotateY(a).translate(Math.cos(a) * 0.08, 0, -Math.sin(a) * 0.08), 0xffffff));
    }
  } else {
    parts.push(part(new THREE.DodecahedronGeometry(0.2, 0).scale(1.2, 0.7, 1), 0xffffff));
    parts.push(part(new THREE.DodecahedronGeometry(0.12, 0).translate(0.3, 0, 0.12), 0xffffff));
  }
  return join(parts);
}

/** Vertex attribute aLimb: 1 on the raised arms (they wave). */
function personGeometry(kind: 'coat' | 'rest'): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const limb: number[] = [];
  const add = (g: THREE.BufferGeometry, c: number, l: number): void => {
    const p = part(g, c);
    for (let i = 0; i < p.getAttribute('position').count; i++) limb.push(l);
    parts.push(p);
  };
  if (kind === 'coat') {
    add(new THREE.CylinderGeometry(0.17, 0.23, 0.62, 6).translate(0, 1.08, 0), 0xffffff, 0);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.1, 0.55, 0.1).translate(0, 0.25, 0).rotateX(s * 0.45).translate(0, 1.3, s * 0.2), 0xffffff, 1);
  } else {
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.15, 0.8, 0.15).translate(0, 0.4, s * 0.1), 0x2a2140, 0);
    add(new THREE.IcosahedronGeometry(0.15, 0).translate(0, 1.56, 0), 0xd9a07a, 0);
    add(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 6).translate(0, 1.66, 0), 0x3a2a5a, 0);
  }
  const g = join(parts);
  g.setAttribute('aLimb', new THREE.Float32BufferAttribute(limb, 1));
  return g;
}

interface PostRef {
  mesh: THREE.InstancedMesh;
  slot: number;
  /** Fall progress 0..1, direction. */
  fall: number;
  dx: number;
  dz: number;
}

export class RoadsideVisual {
  private readonly group = new THREE.Group();
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];
  private readonly posts: PropSet;
  private readonly postRef: PostRef[] = [];
  private readonly falling: number[] = [];
  private readonly bySample = new Map<number, number[]>();
  private readonly crowdTime = { value: 0 };
  private readonly crowdCar = { value: new THREE.Vector3(0, -999, 0) };
  private readonly crowdZones: Float32Array;

  constructor(parent: THREE.Object3D, data: Roadside, biome: Biome, density: number) {
    this.posts = data.posts;
    const look = R.look[baseOf(biome)];
    const std = (o: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial => {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0, ...o });
      this.mats.push(m);
      return m;
    };
    // Posts: white marker with a glowing band (red on the left, amber on the right).
    const H = R.posts.heightM;
    for (const right of [0, 1]) {
      const list: number[] = [];
      for (let i = 0; i < data.posts.count; i++) if (data.posts.tint[i] === right) list.push(i);
      const g = join([
        part(new THREE.BoxGeometry(0.1, H, 0.12).translate(0, H / 2, 0), 0xfff4e0),
        part(new THREE.BoxGeometry(0.115, 0.2, 0.135).translate(0, H - 0.18, 0), right ? 0xffa030 : 0xff3a4a),
        part(new THREE.BoxGeometry(0.105, 0.06, 0.125).translate(0, H - 0.02, 0), 0x2a2140),
      ]);
      this.geos.push(g);
      const mat = std({ emissive: new THREE.Color(right ? 0xff9020 : 0xff2a3a), emissiveIntensity: 0.25 });
      this.instances(data.posts, list, g, mat, true, (i, mesh, slot) => {
        this.postRef[i] = { mesh, slot, fall: 0, dx: 0, dz: 0 };
      });
    }
    for (let i = 0; i < data.posts.count; i++) {
      const key = Math.floor((data.posts.sample[i] ?? 0) / R.posts.binSamples);
      const l = this.bySample.get(key);
      if (l) l.push(i);
      else this.bySample.set(key, [i]);
    }
    // Grass / pebbles
    const tufts: number[] = [];
    for (let i = 0; i < data.tufts.count; i++) if ((data.tufts.tint[i] ?? 0) * 7.13 % 1 < density) tufts.push(i);
    const tg = tuftGeometry(biome);
    this.geos.push(tg);
    const a = new THREE.Color(look.tuftA);
    const b = new THREE.Color(look.tuftB);
    const c = new THREE.Color();
    this.instances(data.tufts, tufts, tg, std(), false, (i, mesh, slot) => mesh.setColorAt(slot, c.copy(a).lerp(b, data.tufts.tint[i] ?? 0)));
    // Spectators
    const people: number[] = [];
    for (let i = 0; i < data.people.count; i++) if ((data.people.tint[i] ?? 0) * 5.7 % 1 < density) people.push(i);
    for (const kind of ['coat', 'rest'] as const) {
      const g = personGeometry(kind);
      this.geos.push(g);
      const mat = std();
      this.crowdMaterial(mat);
      this.instances(data.people, people, g, mat, true, (i, mesh, slot) => {
        const t = data.people.tint[i] ?? 0;
        if (kind === 'coat') mesh.setColorAt(slot, c.setHex(R.coats[Math.floor(t * 97) % R.coats.length] ?? 0xffffff));
        else mesh.setColorAt(slot, c.setScalar(0.55 + t * 0.6));
      });
    }
    // One entry per crowd cluster, for the cheering sound.
    const z: number[] = [];
    for (const i of people) {
      const x = data.people.pos[i * 3] ?? 0;
      const zz = data.people.pos[i * 3 + 2] ?? 0;
      let near = false;
      for (let k = 0; k < z.length; k += 2) if (Math.hypot((z[k] ?? 0) - x, (z[k + 1] ?? 0) - zz) < R.people.gapM * 0.5) near = true;
      if (!near) z.push(x, zz);
    }
    this.crowdZones = Float32Array.from(z);
    parent.add(this.group);
  }

  private instances(set: PropSet, list: number[], geo: THREE.BufferGeometry, mat: THREE.Material, shadow: boolean, each: (i: number, mesh: THREE.InstancedMesh, slot: number) => void): void {
    const per = Math.round(CONFIG.trees.chunkM / CONFIG.stage.sampleM);
    const buckets = new Map<number, number[]>();
    for (const i of list) {
      const key = Math.floor((set.sample[i] ?? 0) / per);
      const l = buckets.get(key);
      if (l) l.push(i);
      else buckets.set(key, [i]);
    }
    for (const items of buckets.values()) {
      const im = new THREE.InstancedMesh(geo, mat, items.length);
      items.forEach((i, slot) => {
        _p.set(set.pos[i * 3] ?? 0, set.pos[i * 3 + 1] ?? 0, set.pos[i * 3 + 2] ?? 0);
        _q.setFromAxisAngle(UP, set.yaw[i] ?? 0);
        im.setMatrixAt(slot, _m.compose(_p, _q, _s.setScalar(set.scale[i] ?? 1)));
        each(i, im, slot);
      });
      im.computeBoundingSphere();
      im.castShadow = shadow;
      im.receiveShadow = false;
      this.group.add(im);
    }
  }

  private crowdMaterial(m: THREE.MeshStandardMaterial): void {
    m.onBeforeCompile = (sh) => {
      sh.uniforms['uTime'] = this.crowdTime;
      sh.uniforms['uCar'] = this.crowdCar;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uCar; attribute float aLimb;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec3 base = vec3(instanceMatrix[3]);
          float phase = fract(sin(dot(base.xz, vec2(12.98, 78.23))) * 43758.5) * 6.283;
          vec2 away = (modelMatrix * vec4(base, 1.0)).xz - uCar.xz;
          float near = 1.0 - smoothstep(12.0, 55.0, length(away));
          // Jump and wave more as the cars come by.
          transformed.y += abs(sin(uTime * 5.0 + phase)) * 0.16 * near;
          transformed.x += aLimb * sin(uTime * 9.0 + phase) * 0.22 * (transformed.y - 1.3) * (0.3 + near);`,
        )
        .replace(
          '#include <project_vertex>',
          `// Step back from a car that leaves the road.
          float dd = max(0.01, length(away));
          vec2 push = away / dd * max(0.0, 4.5 - dd);
          vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
          mvPosition.xz += push;
          mvPosition = modelViewMatrix * mvPosition;
          gl_Position = projectionMatrix * mvPosition;`,
        );
    };
  }

  /** A car at (x, z) near stage sample i: knock over posts it touches. Returns how many fell. */
  hit(sample: number, x: number, z: number, vx: number, vz: number): number {
    let n = 0;
    const key = Math.floor(sample / R.posts.binSamples);
    for (let k = key - 1; k <= key + 1; k++) {
      const l = this.bySample.get(k);
      if (!l) continue;
      for (const i of l) {
        const ref = this.postRef[i];
        if (!ref || ref.fall > 0) continue;
        const dx = (this.posts.pos[i * 3] ?? 0) - x;
        const dz = (this.posts.pos[i * 3 + 2] ?? 0) - z;
        if (dx * dx + dz * dz > R.posts.hitM * R.posts.hitM) continue;
        const v = Math.hypot(vx, vz) || 1;
        ref.dx = vx / v;
        ref.dz = vz / v;
        ref.fall = 0.001;
        this.falling.push(i);
        n++;
      }
    }
    return n;
  }

  /** Per render frame: time for the crowd, posts that are falling. */
  update(dt: number, car: THREE.Vector3): void {
    this.crowdTime.value += dt;
    this.crowdCar.value.copy(car);
    for (let k = this.falling.length - 1; k >= 0; k--) {
      const i = this.falling[k] ?? 0;
      const ref = this.postRef[i];
      if (!ref) continue;
      ref.fall = Math.min(1, ref.fall + dt / R.posts.fallS);
      this.pose(i, ref);
      if (ref.fall >= 1) this.falling.splice(k, 1);
    }
  }

  private pose(i: number, ref: PostRef): void {
    const t = ref.fall;
    const slide = R.posts.slideM * (1 - (1 - t) * (1 - t));
    _p.set((this.posts.pos[i * 3] ?? 0) + ref.dx * slide, (this.posts.pos[i * 3 + 1] ?? 0) + Math.sin(t * Math.PI) * R.posts.hopM * (t > 0 ? 1 : 0), (this.posts.pos[i * 3 + 2] ?? 0) + ref.dz * slide);
    _q.setFromAxisAngle(UP, this.posts.yaw[i] ?? 0);
    _axis.set(ref.dz, 0, -ref.dx);
    if (_axis.lengthSq() < 0.5) _axis.set(1, 0, 0);
    _q2.setFromAxisAngle(_axis, t * (Math.PI * 2 + Math.PI / 2 - 0.05));
    ref.mesh.setMatrixAt(ref.slot, _m.compose(_p, _q2.multiply(_q), _s.setScalar(1)));
    ref.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Distance to the nearest crowd (m). */
  crowdDistance(x: number, z: number): number {
    let best = Infinity;
    const c = this.crowdZones;
    for (let k = 0; k < c.length; k += 2) best = Math.min(best, Math.hypot((c[k] ?? 0) - x, (c[k + 1] ?? 0) - z));
    return best;
  }

  /** Restart: every post stands again. */
  reset(): void {
    this.falling.length = 0;
    this.postRef.forEach((ref, i) => {
      if (ref.fall === 0) return;
      ref.fall = 0;
      ref.dx = 0;
      ref.dz = 0;
      this.pose(i, ref);
    });
  }

  dispose(): void {
    this.group.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) o.dispose();
    });
    this.group.removeFromParent();
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}
