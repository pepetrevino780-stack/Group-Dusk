// The body in its race suit: torso, sleeves, gloves with fingers, legs, pads and boots, all lofted from rings.
import * as THREE from 'three';
import { CREAM, INK, type FigureLook, type Shape } from './identity';
import { wordBars } from './letters';
import { ARM_Y, B, HAND, LEG_Y, LOWER, side, THIGH, UPPER, SHIN, type Side } from './rig';
import { CLOTH, LEATHER, ring, SHINE, SKIN, STEEL, type Bind, type P3, type Sculpt } from './sculpt';

interface Slice {
  y: number;
  rx: number;
  front: number;
  back: number;
  z?: number;
  pow?: number;
  bind: Bind;
}
const SIDES = 14;

/** Torso from the crotch to the collar. */
function slices(s: Shape): Slice[] {
  const sh = s.shoulders;
  const w = s.waist;
  const h = s.hips;
  return [
    { y: 0.85, rx: 0.1 * h, front: 0.08, back: 0.09, bind: [B.hips, 1] },
    { y: 0.905, rx: 0.166 * h, front: 0.105, back: 0.122, pow: 2.3, bind: [B.hips, 1] },
    { y: 0.985, rx: 0.164 * h, front: 0.108, back: 0.118, pow: 2.3, bind: [B.hips, 1] },
    { y: 1.04, rx: 0.15 * w, front: 0.103, back: 0.102, pow: 2.3, bind: [B.hips, 0.6, B.spine, 0.4] },
    { y: 1.078, rx: 0.149 * w, front: 0.103, back: 0.101, pow: 2.3, bind: [B.spine, 1] },
    { y: 1.16, rx: 0.157 * w, front: 0.111, back: 0.107, pow: 2.3, bind: [B.spine, 0.5, B.chest, 0.5] },
    { y: 1.27, rx: 0.18 * (sh * 0.6 + w * 0.4), front: 0.127, back: 0.121, pow: 2.4, bind: [B.chest, 1] },
    { y: 1.37, rx: 0.19 * sh, front: 0.124, back: 0.128, pow: 2.4, bind: [B.chest, 1] },
    { y: 1.435, rx: 0.176 * sh, front: 0.101, back: 0.116, z: -0.004, pow: 2.3, bind: [B.chest, 1] },
    { y: 1.478, rx: 0.118 * sh, front: 0.074, back: 0.086, z: -0.008, bind: [B.chest, 1] },
    { y: 1.497, rx: 0.078, front: 0.066, back: 0.07, z: -0.004, bind: [B.chest, 1] },
  ];
}

/** Height of the cloth in front (or behind) at x, y, a hair above the facets. */
function surface(list: readonly Slice[], x: number, y: number, back = false): number {
  let i = 0;
  while (i < list.length - 2 && (list[i + 1]?.y ?? 9) < y) i++;
  const [a, b] = [list[i], list[i + 1]];
  if (!a || !b) return 0;
  const k = Math.max(0, Math.min(1, (y - a.y) / (b.y - a.y)));
  const mix = (p: number, q: number): number => p + (q - p) * k;
  const at = (s: Slice): number => {
    const p = s.pow ?? 2;
    const d = (back ? -s.back : s.front) * Math.max(0, 1 - Math.min(1, Math.abs(x) / s.rx) ** p) ** (1 / p);
    return (s.z ?? 0) + d;
  };
  return mix(at(a), at(b)) + (back ? -0.0042 : 0.0042);
}

/** Lays a flat drawing (corners in metres around cx, cy) on the torso. */
function lay(s: Sculpt, list: readonly Slice[], pts: ReadonlyArray<readonly [number, number]>, cx: number, cy: number, color: number, back = false, up = 0): void {
  const p = pts.map(([x, y]): P3 => {
    const X = cx + (back ? -x : x);
    return [X, cy + y, surface(list, X, cy + y, back) + (back ? -up : up)];
  });
  for (let i = 1; i + 1 < p.length; i++) {
    const [a, b, c] = [p[0], p[i], p[i + 1]];
    if (a && b && c) s.tri(a, b, c, color);
  }
}

function patch(s: Sculpt, list: readonly Slice[], text: string, cx: number, cy: number, h: number, ink: number, ground: number | null, back = false): void {
  const { bars, width } = wordBars(text);
  const pad = 0.42 * h;
  const w = (width * h) / 2 + pad;
  // The plate in strips, so that it follows the curve of the chest
  if (ground !== null) {
    const n = 4;
    const H = h / 2 + pad * 0.8;
    const rows = [-H, ...list.map((q) => q.y - cy).filter((y) => Math.abs(y) < H - 0.004), H];
    for (let i = 0; i < n; i++) {
      const [x0, x1] = [-w + (2 * w * i) / n, -w + (2 * w * (i + 1)) / n];
      for (let k = 0; k + 1 < rows.length; k++) {
        const [y0, y1] = [rows[k] ?? 0, rows[k + 1] ?? 0];
        lay(s, list, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], cx, cy, ground, back, h > 0.08 ? 0.002 : 0);
      }
    }
  }
  for (const b of bars) lay(s, list, b.p.map(([x, y]) => [x * h, y * h] as const), cx, cy, ink, back, ground === null ? 0.001 : h > 0.08 ? 0.006 : 0.0025);
}

const luma = (c: number): number => (0.3 * ((c >> 16) & 255) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255)) / 255;
const inkOn = (c: number): number => (luma(c) > 0.45 ? INK : CREAM);
export function shade(c: number, k: number): number {
  const f = (v: number): number => Math.max(0, Math.min(255, Math.round(v * k)));
  return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
}

/** Colour of the torso between slice k and k + 1, on side i (0 = just left of the zip, seen by the driver). */
function torsoPaint(l: FigureLook): (k: number, i: number) => number {
  const { cut, main, second, third } = l.suit;
  const n = SIDES;
  return (k, i) => {
    const d = Math.min(i, n - 1 - i); // 0 at the zip ... 6 at the back
    const left = i < n / 2;
    if (k === 3) return shade(second === main ? third : second, 0.7); // belt
    if (k >= 9) return cut === 'vest' ? second : third; // neckline
    switch (cut) {
      case 'yoke': // dark shoulders, dark flanks, a bright edge
        if (k >= 8) return second;
        if (k === 7) return d <= 1 ? main : second;
        return k >= 4 && (d === 3) ? second : main;
      case 'centre': // a broad panel down the front, like a tie
        if (d === 0) return k >= 4 ? second : main;
        if (k === 8) return third;
        return d === 3 ? shade(main, 0.82) : main;
      case 'hood': // cream front, dark flanks
        if (k >= 5 && d === 0) return CREAM;
        if (k >= 7 && d === 1) return CREAM;
        if (d === 3 || k === 8) return second;
        return main;
      case 'split': // one half each
        return k >= 4 ? (left ? main : k === 5 || k === 6 ? shade(second, 1.12) : second) : left ? second : main;
      case 'sash': // slim dark flanks and a light line under the shoulders
        if (k === 8) return second;
        if (k === 7) return d >= 5 ? third : main;
        return d >= 2 && d <= 3 && k >= 4 ? second : main;
      case 'arrow': // chevron
        if (k === 6) return d <= 2 ? second : main;
        if (k === 7) return d >= 2 && d <= 4 ? second : main;
        return k === 8 ? second : main;
      case 'bands':
        if (k === 6) return second;
        return k === 8 ? third : main;
      case 'vest': // marshals and mechanics: open vest over a plain shirt
        if (k === 6) return third;
        return d === 3 ? shade(main, 0.8) : main;
    }
  };
}

export function buildBody(s: Sculpt, l: FigureLook): void {
  const { shape, suit } = l;
  const list = slices(shape);
  s.on([B.chest, 1]).of(CLOTH);
  s.loft(list.map((q) => ring(SIDES, q.y, q.rx, q.front, q.back, { z: q.z ?? 0, pow: q.pow ?? 2 })), torsoPaint(l), { binds: list.map((q) => q.bind), start: shade(suit.main, 0.7), end: shade(suit.second, 0.7) });
  // Stand-up collar, open at the front
  const collar = [ring(12, 1.488, 0.082, 0.07, 0.074, { z: -0.004 }), ring(12, 1.53, 0.076, 0.076, 0.066, { z: 0.002 }), ring(12, 1.528, 0.066, 0.066, 0.056, { z: 0.002 }), ring(12, 1.488, 0.064, 0.056, 0.056)];
  s.loft(collar, (k, i) => (i === 0 || i === 11 ? -1 : k === 0 ? suit.third : shade(suit.second, 0.75)));
  // Zip, buckle, pockets
  const zip = shade(suit.cut === 'centre' ? suit.second : suit.main, 0.55);
  for (let k = 5; k < 9; k++) {
    const [y0, y1] = [list[k - 1]?.y ?? 0, Math.min(1.46, list[k]?.y ?? 0)];
    lay(s, list, [[-0.004, y0], [0.004, y0], [0.004, y1], [-0.004, y1]], 0, 0, zip, false, 0.001);
  }
  s.of(STEEL);
  lay(s, list, [[-0.024, -0.017], [0.024, -0.017], [0.024, 0.017], [-0.024, 0.017]], 0, 1.059, suit.third, false, 0.007);
  lay(s, list, [[-0.013, -0.008], [0.013, -0.008], [0.013, 0.008], [-0.013, 0.008]], 0, 1.059, shade(suit.second, 0.6), false, 0.008);
  lay(s, list, [[-0.006, -0.024], [0.006, -0.024], [0.004, 0.004], [-0.004, 0.004]], 0, 1.43, 0xd8dce8, false, 0.006);
  s.of(CLOTH);
  // Sponsors: a big one across the chest, a small one under it, the event on the back
  const chest = torsoPaint(l)(6, 1);
  const plate = l.sponsors[0] === 'OKTRA' ? 0xc8323c : l.sponsors[0] === 'KITE' ? 0xff8a3d : 0x24408e;
  patch(s, list, l.sponsors[0], 0, 1.302, 0.034, CREAM, luma(chest) < 0.75 && Math.abs(luma(plate) - luma(chest)) < 0.12 ? 0x2a1c40 : plate);
  patch(s, list, l.sponsors[1], 0.088 * shape.shoulders, 1.392, 0.018, inkOn(torsoPaint(l)(7, 1)), null);
  patch(s, list, 'GROUP DUSK', 0, 1.395, 0.024, inkOn(torsoPaint(l)(7, 6)), null, true);
  if (l.number !== undefined) {
    const text = String(l.number);
    patch(s, list, text, -0.09 * shape.shoulders, 1.392, 0.03, INK, CREAM);
    patch(s, list, text, 0, 1.29, 0.105, INK, CREAM, true);
  }
  for (const k of [1, -1] as const) {
    arm(s, l, k);
    leg(s, l, k);
  }
}

const FRAME = new THREE.Matrix4();
const place = (x: number, y: number, z: number): THREE.Matrix4 => FRAME.makeTranslation(x, y, z);

/** Hand space: everything from the wrist on a touch larger, so that gestures read from afar. */
const placeK = (x: number, y: number, z: number, dy = 0, dz = 0): THREE.Matrix4 => FRAME.makeScale(HAND, HAND, HAND).setPosition(x, y + dy * HAND, z + dz * HAND);

/** Point k of `n` on a ring faces: 0 = front, n / 4 = the driver's left. Outer side for this limb? */
const outer = (i: number, n: number, k: Side, half = 1): boolean => {
  const mid = k > 0 ? n / 4 - 0.5 : (n * 3) / 4 - 0.5;
  return Math.abs(i - mid) < half;
};

export const armX = (l: FigureLook): number => 0.2 * l.shape.shoulders;
export const legX = (l: FigureLook): number => 0.094 * l.shape.hips;

function arm(s: Sculpt, l: FigureLook, k: Side): void {
  const { suit, shape } = l;
  const m = shape.limbs;
  const n = 10;
  const up: Bind = [side('up', k), 1];
  const elb: Bind = [side('elb', k), 1];
  const low: Bind = [side('low', k), 1];
  s.on(up, place(k * armX(l), ARM_Y, -0.004)).of(CLOTH);
  // Sleeve: shoulder cap, upper arm, elbow, forearm
  const r = (y: number, a: number, b = a, x = 0, z = 0): P3[] => ring(n, y, a * m, b * m, b * m, { x: x * k, z });
  const sleeve = suit.cut === 'split' ? (k > 0 ? suit.main : suit.second) : suit.cut === 'vest' ? suit.second : suit.main;
  const other = suit.cut === 'split' ? (k > 0 ? suit.second : suit.main) : suit.cut === 'vest' ? suit.main : suit.second;
  const rings = [r(-UPPER - 0.215, 0.034), r(-UPPER - 0.17, 0.047), r(-UPPER - 0.09, 0.053, 0.055), r(-UPPER - 0.045, 0.052, 0.054), r(-UPPER, 0.053, 0.055, 0, -0.003), r(-UPPER + 0.045, 0.053, 0.054), r(-0.17, 0.059, 0.06), r(-0.08, 0.068, 0.07), r(-0.015, 0.071, 0.077), r(0.036, 0.06, 0.066, -0.006), r(0.062, 0.03, 0.036, -0.016)];
  const paint = (q: number, i: number): number => {
    if (q === 0) return other;
    if (q === 7) return suit.cut === 'bands' || suit.cut === 'arrow' || suit.cut === 'sash' ? other : sleeve;
    if (q >= 8) return suit.cut === 'centre' || suit.cut === 'hood' || suit.cut === 'yoke' || suit.cut === 'sash' ? suit.second : other;
    if (outer(i, n, k)) return suit.cut === 'hood' || suit.cut === 'centre' ? suit.third : other;
    return sleeve;
  };
  s.loft(rings, paint, { binds: [low, low, low, low, elb, up, up, up, up, up, up], start: other, end: paint(9, 0) });
  // A seam of the third colour round the upper arm, a padded elbow, a badge on the shoulder
  s.loft([r(-0.092, 0.0715, 0.0735), r(-0.078, 0.073, 0.076)], suit.third);
  s.on(elb, place(k * armX(l), ARM_Y - UPPER, -0.004));
  s.box(0.062 * m, 0.074, 0.02, [0, 0, -0.052 * m], shade(other, 0.85), [0, Math.PI, 0], 0.35);
  s.on(up, place(k * armX(l), ARM_Y, -0.004));
  s.box(0.052, 0.05, 0.012, [k * 0.067 * m, -0.032, 0], suit.third, [0, (k * Math.PI) / 2, 0], 0.2);
  s.box(0.03, 0.028, 0.01, [k * 0.0705 * m, -0.032, 0], shade(suit.second, 0.8), [0, (k * Math.PI) / 2, Math.PI / 4], 0.2);
  glove(s, l, k);
}

/** Hand at the side: palm toward the body, thumb in front, fingers down. */
function glove(s: Sculpt, l: FigureLook, k: Side): void {
  const { suit } = l;
  const g = suit.gloves;
  const hi = shade(g, luma(g) > 0.6 ? 0.8 : 1.5);
  const X = k * armX(l);
  const wristY = ARM_Y - UPPER - LOWER;
  const m = l.shape.limbs;
  s.on([side('low', k), 1], place(X, wristY, -0.004)).of(LEATHER);
  s.loft([ring(8, -0.008, 0.032 * m, 0.036 * m, 0.036 * m), ring(8, 0.012, 0.037 * m, 0.041 * m, 0.041 * m), ring(8, 0.066, 0.051 * m, 0.055 * m, 0.055 * m), ring(8, 0.07, 0.04 * m, 0.04 * m, 0.04 * m)], (q) => (q === 0 ? suit.third : g), { start: g });
  const hand: Bind = [side('hand', k), 1];
  s.on(hand, placeK(X, wristY, -0.004));
  const R = (y: number, x: number, f: number, b: number, o = 0): P3[] => ring(8, y, x, f, b, { pow: 3, x: k * o });
  s.loft([R(-0.092, 0.015, 0.043, 0.042), R(-0.078, 0.0195, 0.046, 0.044, 0.002), R(-0.05, 0.021, 0.047, 0.042), R(-0.018, 0.021, 0.036, 0.034), R(0.006, 0.026, 0.031, 0.031)], g, { start: g, end: g });
  // Knuckle guard on the back of the hand
  s.box(0.074, 0.024, 0.012, [k * 0.0235, -0.076, 0.001], hi, [0, (k * Math.PI) / 2, 0], 0.25);
  s.box(0.044, 0.026, 0.008, [k * 0.022, -0.04, 0], suit.third, [0, (k * Math.PI) / 2, 0], 0.2);
  // Fingers: two joints, the tip a little thinner
  const finger = (z: number, L1: number, L2: number, w: number, b1: Bind, b2: Bind): void => {
    const f = (y: number, a: number): P3[] => ring(6, y, a * 0.95, a, a, { z, pow: 2.6 });
    s.on(b1, placeK(X, wristY, -0.004, -0.088));
    s.loft([f(-L1 - 0.004, w * 0.96), f(-L1 * 0.5, w * 1.02), f(0.008, w)], g, { start: g });
    s.on(b2, placeK(X, wristY, -0.004, -0.088));
    s.loft([f(-L1 - L2, w * 0.6), f(-L1 - L2 + 0.007, w * 0.84), f(-L1 + 0.005, w * 0.97)], g, { start: g, end: g });
  };
  finger(0.033, 0.036, 0.034, 0.0112, [side('idx', k), 1], [side('idx2', k), 1]);
  finger(0.0112, 0.039, 0.037, 0.0112, [side('fin', k), 1], [side('fin2', k), 1]);
  finger(-0.0108, 0.036, 0.034, 0.0108, [side('fin', k), 1], [side('fin2', k), 1]);
  finger(-0.0318, 0.03, 0.027, 0.0098, [side('fin', k), 1], [side('fin2', k), 1]);
  s.on([side('thumb', k), 1], placeK(X, wristY, -0.004, -0.026, 0.03));
  s.lock([0, 0.01, -0.012], [0, -0.012, 0.03], [0, -0.05, 0.036], [0.0145, 0.0145, 0.0095], g, 0.95, [1, 0, 0], 3);
}

function leg(s: Sculpt, l: FigureLook, k: Side): void {
  const { suit, shape } = l;
  const m = shape.limbs * 0.5 + shape.hips * 0.5;
  const n = 10;
  const X = k * legX(l);
  const thigh: Bind = [side('leg', k), 1];
  const knee: Bind = [side('knee', k), 1];
  const shin: Bind = [side('shin', k), 1];
  const r = (y: number, a: number, f = a, b = a, z = 0): P3[] => ring(n, y, a * m, f * m, b * m, { z, x: 0 });
  const main = suit.cut === 'split' ? (k > 0 ? suit.second : suit.main) : suit.cut === 'vest' ? suit.second : suit.main;
  const other = suit.cut === 'split' ? (k > 0 ? suit.main : suit.second) : suit.cut === 'vest' ? suit.main : suit.second;
  s.on(thigh, place(X, LEG_Y, 0)).of(CLOTH);
  const K = -THIGH;
  const rings = [r(K - 0.255, 0.055, 0.053, 0.06, -0.004), r(K - 0.2, 0.062, 0.058, 0.07, -0.004), r(K - 0.12, 0.066, 0.061, 0.076, -0.004), r(K - 0.05, 0.063, 0.064, 0.066, 0), r(K, 0.066, 0.069, 0.064, 0.003), r(K + 0.055, 0.068, 0.071, 0.068, 0.002), r(-0.27, 0.078, 0.08, 0.08), r(-0.14, 0.09, 0.093, 0.094), r(-0.03, 0.094, 0.098, 0.108), r(0.035, 0.08, 0.085, 0.09)];
  s.loft(rings, (q, i) => {
    if (outer(i, n, k, q >= 5 && suit.cut !== 'centre' ? 1.2 : 0.8) && q !== 8) return suit.cut === 'hood' || suit.cut === 'sash' ? suit.third : other;
    if (suit.cut === 'yoke' && q >= 6 && q < 8 && outer(i, n, -k as Side, 1.2)) return other;
    return main;
  }, { binds: [shin, shin, shin, shin, knee, thigh, thigh, thigh, thigh, [side('leg', k), 0.6, B.hips, 0.4]], start: main, end: main });
  // Knee pad in two steps, a band above the boot
  s.on(knee, place(X, LEG_Y - THIGH, 0));
  s.box(0.088 * m, 0.105, 0.022, [0, 0, 0.066 * m], shade(other, 0.9), [0, 0, 0], 0.28);
  s.box(0.056 * m, 0.06, 0.012, [0, 0, 0.081 * m], suit.third, [0, 0, 0], 0.3);
  boot(s, l, k);
}

function boot(s: Sculpt, l: FigureLook, k: Side): void {
  const { suit } = l;
  const X = k * legX(l);
  const c = suit.boots;
  const ankle = LEG_Y - THIGH - SHIN;
  s.on([side('shin', k), 1], place(X, ankle, 0)).of(LEATHER);
  const n = 10;
  // Shaft with a cuff and two straps
  const sh = (y: number, a: number, f: number, b: number, z = 0): P3[] => ring(n, y, a, f, b, { z });
  s.loft([sh(0.03, 0.05, 0.062, 0.058, 0), sh(0.09, 0.054, 0.058, 0.062, -0.004), sh(0.155, 0.063, 0.061, 0.072, -0.004), sh(0.185, 0.067, 0.065, 0.077, -0.004), sh(0.186, 0.05, 0.05, 0.06, -0.004)], (q) => (q === 2 ? suit.third : q === 3 ? shade(c, 0.6) : c), {});
  s.box(0.02, 0.03, 0.012, [k * 0.055, 0.118, 0.01], 0xc8ccd8, [0, (k * Math.PI) / 2, 0]);
  const foot: Bind = [side('foot', k), 1];
  s.on(foot, place(X, 0, 0));
  const f = (y: number, a: number, z: number, fr: number, b: number, pow = 2.5): P3[] => ring(12, y, a, fr, b, { z, pow, x: k * 0.004 });
  s.loft([f(0, 0.049, 0.05, 0.132, 0.128), f(0.024, 0.052, 0.05, 0.138, 0.131)], suit.sole, { start: shade(suit.sole, 0.5) });
  s.loft([f(0.024, 0.049, 0.05, 0.133, 0.127), f(0.052, 0.0495, 0.048, 0.126, 0.126), f(0.078, 0.047, 0.032, 0.098, 0.106), f(0.1, 0.048, 0.012, 0.06, 0.078, 2.2), f(0.128, 0.046, 0, 0.05, 0.056, 2)], (q, i) => (q === 0 && (i <= 1 || i >= 10) ? shade(c, 1.35) : c), { end: c });
  // Laces panel and heel
  s.box(0.046, 0.085, 0.01, [k * 0.004, 0.088, 0.098], suit.third, [-0.98, 0, 0], 0.1);
  s.box(0.05, 0.05, 0.012, [0, 0.06, -0.082], shade(c, 0.7), [0, Math.PI, 0], 0.2);
}

/** Skin between collar and chin. */
export function neck(s: Sculpt, l: FigureLook): void {
  s.on([B.neck, 1]).of(SKIN);
  const bind = [[B.chest, 1], [B.neck, 1], [B.head, 1]] as const;
  const w = 0.6 + 0.4 * l.shape.shoulders;
  const r = (y: number, a: number, z: number): P3[] => ring(10, y, a * w, a * w, a * w, { z });
  s.loft([r(1.485, 0.062, -0.004), r(1.52, 0.056, 0), r(1.575, 0.058, 0.004)], shade(l.skin, 0.86), { binds: bind });
}

/** A lanyard with a pass, for marshals and careful people. */
export function lanyard(s: Sculpt, l: FigureLook, color: number): void {
  const list = slices(l.shape);
  s.on([B.chest, 1]).of(CLOTH);
  const z = (x: number, y: number): P3 => [x, y, surface(list, x, y) + 0.005];
  for (const k of [1, -1]) s.bar([[k * 0.07, 1.49, 0.03], z(k * 0.062, 1.44), z(k * 0.03, 1.33), z(0, 1.225)], 0.0045, color);
  s.of(SHINE);
  s.box(0.056, 0.074, 0.006, [0, 1.185, surface(list, 0, 1.185) + 0.008], CREAM);
  s.box(0.04, 0.02, 0.004, [0, 1.2, surface(list, 0, 1.2) + 0.013], color);
}

/** Wrist watch on the left. */
export function watch(s: Sculpt, l: FigureLook): void {
  s.on([side('low', 1), 1], place(armX(l), ARM_Y - UPPER - LOWER, -0.004)).of(STEEL);
  const r = (y: number, a: number): P3[] => ring(8, y, a, a * 1.06, a * 1.06);
  s.loft([r(0.078, 0.05), r(0.082, 0.0555), r(0.1, 0.0555), r(0.104, 0.05)], 0xc8d2e4);
  s.box(0.04, 0.04, 0.012, [0.058, 0.091, 0], 0x15101f, [0, Math.PI / 2, 0], 0.15);
  s.box(0.026, 0.026, 0.004, [0.0655, 0.091, 0], 0x5fd8ff, [0, Math.PI / 2, 0]);
}
