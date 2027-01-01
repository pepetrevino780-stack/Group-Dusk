// Stage meshes, built from the SAME arrays as the colliders (stagePhysics.ts): road chunks, terrain
// chunks (identical triangulation to the heightfield), plants, bales, gates. dispose() frees every geometry, material and texture created here.
import * as THREE from 'three';
import { CONFIG } from '../config';
import { Rng } from '../core/rng';
import type { Biome, Ground } from '../types';
import { terrainHeightAt } from './terrain';
import { FloraVisual } from './floraVisual';
import { LandVisual } from './landVisual';
import type { StagePhysics } from './stagePhysics';
import { buildRoadside } from './roadside';
import { buildBoundary } from './boundary';
import { BoundaryVisual } from './boundaryVisual';
import { GateVisual } from './gateVisual';
import { RoadsideVisual } from './roadsideVisual';
import { buildStreets } from './streets';
import { StreetsVisual } from './streetsVisual';
import { ExtrasVisual } from './extrasVisual';
import { AirVisual } from './airVisual';
import { CrowdVisual } from './crowdVisual';
import { EventsVisual } from './eventsVisual';
import { FeaturesVisual } from './featuresVisual';
import { buildSceneryVisual } from './sceneryVisual';
import { CaveVisual } from './caveVisual';
import { bakeLight } from './lightBake';
import { TowersVisual } from './towersVisual';
import { TownSigns } from './townSigns';
import { roadKind, type RealLook } from '../real/look';
import { roadMetres } from '../real/ground';
import { realMaterial } from '../real/surface';

const L = CONFIG.stageLook;

export interface StageVisual {
  group: THREE.Group;
  roadside: RoadsideVisual;
  /** Lamps and the like on the pavement. */
  streets: StreetsVisual;
  /** The people who watch. */
  crowd: CrowdVisual;
  gates: GateVisual;
  extras: ExtrasVisual;
  features: FeaturesVisual;
  /** Road materials, for wet weather (fx/wetRoad.ts). */
  roadMats: ReadonlyMap<Ground, THREE.MeshStandardMaterial>;
  /** What the water mirrors and the light on it. */
  setSky(sky: THREE.Color, light: THREE.Color): void;
  /** Wind, water and which plants are near enough for their full shape; once per picture. */
  update(dt: number, camera: THREE.Camera, car?: THREE.Vector3): void;
  dispose(): void;
}

class Owned {
  readonly geos: THREE.BufferGeometry[] = [];
  readonly mats: THREE.Material[] = [];
  readonly texs: THREE.Texture[] = [];
  geo<T extends THREE.BufferGeometry>(g: T): T {
    this.geos.push(g);
    return g;
  }
  mat<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }
  tex<T extends THREE.Texture>(t: T): T {
    this.texs.push(t);
    return t;
  }
  dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    for (const t of this.texs) t.dispose();
  }
}

function hex(c: number): string {
  return `#${c.toString(16).padStart(6, '0')}`;
}

/** Gravel/tarmac/snow strip: base colour, darker wheel tracks, seeded specks. */
function roadTexture(surface: Ground, biome: Biome, seed: number, painted: (typeof L.street)[keyof typeof L.street] | undefined): THREE.CanvasTexture {
  const [w0, h] = L.roadTexPx;
  const w = painted ? w0 * 2 : w0;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d');
  if (!g) throw new Error('2D canvas unavailable');
  const c = painted ?? L.roadOf[biome]?.[surface] ?? L.road[surface];
  g.fillStyle = hex(c.base);
  g.fillRect(0, 0, w, h);
  g.fillStyle = hex(c.track);
  for (const u of [0.3, 0.7]) g.fillRect(Math.round(w * (u - 0.07)), 0, Math.round(w * 0.14), h);
  const rng = new Rng(seed);
  g.fillStyle = hex(c.speck);
  for (let i = 0; i < (w * h) / 40; i++) g.fillRect(Math.floor(rng.float() * w), Math.floor(rng.float() * h), 1, 1);
  g.fillStyle = hex(c.track);
  for (let i = 0; i < (w * h) / 60; i++) g.fillRect(Math.floor(rng.float() * w), Math.floor(rng.float() * h), 1, 1);
  if (painted) {
    // Lines: solid at the edges, dashed in the middle (one dash per 10 m of road)
    g.fillStyle = hex(painted.line);
    for (const u of [0.08, 0.92]) g.fillRect(Math.round(w * u) - 1, 0, 2, h);
    g.fillStyle = hex(painted.mid);
    g.fillRect(w / 2 - 1, Math.round(h * 0.1), 3, Math.round(h * 0.46));
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = painted ? 8 : 4;
  return t;
}

/** Rivers, lakes and seas of lava light the ground round them (baked, no lamps). */
function lavaLight(st: StagePhysics): number[] {
  const out: number[] = [];
  const add = (x: number, y: number, z: number, size: number): void => void out.push(x, y + 2, z, size, 1, 0.36, 0.08);
  const { rivers, lakes, sea } = st.scenery;
  for (const r of rivers) for (let k = 0; k < r.x.length; k += 3) add(r.x[k] ?? 0, r.y[k] ?? 0, r.z[k] ?? 0, 6);
  for (const l of lakes) add(l.x, l.y, l.z, 10);
  for (const w of st.features.waters) add(w.x, w.y, w.z, 7);
  const t = st.terrain;
  if (sea) for (let x = t.minX; x < t.minX + t.ncols * t.cell; x += 17) for (let z = t.minZ; z < t.minZ + t.nrows * t.cell; z += 17) {
    if (terrainHeightAt(t, x, z) > sea.y - 0.5) continue;
    if ([[26, 0], [-26, 0], [0, 26], [0, -26]].some(([a = 0, b = 0]) => terrainHeightAt(t, x + a, z + b) > sea.y)) add(x, sea.y, z, 8);
  }
  return out;
}

export function buildStageVisual(scene: THREE.Scene, st: StagePhysics, treeDensity: number, treeShadows = true, look: RealLook | null = null): StageVisual {
  const own = new Owned();
  const group = new THREE.Group();
  group.name = `stage_${st.data.params.def.id}`;
  const d = st.data;
  const biome = d.params.def.biome;

  // --- Road ---
  const roadMats = new Map<Ground, THREE.MeshStandardMaterial>();
  const roadMat = (s: Ground): THREE.MeshStandardMaterial => {
    let m = roadMats.get(s);
    if (!m) {
      m = own.mat(new THREE.MeshStandardMaterial({ map: own.tex(roadTexture(s, biome, d.params.def.seed, s === 'tarmac' && (biome === 'city' || biome === 'coast' || biome === 'tunnel') ? L.street[biome] : undefined)), vertexColors: true, roughness: s === 'mud' ? 0.42 : 1, metalness: 0 }));
      if (look) realMaterial(m, look.u, roadKind(biome, s), { ...(L.roadOf[biome]?.[s] ?? L.road[s]), ground: s, light: look.land.road });
      roadMats.set(s, m);
    }
    return m;
  };
  for (const ch of st.road) {
    const g = own.geo(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(ch.positions, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(ch.uvs, 2));
    const col = new Float32Array(ch.shade.length * 3);
    for (let i = 0; i < ch.shade.length; i++) {
      const v = L.shoulderShade + (1 - L.shoulderShade) * (ch.shade[i] ?? 1);
      col[i * 3] = v;
      col[i * 3 + 1] = v;
      col[i * 3 + 2] = v;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(ch.indices, 1));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    if (look) roadMetres(g);
    const m = new THREE.Mesh(g, roadMat(ch.ground));
    m.receiveShadow = true;
    m.name = `road_${ch.index}`;
    group.add(m);
  }

  look?.prepare(st);
  const land = new LandVisual(group, st);
  const flora = new FloraVisual(group, st, treeDensity, treeShadows, look);
  const scenery = buildSceneryVisual(group, st, treeShadows);
  const towers = new TowersVisual(group, st.scenery.towers, Math.max(st.data.params.night ?? 0, 0.25), treeShadows, look !== null);
  const signs = new TownSigns(group, st.scenery.towers, st.scenery.scene.town?.signs ?? 0, d.params.night ?? 0);
  const cave = new CaveVisual(group, st, treeShadows);
  const air = new AirVisual(group, st);
  const events = new EventsVisual(group, st.events, biome, d.params.def.seed, treeShadows);
  const crowd = new CrowdVisual(group, st.events.groups, treeShadows, treeDensity > 0.6, look !== null);
  const mtx = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);

  // --- Bales and rocks (instanced boxes) ---
  const boxGeo = own.geo(new THREE.BoxGeometry(1, 1, 1));
  const boxes = (list: StagePhysics['bales'], color: number, name: string): void => {
    if (list.length === 0) return;
    const mat = own.mat(new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true }));
    const im = new THREE.InstancedMesh(boxGeo, mat, list.length);
    list.forEach((b, j) => {
      p.set(b.x, b.y, b.z);
      q.setFromAxisAngle(yAxis, b.yaw);
      sc.set(b.hx * 2, b.hy * 2, b.hz * 2);
      im.setMatrixAt(j, mtx.compose(p, q, sc));
    });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    im.castShadow = true;
    im.receiveShadow = true;
    im.name = name;
    group.add(im);
  };
  boxes(st.bales, L.bale, 'bales');

  const gates = new GateVisual(group, d);
  const roadside = new RoadsideVisual(group, buildRoadside(st), biome, treeDensity, look !== null && CONFIG.real.paving[look.id] !== undefined);
  const streets = new StreetsVisual(group, st, buildStreets(st), treeShadows);
  const extras = new ExtrasVisual(group, st, roadMat);
  const features = new FeaturesVisual(group, st, treeShadows);
  features.glows.push(...scenery.glows, ...cave.glows, ...events.glows);
  const lit = [...features.glows, ...streets.glows, ...signs.glows, ...cave.daylight];
  // Light of lamps, crystals and lava on what is near them
  const cavern = st.scenery.scene.cave !== undefined;
  const hot = !cavern && (st.scenery.scene.fluid === 'lava' || biome === 'volcano');
  if (cavern || hot || (d.params.night ?? 0) >= 0.3) {
    const lights = hot ? [...lit, ...lavaLight(st)] : lit;
    const gain = cavern ? 0.85 : hot ? 0.5 : 0.4;
    if (look) look.lamps(st, lights, gain);
    else bakeLight(group, lights, cavern ? ['terrain_', 'cave_roof', 'road_'] : ['terrain_', 'road_'], gain);
  }
  const boundary = new BoundaryVisual(group, buildBoundary(st));
  look?.dress(group, st);
  scene.add(group);
  // Small things are not drawn where they would be a point or two
  const far: Array<{ o: THREE.Object3D; x: number; z: number; m: number }> = [];
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = Object.entries(L.farM).find(([k]) => o.name.startsWith(k))?.[1];
    if (m === undefined) return;
    const s = o instanceof THREE.InstancedMesh ? (o.boundingSphere ?? new THREE.Sphere()) : ((o.geometry as THREE.BufferGeometry).boundingSphere ?? new THREE.Sphere());
    if (s.radius <= 0 || o.matrix.elements.some((v, i) => v !== (i % 5 === 0 ? 1 : 0))) return;
    far.push({ o, x: s.center.x, z: s.center.z, m: m + s.radius });
  });
  return {
    group,
    roadside,
    streets,
    crowd,
    gates,
    extras,
    features,
    roadMats,
    setSky(sky, light) {
      land.setSky(sky, light);
      features.setSky(sky, light);
      scenery.setSky(sky, light);
    },
    update(dt, camera, car) {
      const e = camera.matrixWorld.elements;
      for (const f of far) f.o.visible = Math.hypot((e[12] ?? 0) - f.x, (e[14] ?? 0) - f.z) < f.m;
      land.update(dt);
      scenery.update(dt);
      towers.update(dt);
      signs.update(dt);
      cave.update(dt);
      events.update(dt);
      crowd.update(dt, camera, car ?? null);
      air.update(dt);
      flora.update(dt, camera);
    },
    dispose() {
      land.dispose();
      scenery.dispose();
      towers.dispose();
      signs.dispose();
      cave.dispose();
      events.dispose();
      crowd.dispose();
      air.dispose();
      flora.dispose();
      features.dispose();
      extras.dispose();
      roadside.dispose();
      streets.dispose();
      boundary.dispose();
      gates.dispose();
      look?.undress();
      scene.remove(group);
      group.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) o.dispose();
      });
      own.dispose();
    },
  };
}
