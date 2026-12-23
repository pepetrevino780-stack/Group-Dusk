// Stage meshes, built from the SAME arrays as the colliders (stagePhysics.ts): road chunks, terrain
// chunks (identical triangulation to the heightfield), instanced trees per type per 200 m chunk,
// bales, gates. dispose() frees every geometry, material and texture created here.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from '../config';
import { Rng } from '../core/rng';
import type { Biome, Surface } from '../types';
import { BIOME_TREES, treeVisible, type TreeKind } from './decoration';
import type { StagePhysics } from './stagePhysics';
import { buildRoadside } from './roadside';
import { buildBoundary } from './boundary';
import { BoundaryVisual } from './boundaryVisual';
import { RoadsideVisual } from './roadsideVisual';
import { hIndex } from './terrain';

const L = CONFIG.stageLook;

export interface StageVisual {
  group: THREE.Group;
  roadside: RoadsideVisual;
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
function roadTexture(surface: Surface, seed: number): THREE.CanvasTexture {
  const [w, h] = L.roadTexPx;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d');
  if (!g) throw new Error('2D canvas unavailable');
  const c = L.road[surface];
  g.fillStyle = hex(c.base);
  g.fillRect(0, 0, w, h);
  g.fillStyle = hex(c.track);
  for (const u of [0.3, 0.7]) g.fillRect(Math.round(w * (u - 0.07)), 0, Math.round(w * 0.14), h);
  const rng = new Rng(seed);
  g.fillStyle = hex(c.speck);
  for (let i = 0; i < (w * h) / 40; i++) g.fillRect(Math.floor(rng.float() * w), Math.floor(rng.float() * h), 1, 1);
  g.fillStyle = hex(c.track);
  for (let i = 0; i < (w * h) / 60; i++) g.fillRect(Math.floor(rng.float() * w), Math.floor(rng.float() * h), 1, 1);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function stripeTexture(a: number, b: number, n: number, checker: boolean): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 16;
  const g = cv.getContext('2d');
  if (!g) throw new Error('2D canvas unavailable');
  const cw = 128 / n;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < (checker ? 2 : 1); j++) {
      g.fillStyle = hex((i + j) % 2 === 0 ? a : b);
      g.fillRect(i * cw, checker ? j * 8 : 0, cw, checker ? 8 : 16);
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  return t;
}

function colorize(g: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const ni = g.index ? g.toNonIndexed() : g;
  if (ni !== g) g.dispose();
  const n = ni.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  const c = new THREE.Color(color);
  for (let i = 0; i < n; i++) {
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  ni.setAttribute('color', new THREE.BufferAttribute(col, 3));
  ni.deleteAttribute('uv');
  ni.deleteAttribute('normal');
  return ni;
}

/** One merged, vertex-coloured, low-poly geometry per tree kind (origin at the trunk base). */
function treeGeometry(kind: TreeKind, biome: Biome): THREE.BufferGeometry {
  const T = CONFIG.trees;
  const p = L[biome];
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, color: number, y: number): void => {
    g.translate(0, y, 0);
    parts.push(colorize(g, color));
  };
  switch (kind) {
    case 'pine':
    case 'snowPine': {
      add(new THREE.CylinderGeometry(T.trunkRadius * 0.7, T.trunkRadius, T.trunkHeight, 5), p.trunk, T.trunkHeight / 2);
      add(new THREE.ConeGeometry(2.0, 3.4, 7), p.crownA, T.trunkHeight + 1.2);
      add(new THREE.ConeGeometry(1.5, 2.8, 7), kind === 'snowPine' ? p.snowCap : p.crownA, T.trunkHeight + 3.0);
      break;
    }
    case 'round': {
      add(new THREE.CylinderGeometry(T.trunkRadius * 0.7, T.trunkRadius, T.trunkHeight, 5), p.trunk, T.trunkHeight / 2);
      add(new THREE.IcosahedronGeometry(2.2, 0), p.crownB, T.trunkHeight + 1.6);
      break;
    }
    case 'cactus': {
      add(new THREE.CylinderGeometry(0.35, 0.4, 3.6, 6), p.crownA, 1.8);
      const arm = new THREE.CylinderGeometry(0.25, 0.25, 1.4, 6);
      arm.translate(0.7, 0, 0);
      add(arm, p.crownA, 2.2);
      break;
    }
    case 'rock': {
      const g = new THREE.DodecahedronGeometry(1.4, 0);
      g.scale(1.3, 0.8, 1);
      add(g, p.rock, 0.6);
      break;
    }
  }
  const merged = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  if (!merged) throw new Error(`tree geometry merge failed (${kind})`);
  merged.computeVertexNormals();
  return merged;
}

export function buildStageVisual(scene: THREE.Scene, st: StagePhysics, treeDensity: number, treeShadows = true): StageVisual {
  const own = new Owned();
  const group = new THREE.Group();
  group.name = `stage_${st.data.params.def.id}`;
  const d = st.data;
  const biome = d.params.def.biome;
  const look = L[biome];

  // --- Road ---
  const roadMats = new Map<Surface, THREE.MeshStandardMaterial>();
  const roadMat = (s: Surface): THREE.MeshStandardMaterial => {
    let m = roadMats.get(s);
    if (!m) {
      m = own.mat(new THREE.MeshStandardMaterial({ map: own.tex(roadTexture(s, d.params.def.seed)), vertexColors: true, roughness: 1, metalness: 0 }));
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
    const m = new THREE.Mesh(g, roadMat(ch.surface));
    m.receiveShadow = true;
    m.name = `road_${ch.index}`;
    group.add(m);
  }

  // --- Terrain: chunks of meshChunkCells, same split as the heightfield ---
  const t = st.terrain;
  const terrainMat = own.mat(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0 }));
  const cLow = new THREE.Color(look.low);
  const cHigh = new THREE.Color(look.high);
  const cVerge = new THREE.Color(look.verge);
  const tmp = new THREE.Color();
  const rngC = new Rng((d.params.def.seed ^ 0xc010) >>> 0);
  const tint = new Float32Array((t.nrows + 1) * (t.ncols + 1));
  for (let i = 0; i < tint.length; i++) tint[i] = rngC.float();
  const span = Math.max(1, t.maxH - t.minH);
  const K = CONFIG.terrain.meshChunkCells;
  for (let c0 = 0; c0 < t.ncols; c0 += K) {
    for (let r0 = 0; r0 < t.nrows; r0 += K) {
      const c1 = Math.min(t.ncols, c0 + K);
      const r1 = Math.min(t.nrows, r0 + K);
      const nc = c1 - c0 + 1;
      const nr = r1 - r0 + 1;
      const pos = new Float32Array(nc * nr * 3);
      const col = new Float32Array(nc * nr * 3);
      const vi = (r: number, c: number): number => (c - c0) * nr + (r - r0);
      for (let c = c0; c <= c1; c++) {
        for (let r = r0; r <= r1; r++) {
          const k = vi(r, c);
          const hi = hIndex(t, r, c);
          const h = t.heights[hi] ?? 0;
          pos[k * 3] = t.minX + c * t.cell;
          pos[k * 3 + 1] = h;
          pos[k * 3 + 2] = t.minZ + r * t.cell;
          const f = Math.min(1, Math.max(0, (h - t.minH) / span + ((tint[hi] ?? 0.5) - 0.5) * look.noiseMix));
          tmp.copy(cLow).lerp(cHigh, f).lerp(cVerge, (t.verge[hi] ?? 0) * 0.85);
          col[k * 3] = tmp.r;
          col[k * 3 + 1] = tmp.g;
          col[k * 3 + 2] = tmp.b;
        }
      }
      const idx = new Uint32Array((c1 - c0) * (r1 - r0) * 6);
      let o = 0;
      for (let c = c0; c < c1; c++) {
        for (let r = r0; r < r1; r++) {
          const v00 = vi(r, c);
          const v01 = vi(r, c + 1); // x+
          const v10 = vi(r + 1, c); // z+
          const v11 = vi(r + 1, c + 1);
          idx[o++] = v00;
          idx[o++] = v10;
          idx[o++] = v01;
          idx[o++] = v01;
          idx[o++] = v10;
          idx[o++] = v11;
        }
      }
      const g = own.geo(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, terrainMat);
      m.receiveShadow = true;
      m.name = `terrain_${c0}_${r0}`;
      group.add(m);
    }
  }

  // --- Trees: one InstancedMesh per kind per spatial chunk ---
  const kinds = BIOME_TREES[biome];
  const treeMat = own.mat(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0 }));
  const kindGeo = kinds.map((k) => own.geo(treeGeometry(k.kind, biome)));
  const tr = st.trees;
  const cm = CONFIG.trees.chunkM;
  const buckets = new Map<string, number[]>();
  for (let i = 0; i < tr.count; i++) {
    if (!treeVisible(tr, i, treeDensity)) continue;
    const key = `${tr.kind[i] ?? 0}:${Math.floor((tr.pos[i * 3] ?? 0) / cm)}:${Math.floor((tr.pos[i * 3 + 2] ?? 0) / cm)}`;
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = []));
    b.push(i);
  }
  const mtx = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);
  for (const [key, list] of buckets) {
    const kind = Number(key.split(':')[0]);
    const geo = kindGeo[kind];
    if (!geo) continue;
    const im = new THREE.InstancedMesh(geo, treeMat, list.length);
    list.forEach((i, j) => {
      const s = tr.scale[i] ?? 1;
      p.set(tr.pos[i * 3] ?? 0, tr.pos[i * 3 + 1] ?? 0, tr.pos[i * 3 + 2] ?? 0);
      q.setFromAxisAngle(yAxis, tr.yaw[i] ?? 0);
      sc.set(s, s, s);
      im.setMatrixAt(j, mtx.compose(p, q, sc));
    });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere(); // per-chunk sphere: frustum culling works (pitfall 17)
    im.castShadow = treeShadows; // low preset: trees stay out of the shadow pass
    im.receiveShadow = false;
    im.name = `trees_${key}`;
    group.add(im);
  }

  // --- Bales and gate posts (instanced boxes) ---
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
  boxes(st.rocks, L[st.data.params.def.biome].rock, 'rocks');
  boxes(st.posts, L.gate.post, 'gatePosts');

  // --- Gate banners (start, splits, finish) ---
  const G = CONFIG.gates;
  const bannerTex = own.tex(stripeTexture(L.gate.bannerA, L.gate.bannerB, 8, false));
  const finishTex = own.tex(stripeTexture(L.gate.finishA, L.gate.finishB, 16, true));
  const bannerMat = own.mat(new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.8 }));
  const finishMat = own.mat(new THREE.MeshStandardMaterial({ map: finishTex, roughness: 0.8 }));
  const bannerGeo = own.geo(new THREE.BoxGeometry(1, 1, 1));
  const gateSamples = [d.startLineIndex, ...d.gates];
  gateSamples.forEach((i, n) => {
    const w = (d.width[i] ?? 0) + 2 * G.postOffsetM;
    const isFinish = n === gateSamples.length - 1;
    const m = new THREE.Mesh(bannerGeo, isFinish ? finishMat : bannerMat);
    const post = st.posts[n * 2];
    const top = post ? post.y + post.hy : (d.pos[i * 3 + 1] ?? 0) + G.postH;
    m.position.set(d.pos[i * 3] ?? 0, top - G.bannerH / 2, d.pos[i * 3 + 2] ?? 0);
    m.rotation.y = Math.atan2(-(d.tan[i * 3 + 2] ?? 0), d.tan[i * 3] ?? 1);
    m.scale.set(0.25, G.bannerH, w + G.postHalf * 2);
    m.castShadow = true;
    m.name = isFinish ? 'finishBanner' : n === 0 ? 'startBanner' : `gate_${n - 1}`;
    group.add(m);
  });

  const roadside = new RoadsideVisual(group, buildRoadside(st), biome, treeDensity);
  const boundary = new BoundaryVisual(group, buildBoundary(st));
  scene.add(group);
  return {
    group,
    roadside,
    dispose() {
      roadside.dispose();
      boundary.dispose();
      scene.remove(group);
      group.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) o.dispose();
      });
      own.dispose();
    },
  };
}
