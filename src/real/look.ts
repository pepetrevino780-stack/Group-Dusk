// The realistic look as a whole, the same for every map: owns its air, sky, light, trees and camera, dresses a stage that was
// built low-poly, and draws the picture. What differs from land to land stands in CONFIG.real.lands; what differs from map
// to map comes from the map's own palette, weather and night. High quality only; physics never knows about it.
import * as THREE from 'three';
import { CONFIG } from '../config';
import { LOW, TALL, type PlantKind } from '../stage/flora';
import { skylineOf } from '../stage/scenery';
import type { StagePhysics } from '../stage/stagePhysics';
import type { TreeSet } from '../stage/decoration';
import { makeRoadHit } from '../stage/roadIndex';
import { hIndex, terrainHeightAt } from '../stage/terrain';
import { mulberry32 } from '../core/rng';
import type { StageParams } from '../stage/stages';
import type { Biome, Ground } from '../types';
import { FILM, filming } from '../render/film';
import { airOf, airUniforms, landOf, type Air, type Land } from './air';
import { buildEdge, edgeTexture } from './edge';
import { buildBanks, buildPond, buildShade, gridNormals, roadMetres, smoothNormals, type Crown, type Pond } from './ground';
import { RealPost, type MovingCar } from './post';
import { Caked } from './caked';
import { buildLamps, lampTexture } from './lamps';
import { getCarDef } from '../car/carDefs';
import type { CarVisual } from '../car/carVisual';
import { RealSky } from './sky';
import { realMaterial, realUniforms, type RealUniforms, type Surface, type Track } from './surface';
import { RealWoods, type FloraU } from './trees';
import { realWater } from './water';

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

/** Snow and ice on the road look the same in every land; in the snow so does everything else but asphalt. */
export const roadKind = (b: Biome, g: Ground): Surface => (b === 'snow' ? (g === 'tarmac' ? 'cleared' : 'road') : g === 'snow' || g === 'ice' ? 'road' : g === 'tarmac' ? 'tar' : 'track');

/** Low plants and stones that are not leaves. */
const STONES: ReadonlySet<PlantKind> = new Set<PlantKind>(['stone', 'mossStone', 'crag', 'sandstone', 'slab', 'mesaRock', 'spire', 'stalagmite', 'caveRock', 'caveStone', 'cliffRock', 'shellStone', 'obsidian', 'basalt', 'blackStone', 'termite', 'kopje', 'redStone', 'saguaro', 'saguaroTall', 'cactusRound', 'pear']);
export const plantKind = (k: PlantKind): Surface => (k === 'snowStone' || k === 'snowCrag' ? 'rock' : k === 'drift' ? 'land' : STONES.has(k) ? 'stone' : 'thing');

export class RealLook {
  readonly u: RealUniforms;
  readonly sky: RealSky;
  readonly air: Air;
  readonly woods: RealWoods;
  readonly post: RealPost;
  /** The map's light from all sides; there after `prepare`. */
  env: THREE.Texture | null = null;
  /** The map it was made for. */
  readonly id: string;
  private readonly params: StageParams;
  readonly land: Land;
  private readonly snowy: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly own: Array<{ dispose(): void }> = [];
  private ponds: Pond[] = [];
  private coats: Caked[] = [];
  private fill: Fill[] = [];
  private mirror: THREE.WebGLRenderTarget | null = null;
  private readonly eye = new THREE.PerspectiveCamera();
  private readonly look = new THREE.Vector3();
  private readonly at = new THREE.Vector3();
  private readonly plane = new THREE.Plane();
  private readonly clip = new THREE.Vector4();
  private readonly q = new THREE.Vector4();

  /** `post`: the camera of the look the last map had; it is the same for all of them. */
  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, p: StageParams, post = new RealPost()) {
    this.post = post;
    this.id = p.def.id;
    this.params = p;
    this.renderer = renderer;
    this.scene = scene;
    this.land = landOf(p.def.biome);
    this.snowy = p.def.biome === 'snow';
    this.air = airOf(p);
    this.sky = new RealSky(this.land, this.air);
    this.u = realUniforms(this.land, this.air, this.sky.sunDir);
    this.woods = new RealWoods(renderer, this.u, TALL[p.def.biome], LOW[p.def.biome]);
    this.post.exposure = this.air.exposure;
    filming.on = true;
    this.eye.layers.set(MIRRORED);
  }

  private keep<T extends { dispose(): void }>(x: T): T {
    this.own.push(x);
    return x;
  }

  /** Where the sun stands (radians): ahead of the race and to one side, over the water where there is some. */
  private sunAt(st: StagePhysics): number {
    const d = st.data;
    const i = Math.min(d.count - 1, Math.round(d.count * 0.3)) * 3;
    const chord = [(d.pos[i] ?? 0) - (d.pos[0] ?? 0), (d.pos[i + 2] ?? 0) - (d.pos[2] ?? 0)] as const;
    const l = Math.hypot(...chord) || 1;
    // (right of the road = (-z, x) of the way it goes)
    let x = (d.right[2] ?? 1) + (chord[0] / l) * 1.4;
    let z = -(d.right[0] ?? 0) + (chord[1] / l) * 1.4;
    const a = (this.land.sun.sideDeg * Math.PI) / 180;
    [x, z] = [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)];
    const sea = st.scenery.sea;
    if (sea?.dir !== undefined) [x, z] = [x + sea.dx * 1.6, z + sea.dz * 1.6];
    return Math.atan2(z, x);
  }

  /** `light`: 1 outside .. 0 deep in a tunnel; `flash`: lightning. */
  lighten(light: number, flash: number): void {
    const open = 0.45 + 0.55 * light;
    this.scene.environmentIntensity = this.sky.power * open;
    this.sky.flash = flash * 0.5;
    this.u.uAmbK.value.set(open, flash / Math.PI, light, Math.min(2, this.sky.power) * open);
  }

  /** Your headlights: how dark it is, and where they stand and look. */
  headlights(power: number, x: number, y: number, z: number, to: { x: number; y: number; z: number }): void {
    this.u.uHead.value.set(x, y, z, power * 24 * R.headlight);
    this.u.uHeadTo.value.set(to.x - x, to.y - y, to.z - z).normalize();
  }

  /** Does this map ever get dark enough for headlights on other cars? (More lights, dearer paint.) */
  get dark(): boolean {
    return this.air.night > 0.25 || this.air.moon || this.air.cover > 0.8 || this.params.def.biome === 'tunnel';
  }

  /** First of all: sun, sky and light, and where the ponds are, so that no tree is drawn in the middle of one. */
  prepare(st: StagePhysics): void {
    const sea = st.scenery.sea;
    this.sky.build(this.sunAt(st), this.params.def.seed, {
      kind: skylineOf(this.id, this.params.def.biome), sea: sea?.dir !== undefined ? Math.atan2(sea.dz, sea.dx) : null, island: sea?.round === true, peakAt: ((st.scenery.scene.peakAt ?? 0) * Math.PI) / 180, high: this.land.hills.high,
    });
    this.env = this.sky.light(this.renderer);
    this.sky.terms(this.u.uAmb.value, (R.hemi * 0.9) / Math.PI);
    this.lighten(1, 0);
    this.scene.add(this.sky.group);
    this.sky.group.traverse((o) => o.layers.enable(MIRRORED));
    FILM.uFilmSun.value.copy(this.sky.sunDir);
    FILM.uFilmSunC.value.copy(this.air.sun);
    FILM.uFilmAir.value.copy(this.sky.around).multiplyScalar(1.35);
    FILM.uFilmNoise.value = this.u.uNoise.value;
    this.ponds = [];
    for (const [s, side, drop] of R.ponds[this.id] ?? []) {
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
    const pave = R.paving[this.id];
    const rainy = this.params.weather === 'rain' || this.params.weather === 'storm';
    const ground: Surface = this.snowy ? 'land' : pave ? (rainy && !st.scenery.scene.cave ? 'pavedWet' : 'paved') : 'soil';
    if (!this.snowy) this.edges(st);
    const air = airUniforms(this.air);
    const lamp = u.uLampK.value.y;
    const sides = new Set<THREE.Material>();
    group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const g = o.geometry as THREE.BufferGeometry;
      const m = o.material as THREE.Material;
      if (!m.transparent) o.renderOrder = o.name.startsWith('road') ? 2 : o.name.startsWith('terrain_') ? 3 : o.name === 'outer_land' ? 4 : o.renderOrder;
      if (o.name === 'over_snowPines') o.visible = false;
      else if (o.name.startsWith('terrain_')) {
        gridNormals(g, st.terrain);
        realMaterial(m as THREE.MeshStandardMaterial, u, ground);
      } else if (o.name === 'outer_land') {
        smoothNormals(g, 0.5, !this.snowy);
        realMaterial(m as THREE.MeshStandardMaterial, u, this.snowy ? 'land' : 'soil');
        o.layers.enable(MIRRORED);
      } else if (o.name === 'cave_roof') {
        smoothNormals(g, 0.5, true);
        realMaterial(m as THREE.MeshStandardMaterial, u, m.userData['surface'] === 'lining' ? 'lining' : 'soil');
      } else if (o.name.startsWith('woods_')) o.layers.enable(MIRRORED);
      else if (o.name === 'open_water' && this.snowy && m instanceof THREE.ShaderMaterial && (m.uniforms['uHot']?.value ?? 0) === 0) {
        g.computeVertexNormals();
        o.material = ice;
      } else if (m instanceof THREE.ShaderMaterial && m.uniforms['uHot'] && m.uniforms['uFlow']) realWater(m, u, air, 0.6 + lamp * 0.6);
      else if (o.name === 'side_road') {
        // (a clone keeps the note but not the patch)
        const kind = (m.userData['real'] as Surface | undefined) ?? roadKind(this.params.def.biome, 'gravel');
        roadMetres(g);
        if (sides.has(m)) return;
        sides.add(m);
        delete m.userData['real'];
        realMaterial(m as THREE.MeshStandardMaterial, u, kind, m.userData['track'] as Track | undefined);
      } else if (m instanceof THREE.MeshStandardMaterial && !m.transparent && !m.userData['real']) realMaterial(m, u, (m.userData['surface'] as Surface | undefined) ?? (m.emissiveMap ? 'sign' : 'thing'));
      else if (m instanceof THREE.MeshBasicMaterial && m.vertexColors && !m.userData['real']) {
        // Lamps, windows, their beams: things that only shine
        m.userData['real'] = 'lamp';
        m.color.multiplyScalar(m.transparent ? 1 : lamp);
      }
    });
    if (this.snowy) {
      const snow = this.keep(new THREE.MeshStandardMaterial());
      realMaterial(snow, u, 'land');
      for (const g of buildBanks(st)) {
        const m = new THREE.Mesh(this.keep(g), snow);
        m.receiveShadow = true;
        m.renderOrder = 1;
        m.name = 'snow_bank';
        group.add(m);
      }
    }
    for (const p of this.ponds) {
      const m = new THREE.Mesh(p.geometry, ice);
      m.receiveShadow = true;
      m.name = 'pond';
      group.add(m);
    }
    this.shade(st);
  }

  /** The lamps of the map, as light on everything near them. */
  lamps(st: StagePhysics, glows: readonly number[], gain: number): void {
    if (!glows.length) return;
    const map = buildLamps(st, glows, gain);
    this.u.uLamps.value = this.keep(lampTexture(map));
    this.u.uLampsAt.value.set(...map.at);
  }

  /** Where the road ends, for kerbs, paving and worn verges. */
  private edges(st: StagePhysics): void {
    const u = this.u;
    const map = buildEdge(st);
    u.uEdge.value = this.keep(edgeTexture(map));
    u.uEdgeAt.value.set(...map.at);
    u.uVerge.value = R.verge[this.params.def.biome];
    u.uLining.value = ['rock', 'brick', 'concrete', 'panel', 'bunker'].indexOf(st.scenery.scene.cave?.lining ?? 'rock');
    const road = CONFIG.stageLook.roadOf[this.params.def.biome]?.[st.data.chunkGround[0] ?? 'gravel'] ?? CONFIG.stageLook.road[st.data.chunkGround[0] ?? 'gravel'];
    if (st.data.chunkGround[0] === 'tarmac') u.uVergeC.value.setHex(R.vergeTar);
    else u.uVergeC.value.setHex(road.base).multiplyScalar(this.land.road * 0.92);
    const pave = R.paving[this.id];
    if (!pave) return;
    const [kind, stone, line, size, to] = pave;
    u.uPave.value.set(size, ['slabs', 'yard', 'setts', 'tiles'].indexOf(kind), (this.params.def.seed % 90) * (Math.PI / 180), to);
    u.uPaveC.value.setHex(stone);
    u.uPaveL.value.setHex(line);
  }

  /** Real firs where low-poly ones lean in over the road. */
  private lean(group: THREE.Group, st: StagePhysics): void {
    const g = this.woods.near.get('snowPineTall');
    const at = this.snowy ? st.scenery.overs.filter((o) => o.kind === 'snowPines') : [];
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

  /** What this land leaves on a car of this scene, and its light on the paint. */
  coat(car: CarVisual): void {
    const d = getCarDef(car.carId).cfg.dims;
    this.coats.push(new Caked(car.root, { ...car.built.materials }, { hx: d.hx, hy: d.hy }, this.land.cake, this.env, this.sky.power * R.paint));
  }

  /** More trees between the trees: a wood, not a park. Drawn only, and only where no car can go. */
  thicket(st: StagePhysics, kinds: readonly PlantKind[], trees: ReadonlyArray<readonly [Pick<TreeSet, 'pos' | 'scale' | 'kind'>, number]>): Fill[] {
    const T = R.tree;
    const more = this.land.more;
    if (!more) return (this.fill = []);
    const woods = this.woods;
    const fillers = this.snowy ? (['snowPineTall', 'snowPine'] as const) : null;
    const t = st.terrain;
    const rand = mulberry32(st.data.params.def.seed ^ 0x3157);
    const hit = makeRoadHit();
    const out: Fill[] = [];
    for (const [S, i] of trees) {
      if (!woods.has(kinds[S.kind[i] ?? 0])) continue;
      for (let k = 0; k < more; k++) {
        if (k + 1 > more && rand() > more - k) continue;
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
        const kind = pick < 0.5 || !fillers ? (S.kind[i] ?? 0) : Math.max(0, kinds.findIndex((q) => q === fillers[pick < 0.75 ? 0 : 1]));
        out.push({ x, y, z, yaw, scale: size, kind });
      }
    }
    this.fill = out;
    return out;
  }

  private shade(st: StagePhysics): void {
    const crowns: Crown[] = [];
    const kinds = TALL[st.data.params.def.biome];
    const add = (kind: number, x: number, z: number, s: number): void => {
      const k = kinds[kind];
      if (!this.woods.has(k)) return;
      const [r, h] = this.woods.size(k);
      crowns.push([x, z, r * s, h * s]);
    };
    for (const e of this.fill) add(e.kind, e.x, e.z, e.scale);
    for (const T of [st.trees, st.farPlants]) for (let i = 0; i < T.count; i++) if (!this.onIce(st, T.pos[i * 3] ?? 0, T.pos[i * 3 + 2] ?? 0)) add(T.kind[i] ?? 0, T.pos[i * 3] ?? 0, T.pos[i * 3 + 2] ?? 0, T.scale[i] ?? 1);
    if (!crowns.length) return;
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
    u.uPondY.value = -9999;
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
    u.uPond.value = null;
    this.sky.group.position.copy(e.position);
    this.sky.group.updateMatrixWorld(true);
    this.renderer.setRenderTarget(this.mirror);
    this.renderer.clear();
    this.renderer.render(scene, e);
    this.renderer.shadowMap.autoUpdate = auto;
    this.sky.group.position.copy(p0);
    this.sky.group.updateMatrixWorld(true);
    u.uPond.value = this.mirror.texture;
    u.uPondY.value = y;
    u.uPondVP.value.multiplyMatrices(e.projectionMatrix, e.matrixWorldInverse);
  }

  /** One picture. `sunOn`: 0 in a tunnel. */
  draw(scene: THREE.Scene, camera: THREE.PerspectiveCamera, cars: readonly MovingCar[], dt: number, sunOn: number): void {
    FILM.uFilm.value = 1;
    this.sky.update(dt, camera.position);
    if (this.coats.some((c) => c.gone)) this.coats = this.coats.filter((c) => !c.gone);
    for (const c of this.coats) c.update();
    this.u.uPondY.value = -9999;
    if (this.ponds.length && !this.post.lite) this.reflect(scene, camera);
    this.woods.follow(camera, this.u.uSharp.value.x, camera.position.y, this.u.uSharp.value.y, R.shadow.halfM);
    this.post.cars(cars);
    // As fine as the finished picture, not as the smaller one that is drawn; and another grain in every shadow
    this.u.uFine.value = Math.log2(this.post.scale) - R.post.fine;
    this.u.uTurn.value = (this.u.uTurn.value + 1) % 60;
    this.post.render(this.renderer, scene, camera, this.sky.sunDir, sunOn);
    FILM.uFilm.value = 0;
  }

  /** What belonged to the last stage. */
  undress(): void {
    for (const o of this.own) o.dispose();
    this.own.length = 0;
    this.ponds = [];
    this.u.uShade.value = null;
    this.u.uEdge.value = null;
    this.u.uLamps.value = null;
    this.u.uLampsAt.value.set(0, 0, 0, 0);
  }

  /** `all`: the camera too (no other map in this look follows). */
  dispose(all = true): void {
    filming.on = false;
    this.undress();
    this.mirror?.dispose();
    this.sky.dispose();
    this.woods.dispose();
    if (all) this.post.dispose();
  }
}

/** Layer of what the ice mirrors. */
export const MIRRORED = 3;
