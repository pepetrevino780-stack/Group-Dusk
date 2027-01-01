// Trees of the realistic look. Near: firs with drooping branches, palms with feathered fronds, and every other crown as a cloud
// of leaf cards grown over the shape and the colours the tree has in the low-poly models. Far: a photo of the same tree,
// taken once when the map is loaded, that turns to the camera and still catches the light. One leaf picture, one near and
// one far material for all kinds and all lands.
import * as THREE from 'three';
import { mulberry32 } from '../core/rng';
import type { PlantKind } from '../stage/flora';
import { plantModel } from '../stage/plantModels';
import { bare, LIGHT_HEAD, LIT } from './light';
import { SHADE_HEAD, type RealUniforms } from './surface';

interface Fir {
  form: 'fir';
  h: number;
  r: number;
  /** Bare trunk below (share of the height). */
  clear: number;
  rings: number;
  each: number;
  /** Needles, bark; snow on them 0..1. */
  leaf: number;
  bark: number;
  snow: number;
}
interface Palm {
  form: 'palm';
  h: number;
  /** Length of a frond, and how many. */
  l: number;
  n: number;
  lean: number;
  leaf: number;
  bark: number;
}
interface Crown {
  form: 'crown';
  /** Leaves above this height; how many cards, how big (m); small = tiny leaves (acacias, umbrella pines). */
  from: number;
  cards: number;
  size: number;
  small?: boolean;
}
type Tree = Fir | Palm | Crown;

const snowy = { form: 'fir', leaf: 0x2c3a30, bark: 0x5a4a40, snow: 1 } as const;
const green = { form: 'fir', bark: 0x5e4636, snow: 0 } as const;

/** Firs are taller and denser than the low-poly ones; every trunk stands in the same place. */
export const TREES: Readonly<Partial<Record<PlantKind, Tree>>> = {
  snowPine: { ...snowy, h: 10.6, r: 2.35, clear: 0.09, rings: 15, each: 6 },
  snowPineTall: { ...snowy, h: 14.5, r: 2.4, clear: 0.12, rings: 18, each: 6 },
  snowPineYoung: { ...snowy, h: 4.8, r: 1.45, clear: 0.03, rings: 10, each: 6 },
  snowPineWide: { ...snowy, h: 9, r: 2.9, clear: 0.05, rings: 13, each: 7 },
  pine: { ...green, leaf: 0x426e40, h: 9.8, r: 2.5, clear: 0.12, rings: 14, each: 6 },
  pineTall: { ...green, leaf: 0x3a6852, h: 13.6, r: 2.3, clear: 0.2, rings: 16, each: 6 },
  pineYoung: { ...green, leaf: 0x5a8848, h: 4.6, r: 1.5, clear: 0.04, rings: 10, each: 6 },
  pineWide: { ...green, leaf: 0x4e7c42, h: 8.4, r: 3, clear: 0.07, rings: 12, each: 7 },
  oak: { form: 'crown', from: 3.1, cards: 150, size: 0.95 },
  birch: { form: 'crown', from: 3, cards: 120, size: 0.8 },
  maple: { form: 'crown', from: 3, cards: 150, size: 0.9 },
  streetTree: { form: 'crown', from: 2.8, cards: 120, size: 0.85 },
  goldTree: { form: 'crown', from: 2.8, cards: 120, size: 0.85 },
  umbrella: { form: 'crown', from: 6.3, cards: 170, size: 1, small: true },
  umbrellaPine: { form: 'crown', from: 5.3, cards: 150, size: 0.8, small: true },
  acacia: { form: 'crown', from: 4.3, cards: 160, size: 0.8, small: true },
  acaciaTall: { form: 'crown', from: 6.1, cards: 160, size: 0.8, small: true },
  baobab: { form: 'crown', from: 8.4, cards: 120, size: 0.75, small: true },
  junglePalm: { form: 'palm', h: 8.2, l: 3.5, n: 15, lean: 0.035, leaf: 0x5a9a48, bark: 0x8a7258 },
  coco: { form: 'palm', h: 8, l: 3.3, n: 14, lean: 0.085, leaf: 0x66a850, bark: 0xa88c68 },
  palm: { form: 'palm', h: 6.9, l: 3, n: 14, lean: 0.035, leaf: 0x74a054, bark: 0x98704c },
};

/** Low plants whose leaves become cards too: they are drawn like the trees. */
export const BUSHES: Readonly<Partial<Record<PlantKind, Crown>>> = {
  bush: { form: 'crown', from: 0, cards: 34, size: 0.62 },
};

/** The leaf picture has four columns: fir twigs, broad leaves (above) and small ones (below), palm fronds, bark. */
const COLS = 4;
const [W, H] = [256, 512];

/** Red: snow, green: how light it is; alpha: something is there. Fir and palm: 0..1 across with the stem in the middle; along: trunk to tip. */
function leafPicture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = W * COLS;
  cv.height = H;
  const g = cv.getContext('2d');
  if (!g) throw new Error('2D canvas unavailable');
  const rand = mulberry32(77);
  g.lineCap = 'round';
  let ox = 0;
  const line = (x0: number, y0: number, x1: number, y1: number, w: number, snow: number, light: number): void => {
    g.strokeStyle = `rgb(${Math.round(snow * 255)},${Math.round(light * 255)},0)`;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(ox + x0, y0);
    g.lineTo(ox + x1, y1);
    g.stroke();
  };
  // --- Fir ---
  const twigs: Array<[number, number, number, number]> = [];
  for (let i = 0; i < 26; i++) {
    const t = i / 26;
    const y = H * (0.02 + 0.93 * t);
    for (const side of [-1, 1]) {
      const long = W * 0.45 * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.8)) ** 0.8 * (0.72 + 0.34 * rand());
      const a = 0.62 + 0.3 * rand();
      twigs.push([W / 2, y, W / 2 + side * long * Math.sin(a + 0.35), y + long * Math.cos(a + 0.35) * 0.95]);
    }
  }
  twigs.push([W / 2, H * 0.6, W / 2, H * 0.985]);
  for (const [x0, y0, x1, y1] of twigs) {
    const d = Math.hypot(x1 - x0, y1 - y0) || 1;
    const [ux, uy] = [(x1 - x0) / d, (y1 - y0) / d];
    const n = Math.round(d / 2.1);
    for (let k = 0; k < n; k++) {
      const t = 0.04 + (k / n) * 0.98;
      const [x, y] = [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
      const s = k % 2 ? 1 : -1;
      const l = 17 * (1.1 - 0.55 * t) * (0.7 + 0.5 * rand());
      const f = 0.45 + 0.5 * rand();
      line(x, y, x + (-uy * s * 0.86 + ux * f) * l, y + (ux * s * 0.86 + uy * f) * l, 2.1, 0, 0.25 + 0.75 * rand() * (0.4 + 0.6 * t));
    }
  }
  line(W / 2, 0, W / 2, H * 0.9, 9, 0, 0.12);
  // Snow lies in clumps along the twigs, thickest on the main one
  for (const [x0, y0, x1, y1] of twigs) {
    const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 7);
    for (let k = 1; k < n; k++) {
      if (rand() < 0.4) continue;
      const t = k / n;
      const [x, y] = [x0 + (x1 - x0) * t + (rand() - 0.5) * 7, y0 + (y1 - y0) * t + (rand() - 0.5) * 7];
      const l = 5 + 9 * rand();
      line(x, y, x + ((x1 - x0) / n / 7) * l * 0.6, y + ((y1 - y0) / n / 7) * l * 0.6, 3 + 8 * rand() * (1 - t * 0.6), 0.75 + 0.25 * rand(), 0.55);
    }
  }
  for (let k = 0; k < 40; k++) {
    const y = H * (0.08 + 0.84 * rand());
    line(W / 2 + (rand() - 0.5) * 14, y, W / 2 + (rand() - 0.5) * 14, y + 6 + 16 * rand(), 6 + 9 * rand(), 0.9 + 0.1 * rand(), 0.6);
  }
  // --- Leaves: a loose clump that thins out toward the edge ---
  const leaf = (x: number, y: number, a: number, l: number, w: number, light: number): void => {
    g.save();
    g.translate(ox + x, y);
    g.rotate(a);
    g.fillStyle = `rgb(0,${Math.round(light * 255)},0)`;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(l * 0.45, -w, l, 0);
    g.quadraticCurveTo(l * 0.45, w, 0, 0);
    g.fill();
    g.strokeStyle = `rgb(0,${Math.round(Math.min(1, light * 1.25) * 255)},0)`;
    g.lineWidth = Math.max(0.8, w * 0.16);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(l * 0.85, 0);
    g.stroke();
    g.restore();
  };
  ox = W;
  for (const [cy, n, l, w] of [[W / 2, 130, 34, 11], [H - W / 2, 420, 15, 4.4]] as const) {
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + rand();
      line(W / 2, cy, W / 2 + Math.cos(a) * W * 0.32, cy + Math.sin(a) * W * 0.32, 2.4, 0, 0.18);
    }
    for (let k = 0; k < n; k++) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * W * 0.39;
      // Darker ones first, light ones on top
      leaf(W / 2 + Math.cos(a) * d, cy + Math.sin(a) * d, a + (rand() - 0.5) * 1.9, l * (0.7 + 0.6 * rand()), w * (0.7 + 0.5 * rand()), 0.28 + 0.62 * (k / n) * (0.65 + 0.35 * rand()));
    }
  }
  // --- Palm frond ---
  ox = W * 2;
  for (let k = 0; k < 46; k++) {
    const t = k / 46;
    const y = H * (0.015 + 0.95 * t);
    const long = W * 0.47 * Math.sin(Math.PI * Math.min(1, 0.16 + 0.84 * t)) ** 0.6;
    for (const s of [-1, 1]) leaf(W / 2, y, s > 0 ? 0.5 + 0.32 * t + (rand() - 0.5) * 0.1 : Math.PI - 0.5 - 0.32 * t + (rand() - 0.5) * 0.1, long * (0.88 + 0.16 * rand()), 5.2, 0.3 + 0.6 * rand());
  }
  line(W / 2, 0, W / 2, H * 0.96, 5, 0, 0.75);
  // --- Bark ---
  g.fillStyle = 'rgb(0,128,0)';
  g.fillRect(W * 3, 0, W, H);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  t.premultiplyAlpha = true;
  t.flipY = false;
  t.anisotropy = 2;
  return t;
}

/** Drawn once; it stays for the next map. */
let leaves: THREE.CanvasTexture | null = null;
const realLeaves = (): THREE.CanvasTexture => (leaves ??= leafPicture());

/** Collects triangles. aFir: x = shade (0 inside .. 1 outside), y = 1 on leaves, 0 on wood; colour: what the leaf picture is painted with. */
class Grow {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly uv: number[] = [];
  readonly fir: number[] = [];
  readonly col: number[] = [];
  readonly idx: number[] = [];
  add(p: readonly [number, number, number], n: readonly [number, number, number], column: number, u: number, v: number, shade: number, part: number, c: THREE.Color): number {
    this.pos.push(...p);
    const l = Math.hypot(...n) || 1;
    this.nor.push(n[0] / l, n[1] / l, n[2] / l);
    // (a hair inside the column: its neighbour must not bleed in)
    this.uv.push((column + 0.012 + 0.976 * u) / COLS, v);
    this.fir.push(shade, part);
    this.col.push(c.r, c.g, c.b);
    return this.pos.length / 3 - 1;
  }
  trunk(to: ReadonlyArray<readonly [number, number, number, number]>, n: number, c: THREE.Color): void {
    let last: number[] = [];
    for (const [x, y, z, r] of to) {
      const ring: number[] = [];
      for (let k = 0; k <= n; k++) {
        const a = (k / n) * Math.PI * 2;
        ring.push(this.add([x + Math.cos(a) * r, y, z + Math.sin(a) * r], [Math.cos(a), 0, Math.sin(a)], 3, k / n, 0.5, 0.6, 0, c));
      }
      for (let k = 0; k < n && last.length; k++) this.idx.push(last[k] ?? 0, ring[k] ?? 0, last[k + 1] ?? 0, last[k + 1] ?? 0, ring[k] ?? 0, ring[k + 1] ?? 0);
      last = ring;
    }
  }
  /** Two strips of cards side by side, bent and folded: rows of [left, middle, right]. */
  strip(rows: ReadonlyArray<readonly [number, number, number]>): void {
    for (let s = 0; s + 1 < rows.length; s++) {
      const [A, B] = [rows[s], rows[s + 1]];
      if (A && B) for (const q of [0, 1] as const) this.idx.push(A[q], A[q + 1] as number, B[q], A[q + 1] as number, B[q + 1] as number, B[q]);
    }
  }
  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aFir', new THREE.Float32BufferAttribute(this.fir, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

function fir(f: Fir, rand: () => number): THREE.BufferGeometry {
  const G = new Grow();
  const [leaf, bark] = [new THREE.Color(f.leaf), new THREE.Color(f.bark)];
  G.trunk([[0, -0.3, 0, 0.02 * f.h + 0.03], [0, f.h * 0.97, 0, 0.02]], 6, bark);
  for (let j = 0; j < f.rings; j++) {
    const t = j / (f.rings - 1);
    const y0 = f.h * (f.clear + (0.965 - f.clear) * t ** 0.86);
    const count = Math.max(4, Math.round(f.each * (1 - 0.25 * t)));
    for (let k = 0; k < count; k++) {
      const a = ((k + 0.5 * (j % 2)) / count) * Math.PI * 2 + (rand() - 0.5) * 0.55;
      // Longest a little above the foot, ragged outline
      const len = f.r * Math.min(1, 0.62 + t * 3) * (1 - t) ** 0.72 * (0.78 + 0.4 * rand()) + 0.22;
      const y = y0 + (rand() - 0.5) * f.h * 0.03;
      const [cx, cz] = [Math.cos(a), Math.sin(a)];
      const w = len * (0.42 + 0.1 * rand()) + 0.08;
      const droop = (0.22 + 0.32 * (1 - t)) * (0.7 + 0.6 * rand());
      const rows: Array<[number, number, number]> = [];
      for (let s = 0; s <= 2; s++) {
        const v = s / 2;
        const out = len * (v * (1 - 0.1 * droop * v));
        const up = y + len * (0.16 * v - droop * 1.35 * v * v);
        const wide = w * (0.75 + 0.25 * Math.sin(Math.PI * v));
        const shade = 0.22 + 0.78 * v ** 0.8;
        // Light falls on a tree as on one big rounded shape
        rows.push([-1, 0, 1].map((q) => G.add([cx * out - cz * q * wide, up - (q ? wide * 0.55 : 0), cz * out + cx * q * wide], [cx * 0.8 - cz * q * 0.35, 0.62, cz * 0.8 + cx * q * 0.35], 0, 0.5 + q * 0.5, v, shade, 1, leaf)) as [number, number, number]);
      }
      G.strip(rows);
    }
  }
  return G.done();
}

function palm(p: Palm, rand: () => number): THREE.BufferGeometry {
  const G = new Grow();
  const [leaf, bark] = [new THREE.Color(p.leaf), new THREE.Color(p.bark)];
  const at = (k: number): readonly [number, number, number, number] => [p.lean * k * k, k === 0 ? -0.3 : (k * p.h) / 5, p.lean * 0.34 * k * k, 0.27 - 0.026 * k];
  G.trunk([0, 1, 2, 3, 4, 5].map(at), 7, bark);
  const [tx, ty, tz] = at(5);
  for (let k = 0; k < p.n; k++) {
    const a = k * 2.39996 + (rand() - 0.5) * 0.4;
    // Young fronds in the middle stand up, old ones hang
    const age = (k + 0.5) / p.n;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const len = p.l * (0.82 + 0.26 * rand());
    const rise = 1.15 - 1.25 * age + (rand() - 0.5) * 0.2;
    const fall = 0.62 + 0.7 * age;
    const rows: Array<[number, number, number]> = [];
    for (let q = 0; q <= 4; q++) {
      const v = q / 4;
      const out = len * v * (1 - 0.22 * v);
      const y = ty - 0.05 + len * (rise * v * 0.62 - fall * v * v);
      const w = 0.62 * (0.72 + 0.4 * Math.sin(Math.PI * v));
      const shade = 0.42 + 0.58 * v ** 0.6 * (1 - 0.25 * age);
      rows.push([-1, 0, 1].map((e) => G.add([tx + c * out - s * e * w, y - (e ? w * 0.42 : 0), tz + s * out + c * e * w], [c * 0.35 - s * e * 0.55, 0.85, s * 0.35 + c * e * 0.55], 2, 0.5 + e * 0.5, v, shade, 1, leaf)) as [number, number, number]);
    }
    G.strip(rows);
  }
  return G.done();
}

/** The low-poly model with its leaves turned into a dark core and a cloud of cards over it, in the colours of the model. */
function crown(kind: PlantKind, o: Crown, rand: () => number): THREE.BufferGeometry {
  const G = new Grow();
  const model = plantModel(kind);
  const p = model.getAttribute('position');
  const c = model.getAttribute('color');
  const [A, B, C, N, M] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const col = new THREE.Color();
  const leaves: Array<{ at: number; area: number }> = [];
  let sum = 0;
  let [lo, hi] = [Infinity, -Infinity];
  for (let i = 0; i + 2 < p.count; i += 3) {
    A.fromBufferAttribute(p, i);
    B.fromBufferAttribute(p, i + 1);
    C.fromBufferAttribute(p, i + 2);
    M.copy(A).add(B).add(C).divideScalar(3);
    N.copy(B).sub(A).cross(M.clone().copy(C).sub(A));
    M.copy(A).add(B).add(C).divideScalar(3);
    const area = N.length() / 2;
    N.normalize();
    // Wood goes up into the crown; it is thin
    const leafy = M.y >= o.from && area > 0.05 * o.size * o.size;
    for (const [v, k] of [[A, i], [B, i + 1], [C, i + 2]] as const) {
      col.fromBufferAttribute(c as THREE.BufferAttribute, k);
      if (leafy) {
        // The core: a little smaller, dark, so that no hole shows the sky through the whole crown
        v.addScaledVector(N, -0.16 * o.size);
        col.multiplyScalar(0.42);
      }
      G.idx.push(G.add([v.x, v.y, v.z], [N.x, N.y + (leafy ? 0.3 : 0), N.z], 3, 0.5, 0.5, leafy ? 0.3 : 0.6, 0, col));
    }
    if (!leafy) continue;
    sum += area;
    leaves.push({ at: i, area: sum });
    [lo, hi] = [Math.min(lo, M.y), Math.max(hi, M.y)];
  }
  const up = new THREE.Vector3(0, 1, 0);
  const [T, U] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let k = 0; k < o.cards && leaves.length; k++) {
    // Spread evenly over the leaves
    const want = ((k + rand()) / o.cards) * sum;
    const i = (leaves.find((l) => l.area >= want) ?? leaves[0])?.at ?? 0;
    A.fromBufferAttribute(p, i);
    B.fromBufferAttribute(p, i + 1);
    C.fromBufferAttribute(p, i + 2);
    N.copy(B).sub(A).cross(M.copy(C).sub(A)).normalize();
    let [a, b] = [rand(), rand()];
    if (a + b > 1) [a, b] = [1 - a, 1 - b];
    M.copy(A).multiplyScalar(1 - a - b).addScaledVector(B, a).addScaledVector(C, b);
    col.fromBufferAttribute(c as THREE.BufferAttribute, i + (k % 3));
    const light = 0.86 + 0.3 * rand();
    col.setRGB(col.r * light * (0.95 + 0.1 * rand()), col.g * light, col.b * light);
    const s = o.size * (0.62 + 0.46 * rand());
    // Cards look outward, but no two the same way
    T.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(1.3).add(N).normalize();
    U.copy(up).cross(T);
    if (U.lengthSq() < 0.01) U.set(1, 0, 0);
    U.normalize().applyAxisAngle(T, rand() * 6.3);
    const V = T.clone().cross(U);
    M.addScaledVector(N, s * (0.12 + 0.2 * rand()));
    const shade = 0.5 + 0.5 * Math.max(0, (M.y - lo) / Math.max(0.4, hi - lo)) ** 0.7;
    const top = o.small ? 0.5 : 0;
    const q = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]) => G.add([M.x + (U.x * x + V.x * y) * s, M.y + (U.y * x + V.y * y) * s, M.z + (U.z * x + V.z * y) * s], [N.x + U.x * x * 0.3, N.y + 0.35 + U.y * x * 0.3, N.z + U.z * x * 0.3], 1, x * 0.5 + 0.5, top + (y * 0.49 + 0.5) * 0.5, Math.min(1, shade), 1, col)) as [number, number, number, number];
    G.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  }
  model.dispose();
  return G.done();
}

export function treeGeometry(kind: PlantKind): THREE.BufferGeometry {
  const t = TREES[kind] ?? BUSHES[kind];
  if (!t) throw new Error(`no tree: ${kind}`);
  const rand = mulberry32([...kind].reduce((a, c) => a * 31 + c.charCodeAt(0), 900) >>> 0);
  return t.form === 'fir' ? fir(t, rand) : t.form === 'palm' ? palm(t, rand) : crown(kind, t, rand);
}

/** The normal of a leaf in the world, then the light. */
const LEAF_LIT = `vec3 rN = normalize((vec4(normal, 0.0) * viewMatrix).xyz);\n${LIT}`;

/** Light through leaves and snow when the sun stands behind the tree. */
const THROUGH = /* glsl */ `
{
  float against = pow(clamp(dot(-rV, uSunW), 0.0, 1.0), 3.0);
  reflectedLight.directDiffuse += uAmbK.z * uSunC * against * vFirEdge * (diffuseColor.rgb * vec3(1.2, 1.1, 0.5) + 0.012) * (0.35 + 0.65 * rSun) * 0.5;
  reflectedLight.indirectDiffuse *= 0.35 + 0.65 * vFirEdge;
}`;

export interface FloraU {
  uEye: { value: THREE.Vector3 };
  uTime: { value: number };
  uWind: { value: number };
}

/** One photo per kind: this many side by side, each this big. */
const SHOTS = 4;
const [SW, SH] = [256, 512];

/** All trees that can throw a shadow: where they stand, which photo; and the ones that are drawn now, in their order. */
interface Cast {
  im: THREE.InstancedMesh;
  cells: THREE.InstancedBufferAttribute;
  all: Float32Array;
  cell: Float32Array;
  key: Float32Array;
  order: Uint32Array;
  n: number;
}
const [_p, _r, _u, _d] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

export class RealWoods {
  readonly near: ReadonlyMap<PlantKind, THREE.BufferGeometry>;
  readonly quad: THREE.BufferGeometry;
  private readonly kinds: readonly PlantKind[];
  private readonly rows: number;
  private readonly sizes = new Map<PlantKind, readonly [number, number]>();
  private readonly leaves: THREE.CanvasTexture;
  private readonly atlas: THREE.WebGLRenderTarget | null;
  private readonly u: RealUniforms;
  private cast: Cast | null = null;
  private readonly castAt = new THREE.Vector3(Infinity, 0, 0);
  private readonly castTo = new THREE.Vector3();
  private readonly sun = new THREE.Vector3(0, 1, 0);

  /** `tall`, `low`: what grows on this map; only trees that are in the tables above are made. */
  constructor(renderer: THREE.WebGLRenderer, u: RealUniforms, tall: readonly PlantKind[], low: readonly PlantKind[]) {
    this.u = u;
    this.leaves = realLeaves();
    this.kinds = tall.filter((k) => TREES[k]);
    this.rows = Math.max(1, Math.ceil(this.kinds.length / SHOTS));
    this.near = new Map([...this.kinds, ...low.filter((k) => BUSHES[k])].map((k) => [k, treeGeometry(k)]));
    for (const [k, g] of this.near) {
      const p = g.getAttribute('position');
      let [r, h] = [0, 0];
      for (let i = 0; i < p.count; i++) [r, h] = [Math.max(r, Math.hypot(p.getX(i), p.getZ(i))), Math.max(h, p.getY(i))];
      this.sizes.set(k, [r, h]);
    }
    this.quad = new THREE.BufferGeometry();
    this.quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    this.quad.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    this.quad.setIndex([0, 1, 2, 0, 2, 3]);
    this.quad.computeBoundingSphere();
    this.atlas = this.kinds.length ? this.take(renderer) : null;
  }

  /** A photo of every tree from the side: its colours (square root, so that dark ones keep their steps). */
  private take(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
    const rt = new THREE.WebGLRenderTarget(SW * SHOTS, SH * this.rows, { samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    rt.texture.anisotropy = 2;
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { tMap: { value: this.leaves }, uSnowTint: this.u.uSnowTint, uSnowy: { value: 0 } },
      vertexShader: 'attribute vec2 aFir; attribute vec3 color; varying vec2 vUv2; varying vec2 vFir; varying vec3 vC; void main() { vUv2 = uv; vFir = aFir; vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `uniform sampler2D tMap; uniform vec3 uSnowTint; uniform float uSnowy; varying vec2 vUv2; varying vec2 vFir; varying vec3 vC;
      void main() { vec4 t = vFir.y < 0.5 ? vec4(0.0, 0.5, 0.0, 1.0) : texture2D(tMap, vUv2); if (t.a < 0.42) discard; t.rg /= t.a;
        float snow = t.r * vFir.y * (gl_FrontFacing ? 0.8 : 0.2) * uSnowy;
        vec3 c = mix(vC * mix(0.22, 1.35, t.g) * (0.35 + 0.65 * vFir.x), uSnowTint, snow);
        gl_FragColor = vec4(sqrt(c), 1.0); }`,
    });
    const scene = new THREE.Scene();
    const mesh = new THREE.Mesh(this.quad, mat);
    scene.add(mesh);
    const cam = new THREE.OrthographicCamera(-1, 1, 1, 0, 0.1, 60);
    cam.position.z = 30;
    const old = renderer.getRenderTarget();
    const clear = renderer.getClearColor(new THREE.Color());
    const alpha = renderer.getClearAlpha();
    const auto = renderer.autoClear;
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.autoClear = false;
    this.kinds.forEach((k, i) => {
      const [r, h] = this.size(k);
      const f = TREES[k];
      if (mat.uniforms['uSnowy']) mat.uniforms['uSnowy'].value = f?.form === 'fir' ? f.snow : 0;
      mesh.geometry = this.near.get(k) ?? this.quad;
      mesh.scale.set(1 / (r * 1.04), 1 / (h * 1.02), 1 / (r * 1.04));
      rt.viewport.set((i % SHOTS) * SW, Math.floor(i / SHOTS) * SH, SW, SH);
      renderer.setRenderTarget(rt);
      renderer.render(scene, cam);
    });
    rt.viewport.set(0, 0, rt.width, rt.height);
    renderer.setRenderTarget(old);
    renderer.setClearColor(clear, alpha);
    renderer.autoClear = auto;
    mat.dispose();
    return rt;
  }

  has(k: PlantKind | undefined): k is PlantKind {
    return k !== undefined && this.kinds.includes(k);
  }

  which(k: PlantKind): number {
    return this.kinds.indexOf(k);
  }

  /** Radius and height at scale 1. */
  size(k: PlantKind): readonly [number, number] {
    return this.sizes.get(k) ?? [1, 1];
  }

  /** Size of the far picture of a kind: half width, height. */
  farSize(k: PlantKind): readonly [number, number] {
    const [r, h] = this.size(k);
    return [r * 1.04, h * 1.02];
  }

  /** Belongs to whoever asked for it. `sway`: how much the wind bends it. */
  nearMaterial(flora: FloraU, reach: number, sway = 0.0011, snowy = this.u.uLie.value.y): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ map: this.leaves, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.85, metalness: 0 });
    m.alphaToCoverage = true;
    m.userData['real'] = 'tree';
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u, flora);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aFir; varying vec2 vFir; varying float vFirEdge; varying vec3 vRW; uniform vec3 uEye; uniform float uTime; uniform float uWind;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 root = instanceMatrix[3].xyz;
        transformed *= 1.0 - step(${reach.toFixed(1)}, distance(root.xz, uEye.xz));
        float bend = ${sway.toFixed(4)} * uWind * transformed.y * transformed.y;
        float gust = uTime * 1.3 + dot(root.xz, vec2(0.071, 0.053));
        transformed.x += bend * (sin(gust) + 0.4 * sin(gust * 2.7 + transformed.x)) + aFir.y * 0.02 * sin(gust * 3.1 + position.z * 2.0) * uWind;
        transformed.z += bend * 0.7 * cos(gust * 0.8);
        vFir = aFir; vFirEdge = aFir.x;`)
        .replace('#include <project_vertex>', '#include <project_vertex>\nvRW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = bare(s.fragmentShader)
        .replace('#include <common>', `#include <common>\nvarying vec2 vFir; varying float vFirEdge; varying vec3 vRW;\n${SHADE_HEAD}`)
        .replace('#include <map_fragment>', `
        vec4 tw = texture2D(map, vMapUv);
        vec2 dx = dFdx(vMapUv) * vec2(1024.0, 512.0), dy = dFdy(vMapUv) * vec2(1024.0, 512.0);
        float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))) + uFine);
        tw.rg /= max(tw.a, 0.02);
        diffuseColor.a = tw.a * (1.0 + 0.28 * lod);
        if (vFir.y < 0.5) { diffuseColor.a = 1.0; tw = vec4(0.0, 0.25 + 0.5 * texture2D(uNoise, vec2(vRW.x + vRW.z, vRW.y * 0.4) * 0.9).g, 0.0, 1.0); }`)
        .replace('#include <color_fragment>', `
        diffuseColor.rgb = vColor.rgb * mix(0.22, 1.35, tw.g) * (0.35 + 0.65 * vFir.x);
        ${snowy > 0 ? `{ float clump = smoothstep(0.38, 0.62, texture2D(uNoise, vRW.xz * 0.21 + vRW.y * 0.17).g);
        diffuseColor.rgb = mix(diffuseColor.rgb, uSnowTint, tw.r * vFir.y * (gl_FrontFacing ? 0.35 + 0.65 * clump : 0.12)); }` : ''}`)
        // Both sides of a card are lit as the outside of the tree
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (vFir.y > 0.5) normal *= faceDirection;')
        .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${LIGHT_HEAD}`)
        .replace('#include <lights_fragment_begin>', LEAF_LIT)
        .replace('#include <lights_fragment_end>', THROUGH);
    };
    m.customProgramCacheKey = () => `real-tree-${reach}-${sway}-${snowy}`;
    return m;
  }

  /** Shadows of all trees: the same photos, standing across the light. Two triangles a tree, one draw call, only in the shadow
   *  pass, and only the trees whose shadow can be seen (`follow`). */
  shadows(list: ReadonlyArray<{ kind: PlantKind; x: number; y: number; z: number; scale: number }>, sun: THREE.Vector3): { group: THREE.Group; own: Array<{ dispose(): void }> } {
    const group = new THREE.Group();
    group.name = 'tree_shadows';
    const own: Array<{ dispose(): void }> = [];
    const some = list.filter((e) => this.has(e.kind));
    this.cast = null;
    if (!this.atlas || !some.length) return { group, own };
    const n = some.length;
    const m = new THREE.MeshBasicMaterial({ map: this.atlas.texture, alphaTest: 0.5, side: THREE.DoubleSide, colorWrite: false, depthWrite: false });
    const g = this.quad.clone();
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0.002, 0.001, 0.998, 0.001, 0.998, 0.999, 0.002, 0.999], 2));
    const cells = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aCell', cells);
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.atlas.texture, alphaTest: 0.5, side: THREE.DoubleSide });
    depth.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = (uv + aCell) / vec2(${SHOTS.toFixed(1)}, ${this.rows.toFixed(1)});`);
    };
    depth.customProgramCacheKey = () => `real-tree-shadow-${this.rows}`;
    const im = new THREE.InstancedMesh(g, m, n);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(sun.x, sun.z));
    const at = new THREE.Matrix4();
    const all = new Float32Array(n * 16);
    const cell = new Float32Array(n * 2);
    some.forEach((e, k) => {
      const [hw, h] = this.farSize(e.kind);
      at.compose(new THREE.Vector3(e.x, e.y, e.z), q, new THREE.Vector3(hw * e.scale, h * e.scale, 1)).toArray(all, k * 16);
      const w = this.which(e.kind);
      cell.set([w % SHOTS, Math.floor(w / SHOTS)], k * 2);
    });
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.customDepthMaterial = depth;
    im.castShadow = true;
    im.frustumCulled = false;
    im.count = 0;
    const c: Cast = { im, cells, all, cell, key: new Float32Array(n), order: new Uint32Array(n), n: 0 };
    im.onBeforeShadow = () => void (im.count = c.n);
    im.onAfterShadow = () => void (im.count = 0);
    this.cast = c;
    this.sun.copy(sun);
    this.castAt.set(Infinity, 0, 0);
    own.push(m, depth, g, im);
    group.add(im);
    return { group, own };
  }

  /** The shadow map lies round (x, y, z) now and reaches `half` metres: which trees it needs for what `eye` sees. */
  follow(eye: THREE.PerspectiveCamera, x: number, y: number, z: number, half: number): void {
    const c = this.cast;
    const M = 8;
    if (!c) return;
    eye.getWorldDirection(_d).setY(0).normalize();
    if (this.castAt.distanceToSquared(_p.set(x, y, z)) < (M / 2) ** 2 && _d.dot(this.castTo) > 0.997) return;
    this.castAt.set(x, y, z);
    this.castTo.copy(_d);
    // Across the light: to its right, and up
    const l = this.sun;
    _r.set(-l.z, 0, l.x).normalize();
    _u.crossVectors(l, _r).normalize();
    if (_u.y < 0) _u.negate();
    // The sides of what the eye sees, a little wider: it may turn before the next time
    const wide = Math.atan(Math.tan((eye.fov * Math.PI) / 360) * eye.aspect) + 0.12;
    const [cs, sn] = [Math.cos(wide), Math.sin(wide)];
    const E = eye.matrixWorld.elements;
    const [ex, ez] = [E[12] ?? 0, E[14] ?? 0];
    // How far a shadow falls for every metre of the tree (twice as far where the land goes down)
    const fall = Math.min(8, 2 / Math.max(0.1, l.y));
    let n = 0;
    for (let i = 0; i < c.all.length; i += 16) {
      const [px, pz] = [c.all[i + 12] ?? 0, c.all[i + 14] ?? 0];
      const [dx, dy, dz] = [px - x, (c.all[i + 13] ?? 0) - y, pz - z];
      const r = Math.hypot(c.all[i] ?? 0, c.all[i + 2] ?? 0);
      if (Math.abs(dx * _r.x + dz * _r.z) > half + r + M) continue;
      const h = c.all[i + 5] ?? 0;
      const b = dx * _u.x + dy * _u.y + dz * _u.z;
      if (b > half + M || b + h * _u.y < -half - M) continue;
      // From the foot of the tree to the tip of its shadow: all of it beside or behind what is seen?
      const [ax, az] = [px - ex, pz - ez];
      const [bx, bz] = [ax - l.x * h * fall, az - l.z * h * fall];
      const out = -r - M / 2;
      const side = (qx: number, qz: number, s: number): number => (qx * _d.x + qz * _d.z) * sn + (qx * -_d.z + qz * _d.x) * s * cs;
      if ((side(ax, az, 1) < out && side(bx, bz, 1) < out) || (side(ax, az, -1) < out && side(bx, bz, -1) < out)) continue;
      c.key[i / 16] = dx * l.x + dy * l.y + dz * l.z;
      c.order[n++] = i / 16;
    }
    // Nearest to the sun first: what stands behind another tree is not painted at all
    c.order.subarray(0, n).sort((a, b) => (c.key[b] ?? 0) - (c.key[a] ?? 0));
    const to = c.im.instanceMatrix.array as Float32Array;
    const cells = c.cells.array as Float32Array;
    for (let k = 0; k < n; k++) {
      const i = c.order[k] ?? 0;
      for (let e = 0; e < 16; e++) to[k * 16 + e] = c.all[i * 16 + e] ?? 0;
      cells[k * 2] = c.cell[i * 2] ?? 0;
      cells[k * 2 + 1] = c.cell[i * 2 + 1] ?? 0;
    }
    c.n = n;
    for (const [a, size] of [[c.im.instanceMatrix, 16], [c.cells, 2]] as const) {
      a.clearUpdateRanges();
      if (n) a.addUpdateRange(0, n * size);
      a.needsUpdate = n > 0;
    }
  }

  /** `from`: metres from the camera where the photos take over. One material for all kinds (attribute aWhich = `which`). */
  farMaterial(flora: FloraU, from: number): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ alphaTest: 0.4, roughness: 0.9, metalness: 0 });
    m.alphaToCoverage = true;
    m.userData['real'] = 'tree';
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u, flora, { tFir: { value: this.atlas?.texture ?? null } });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aWhich; varying float vWhich; varying vec2 vFirUv; varying float vFirEdge; varying vec3 vRW; varying vec3 vRight; uniform vec3 uEye;')
        .replace('#include <beginnormal_vertex>', `
        vec3 root = instanceMatrix[3].xyz;
        vec2 to = normalize(cameraPosition.xz - root.xz + vec2(0.0001, 0.0));
        vRight = vec3(to.y, 0.0, -to.x);
        vec3 objectNormal = vec3(to.x, 0.0, to.y);`)
        .replace('#include <begin_vertex>', `
        vec3 transformed = (vRight * position.x + vec3(0.0, position.y, 0.0)) * step(${from.toFixed(1)}, distance(root.xz, uEye.xz));
        // Every other tree is the picture turned round
        vFirUv = vec2(position.x * (fract(root.x * 0.37) < 0.5 ? 0.5 : -0.5) + 0.5, position.y); vFirEdge = 0.85; vWhich = aWhich;`)
        .replace('#include <project_vertex>', '#include <project_vertex>\nvRW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = bare(s.fragmentShader)
        .replace('#include <common>', `#include <common>\nvarying vec2 vFirUv; varying float vFirEdge; varying vec3 vRW; varying vec3 vRight; uniform sampler2D tFir; varying float vWhich;\n${SHADE_HEAD}`)
        .replace('#include <map_fragment>', `
        float cell = floor(vWhich + 0.5);
        vec4 tw = texture2D(tFir, vec2((mod(cell, ${SHOTS.toFixed(1)}) + clamp(vFirUv.x, 0.004, 0.996)) / ${SHOTS.toFixed(1)}, (floor(cell / ${SHOTS.toFixed(1)}) + clamp(vFirUv.y, 0.002, 0.998)) / ${this.rows.toFixed(1)}));
        vec2 dx = dFdx(vFirUv) * vec2(${SW.toFixed(1)}, ${SH.toFixed(1)}), dy = dFdy(vFirUv) * vec2(${SW.toFixed(1)}, ${SH.toFixed(1)});
        float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))) + uFine);
        tw.rgb /= max(tw.a, 0.02);
        diffuseColor.a = tw.a * (1.0 + 0.3 * lod);
        diffuseColor.rgb = tw.rgb * tw.rgb * (0.62 + 0.38 * smoothstep(0.0, 0.5, vFirUv.y));`)
        .replace('#include <normal_fragment_begin>', `
        float faceDirection = 1.0;
        float nx = (vFirUv.x * 2.0 - 1.0) * 0.9 * (dFdx(vFirUv.x) < 0.0 ? -1.0 : 1.0);
        vec3 outward = normalize(vRight * nx + normalize(cross(vRight, vec3(0.0, 1.0, 0.0))) * -sqrt(max(0.05, 1.0 - nx * nx)) * 0.8 + vec3(0.0, 0.62, 0.0));
        vec3 normal = normalize((viewMatrix * vec4(outward, 0.0)).xyz);
        vec3 nonPerturbedNormal = normal;`)
        .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${LIGHT_HEAD}`)
        .replace('#include <lights_fragment_begin>', LEAF_LIT)
        .replace('#include <lights_fragment_end>', THROUGH);
    };
    m.customProgramCacheKey = () => `real-tree-far-${from}-${this.rows}`;
    return m;
  }

  dispose(): void {
    for (const g of this.near.values()) g.dispose();
    this.quad.dispose();
    this.atlas?.dispose();
  }
}
