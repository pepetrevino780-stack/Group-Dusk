// A tray that buildings and landmarks put their parts on: solid parts, things that shine, word signs, glow
// points. Everything ends up in a few merged meshes. Local axes of a model: +Z faces the road, y up from the ground.
import * as THREE from 'three';
import type { Rng } from '../core/rng';
import type { Fluid } from './scenery';
import { box, type Painted } from './shapes';

/** Invented, generic words only. */
export const WORDS = [
  'NOODLES', 'PIZZA', 'TYRES', 'DINER', 'ARCADE', 'BAKERY', 'OPEN', 'MOTEL', 'JAZZ', '24H', 'HOTEL', 'GARAGE', 'MARKET', 'BOOKS', 'CAFE', 'MUSIC', 'CINEMA', 'TOWN HALL', 'LODGE', 'GAS', 'SALOON', 'STORE', 'SKI RENT', 'FLOWERS', 'FISH', 'SAWMILL', 'RADIO', 'BARBER',
  'BANK', 'SHERIFF', 'STATION', 'GOLD MINE', 'SUSHI', 'TAXI', 'CLUB', 'SURF', 'BAR', 'DOCKS', 'LAB', 'ICE CREAM', 'SEAFOOD', 'BOATS', 'RAMEN', 'KARAOKE', 'TOWER', 'PARKING', 'METRO', 'EXIT', 'BUNKER 09', 'DANGER', 'RESORT', 'BEACH CLUB',
] as const;
export type Word = (typeof WORDS)[number];
const TONES: readonly string[] = ['#2de2e6', '#ff4a5a', '#ffd166', '#ff8a3d', '#ff5ad0', '#ffe6a0', '#5affa0', '#7ab8ff', '#c88aff', '#ff5a5a'];
export const toneOf = (w: Word): string => TONES[WORDS.indexOf(w) % TONES.length] ?? '#ffd166';

/** Parts that turn or swing: their own small mesh. */
export interface Mover {
  parts: Painted[];
  /** World place and heading of the pivot. */
  m: THREE.Matrix4;
  kind: 'spinX' | 'spinY' | 'spinZ' | 'nod' | 'sway' | 'bob' | 'cable';
  speed: number;
  amount: number;
  /** Cable cars: the way they go (world metres), and where along it they start. */
  way?: THREE.Vector3;
  at?: number;
  shine?: boolean;
}

export interface Fall {
  m: THREE.Matrix4;
  w: number;
  h: number;
  out: number;
  ice: boolean;
  fluid?: Fluid | undefined;
}

interface Sign {
  word: Word;
  m: THREE.Matrix4;
  w: number;
  h: number;
  tall: boolean;
}

export class Kit {
  solid: Painted[] = [];
  light: Painted[] = [];
  readonly glows: number[] = [];
  readonly signs: Sign[] = [];
  readonly movers: Mover[] = [];
  readonly falls: Fall[] = [];
  readonly flags: number[] = [];
  readonly smoke: number[] = [];
  readonly rng: Rng;
  snow = false;
  private m = new THREE.Matrix4();
  private readonly stack: THREE.Matrix4[] = [];

  constructor(rng: Rng) {
    this.rng = rng;
  }

  /** Runs `f` with its origin moved and turned. */
  at(x: number, y: number, z: number, yaw: number, f: () => void, scale = 1): this {
    this.stack.push(this.m.clone());
    this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(scale, scale, scale)));
    f();
    this.m = this.stack.pop() ?? new THREE.Matrix4();
    return this;
  }

  add(color: number, ...gs: THREE.BufferGeometry[]): this {
    for (const g of gs) this.solid.push([g.applyMatrix4(this.m), color]);
    return this;
  }

  /** Lit from inside, whatever the sun does. */
  shine(color: number, ...gs: THREE.BufferGeometry[]): this {
    for (const g of gs) this.light.push([g.applyMatrix4(this.m), color]);
    return this;
  }

  /** A finished model with its own corner colours. */
  raw(g: THREE.BufferGeometry): this {
    this.solid.push([g.applyMatrix4(this.m), -1]);
    return this;
  }

  box(color: number, w: number, h: number, d: number, x = 0, y = 0, z = 0): this {
    return this.add(color, box(w, h, d, x, y, z));
  }

  glow(x: number, y: number, z: number, size: number, color: number, k = 1): this {
    const v = new THREE.Vector3(x, y, z).applyMatrix4(this.m);
    const c = new THREE.Color(color).multiplyScalar(k);
    this.glows.push(v.x, v.y, v.z, size, c.r, c.g, c.b);
    return this;
  }

  /** A flat panel facing +Z (or turned by yaw). */
  pane(color: number, w: number, h: number, x: number, y: number, z: number, yaw = 0, lit = false): this {
    const g = new THREE.PlaneGeometry(w, h).rotateY(yaw).translate(x, y, z);
    return lit ? this.shine(color, g) : this.add(color, g);
  }

  sign(word: Word, w: number, h: number, x: number, y: number, z: number, yaw = 0, tall = false): this {
    const m = this.m.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1)));
    this.signs.push({ word, m, w, h, tall });
    // Tall neon hangs over the pavement: bright enough to shine on a wet road
    this.glow(x, y, z, tall ? 4.2 : Math.min(5, 1.6 + w * 0.5), new THREE.Color(toneOf(word)).getHex(), tall ? 0.62 : 0.5);
    return this;
  }

  move(kind: Mover['kind'], x: number, y: number, z: number, speed: number, amount: number, parts: Painted[], o: { yaw?: number; way?: THREE.Vector3; at?: number; shine?: boolean } = {}): this {
    const m = this.m.clone().multiply(new THREE.Matrix4().makeRotationY(o.yaw ?? 0).setPosition(x, y, z));
    const way = o.way?.clone().transformDirection(this.m).multiplyScalar(o.way.length());
    this.movers.push({ parts, m, kind, speed, amount, ...(way ? { way } : {}), at: o.at ?? 0, shine: o.shine ?? false });
    return this;
  }

  fall(x: number, y: number, z: number, w: number, h: number, out: number, ice: boolean, fluid?: Fluid): this {
    this.falls.push({ m: this.m.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)), w, h, out, ice, fluid });
    return this;
  }

  /** A flag on a pole (top of the pole at y): x, y, z, heading, size, colour. */
  flag(x: number, y: number, z: number, size: number, color: number, pole = 0): this {
    if (pole > 0) this.add(0xd8d4e0, new THREE.CylinderGeometry(0.05, 0.08, pole, 5).translate(x, y - pole / 2, z));
    const v = new THREE.Vector3(x, y, z).applyMatrix4(this.m);
    this.flags.push(v.x, v.y - size * 0.35, v.z, size, color, this.rng.float());
    return this;
  }

  /** A chimney that smokes. */
  puff(x: number, y: number, z: number): this {
    const v = new THREE.Vector3(x, y, z).applyMatrix4(this.m);
    this.smoke.push(v.x, v.y, v.z);
    return this;
  }
}

const COLS = 4;
const CW = 256;
const CH = 64;

/** All words in one picture: neon tubes on dark boards. */
export function signAtlas(): THREE.CanvasTexture {
  const rows = Math.ceil(WORDS.length / COLS);
  const cv = document.createElement('canvas');
  cv.width = CW * COLS;
  cv.height = CH * rows;
  const g = cv.getContext('2d');
  if (!g) throw new Error('2D canvas unavailable');
  WORDS.forEach((w, i) => {
    const x = (i % COLS) * CW;
    const y = Math.floor(i / COLS) * CH;
    const c = toneOf(w);
    g.fillStyle = '#120c24';
    g.fillRect(x, y, CW, CH);
    g.strokeStyle = c;
    g.lineWidth = 4;
    g.strokeRect(x + 5, y + 5, CW - 10, CH - 10);
    g.fillStyle = c;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const size = Math.min(42, (CW - 34) / (w.length * 0.68));
    g.font = `${size}px 'Russo One', system-ui, sans-serif`;
    g.fillText(w, x + CW / 2, y + CH / 2 + 2);
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Quads for the signs, seen from both sides the right way round. A tall sign is turned: read from below up. */
export function signGeometry(signs: Kit['signs']): THREE.BufferGeometry | null {
  if (!signs.length) return null;
  const rows = Math.ceil(WORDS.length / COLS);
  const pos: number[] = [];
  const uv: number[] = [];
  const v = new THREE.Vector3();
  for (const s of signs) {
    const i = WORDS.indexOf(s.word);
    const u0 = (i % COLS) / COLS;
    const v1 = 1 - Math.floor(i / COLS) / rows;
    const [u1, v0] = [u0 + 1 / COLS, v1 - 1 / rows];
    const [hw, hh] = [s.w / 2, s.h / 2];
    // Corners: left-bottom, right-bottom, right-top, left-top. Tall: the word reads upward, its top to the left
    const uvs = s.tall ? [[u0, v1], [u0, v0], [u1, v0], [u1, v1]] : [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    for (const back of [false, true]) {
      const X = back ? -1 : 1;
      const p = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const q = p[k] ?? [0, 0];
        v.set((q[0] ?? 0) * X, q[1] ?? 0, back ? -0.02 : 0.02).applyMatrix4(s.m);
        pos.push(v.x, v.y, v.z);
        const t = uvs[k] ?? [0, 0];
        uv.push(t[0] ?? 0, t[1] ?? 0);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return g;
}
