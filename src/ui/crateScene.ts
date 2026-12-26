// The mystery box in 3D: a rally crate on a turntable that shakes, bursts open and shows what was inside.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from '../config';
import { Rng } from '../core/rng';
import type { CarId, CarLook, PartId } from '../types';
import { buildRim } from '../car/carModel';
import { CarVisual } from '../car/carVisual';
import { getCarDef } from '../car/carDefs';

const C = CONFIG.crate;
export type Tier = keyof typeof CONFIG.crate.tiers;

export type PrizeModel =
  | { kind: 'coins'; count: number }
  | { kind: 'car'; carId: CarId; look: CarLook }
  | { kind: 'rim'; rimId: string }
  | { kind: 'part'; part: PartId };

const W = 1.5;
const H = 1.02;
const D = 1.2;
const T = 0.09;

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
const smooth = (t: number): number => {
  const k = clamp01(t);
  return k * k * (3 - 2 * k);
};
/** Overshoots a little, then settles. */
const pop = (t: number): number => {
  const k = clamp01(t) - 1;
  return 1 + 2.6 * k * k * k + 1.6 * k * k;
};
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

function paint(g: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const f = g.index ? g.toNonIndexed() : g;
  if (f !== g) g.dispose();
  f.deleteAttribute('uv');
  const n = f.getAttribute('position').count;
  const c = new Float32Array(n * 3);
  _c.setHex(color);
  for (let i = 0; i < n; i++) c.set([_c.r, _c.g, _c.b], i * 3);
  f.setAttribute('color', new THREE.BufferAttribute(c, 3));
  f.computeVertexNormals();
  return f;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number): THREE.BufferGeometry => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
function join(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(list, false) as THREE.BufferGeometry | null;
  for (const x of list) x.dispose();
  if (!g) throw new Error('crate: merge failed');
  return g;
}

const PLANK = [0x8a4ad8, 0x7c40c6, 0x9654e6] as const;
const FRAME = 0x4e2c90;
const METAL = 0xffb04a;

/** One wall: planks with thin gaps (light shines through), a frame, corner plates. Hinge at the bottom edge. */
function wall(w: number, h: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const n = 4;
  const ph = (h - 0.2) / n;
  for (let i = 0; i < n; i++) parts.push(box(w - 0.16, ph - 0.022, T * 0.5, 0, 0.1 + ph * (i + 0.5), 0, PLANK[i % 3] ?? PLANK[0]));
  for (const y of [0.055, h - 0.055]) parts.push(box(w, 0.11, T, 0, y, 0, FRAME));
  for (const x of [-w / 2 + 0.055, w / 2 - 0.055]) parts.push(box(0.11, h - 0.2, T, x, h / 2, 0, FRAME));
  for (const x of [-1, 1]) for (const y of [0.09, h - 0.09]) {
    parts.push(box(0.2, 0.18, T + 0.025, x * (w / 2 - 0.09), y, 0, METAL));
    parts.push(box(0.045, 0.045, T + 0.055, x * (w / 2 - 0.11), y, 0, 0x7a4a1a));
  }
  return join(parts);
}

function lidGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const n = 5;
  const w = W + 0.1;
  const d = D + 0.1;
  const pd = (d - 0.2) / n;
  for (let i = 0; i < n; i++) parts.push(box(w - 0.16, T * 0.6, pd - 0.02, 0, 0.05, -d / 2 + 0.1 + pd * (i + 0.5), PLANK[(i + 1) % 3] ?? PLANK[0]));
  for (const z of [-d / 2 + 0.055, d / 2 - 0.055]) parts.push(box(w, 0.13, 0.11, 0, 0.05, z, FRAME), box(w - 0.3, 0.035, 0.125, 0, 0.05, z, 0xff8a3d));
  for (const x of [-w / 2 + 0.055, w / 2 - 0.055]) parts.push(box(0.11, 0.13, d - 0.2, x, 0.05, 0, FRAME));
  for (const x of [-1, 1]) for (const z of [-1, 1]) parts.push(box(0.2, 0.155, 0.2, x * (w / 2 - 0.09), 0.05, z * (d / 2 - 0.09), METAL));
  return join(parts);
}

/** Two straps over the crate with buckles at the front. */
function strapGeometry(): THREE.BufferGeometry {
  const o = 0.085;
  return join([
    box(0.13, 0.022, D + 0.24, 0, H + 0.17, 0, 0x2de2e6),
    box(0.13, H + 0.17, 0.022, 0, (H + 0.17) / 2, D / 2 + o + 0.03, 0x2de2e6),
    box(0.13, H + 0.17, 0.022, 0, (H + 0.17) / 2, -D / 2 - o - 0.03, 0x24b8bc),
    box(0.2, 0.17, 0.05, 0, H * 0.72, D / 2 + o + 0.05, METAL),
    box(0.11, 0.05, 0.03, 0, H * 0.72, D / 2 + o + 0.085, 0x3a2068),
  ]);
}

function stencil(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  if (g) {
    const f = "'Russo One', system-ui, sans-serif";
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffe2a8';
    g.font = `190px ${f}`;
    g.fillText('?', 128, 122);
    g.font = `23px ${f}`;
    g.fillText('GROUP DUSK', 128, 236);
    // Worn paint
    g.globalCompositeOperation = 'destination-out';
    const r = new Rng(9);
    for (let i = 0; i < 90; i++) {
      g.globalAlpha = r.range(0.3, 1);
      g.fillRect(r.range(0, 256), r.range(0, 256), r.range(2, 14), r.range(1, 4));
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Coin with a raised diamond on both sides. */
function coinGeometry(r: number, detail: number): THREE.BufferGeometry {
  const t = r * 0.2;
  const dia = (z: number, s: number): THREE.BufferGeometry => paint(new THREE.CylinderGeometry(r * 0.42, r * 0.5, r * 0.1, 4).rotateX((s * Math.PI) / 2).translate(0, 0, z), 0xfff0b8);
  return join([
    paint(new THREE.CylinderGeometry(r, r, t, detail).rotateX(Math.PI / 2), 0xf0a828),
    paint(new THREE.CylinderGeometry(r * 0.84, r * 0.84, t * 1.12, detail).rotateX(Math.PI / 2), 0xffcf4a),
    dia(t * 0.62, 1),
    dia(-t * 0.62, -1),
  ]);
}

const tube = (r: number, len: number, seg: number, color: number): THREE.BufferGeometry => paint(new THREE.CylinderGeometry(r, r, len, seg), color);

/** Upgrade parts, about 0.8 m across. */
function partGeometry(part: PartId): THREE.BufferGeometry {
  const steel = 0xb8c0d4;
  const dark = 0x4a4660;
  const red = 0xe8483a;
  const out: THREE.BufferGeometry[] = [];
  switch (part) {
    case 'engine':
      out.push(box(0.74, 0.34, 0.42, 0, -0.08, 0, steel), box(0.66, 0.2, 0.34, 0, -0.33, 0, dark), box(0.7, 0.15, 0.3, 0, 0.17, 0, red), box(0.56, 0.03, 0.08, 0, 0.26, 0, 0xffe2a8));
      for (let i = 0; i < 4; i++) {
        const x = -0.26 + i * 0.173;
        out.push(tube(0.045, 0.3, 8, 0xffb04a).rotateX(1.15).translate(x, 0.05, 0.3), tube(0.035, 0.09, 6, dark).translate(x, 0.29, 0.08));
      }
      out.push(tube(0.16, 0.06, 14, dark).rotateZ(Math.PI / 2).translate(-0.42, -0.1, 0), tube(0.09, 0.06, 12, 0xffb04a).rotateZ(Math.PI / 2).translate(-0.43, 0.13, 0.05));
      break;
    case 'turbo':
      out.push(paint(new THREE.TorusGeometry(0.24, 0.115, 8, 16, Math.PI * 1.75), steel), paint(new THREE.CylinderGeometry(0.2, 0.13, 0.2, 14).rotateX(Math.PI / 2).translate(0, 0, 0.13), 0xe0e6f2), paint(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 14).rotateX(Math.PI / 2).translate(0, 0, 0.225), 0x2a2440), box(0.2, 0.2, 0.24, 0.3, -0.2, 0, steel));
      for (let i = 0; i < 8; i++) out.push(box(0.02, 0.13, 0.03, 0, 0.07, 0, 0xffb04a).rotateZ((i / 8) * Math.PI * 2).translate(0, 0, 0.245));
      out.push(paint(new THREE.TorusGeometry(0.2, 0.1, 8, 14).translate(0, 0, -0.3), 0xa85a30), tube(0.1, 0.22, 10, dark).rotateX(Math.PI / 2).translate(0, 0, -0.14));
      break;
    case 'suspension': {
      class Coil extends THREE.Curve<THREE.Vector3> {
        constructor() {
          super();
        }
        override getPoint(t: number, v = new THREE.Vector3()): THREE.Vector3 {
          const a = t * Math.PI * 2 * 5;
          return v.set(Math.cos(a) * 0.19, -0.27 + t * 0.56, Math.sin(a) * 0.19);
        }
      }
      out.push(paint(new THREE.TubeGeometry(new Coil(), 90, 0.036, 6), red), tube(0.09, 0.5, 12, 0xffb04a).translate(0, -0.18, 0), tube(0.035, 0.5, 8, 0xe0e6f2).translate(0, 0.25, 0), tube(0.24, 0.05, 14, dark).translate(0, 0.32, 0), tube(0.24, 0.05, 14, dark).translate(0, -0.3, 0), paint(new THREE.TorusGeometry(0.07, 0.03, 6, 12).translate(0, -0.48, 0), steel), paint(new THREE.TorusGeometry(0.07, 0.03, 6, 12).translate(0, 0.52, 0), steel));
      break;
    }
    case 'tyres':
      out.push(paint(new THREE.TorusGeometry(0.33, 0.15, 10, 22), 0x2c2838));
      for (let i = 0; i < 22; i++) out.push(box(0.07, 0.05, 0.26, 0, 0.475, 0, 0x3c3650).rotateZ((i / 22) * Math.PI * 2));
      out.push(tube(0.22, 0.16, 16, steel).rotateX(Math.PI / 2), tube(0.07, 0.2, 10, 0xffb04a).rotateX(Math.PI / 2));
      for (let i = 0; i < 5; i++) out.push(box(0.055, 0.2, 0.18, 0, 0.12, 0, 0xe0e6f2).rotateZ((i / 5) * Math.PI * 2));
      break;
    case 'brakes':
      out.push(tube(0.42, 0.05, 28, 0xc8d0e0).rotateX(Math.PI / 2), tube(0.2, 0.14, 16, dark).rotateX(Math.PI / 2), tube(0.06, 0.17, 10, 0xffb04a).rotateX(Math.PI / 2));
      for (let i = 0; i < 18; i++) out.push(tube(0.022, 0.056, 6, 0x5a5670).rotateX(Math.PI / 2).translate(0.26 + (i % 2) * 0.09, 0, 0).rotateZ((i / 18) * Math.PI * 2));
      out.push(box(0.17, 0.42, 0.2, 0.36, 0.08, 0, red), box(0.03, 0.2, 0.205, 0.38, 0.08, 0, 0xfff4e0));
      break;
    default:
      for (const z of [-0.2, 0.2]) out.push(tube(0.032, 0.95, 8, 0xffb04a).rotateZ(Math.PI / 2).translate(0, -0.22, z), tube(0.032, 0.42, 8, 0xffb04a).translate(-0.15, 0, z), tube(0.032, 0.5, 8, 0xffb04a).rotateZ(-0.7).translate(0.17, 0.0, z), tube(0.032, 0.34, 8, 0xffb04a).rotateZ(Math.PI / 2).translate(-0.02, 0.19, z), tube(0.03, 0.46, 8, 0xffb04a).rotateZ(0.75).translate(-0.3, -0.03, z));
      for (const [x, y] of [[-0.46, -0.22], [0.46, -0.22], [-0.17, 0.19], [0.14, 0.19], [0.0, -0.22]] as const) out.push(tube(0.032, 0.42, 8, steel).rotateX(Math.PI / 2).translate(x, y, 0));
  }
  return join(out);
}

interface Bit {
  p: THREE.Vector3;
  v: THREE.Vector3;
  w: number;
  a: number;
  s: number;
  life: number;
}

export class CrateScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);
  /** Seconds since the opening began; -1 = closed. */
  private open = -1;
  private burstS = 0;
  private t = 0;
  private tier: Tier = 'common';
  private locked = false;
  private readonly calm: boolean;
  private readonly crate = new THREE.Group();
  private readonly walls: Array<{ hinge: THREE.Group; ax: number; az: number; ry: number }> = [];
  private readonly lid = new THREE.Group();
  private readonly straps: THREE.Group[] = [];
  private readonly glow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly rays: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly flash: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly lamp: THREE.PointLight;
  private readonly wood: THREE.MeshStandardMaterial;
  private readonly mark: THREE.MeshStandardMaterial;
  private readonly prize = new THREE.Group();
  private prizeOwn: Array<{ dispose(): void }> = [];
  private prizeSpin = 1;
  private prizeYaw = 0;
  private readonly chips: THREE.InstancedMesh;
  private readonly chipBits: Bit[] = [];
  private readonly coins: THREE.InstancedMesh;
  private readonly coinBits: Bit[] = [];
  private readonly dust: THREE.InstancedMesh;
  private readonly own: Array<{ dispose(): void }> = [];
  private readonly r = new Rng(31);
  /** Low screens (phones): the prize sits lower and smaller, clear of its name. */
  short = false;
  private aspect = 0;
  private shiftX = 0;
  private burst = false;
  /** Called at each knock (0, 1, 2...) and at the burst (-1). */
  onBeat: (k: number) => void = () => {};
  private beat = 0;

  constructor(o: { calm: boolean; low: boolean }) {
    this.calm = o.calm;
    const keep = <X extends { dispose(): void }>(x: X): X => {
      this.own.push(x);
      return x;
    };
    // Dusk behind, turntable below
    const bg = document.createElement('canvas');
    bg.width = 4;
    bg.height = 256;
    const g = bg.getContext('2d');
    if (g) {
      const l = g.createLinearGradient(0, 0, 0, 256);
      for (const [at, c] of [[0, '#160b30'], [0.42, '#4a2068'], [0.68, '#c04a5e'], [0.76, '#ff9a4a'], [0.765, '#24143c'], [1, '#150b26']] as const) l.addColorStop(at, c);
      g.fillStyle = l;
      g.fillRect(0, 0, 4, 256);
    }
    const bt = keep(new THREE.CanvasTexture(bg));
    bt.colorSpace = THREE.SRGBColorSpace;
    this.scene.background = bt;
    this.scene.add(new THREE.HemisphereLight(0xffdcc4, 0x4a2a78, 1.7));
    const sun = new THREE.DirectionalLight(0xffd8a8, 3);
    sun.position.set(-3.5, 5.5, 4);
    sun.castShadow = !o.low;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.normalBias = 0.03;
    sun.shadow.bias = -0.0004;
    Object.assign(sun.shadow.camera, { left: -3.5, right: 3.5, top: 3.5, bottom: -3, near: 1, far: 16 });
    const rim = new THREE.DirectionalLight(0xff5a8a, 2.2);
    rim.position.set(4, 2.4, -4);
    const fill = new THREE.DirectionalLight(0xffc8e8, 1.1);
    fill.position.set(2.5, 1.6, 6);
    this.scene.add(sun, rim, fill);
    const add = <M extends THREE.Material>(to: THREE.Object3D, geo: THREE.BufferGeometry, mat: M, shadow = true): THREE.Mesh<THREE.BufferGeometry, M> => {
      const m = new THREE.Mesh(keep(geo), mat);
      m.castShadow = shadow;
      m.receiveShadow = shadow;
      to.add(m);
      return m;
    };
    const plain = (color: number, p: THREE.MeshBasicMaterialParameters = {}): THREE.MeshBasicMaterial => keep(new THREE.MeshBasicMaterial({ color, ...p }));
    const additive = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0 } as const;
    const disc = add(this.scene, new THREE.CylinderGeometry(2.35, 2.5, 0.16, 48), keep(new THREE.MeshStandardMaterial({ color: 0x2a2140, roughness: 0.55, metalness: 0.25 })));
    disc.position.y = -0.08;
    const edge = add(this.scene, new THREE.TorusGeometry(2.42, 0.028, 6, 72).rotateX(Math.PI / 2), plain(METAL), false);
    edge.position.y = -0.005;

    // Crate
    this.wood = keep(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.72, metalness: 0.05 }));
    this.scene.add(this.crate);
    const floor = add(this.crate, join([box(W, 0.08, D, 0, 0.04, 0, FRAME)]), this.wood);
    floor.position.y = 0;
    const st = keep(stencil());
    const sm = keep(new THREE.MeshStandardMaterial({ map: st, emissiveMap: st, emissive: 0xffd88a, emissiveIntensity: 0.75, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.mark = sm;
    const long = keep(wall(W, H));
    const short = keep(wall(D - T, H));
    for (const [ry, dist, w] of [[0, D / 2, W], [Math.PI, D / 2, W], [Math.PI / 2, W / 2, D], [-Math.PI / 2, W / 2, D]] as const) {
      const pivot = new THREE.Group();
      pivot.rotation.y = ry;
      pivot.position.set(Math.sin(ry) * (dist - T / 2), 0.05, Math.cos(ry) * (dist - T / 2));
      const hinge = new THREE.Group();
      pivot.add(hinge);
      this.crate.add(pivot);
      const m = new THREE.Mesh(w === W ? long : short, this.wood);
      m.castShadow = m.receiveShadow = true;
      hinge.add(m);
      const s = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.72, 0.72)), sm);
      s.position.set(0, H / 2, T * 0.25 + 0.006);
      hinge.add(s);
      this.walls.push({ hinge, ax: 1, az: 0, ry });
    }
    add(this.lid, lidGeometry(), this.wood);
    this.crate.add(this.lid);
    const sg = keep(strapGeometry());
    for (const x of [-0.42, 0.42]) {
      const s = new THREE.Group();
      const m = new THREE.Mesh(sg, this.wood);
      m.castShadow = true;
      s.add(m);
      s.position.x = x;
      this.crate.add(s);
      this.straps.push(s);
    }
    // Light inside, seen through the gaps
    this.glow = add(this.crate, new THREE.BoxGeometry(W - T * 1.6, H - 0.02, D - T * 1.6), plain(0xffc060), false);
    this.glow.position.y = H / 2 + 0.06;
    this.lamp = new THREE.PointLight(0xffc060, 0, 7, 1.6);
    this.lamp.position.set(0, 0.9, 0);
    this.scene.add(this.lamp);

    // Burst: light rays, a ring on the floor, a flash
    const rg: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 11; i++) {
      const s = new THREE.Shape();
      const w = 0.07 + 0.07 * ((i * 7) % 3);
      s.moveTo(0, 0);
      s.lineTo(-w * 4, 4);
      s.lineTo(w * 4, 4);
      rg.push(new THREE.ShapeGeometry(s).rotateZ((i / 11) * Math.PI * 2 + 0.2 * ((i * 5) % 3)));
    }
    const rays = join(rg);
    const rp = rays.getAttribute('position');
    const rc = new Float32Array(rp.count * 3);
    for (let i = 0; i < rp.count; i++) rc.fill(Math.hypot(rp.getX(i), rp.getY(i)) < 0.5 ? 1 : 0, i * 3, i * 3 + 3);
    rays.setAttribute('color', new THREE.BufferAttribute(rc, 3));
    this.rays = add(this.scene, rays, plain(0xffffff, { ...additive, vertexColors: true }), false);
    this.ring = add(this.scene, new THREE.RingGeometry(0.86, 1, 56).rotateX(-Math.PI / 2), plain(0xffffff, additive), false);
    this.ring.position.y = 0.02;
    // Soft round light: white in the middle, nothing at the edge
    const fg = new THREE.CircleGeometry(1, 40);
    const fp = fg.getAttribute('position');
    const fc = new Float32Array(fp.count * 3);
    fc.fill(1, 0, 3);
    fg.setAttribute('color', new THREE.BufferAttribute(fc, 3));
    this.flash = add(this.scene, fg, plain(0xffffff, { ...additive, vertexColors: true, depthTest: false }), false);
    this.flash.position.set(0, 0.8, 0);
    this.scene.add(this.prize);
    this.prize.visible = false;

    const bits = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number): THREE.InstancedMesh => {
      const m = new THREE.InstancedMesh(keep(geo), mat, n);
      m.frustumCulled = false;
      m.count = 0;
      this.scene.add(m);
      return m;
    };
    this.chips = bits(new THREE.BoxGeometry(0.2, 0.045, 0.03), keep(new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.7 })), o.low ? 40 : 84);
    this.coins = bits(coinGeometry(0.1, 10), keep(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.34, metalness: 0.45 })), o.low ? 60 : 130);
    this.coins.castShadow = !o.low;
    this.dust = bits(new THREE.OctahedronGeometry(0.016), plain(0xffe0a8, { transparent: true, opacity: 0.8 }), o.low ? 18 : 42);
    this.dust.count = this.dust.instanceMatrix.count;
    this.reset(false);
  }

  /** Closed crate again. `locked`: nothing to open right now, the light is out. */
  reset(locked: boolean): void {
    this.locked = locked;
    this.open = -1;
    this.burst = false;
    this.beat = 0;
    this.tier = 'common';
    this.clearPrize();
    this.chips.count = 0;
    this.coins.count = 0;
    this.lid.visible = true;
    for (const s of this.straps) s.visible = true;
    this.wood.color.setHex(locked ? 0x8a86a0 : 0xffffff);
    this.mark.emissiveIntensity = locked ? 0.03 : 0.75;
    this.mark.color.setHex(locked ? 0x6a6480 : 0xffffff);
  }

  get opening(): boolean {
    return this.open >= 0 && !this.burst;
  }

  /** Shakes, then bursts. Rarer prizes make it wait longer. */
  start(tier: Tier, model: PrizeModel): void {
    this.reset(false);
    this.tier = tier;
    this.build(model);
    this.open = 0;
    this.burstS = (this.calm ? 0.5 : C.shakeS) + C.tiers[tier].extraS;
  }

  /** Any key while it shakes: open now. */
  hurry(): void {
    if (this.opening) this.open = Math.max(this.open, this.burstS - 0.12);
  }

  private clearPrize(): void {
    for (const x of this.prizeOwn) x.dispose();
    this.prizeOwn = [];
    this.prize.clear();
    this.prize.visible = false;
  }

  private build(m: PrizeModel): void {
    const std = (p: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial => {
      const k = new THREE.MeshStandardMaterial(p);
      this.prizeOwn.push(k);
      return k;
    };
    const put = (g: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh => {
      this.prizeOwn.push(g);
      const k = new THREE.Mesh(g, mat);
      k.castShadow = true;
      this.prize.add(k);
      return k;
    };
    this.prizeSpin = 1;
    this.prizeYaw = -0.6;
    this.prize.userData['s'] = 1;
    this.coinBits.length = 0;
    switch (m.kind) {
      case 'coins': {
        put(coinGeometry(0.46, 28), std({ vertexColors: true, flatShading: true, roughness: 0.3, metalness: 0.5 }));
        this.prizeSpin = 1.7;
        const n = Math.min(this.coins.instanceMatrix.count, m.count);
        for (let i = 0; i < n; i++) this.coinBits.push(this.fly(1.3, 4.4, 0.8 + this.r.range(0, 0.5)));
        break;
      }
      case 'car': {
        const car = new CarVisual(m.carId, m.look);
        this.prizeOwn.push(car);
        const w = getCarDef(m.carId).wheels[0];
        const s = 0.54;
        car.root.scale.setScalar(s);
        car.root.position.y = -0.3 - (w ? w.pos.y - w.restLength - w.radius : -0.6) * s;
        this.prize.add(car.root);
        this.prizeSpin = 0.62;
        this.prizeYaw = -1.25;
        break;
      }
      case 'rim': {
        const metal = std({ color: 0xe8ecf6, roughness: 0.34, metalness: 0.45, side: THREE.DoubleSide });
        const rim = buildRim(m.rimId, metal, 0.72, 1);
        this.prize.userData['s'] = 0.88;
        rim.traverse((o) => {
          if (o instanceof THREE.Mesh) this.prizeOwn.push(o.geometry as THREE.BufferGeometry);
        });
        rim.position.z = 0.13;
        this.prize.add(rim);
        put(new THREE.TorusGeometry(0.6, 0.13, 10, 34).scale(1, 1, 1.25), std({ color: 0x25202f, roughness: 0.9, flatShading: true }));
        put(new THREE.CylinderGeometry(0.5, 0.5, 0.02, 30).rotateX(Math.PI / 2).translate(0, 0, -0.06), std({ color: 0x3a3450, roughness: 0.8 }));
        break;
      }
      default:
        put(partGeometry(m.part), std({ vertexColors: true, flatShading: true, roughness: 0.42, metalness: 0.25 })).scale.setScalar(m.part === 'suspension' ? 0.98 : m.part === 'tyres' ? 1.05 : 1.35);
    }
  }

  private fly(out: number, up: number, y: number): Bit {
    const a = this.r.range(0, Math.PI * 2);
    const v = this.r.range(0.35, 1) * out;
    return { p: new THREE.Vector3(Math.cos(a) * 0.2, y, Math.sin(a) * 0.2), v: new THREE.Vector3(Math.cos(a) * v, this.r.range(0.55, 1) * up, Math.sin(a) * v), w: this.r.range(-9, 9), a: this.r.range(0, 6), s: this.r.range(0.75, 1.25), life: 9 };
  }

  private explode(): void {
    this.burst = true;
    this.onBeat(-1);
    this.prize.visible = true;
    const c = new THREE.Color(C.tiers[this.tier].color);
    const cols = [new THREE.Color(PLANK[0]), new THREE.Color(PLANK[2]), new THREE.Color(METAL), c, new THREE.Color(0xfff4e0)];
    const n = Math.round(this.chips.instanceMatrix.count * C.tiers[this.tier].chips);
    this.chipBits.length = 0;
    for (let i = 0; i < n; i++) {
      const b = this.fly(3, 5.4, 0.6);
      b.life = this.r.range(1.1, 2.2);
      this.chipBits.push(b);
      this.chips.setColorAt(i, cols[i % cols.length] ?? c);
    }
    this.chips.count = n;
    if (this.chips.instanceColor) this.chips.instanceColor.needsUpdate = true;
    this.coins.count = this.coinBits.length;
  }

  update(dt: number, aspect: number, shift: number): void {
    this.t += dt;
    if (this.open >= 0) this.open += dt;
    if (this.opening && this.open >= this.burstS) this.explode();
    const t = this.t;
    const T1 = C.tiers[this.tier];
    const col = _c.setHex(this.opening || this.burst ? T1.color : 0xffc060);
    const since = this.burst ? this.open - this.burstS : -1;

    // Shaking: three hops, each stronger, the buckles spring open one by one
    let hop = 0;
    let rock = 0;
    let squash = 1;
    let bright = this.locked ? 0.02 : 0.5 + 0.22 * Math.sin(t * 2.4);
    if (this.opening) {
      const beats = this.calm ? 1 : C.beats + (T1.extraS > 0.3 ? 1 : 0);
      const last = 0.24;
      const each = (this.burstS - last) / beats;
      const k = Math.min(beats - 1, Math.floor(this.open / each));
      const u = Math.min(1, (this.open - k * each) / each);
      if (k >= this.beat && u > 0.05) {
        this.beat = k + 1;
        this.onBeat(k);
      }
      const amp = (0.35 + (0.65 * (k + 1)) / beats) * (this.calm ? 0.2 : 1);
      const live = this.open < this.burstS - last;
      hop = live ? Math.sin(Math.min(1, u / 0.62) * Math.PI) * 0.16 * amp : 0;
      rock = live ? Math.sin(u * 46) * 0.085 * amp * (1 - u) : 0;
      const end = clamp01((this.open - this.burstS + last) / last);
      squash = 1 - 0.13 * smooth(end);
      bright = 0.5 + 1.1 * (this.open / this.burstS) + 1.4 * end;
      this.straps.forEach((s, i) => (s.visible = !(k > i || (k === i && u > 0.35 && beats > i + 1))));
    }
    this.crate.position.y = hop + (this.open < 0 && !this.locked && !this.calm ? 0.02 + 0.02 * Math.sin(t * 1.9) : 0);
    this.crate.rotation.set(rock * 0.5, C.yaw + (this.open < 0 ? Math.sin(t * 0.45) * 0.28 : 0), rock);
    this.crate.scale.set(2 - squash, squash, 2 - squash);
    this.glow.material.color.copy(col).multiplyScalar(this.burst ? Math.max(0.25, 2.4 - since * 1.6) : bright);
    this.glow.visible = !this.burst || since < 0.25;
    this.lamp.color.copy(col);
    this.lamp.intensity = this.burst ? 5 + 22 * Math.exp(-since * 3) : this.locked ? 0 : bright * 2.2;

    // Lid and walls
    if (since >= 0) {
      const k = Math.min(1, since / 0.95);
      this.lid.position.set(-0.7 * since * 1.5, H + 0.06 + 5.6 * since - 4.9 * since * since, -1.9 * since);
      this.lid.rotation.set(-since * 7, since * 2, since * 4.4);
      this.lid.visible = this.lid.position.y > -1.2 && since < 1.6;
      const fall = Math.min(1, k * 1.9);
      const bounce = fall < 1 ? fall * fall : 1 - 0.09 * Math.sin(Math.min(1, (k * 1.9 - 1) / 0.9) * Math.PI);
      for (const w of this.walls) w.hinge.rotation.x = bounce * 1.5;
      for (const s of this.straps) s.visible = false;
    } else {
      this.lid.position.set(0, H + 0.06 + (this.opening ? Math.max(0, hop * 0.35) : 0), 0);
      this.lid.rotation.set(0, 0, rock * 0.4);
      for (const w of this.walls) w.hinge.rotation.x = 0;
    }

    // Prize: up out of the box, then it turns in the light
    if (since >= 0) {
      const u = since / 0.62;
      const k = pop(u);
      this.prize.position.set(0, 0.3 + 0.82 * k + (u > 1 && !this.calm ? 0.035 * Math.sin((since - 0.62) * 2) : 0), 0);
      this.prize.scale.setScalar(Math.max(0.01, k) * Number(this.prize.userData['s'] ?? 1));
      this.prize.rotation.y = this.prizeYaw + (this.calm ? 0.7 : since * this.prizeSpin + (1 - smooth(u)) * 7);
    }
    const cam = this.camera;
    this.rays.visible = since >= 0;
    if (since >= 0) {
      this.rays.position.copy(this.prize.position);
      this.rays.position.z -= 0.6;
      this.rays.quaternion.copy(cam.quaternion);
      this.rays.rotateZ(this.calm ? 0 : t * 0.22);
      this.rays.material.color.copy(col);
      this.rays.material.opacity = T1.rays * smooth(since * 2.2);
      const rk = since / 0.75;
      this.ring.visible = rk < 1;
      this.ring.scale.setScalar(0.4 + 2.6 * Math.sqrt(clamp01(rk)));
      this.ring.material.color.copy(col);
      this.ring.material.opacity = 0.9 * (1 - rk);
      this.flash.visible = since < 0.32;
      this.flash.quaternion.copy(cam.quaternion);
      this.flash.scale.setScalar(1.6 + since * 14);
      this.flash.material.color.copy(col);
      this.flash.material.opacity = this.calm ? 0 : 1.4 * (1 - since / 0.32);
    } else this.ring.visible = this.flash.visible = false;

    this.moveBits(dt);
    // Specks in the light
    for (let i = 0; i < this.dust.count; i++) {
      const f = (i * 0.61803) % 1;
      const a = f * 40 + t * (0.1 + 0.12 * f);
      const y = ((i * 0.37 + t * (0.05 + 0.07 * f)) % 1) * 2.4;
      const s = (0.4 + f) * Math.sin(Math.min(1, y / 2.4) * Math.PI);
      _m.makeScale(s, s, s).setPosition(Math.cos(a) * (0.9 + 1.3 * f), y, Math.sin(a) * (0.9 + 1.3 * f));
      this.dust.setMatrixAt(i, _m);
    }
    this.dust.instanceMatrix.needsUpdate = true;

    // Camera: leans in while it shakes, kicked back by the burst
    const inn = this.opening ? smooth(this.open / this.burstS) : 0;
    const kick = since >= 0 && !this.calm ? Math.exp(-since * 5) * Math.sin(since * 40) * 0.05 : 0;
    const far = Math.max(1, 1.25 / aspect);
    const down = this.short && since >= 0 ? smooth(since * 2) : 0;
    const dist = (5.45 - 0.7 * inn + (since >= 0 ? 0.25 * smooth(since * 2) : 0) + 0.7 * down) * far;
    cam.position.set(Math.sin(0.12) * dist + kick, 1.55 - 0.15 * inn + kick, Math.cos(0.12) * dist);
    cam.lookAt(0, since >= 0 ? 0.72 + 0.2 * smooth(since * 2) + 0.2 * down : 0.72, 0);
    if (this.aspect !== aspect || this.shiftX !== shift) {
      this.aspect = aspect;
      this.shiftX = shift;
      cam.aspect = aspect;
      cam.setViewOffset(1000 * aspect, 1000, shift * 1000 * aspect, 0, 1000 * aspect, 1000);
    }
  }

  private moveBits(dt: number): void {
    const run = (mesh: THREE.InstancedMesh, list: Bit[], floor: number, fade: boolean, lie: number): void => {
      if (!this.burst || mesh.count === 0) return;
      for (let i = 0; i < mesh.count; i++) {
        const b = list[i];
        if (!b) continue;
        b.v.y -= 9.8 * dt;
        b.p.addScaledVector(b.v, dt);
        const on = Math.hypot(b.p.x, b.p.z) < 2.4;
        if (b.p.y < floor && on && b.v.y < 0) {
          b.p.y = floor;
          b.v.set(b.v.x * 0.55, Math.abs(b.v.y) > 1 ? -b.v.y * 0.34 : 0, b.v.z * 0.55);
          b.w *= 0.45;
        }
        b.a += b.w * dt;
        b.life -= fade ? dt : 0;
        const s = b.s * (fade ? clamp01(b.life * 3) : 1);
        const rest = b.p.y <= floor + 0.001 && b.v.y === 0;
        if (rest) _q.setFromEuler(_e.set(lie, lie ? 0 : b.a, lie ? b.a : 0));
        else _q.setFromEuler(_e.set(b.a, b.a * 0.7, b.a * 0.4));
        _m.compose(_p.copy(b.p), _q, _s.setScalar(Math.max(0.0001, s)));
        mesh.setMatrixAt(i, _m);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
    run(this.chips, this.chipBits, 0.03, true, 0);
    run(this.coins, this.coinBits, 0.022, false, Math.PI / 2);
  }

  render(r: THREE.WebGLRenderer): void {
    r.render(this.scene, this.camera);
  }

  dispose(): void {
    this.clearPrize();
    this.chips.dispose();
    this.coins.dispose();
    this.dust.dispose();
    for (const x of this.own) x.dispose();
  }
}
