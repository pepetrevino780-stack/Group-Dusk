// Heads: a skull shaped by the identity, features that move (eyes, brows, six mouths) and the hair, bands, glasses,
// headphones and helmets that make each driver known from afar. Head space: chin at y 0, crown at 0.30, face to +z.
import * as THREE from 'three';
import { CREAM, INK, type FigureLook } from './identity';
import { shade } from './body';
import { B, BROW_Y, CHIN_Y, EYE_Y } from './rig';
import { HAIR, LEATHER, ring, SHINE, SKIN, type P3, type Sculpt } from './sculpt';

interface Slice {
  y: number;
  rx: number;
  front: number;
  back: number;
  z: number;
}
const N = 14;
const POW = 2.35;

function skull(l: FigureLook): Slice[] {
  const { width: w, jaw: j, chin: c } = l.face;
  const low = (y: number): number => (y < 0.09 ? 0.09 - (0.09 - y) * c : y);
  return [
    { y: low(-0.002), rx: 0.03 * j, front: 0.03, back: 0.03, z: 0.062 },
    { y: low(0.014), rx: 0.046 * j, front: 0.044, back: 0.05, z: 0.056 },
    { y: low(0.046), rx: 0.074 * j, front: 0.064, back: 0.085, z: 0.036 },
    { y: 0.088, rx: 0.095 * (w * 0.4 + j * 0.6), front: 0.084, back: 0.1, z: 0.016 },
    { y: 0.128, rx: 0.107 * w, front: 0.094, back: 0.112, z: 0.006 },
    { y: 0.168, rx: 0.1085 * w, front: 0.093, back: 0.118, z: 0.002 },
    { y: 0.205, rx: 0.109 * w, front: 0.097, back: 0.121, z: 0 },
    { y: 0.25, rx: 0.099 * w, front: 0.082, back: 0.112, z: -0.004 },
    { y: 0.283, rx: 0.07 * w, front: 0.052, back: 0.082, z: -0.008 },
    { y: 0.299, rx: 0.028, front: 0.02, back: 0.035, z: -0.012 },
  ];
}

/** Face depth at x, y. */
function depth(list: readonly Slice[], x: number, y: number): number {
  let i = 0;
  while (i < list.length - 2 && (list[i + 1]?.y ?? 9) < y) i++;
  const [a, b] = [list[i], list[i + 1]];
  if (!a || !b) return 0;
  const k = Math.max(0, Math.min(1, (y - a.y) / (b.y - a.y)));
  const at = (s: Slice): number => s.z + s.front * Math.max(0, 1 - Math.min(1, Math.abs(x) / s.rx) ** POW) ** (1 / POW);
  return at(a) + (at(b) - at(a)) * k;
}

const FRAME = new THREE.Matrix4();
/** Head space for this figure. */
export function headFrame(l: FigureLook): THREE.Matrix4 {
  const k = l.shape.head * (l.head === 'helmet' ? 1.03 : 1.09);
  return FRAME.makeScale(k, k, k).setPosition(0, CHIN_Y, 0.004);
}

export function buildHead(s: Sculpt, l: FigureLook): void {
  const f = headFrame(l).clone();
  const list = skull(l);
  s.on([B.head, 1], f).of(SKIN);
  const cheek = shade(l.skin, 0.93);
  const under = shade(l.skin, 0.8);
  const paint = (k: number, i: number): number => {
    const d = Math.min(i, N - 1 - i);
    if (k === 0) return under;
    if (k <= 1) return d >= 2 ? under : l.skin;
    if (k === 2 || k === 3) return d >= 3 ? under : d === 2 ? cheek : l.skin;
    return d === 2 ? cheek : l.skin;
  };
  s.loft(list.map((q) => ring(N, q.y, q.rx, q.front, q.back, { z: q.z, pow: POW })), paint, { start: under, end: l.skin });
  // Ears
  for (const k of [1, -1]) {
    s.box(0.02, 0.056, 0.034, [k * 0.112 * l.face.width, 0.152, -0.006], cheek, [0.12, 0, k * -0.12], 0.1);
    s.box(0.008, 0.03, 0.016, [k * 0.123 * l.face.width, 0.153, -0.002], under, [0.12, 0, k * -0.12]);
  }
  if (l.head === 'helmet') helmet(s, l);
  features(s, l, f, list);
  if (l.head !== 'helmet') hair(s, l, f, list);
  if (l.extra) wear(s, l, f, list);
}

/** Nose, eyes, brows, mouths. */
function features(s: Sculpt, l: FigureLook, f: THREE.Matrix4, list: readonly Slice[]): void {
  const { face, skin } = l;
  const z = (x: number, y: number, up = 0.0035): number => depth(list, x, y) + up;
  s.on([B.head, 1], f).of(SKIN);
  // Nose: bridge, tip, wings
  const k = face.nose;
  const n0: P3 = [0, 0.183, z(0, 0.183, 0.002)];
  const tip: P3 = [0, 0.118, z(0, 0.118) + 0.026 * k];
  const wl: P3 = [0.0165 * k, 0.109, z(0.0165, 0.109, 0.001)];
  const wr: P3 = [-0.0165 * k, 0.109, z(0.0165, 0.109, 0.001)];
  const bl: P3 = [0.011, 0.166, z(0.011, 0.166, 0)];
  const br: P3 = [-0.011, 0.166, z(0.011, 0.166, 0)];
  const base: P3 = [0, 0.102, z(0, 0.102, 0.002)];
  const lit = shade(skin, 1.07);
  s.tri(n0, br, tip, lit).tri(n0, tip, bl, lit);
  s.tri(br, wr, tip, shade(skin, 0.94)).tri(bl, tip, wl, shade(skin, 0.94));
  s.tri(wr, base, tip, shade(skin, 0.74)).tri(tip, base, wl, shade(skin, 0.74));
  // Eyes: almond, iris, pupil, a light, the upper lid as a dark line
  const E = 0.0435;
  for (const q of [1, -1]) {
    const e = (x: number, y: number, up: number): P3 => {
      const X = q * (E + x * 0.0235 * face.eye);
      const Y = EYE_Y + (y * 0.0145 + Math.max(-1, Math.min(1, x)) * Math.sin(face.slant) * 0.018) * face.eye;
      return [X, Y, z(X, EYE_Y, up)];
    };
    const fan = (pts: ReadonlyArray<readonly [number, number]>, color: number, up: number): void => {
      const v = pts.map(([x, y]) => e(x, y, up));
      for (let i = 1; i + 1 < v.length; i++) {
        const [a, b, c] = [v[0], v[i], v[i + 1]];
        if (a && b && c) (q > 0 ? s.tri(a, b, c, color) : s.tri(a, c, b, color));
      }
    };
    s.on([B.eyes, 1], f).of(SHINE);
    fan([[-1, -0.25], [-0.45, -0.85], [0.5, -0.9], [1.04, 0.05], [0.55, 0.85], [-0.4, 0.9]], 0xfdf8f2, 0.0035);
    s.of(SKIN);
    // Lash line: a band over the top edge that ends in a point outside
    const lash = l.skin && l.face.eye > 1 ? 0.5 : 0.34;
    const top = [[-1.1, -0.3], [-0.45, 0.82], [0.55, 0.76], [1.2, 0.12]] as const;
    for (let i = 0; i < 3; i++) {
      const [a, b] = [top[i], top[i + 1]];
      if (!a || !b) continue;
      const ha = i === 0 ? 0.12 : lash;
      const hb = i === 2 ? 0.3 : lash;
      const [p0, p1, p2, p3] = [e(a[0], a[1], 0.0062), e(b[0], b[1], 0.0062), e(b[0], b[1] + hb, 0.0056), e(a[0], a[1] + ha, 0.0056)];
      if (q > 0) s.quad(p0, p1, p2, p3, INK);
      else s.quad(p1, p0, p3, p2, INK);
    }
    s.on([B.gaze, 1], f).of(SHINE);
    const disc = (r: number, color: number, up: number, cx = 0.02, cy = 0.02): void => fan([0, 1, 2, 3, 4, 5, 6, 7].map((i) => [cx + Math.cos((i / 8) * Math.PI * 2 + 0.39) * r * 0.62, cy + Math.sin((i / 8) * Math.PI * 2 + 0.39) * r] as const), color, up);
    disc(0.86, face.iris, 0.0045);
    disc(0.5, 0x0c0810, 0.0052);
    fan([[q * 0.12 + 0.02, 0.2], [q * 0.12 + 0.2, 0.2], [q * 0.12 + 0.2, 0.52], [q * 0.12 + 0.02, 0.52]], 0xffffff, 0.0058);
    // Brow: thick at the nose, thin outside
    s.on([q > 0 ? B.browL : B.browR, 1], f).of(HAIR);
    const h = 0.0066 * face.brow;
    const rows: P3[][] = [];
    for (const [x, y, w] of [[0.017, -0.001, 1], [0.036, 0.0035, 1.08], [0.056, 0.0035, 0.86], [0.0725, -0.004, 0.34]] as const) {
      const X = q * x;
      const zz = z(X, BROW_Y + y, 0);
      rows.push([[X, BROW_Y + y - h * w, zz + 0.002], [X, BROW_Y + y - h * w * 0.7, zz + 0.0085], [X, BROW_Y + y + h * w, zz + 0.0075], [X, BROW_Y + y + h * w * 1.1, zz]]);
    }
    s.loft(q > 0 ? rows.map((r) => [...r].reverse()) : rows, face.browColor, { start: face.browColor, end: face.browColor });
  }
  mouths(s, l, f, z);
}

type Curve = ReadonlyArray<readonly [x: number, y: number]>;
/** Six mouths, each on its own bone; the figure shows one and hides the others. */
function mouths(s: Sculpt, l: FigureLook, f: THREE.Matrix4, z: (x: number, y: number, up?: number) => number): void {
  const Y = 0.066;
  const lip = l.face.lips;
  const dark = 0x3c0f1a;
  const strip = (up: Curve, low: Curve, color: number, h: number): void => {
    for (let i = 0; i + 1 < up.length; i++) {
      const p = [low[i], low[i + 1], up[i + 1], up[i]].map((c) => (c ? ([c[0], Y + c[1], z(c[0], Y + c[1], h)] as P3) : null));
      const [a, b, c, d] = p;
      if (a && b && c && d) s.quad(a, b, c, d, color);
    }
  };
  /** Same x values, shifted: a line of thickness t around a curve. */
  const line = (c: Curve, t: number, color: number, h = 0.004): void => strip(c.map(([x, y], i) => [x, y + t * (i === 0 || i === c.length - 1 ? 0.35 : 1)] as const), c.map(([x, y], i) => [x, y - t * (i === 0 || i === c.length - 1 ? 0.35 : 1)] as const), color, h);
  const open = (top: Curve, bottom: Curve, teeth: number, tongue: boolean): void => {
    strip(top, bottom, dark, 0.0035);
    const mix = (k: number): Curve => top.map(([x, y], i) => [x, y + ((bottom[i]?.[1] ?? y) - y) * k] as const);
    s.of(SHINE);
    strip(top, mix(teeth), 0xfffaf2, 0.0046);
    if (tongue) strip(mix(0.72).slice(1, -1), bottom.slice(1, -1), 0xd05a5a, 0.0044);
    s.of(SKIN);
    line(top, 0.0024, lip, 0.0056);
    line(bottom, 0.003, lip, 0.0056);
  };
  const on = (b: number): void => void s.on([b, 1], f).of(SKIN);
  on(B.smile);
  line([[-0.034, 0.0105], [-0.022, 0.0005], [-0.008, -0.004], [0.008, -0.004], [0.022, 0.0005], [0.034, 0.0105]], 0.0034, INK);
  line([[-0.017, -0.0085], [0, -0.0125], [0.017, -0.0085]], 0.0028, lip);
  on(B.proud); // closed, one corner higher
  line([[-0.03, 0.0005], [-0.018, -0.0025], [-0.002, -0.003], [0.014, 0], [0.027, 0.0065], [0.036, 0.0155]], 0.0034, INK);
  line([[-0.014, -0.0095], [0.003, -0.011], [0.018, -0.0065]], 0.0028, lip);
  on(B.grin);
  open([[-0.037, 0.011], [-0.02, 0.0055], [0, 0.0035], [0.02, 0.0055], [0.037, 0.011]], [[-0.037, 0.01], [-0.024, -0.0085], [0, -0.0155], [0.024, -0.0085], [0.037, 0.01]], 0.72, false);
  on(B.shout);
  open([[-0.035, 0.012], [-0.02, 0.0135], [0, 0.012], [0.02, 0.0135], [0.035, 0.012]], [[-0.035, 0.009], [-0.025, -0.022], [0, -0.0335], [0.025, -0.022], [0.035, 0.009]], 0.3, true);
  on(B.flat);
  line([[-0.027, 0], [-0.012, 0.0012], [0.012, 0.0012], [0.027, 0]], 0.0032, INK);
  line([[-0.015, -0.0085], [0, -0.0105], [0.015, -0.0085]], 0.0028, lip);
  on(B.sad);
  line([[-0.03, -0.0075], [-0.017, 0.001], [0, 0.0035], [0.017, 0.001], [0.03, -0.0075]], 0.0032, INK);
  line([[-0.014, -0.0085], [0, -0.0085], [0.014, -0.0085]], 0.0026, lip);
}

/** Cap of hair over the skull: rings slightly outside it, cut open over the face up to `line` (hairline height). */
function cap(s: Sculpt, list: readonly Slice[], color: number, o: { grow?: number; line?: number; low?: number; top?: number; side?: number } = {}): void {
  const g = o.grow ?? 0.012;
  const line = o.line ?? 0.235;
  const low = o.low ?? 0.07;
  const rows = [low, 0.1, 0.13, 0.168, 0.205, line, 0.262, 0.289].filter((y, i, a) => y >= low && (i === 0 || y > (a[i - 1] ?? 0) + 0.004));
  const at = (y: number): Slice => {
    let i = 0;
    while (i < list.length - 2 && (list[i + 1]?.y ?? 9) < y) i++;
    const [a, b] = [list[i] as Slice, list[i + 1] as Slice];
    const k = Math.max(0, Math.min(1, (y - a.y) / (b.y - a.y)));
    const m = (p: number, q: number): number => p + (q - p) * k;
    return { y, rx: m(a.rx, b.rx), front: m(a.front, b.front), back: m(a.back, b.back), z: m(a.z, b.z) };
  };
  const top = o.top ?? 0.012;
  const rings = rows.map((y) => {
    const q = at(y);
    const h = y > 0.24 ? (y - 0.24) / 0.05 : 0;
    return ring(N, y + top * h, q.rx + g, q.front + g * 0.75, q.back + g * 1.15, { z: q.z, pow: POW });
  });
  rings.push(ring(N, 0.3 + top * 1.35, 0.034, 0.028, 0.045, { z: -0.012 }));
  const keepSide = o.side ?? 3;
  s.of(HAIR).loft(rings, (k, i) => {
    const d = Math.min(i, N - 1 - i);
    if ((rows[k] ?? 1) < line - 0.002 && d < keepSide) return -1;
    return color;
  }, { end: color });
}

function hair(s: Sculpt, l: FigureLook, f: THREE.Matrix4, list: readonly Slice[]): void {
  const h = l.hair;
  const h2 = l.hair2;
  s.on([B.head, 1], f).of(HAIR);
  const pair = (fn: (k: 1 | -1) => void): void => {
    fn(1);
    fn(-1);
  };
  switch (l.head) {
    case 'roxy': {
      cap(s, list, h, { grow: 0.016, low: 0.05, line: 0.232 });
      // Hair to the shoulders, cut ragged
      pair((k) => {
        s.lock([k * 0.112, 0.225, 0.03], [k * 0.142, 0.13, 0.04], [k * 0.122, -0.012, 0.036], [0.03, 0.036, 0.005], h, 0.5, [0, 0, 1]);
        s.lock([k * 0.116, 0.22, -0.02], [k * 0.158, 0.1, -0.02], [k * 0.142, -0.036, -0.012], [0.036, 0.042, 0.006], shade(h, 1.25), 0.5, [0, 0, 1]);
        s.lock([k * 0.09, 0.2, -0.075], [k * 0.13, 0.09, -0.09], [k * 0.105, -0.05, -0.075], [0.045, 0.046, 0.007], h, 0.6, [k * 0.6, 0, 1]);
      });
      s.on([B.sway, 1], f);
      s.lock([0, 0.2, -0.1], [0.012, 0.08, -0.15], [-0.004, -0.06, -0.105], [0.066, 0.07, 0.01], h, 0.55, [1, 0, 0]);
      s.on([B.head, 1], f);
      // Spikes over the band; the red streak leans to her left
      for (const [x, z, X, Y, Z, w, c] of [[-0.07, 0.02, -0.125, 0.345, 0.03, 0.034, h], [-0.03, 0.045, -0.06, 0.375, 0.07, 0.036, h], [0.012, 0.03, 0.02, 0.4, 0.05, 0.036, h2], [0.05, 0.03, 0.115, 0.372, 0.06, 0.042, h2], [0.06, -0.02, 0.15, 0.31, 0, 0.038, h2], [-0.03, -0.04, -0.06, 0.375, -0.06, 0.044, h], [0.03, -0.05, 0.055, 0.36, -0.075, 0.044, h]] as const) s.lock([x, 0.27, z], [(x + X) / 2 - 0.004, 0.325, (z + Z) / 2], [X, Y, Z], [w, w * 0.8, 0.003], c, 0.7, [1, 0, 0.2], 3);
      band(s, list, 0.212, 0.246, l.suit.third, 0.021);
      goggles(s, 0.229, 0.122, 0x21142a, 0x5a3a7a, l.suit.third);
      // Plaster
      s.of(LEATHER);
      s.on([B.head, 1], f.clone().multiply(new THREE.Matrix4().makeRotationY(0.62)));
      s.box(0.036, 0.011, 0.004, [0.004, 0.106, 0.1035], CREAM, [0, 0, -0.72]);
      s.box(0.011, 0.011, 0.005, [0.004, 0.106, 0.1037], 0xe8d2b4, [0, 0, -0.72]);
      break;
    }
    case 'silas': {
      cap(s, list, h2, { grow: 0.009, low: 0.11, line: 0.24, top: 0.008 });
      // Parted on his left, swept over to his right in five points
      for (const [x, z, X, Y, Z, w, c] of [[0.07, 0.07, -0.004, 0.33, 0.03, 0.032, h2], [0.04, 0.086, -0.056, 0.34, 0.07, 0.036, h], [0.006, 0.094, -0.106, 0.32, 0.09, 0.038, shade(h, 0.96)], [-0.034, 0.088, -0.146, 0.286, 0.082, 0.036, h], [-0.07, 0.07, -0.154, 0.232, 0.056, 0.03, h2]] as const) s.lock([x, 0.24, z], [x - 0.006, 0.335, z + 0.022], [X, Y, Z], [w * 0.8, w * 1.05, 0.004], c, 0.62, [1, 0, 0.35], 4);
      for (const [x, w] of [[0.05, 0.05], [-0.01, 0.056], [-0.066, 0.05]] as const) s.lock([x, 0.296, 0.02], [x - 0.02, 0.322, -0.05], [x - 0.02, 0.236, -0.13], [w, w, w * 0.4], x > 0 ? h2 : h, 0.5, [1, 0, 0], 3);
      pair((k) => s.lock([k * 0.112, 0.2, 0.026], [k * 0.12, 0.17, 0.034], [k * 0.112, 0.128, 0.03], [0.02, 0.014, 0.004], h2, 0.4, [0, 0, 1], 3));
      glasses(s, list, INK, 0.0245, 0.0175, 1);
      break;
    }
    case 'wren': {
      cap(s, list, h, { grow: 0.014, low: 0.06, line: 0.236 });
      // The two angular tufts, light in front and dark behind
      pair((k) => {
        const c = k > 0 ? h : h2;
        s.lock([k * 0.052, 0.262, 0.03], [k * 0.092, 0.312, 0.028], [k * 0.142, 0.402, 0.004], [0.05, 0.036, 0.002], (_q, i) => (i >= 3 ? shade(c, 0.78) : c), 0.62, [1, -0.5 * k, 0.1], 3);
        s.lock([k * 0.09, 0.244, -0.03], [k * 0.14, 0.27, -0.03], [k * 0.168, 0.33, -0.05], [0.042, 0.03, 0.002], c, 0.6, [0.3, 0, 1], 3);
        // Side locks, cut on a slant
        s.lock([k * 0.108, 0.226, 0.052], [k * 0.13, 0.17, 0.066], [k * 0.112, 0.092, 0.05], [0.028, 0.024, 0.002], c, 0.45, [0, 0, 1], 3);
        s.lock([k * 0.112, 0.21, -0.02], [k * 0.146, 0.13, -0.02], [k * 0.12, 0.034, -0.03], [0.036, 0.034, 0.003], h2, 0.5, [0, 0, 1], 3);
        s.lock([k * 0.05, 0.16, -0.112], [k * 0.07, 0.08, -0.14], [k * 0.05, -0.006, -0.12], [0.05, 0.046, 0.004], h2, 0.5, [1, 0, 0], 3);
      });
      // Jagged fringe
      for (const [x, X, Y, w, c] of [[0.072, 0.092, 0.196, 0.026, h], [0.03, 0.048, 0.2, 0.026, h], [-0.012, -0.004, 0.194, 0.026, h2], [-0.052, -0.044, 0.204, 0.026, h], [-0.082, -0.096, 0.192, 0.024, h2]] as const) s.lock([x, 0.27, 0.062], [(x + X) / 2, 0.256, 0.112], [X, Y, 0.112 - Math.abs(X) * 0.34], [w, w * 0.9, 0.002], c, 0.45, [1, 0, 0], 3);
      s.of(SKIN);
      for (const [x, y] of [[0.05, 0.118], [0.064, 0.11], [0.058, 0.1], [0.036, 0.106], [-0.05, 0.118], [-0.064, 0.11], [-0.058, 0.1], [-0.036, 0.106]] as const) {
        const z = depth(list, x, y) + 0.003;
        s.quad([x - 0.0034, y - 0.0034, z], [x + 0.0034, y - 0.0034, z], [x + 0.0034, y + 0.0034, z], [x - 0.0034, y + 0.0034, z], 0xc4703a);
      }
      break;
    }
    case 'juno': {
      cap(s, list, h, { grow: 0.007, low: 0.09, line: 0.244, top: 0.004 });
      // Quiff: thick locks that rise in front and lean to the left
      for (const [x, z, X, Y, Z, w, c] of [[-0.058, 0.05, -0.02, 0.362, 0.128, 0.04, h2], [-0.012, 0.055, 0.052, 0.4, 0.136, 0.046, h2], [0.042, 0.05, 0.128, 0.386, 0.108, 0.044, shade(h2, 0.82)], [-0.04, 0.005, 0.0, 0.4, 0.06, 0.05, shade(h2, 0.82)], [0.03, 0.0, 0.1, 0.412, 0.044, 0.05, h2], [0.0, -0.05, 0.05, 0.376, -0.03, 0.054, shade(h2, 0.7)]] as const) s.lock([x, 0.262, z], [x + (X - x) * 0.2, 0.335, z + (Z - z) * 0.5], [X, Y, Z], [w, w * 0.92, 0.004], c, 0.75, [1, 0, 0.1], 4);
      headphones(s, l, 0xffe14a);
      break;
    }
    case 'greta': {
      cap(s, list, h, { grow: 0.016, low: 0.05, line: 0.24 });
      const curls: ReadonlyArray<readonly [number, number, number, number]> = [
        [0, 0.318, 0.04, 0.05], [0.052, 0.31, 0.03, 0.05], [-0.052, 0.31, 0.03, 0.05], [0.09, 0.27, 0.034, 0.046], [-0.09, 0.27, 0.034, 0.046], [0.028, 0.286, 0.084, 0.034], [-0.03, 0.286, 0.084, 0.034], [0.07, 0.262, 0.076, 0.032], [-0.072, 0.262, 0.074, 0.032],
        [0.124, 0.214, 0.014, 0.045], [-0.124, 0.214, 0.014, 0.045], [0.132, 0.15, 0.002, 0.044], [-0.132, 0.15, 0.002, 0.044], [0.12, 0.09, -0.012, 0.04], [-0.12, 0.09, -0.012, 0.04],
        [0, 0.33, -0.03, 0.06], [0.07, 0.3, -0.04, 0.056], [-0.07, 0.3, -0.04, 0.056], [0, 0.29, -0.094, 0.058], [0.068, 0.24, -0.09, 0.056], [-0.068, 0.24, -0.09, 0.056], [0.108, 0.18, -0.06, 0.052], [-0.108, 0.18, -0.06, 0.052], [0, 0.2, -0.124, 0.06], [0.062, 0.14, -0.108, 0.054], [-0.062, 0.14, -0.108, 0.054], [0, 0.1, -0.118, 0.052], [0.07, 0.074, -0.078, 0.042], [-0.07, 0.074, -0.078, 0.042],
      ];
      curls.forEach(([x, y, z, r], i) => s.curl(r, [x, y, z], i % 3 === 1 ? h2 : h, i, [1, 0.92, 0.95]));
      s.of(SKIN);
      // Lines of a good many years
      pair((k) => {
        const p = (x: number, y: number): P3 => [k * x, y, depth(list, x, y) + 0.0035];
        s.bar([p(0.046, 0.108), p(0.052, 0.088), p(0.05, 0.072)], 0.0016, shade(l.skin, 0.76));
        s.bar([p(0.079, 0.152), p(0.088, 0.146)], 0.0014, shade(l.skin, 0.76));
      });
      glasses(s, list, 0xe8362a, 0.0275, 0.0215, 1.1);
      break;
    }
    case 'bun':
      cap(s, list, h, { grow: 0.011, low: 0.07, line: 0.238 });
      s.lock([-0.06, 0.26, 0.05], [0, 0.29, 0.1], [0.108, 0.196, 0.05], [0.024, 0.028, 0.006], h2, 0.55, [0, 1, 0.4]);
      s.curl(0.06, [0, 0.325, -0.075], h, 3, [1, 0.9, 1], 1);
      s.of(LEATHER);
      s.loft([ring(8, 0.292, 0.036, 0.036, 0.036, { z: -0.06 }), ring(8, 0.302, 0.036, 0.036, 0.036, { z: -0.062 })], l.suit.main);
      break;
    case 'long': {
      cap(s, list, h, { grow: 0.012, low: 0.07, line: 0.24 });
      s.lock([0.075, 0.262, 0.05], [0.02, 0.298, 0.096], [-0.108, 0.18, 0.056], [0.024, 0.03, 0.006], h2, 0.55, [0, 1, 0.4]);
      s.on([B.sway, 1], f).of(HAIR);
      s.lock([0, 0.262, -0.1], [0, 0.29, -0.22], [0.01, 0.02, -0.19], [0.03, 0.054, 0.006], (k) => (k % 2 ? h : h2), 0.8, [1, 0, 0], 5);
      s.on([B.head, 1], f);
      break;
    }
    case 'loose': {
      // Down to the shoulders, parted on one side
      cap(s, list, h, { grow: 0.014, low: 0.05, line: 0.238 });
      s.lock([0.06, 0.27, 0.056], [0.0, 0.304, 0.1], [-0.114, 0.196, 0.058], [0.028, 0.034, 0.008], h2, 0.55, [0, 1, 0.4]);
      s.lock([0.062, 0.272, 0.05], [0.1, 0.274, 0.082], [0.122, 0.186, 0.05], [0.022, 0.026, 0.006], h, 0.55, [0, 1, 0.4]);
      pair((k) => {
        s.lock([k * 0.112, 0.228, 0.03], [k * 0.142, 0.12, 0.044], [k * 0.116, -0.04, 0.05], [0.032, 0.036, 0.01], h2, 0.5, [0, 0, 1], 4);
        s.lock([k * 0.114, 0.224, -0.02], [k * 0.156, 0.09, -0.016], [k * 0.136, -0.066, 0.0], [0.038, 0.044, 0.012], h, 0.5, [0, 0, 1], 4);
        s.lock([k * 0.088, 0.2, -0.075], [k * 0.128, 0.08, -0.09], [k * 0.104, -0.08, -0.07], [0.046, 0.048, 0.012], shade(h, 0.88), 0.6, [k * 0.6, 0, 1], 4);
      });
      s.on([B.sway, 1], f);
      s.lock([0, 0.21, -0.1], [0.008, 0.08, -0.148], [0, -0.09, -0.11], [0.07, 0.074, 0.02], h, 0.55, [1, 0, 0], 4);
      s.on([B.head, 1], f);
      break;
    }
    case 'curls':
      cap(s, list, h, { grow: 0.014, low: 0.09, line: 0.245 });
      for (let i = 0; i < 26; i++) {
        const a = i * 2.399;
        const y = 1 - (i / 26) * 0.95;
        const r = Math.sqrt(1 - y * y);
        const [x, z] = [Math.sin(a) * r * 0.112, Math.cos(a) * r * 0.108 - 0.022];
        if (z > 0.04 && y < 0.55) continue;
        s.curl(0.04, [x, 0.21 + y * 0.115, z], i % 2 ? h : h2, i, [1, 1, 1]);
      }
      break;
    case 'beard': {
      cap(s, list, h, { grow: 0.009, low: 0.1, line: 0.244 });
      s.lock([-0.07, 0.262, 0.05], [0, 0.312, 0.09], [0.1, 0.242, 0.05], [0.03, 0.036, 0.008], h2, 0.6, [0, 0.8, 0.6]);
      // Full beard with a moustache, open round the mouth
      const rows = [0, 1, 2, 3].map((i) => list[i] as Slice).map((q) => ring(N, q.y - 0.005, q.rx + 0.009, q.front + 0.011, q.back, { z: q.z, pow: POW }));
      s.loft(rows, (k, i) => {
        const d = Math.min(i, N - 1 - i);
        return d > 4 || (k === 2 && d < 1) ? -1 : h;
      }, { start: h });
      pair((k) => s.lock([0, 0.096, depth(list, 0, 0.096) + 0.006], [k * 0.026, 0.094, depth(list, 0.026, 0.094) + 0.012], [k * 0.05, 0.068, depth(list, 0.05, 0.068) + 0.004], [0.009, 0.011, 0.004], h, 0.6, [0, 1, 0], 3));
      break;
    }
    case 'cap': {
      cap(s, list, h, { grow: 0.008, low: 0.08, line: 0.236 });
      const c = l.suit.main;
      s.of(LEATHER);
      const r = (y: number, a: number, fr: number, b: number): P3[] => ring(N, y, a, fr, b, { z: -0.004, pow: 2.2 });
      s.loft([r(0.218, 0.124, 0.114, 0.138), r(0.25, 0.122, 0.112, 0.136), r(0.29, 0.106, 0.094, 0.118), r(0.318, 0.066, 0.058, 0.074), r(0.326, 0.02, 0.02, 0.02)], (k, i) => (k === 0 ? l.suit.second : (i <= 1 || i >= N - 2) && k < 3 ? CREAM : c), { end: l.suit.second });
      s.loft([[[0.098, 0.222, 0.05], [0.074, 0.222, 0.166], [0, 0.226, 0.2], [-0.074, 0.222, 0.166], [-0.098, 0.222, 0.05]], [[0.098, 0.232, 0.05], [0.074, 0.234, 0.166], [0, 0.238, 0.2], [-0.074, 0.234, 0.166], [-0.098, 0.232, 0.05]]].map((q) => [...q].reverse() as unknown as P3[]), l.suit.second, { open: true, start: shade(l.suit.second, 0.6), end: l.suit.second });
      break;
    }
    case 'buzz':
      cap(s, list, h, { grow: 0.005, low: 0.1, line: 0.246, top: 0.002 });
      break;
    default: {
      cap(s, list, h, { grow: 0.01, low: 0.09, line: 0.242 });
      for (const [x, X, Y, c] of [[-0.07, -0.06, 0.312, h], [-0.03, -0.006, 0.33, h2], [0.012, 0.045, 0.332, h], [0.052, 0.1, 0.312, h2]] as const) s.lock([x, 0.262, 0.03], [x, 0.31, 0.07], [X, Y, 0.112 - Math.abs(X) * 0.2], [0.034, 0.032, 0.004], c, 0.7, [1, 0, 0], 3);
      s.lock([-0.04, 0.28, -0.04], [0, 0.33, -0.05], [0.05, 0.3, -0.1], [0.05, 0.05, 0.01], h, 0.6, [0.3, 0, 1], 3);
    }
  }
}

/** What a driver of your own wears over the hair. */
function wear(s: Sculpt, l: FigureLook, f: THREE.Matrix4, list: readonly Slice[]): void {
  s.on([B.head, 1], f);
  if (l.extra === 'glasses') glasses(s, list, INK, 0.0265, 0.0205, 1);
  if (l.extra === 'shades') glasses(s, list, INK, 0.029, 0.0205, 1.1, 0x2a1c44);
  if (l.extra === 'headphones') headphones(s, l, l.suit.third);
}

/** A band round the head. */
function band(s: Sculpt, list: readonly Slice[], y0: number, y1: number, color: number, grow: number): void {
  const at = (y: number, g: number): P3[] => {
    const i = Math.max(0, list.findIndex((q) => q.y > y) - 1);
    const [a, b] = [list[i] as Slice, list[i + 1] as Slice];
    const k = (y - a.y) / (b.y - a.y);
    return ring(N, y, a.rx + (b.rx - a.rx) * k + g, a.front + (b.front - a.front) * k + g * 0.72, a.back + (b.back - a.back) * k + g, { z: a.z, pow: POW });
  };
  s.of(LEATHER).loft([at(y0, grow - 0.007), at(y0 + 0.003, grow), at(y1 - 0.003, grow + 0.003), at(y1, grow - 0.007)], (k) => (k === 1 ? color : shade(color, 0.8)));
}

/** Goggles worn on the forehead. */
function goggles(s: Sculpt, y: number, z: number, frame: number, lens: number, strap: number): void {
  s.of(LEATHER);
  for (const k of [1, -1]) {
    s.box(0.066, 0.042, 0.026, [k * 0.036, y, z - Math.abs(k) * 0.004], frame, [-0.12, k * 0.26, 0], 0.12);
    s.of(SHINE).box(0.05, 0.028, 0.008, [k * 0.0385, y - 0.001, z + 0.0105], lens, [-0.12, k * 0.26, 0], 0.1);
    s.box(0.018, 0.005, 0.004, [k * 0.044, y + 0.007, z + 0.0155], 0xffffff, [-0.12, k * 0.26, 0.4]);
    s.of(LEATHER).box(0.016, 0.03, 0.03, [k * 0.078, y, z - 0.026], strap, [0, k * 0.9, 0], 0.1);
  }
  s.box(0.016, 0.014, 0.018, [0, y - 0.004, z], frame);
}

function glasses(s: Sculpt, list: readonly Slice[], color: number, w: number, h: number, bold: number, lens?: number): void {
  s.of(SHINE);
  const r = 0.0036 * bold;
  for (const k of [1, -1]) {
    const cx = k * 0.0435;
    const z = (x: number): number => 0.112 - Math.abs(x) * 0.13;
    const pts: P3[] = [];
    // A rounded frame of eight corners, closed
    for (const [x, y] of [[-1, -0.55], [-0.6, -1], [0.6, -1], [1, -0.5], [1, 0.55], [0.7, 1], [-0.7, 1], [-1, 0.6], [-1, -0.55]] as const) pts.push([cx + x * w * k, EYE_Y + y * h, z(cx + x * w * k)]);
    s.bar(pts, r, color, 1.15);
    const X = k * (0.0435 + w);
    s.bar([[X, EYE_Y + h * 0.5, z(X)], [k * 0.112, EYE_Y + h * 0.55, 0.05], [k * 0.118, EYE_Y + 0.004, -0.012]], r * 0.9, color);
  }
  if (lens !== undefined) {
    // Dark glass in both frames, with a light on each
    for (const k of [1, -1]) {
      const at = (x: number, y: number, up: number): P3 => {
        const X = k * 0.0435 + x * w * k;
        return [X, EYE_Y + y * h, 0.112 - Math.abs(X) * 0.13 + up];
      };
      const fan = (q: ReadonlyArray<readonly [number, number]>, c: number, up: number): void => {
        for (let i = 1; i + 1 < q.length; i++) {
          const [a, b, d] = [q[0], q[i], q[i + 1]];
          if (!a || !b || !d) continue;
          const [A, B1, D] = [at(a[0], a[1], up), at(b[0], b[1], up), at(d[0], d[1], up)];
          if (k > 0) s.tri(A, B1, D, c);
          else s.tri(A, D, B1, c);
        }
      };
      fan([[-1, -0.55], [-0.6, -1], [0.6, -1], [1, -0.5], [1, 0.55], [0.7, 1], [-0.7, 1], [-1, 0.6]], lens, 0.0004);
      fan([[-0.5 * k - 0.1, 0.7], [-0.5 * k - 0.3, -0.3], [-0.5 * k - 0.08, -0.3], [-0.5 * k + 0.12, 0.7]], shade(lens, 2.6), 0.0009);
    }
  }
  s.bar([[-0.0435 + w, EYE_Y + 0.006, 0.112], [0, EYE_Y + 0.011, 0.1155], [0.0435 - w, EYE_Y + 0.006, 0.112]], r * 0.95, color);
  void list;
}

function headphones(s: Sculpt, l: FigureLook, color: number): void {
  s.of(LEATHER);
  const pts: P3[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI;
    pts.push([Math.cos(a) * 0.131, 0.165 + Math.sin(a) * 0.158, -0.012]);
  }
  s.bar(pts, 0.0085, 0x15101f, 1.7);
  s.bar(pts.slice(3, 8).map(([x, y, z]) => [x * 0.99, y + 0.0045, z] as P3), 0.0088, color, 1.4);
  const turn = new THREE.Matrix4();
  for (const k of [1, -1]) {
    // Cups are lofted upright and laid on the ear
    const q = headFrame(l).clone().multiply(turn.makeTranslation(k * 0.112, 0.152, -0.008)).multiply(new THREE.Matrix4().makeRotationZ((-k * Math.PI) / 2));
    s.on([B.head, 1], q);
    const r = (y: number, a: number): P3[] => ring(8, y, a * 1.12, a * 0.86, a * 0.86, { pow: 2.6 });
    s.loft([r(-0.006, 0.036), r(0.01, 0.045)], 0x15101f, { start: 0x15101f });
    s.loft([r(0.01, 0.047), r(0.026, 0.047), r(0.036, 0.036)], (i) => (i === 0 ? color : shade(color, 0.86)), { end: shade(color, 0.7) });
  }
  s.on([B.head, 1], headFrame(l).clone());
  s.bar([[0.13, 0.12, 0.012], [0.122, 0.07, 0.06], [0.07, 0.048, 0.108]], 0.0034, 0x15101f);
  s.box(0.02, 0.014, 0.014, [0.062, 0.047, 0.112], 0x15101f, [0, 0.5, 0]);
}

/** Full-face helmet with the visor up: eyes in the window, peak, chin bar, vents, stripe. */
function helmet(s: Sculpt, l: FigureLook): void {
  const { main, second, third } = l.suit;
  const n = 16;
  const r = (y: number, a: number, fr: number, b: number, z = 0): P3[] => ring(n, y, a, fr, b, { z, pow: 2.25 });
  const rings = [r(-0.012, 0.112, 0.124, 0.112, 0.004), r(0.012, 0.128, 0.146, 0.13, 0.004), r(0.062, 0.139, 0.158, 0.142, 0.004), r(0.108, 0.144, 0.152, 0.15, 0.002), r(0.2, 0.147, 0.147, 0.156), r(0.25, 0.138, 0.134, 0.147), r(0.295, 0.112, 0.104, 0.12), r(0.327, 0.064, 0.058, 0.07), r(0.338, 0.02, 0.02, 0.02)];
  s.of(SHINE);
  s.loft(rings, (k, i) => {
    const d = Math.min(i, n - 1 - i);
    if (k === 3 && d < 3) return -1;
    if (k === 0) return second;
    if (k <= 2) return d === 0 ? second : d <= 2 ? main : k === 2 ? third : main;
    if (d === 0 || d === 7) return second;
    if (k === 3) return d >= 3 && d <= 4 ? third : main;
    return d === 1 || d === 6 ? third : main;
  }, { end: second });
  // Rim of the window and the balaclava behind it
  s.of(LEATHER);
  const e = (y: number, g: number): P3[] => r(y, 0.1445 + g, 0.15 + g, 0.15, 0.002);
  for (const [y0, y1] of [[0.104, 0.113], [0.194, 0.204]] as const) s.loft([e(y0, 0.002), e(y1, 0.002)], (_k, i) => (Math.min(i, n - 1 - i) < 3 ? INK : -1));
  s.loft([r(0.1, 0.12, 0.118, 0.1), r(0.13, 0.114, 0.104, 0.1)], (_k, i) => (Math.min(i, n - 1 - i) < 5 ? 0x241a30 : -1));
  s.loft([r(0.186, 0.116, 0.103, 0.1), r(0.206, 0.128, 0.124, 0.1)], (_k, i) => (Math.min(i, n - 1 - i) < 5 ? 0x241a30 : -1));
  // Visor pushed up, tinted
  s.of(SHINE);
  s.loft([r(0.203, 0.15, 0.163, 0.1), r(0.246, 0.146, 0.158, 0.1), r(0.272, 0.13, 0.136, 0.1)], (k, i) => (Math.min(i, n - 1 - i) < 4 ? (k === 0 ? 0x2c2148 : 0x4a3a78) : -1));
  s.loft([r(0.203, 0.15, 0.163, 0.1), r(0.246, 0.146, 0.158, 0.1), r(0.272, 0.13, 0.136, 0.1)].map((q) => [...q].reverse()), (_k, i) => (Math.min((i + 1) % n, n - 1 - ((i + 1) % n)) < 4 ? 0x1c1430 : -1));
  for (const k of [1, -1]) {
    s.box(0.03, 0.03, 0.012, [k * 0.15, 0.2, 0.014], third, [0, (k * Math.PI) / 2, 0], 0.2);
    s.box(0.03, 0.014, 0.01, [k * 0.05, 0.048, 0.152], INK, [0, k * 0.36, 0], 0.1);
  }
  s.box(0.044, 0.014, 0.01, [0, 0.05, 0.163], INK, [0, 0, 0], 0.1);
}

/** Hood lying on the back and shoulders (Wren), scarf (Greta). */
export function extras(s: Sculpt, l: FigureLook): void {
  if (l.head === 'wren') {
    s.on([B.chest, 1]).of([0.85, 0]);
    const g = l.suit.main;
    const r = (y: number, a: number, fr: number, b: number, z: number): P3[] => ring(14, y, a, fr, b, { z });
    // Open in front, so the zip and the cream front stay free
    s.loft([r(1.43, 0.15, 0.09, 0.15, -0.02), r(1.475, 0.16, 0.098, 0.172, -0.02), r(1.53, 0.142, 0.092, 0.166, -0.022), r(1.558, 0.112, 0.078, 0.13, -0.022), r(1.535, 0.088, 0.066, 0.09, -0.018), r(1.49, 0.074, 0.06, 0.074, -0.01)], (k, i) => {
      const d = Math.min(i, 13 - i);
      return d < 1 ? -1 : k >= 3 ? shade(l.suit.second, 0.85) : d === 6 && k === 1 ? l.suit.third : g;
    });
    for (const k of [1, -1]) s.bar([[k * 0.034, 1.5, 0.074], [k * 0.044, 1.43, 0.118], [k * 0.046, 1.352, 0.142]], 0.0042, l.suit.third);
  }
  if (l.head === 'greta') {
    s.on([B.chest, 1]).of([0.9, 0]);
    const c = l.suit.third;
    const r = (y: number, a: number, b: number, z: number): P3[] => ring(10, y, a, b, b * 0.96, { z });
    s.loft([r(1.468, 0.098, 0.094, 0.004), r(1.492, 0.112, 0.112, 0.008), r(1.53, 0.106, 0.108, 0.01), r(1.562, 0.086, 0.09, 0.008), r(1.556, 0.07, 0.07, 0.004)], (k, i) => (k === 3 ? shade(c, 0.6) : (k + i) % 2 ? c : shade(c, 0.88)));
    s.box(0.05, 0.05, 0.034, [0.034, 1.482, 0.118], shade(c, 0.92), [0.2, 0.2, 0.3], 0.2);
    s.on([B.sway, 1]);
    s.lock([0.032, 1.482, 0.12], [0.058, 1.4, 0.158], [0.05, 1.262, 0.148], [0.024, 0.034, 0.03], (k) => (k === 3 ? CREAM : k % 2 ? c : shade(c, 0.86)), 0.3, [1, 0, 0.1], 4);
    s.lock([0.038, 1.482, 0.118], [0.09, 1.42, 0.14], [0.098, 1.33, 0.13], [0.022, 0.03, 0.028], (k) => (k === 3 ? CREAM : shade(c, 0.8)), 0.3, [1, 0, 0.2], 4);
  }
}
