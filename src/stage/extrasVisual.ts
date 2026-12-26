// Alternative paths with their signs, sponsor boards along the road (invented companies) and the
// hidden finds. Owns every geometry, material and texture it makes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from '../config';
import { Rng } from '../core/rng';
import type { Surface } from '../types';
import { eggSpot, type EggKind, type EggSpot } from './eggs';
import type { StagePhysics } from './stagePhysics';
import { makeRoadHit } from './roadIndex';
import { sideEdge, type SideRoad } from './sideRoads';
import { terrainHeightAt } from './terrain';

const B = CONFIG.boards;
const UP = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);
const _ax = new THREE.Vector3();

const SPONSORS: ReadonlyArray<readonly [string, string, string]> = [
  ['OKTRA', '#c8344a', '#fff4e0'],
  ['NOVALUBE', '#1f3a6b', '#ffd166'],
  ['KITE TYRES', '#ffb04a', '#15101f'],
  ['GROUP DUSK', '#2b1055', '#2de2e6'],
];

type Painted = [THREE.BufferGeometry, number];

function merge(parts: Painted[]): THREE.BufferGeometry {
  const list = parts.map(([g, color]) => {
    const n = g.index ? g.toNonIndexed() : g;
    if (n !== g) g.dispose();
    n.deleteAttribute('uv');
    n.computeVertexNormals();
    const c = new THREE.Color(color);
    const a = new Float32Array(n.getAttribute('position').count * 3);
    for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
    n.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return n;
  });
  const out = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  if (!out) throw new Error('extras merge failed');
  return out;
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const ball = (r: number, x: number, y: number, z: number, detail = 1): THREE.BufferGeometry => new THREE.IcosahedronGeometry(r, detail).translate(x, y, z);
const cyl = (r0: number, r1: number, h: number, x: number, y: number, z: number, n = 9): THREE.BufferGeometry => new THREE.CylinderGeometry(r0, r1, h, n).translate(x, y, z);

/** The scenes face +X. `spin` parts turn slowly, `glow` parts shine. */
function eggParts(kind: EggKind): { still: Painted[]; spin: Painted[]; glow: Painted[]; spinY: number } {
  const still: Painted[] = [];
  const spin: Painted[] = [];
  const glow: Painted[] = [];
  let spinY = 0;
  switch (kind) {
    case 'ufo': {
      spinY = 5.4;
      spin.push([new THREE.CylinderGeometry(1.1, 2.6, 0.7, 14), 0x9aa4c0], [new THREE.CylinderGeometry(2.6, 1.5, 0.45, 14).translate(0, -0.55, 0), 0x6a7290]);
      for (let k = 0; k < 8; k++) spin.push([ball(0.17, Math.cos((k * Math.PI) / 4) * 2.35, -0.25, Math.sin((k * Math.PI) / 4) * 2.35, 0), k % 2 ? 0xff5a8a : 0xffd166]);
      glow.push([new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 5.7, 0), 0x7cf2ff], [new THREE.ConeGeometry(1.9, 4.6, 14, 1, true).translate(0, 2.4, 0), 0x9affc0]);
      // The cow, on its way up
      still.push([box(1.25, 0.65, 0.6, 0, 2.3, 0), 0xf7f3ea], [box(0.42, 0.42, 0.4, 0.8, 2.62, 0), 0xf7f3ea], [box(0.16, 0.24, 0.34, 1.05, 2.54, 0), 0xff9fb0], [box(0.42, 0.4, 0.62, -0.1, 2.4, 0), 0x2a2140], [ball(0.17, -0.2, 1.93, 0, 0), 0xff9fb0]);
      for (const x of [-0.45, 0.45]) for (const z of [-0.2, 0.2]) still.push([box(0.14, 0.5, 0.14, x, 1.8, z), 0xf7f3ea]);
      for (const z of [-0.16, 0.16]) still.push([box(0.08, 0.2, 0.08, 0.74, 2.92, z), 0xd8c8a0]);
      break;
    }
    case 'bear': {
      still.push([ball(0.95, 0, 1, 0), 0x6a452c], [ball(0.6, 0.25, 2.15, 0), 0x7a5236], [ball(0.26, 0.8, 2.02, 0), 0xc89a6a], [ball(0.1, 1.03, 2.08, 0, 0), 0x15101f]);
      still.push([new THREE.SphereGeometry(0.66, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.45).translate(0.18, 2.3, 0), 0xe8604c], [box(0.95, 0.1, 0.18, 0.2, 2.93, 0), 0xfff4e0]);
      for (const z of [-0.22, 0.22]) still.push([ball(0.075, 0.74, 2.28, z, 0), 0x15101f], [cyl(0.24, 0.2, 0.9, 0.75, 0.3, z * 2.2).rotateZ(0), 0x6a452c]);
      for (const z of [-0.85, 0.85]) still.push([box(0.75, 0.26, 0.26, 0.6, 1.4, z * 0.75), 0x6a452c]);
      still.push([box(0.06, 0.5, 0.75, 1.05, 1.5, 0), 0xfff4e0], [box(0.07, 0.08, 0.5, 1.07, 1.62, 0), 0xe8604c], [box(0.07, 0.08, 0.5, 1.07, 1.45, 0), 0x2b1055]); // his pace notes
      for (let k = 0; k < 4; k++) still.push([cyl(0.09, 0.09, 1, 0, 0, 0, 6).rotateZ(1.3).rotateY(k * 0.8).translate(2.5, 0.14, 0), 0x4a2f1c]);
      glow.push([new THREE.ConeGeometry(0.4, 1.1, 6).translate(2.5, 0.7, 0), 0xff8a2a], [new THREE.ConeGeometry(0.2, 0.7, 5).translate(2.5, 0.6, 0.05), 0xffe07a]);
      break;
    }
    case 'duck': {
      still.push([ball(1.9, 0, 1.55, 0, 2).scale(1.25, 1, 1), 0xffd23a], [ball(1.15, 1.35, 3.6, 0, 2), 0xffd23a], [new THREE.ConeGeometry(0.75, 1.5, 7).rotateZ(1.1).translate(-2.2, 2.4, 0), 0xffd23a]);
      still.push([box(0.85, 0.2, 0.85, 2.6, 3.45, 0), 0xff7a2a], [box(0.75, 0.14, 0.75, 2.55, 3.27, 0), 0xe05a1a]);
      for (const z of [-0.62, 0.62]) still.push([ball(0.18, 2.2, 3.95, z, 1), 0x15101f], [ball(0.07, 2.36, 4.02, z * 1.02, 0), 0xffffff]);
      for (const z of [-1.7, 1.7]) still.push([new THREE.IcosahedronGeometry(1, 1).scale(1.15, 0.65, 0.3).translate(-0.2, 1.8, z), 0xf0b820]);
      break;
    }
    case 'cactus': {
      still.push([cyl(0.62, 0.7, 3.8, 0, 1.9, 0), 0x4a8a4a], [ball(0.62, 0, 3.8, 0), 0x4a8a4a]);
      for (const s of [-1, 1]) still.push([cyl(0.28, 0.28, 0.9, 0, 0, 0, 7).rotateX(Math.PI / 2).translate(0, 1.7 + s * 0.25, s * 0.95), 0x4a8a4a], [cyl(0.28, 0.3, 1.2, 0, 2.2 + s * 0.25, s * 1.35, 7), 0x4a8a4a]);
      still.push([cyl(1.55, 1.7, 0.16, 0, 4.1, 0, 14), 0xf0c060], [cyl(0.4, 0.75, 0.95, 0, 4.6, 0, 12), 0xf0c060], [cyl(0.77, 0.79, 0.2, 0, 4.28, 0, 12), 0xe8604c]);
      still.push([box(0.14, 0.32, 0.44, 0.62, 3.5, -0.27), 0x15101f], [box(0.14, 0.32, 0.44, 0.62, 3.5, 0.27), 0x15101f], [box(0.12, 0.08, 1.05, 0.6, 3.6, 0), 0x15101f], [box(0.12, 0.16, 0.8, 0.68, 3.05, 0), 0x2a1a10]);
      still.push([ball(0.5, 0.8, 1.35, -0.25).scale(1, 1, 1), 0xc8703a], [ball(0.36, 0.8, 1.75, 0.25), 0xc8703a], [box(0.12, 0.16, 1.7, 0.85, 2.1, 0.95).rotateX(0), 0x5a3a20], [cyl(0.15, 0.15, 0.06, 0, 0, 0).rotateZ(Math.PI / 2).translate(1.24, 1.45, -0.15), 0x15101f]);
      break;
    }
    case 'dino': {
      const bone = 0xf2e6c9;
      for (let k = 0; k < 7; k++) {
        const r = 1.15 + Math.sin((k / 6) * Math.PI) * 0.65;
        still.push([new THREE.TorusGeometry(r, 0.12, 5, 12, Math.PI).rotateY(Math.PI / 2).translate(-k * 0.85, 0, 0), bone], [ball(0.24, -k * 0.85, r + 0.1, 0, 0), bone]);
      }
      for (let k = 0; k < 5; k++) still.push([ball(0.22 - k * 0.025, -5.9 - k * 0.6, 1 - k * 0.2, 0, 0), bone]);
      for (let k = 0; k < 6; k++) still.push([ball(0.3, 0.45 + k * 0.32, 1.45 + k * 0.27, 0, 0), bone]);
      still.push([cyl(0.13, 0.13, 2.4, 0, 0, 0, 6).rotateZ(-0.87).translate(1.25, 2.1, 0), bone]);
      still.push([box(1.5, 0.75, 0.95, 2.6, 2.95, 0), bone], [box(1.4, 0.22, 0.8, 2.7, 2.3, 0).rotateZ(0), bone]);
      for (const z of [-0.45, 0.45]) still.push([ball(0.2, 2.35, 3.05, z, 0), 0x2a1a20]);
      for (let k = 0; k < 5; k++) for (const z of [-0.36, 0.36]) still.push([new THREE.ConeGeometry(0.08, 0.25, 4).rotateX(Math.PI).translate(2.35 + k * 0.23, 2.5, z), 0xffffff]);
      still.push([cyl(0.5, 0.62, 0.7, 2.4, 3.68, 0, 10), 0xe8604c], [cyl(0.95, 0.95, 0.1, 2.4, 3.36, 0, 12), 0xe8604c]); // somebody left a hat
      break;
    }
    case 'rocket': {
      const tilt = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.rotateZ(-0.5).translate(-0.6, 0.5, 0);
      still.push([tilt(cyl(0.95, 1.05, 3.6, 0, 1.6, 0, 12)), 0xf7f3ea], [tilt(new THREE.ConeGeometry(0.95, 1.5, 12).translate(0, 4.15, 0)), 0xe8604c], [tilt(cyl(1.07, 1.07, 0.3, 0, 1.2, 0, 12)), 0xe8604c]);
      for (let k = 0; k < 4; k++) still.push([tilt(box(1.1, 1.2, 0.14, 1.3, 0.4, 0).rotateY((k * Math.PI) / 2 + 0.6)), 0x2b1055]);
      glow.push([tilt(ball(0.42, 0.7, 2.5, 0.45)), 0x7cf2ff]);
      // The driver, asking for directions
      still.push([ball(0.42, 2.6, 0.7, 0.2).scale(1, 1, 1), 0x7ad86a], [ball(0.46, 2.6, 1.45, 0.2), 0x8aee78], [box(0.08, 0.6, 0.85, 3.05, 0.85, 0.2), 0xfff4e0], [box(0.09, 0.07, 0.7, 3.07, 0.95, 0.2), 0xe8604c]);
      for (const z of [-0.18, 0.18]) still.push([ball(0.15, 2.95, 1.55, 0.2 + z, 0), 0x15101f], [cyl(0.03, 0.03, 0.5, 2.55, 2, 0.2 + z, 4), 0x7ad86a], [ball(0.1, 2.55, 2.28, 0.2 + z, 0), 0xff5a8a]);
      break;
    }
    case 'snowman': {
      still.push([box(3, 0.55, 1.5, 0, 0.62, 0), 0xe8604c], [box(0.9, 0.3, 1.45, 1.2, 0.98, 0), 0xe8604c], [box(0.25, 0.6, 1.4, -1.2, 1.1, 0), 0xe8604c], [box(3.05, 0.12, 0.3, 0, 0.92, 0), 0xfff4e0]);
      for (const x of [-0.95, 0.95]) for (const z of [-0.8, 0.8]) still.push([cyl(0.42, 0.42, 0.28, 0, 0, 0, 10).rotateX(Math.PI / 2).translate(x, 0.42, z), 0x17151c]);
      still.push([ball(0.75, -0.35, 1.5, 0), 0xffffff], [ball(0.52, -0.3, 2.5, 0), 0xffffff], [new THREE.ConeGeometry(0.11, 0.6, 6).rotateZ(-Math.PI / 2).translate(0.45, 2.48, 0), 0xff8a2a]);
      for (const z of [-0.2, 0.2]) still.push([ball(0.075, 0.16, 2.68, z, 0), 0x15101f], [box(0.9, 0.08, 0.08, 0.3, 1.75, z * 2.6), 0x4a2f1c]);
      still.push([new THREE.TorusGeometry(0.35, 0.06, 5, 12).rotateY(Math.PI / 2).translate(0.7, 1.75, 0), 0x17151c], [cyl(0.56, 0.6, 0.26, -0.3, 2.05, 0, 10), 0x2de2e6], [box(1.1, 0.24, 0.16, -1.1, 2.05, 0.2).rotateZ(0.12), 0x2de2e6]);
      break;
    }
    case 'yeti': {
      const fur = 0xe6ecff;
      still.push([ball(1.25, 0, 1.7, 0), fur], [ball(0.85, 0.2, 3.25, 0), fur], [new THREE.IcosahedronGeometry(0.55, 1).scale(0.5, 0.85, 1).translate(0.86, 3.2, 0), 0x8aa4d8]);
      for (const z of [-0.22, 0.22]) still.push([ball(0.1, 1.13, 3.4, z, 0), 0x15101f], [new THREE.ConeGeometry(0.12, 0.5, 5).translate(0.15, 4.15, z * 2.2), 0xd8c8a0]);
      for (const z of [-0.65, 0.65]) still.push([cyl(0.4, 0.45, 1.5, 0.75, 0.5, z).rotateZ(0), fur], [ball(0.42, 1, 0.3, z), 0x8aa4d8]);
      still.push([box(1.3, 0.42, 0.42, 0.9, 2.2, 1.05), fur], [box(0.42, 1.2, 0.42, 0.2, 1.4, -1.2), fur], [new THREE.ConeGeometry(0.26, 0.8, 8).rotateZ(Math.PI).translate(1.6, 2.65, 1.05), 0xd9a05a]);
      still.push([ball(0.32, 1.6, 3.15, 1.05), 0xff9fb8], [ball(0.27, 1.6, 3.55, 1.05), 0x8affc8], [box(1.6, 0.3, 3, -0.3, 0.15, 0), 0x6a4a3a], [box(0.06, 0.34, 0.9, 0.98, 3.52, 0).translate(0, -0.05, 0).scale(1, 1, 0.01), 0x15101f]);
      break;
    }
    case 'penguins': {
      spinY = 4.7;
      spin.push([ball(0.7, 0, 0, 0, 1), 0xdfe8ff]);
      for (let k = 0; k < 12; k++) spin.push([box(0.2, 0.2, 0.06, 0, 0, 0.69).rotateX((k % 3) * 0.5 - 0.5).rotateY(k * 0.52), [0xff5a8a, 0x2de2e6, 0xffd166][k % 3] ?? 0xffffff]);
      still.push([cyl(0.05, 0.05, 1.4, 0, 6.1, 0, 5), 0x4a4458], [box(0.12, 6.8, 0.12, -1.9, 3.4, 0), 0x4a4458], [box(2, 0.12, 0.12, -0.95, 6.8, 0), 0x4a4458]);
      [0xff5a8a, 0x2de2e6, 0xffd166, 0x7a2cff].forEach((c, k) => glow.push([box(1.35, 0.1, 1.35, (k % 2) * 1.4 - 0.7, 0.08, Math.floor(k / 2) * 1.4 - 0.7), c]));
      for (let k = 0; k < 5; k++) {
        const a = k * 1.25;
        const x = Math.cos(a) * 1.35;
        const z = Math.sin(a) * 1.5;
        const g = (q: THREE.BufferGeometry): THREE.BufferGeometry => q.rotateY(-a * 0.7 + 0.4).translate(x, 0.12, z);
        still.push([g(ball(0.42, 0, 0.55, 0).scale(0.9, 1.3, 0.95)), 0x1a1a2c], [g(ball(0.34, 0.14, 0.55, 0).scale(1, 1.2, 0.9)), 0xffffff], [g(ball(0.28, 0, 1.3, 0)), 0x1a1a2c], [g(new THREE.ConeGeometry(0.08, 0.28, 5).rotateZ(-Math.PI / 2).translate(0.36, 1.28, 0)), 0xffa030]);
        for (const s of [-1, 1]) still.push([g(box(0.12, 0.62, 0.08, 0, 0.3, 0).rotateX(s * (k % 2 ? 2.5 : 0.7)).translate(0, 0.85, s * 0.36)), 0x1a1a2c], [g(ball(0.045, 0.24, 1.38, s * 0.11, 0)), 0xffffff]);
      }
      break;
    }
  }
  return { still, spin, glow, spinY };
}

interface Board {
  mesh: THREE.InstancedMesh;
  slot: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  nx: number;
  nz: number;
  fall: number;
  dir: number;
}

export class ExtrasVisual {
  readonly egg: EggSpot | null;
  private readonly group = new THREE.Group();
  private readonly own: Array<{ dispose(): void }> = [];
  private readonly boards: Board[] = [];
  private spin: THREE.Mesh | null = null;
  private eggRoot: THREE.Group | null = null;
  private t = 0;

  constructor(parent: THREE.Object3D, st: StagePhysics, roadMat: (s: Surface) => THREE.MeshStandardMaterial) {
    this.group.name = 'extras';
    this.paths(st, roadMat);
    this.placeBoards(st);
    this.egg = eggSpot(st.data.params.def.id, st.sides);
    if (this.egg) this.buildEgg(st, this.egg);
    parent.add(this.group);
  }

  private keep<T extends { dispose(): void }>(x: T): T {
    this.own.push(x);
    return x;
  }

  private paths(st: StagePhysics, roadMat: (s: Surface) => THREE.MeshStandardMaterial): void {
    const mats = new Map<Surface, THREE.MeshStandardMaterial>();
    const signs = new Map<string, THREE.MeshStandardMaterial>();
    for (const s of st.sides) {
      const ch = s.chunk;
      let mat = mats.get(ch.surface);
      if (!mat) {
        mat = this.keep(roadMat(ch.surface).clone());
        mat.color.set(CONFIG.stageLook.sideTint[ch.surface]);
        mat.polygonOffset = true; // under the main road where they overlap
        mat.polygonOffsetFactor = 1;
        mat.polygonOffsetUnits = 6;
        mats.set(ch.surface, mat);
      }
      const g = this.keep(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.BufferAttribute(ch.positions, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(ch.uvs, 2));
      const col = new Float32Array(ch.shade.length * 3);
      const k = CONFIG.stageLook.shoulderShade;
      for (let i = 0; i < ch.shade.length; i++) col.fill(k + (1 - k) * (ch.shade[i] ?? 1), i * 3, i * 3 + 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setIndex(new THREE.BufferAttribute(ch.indices, 1));
      g.computeVertexNormals();
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true;
      m.name = 'side_road';
      this.group.add(m);
      this.forkSign(st, s, signs);
    }
  }

  /** A big arrow board in the wedge where the path splits off. */
  private forkSign(st: StagePhysics, s: SideRoad, mats: Map<string, THREE.MeshStandardMaterial>): void {
    const d = st.data;
    const hit = makeRoadHit();
    const l = s.line;
    for (let i = 4; i < l.count / 2; i++) {
      const x = l.pos[i * 3] ?? 0;
      const z = l.pos[i * 3 + 2] ?? 0;
      if (!st.index.nearest(x, z, 60, hit)) return;
      const gap = hit.dist - hit.width / 2 - (l.width[i] ?? 7) / 2;
      if (gap < CONFIG.sideRoads.signM) continue;
      const side = Math.sign(hit.lateral) || 1;
      const lat = side * (hit.width / 2 + gap / 2);
      const k = hit.i * 3;
      const px = (d.pos[k] ?? 0) + (d.right[k] ?? 0) * lat;
      const pz = (d.pos[k + 2] ?? 0) + (d.right[k + 2] ?? 0) * lat;
      const saves = s.def.to - s.def.from - l.lengthM;
      const text = saves > 9 ? 'SHORTCUT' : s.def.jump !== undefined ? 'JUMP' : 'DETOUR';
      const key = `${text}${side}`;
      let mat = mats.get(key);
      if (!mat) {
        const cv = document.createElement('canvas');
        cv.width = 512;
        cv.height = 192;
        const c = cv.getContext('2d');
        if (!c) return;
        c.fillStyle = '#ffb04a';
        c.fillRect(0, 0, 512, 192);
        c.fillStyle = '#1a1030';
        c.fillRect(0, 0, 512, 12);
        c.fillRect(0, 180, 512, 12);
        for (let a = 0; a < 3; a++) {
          const ax = side > 0 ? 330 + a * 58 : 182 - a * 58;
          c.beginPath();
          c.moveTo(ax, 40);
          c.lineTo(ax + side * 36, 40);
          c.lineTo(ax + side * 74, 96);
          c.lineTo(ax + side * 36, 152);
          c.lineTo(ax, 152);
          c.lineTo(ax + side * 38, 96);
          c.fill();
        }
        c.font = "bold 58px 'Russo One', system-ui, sans-serif";
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(text, side > 0 ? 166 : 346, 100, 300);
        const tex = this.keep(new THREE.CanvasTexture(cv));
        tex.colorSpace = THREE.SRGBColorSpace;
        mat = this.keep(new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.45, roughness: 0.8 }));
        mats.set(key, mat);
      }
      const g = new THREE.Group();
      const tx = d.tan[k] ?? 1;
      const tz = d.tan[k + 2] ?? 0;
      g.position.set(px, terrainHeightAt(st.terrain, px, pz), pz);
      g.rotation.y = Math.atan2(-tx, -tz); // +Z of the plane faces the traffic
      const face = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(3.1, 1.16)), mat);
      face.position.y = 1.75;
      const legs = new THREE.Mesh(this.keep(merge([[box(0.12, 1.9, 0.12, -1.2, 0.85, -0.1), 0x4a3a5a], [box(0.12, 1.9, 0.12, 1.2, 0.85, -0.1), 0x4a3a5a], [box(3.16, 1.2, 0.05, 0, 1.75, -0.04), 0x2a2140]])), this.keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })));
      legs.castShadow = true;
      g.add(face, legs);
      g.scale.setScalar(CONFIG.sideRoads.signScale);
      this.group.add(g);
      return;
    }
  }

  /** Long low sponsor boards: by the start, the finish, the jumps and outside the corners. */
  private placeBoards(st: StagePhysics): void {
    const d = st.data;
    const rng = new Rng((d.params.def.seed ^ 0xb0a2d) >>> 0);
    const hit = makeRoadHit();
    const spots: Array<{ i: number; side: number }> = [];
    const ds = CONFIG.stage.sampleM;
    const run = (c: number, side: number, n: number): void => {
      for (let k = 0; k < n; k++) spots.push({ i: Math.round(c + ((k - (n - 1) / 2) * (B.lenM + 0.5)) / ds), side });
    };
    for (const side of [-1, 1]) {
      run(d.startLineIndex + 12, side, 5);
      run((d.gates[d.gates.length - 1] ?? d.count - 1) - 6, side, 5);
    }
    for (const j of d.jumps) run(Math.round((j - 22) / ds), rng.chance(0.5) ? 1 : -1, 4);
    let last = -999;
    for (const n of d.notes) {
      if (n.dir === 'S' || n.severity > 4 || n.distanceM - last < 110) continue;
      last = n.distanceM;
      run(Math.round((n.distanceM + 22) / ds), n.dir === 'L' ? 1 : -1, 4);
    }
    const lists: Board[][] = SPONSORS.map(() => []);
    const taken: Array<[number, number]> = [];
    spots.forEach(({ i, side }, q) => {
      if (i < 3 || i > d.count - 4) return;
      const k = i * 3;
      const s = d.dist[i] ?? 0;
      if (d.params.barriers.some((b) => s > b.from - 8 && s < b.to + 8)) return;
      const rl = Math.hypot(d.right[k] ?? 0, d.right[k + 2] ?? 1) || 1;
      const nx = ((d.right[k] ?? 0) / rl) * side;
      const nz = ((d.right[k + 2] ?? 1) / rl) * side;
      const off = (d.width[i] ?? 8) / 2 + B.edgeM;
      const x = (d.pos[k] ?? 0) + nx * off;
      const z = (d.pos[k + 2] ?? 0) + nz * off;
      if (!st.index.nearest(x, z, 40, hit) || hit.dist - hit.width / 2 < B.edgeM * 0.9 || sideEdge(st.sides, x, z, 20) < 3.5) return;
      if (taken.some(([a, b]) => Math.hypot(a - x, b - z) < B.lenM * 0.9)) return;
      taken.push([x, z]);
      const list = lists[Math.floor(q / 2) % SPONSORS.length];
      // Facing the road
      list?.push({ mesh: null as unknown as THREE.InstancedMesh, slot: list.length, x, y: terrainHeightAt(st.terrain, x, z), z, yaw: Math.atan2(-nx, -nz), nx, nz, fall: 0, dir: 1 });
    });
    const g = this.keep(new THREE.BoxGeometry(B.lenM, B.heightM, 0.1).translate(0, B.heightM / 2 + 0.12, 0));
    SPONSORS.forEach(([name, bg, ink], n) => {
      const list = lists[n] ?? [];
      if (list.length === 0) return;
      const cv = document.createElement('canvas');
      cv.width = 512;
      cv.height = 96;
      const c = cv.getContext('2d');
      if (!c) return;
      c.fillStyle = bg;
      c.fillRect(0, 0, 512, 96);
      c.fillStyle = ink;
      c.fillRect(0, 84, 512, 5);
      c.font = "italic bold 62px 'Russo One', system-ui, sans-serif";
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(name, 256, 46, 480);
      const tex = this.keep(new THREE.CanvasTexture(cv));
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const mat = this.keep(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.3 }));
      const im = this.keep(new THREE.InstancedMesh(g, mat, list.length));
      for (const b of list) {
        b.mesh = im;
        this.boards.push(b);
        this.poseBoard(b);
      }
      im.computeBoundingSphere();
      im.castShadow = true;
      im.receiveShadow = true;
      im.name = 'boards';
      this.group.add(im);
    });
  }

  private poseBoard(b: Board): void {
    _q.setFromAxisAngle(UP, b.yaw);
    if (b.fall > 0) _q.multiply(_q2.setFromAxisAngle(_ax.set(1, 0, 0), b.fall * 1.5 * b.dir));
    b.mesh.setMatrixAt(b.slot, _m.compose(_p.set(b.x, b.y, b.z), _q, _one));
    b.mesh.instanceMatrix.needsUpdate = true;
  }

  /** A car this close knocks a board flat. Returns how many went down. */
  hit(x: number, z: number): number {
    let n = 0;
    for (const b of this.boards) {
      if (b.fall > 0) continue;
      const dx = x - b.x;
      const dz = z - b.z;
      if (Math.abs(dx) > 5 || Math.abs(dz) > 5) continue;
      const across = dx * b.nx + dz * b.nz;
      const along = -dx * b.nz + dz * b.nx;
      if (Math.abs(across) > B.hitM || Math.abs(along) > B.lenM / 2 + 0.9) continue;
      b.dir = across < 0 ? -1 : 1;
      b.fall = 0.01;
      n++;
    }
    return n;
  }

  private buildEgg(st: StagePhysics, e: EggSpot): void {
    const { still, spin, glow, spinY } = eggParts(e.def.kind);
    const root = new THREE.Group();
    root.position.set(e.x, terrainHeightAt(st.terrain, e.x, e.z), e.z);
    root.rotation.y = e.yaw;
    const mat = this.keep(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.75 }));
    const add = (parts: Painted[], m: THREE.Material): THREE.Mesh | null => {
      if (parts.length === 0) return null;
      const mesh = new THREE.Mesh(this.keep(merge(parts)), m);
      mesh.castShadow = m === mat;
      root.add(mesh);
      return mesh;
    };
    add(still, mat);
    this.spin = add(spin, mat);
    if (this.spin) this.spin.position.y = spinY;
    add(glow, this.keep(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: e.def.kind === 'ufo' ? 0.38 : 0.92, side: THREE.DoubleSide, depthWrite: e.def.kind !== 'ufo' })));
    root.scale.setScalar(CONFIG.eggs.scale);
    root.name = 'egg';
    this.eggRoot = root;
    this.group.add(root);
  }

  /** Close enough to the hidden find? */
  eggNear(x: number, z: number): boolean {
    return this.egg !== null && Math.hypot(x - this.egg.x, z - this.egg.z) < CONFIG.eggs.radiusM;
  }

  update(dt: number): void {
    this.t += dt;
    if (this.spin) this.spin.rotation.y = this.t * 1.1;
    if (this.eggRoot && this.egg?.def.kind === 'duck') this.eggRoot.rotation.z = Math.sin(this.t * 1.6) * 0.04;
    for (const b of this.boards) {
      if (b.fall <= 0 || b.fall >= 1) continue;
      b.fall = Math.min(1, b.fall + dt * 4);
      this.poseBoard(b);
    }
  }

  reset(): void {
    for (const b of this.boards) {
      if (b.fall === 0) continue;
      b.fall = 0;
      this.poseBoard(b);
    }
  }

  dispose(): void {
    for (const o of this.own) o.dispose();
    this.group.removeFromParent();
  }
}
