// The racing colours won in Career: six designs per land (one for finishing it, one more for winning it on Hard). Each is
// a complete scheme (paint, second colour, sides, hood and roof), drawn in chassis coordinates so it fits every car.
// All original, with the game's own invented sponsors. No DOM here: the caller hands over the canvas pens.

import type { Biome } from '../types';
import { LAND_ART } from './liveriesLands';

/** Every land has its own designs. */
export type LiveryPool = Biome;
type Pts = ReadonlyArray<readonly [number, number]>;

/** Draws on the car's side. x: metres, nose +2.05 .. tail -2.05; y: metres, sill -0.42 .. belt line 0.24. */
export interface SidePen {
  poly(pts: Pts, color: string): void;
  /** Stripe along the whole car. */
  band(y0: number, y1: number, color: string): void;
  /** Sweep from (x0, y0) to (x1, y1), w0 to w1 wide. */
  sweep(x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, color: string): void;
  /** Same colour, fading out from x0 to x1. */
  fade(x0: number, x1: number, y0: number, y1: number, color: string): void;
  disc(x: number, y: number, r: number, color: string): void;
  word(text: string, x: number, y: number, h: number, color: string): void;
}

/** Draws on the hood or the roof. u: 0 at the back .. 1 at the front; v: 0 .. 1 across. */
export interface TopPen {
  poly(pts: Pts, color: string): void;
  /** Stripe from back to front. */
  band(v0: number, v1: number, color: string): void;
  sweep(u0: number, v0: number, u1: number, v1: number, w0: number, w1: number, color: string): void;
  disc(u: number, v: number, r: number, color: string): void;
}

export interface Livery {
  id: string;
  pool: LiveryPool;
  name: string;
  /** Paint and second colour it comes with (sun strip, mirrors, sills). */
  base: string;
  second: string;
  side(p: SidePen): void;
  top(p: TopPen, hood: boolean): void;
}

const INK = '#15110f';
const CREAM = '#fff4e0';

/** The same numbers every time. */
function chance(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0;
    return ((s ^ (s >>> 13)) >>> 0) / 4294967296;
  };
}
/** Closed outline under a line of heights, tail to nose. */
const under = (f: (x: number) => number, y0: number, step = 0.06): Array<[number, number]> => {
  const out: Array<[number, number]> = [];
  for (let x = -2.2; x <= 2.2001; x += step) out.push([x, f(x)]);
  return [...out, [2.2, y0], [-2.2, y0]];
};
const wave = (at: number, high: number, long: number, shift: number) => (x: number): number => at + high * Math.sin((x + shift) / long) + high * 0.4 * Math.sin((x * 2.3 + shift) / long);

export const LIVERY_ART: readonly Livery[] = [
  // ---------------------------------------------------------------- forest: green, black, wood
  {
    id: 'livery-forest-pineline', pool: 'forest', name: 'Pine Line', base: '#f2efe2', second: '#1f5a3c',
    side(p) {
      p.band(-0.5, -0.16, '#1f5a3c');
      for (let x = -2.1, k = 0; x < 2.1; x += 0.19, k++) {
        const h = [0.2, 0.13, 0.25, 0.16, 0.1][k % 5] ?? 0.15;
        for (const [w, a, b] of [[0.13, 0, 0.55], [0.1, 0.3, 0.8], [0.06, 0.6, 1]] as const) p.poly([[x - w, -0.17 + h * a], [x + w, -0.17 + h * a], [x, -0.17 + h * b + 0.02]], k % 2 ? '#1f5a3c' : '#2f7a50');
      }
      p.band(-0.225, -0.205, '#ffb04a');
      p.word('PINECREST FM', 1.05, -0.3, 0.075, CREAM);
      p.word('PINECREST FM', -1.05, -0.3, 0.075, CREAM);
    },
    top(p) {
      p.band(0.36, 0.64, '#1f5a3c');
      p.band(0.33, 0.345, '#ffb04a');
      p.band(0.655, 0.67, '#ffb04a');
    },
  },
  {
    id: 'livery-forest-nightfern', pool: 'forest', name: 'Night Fern', base: '#16241c', second: '#8fd44a',
    side(p) {
      p.sweep(1.7, -0.36, -1.95, 0.12, 0.012, 0.03, '#8fd44a');
      for (let k = 0; k < 26; k++) {
        const t = k / 26;
        const x = 1.5 - 3.3 * t;
        const y = -0.35 + 0.46 * t * t * (3 - 2 * t);
        const l = 0.07 + 0.2 * Math.sin(Math.PI * Math.min(1, t * 1.15));
        const c = k % 3 === 0 ? '#c8f07a' : k % 3 === 1 ? '#8fd44a' : '#4f9a3a';
        p.poly([[x, y], [x - l * 0.35, y + l], [x - l * 0.75, y + l * 0.95], [x - 0.09, y]], c);
        p.poly([[x, y], [x - l * 0.55, y - l * 0.75], [x - l * 0.9, y - l * 0.6], [x - 0.09, y]], c);
      }
    },
    top(p) {
      p.band(0.49, 0.51, '#8fd44a');
      for (let k = 0; k < 9; k++) for (const s of [-1, 1]) {
        const u = 0.04 + k * 0.105;
        const l = 0.08 + 0.3 * Math.sin((Math.PI * (k + 1)) / 10);
        p.poly([[u, 0.5], [u + 0.09, 0.5 + s * l], [u + 0.14, 0.5 + s * l * 0.85], [u + 0.09, 0.5]], k % 2 ? '#8fd44a' : '#4f9a3a');
      }
    },
  },
  {
    id: 'livery-forest-mossworks', pool: 'forest', name: 'Moss Works', base: '#2c5a3f', second: '#efe4bc',
    side(p) {
      p.poly([[2.2, -0.2], [0.35, -0.2], [-0.25, 0.06], [-2.2, 0.06], [-2.2, 0.22], [-0.1, 0.22], [0.55, -0.06], [2.2, -0.06]], '#efe4bc');
      p.poly([[2.2, -0.045], [0.56, -0.045], [-0.09, 0.235], [-0.05, 0.25], [0.6, -0.025], [2.2, -0.025]], '#d8902a');
      p.poly([[2.2, -0.225], [0.34, -0.225], [-0.26, 0.035], [-2.2, 0.035], [-2.2, 0.05], [-0.25, 0.05], [0.35, -0.21], [2.2, -0.21]], INK);
      p.word('KITE TYRES', 1.02, -0.13, 0.085, '#2c5a3f');
    },
    top(p, hood) {
      if (hood) {
        p.poly([[0, 0.24], [0.62, 0.24], [1.02, 0.4], [1.02, 0.6], [0.62, 0.76], [0, 0.76]], '#efe4bc');
        p.poly([[0, 0.2], [0.64, 0.2], [1.02, 0.355], [1.02, 0.38], [0.62, 0.225], [0, 0.225]], '#d8902a');
        p.poly([[0, 0.8], [0.64, 0.8], [1.02, 0.645], [1.02, 0.62], [0.62, 0.775], [0, 0.775]], '#d8902a');
      } else p.band(0.24, 0.76, '#efe4bc');
    },
  },
  {
    id: 'livery-forest-contour', pool: 'forest', name: 'Contour Map', base: '#2a4436', second: '#c8e06a',
    side(p) {
      const at = (x: number, k: number): number => -0.4 + k * 0.075 + (0.05 + 0.012 * k) * Math.sin(x * 1.7 + 0.6) + 0.035 * Math.sin(x * 3.9 + k * 0.35);
      for (let k = 0; k < 9; k++) for (let x = -2.2; x < 2.2; x += 0.1) {
        const w = k % 3 === 0 ? 0.015 : 0.0075;
        p.poly([[x, at(x, k) - w], [x + 0.102, at(x + 0.102, k) - w], [x + 0.102, at(x + 0.102, k) + w], [x, at(x, k) + w]], k % 3 === 0 ? '#d8f07a' : '#8fc06a');
      }
      p.disc(-1.05, 0.13, 0.05, '#ff7a2a');
      p.disc(-1.05, 0.13, 0.026, CREAM);
      p.word('DUSKVALE OIL', 1.15, -0.34, 0.065, '#ffb04a');
    },
    top(p) {
      for (let k = 0; k < 7; k++) {
        const r = 0.09 + k * 0.085;
        for (let i = 0; i < 34; i++) {
          const a = (i / 34) * Math.PI * 2;
          const b = ((i + 1) / 34) * Math.PI * 2;
          const q = (t: number, d: number): [number, number] => {
            const e = r * (1 + 0.16 * Math.sin(t * 3 + k * 0.4) + 0.08 * Math.sin(t * 5)) + d;
            return [0.45 + Math.cos(t) * e, 0.5 + Math.sin(t) * e];
          };
          const w = k % 3 === 0 ? 0.011 : 0.006;
          p.poly([q(a, -w), q(b, -w), q(b, w), q(a, w)], k % 3 === 0 ? '#d8f07a' : '#8fc06a');
        }
      }
    },
  },
  {
    id: 'livery-forest-timber', pool: 'forest', name: 'Timber', base: '#1a1613', second: '#d08a42',
    side(p) {
      const tones = ['#d08a42', '#b06a2c', '#e0a45c', '#8a4e20'];
      for (let k = 0; k < 11; k++) {
        const x = -2.15 + k * 0.2;
        const l = 0.13 - k * 0.006;
        p.poly([[x, -0.5], [x + l, -0.5], [x + l + 0.4, 0.3], [x + 0.4, 0.3]], tones[k % 4] ?? '#d08a42');
      }
      p.word('COPPERJAY TOOLS', 1.0, -0.31, 0.07, '#e0a45c');
      p.band(-0.395, -0.38, '#d08a42');
    },
    top(p, hood) {
      const [u, v] = [hood ? 0.52 : 0.4, 0.5];
      const tones = ['#8a4e20', '#d08a42', '#b06a2c', '#e0a45c', '#b06a2c', '#d08a42', '#6a3a18'];
      tones.forEach((c, k) => p.disc(u, v, 0.34 - k * 0.046, c));
      p.poly([[u, v - 0.004], [u + 0.34, v - 0.03], [u + 0.34, v + 0.02]], '#1a1613');
    },
  },
  {
    id: 'livery-forest-autumn', pool: 'forest', name: 'Autumn Drift', base: '#f3e7cc', second: '#f08a2a',
    side(p) {
      const r = chance(41);
      const tones = ['#f08a2a', '#d8481e', '#ffc24a', '#b8301e'];
      for (let k = 0; k < 96; k++) {
        const t = r();
        const x = -2.05 + 3.3 * t ** 1.4;
        const y = -0.38 + r() * 0.6;
        const s = (0.1 - 0.055 * t) * (0.7 + 0.6 * r());
        const a = r() * 3.1;
        const [c, d] = [Math.cos(a) * s, Math.sin(a) * s];
        p.poly([[x + c * 1.5, y + d * 1.5], [x - d * 0.7, y + c * 0.7], [x - c * 1.5, y - d * 1.5], [x + d * 0.7, y - c * 0.7]], tones[k % 4] ?? '#f08a2a');
      }
      p.band(-0.5, -0.36, '#24382c');
      p.word('PINECREST FM', 1.15, -0.02, 0.08, '#24382c');
    },
    top(p) {
      const r = chance(7);
      const tones = ['#f08a2a', '#d8481e', '#ffc24a', '#b8301e'];
      for (let k = 0; k < 40; k++) {
        const u = r() ** 1.6;
        const v = 0.06 + r() * 0.88;
        const s = 0.062 - 0.03 * u;
        const a = r() * 3.1;
        const [c, d] = [Math.cos(a) * s, Math.sin(a) * s];
        p.poly([[u + c * 1.5, v + d * 1.5], [u - d * 0.7, v + c * 0.7], [u - c * 1.5, v - d * 1.5], [u + d * 0.7, v - c * 0.7]], tones[k % 4] ?? '#f08a2a');
      }
    },
  },
  // ---------------------------------------------------------------- desert: orange, black, red, sand
  {
    id: 'livery-desert-dunewave', pool: 'desert', name: 'Dune Wave', base: '#f2a83c', second: '#2a1610',
    side(p) {
      p.poly(under(wave(-0.02, 0.075, 0.62, 0.2), -0.6), '#e8702a');
      p.poly(under(wave(-0.13, 0.07, 0.5, 1.4), -0.6), '#b83a1e');
      p.poly(under(wave(-0.25, 0.05, 0.42, 0.7), -0.6), '#2a1610');
      p.word('SUNDRIFT SNACKS', 1.0, -0.355, 0.062, '#f2a83c');
    },
    top(p) {
      for (const [v, a, c] of [[0.3, 0.07, '#e8702a'], [0.2, 0.06, '#b83a1e'], [0.11, 0.05, '#2a1610']] as const) for (const s of [0, 1]) {
        const e: Array<[number, number]> = [];
        for (let u = -0.05; u <= 1.06; u += 0.05) e.push([u, s ? 1 - v - a * Math.sin(u * 7 + v * 9) : v + a * Math.sin(u * 7 + v * 9)]);
        p.poly([...e, [1.06, s], [-0.05, s]], c);
      }
    },
  },
  {
    id: 'livery-desert-scorpion', pool: 'desert', name: 'Scorpion', base: '#17120f', second: '#ff7a1e',
    side(p) {
      // The tail: plates that grow smaller toward the sting over the front wing
      for (let k = 0; k < 13; k++) {
        const t = k / 12;
        const x = -1.95 + 3.35 * t;
        const y = -0.2 + 0.27 * Math.sin(Math.PI * (0.05 + 0.8 * t));
        const s = 0.17 * (1 - 0.6 * t);
        p.poly([[x - s * 0.85, y - s], [x + s * 0.55, y - s * 0.82], [x + s * 1.02, y], [x + s * 0.55, y + s * 0.82], [x - s * 0.85, y + s], [x - s * 0.45, y]], k % 2 ? '#ff7a1e' : '#ffa23a');
      }
      p.poly([[1.44, 0.05], [1.62, 0.06], [1.86, -0.1], [1.6, -0.005], [1.44, -0.015]], '#ffd23a');
      p.band(-0.4, -0.375, '#ff7a1e');
    },
    top(p) {
      for (let k = 0; k < 8; k++) {
        const u = 0.04 + k * 0.115;
        const w = 0.2 - k * 0.018;
        p.poly([[u, 0.5 - w], [u + 0.07, 0.5 - w * 0.85], [u + 0.105, 0.5], [u + 0.07, 0.5 + w * 0.85], [u, 0.5 + w], [u + 0.035, 0.5]], k % 2 ? '#ff7a1e' : '#ffa23a');
      }
    },
  },
  {
    id: 'livery-desert-sunstone', pool: 'desert', name: 'Sunstone', base: '#c8322a', second: '#ffce3a',
    side(p) {
      for (let k = 0; k < 13; k++) {
        const a = Math.PI * (0.02 + k * 0.075);
        const b = a + Math.PI * 0.036;
        p.poly([[-0.55, -0.42], [-0.55 + Math.cos(a) * 3.4, -0.42 + Math.sin(a) * 1.7], [-0.55 + Math.cos(b) * 3.4, -0.42 + Math.sin(b) * 1.7]], k % 2 ? '#ff8a2a' : '#ffce3a');
      }
      p.disc(-0.55, -0.42, 0.36, '#7a1420');
      p.disc(-0.55, -0.42, 0.29, '#ffce3a');
      p.band(-0.5, -0.385, INK);
    },
    top(p) {
      for (let k = 0; k < 9; k++) {
        const a = Math.PI * (0.56 + k * 0.104);
        const b = a + 0.17;
        p.poly([[1.02, 0.5], [1.02 + Math.cos(a) * 1.7, 0.5 + Math.sin(a) * 1.7], [1.02 + Math.cos(b) * 1.7, 0.5 + Math.sin(b) * 1.7]], k % 2 ? '#ff8a2a' : '#ffce3a');
      }
      p.disc(1.02, 0.5, 0.22, '#7a1420');
      p.disc(1.02, 0.5, 0.17, '#ffce3a');
    },
  },
  {
    id: 'livery-desert-mesa', pool: 'desert', name: 'Mesa Layers', base: '#ecd09a', second: '#a8401e',
    side(p) {
      const steps = (y: number, d: number, s: number): Array<[number, number]> => {
        const out: Array<[number, number]> = [[-2.2, -0.6], [-2.2, y]];
        const r = chance(s);
        let [x, up] = [-2.2, true];
        while (x < 2.1) {
          const l = 0.2 + r() * 0.42;
          out.push([x + l, up ? y : y - d], [x + l + 0.05, up ? y - d : y]);
          x += l + 0.05;
          up = !up;
        }
        return [...out, [2.2, up ? y : y - d], [2.2, -0.6]];
      };
      p.poly(steps(0.1, 0.11, 3), '#dd8a4a');
      p.poly(steps(-0.06, 0.09, 8), '#c25a2a');
      p.poly(steps(-0.19, 0.08, 21), '#8a2c1a');
      p.band(-0.5, -0.33, '#4a1a14');
      p.word('LARKSPUR FREIGHT', 1.0, -0.37, 0.055, '#ecd09a');
    },
    top(p) {
      p.band(0, 0.1, '#8a2c1a');
      p.band(0.1, 0.2, '#c25a2a');
      p.band(0.2, 0.27, '#dd8a4a');
      p.band(0.73, 0.8, '#dd8a4a');
      p.band(0.8, 0.9, '#c25a2a');
      p.band(0.9, 1, '#8a2c1a');
    },
  },
  {
    id: 'livery-desert-rattler', pool: 'desert', name: 'Rattler', base: '#ea7c22', second: '#1c1412',
    side(p) {
      p.band(-0.17, 0.13, '#1c1412');
      for (let x = -2.1, k = 0; x < 2.15; x += 0.3, k++) {
        p.poly([[x, -0.02], [x + 0.14, 0.105], [x + 0.28, -0.02], [x + 0.14, -0.145]], '#ffd48a');
        p.poly([[x + 0.055, -0.02], [x + 0.14, 0.055], [x + 0.225, -0.02], [x + 0.14, -0.095]], k % 2 ? '#c8321e' : '#ea7c22');
      }
      p.band(0.15, 0.165, '#1c1412');
      p.band(-0.205, -0.19, '#1c1412');
    },
    top(p) {
      p.band(0.33, 0.67, '#1c1412');
      for (let u = -0.02, k = 0; u < 1; u += 0.17, k++) {
        p.poly([[u, 0.5], [u + 0.08, 0.645], [u + 0.16, 0.5], [u + 0.08, 0.355]], '#ffd48a');
        p.poly([[u + 0.032, 0.5], [u + 0.08, 0.585], [u + 0.128, 0.5], [u + 0.08, 0.415]], k % 2 ? '#c8321e' : '#ea7c22');
      }
    },
  },
  {
    id: 'livery-desert-fuelline', pool: 'desert', name: 'Fuel Line', base: '#f6ead0', second: '#d8401e',
    side(p) {
      const run = (y: number, w: number, c: string): void => p.poly([[2.2, y], [-0.5, y], [-1.15, y + 0.36], [-2.2, y + 0.36], [-2.2, y + 0.36 + w], [-1.13, y + 0.36 + w], [-0.47, y + w], [2.2, y + w]], c);
      run(-0.33, 0.085, '#8a1c1e');
      run(-0.235, 0.085, '#d8401e');
      run(-0.14, 0.085, '#f59a2a');
      p.word('EMBERCOLA', 1.0, 0.03, 0.1, '#8a1c1e');
    },
    top(p) {
      p.band(0.36, 0.445, '#8a1c1e');
      p.band(0.455, 0.54, '#d8401e');
      p.band(0.55, 0.635, '#f59a2a');
    },
  },
  // ---------------------------------------------------------------- snow: white, blues, northern lights
  {
    id: 'livery-snow-iceshard', pool: 'snow', name: 'Ice Shard', base: '#f4f8ff', second: '#1f66c8',
    side(p) {
      const tones = ['#1f66c8', '#58b8f0', '#123a80', '#a8dcff'];
      const r = chance(19);
      for (let k = 0; k < 17; k++) {
        const x = -2.1 + k * 0.215;
        const h = (0.62 - k * 0.026) * (0.6 + 0.55 * r());
        p.poly([[x - 0.02, -0.5], [x + 0.17, -0.5], [x + 0.42, -0.5 + h], [x + 0.3, -0.5 + h * 0.82]], tones[k % 4] ?? '#1f66c8');
      }
      p.word('NOVALUBE', 1.2, 0.05, 0.08, '#123a80');
    },
    top(p) {
      const tones = ['#1f66c8', '#58b8f0', '#123a80', '#a8dcff'];
      for (let k = 0; k < 8; k++) for (const s of [0, 1]) {
        const u = -0.02 + k * 0.125;
        const h = 0.36 - k * 0.028 - (k % 2) * 0.07;
        const v = (x: number): number => (s ? 1 - x : x);
        p.poly([[u, v(0)], [u + 0.13, v(0)], [u + 0.24, v(h)], [u + 0.17, v(h * 0.8)]], tones[(k + s) % 4] ?? '#1f66c8');
      }
    },
  },
  {
    id: 'livery-snow-glacier', pool: 'snow', name: 'Glacier', base: '#1c4c9c', second: '#eaf5ff',
    side(p) {
      p.poly([[2.2, -0.5], [0.95, -0.5], [-0.5, 0.3], [-1.5, 0.3], [0.05, -0.5], [-2.2, -0.5], [-2.2, -0.3], [-0.55, -0.3], [-1.85, 0.3], [2.2, 0.3]], '#1c4c9c');
      p.poly([[1.35, -0.5], [0.35, -0.5], [-1.15, 0.3], [-0.15, 0.3]], '#eaf5ff');
      p.poly([[0.27, -0.5], [0.13, -0.5], [-1.37, 0.3], [-1.23, 0.3]], '#5ad0f0');
      p.poly([[0.05, -0.5], [-0.02, -0.5], [-1.52, 0.3], [-1.45, 0.3]], '#eaf5ff');
      p.poly([[1.5, -0.5], [1.43, -0.5], [-0.07, 0.3], [0, 0.3]], '#5ad0f0');
      p.word('OKTRA', 1.28, 0.03, 0.12, '#eaf5ff');
    },
    top(p) {
      p.poly([[-0.05, 0.1], [0.4, 0], [0.95, 0], [0.45, 1], [-0.05, 1]], '#eaf5ff');
      p.poly([[0.98, 0], [1.04, 0], [0.54, 1], [0.48, 1]], '#5ad0f0');
    },
  },
  {
    id: 'livery-snow-snowline', pool: 'snow', name: 'Snowline', base: '#162e5c', second: '#f0f6ff',
    side(p) {
      const peaks: ReadonlyArray<readonly [number, number]> = [[-1.95, 0.3], [-1.45, 0.42], [-0.95, 0.27], [-0.5, 0.48], [0.05, 0.33], [0.55, 0.44], [1.05, 0.28], [1.5, 0.36], [1.95, 0.22]];
      for (const [x, h] of peaks) p.poly([[x - h * 1.05, -0.36], [x, -0.36 + h], [x + h * 1.05, -0.36]], '#3f6cb4');
      for (const [x, h] of peaks) p.poly([[x, -0.36 + h], [x + h * 0.46, -0.36 + h * 0.56], [x + h * 0.2, -0.36 + h * 0.64], [x + 0.01, -0.36 + h * 0.48], [x - h * 0.2, -0.36 + h * 0.66], [x - h * 0.46, -0.36 + h * 0.56]], '#f0f6ff');
      p.band(-0.5, -0.345, '#f0f6ff');
      p.word('LARKSPUR FREIGHT', 1.0, -0.378, 0.05, '#162e5c');
    },
    top(p, hood) {
      for (const [u, s] of hood ? ([[0.2, 0.3], [0.5, 0.42]] as const) : ([[0.3, 0.36]] as const)) {
        p.poly([[u - 0.16, 0.5 - s], [u + s * 0.95, 0.5], [u - 0.16, 0.5 + s]], '#3f6cb4');
        p.poly([[u + s * 0.95, 0.5], [u + s * 0.4, 0.5 - s * 0.44], [u + s * 0.5, 0.5 - s * 0.16], [u + s * 0.34, 0.5], [u + s * 0.5, 0.5 + s * 0.18], [u + s * 0.4, 0.5 + s * 0.44]], '#f0f6ff');
      }
    },
  },
  {
    id: 'livery-snow-northlight', pool: 'snow', name: 'Northern Light', base: '#121a3a', second: '#4affc0',
    side(p) {
      p.sweep(1.9, -0.34, -2.1, 0.1, 0.03, 0.3, '#1c8a8a');
      p.sweep(1.7, -0.3, -2.1, 0.15, 0.02, 0.17, '#4affc0');
      p.sweep(1.95, -0.2, -2.1, -0.12, 0.012, 0.13, '#9a5aff');
      p.sweep(1.4, -0.24, -2.1, 0.2, 0.006, 0.03, '#eafff6');
      const r = chance(5);
      for (let k = 0; k < 22; k++) p.disc(-1.9 + r() * 3.9, -0.02 + r() * 0.24, 0.006 + r() * 0.008, '#dfe8ff');
    },
    top(p) {
      p.sweep(1.05, 0.16, -0.05, 0.7, 0.05, 0.4, '#1c8a8a');
      p.sweep(1.05, 0.2, -0.05, 0.78, 0.03, 0.22, '#4affc0');
      p.sweep(1.05, 0.32, -0.05, 0.98, 0.02, 0.1, '#9a5aff');
    },
  },
  {
    id: 'livery-snow-frostcheck', pool: 'snow', name: 'Frost Check', base: '#eaf2ff', second: '#1296d0',
    side(p) {
      for (let i = 0; i < 40; i++) for (let j = 0; j < 7; j++) {
        if ((i + j) % 2) continue;
        const x = -2.1 + i * 0.1;
        const s = 0.05 * Math.max(0, Math.min(1, 1.45 - i / 24));
        if (s < 0.006) continue;
        const [cx, cy] = [x + 0.05, -0.39 + j * 0.1];
        p.poly([[cx - s, cy - s], [cx + s, cy - s], [cx + s, cy + s], [cx - s, cy + s]], j < 3 ? '#0f4a86' : '#1296d0');
      }
      p.word('VELVETROAD', 1.15, -0.02, 0.08, '#0f4a86');
    },
    top(p) {
      for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) {
        if ((i + j) % 2) continue;
        const s = 0.042 * Math.max(0, 1.1 - i / 11);
        const [u, v] = [0.04 + i * 0.084, 0.04 + j * 0.084];
        if (s > 0.005) p.poly([[u - s, v - s], [u + s, v - s], [u + s, v + s], [u - s, v + s]], j % 3 ? '#1296d0' : '#0f4a86');
      }
    },
  },
  {
    id: 'livery-snow-winterworks', pool: 'snow', name: 'Winter Works', base: '#fbfdff', second: '#1d3f8c',
    side(p) {
      p.band(-0.02, 0.05, '#1d3f8c');
      p.band(-0.105, -0.035, '#3fa0e8');
      p.band(-0.19, -0.12, '#a8dcff');
      p.poly([[-0.95, 0.3], [-2.2, 0.3], [-2.2, -0.5], [-1.55, -0.5]], '#1d3f8c');
      p.poly([[-0.87, 0.3], [-0.92, 0.3], [-1.52, -0.5], [-1.47, -0.5]], '#3fa0e8');
      p.word('NOVALUBE', 1.05, -0.3, 0.09, '#1d3f8c');
    },
    top(p, hood) {
      p.band(0.08, 0.16, '#1d3f8c');
      p.band(0.18, 0.25, '#3fa0e8');
      p.band(0.75, 0.82, '#3fa0e8');
      p.band(0.84, 0.92, '#1d3f8c');
      if (!hood) return;
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        const q = (r: number, w: number): [number, number] => [0.42 + Math.cos(a) * r - Math.sin(a) * w, 0.5 + Math.sin(a) * r + Math.cos(a) * w];
        p.poly([q(0, -0.012), q(0.18, -0.012), q(0.18, 0.012), q(0, 0.012)], '#3fa0e8');
        for (const s of [-1, 1]) p.poly([q(0.09, 0), q(0.14, s * 0.05), q(0.16, s * 0.045), q(0.115, 0)], '#3fa0e8');
      }
    },
  },
  // ---------------------------------------------------------------- city: neon, streets, retro
  {
    id: 'livery-city-neongrid', pool: 'city', name: 'Neon Grid', base: '#150c2a', second: '#ff3aa8',
    side(p) {
      p.fade(-2.2, 2.2, -0.12, 0.02, '#ff3aa8');
      p.band(-0.135, -0.118, '#ffd0f0');
      for (const y of [-0.16, -0.195, -0.245, -0.31, -0.39]) p.band(y - 0.005, y + 0.005, '#2de2e6');
      for (let k = -14; k <= 14; k++) p.poly([[k * 0.12 - 0.004, -0.125], [k * 0.12 + 0.004, -0.125], [k * 0.3 + 0.009, -0.45], [k * 0.3 - 0.009, -0.45]], '#2de2e6');
      p.word('NEONMILE', -1.15, 0.09, 0.1, '#2de2e6');
      p.word('NEONMILE', 1.15, 0.05, 0.085, '#2de2e6');
    },
    top(p) {
      for (let k = 0; k <= 10; k++) p.band(k * 0.1 - 0.004, k * 0.1 + 0.004, '#2de2e6');
      for (let k = 0; k < 8; k++) {
        const u = 1 - 0.62 * 0.72 ** k * 1.6;
        p.poly([[u, 0], [u + 0.012, 0], [u + 0.012, 1], [u, 1]], '#ff3aa8');
      }
    },
  },
  {
    id: 'livery-city-skyline', pool: 'city', name: 'Skyline', base: '#2a1450', second: '#ffcf4a',
    side(p) {
      const r = chance(77);
      p.fade(2.2, -2.2, -0.5, 0.3, '#ff6a5a');
      for (const [c, lo] of [['#4a2a86', 0.12], ['#160a2c', 0]] as const) {
        for (let x = -2.15; x < 2.1; ) {
          const w = 0.11 + r() * 0.17;
          const h = lo + 0.16 + r() * 0.3;
          p.poly([[x, -0.5], [x + w, -0.5], [x + w, -0.45 + h], [x, -0.45 + h]], c);
          if (lo === 0) for (let i = 0; i < 3; i++) for (let j = 0; j < 6; j++) {
            const [wx, wy] = [x + 0.025 + i * 0.045, -0.4 + j * 0.055];
            if (wx + 0.02 < x + w - 0.01 && wy + 0.03 < -0.45 + h && r() > 0.45) p.poly([[wx, wy], [wx + 0.022, wy], [wx + 0.022, wy + 0.028], [wx, wy + 0.028]], r() > 0.3 ? '#ffcf4a' : '#5ae0ff');
          }
          x += w + 0.02;
        }
      }
    },
    top(p) {
      p.poly([[0, 0], [0.5, 0], [0.2, 1], [0, 1]], '#ff6a5a');
      p.poly([[0.54, 0], [0.6, 0], [0.3, 1], [0.24, 1]], '#ffcf4a');
      p.poly([[0.64, 0], [0.67, 0], [0.37, 1], [0.34, 1]], '#5ae0ff');
    },
  },
  {
    id: 'livery-city-nightshift', pool: 'city', name: 'Night Shift', base: '#0e0c16', second: '#2ee3e6',
    side(p) {
      const r = chance(12);
      for (let k = 0; k < 46; k++) {
        const y = -0.4 + r() * 0.62;
        const l = 0.25 + r() * 1.3;
        const x = 1.95 - r() * 3.4;
        const h = 0.006 + r() * 0.016;
        p.poly([[x, y], [x - l, y], [x - l, y + h], [x, y + h]], ['#2de2e6', '#ff2e96', '#fff4e0', '#7a2cff'][k % 4] ?? '#2de2e6');
      }
      p.poly([[-0.7, -0.5], [-1.0, -0.5], [-0.72, 0.3], [-0.42, 0.3]], '#ff2e96');
      p.poly([[-1.06, -0.5], [-1.16, -0.5], [-0.88, 0.3], [-0.78, 0.3]], '#2de2e6');
    },
    top(p) {
      p.poly([[0.95, 0], [0.7, 0], [0.4, 1], [0.65, 1]], '#ff2e96');
      p.poly([[0.65, 0], [0.57, 0], [0.27, 1], [0.35, 1]], '#2de2e6');
    },
  },
  {
    id: 'livery-city-underground', pool: 'city', name: 'Underground', base: '#f6f4ee', second: '#1f3a8c',
    side(p) {
      const line = (pts: Pts, w: number, c: string): void => {
        for (let i = 0; i + 1 < pts.length; i++) {
          const [a, b] = [pts[i] ?? [0, 0], pts[i + 1] ?? [0, 0]];
          const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          const [nx, ny] = [(-(b[1] - a[1]) / l) * w, ((b[0] - a[0]) / l) * w];
          p.poly([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]], c);
          p.disc(b[0], b[1], w, c);
        }
      };
      line([[2.2, -0.3], [0.8, -0.3], [0.45, 0.05], [-0.9, 0.05], [-1.1, 0.16], [-2.2, 0.16]], 0.026, '#e0303a');
      line([[2.2, -0.2], [0.95, -0.2], [0.62, 0.13], [-0.55, 0.13], [-1.0, -0.32], [-2.2, -0.32]], 0.026, '#1f6fd0');
      line([[2.2, 0.04], [1.3, 0.04], [0.92, -0.36], [-0.6, -0.36], [-1.05, 0.02], [-2.2, 0.02]], 0.026, '#f0b01e');
      line([[2.2, -0.1], [1.0, -0.1], [0.75, -0.28], [-1.3, -0.28], [-1.7, 0.08], [-2.2, 0.08]], 0.026, '#2a9a5a');
      for (const [x, y] of [[1.5, -0.3], [1.5, -0.2], [0.2, 0.05], [-0.4, -0.28], [-0.72, 0.05], [-1.5, -0.32], [-1.4, 0.16], [0.4, -0.36], [1.55, 0.04]] as const) {
        p.disc(x, y, 0.036, INK);
        p.disc(x, y, 0.022, CREAM);
      }
    },
    top(p) {
      p.band(0.2, 0.26, '#e0303a');
      p.band(0.3, 0.36, '#1f6fd0');
      p.band(0.64, 0.7, '#f0b01e');
      p.band(0.74, 0.8, '#2a9a5a');
      for (const [u, v] of [[0.25, 0.23], [0.6, 0.33], [0.35, 0.67], [0.75, 0.77]] as const) {
        p.disc(u, v, 0.045, INK);
        p.disc(u, v, 0.028, CREAM);
      }
    },
  },
  {
    id: 'livery-city-arcade', pool: 'city', name: 'Arcade 88', base: '#fdf6ee', second: '#ff4f8a',
    side(p) {
      const r = chance(88);
      const tones = ['#ff4f8a', '#1fb8b0', '#ffc83a', '#5a3ad8'];
      for (let k = 0; k < 34; k++) {
        const x = -2.0 + (k / 34) * 3.95 + r() * 0.08;
        const y = -0.36 + r() * 0.54;
        const c = tones[k % 4] ?? '#ff4f8a';
        const s = 0.045 + r() * 0.03;
        if (k % 4 === 0) p.poly([[x - s, y - s], [x + s, y - s * 0.6], [x - s * 0.2, y + s]], c);
        else if (k % 4 === 1) p.disc(x, y, s * 0.8, c);
        else if (k % 4 === 2) for (let q = 0; q < 4; q++) p.poly([[x + q * 0.045, y + (q % 2 ? 0.03 : 0)], [x + (q + 1) * 0.045, y + (q % 2 ? 0 : 0.03)], [x + (q + 1) * 0.045, y + (q % 2 ? 0.014 : 0.044)], [x + q * 0.045, y + (q % 2 ? 0.044 : 0.014)]], c);
        else p.poly([[x - s, y - s * 0.3], [x + s, y - s * 0.3], [x + s, y + s * 0.3], [x - s, y + s * 0.3]], c);
      }
      p.band(-0.5, -0.38, '#5a3ad8');
    },
    top(p) {
      p.poly([[0, 0], [0.42, 0], [0, 0.6]], '#1fb8b0');
      p.poly([[1.02, 1], [0.55, 1], [1.02, 0.4]], '#ff4f8a');
      p.disc(0.3, 0.8, 0.09, '#ffc83a');
      p.disc(0.78, 0.2, 0.07, '#5a3ad8');
    },
  },
  {
    id: 'livery-city-midnightcab', pool: 'city', name: 'Midnight Cab', base: '#ffc21e', second: '#17130f',
    side(p) {
      p.band(-0.09, 0.07, '#17130f');
      for (let i = 0; i < 54; i++) for (const j of [0, 1]) if ((i + j) % 2 === 0) {
        const x = -2.2 + i * 0.082;
        p.poly([[x, -0.085 + j * 0.075], [x + 0.082, -0.085 + j * 0.075], [x + 0.082, -0.01 + j * 0.075], [x, -0.01 + j * 0.075]], '#fff4e0');
      }
      p.band(-0.5, -0.31, '#17130f');
      p.word('OFF DUTY', -1.05, -0.355, 0.075, '#ffc21e');
      p.word('OFF DUTY', 1.05, -0.355, 0.075, '#ffc21e');
    },
    top(p) {
      p.band(0.4, 0.6, '#17130f');
      for (let i = 0; i < 12; i++) for (const j of [0, 1]) if ((i + j) % 2 === 0) p.poly([[i * 0.088, 0.41 + j * 0.09], [i * 0.088 + 0.088, 0.41 + j * 0.09], [i * 0.088 + 0.088, 0.5 + j * 0.09], [i * 0.088, 0.5 + j * 0.09]], '#fff4e0');
    },
  },
  ...LAND_ART,
];

const BY_ID = new Map(LIVERY_ART.map((l) => [l.id, l]));

export function liveryArt(id: string | null): Livery | undefined {
  return id === null ? undefined : BY_ID.get(id);
}

export const poolOf = (pool: LiveryPool): readonly Livery[] => LIVERY_ART.filter((l) => l.pool === pool);
