// Draws streets.ts: lamps, traffic lights and what stands on the pavement (one instanced model per kind, toppled by cars), and
// the painted crossings.
import * as THREE from 'three';
import { CONFIG } from '../config';
import { box, cyl, paint, type Painted } from './shapes';
import type { StagePhysics } from './stagePhysics';
import { STREET_THINGS, type Streets, type StreetItem, type StreetThing } from './streets';

const S = CONFIG.streets;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const _axis = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

const IRON = 0x2c2e36;
const STEEL = 0x70737c;

/** Solid parts and parts that shine; feet at 0, the road toward +Z. */
function model(kind: StreetThing, lamp: number): { solid: Painted[]; light: Painted[] } {
  const solid: Painted[] = [];
  const light: Painted[] = [];
  const add = (c: number, ...g: THREE.BufferGeometry[]): void => void solid.push(...g.map((x): Painted => [x, c]));
  const shine = (c: number, ...g: THREE.BufferGeometry[]): void => void light.push(...g.map((x): Painted => [x, c]));
  switch (kind) {
    case 'lamp':
      add(IRON, cyl(0.14, 0.2, 0.9, 0, 0.45, 0, 7), cyl(0.06, 0.1, 7.1, 0, 4.2, 0, 7), box(0.09, 0.09, 2.3, 0, 7.72, 1.05), box(0.34, 0.12, 0.95, 0, 7.72, 2.3));
      shine(lamp, box(0.26, 0.05, 0.8, 0, 7.64, 2.3));
      break;
    case 'signal':
      add(STEEL, cyl(0.09, 0.14, 6.6, 0, 3.3, 0, 7), box(0.11, 0.11, 5.6, 0, 6.5, 2.75), box(0.34, 0.5, 0.34, 0, 0.25, 0));
      for (const [y, z] of [[5.95, 5.3], [3.1, 0.28]] as const) {
        add(0x16171c, box(0.34, 1.12, 0.38, 0, y, z), box(0.05, 1.3, 0.56, 0, y, z));
        for (const s of [-1, 1]) {
          add(0x3a1012, box(0.03, 0.22, 0.22, s * 0.185, y + 0.34, z));
          add(0x3a2c10, box(0.03, 0.22, 0.22, s * 0.185, y, z));
          shine(0x4affa0, box(0.04, 0.24, 0.24, s * 0.185, y - 0.34, z));
        }
      }
      break;
    case 'bin':
      add(0x39463e, cyl(0.3, 0.27, 0.86, 0, 0.47, 0, 9), cyl(0.33, 0.33, 0.1, 0, 0.94, 0, 9));
      add(0x9a9a98, cyl(0.31, 0.31, 0.06, 0, 0.72, 0, 9));
      break;
    case 'planter':
      add(0x8c8880, box(1.5, 0.6, 1.5, 0, 0.3, 0), box(1.64, 0.1, 1.64, 0, 0.58, 0));
      add(0x3c5a30, new THREE.IcosahedronGeometry(0.72, 1).scale(1, 0.8, 1).translate(0, 1.05, 0));
      add(0x4c6e3a, new THREE.IcosahedronGeometry(0.5, 1).translate(0.28, 1.32, 0.2));
      break;
    case 'bollard':
      add(IRON, cyl(0.1, 0.12, 0.95, 0, 0.47, 0, 7));
      add(0xe8e4dc, cyl(0.11, 0.11, 0.12, 0, 0.78, 0, 7));
      break;
    case 'bench':
      for (const s of [-1, 1]) add(IRON, box(0.07, 0.46, 0.5, s * 0.75, 0.23, 0), box(0.07, 0.5, 0.07, s * 0.75, 0.68, -0.22));
      for (const q of [-1, 0, 1]) add(0x8a5e3c, box(1.9, 0.05, 0.14, 0, 0.48, q * 0.16));
      for (const q of [0, 1]) add(0x8a5e3c, box(1.9, 0.14, 0.05, 0, 0.68 + q * 0.18, -0.24));
      break;
  }
  return { solid, light };
}

const TALL: ReadonlySet<StreetThing> = new Set<StreetThing>(['lamp', 'signal']);

interface Ref {
  item: StreetItem;
  meshes: THREE.InstancedMesh[];
  slot: number;
  fall: number;
  dx: number;
  dz: number;
}

export class StreetsVisual {
  readonly group = new THREE.Group();
  /** Lamps, as light for what is near them. */
  readonly glows: number[] = [];
  private readonly own: Array<{ dispose(): void }> = [];
  private readonly refs: Ref[] = [];
  private readonly falling: Ref[] = [];
  private readonly bySample = new Map<number, Ref[]>();

  constructor(parent: THREE.Object3D, st: StagePhysics, s: Streets, shadows: boolean) {
    this.group.name = 'streets';
    parent.add(this.group);
    if (!s.items.length && !s.zebras.length) return;
    const lamp = st.scenery.scene.street?.lamp ?? 0xffd8a0;
    const solid = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8 });
    const light = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.own.push(solid, light);
    const per = Math.round(CONFIG.trees.chunkM / CONFIG.stage.sampleM);
    for (const kind of STREET_THINGS) {
      const list = s.items.filter((i) => i.kind === kind);
      if (!list.length) continue;
      const parts = model(kind, lamp);
      const geos = [[paint(parts.solid), solid], [paint(parts.light), light]] as const;
      // In pieces of road, so that what is out of sight is not drawn
      const bins = new Map<number, StreetItem[]>();
      for (const i of list) {
        const key = Math.floor(i.sample / per);
        const l = bins.get(key);
        if (l) l.push(i);
        else bins.set(key, [i]);
      }
      for (const [g] of geos) if (g) this.own.push(g);
      for (const items of bins.values()) {
        const meshes = geos.flatMap(([g, m]) => {
          if (!g) return [];
          const im = new THREE.InstancedMesh(g, m, items.length);
          items.forEach((i, slot) => im.setMatrixAt(slot, _m.compose(_p.set(i.x, i.y, i.z), _q.setFromAxisAngle(UP, i.yaw), _s)));
          im.computeBoundingSphere();
          im.castShadow = shadows && m === solid;
          im.receiveShadow = m === solid;
          im.name = `street_${kind}`;
          this.own.push(im);
          this.group.add(im);
          return [im];
        });
        items.forEach((item, slot) => {
          const r: Ref = { item, meshes, slot, fall: 0, dx: 0, dz: 0 };
          this.refs.push(r);
          const key = Math.floor(item.sample / S.binSamples);
          const l = this.bySample.get(key);
          if (l) l.push(r);
          else this.bySample.set(key, [r]);
        });
      }
    }
    const c = new THREE.Color(lamp);
    for (const i of s.items) if (i.kind === 'lamp') this.glows.push(i.x + Math.sin(i.yaw) * 2.3, i.y + 7.5, i.z + Math.cos(i.yaw) * 2.3, 5.8, c.r * S.light, c.g * S.light, c.b * S.light);
    this.zebras(st, s.zebras);
  }

  private zebras(st: StagePhysics, list: readonly number[]): void {
    if (!list.length) return;
    const d = st.data;
    const pos: number[] = [];
    const at = (i: number, l: number): [number, number, number] => {
      const k = Math.min(d.count - 1, i) * 3;
      return [0, 1, 2].map((q) => (d.pos[k + q] ?? 0) + (d.right[k + q] ?? 0) * l + (d.up[k + q] ?? 0) * 0.012) as [number, number, number];
    };
    const quad = (i: number, n: number, a: number, b: number): void => {
      for (let q = i; q < i + n; q++) pos.push(...at(q, a), ...at(q, b), ...at(q + 1, a), ...at(q, b), ...at(q + 1, b), ...at(q + 1, a));
    };
    for (const i of list) {
      const w = (d.width[i] ?? 12) / 2 - 1;
      for (let l = -w; l < w - 0.5; l += 1.15) quad(i, 2, l, l + 0.58);
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: 0xd6d2c8, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide });
    m.userData['surface'] = 'paint';
    const mesh = new THREE.Mesh(g, m);
    mesh.receiveShadow = true;
    mesh.renderOrder = 3;
    mesh.name = 'zebras';
    this.own.push(g, m);
    this.group.add(mesh);
  }

  /** A car at (x, z) near stage sample i. Returns how many things it knocked over, tall ones apart. */
  hit(sample: number, x: number, z: number, vx: number, vz: number): { small: number; tall: number } {
    const out = { small: 0, tall: 0 };
    const key = Math.floor(sample / S.binSamples);
    for (let k = key - 1; k <= key + 1; k++) for (const r of this.bySample.get(k) ?? []) {
      if (r.fall > 0) continue;
      const reach = S.hitM[r.item.kind];
      if ((r.item.x - x) ** 2 + (r.item.z - z) ** 2 > reach * reach) continue;
      const v = Math.hypot(vx, vz) || 1;
      [r.dx, r.dz, r.fall] = [vx / v, vz / v, 0.001];
      this.falling.push(r);
      if (TALL.has(r.item.kind)) out.tall++;
      else out.small++;
    }
    return out;
  }

  update(dt: number): void {
    for (let k = this.falling.length - 1; k >= 0; k--) {
      const r = this.falling[k];
      if (!r) continue;
      r.fall = Math.min(1, r.fall + dt / (TALL.has(r.item.kind) ? S.toppleS : S.fallS));
      this.pose(r);
      if (r.fall >= 1) this.falling.splice(k, 1);
    }
  }

  private pose(r: Ref): void {
    const { item, fall: t } = r;
    const tall = TALL.has(item.kind);
    const out = 1 - (1 - t) * (1 - t);
    const slide = (tall ? 1.6 : S.slideM) * out;
    const hop = tall ? 0.1 * Math.sin(t * Math.PI) : Math.sin(t * Math.PI) * 1.2 + 0.22 * t;
    _p.set(item.x + r.dx * slide, item.y + hop, item.z + r.dz * slide);
    _q.setFromAxisAngle(UP, item.yaw);
    _axis.set(r.dz, 0, -r.dx);
    if (_axis.lengthSq() < 0.5) _axis.set(1, 0, 0);
    // A mast tips over slowly at first and lands with a bounce; small things tumble
    const turn = tall ? (t < 0.8 ? (t / 0.8) ** 2.4 : 1 - 0.05 * Math.sin(((t - 0.8) / 0.2) * Math.PI)) * 1.5 : t * (Math.PI * 2 + Math.PI / 2);
    _q2.setFromAxisAngle(_axis, turn);
    _m.compose(_p, _q2.multiply(_q), _s);
    for (const im of r.meshes) {
      im.setMatrixAt(r.slot, _m);
      im.instanceMatrix.needsUpdate = true;
    }
  }

  /** Restart: everything stands again. */
  reset(): void {
    this.falling.length = 0;
    for (const r of this.refs) if (r.fall > 0) {
      r.fall = r.dx = r.dz = 0;
      this.pose(r);
    }
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const o of this.own) o.dispose();
  }
}
