// A low-poly driver with joints: race suit, head and props built from a few flat-shaded solids. Faces +Z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { channel, N_CH, type Mood } from './acts';

export type HeadKind = 'roxy' | 'silas' | 'wren' | 'juno' | 'greta' | 'helmet' | 'short' | 'bun' | 'beard' | 'cap';

export interface FigureLook {
  head: HeadKind;
  skin: number;
  hair: number;
  /** Suit, second colour, belt / boots. */
  suit: number;
  trim: number;
  dark: number;
  height: number;
  /** Shoulder width factor. */
  build: number;
}

const _c = new THREE.Color();
const THIGH = 0.43;
const SHIN = 0.43;
const HIP_Y = 0.92;
const D = Math.PI / 180;

/** One coloured piece. */
function piece(g: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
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

/** A tapered prism between two rings (rx, rz at y0 and y1). */
function taper(sides: number, y0: number, rx0: number, rz0: number, y1: number, rx1: number, rz1: number, x = 0, z = 0): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1, 1, 1, sides, 1);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const top = p.getY(i) > 0;
    p.setXYZ(i, x + p.getX(i) * (top ? rx1 : rx0), top ? y1 : y0, z + p.getZ(i) * (top ? rz1 : rz0));
  }
  return g;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const ball = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, detail = 0): THREE.BufferGeometry => new THREE.IcosahedronGeometry(r, detail).scale(sx, sy, sz).translate(x, y, z);
/** A pointed tuft of hair from a to b. */
function spike(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number): THREE.BufferGeometry {
  const dir = new THREE.Vector3(bx - ax, by - ay, bz - az);
  const g = new THREE.ConeGeometry(r, dir.length(), 4).translate(0, dir.length() / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  return g.translate(ax, ay, az);
}

const mergeAll = (list: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const g = mergeGeometries(list, false) as THREE.BufferGeometry | null;
  for (const x of list) x.dispose();
  if (!g) throw new Error('figure: merge failed');
  return g;
};

const INK = 0x15101f;

/** Head shapes; the origin is the top of the neck. */
function headPieces(l: FigureLook): THREE.BufferGeometry[] {
  const s = l.skin;
  const h = l.hair;
  const P = piece;
  if (l.head === 'helmet') {
    return [
      P(ball(0.165, 0, 0.15, 0, 1, 1.05, 1.1, 1), l.suit),
      P(taper(8, 0.0, 0.12, 0.14, 0.1, 0.155, 0.175, 0, 0.012), l.trim),
      P(taper(8, 0.115, 0.158, 0.178, 0.215, 0.15, 0.17, 0, 0.014), 0x140c22), // visor band
      P(box(0.05, 0.02, 0.34, 0, 0.318, -0.01), l.trim),
      P(box(0.2, 0.018, 0.09, 0, 0.226, 0.145).rotateX(0), l.trim),
    ];
  }
  const out = [
    P(taper(7, -0.02, 0.052, 0.052, 0.06, 0.056, 0.056), s),
    P(taper(8, 0.03, 0.062, 0.07, 0.11, 0.098, 0.105, 0, 0.008), s), // jaw
    P(taper(8, 0.11, 0.098, 0.105, 0.245, 0.1, 0.108, 0, 0.004), s),
    P(ball(0.1, 0, 0.245, 0, 1, 0.55, 1.05), s),
    P(box(0.022, 0.04, 0.03, 0, 0.128, 0.118), s), // nose
    P(box(0.02, 0.045, 0.03, 0.103, 0.14, 0), s),
    P(box(0.02, 0.045, 0.03, -0.103, 0.14, 0), s),
  ];
  const cap = (r = 0.112, y = 0.215): void => void out.push(P(ball(r, 0, y, -0.018, 1.02, 0.86, 1.06, 1), h));
  switch (l.head) {
    case 'roxy':
      cap(0.115, 0.2);
      out.push(P(box(0.225, 0.1, 0.06, 0, 0.12, -0.085), h), P(taper(6, -0.03, 0.085, 0.03, 0.12, 0.112, 0.05, 0, -0.095), h));
      for (const [x, z, r] of [[-0.075, 0.02, 1], [-0.03, 0.05, 1.15], [0.03, 0.045, 1.2], [0.08, 0.02, 1]] as const) out.push(P(spike(x, 0.25, z * 0.4, x * 1.6, 0.25 + 0.11 * r, z, 0.05), x > 0 ? 0xff5a4a : h));
      out.push(P(taper(9, 0.196, 0.113, 0.122, 0.226, 0.112, 0.12, 0, 0.0), 0xffd166), P(box(0.17, 0.045, 0.03, 0, 0.212, 0.114), 0x2a2140), P(box(0.006, 0.05, 0.01, 0.062, 0.09, 0.103).rotateZ(-0.3), 0xfff4e0));
      break;
    case 'silas':
      cap(0.113, 0.212);
      out.push(P(spike(0.07, 0.235, 0.07, -0.09, 0.285, 0.075, 0.05), h), P(spike(0.08, 0.25, 0.03, -0.1, 0.3, 0.03, 0.055), h), P(taper(8, 0.12, 0.103, 0.05, 0.22, 0.108, 0.06, 0, -0.06), 0xb8c4dc));
      out.push(...glasses(INK));
      break;
    case 'wren':
      cap(0.116, 0.205);
      out.push(P(spike(-0.065, 0.24, -0.01, -0.115, 0.375, 0.0, 0.052), h), P(spike(0.065, 0.24, -0.01, 0.115, 0.375, 0.0, 0.052), 0xc45a1a));
      out.push(P(box(0.19, 0.03, 0.04, 0, 0.232, 0.095), h), P(taper(7, 0.0, 0.1, 0.045, 0.16, 0.116, 0.06, 0, -0.075), h));
      for (const x of [-0.052, -0.04, 0.04, 0.052]) out.push(P(box(0.008, 0.008, 0.006, x, x * x > 0.002 ? 0.115 : 0.105, 0.108), 0xc4703a));
      break;
    case 'juno':
      cap(0.108, 0.2);
      out.push(P(spike(0.0, 0.23, 0.03, 0.075, 0.375, 0.09, 0.1), 0xb46aff), P(spike(-0.03, 0.24, 0, -0.01, 0.35, 0.06, 0.08), 0x8a3ae0), P(box(0.16, 0.04, 0.06, 0, 0.245, 0.07), 0xb46aff));
      out.push(P(new THREE.TorusGeometry(0.123, 0.013, 4, 9, Math.PI).translate(0, 0.165, 0), INK), P(box(0.035, 0.085, 0.08, 0.122, 0.15, 0), 0xffe14a), P(box(0.035, 0.085, 0.08, -0.122, 0.15, 0), 0xffe14a));
      break;
    case 'greta':
      for (const [x, y, z, r] of [[0, 0.275, -0.01, 0.075], [-0.07, 0.25, 0.02, 0.062], [0.07, 0.25, 0.02, 0.062], [-0.105, 0.19, -0.01, 0.058], [0.105, 0.19, -0.01, 0.058], [-0.1, 0.12, -0.03, 0.05], [0.1, 0.12, -0.03, 0.05], [0, 0.2, -0.09, 0.09], [-0.05, 0.13, -0.09, 0.065], [0.05, 0.13, -0.09, 0.065]] as const) out.push(P(ball(r, x, y, z), h));
      out.push(...glasses(0xe8362a), P(taper(7, -0.05, 0.1, 0.1, 0.02, 0.075, 0.08), 0xc79bff), P(box(0.05, 0.16, 0.02, 0.045, -0.12, 0.115).rotateZ(0.12), 0xc79bff));
      break;
    case 'bun':
      cap();
      out.push(P(ball(0.055, 0, 0.29, -0.085), h), P(box(0.19, 0.03, 0.04, 0, 0.24, 0.09), h));
      break;
    case 'beard':
      out.push(P(taper(8, 0.02, 0.06, 0.072, 0.095, 0.102, 0.112, 0, 0.012), h), P(ball(0.105, 0, 0.235, -0.02, 1, 0.62, 1.02, 1), h));
      break;
    case 'cap':
      out.push(P(ball(0.115, 0, 0.215, 0, 1, 0.75, 1.05, 1), l.trim), P(box(0.17, 0.015, 0.11, 0, 0.212, 0.145), l.trim), P(taper(8, 0.12, 0.104, 0.05, 0.2, 0.108, 0.06, 0, -0.06), h));
      break;
    default:
      cap();
      out.push(P(box(0.18, 0.035, 0.05, 0.01, 0.252, 0.082), h));
  }
  return out;
}

function glasses(color: number): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  for (const x of [-0.042, 0.042]) out.push(piece(box(0.066, 0.009, 0.01, x, 0.182, 0.121), color), piece(box(0.066, 0.009, 0.01, x, 0.142, 0.121), color), piece(box(0.009, 0.045, 0.01, x - 0.03, 0.162, 0.121), color), piece(box(0.009, 0.045, 0.01, x + 0.03, 0.162, 0.121), color));
  out.push(piece(box(0.02, 0.009, 0.01, 0, 0.17, 0.121), color), piece(box(0.008, 0.009, 0.12, 0.103, 0.17, 0.06), color), piece(box(0.008, 0.009, 0.12, -0.103, 0.17, 0.06), color));
  return out;
}

/** Mouths as small bars, one mesh per mood. */
const MOUTH: Record<Mood, ReadonlyArray<readonly [w: number, h: number, x: number, y: number, rot: number]>> = {
  smile: [[0.034, 0.009, 0, 0.066, 0], [0.024, 0.009, 0.026, 0.072, 0.55], [0.024, 0.009, -0.026, 0.072, -0.55]],
  grin: [[0.05, 0.02, 0.004, 0.071, 0.08], [0.02, 0.008, 0.036, 0.081, 0.7]],
  shout: [[0.052, 0.042, 0, 0.066, 0]],
  flat: [[0.048, 0.009, 0, 0.07, 0]],
  sad: [[0.034, 0.009, 0, 0.074, 0], [0.024, 0.009, 0.026, 0.068, -0.55], [0.024, 0.009, -0.026, 0.068, 0.55]],
};

export class Figure {
  readonly root = new THREE.Group();
  /** Right hand: cup or bottle go here. */
  readonly hand = new THREE.Group();
  readonly pose = new Float32Array(N_CH);
  /** Which way the winner stands (+1 = this driver's left, -1 = right, 0 = in front). */
  toWinner = 0;
  private readonly body = new THREE.Group();
  private readonly hips = new THREE.Group();
  private readonly spine = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly arms: Array<{ up: THREE.Group; low: THREE.Group; s: number }> = [];
  private readonly legs: Array<{ up: THREE.Group; low: THREE.Group; foot: THREE.Group; s: number }> = [];
  private readonly mouths = new Map<Mood, THREE.Mesh>();
  private readonly brows: THREE.Mesh[] = [];
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.78, metalness: 0 });
  private mood: Mood | null = null;

  constructor(l: FigureLook) {
    const { suit, trim, dark } = l;
    const w = l.build;
    const P = piece;
    const add = (to: THREE.Object3D, parts: THREE.BufferGeometry[]): THREE.Mesh => {
      const g = mergeAll(parts);
      this.geos.push(g);
      const m = new THREE.Mesh(g, this.mat);
      m.castShadow = true;
      m.receiveShadow = true;
      to.add(m);
      return m;
    };
    this.root.add(this.body);
    this.body.add(this.hips);
    this.hips.position.y = HIP_Y;
    add(this.hips, [P(taper(8, -0.09, 0.15 * w, 0.11, 0.06, 0.155 * w, 0.115), suit), P(taper(8, 0.045, 0.16 * w, 0.12, 0.09, 0.158 * w, 0.118), dark)]);
    this.hips.add(this.spine);
    this.spine.position.y = 0.07;
    add(this.spine, [
      P(taper(8, 0, 0.155 * w, 0.112, 0.27, 0.19 * w, 0.13), suit),
      P(taper(8, 0.27, 0.19 * w, 0.13, 0.43, 0.185 * w, 0.112), suit),
      P(taper(8, 0.43, 0.185 * w, 0.112, 0.485, 0.075, 0.07), trim),
      P(taper(8, 0.25, 0.1935 * w, 0.1335, 0.31, 0.1925 * w, 0.1315), trim), // chest band
      P(box(0.012, 0.25, 0.006, 0, 0.13, 0.128), dark), // zip
      P(box(0.085, 0.04, 0.006, 0.09 * w, 0.37, 0.124).rotateX(-0.02), 0xfff4e0),
    ]);
    this.spine.add(this.head);
    this.head.position.y = 0.475;
    this.head.scale.setScalar(l.head === 'helmet' ? 1.16 : 1.36);
    add(this.head, headPieces(l));
    if (l.head !== 'helmet') {
      for (const x of [-0.042, 0.042]) {
        add(this.head, [P(box(0.02, 0.026, 0.01, x, 0.158, 0.112), INK)]);
        const b = add(this.head, [P(box(0.052, 0.012, 0.012, 0, 0, 0), l.head === 'silas' || l.head === 'greta' ? 0x8a8496 : INK)]);
        b.position.set(x, 0.198, 0.112);
        this.brows.push(b);
      }
      for (const m of Object.keys(MOUTH) as Mood[]) {
        const mesh = add(this.head, MOUTH[m].map(([mw, mh, x, y, rot]) => P(box(mw, mh, 0.01, 0, 0, 0).rotateZ(rot).translate(x, y, 0.108), m === 'shout' ? 0x5a1020 : m === 'grin' ? 0xfff4e0 : INK)));
        mesh.castShadow = false;
        mesh.visible = false;
        this.mouths.set(m, mesh);
      }
    }
    for (const s of [1, -1]) {
      const up = new THREE.Group();
      up.rotation.order = 'ZXY';
      up.position.set(s * 0.215 * w, 0.4, 0);
      this.spine.add(up);
      add(up, [P(ball(0.072, 0, 0, 0, 1, 1, 1), trim), P(taper(6, -0.28, 0.046, 0.046, 0, 0.064, 0.064), suit)]);
      const low = new THREE.Group();
      low.position.y = -0.28;
      up.add(low);
      add(low, [P(taper(6, -0.22, 0.036, 0.036, 0.01, 0.048, 0.048), suit), P(taper(6, -0.235, 0.042, 0.042, -0.2, 0.042, 0.042), trim)]);
      add(low, [P(taper(6, -0.345, 0.042, 0.027, -0.23, 0.047, 0.034), l.head === 'helmet' ? dark : l.skin), P(box(0.024, 0.055, 0.028, 0, -0.262, 0.042), l.head === 'helmet' ? dark : l.skin)]);
      if (s < 0) {
        this.hand.position.y = -0.285;
        low.add(this.hand);
      }
      this.arms.push({ up, low, s });
      const leg = new THREE.Group();
      leg.position.set(s * 0.088 * w, -0.05, 0);
      leg.rotation.order = 'ZXY';
      this.hips.add(leg);
      add(leg, [P(taper(6, -THIGH, 0.062, 0.066, 0.02, 0.09, 0.094), suit), P(box(0.016, THIGH * 0.94, 0.045, 0, 0, 0).rotateZ(s * 0.066).translate(s * 0.07, -THIGH / 2, 0), trim)]);
      const shin = new THREE.Group();
      shin.position.y = -THIGH;
      leg.add(shin);
      add(shin, [P(taper(6, -SHIN + 0.09, 0.048, 0.052, 0.01, 0.063, 0.067), suit)]);
      const foot = new THREE.Group();
      foot.position.y = -SHIN + 0.05;
      shin.add(foot);
      add(foot, [P(box(0.095, 0.07, 0.24, 0, 0.0, 0.045), dark), P(box(0.1, 0.02, 0.25, 0, -0.035, 0.045), 0xfff4e0), P(taper(6, 0.02, 0.055, 0.06, 0.12, 0.055, 0.06), dark)]);
      this.legs.push({ up: leg, low: shin, foot, s });
    }
    this.root.scale.setScalar(l.height / 1.78);
    this.setMood('flat');
    this.apply();
  }

  setMood(m: Mood): void {
    if (m === this.mood) return;
    this.mood = m;
    for (const [k, mesh] of this.mouths) mesh.visible = k === m;
    const [tilt, y] = { smile: [0.05, 0.204], grin: [-0.16, 0.2], shout: [-0.3, 0.206], flat: [-0.04, 0.194], sad: [0.36, 0.202] }[m] as [number, number];
    this.brows.forEach((b, i) => {
      // Inner ends down = cross, up = sad.
      b.rotation.z = (i === 0 ? 1 : -1) * tilt;
      if (m === 'grin' && i === 0) b.position.y = y + 0.012;
      else b.position.y = y;
    });
  }

  /** Joints from `pose`. `hop` lifts the whole driver (m). */
  apply(hop = 0): void {
    const v = (c: Parameters<typeof channel>[0]): number => this.pose[channel(c)] ?? 0;
    const crouch = Math.max(0, Math.min(0.55, v('crouch')));
    this.body.position.set(v('side'), v('up') + hop - crouch, 0);
    this.body.rotation.y = v('turn') * D;
    this.spine.rotation.set(v('lean') * D, v('twist') * D, v('tilt') * D);
    const watch = v('winner') * this.toWinner;
    this.head.rotation.set(v('nod') * D, (v('look') + watch * 0.75) * D, v('cock') * D);
    this.spine.rotation.y += watch * 0.25 * D;
    for (const a of this.arms) {
      const k = a.s > 0 ? 'L' : 'R';
      a.up.rotation.set(-v(`${k}f`) * D, -a.s * v(`${k}r`) * D, a.s * v(`${k}o`) * D);
      a.low.rotation.x = -v(`${k}b`) * D;
    }
    // Feet stay on the ground: the knees take up the crouch.
    const len = THIGH + SHIN;
    const bend = Math.acos(Math.max(-1, Math.min(1, (len - crouch) / len)));
    for (const l of this.legs) {
      const k = l.s > 0 ? 'l' : 'r';
      const f = v(`${k}f`) * D;
      const kn = v(`${k}k`) * D;
      l.up.rotation.set(-bend - f, 0, l.s * v('spread') * D);
      l.low.rotation.x = 2 * bend + kn;
      l.foot.rotation.set(-bend + f - kn, 0, -l.s * v('spread') * D);
    }
  }

  dispose(): void {
    for (const g of this.geos) g.dispose();
    this.mat.dispose();
    this.root.removeFromParent();
  }
}

/** A cup on a small base; metal: 0 gold, 1 silver, 2 bronze. */
export function cupGeometry(metal: 0 | 1 | 2): THREE.BufferGeometry {
  const [a, b] = ([[0xffcf4a, 0xe89a1e], [0xe6ecf6, 0xa8b4cc], [0xe0935a, 0xa85a30]] as const)[metal];
  const h = metal === 0 ? 1 : 0.8;
  const g = mergeAll([
    piece(taper(8, 0, 0.055, 0.055, 0.05, 0.05, 0.05), 0x2a2140),
    piece(taper(8, 0.05, 0.034, 0.034, 0.13, 0.016, 0.016), b),
    piece(taper(8, 0.13, 0.03, 0.03, 0.22, 0.085, 0.085), a),
    piece(taper(8, 0.22, 0.085, 0.085, 0.33, 0.1, 0.1), a),
    piece(taper(8, 0.33, 0.108, 0.108, 0.35, 0.108, 0.108), b),
    piece(new THREE.TorusGeometry(0.05, 0.011, 4, 7, Math.PI).rotateZ(-Math.PI / 2).translate(0.09, 0.265, 0), b),
    piece(new THREE.TorusGeometry(0.05, 0.011, 4, 7, Math.PI).rotateZ(Math.PI / 2).translate(-0.09, 0.265, 0), b),
  ]);
  return g.scale(h, h, h);
}

export function bottleGeometry(): THREE.BufferGeometry {
  return mergeAll([
    piece(taper(8, 0, 0.052, 0.052, 0.2, 0.052, 0.052), 0x2de2e6),
    piece(taper(8, 0.2, 0.052, 0.052, 0.27, 0.02, 0.02), 0x2de2e6),
    piece(taper(8, 0.27, 0.02, 0.02, 0.36, 0.018, 0.018), 0xffd166),
    piece(taper(8, 0.06, 0.054, 0.054, 0.15, 0.054, 0.054), 0xfff4e0),
  ]);
}
