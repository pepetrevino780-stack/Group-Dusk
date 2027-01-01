// Draws thousands of plants with few draw calls. Close to the camera every kind has one instanced mesh with full
// models, refilled as the camera moves; further out simple shapes take over, tree by tree in the shader, so
// nothing pops. The wind moves them all in the vertex shader.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { Biome } from '../types';
import { treeVisible } from './decoration';
import { LOW, SHINES, TALL, type PlantKind } from './flora';
import { FAR_OF, farModel, plantModel, type FarShape } from './plantModels';
import type { StagePhysics } from './stagePhysics';
import { plantKind, type RealLook } from '../real/look';
import { smoothNormals } from '../real/ground';
import { realMaterial, type Surface } from '../real/surface';

const F = CONFIG.flora;

interface Uniforms {
  uEye: { value: THREE.Vector3 };
  uTime: { value: number };
  uWind: { value: number };
}

/** Standard material + wind + a distance band: drawn from `near` to `far` metres from the camera. */
function plantMaterial(u: Uniforms, near: number, far: number, fade: number, sway: number, shine = 0): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: shine ? 0.4 : 0.95, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms['uEye'] = u.uEye;
    s.uniforms['uTime'] = u.uTime;
    s.uniforms['uWind'] = u.uWind;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uEye; uniform float uTime; uniform float uWind;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 root = instanceMatrix[3].xyz;
        float away = distance(root.xz, uEye.xz);
        float shown = ${near > 0 ? `step(${near.toFixed(1)}, away)` : '1.0'} * ${fade > 0 ? `(1.0 - smoothstep(${(far - fade).toFixed(1)}, ${far.toFixed(1)}, away))` : far < Infinity ? `(1.0 - step(${far.toFixed(1)}, away))` : '1.0'};
        transformed *= shown;
        ${sway > 0 ? `float bend = ${sway.toFixed(4)} * uWind * transformed.y * transformed.y;
        float gust = uTime * 1.3 + dot(root.xz, vec2(0.071, 0.053));
        transformed.x += bend * (sin(gust) + 0.4 * sin(gust * 2.7 + transformed.x));
        transformed.z += bend * 0.7 * cos(gust * 0.8);` : ''}`,
      );
    // Bright colours of a shining plant give light of their own
    if (shine > 0) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n  { float hot = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)); totalEmissiveRadiance += diffuseColor.rgb * smoothstep(0.16, 0.6, hot) * ${shine.toFixed(2)}; }`);
  };
  m.customProgramCacheKey = () => `plant${near}_${far}_${fade}_${sway}_${shine}`;
  return m;
}

interface Cell {
  x: number;
  z: number;
  list: number[];
}

/** All plants of one layer (tall or low), in one list. */
interface Layer {
  pos: Float32Array;
  scale: Float32Array;
  yaw: Float32Array;
  kind: Uint8Array;
  tint: Float32Array;
  cells: Map<string, Cell>;
  meshes: THREE.InstancedMesh[];
  reach: number;
}

const CELL = 32;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const _up = new THREE.Vector3(0, 1, 0);

export class FloraVisual {
  readonly group = new THREE.Group();
  private readonly own: Array<{ dispose(): void }> = [];
  private readonly u: Uniforms = { uEye: { value: new THREE.Vector3(1e9, 0, 0) }, uTime: { value: 0 }, uWind: { value: 1 } };
  private readonly layers: Layer[] = [];
  private readonly biome: Biome;
  private readonly last = new THREE.Vector3(1e9, 0, 0);
  private lastYaw = 9;
  private readonly look = new THREE.Vector3();

  private readonly real: RealLook | null;

  constructor(parent: THREE.Object3D, st: StagePhysics, density: number, shadows: boolean, look: RealLook | null = null) {
    this.real = look;
    this.group.name = 'flora';
    this.biome = st.data.params.def.biome;
    const high = density > 0.6;
    const near = look ? CONFIG.real.tree.nearM : high ? F.nearM : F.nearM * 0.62;
    const low = high ? F.lowM : F.lowM * 0.55;
    const T = st.trees;
    const W = st.farPlants;
    const pick: Array<[number, 0 | 1]> = [];
    const dry = (S: { pos: Float32Array }, i: number): boolean => !look?.onIce(st, S.pos[i * 3] ?? 0, S.pos[i * 3 + 2] ?? 0);
    for (let i = 0; i < T.count; i++) if (treeVisible(T, i, density) && dry(T, i)) pick.push([i, 0]);
    for (let i = 0; i < W.count; i++) if ((W.keep[i] ?? 0) < density && dry(W, i)) pick.push([i, 1]);
    const extra = look ? look.thicket(st, TALL[this.biome], pick.map(([i, w]) => [w ? W : T, i] as const)) : [];
    const tall = this.layer(pick.length + extra.length, near + F.hystM);
    extra.forEach((e, j) => {
      const k = pick.length + j;
      tall.pos.set([e.x, e.y, e.z], k * 3);
      tall.scale[k] = e.scale;
      tall.yaw[k] = e.yaw;
      tall.kind[k] = e.kind;
      tall.tint[k] = (e.yaw * 13.7) % 1;
    });
    pick.forEach(([i, w], k) => {
      const S = w ? W : T;
      tall.pos.set([S.pos[i * 3] ?? 0, S.pos[i * 3 + 1] ?? 0, S.pos[i * 3 + 2] ?? 0], k * 3);
      tall.scale[k] = S.scale[i] ?? 1;
      tall.yaw[k] = S.yaw[i] ?? 0;
      tall.kind[k] = S.kind[i] ?? 0;
      tall.tint[k] = ((S.keep[i] ?? 0) * 13.7) % 1;
    });
    this.fill(tall, TALL[this.biome], plantMaterial(this.u, 0, near, 0, F.sway), shadows, () => plantMaterial(this.u, 0, near, 0, 0, 0.9));
    this.far(tall, plantMaterial(this.u, near, Infinity, 0, 0), high ? 1 : 0.62, () => plantMaterial(this.u, near, Infinity, 0, 0, 0.8));
    if (look) {
      const all: Array<{ kind: PlantKind; x: number; y: number; z: number; scale: number }> = [];
      for (let i = 0; i < tall.scale.length; i++) {
        const kind = TALL[this.biome][tall.kind[i] ?? 0];
        if (look.woods.has(kind)) all.push({ kind, x: tall.pos[i * 3] ?? 0, y: tall.pos[i * 3 + 1] ?? 0, z: tall.pos[i * 3 + 2] ?? 0, scale: tall.scale[i] ?? 1 });
      }
      const sh = look.woods.shadows(all, look.sky.sunDir);
      this.own.push(...sh.own);
      this.group.add(sh.group);
    }
    const L = st.lowPlants;
    const keep: number[] = [];
    for (let i = 0; i < L.count; i++) if ((L.keep[i] ?? 0) < (high ? 1 : 0.42) && dry(L, i)) keep.push(i);
    const lowL = this.layer(keep.length, low);
    keep.forEach((i, k) => {
      lowL.pos.set([L.pos[i * 3] ?? 0, L.pos[i * 3 + 1] ?? 0, L.pos[i * 3 + 2] ?? 0], k * 3);
      lowL.scale[k] = L.scale[i] ?? 1;
      lowL.yaw[k] = L.yaw[i] ?? 0;
      lowL.kind[k] = L.kind[i] ?? 0;
      lowL.tint[k] = L.tint[i] ?? 0;
    });
    this.fill(lowL, LOW[this.biome], plantMaterial(this.u, 0, low, 18, F.sway * 5), false, () => plantMaterial(this.u, 0, low, 18, 0, 0.9));
    parent.add(this.group);
  }

  private layer(n: number, reach: number): Layer {
    const l: Layer = { pos: new Float32Array(n * 3), scale: new Float32Array(n), yaw: new Float32Array(n), kind: new Uint8Array(n), tint: new Float32Array(n), cells: new Map(), meshes: [], reach };
    this.layers.push(l);
    return l;
  }

  private fill(l: Layer, kinds: readonly PlantKind[], mat: THREE.Material, shadows: boolean, shiny: () => THREE.Material): void {
    this.own.push(mat);
    let glow: THREE.Material | null = null;
    const shine = (): THREE.Material => {
      if (!glow) this.own.push((glow = shiny()));
      return glow;
    };
    for (let i = 0; i < l.scale.length; i++) {
      const x = Math.floor((l.pos[i * 3] ?? 0) / CELL);
      const z = Math.floor((l.pos[i * 3 + 2] ?? 0) / CELL);
      const key = `${x}:${z}`;
      let c = l.cells.get(key);
      if (!c) l.cells.set(key, (c = { x: (x + 0.5) * CELL, z: (z + 0.5) * CELL, list: [] }));
      c.list.push(i);
    }
    // How many of a kind can stand within reach of one point
    const most = kinds.map(() => 0);
    const span = Math.ceil((l.reach + CELL) / CELL);
    for (const c of l.cells.values()) {
      const n = kinds.map(() => 0);
      const cx = Math.floor(c.x / CELL);
      const cz = Math.floor(c.z / CELL);
      for (let a = -span; a <= span; a++) for (let b = -span; b <= span; b++) {
        if (Math.hypot(Math.max(0, Math.abs(a) - 1), Math.max(0, Math.abs(b) - 1)) * CELL > l.reach) continue;
        for (const i of l.cells.get(`${cx + a}:${cz + b}`)?.list ?? []) n[l.kind[i] ?? 0] = (n[l.kind[i] ?? 0] ?? 0) + 1;
      }
      n.forEach((v, k) => (most[k] = Math.max(most[k] ?? 0, v)));
    }
    const real = this.real;
    let leaves: THREE.Material | null = null;
    const made = new Map<Surface, THREE.Material>();
    kinds.forEach((k, i) => {
      const own = real?.woods.near.get(k);
      const g = own ? own.clone() : plantModel(k);
      let m = SHINES.has(k) ? shine() : mat;
      if (real && own) {
        if (!leaves) this.own.push((leaves = real.woods.nearMaterial(this.u, l.reach - (kinds === LOW[this.biome] ? 0 : F.hystM), kinds === LOW[this.biome] ? 0.02 : undefined)));
        m = leaves;
      } else if (real) {
        // One material per kind of surface, whatever the plant
        const kind = plantKind(k);
        smoothNormals(g);
        const have = SHINES.has(k) ? undefined : made.get(kind);
        if (have) m = have;
        else {
          const low = kinds === LOW[this.biome];
          const round = plantMaterial(this.u, 0, l.reach, low ? 18 : 0, kind === 'thing' && !SHINES.has(k) ? (low ? F.sway * 5 : F.sway) : 0, SHINES.has(k) ? 0.9 : 0);
          round.flatShading = false;
          m = round;
          realMaterial(round, real.u, kind);
          this.own.push(m);
          if (!SHINES.has(k)) made.set(kind, m);
        }
      }
      const im = new THREE.InstancedMesh(g, m, Math.max(1, most[i] ?? 0));
      im.count = 0;
      im.frustumCulled = false; // refilled with what is in view
      im.castShadow = shadows && !(real && own); // (the firs of that look have cheaper ones)
      im.receiveShadow = real !== null;
      im.name = `plants_${k}`;
      im.setColorAt(0, _c.setHex(0xffffff));
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.instanceColor?.setUsage(THREE.DynamicDrawUsage);
      this.own.push(g, im);
      l.meshes.push(im);
      this.group.add(im);
    });
  }

  /** Slight differences between plants of a kind: lighter, darker, warmer. */
  private tint(t: number): THREE.Color {
    const k = 0.84 + 0.3 * t;
    const warm = ((t * 7.3) % 1) - 0.5;
    return this.biome === 'snow' ? _c.setRGB(k, k, k + 0.02) : _c.setRGB(k * (1 + warm * 0.24), k, k * (1 - warm * 0.16));
  }

  private far(l: Layer, mat: THREE.Material, share: number, shiny: () => THREE.Material): void {
    this.own.push(mat);
    let glow: THREE.Material | null = null;
    const kinds = TALL[this.biome];
    const shapes = new Map<FarShape, THREE.BufferGeometry>();
    const buckets = new Map<string, number[]>();
    for (let i = 0; i < l.scale.length; i++) {
      const spec = FAR_OF[kinds[l.kind[i] ?? 0] ?? 'pine'];
      if (!spec || ((l.tint[i] ?? 0) * 5.3) % 1 > share) continue;
      const photo = this.real?.woods.has(kinds[l.kind[i] ?? 0]) === true;
      const square = this.real && !photo ? F.chunkM * 2.5 : F.chunkM;
      const key = `${photo ? 'photo' : spec[0]}|${Math.floor((l.pos[i * 3] ?? 0) / square)}|${Math.floor((l.pos[i * 3 + 2] ?? 0) / square)}`;
      const b = buckets.get(key);
      if (b) b.push(i);
      else buckets.set(key, [i]);
    }
    let photos: THREE.Material | null = null;
    for (const [key, list] of buckets) {
      const real = this.real;
      if (real && key.startsWith('photo|')) {
        // Every tree of a square in one go, whatever its kind
        if (!photos) this.own.push((photos = real.woods.farMaterial(this.u, CONFIG.real.tree.nearM)));
        const g = real.woods.quad.clone();
        const which = new Float32Array(list.length);
        const im = new THREE.InstancedMesh(g, photos, list.length);
        list.forEach((i, j) => {
          const k = kinds[l.kind[i] ?? 0] ?? 'snowPine';
          const [hw, h] = real.woods.farSize(k);
          const s = l.scale[i] ?? 1;
          which[j] = real.woods.which(k);
          _p.set(l.pos[i * 3] ?? 0, l.pos[i * 3 + 1] ?? 0, l.pos[i * 3 + 2] ?? 0);
          im.setMatrixAt(j, _m.compose(_p, _q.identity(), _s.set(hw * s, h * s, hw * s)));
          im.setColorAt(j, this.tint(l.tint[i] ?? 0));
        });
        g.setAttribute('aWhich', new THREE.InstancedBufferAttribute(which, 1));
        im.computeBoundingSphere();
        im.name = `woods_${key}`;
        this.own.push(im, im.geometry);
        this.group.add(im);
        continue;
      }
      const shape = key.split('|')[0] as FarShape;
      let g = shapes.get(shape);
      if (!g) {
        shapes.set(shape, (g = farModel(shape)));
        this.own.push(g);
      }
      const lit = shape === 'glowSpike' || shape === 'shroom';
      if (lit && !glow) this.own.push((glow = shiny()));
      const im = new THREE.InstancedMesh(g, lit && glow ? glow : mat, list.length);
      list.forEach((i, j) => {
        const spec = FAR_OF[kinds[l.kind[i] ?? 0] ?? 'pine'];
        if (!spec) return;
        const s = l.scale[i] ?? 1;
        _p.set(l.pos[i * 3] ?? 0, l.pos[i * 3 + 1] ?? 0, l.pos[i * 3 + 2] ?? 0);
        im.setMatrixAt(j, _m.compose(_p, _q.setFromAxisAngle(_up, l.yaw[i] ?? 0), _s.set(spec[2] * s, spec[1] * s, spec[2] * s)));
        im.setColorAt(j, this.tint(l.tint[i] ?? 0).multiply(new THREE.Color(spec[3])));
      });
      im.computeBoundingSphere();
      im.castShadow = false;
      im.receiveShadow = false;
      im.name = `woods_${key}`;
      this.own.push(im);
      this.group.add(im);
    }
  }

  setWind(k: number): void {
    this.u.uWind.value = k;
  }

  update(dt: number, camera: THREE.Camera): void {
    this.u.uTime.value += dt;
    const eye = this.u.uEye.value.setFromMatrixPosition(camera.matrixWorld);
    camera.getWorldDirection(this.look);
    const yaw = Math.atan2(this.look.z, this.look.x);
    const turned = Math.abs(((yaw - this.lastYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (Math.hypot(eye.x - this.last.x, eye.z - this.last.z) < F.hystM * 0.8 && turned < 0.16) return;
    this.last.copy(eye);
    this.lastYaw = yaw;
    const flat = Math.hypot(this.look.x, this.look.z) || 1;
    // Looking steeply down or up: all round
    const all = flat < 0.55;
    const [dx, dz] = [this.look.x / flat, this.look.z / flat];
    for (const l of this.layers) {
      const n = l.meshes.map(() => 0);
      for (const c of l.cells.values()) {
        const ex = c.x - eye.x;
        const ez = c.z - eye.z;
        const d = Math.hypot(ex, ez);
        if (d > l.reach + CELL * 0.71) continue;
        // Behind the camera only what is near enough to throw a shadow into the picture
        if (!all && d > 58 && (ex * dx + ez * dz) / d < 0.36) continue;
        for (const i of c.list) {
          const k = l.kind[i] ?? 0;
          const im = l.meshes[k];
          const j = n[k] ?? 0;
          if (!im || j >= im.instanceMatrix.count) continue;
          const s = l.scale[i] ?? 1;
          _p.set(l.pos[i * 3] ?? 0, l.pos[i * 3 + 1] ?? 0, l.pos[i * 3 + 2] ?? 0);
          im.setMatrixAt(j, _m.compose(_p, _q.setFromAxisAngle(_up, l.yaw[i] ?? 0), _s.set(s, s, s)));
          im.setColorAt(j, this.tint(l.tint[i] ?? 0));
          n[k] = j + 1;
        }
      }
      l.meshes.forEach((im, k) => {
        im.count = n[k] ?? 0;
        im.visible = im.count > 0;
        im.instanceMatrix.clearUpdateRanges();
        im.instanceMatrix.addUpdateRange(0, im.count * 16);
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) {
          im.instanceColor.clearUpdateRanges();
          im.instanceColor.addUpdateRange(0, im.count * 3);
          im.instanceColor.needsUpdate = true;
        }
      });
    }
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const o of this.own) o.dispose();
  }
}
