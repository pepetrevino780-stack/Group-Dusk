// The realistic snow look as a whole: owns its sky, light, trees and camera, dresses a stage that was built low-poly, and
// draws the picture. High quality only, on the maps in CONFIG.real.stages; physics never knows about it.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { PlantKind } from '../stage/flora';
import { TALL } from '../stage/flora';
import type { StagePhysics } from '../stage/stagePhysics';
import type { TreeSet } from '../stage/decoration';
import { makeRoadHit } from '../stage/roadIndex';
import { hIndex, terrainHeightAt } from '../stage/terrain';
import { mulberry32 } from '../core/rng';
import type { Ground } from '../types';
import { FILM, filming } from '../render/film';
import { buildBanks, buildPond, buildShade, gridNormals, roadMetres, smoothNormals, type Crown, type Pond } from './ground';
import { RealPost, type MovingCar } from './post';
import { CarSnow } from './carSnow';
import { getCarDef } from '../car/carDefs';
import type { CarVisual } from '../car/carVisual';
import { RealSky } from './sky';
import { realMaterial, realUniforms, type RealUniforms, type SnowKind } from './snow';
import { FIRS, RealWoods, type FloraU } from './trees';

const R = CONFIG.real;

/** A tree that is only there to be seen. */
export interface Fill {
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  kind: number;
}

export const roadKind = (g: Ground): SnowKind => (g === 'tarmac' ? 'cleared' : 'road');

export class RealLook {
  readonly u: RealUniforms = realUniforms();
  readonly sky: RealSky;
  readonly woods: RealWoods;
  readonly post = new RealPost();
  readonly env: THREE.Texture;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly own: Array<{ dispose(): void }> = [];
  private ponds: Pond[] = [];
  private coats: CarSnow[] = [];
  private fill: Fill[] = [];
  private mirror: THREE.WebGLRenderTarget | null = null;
  private readonly eye = new THREE.PerspectiveCamera();
  private readonly look = new THREE.Vector3();
  private readonly at = new THREE.Vector3();
  private readonly plane = new THREE.Plane();
  private readonly clip = new THREE.Vector4();
  private readonly q = new THREE.Vector4();

  /** The map it was made for. */
  readonly id: string;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, id: string, seed: number) {
    this.id = id;
    this.renderer = renderer;
    this.sky = new RealSky(seed);
    this.u.uSunW.value.copy(this.sky.sunDir);
    this.u.uSunC.value.copy(this.sky.sunColor);
    filming.on = true;
    FILM.uFilmSun.value.copy(this.sky.sunDir);
    FILM.uFilmSunC.value.copy(this.sky.sunColor);
    FILM.uFilmAir.value.setRGB(0.36, 0.42, 0.56);
    FILM.uFilmNoise.value = this.u.uNoise.value;
    this.woods = new RealWoods(renderer, this.u);
    this.env = this.sky.light(renderer);
    scene.add(this.sky.group);
    this.sky.group.traverse((o) => o.layers.enable(MIRRORED));
    this.eye.layers.set(MIRRORED);
  }

  private keep<T extends { dispose(): void }>(x: T): T {
    this.own.push(x);
    return x;
  }

  /** First of all: where the ponds are, so that no tree is drawn in the middle of one. */
  prepare(st: StagePhysics): void {
    this.ponds = [];
    for (const [s, side, drop] of R.ponds[st.data.params.def.id as keyof typeof R.ponds] ?? []) {
      const p = buildPond(st, s, side, drop);
      if (!p) continue;
      this.keep(p.geometry);
      this.ponds.push(p);
    }
  }

  /** On the ice, and out of reach of the cars (trees a car can hit are always drawn). */
  onIce(st: StagePhysics, x: number, z: number): boolean {
    const t = st.terrain;
    const e = t.edge[hIndex(t, Math.round((z - t.minZ) / t.cell), Math.round((x - t.minX) / t.cell))] ?? 0;
    return e > R.tree.edgeM && this.ponds.some((p) => p.covers(x, z));
  }

  /** New clothes for everything in the stage; geometry that is added belongs to this look. */
  dress(group: THREE.Group, st: StagePhysics): void {
    const u = this.u;
    const ice = this.keep(new THREE.MeshStandardMaterial());
    realMaterial(ice, u, 'ice');
    this.lean(group, st);
    const sides = new Set<THREE.Material>();
    group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const g = o.geometry as THREE.BufferGeometry;
      const m = o.material as THREE.Material;
      if (!m.transparent) o.renderOrder = o.name.startsWith('road') ? 2 : o.name.startsWith('terrain_') ? 3 : o.name === 'outer_land' ? 4 : o.renderOrder;
      if (o.name === 'over_snowPines') o.visible = false;
      else if (o.name.startsWith('terrain_')) {
        gridNormals(g, st.terrain);
        realMaterial(m as THREE.MeshStandardMaterial, u, 'land');
      } else if (o.name === 'outer_land') {
        smoothNormals(g, 0.5);
        realMaterial(m as THREE.MeshStandardMaterial, u, 'land');
        o.layers.enable(MIRRORED);
      } else if (o.name.startsWith('woods_')) o.layers.enable(MIRRORED);
      else if (o.name === 'open_water') {
        g.computeVertexNormals();
        o.material = ice;
      } else if (o.name === 'side_road') {
        // (a clone keeps the note but not the patch)
        const kind = (m.userData['real'] as SnowKind | undefined) ?? 'road';
        roadMetres(g);
        if (sides.has(m)) return;
        sides.add(m);
        delete m.userData['real'];
        realMaterial(m as THREE.MeshStandardMaterial, u, kind);
      } else if (m instanceof THREE.MeshStandardMaterial && !m.transparent && !m.userData['real']) realMaterial(m, u, m.emissiveMap ? 'sign' : 'thing');
    });
    const snow = this.keep(new THREE.MeshStandardMaterial());
    realMaterial(snow, u, 'land');
    for (const g of buildBanks(st)) {
      const m = new THREE.Mesh(this.keep(g), snow);
      m.receiveShadow = true;
      m.renderOrder = 1;
      m.name = 'snow_bank';
      group.add(m);
    }
    for (const p of this.ponds) {
      const m = new THREE.Mesh(p.geometry, ice);
      m.receiveShadow = true;
      m.name = 'pond';
      group.add(m);
    }
    this.shade(st);
  }

  /** Real firs where low-poly ones lean in over the road. */
  private lean(group: THREE.Group, st: StagePhysics): void {
    const g = this.woods.near.get('snowPineTall');
    const at = st.scenery.overs.filter((o) => o.kind === 'snowPines');
    if (!g || !at.length) return;
    const still: FloraU = { uEye: { value: new THREE.Vector3() }, uTime: { value: 0 }, uWind: { value: 0 } };
    const im = this.keep(new THREE.InstancedMesh(g, this.keep(this.woods.nearMaterial(still, 1e6)), at.length * 4));
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    let k = 0;
    for (const o of at) for (const side of [0, 1] as const) for (const z of [-4, 3]) {
      const s = side ? 1 : -1;
      const x = s * (o.half + 2);
      const [c, n] = [Math.cos(o.yaw), Math.sin(o.yaw)];
      const size = 1.06 + 0.05 * z;
      im.setMatrixAt(k, m.compose(new THREE.Vector3(o.x + x * c + z * n, o.y + (o.feet[side] ?? 0) - 0.6, o.z - x * n + z * c), q.setFromEuler(e.set(0, o.yaw, s * 0.3, 'YXZ')), new THREE.Vector3(size, size, size)));
      im.setColorAt(k++, new THREE.Color(1, 1, 1));
    }
    im.computeBoundingSphere();
    im.castShadow = im.receiveShadow = true;
    im.name = 'leaning_firs';
    group.add(im);
  }

  /** Snow on a car of this scene. */
  coat(car: CarVisual): void {
    const d = getCarDef(car.carId).cfg.dims;
    this.coats.push(new CarSnow(car.root, { ...car.built.materials }, { hx: d.hx, hy: d.hy }, this.env));
  }

  /** More trees between the trees: a wood, not a park. Drawn only, and only where no car can go. */
  thicket(st: StagePhysics, kinds: readonly PlantKind[], trees: ReadonlyArray<readonly [Pick<TreeSet, 'pos' | 'scale' | 'kind'>, number]>): Fill[] {
    const T = R.tree;
    const t = st.terrain;
    const rand = mulberry32(st.data.params.def.seed ^ 0x3157);
    const hit = makeRoadHit();
    const out: Fill[] = [];
    for (const [S, i] of trees) {
      if (!FIRS[kinds[S.kind[i] ?? 0] as PlantKind]) continue;
      for (let k = 0; k < T.more; k++) {
        const a = rand() * Math.PI * 2;
        const d = T.withinM[0] + rand() * (T.withinM[1] - T.withinM[0]);
        const [x, z] = [(S.pos[i * 3] ?? 0) + Math.cos(a) * d, (S.pos[i * 3 + 2] ?? 0) + Math.sin(a) * d];
        const [c, r] = [Math.round((x - t.minX) / t.cell), Math.round((z - t.minZ) / t.cell)];
        const [size, yaw, pick] = [0.55 + 0.75 * rand(), rand() * 6.3, rand()];
        const inside = c > 0 && r > 0 && c < t.ncols && r < t.nrows;
        // Beyond the fine ground the height of the tree itself will do
        if (inside && ((t.edge[hIndex(t, r, c)] ?? 0) < T.edgeM || (t.wet[hIndex(t, r, c)] ?? 0) > 0.2)) continue;
        if (inside && st.index.nearest(x, z, T.edgeM + 14, hit) && hit.dist - hit.width / 2 < T.edgeM) continue;
        if (this.ponds.some((p) => p.covers(x, z))) continue;
        if (st.scenery.marks.some((m) => Math.hypot(m.x - x, m.z - z) < m.r + 3)) continue;
        const y = inside ? terrainHeightAt(t, x, z) : (S.pos[i * 3 + 1] ?? 0) - 0.3;
        if (Math.abs(y - (S.pos[i * 3 + 1] ?? 0)) > 6) continue;
        const kind = pick < 0.5 ? (S.kind[i] ?? 0) : Math.max(0, kinds.findIndex((q) => q === (pick < 0.75 ? 'snowPineTall' : 'snowPine')));
        out.push({ x, y, z, yaw, scale: size, kind });
      }
    }
    this.fill = out;
    return out;
  }

  private shade(st: StagePhysics): void {
    const crowns: Crown[] = [];
    for (const e of this.fill) {
      const f = FIRS[TALL[st.data.params.def.biome][e.kind] as PlantKind];
      if (f) crowns.push([e.x, e.z, f.r * e.scale, f.h * e.scale]);
    }
    const kinds = TALL[st.data.params.def.biome];
    for (const T of [st.trees, st.farPlants]) for (let i = 0; i < T.count; i++) {
      const f = FIRS[kinds[T.kind[i] ?? 0] as PlantKind];
      const s = T.scale[i] ?? 1;
      if (f && !this.onIce(st, T.pos[i * 3] ?? 0, T.pos[i * 3 + 2] ?? 0)) crowns.push([T.pos[i * 3] ?? 0, T.pos[i * 3 + 2] ?? 0, f.r * s, f.h * s]);
    }
    const map = buildShade(st.terrain, crowns, this.sky.sunDir);
    const t = this.keep(new THREE.DataTexture(map.data, map.size, map.size, THREE.RGFormat));
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    this.u.uShade.value = t;
    this.u.uShadeAt.value.set(map.minX, map.minZ, 1 / map.spanM);
  }

  /** The nearest pond in view is a mirror: sky, mountains and woods, seen from below. */
  private reflect(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    const u = this.u;
    u.uMirrorY.value = -9999;
    const p0 = this.at.setFromMatrixPosition(camera.matrixWorld);
    camera.getWorldDirection(this.look);
    let best: Pond | null = null;
    let near = Infinity;
    for (const p of this.ponds) {
      const d = Math.hypot(p.x - p0.x, p.z - p0.z);
      const ahead = ((p.x - p0.x) * this.look.x + (p.z - p0.z) * this.look.z) / (d || 1);
      if (d - p.r > R.mirror.reachM || d >= near || (d > p.r && ahead < 0.1) || p0.y < p.y) continue;
      near = d;
      best = p;
    }
    if (!best) return;
    const y = best.y;
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const [w, h] = [Math.max(8, Math.round(size.x * R.mirror.scale)), Math.max(8, Math.round(size.y * R.mirror.scale))];
    if (!this.mirror || this.mirror.width !== w || this.mirror.height !== h) {
      this.mirror?.dispose();
      this.mirror = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
    }
    // The camera below the ice, looking up
    const e = this.eye;
    e.fov = camera.fov;
    e.aspect = camera.aspect;
    e.near = camera.near;
    e.far = camera.far;
    e.position.set(p0.x, 2 * y - p0.y, p0.z);
    e.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    e.up.y = -e.up.y;
    this.look.set(p0.x + this.look.x, 2 * y - (p0.y + this.look.y), p0.z + this.look.z);
    e.lookAt(this.look);
    e.updateMatrixWorld();
    e.projectionMatrix.copy(camera.projectionMatrix);
    // Nothing from below the ice (oblique near plane)
    this.plane.setComponents(0, 1, 0, -y + 0.05).applyMatrix4(e.matrixWorldInverse);
    this.clip.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant);
    const m = e.projectionMatrix.elements;
    this.q.set((Math.sign(this.clip.x) + (m[8] ?? 0)) / (m[0] ?? 1), (Math.sign(this.clip.y) + (m[9] ?? 0)) / (m[5] ?? 1), -1, (1 + (m[10] ?? 0)) / (m[14] ?? 1));
    this.clip.multiplyScalar(2 / this.clip.dot(this.q));
    [m[2], m[6], m[10], m[14]] = [this.clip.x, this.clip.y, this.clip.z + 1, this.clip.w];
    e.projectionMatrixInverse.copy(e.projectionMatrix).invert();
    const auto = this.renderer.shadowMap.autoUpdate;
    this.renderer.shadowMap.autoUpdate = false;
    u.uMirror.value = null;
    this.sky.group.position.copy(e.position);
    this.sky.group.updateMatrixWorld(true);
    this.renderer.setRenderTarget(this.mirror);
    this.renderer.clear();
    this.renderer.render(scene, e);
    this.renderer.shadowMap.autoUpdate = auto;
    this.sky.group.position.copy(p0);
    this.sky.group.updateMatrixWorld(true);
    u.uMirror.value = this.mirror.texture;
    u.uMirrorY.value = y;
    u.uMirrorVP.value.multiplyMatrices(e.projectionMatrix, e.matrixWorldInverse);
  }

  /** One picture. `sunOn`: 0 in a tunnel; `rush`: 0..1. */
  draw(scene: THREE.Scene, camera: THREE.PerspectiveCamera, cars: readonly MovingCar[], dt: number, rush: number, sunOn: number): void {
    FILM.uFilm.value = 1;
    this.sky.update(dt, camera.position);
    if (this.coats.some((c) => c.gone)) this.coats = this.coats.filter((c) => !c.gone);
    for (const c of this.coats) c.update();
    this.u.uMirrorY.value = -9999;
    if (this.ponds.length && !this.post.lite) this.reflect(scene, camera);
    this.post.cars(cars);
    this.post.render(this.renderer, scene, camera, this.sky.sunDir, sunOn, dt, rush);
    FILM.uFilm.value = 0;
  }

  /** What belonged to the last stage. */
  undress(): void {
    for (const o of this.own) o.dispose();
    this.own.length = 0;
    this.ponds = [];
    this.u.uShade.value = null;
  }

  dispose(): void {
    filming.on = false;
    this.undress();
    this.mirror?.dispose();
    this.sky.dispose();
    this.woods.dispose();
    this.post.dispose();
  }
}

/** Layer of what the ice mirrors. */
export const MIRRORED = 3;
