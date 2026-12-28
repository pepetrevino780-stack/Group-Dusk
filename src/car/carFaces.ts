// Nose and tail: everything there is a strip that runs along the outline of the body, so lamps,
// grilles and bumpers follow its corners instead of being stuck on.
import * as THREE from 'three';
import { getCarDef } from './carDefs';
import { deckY, halfAt, type P3, type Soup } from './bodyShape';
import { BODY } from './bodySpec';
import { buildNewBumper } from './carExtras';
import { Parts } from './parts';
import type { CarId } from '../types';

/** A point of the outline: position and outward direction (plan view). */
interface Edge { x: number; z: number; nx: number; nz: number; s: number }

/** Half outline of the front (dir 1) or rear (-1): from the centre round the corner and back along the side. */
function outline(carId: CarId, dir: number, wrap: number): Edge[] {
  const hx = getCarDef(carId).cfg.dims.hx;
  const tip = halfAt(carId, dir * hx);
  const pts: Array<readonly [number, number]> = [];
  for (let k = 0; k < 9; k++) pts.push([hx, (tip * k) / 8.4]);
  pts.push([hx, tip]);
  for (let k = 1; k <= 14; k++) {
    const x = hx - wrap * (k / 14) ** 1.8;
    pts.push([x, halfAt(carId, dir * x)]);
  }
  let s = 0;
  return pts.map(([x, z], i) => {
    const a = pts[Math.max(0, i - 1)] ?? [x, z];
    const b = pts[Math.min(pts.length - 1, i + 1)] ?? [x, z];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    if (i > 0) s += Math.hypot(x - a[0], z - a[1]);
    return { x: dir * x, z, nx: (dir * (b[1] - a[1])) / l, nz: (a[0] - b[0]) / l, s };
  });
}

export class Face {
  private readonly line: Edge[];
  readonly dir: number;
  /** Distance along the outline from the centre to the corner. */
  readonly corner: number;

  constructor(carId: CarId, dir: number, wrap = 0.56) {
    this.dir = dir;
    this.line = outline(carId, dir, wrap);
    this.corner = halfAt(carId, dir * getCarDef(carId).cfg.dims.hx);
  }

  /** Point at distance s from the centre (side +-1), `off` outside the body. */
  at(s: number, y: number, off: number, side: number): P3 {
    const L = this.line;
    let i = 1;
    while (i < L.length - 1 && (L[i]?.s ?? 0) < s) i++;
    const a = L[i - 1];
    const b = L[i];
    if (!a || !b) return [0, y, 0];
    const t = Math.max(0, Math.min(1, (s - a.s) / Math.max(1e-6, b.s - a.s)));
    const m = (p: number, q: number): number => p + (q - p) * t;
    return [m(a.x, b.x) + m(a.nx, b.nx) * off, y, side * (m(a.z, b.z) + m(a.nz, b.nz) * off)];
  }

  get length(): number {
    return this.line[this.line.length - 1]?.s ?? 1;
  }

  /** Raised panel between s0 and s1; heights may differ at both ends. Closed round its rim. */
  panel(soup: Soup, side: number, s0: number, s1: number, lo: readonly [number, number], hi: readonly [number, number], off: number, back = 0): void {
    const n = Math.max(2, Math.ceil(Math.abs(s1 - s0) / 0.045));
    const top: P3[] = [];
    const bot: P3[] = [];
    const topB: P3[] = [];
    const botB: P3[] = [];
    for (let k = 0; k <= n; k++) {
      const f = k / n;
      const s = s0 + (s1 - s0) * f;
      const y0 = lo[0] + (lo[1] - lo[0]) * f;
      const y1 = hi[0] + (hi[1] - hi[0]) * f;
      top.push(this.at(s, y1, off, side));
      bot.push(this.at(s, y0, off, side));
      topB.push(this.at(s, y1, back, side));
      botB.push(this.at(s, y0, back, side));
    }
    const out = (p: P3): P3 => [this.dir * 0.5 * Math.max(0.1, 1.2 - Math.abs(p[2])), 0, side * Math.max(0, Math.abs(p[2]) - 0.55) * 3];
    soup.loft([top, bot], out).loft([top, topB], () => [0, 1, 0]).loft([bot, botB], () => [0, -1, 0]);
    const e = (i: number, d: number): void => {
      const a = top[i];
      const b = bot[i];
      const c = botB[i];
      const q = topB[i];
      const near = top[i === 0 ? 1 : i - 1];
      if (a && b && c && q && near) soup.quad(a, b, c, q, [(a[0] - near[0]) * d, 0, (a[2] - near[2]) * d]);
    };
    e(0, 1);
    e(n, 1);
  }

  /** Both sides at once, mirrored. */
  pair(soup: Soup, s0: number, s1: number, lo: readonly [number, number], hi: readonly [number, number], off: number, back = 0): void {
    for (const side of [-1, 1]) this.panel(soup, side, s0, s1, lo, hi, off, back);
  }

  /** Skirt with a vertical profile [height, distance out], all the way round. */
  sweep(soup: Soup, prof: ReadonlyArray<readonly [number, number]>, end = this.length): void {
    for (const side of [-1, 1]) {
      const rows: P3[][] = [];
      const n = 26;
      for (let k = 0; k <= n; k++) {
        const s = (end * k) / n;
        const fade = Math.min(1, (end - s) / 0.1 + 0.25);
        rows.push(prof.map(([y, o]): P3 => this.at(s, y, o * fade, side)));
      }
      const midY = ((prof[0]?.[0] ?? 0) + (prof[prof.length - 1]?.[0] ?? 0)) / 2;
      soup.loft(rows, (p) => [this.dir * Math.max(0.12, 1 - Math.abs(p[2])), (p[1] - midY) * 1.2, side * Math.max(0, Math.abs(p[2]) - 0.5) * 2]);
    }
  }
}


/** Round lamp facing dir: bowl, bulb, ribbed cover. */
function roundLamp(P: Parts, dir: number, r: number, at: P3, mat: 'headlight' | 'taillight', tilt = 0): void {
  const tmp = new Parts();
  tmp.in('chrome').geo(new THREE.SphereGeometry(r, 20, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.3, 1).rotateZ((dir * Math.PI) / 2));
  tmp.in(mat).geo(new THREE.CylinderGeometry(r * (mat === 'taillight' ? 0.86 : 0.55), r * (mat === 'taillight' ? 0.86 : 0.62), 0.016, 18).rotateZ(Math.PI / 2).translate(dir * 0.004, 0, 0));
  tmp.in('chrome').geo(new THREE.TorusGeometry(r, 0.009, 6, 24).rotateY(Math.PI / 2).translate(dir * 0.008, 0, 0));
  if (mat === 'headlight') tmp.in('lens').geo(new THREE.SphereGeometry(r, 18, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.24, 1).rotateZ((-dir * Math.PI) / 2).translate(dir * 0.008, 0, 0));
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  for (const k of ['chrome', 'headlight', 'taillight', 'lens'] as const) {
    const part = tmp.in(k);
    if (part.empty) continue;
    part.map((x, y, z) => [x * c - y * s + at[0], x * s + y * c + at[1], z + at[2]]);
    P.in(k).add(part);
  }
}

export interface FaceLamps { front: P3[]; rear: P3[] }

/** Lamps, grille and badge on the nose; lamps, plate and lid line on the tail. */
export function buildFaces(carId: CarId, P: Parts): FaceLamps {
  const b = BODY[carId];
  const hx = getCarDef(carId).cfg.dims.hx;
  const F = new Face(carId, 1);
  const R = new Face(carId, -1);
  const lamps: FaceLamps = { front: [], rear: [] };
  const top = deckY(carId, hx) + b.crown * 0.5;
  const c = F.corner;
  const glow = (s: number, y: number): void => {
    for (const side of [-1, 1]) lamps.front.push(F.at(s, y, 0.05, side));
  };
  const slats = (half: number, y0: number, y1: number, n: number, vertical = false): void => {
    F.pair(P.in('trim'), 0, half, [y0, y0], [y1, y1], 0.006);
    for (let k = 0; k < n; k++) {
      if (vertical) {
        const s = (half * (k + 0.5)) / n;
        F.pair(P.in('rim'), s - 0.004, s + 0.004, [y0 + 0.01, y0 + 0.01], [y1 - 0.01, y1 - 0.01], 0.014);
      } else {
        const y = y0 + ((y1 - y0) * (k + 0.5)) / n;
        F.pair(P.in('rim'), 0, half - 0.012, [y - 0.003, y - 0.003], [y + 0.003, y + 0.003], 0.013);
      }
    }
  };
  /** Glass lamp unit: dark housing, polished back, bulbs, ribs, clear cover. */
  const unit = (s0: number, s1: number, lo: readonly [number, number], hi: readonly [number, number], bulbs: number): void => {
    const g = 0.012;
    F.pair(P.in('trim'), s0 - g, s1 + g, [lo[0] - g, lo[1] - g], [hi[0] + g, hi[1] + g], 0.007);
    F.pair(P.in('chrome'), s0, s1, lo, hi, 0.012);
    for (let k = 0; k < bulbs; k++) {
      const a = s0 + ((s1 - s0) * (k + 0.2)) / bulbs;
      const e = s0 + ((s1 - s0) * (k + 0.8)) / bulbs;
      const t0 = (a - s0) / (s1 - s0);
      const l0 = lo[0] + (lo[1] - lo[0]) * t0;
      const h0 = hi[0] + (hi[1] - hi[0]) * t0;
      F.pair(P.in('headlight'), a, e, [l0 + (h0 - l0) * 0.22, l0 + (h0 - l0) * 0.22], [h0 - (h0 - l0) * 0.22, h0 - (h0 - l0) * 0.22], 0.017);
    }
    F.pair(P.in('lens'), s0, s1, lo, hi, 0.024, 0.012);
  };

  switch (b.lamps) {
    case 'quad': {
      const y = top - 0.115;
      slats(c + 0.02, y - 0.075, y + 0.075, 6);
      F.pair(P.in('chrome'), 0, c + 0.02, [y + 0.075, y + 0.075], [y + 0.083, y + 0.083], 0.014);
      for (const side of [-1, 1]) for (const [s, r] of [[c - 0.09, 0.07], [c - 0.255, 0.06]] as const) {
        const p = F.at(s, y, 0.012, side);
        roundLamp(P, 1, r, p, 'headlight');
      }
      F.pair(P.in('indicator'), c + 0.05, c + 0.14, [y - 0.03, y - 0.03], [y + 0.03, y + 0.03], 0.01);
      glow(c - 0.17, y);
      break;
    }
    case 'works': {
      // Four round lamps with bright rings in a black band; between them a narrow grille of upright bars
      const y = top - 0.12;
      F.pair(P.in('trim'), 0, c + 0.03, [y - 0.085, y - 0.08], [y + 0.075, y + 0.07], 0.008);
      F.pair(P.in('chrome'), 0, 0.155, [y - 0.092, y - 0.092], [y + 0.084, y + 0.084], 0.013);
      F.pair(P.in('trim'), 0, 0.143, [y - 0.08, y - 0.08], [y + 0.072, y + 0.072], 0.018);
      for (let k = 0; k < 6; k++) F.pair(P.in('chrome'), 0.012 + k * 0.024, 0.02 + k * 0.024, [y - 0.074, y - 0.074], [y + 0.066, y + 0.066], 0.024);
      F.pair(P.in('secondary'), 0, 0.143, [y - 0.012, y - 0.012], [y + 0.012, y + 0.012], 0.028);
      for (const side of [-1, 1]) for (const [s, r] of [[c - 0.085, 0.074], [c - 0.26, 0.074]] as const) {
        const p = F.at(s, y, 0.014, side);
        roundLamp(P, 1, r, p, 'headlight');
        P.in('headlight').geo(new THREE.TorusGeometry(r - 0.012, 0.0055, 6, 24).rotateY(Math.PI / 2).translate(p[0] + 0.012, p[1], p[2])); // light ring
      }
      F.pair(P.in('indicator'), c + 0.05, c + 0.13, [y - 0.028, y - 0.028], [y + 0.028, y + 0.028], 0.012);
      glow(c - 0.17, y);
      break;
    }
    case 'rect': {
      const y = top - 0.12;
      slats(c - 0.35, y - 0.06, y + 0.06, 5);
      unit(c - 0.32, c - 0.035, [y - 0.07, y - 0.07], [y + 0.07, y + 0.066], 1);
      F.pair(P.in('indicator'), c - 0.005, c + 0.13, [y - 0.066, y - 0.05], [y + 0.062, y + 0.045], 0.014);
      glow(c - 0.17, y);
      break;
    }
    case 'stack': {
      const y = top - 0.15;
      slats(c - 0.03, y - 0.1, y + 0.1, 4);
      F.pair(P.in('chrome'), 0, c - 0.03, [y + 0.1, y + 0.1], [y + 0.112, y + 0.112], 0.02);
      F.pair(P.in('chrome'), 0, c - 0.03, [y - 0.112, y - 0.112], [y - 0.1, y - 0.1], 0.02);
      F.panel(P.in('body'), 1, 0, 0.09, [y - 0.03, y - 0.03], [y + 0.03, y + 0.03], 0.026);
      F.panel(P.in('body'), -1, 0, 0.09, [y - 0.03, y - 0.03], [y + 0.03, y + 0.03], 0.026);
      unit(c - 0.3, c - 0.06, [y - 0.07, y - 0.07], [y + 0.07, y + 0.07], 1);
      F.pair(P.in('indicator'), c + 0.02, c + 0.12, [y - 0.05, y - 0.05], [y + 0.05, y + 0.05], 0.012);
      glow(c - 0.17, y);
      break;
    }
    case 'squares': {
      // Four square lamps in a black mask as wide as the car, a bright line round it
      const y = top - 0.12;
      F.pair(P.in('secondary'), 0, c + 0.04, [y - 0.098, y - 0.095], [y + 0.094, y + 0.09], 0.008);
      F.pair(P.in('trim'), 0, c + 0.03, [y - 0.086, y - 0.083], [y + 0.082, y + 0.078], 0.013);
      for (let k = 0; k < 3; k++) F.pair(P.in('rim'), 0, c - 0.42, [y - 0.052 + k * 0.05, y - 0.052 + k * 0.05], [y - 0.042 + k * 0.05, y - 0.042 + k * 0.05], 0.022);
      for (const [a, e] of [[c - 0.19, c - 0.035], [c - 0.385, c - 0.23]] as const) {
        F.pair(P.in('chrome'), a, e, [y - 0.07, y - 0.07], [y + 0.066, y + 0.066], 0.019);
        F.pair(P.in('headlight'), a + 0.03, e - 0.03, [y - 0.042, y - 0.042], [y + 0.038, y + 0.038], 0.024);
        F.pair(P.in('lens'), a, e, [y - 0.07, y - 0.07], [y + 0.066, y + 0.066], 0.031, 0.019);
      }
      F.pair(P.in('indicator'), c + 0.06, c + 0.15, [y - 0.066, y - 0.06], [y + 0.062, y + 0.056], 0.013);
      glow(c - 0.2, y);
      break;
    }
    case 'broad': {
      // Large lamps cut on a slant, a painted lid over their inner end, a slim grille
      const y = top - 0.085;
      slats(0.3, y - 0.05, y + 0.028, 2);
      F.pair(P.in('chrome'), 0, 0.3, [y - 0.06, y - 0.06], [y - 0.05, y - 0.05], 0.016);
      unit(0.35, c + 0.17, [y - 0.075, y - 0.03], [y + 0.05, y + 0.085], 2);
      F.pair(P.in('body'), 0.345, c - 0.12, [y + 0.022, y + 0.04], [y + 0.062, y + 0.08], 0.028);
      F.pair(P.in('indicator'), c + 0.19, c + 0.28, [y - 0.02, y], [y + 0.088, y + 0.092], 0.012);
      glow(c - 0.1, y);
      break;
    }
    case 'slit': {
      // A dark visor along the edge of the wedge, two narrow lamps a side
      const y = top - 0.02;
      F.pair(P.in('trim'), 0, c + 0.2, [y - 0.062, y - 0.005], [y - 0.002, y + 0.07], 0.007);
      F.pair(P.in('secondary'), 0, c + 0.2, [y - 0.074, y - 0.017], [y - 0.062, y - 0.005], 0.01);
      for (const [a, e] of [[c - 0.12, c + 0.05], [c - 0.33, c - 0.16]] as const) {
        const l = (s: number): number => y - 0.062 + (0.057 * s) / (c + 0.2);
        const u = (s: number): number => y - 0.002 + (0.072 * s) / (c + 0.2);
        F.pair(P.in('chrome'), a, e, [l(a) + 0.007, l(e) + 0.007], [u(a) - 0.007, u(e) - 0.007], 0.012);
        F.pair(P.in('headlight'), a + 0.02, e - 0.02, [l(a) + 0.018, l(e) + 0.018], [u(a) - 0.018, u(e) - 0.018], 0.018);
      }
      F.pair(P.in('indicator'), c + 0.1, c + 0.18, [y - 0.028, y - 0.004], [y + 0.028, y + 0.052], 0.014);
      glow(c - 0.1, y);
      break;
    }
    case 'raid': {
      // Black shield with two crossbars in the car's colour; a big round lamp at either end, a small one beside it
      const y = top - 0.17;
      F.pair(P.in('trim'), 0, c + 0.06, [y - 0.15, y - 0.11], [y + 0.12, y + 0.1], 0.008);
      for (const [q, h] of [[y + 0.045, 0.016], [y - 0.03, 0.016], [y - 0.1, 0.012]] as const) F.pair(P.in('body'), 0, c - 0.34, [q - h, q - h], [q + h, q + h], 0.03);
      F.pair(P.in('secondary'), 0, 0.1, [y - 0.028, y - 0.028], [y + 0.04, y + 0.04], 0.036);
      for (const side of [-1, 1]) {
        const p = F.at(c - 0.11, y, 0.014, side);
        roundLamp(P, 1, 0.098, p, 'headlight');
        P.in('headlight').geo(new THREE.TorusGeometry(0.084, 0.006, 6, 24).rotateY(Math.PI / 2).translate(p[0] + 0.014, p[1], p[2]));
        roundLamp(P, 1, 0.055, F.at(c - 0.275, y - 0.03, 0.014, side), 'headlight');
      }
      F.pair(P.in('indicator'), c + 0.08, c + 0.17, [y - 0.06, y - 0.05], [y + 0.05, y + 0.05], 0.014);
      glow(c - 0.12, y);
      break;
    }
    case 'pods': {
      // Lamps stand in the ends of the wings, leaning back.
      const x = hx - 0.13;
      const z = halfAt(carId, x) - 0.165;
      const y = deckY(carId, x) - 0.055;
      for (const side of [-1, 1]) {
        P.in('body').geo(new THREE.CylinderGeometry(0.128, 0.15, 0.24, 24, 1).rotateZ(-Math.PI / 2).rotateZ(0.3).translate(x - 0.07, y - 0.012, side * z));
        roundLamp(P, 1, 0.112, [x + 0.05, y + 0.024, side * z], 'headlight', 0.3);
        lamps.front.push([x + 0.1, y, side * z]);
      }
      F.pair(P.in('indicator'), c - 0.16, c + 0.02, [-0.19, -0.19], [-0.135, -0.135], 0.012);
      F.pair(P.in('trim'), 0, c - 0.2, [-0.19, -0.19], [-0.15, -0.15], 0.004);
      break;
    }
    case 'blade': {
      const y = top - 0.04;
      unit(c - 0.34, c + 0.14, [y - 0.055, y + 0.015], [y - 0.005, y + 0.085], 3);
      glow(c - 0.12, y);
      break;
    }
    case 'sleek': {
      const y = top - 0.075;
      slats(0.27, y - 0.045, y + 0.03, 3);
      F.pair(P.in('chrome'), 0, 0.275, [y + 0.03, y + 0.03], [y + 0.038, y + 0.038], 0.016);
      unit(0.33, c + 0.13, [y - 0.05, y + 0.005], [y + 0.045, y + 0.095], 2);
      F.pair(P.in('indicator'), c + 0.15, c + 0.24, [y + 0.0, y + 0.02], [y + 0.1, y + 0.105], 0.012);
      glow(c - 0.12, y + 0.01);
      break;
    }
  }
  if (!['pods', 'stack', 'slit', 'raid'].includes(b.lamps)) {
    const p = F.at(0, b.lamps === 'blade' ? top - 0.02 : top - 0.1, 0.02, 1);
    P.in('chrome').geo(new THREE.CylinderGeometry(0.032, 0.032, 0.012, 20).rotateZ(Math.PI / 2).translate(p[0], p[1], 0));
  }

  // ---- Tail ----
  const rt = deckY(carId, -hx) + b.crown * 0.5;
  const q = R.corner;
  const rear = (s: number, y: number): void => {
    for (const side of [-1, 1]) lamps.rear.push(R.at(s, y, 0.05, side));
  };
  const red = (s0: number, s1: number, y0: number, y1: number, mat: 'taillight' | 'indicator' | 'chrome' = 'taillight', cut = 0): void => {
    R.pair(P.in(mat), s0, s1, [y0, y0], [y1, y1], 0.016);
    for (let k = 1; k <= cut; k++) {
      const y = y0 + ((y1 - y0) * k) / (cut + 1);
      R.pair(P.in('trim'), s0, s1, [y - 0.003, y - 0.003], [y + 0.003, y + 0.003], 0.019);
    }
  };
  const house = (s0: number, s1: number, y0: number, y1: number): void => R.pair(P.in('trim'), s0 - 0.012, s1 + 0.012, [y0 - 0.012, y0 - 0.012], [y1 + 0.012, y1 + 0.012], 0.008);
  let plateY = rt - 0.2;
  switch (b.tail) {
    case 'blocks': {
      const y1 = rt - 0.07;
      const y0 = y1 - 0.14;
      house(q - 0.4, q + 0.06, y0, y1);
      red(q - 0.24, q + 0.06, y0, y1, 'taillight', 2);
      red(q - 0.33, q - 0.25, y0, y1, 'indicator', 2);
      red(q - 0.4, q - 0.34, y0, y1, 'chrome');
      R.pair(P.in('trim'), 0, q - 0.41, [y0, y0], [y1, y1], 0.005);
      rear(q - 0.12, (y0 + y1) / 2);
      plateY = (y0 + y1) / 2;
      break;
    }
    case 'tower': {
      house(q - 0.14, q + 0.05, rt - 0.5, rt - 0.03);
      red(q - 0.14, q + 0.05, rt - 0.24, rt - 0.03, 'taillight', 2);
      red(q - 0.14, q + 0.05, rt - 0.36, rt - 0.25, 'indicator', 1);
      red(q - 0.14, q + 0.05, rt - 0.5, rt - 0.37, 'chrome');
      rear(q - 0.05, rt - 0.14);
      break;
    }
    case 'pickup': {
      house(q - 0.1, q + 0.1, rt - 0.46, rt - 0.08);
      red(q - 0.1, q + 0.1, rt - 0.26, rt - 0.08, 'taillight', 1);
      red(q - 0.1, q + 0.1, rt - 0.36, rt - 0.27, 'indicator');
      red(q - 0.1, q + 0.1, rt - 0.46, rt - 0.37, 'chrome');
      R.pair(P.in('trim'), 0, q - 0.16, [rt - 0.09, rt - 0.09], [rt - 0.082, rt - 0.082], 0.004);
      R.pair(P.in('trim'), 0, 0.13, [rt - 0.17, rt - 0.17], [rt - 0.12, rt - 0.12], 0.006);
      rear(q - 0.02, rt - 0.17);
      plateY = rt - 0.33;
      break;
    }
    case 'bar': {
      const y1 = rt - 0.06;
      const y0 = y1 - 0.07;
      house(0, q + 0.12, y0, y1);
      red(0, q - 0.12, y0, y1, 'taillight', 1);
      red(q - 0.11, q + 0.12, y0, y1, 'indicator', 1);
      rear(q - 0.18, (y0 + y1) / 2);
      plateY = y0 - 0.09;
      if (carId === 'ferro') {
        R.pair(P.in('trim'), 0, q - 0.1, [y0 - 0.2, y0 - 0.2], [y0 - 0.02, y0 - 0.02], 0.005);
        for (let k = 0; k < 5; k++) R.pair(P.in('rim'), 0.24, q - 0.12, [y0 - 0.18 + k * 0.034, y0 - 0.18 + k * 0.034], [y0 - 0.172 + k * 0.034, y0 - 0.172 + k * 0.034], 0.014);
      }
      break;
    }
    case 'rounds': {
      const y = carId === 'lucciola' ? -0.075 : rt - 0.13;
      R.pair(P.in('trim'), 0, q + 0.02, [y - 0.09, y - 0.09], [y + 0.075, y + 0.075], 0.006);
      for (const side of [-1, 1]) for (const [s, r] of [[q - 0.09, 0.066], [q - 0.24, 0.055]] as const) roundLamp(P, -1, r, R.at(s, y - 0.005, 0.012, side), 'taillight');
      rear(q - 0.09, y);
      plateY = y;
      break;
    }
    case 'ladder': {
      // Three rungs of light in a black panel over the whole width
      const y1 = rt - 0.06;
      const y0 = y1 - 0.17;
      house(0, q + 0.08, y0, y1);
      for (let k = 0; k < 3; k++) red(q - 0.36, q + 0.08, y0 + 0.012 + k * 0.053, y0 + 0.052 + k * 0.053, k === 0 ? 'indicator' : 'taillight');
      R.pair(P.in('secondary'), 0, q - 0.4, [y1 - 0.022, y1 - 0.022], [y1 - 0.008, y1 - 0.008], 0.014);
      rear(q - 0.12, (y0 + y1) / 2);
      plateY = (y0 + y1) / 2 - 0.02;
      break;
    }
    case 'twin': {
      // Two round lamps a side behind one slanted cover, a red line between them
      const y1 = rt - 0.055;
      const y0 = y1 - 0.15;
      const y = (y0 + y1) / 2;
      R.pair(P.in('trim'), q - 0.4, q + 0.15, [y0 + 0.015, y0], [y1, y1], 0.01);
      for (const side of [-1, 1]) for (const s of [q - 0.06, q - 0.225]) roundLamp(P, -1, 0.062, R.at(s, y, 0.014, side), 'taillight');
      red(q - 0.375, q - 0.31, y0 + 0.03, y1 - 0.02, 'chrome');
      red(q + 0.03, q + 0.13, y0 + 0.02, y1 - 0.02, 'indicator', 1);
      R.pair(P.in('taillight'), 0, q - 0.42, [y1 - 0.03, y1 - 0.03], [y1 - 0.014, y1 - 0.014], 0.014);
      rear(q - 0.1, y);
      plateY = y - 0.03;
      break;
    }
    case 'cut': {
      // The tail is one black opening: slats, and three square lamps at either end
      const y1 = rt - 0.05;
      const y0 = y1 - 0.24;
      R.pair(P.in('trim'), 0, q + 0.04, [y0, y0], [y1, y1], 0.006);
      for (let k = 0; k < 6; k++) R.pair(P.in('body'), 0, q - 0.31, [y0 + 0.018 + k * 0.038, y0 + 0.018 + k * 0.038], [y0 + 0.03 + k * 0.038, y0 + 0.03 + k * 0.038], 0.022);
      const y = y1 - 0.075;
      for (const [s, mat] of [[q - 0.085, 'taillight'], [q - 0.185, 'taillight'], [q - 0.285, 'indicator']] as const) red(s, s + 0.085, y - 0.045, y + 0.045, mat);
      R.pair(P.in('secondary'), q - 0.29, q, [y - 0.066, y - 0.066], [y - 0.054, y - 0.054], 0.016);
      rear(q - 0.1, y);
      plateY = y0 + 0.07;
      break;
    }
    case 'posts': {
      // Tall lamps on the corners of a pressed tailgate
      house(q - 0.09, q + 0.1, rt - 0.56, rt - 0.09);
      red(q - 0.09, q + 0.1, rt - 0.28, rt - 0.09, 'taillight', 2);
      red(q - 0.09, q + 0.1, rt - 0.4, rt - 0.29, 'indicator');
      red(q - 0.09, q + 0.1, rt - 0.56, rt - 0.41, 'taillight', 1);
      R.pair(P.in('body'), 0, q - 0.17, [rt - 0.5, rt - 0.5], [rt - 0.17, rt - 0.17], 0.018);
      R.pair(P.in('secondary'), 0, q - 0.17, [rt - 0.16, rt - 0.16], [rt - 0.145, rt - 0.145], 0.02);
      R.pair(P.in('trim'), 0, 0.12, [rt - 0.12, rt - 0.12], [rt - 0.07, rt - 0.07], 0.01);
      rear(q - 0.02, rt - 0.18);
      plateY = rt - 0.38;
      break;
    }
    case 'wrap': {
      const y1 = rt - 0.05;
      const y0 = y1 - 0.13;
      house(q - 0.33, q + 0.2, y0, y1);
      red(q - 0.1, q + 0.2, y0, y1, 'taillight', 1);
      red(q - 0.33, q - 0.11, y0 + 0.068, y1);
      red(q - 0.33, q - 0.22, y0, y0 + 0.06, 'chrome');
      red(q - 0.215, q - 0.11, y0, y0 + 0.06, 'indicator');
      rear(q - 0.05, (y0 + y1) / 2);
      plateY = (y0 + y1) / 2 - 0.02;
      break;
    }
  }
  // Plate, lid line and badge
  R.pair(P.in('trim'), 0, 0.2, [plateY - 0.055, plateY - 0.055], [plateY + 0.055, plateY + 0.055], 0.012);
  R.pair(P.in('chrome'), 0, 0.185, [plateY - 0.043, plateY - 0.043], [plateY + 0.043, plateY + 0.043], 0.017);
  if (!['pickup', 'bar', 'posts', 'cut'].includes(b.tail)) R.pair(P.in('trim'), 0, q - 0.03, [rt - 0.045, rt - 0.045], [rt - 0.039, rt - 0.039], 0.003);
  return lamps;
}

/** Bumper in chassis space (the caller moves it to its node). */
export function buildBumper(carId: CarId, dir: number, B: Parts, bullbar: boolean): void {
  const b = BODY[carId];
  const W = new Face(carId, dir, dir > 0 ? 0.3 : 0.32);
  const front = dir > 0;
  const lamp = front ? 'headlight' : 'taillight';
  const slotY = (y0: number, y1: number, s1: number, off: number, bars: number): void => {
    W.pair(B.in('trim'), 0, s1, [y0, y0], [y1, y1], off);
    for (let k = 0; k < bars; k++) {
      const y = y0 + ((y1 - y0) * (k + 0.5)) / bars;
      W.pair(B.in('rim'), 0, s1 - 0.015, [y - 0.0025, y - 0.0025], [y + 0.0025, y + 0.0025], off + 0.006);
    }
  };
  const c = W.corner;
  if (b.bumper === 'own') buildNewBumper(carId, dir, B, W);
  else if (b.bumper === 'beam') {
    // Square plastic beam with a rubbing strip, painted apron below.
    W.sweep(B.in('trim'), [[-0.085, 0.0], [-0.088, 0.062], [-0.1, 0.072], [-0.205, 0.072], [-0.22, 0.062], [-0.222, 0]]);
    W.sweep(B.in('secondary'), [[-0.138, 0.071], [-0.14, 0.078], [-0.162, 0.078], [-0.164, 0.071]]);
    W.sweep(B.in('body'), [[-0.215, 0.03], [-0.23, 0.045], [-0.36, 0.042], [-0.43, 0.018], [-0.44, -0.03]]);
    if (front) {
      slotY(-0.375, -0.265, c - 0.3, 0.049, 3);
      W.pair(B.in('trim'), c - 0.25, c - 0.06, [-0.375, -0.375], [-0.265, -0.265], 0.049);
      W.pair(B.in('chrome'), c - 0.235, c - 0.075, [-0.362, -0.362], [-0.278, -0.278], 0.053);
      W.pair(B.in('headlight'), c - 0.215, c - 0.095, [-0.35, -0.35], [-0.29, -0.29], 0.057);
    } else W.pair(B.in('trim'), 0, c - 0.12, [-0.44, -0.44], [-0.35, -0.35], 0.046);
  } else if (b.bumper === 'chin') {
    if (front) {
      // Deep chin that runs out in front of the car, bolted on.
      W.sweep(B.in('body'), [[-0.075, 0.0], [-0.095, 0.03], [-0.2, 0.062], [-0.33, 0.115], [-0.43, 0.175], [-0.465, 0.172], [-0.468, 0]]);
      W.sweep(B.in('trim'), [[-0.45, 0.178], [-0.462, 0.2], [-0.474, 0.2], [-0.476, 0.1]]);
      slotY(-0.215, -0.115, c - 0.12, 0.078, 4);
      slotY(-0.4, -0.31, 0.34, 0.158, 0);
      for (const side of [-1, 1]) for (let k = 0; k < 9; k++) {
        const p = W.at(0.06 + k * 0.1, -0.265, 0.096, side);
        B.in('rim').geo(new THREE.SphereGeometry(0.009, 6, 4).translate(p[0], p[1], p[2]));
      }
    } else {
      W.sweep(B.in('body'), [[-0.05, 0], [-0.06, 0.04], [-0.2, 0.055], [-0.33, 0.05], [-0.4, 0.01]]);
      W.pair(B.in('trim'), 0, c - 0.08, [-0.42, -0.42], [-0.3, -0.3], 0.052);
      W.sweep(B.in('trim'), [[-0.175, 0.054], [-0.177, 0.062], [-0.2, 0.062], [-0.202, 0.054]]);
    }
  } else if (b.bumper === 'works') {
    if (front) {
      // Deep and squared off: a wide mouth, a brake duct either side, a lip that stands out
      W.sweep(B.in('body'), [[-0.075, 0], [-0.09, 0.03], [-0.17, 0.05], [-0.19, 0.045], [-0.34, 0.075], [-0.43, 0.1], [-0.452, 0.095], [-0.455, 0]]);
      W.sweep(B.in('trim'), [[-0.442, 0.1], [-0.45, 0.165], [-0.468, 0.165], [-0.472, 0.04]]);
      slotY(-0.4, -0.225, c - 0.3, 0.074, 4);
      W.pair(B.in('trim'), c - 0.25, c - 0.04, [-0.385, -0.37], [-0.225, -0.235], 0.074);
      for (let k = 0; k < 2; k++) W.pair(B.in('body'), c - 0.24, c - 0.05, [-0.34 + k * 0.055, -0.33 + k * 0.05], [-0.325 + k * 0.055, -0.315 + k * 0.05], 0.09);
      for (const s of [-1, 1]) W.panel(B.in('secondary'), s, c + 0.02, c + 0.2, [-0.36, -0.3], [-0.335, -0.275], 0.13); // side fins
    } else {
      // The tail is cut away under the lamps: mesh, and the exhausts in the open
      W.sweep(B.in('body'), [[-0.05, 0], [-0.06, 0.03], [-0.17, 0.045], [-0.2, 0.035], [-0.21, 0]]);
      W.pair(B.in('trim'), 0, c - 0.05, [-0.43, -0.43], [-0.2, -0.2], 0.012);
      for (let k = 0; k < 6; k++) W.pair(B.in('rim'), 0, c - 0.07, [-0.405 + k * 0.034, -0.405 + k * 0.034], [-0.4 + k * 0.034, -0.4 + k * 0.034], 0.018);
      W.sweep(B.in('body'), [[-0.4, 0.02], [-0.41, 0.05], [-0.445, 0.05], [-0.455, 0.0]]);
    }
  } else if (b.bumper === 'mould') {
    const low = carId === 'ferro';
    const y1 = low ? -0.17 : -0.09;
    W.sweep(B.in('body'), [[y1, 0], [y1 - 0.012, 0.022], [y1 - 0.06, 0.045], [y1 - 0.075, 0.04], [-0.33, 0.056], [-0.42, 0.045], [-0.455, 0.01]]);
    if (front) {
      const o = 0.058;
      slotY(-0.4, low ? -0.24 : -0.215, c - 0.27, o, 4);
      W.pair(B.in('trim'), c - 0.22, c + 0.02, [-0.4, -0.385], [low ? -0.24 : -0.23, low ? -0.25 : -0.25], o);
      for (const side of [-1, 1]) roundLamp(B, 1, low ? 0.045 : 0.055, W.at(c - 0.12, -0.315, o + 0.004, side), 'headlight');
      W.sweep(B.in('trim'), [[-0.45, 0.05], [-0.455, 0.09], [-0.47, 0.09], [-0.472, 0]]);
    } else {
      W.sweep(B.in('trim'), [[-0.185, 0.05], [-0.187, 0.058], [-0.205, 0.058], [-0.207, 0.05]]);
      W.pair(B.in('trim'), 0, c - 0.14, [-0.455, -0.455], [-0.32, -0.33], 0.06);
      W.pair(B.in(lamp), c - 0.1, c + 0.03, [-0.32, -0.32], [-0.285, -0.285], 0.062);
    }
  } else {
    // Slim blade, painted, with a rubber lip and over-riders.
    W.sweep(B.in('body'), [[-0.2, 0], [-0.205, 0.05], [-0.23, 0.075], [-0.3, 0.075], [-0.32, 0.05], [-0.325, 0]]);
    W.sweep(B.in('trim'), [[-0.238, 0.074], [-0.242, 0.09], [-0.272, 0.09], [-0.276, 0.074]]);
    W.sweep(B.in('body'), [[-0.32, 0.02], [-0.38, 0.03], [-0.43, -0.01]]);
    W.pair(B.in('trim'), 0.27, 0.33, [-0.34, -0.34], [-0.175, -0.175], 0.1);
    if (front) {
      for (const side of [-1, 1]) roundLamp(B, 1, 0.05, W.at(0.47, -0.375, 0.03, side), 'headlight');
      const p = W.at(0, -0.36, 0.06, 1);
      B.in('chrome').geo(new THREE.TorusGeometry(0.038, 0.01, 6, 16).rotateX(Math.PI / 2).translate(p[0] + 0.02, p[1], 0.12));
    } else W.pair(B.in('trim'), 0, 0.4, [-0.42, -0.42], [-0.34, -0.34], 0.034);
  }
  if (front && bullbar) {
    const x = W.at(0, 0, 0.14, 1)[0];
    for (const s of [-1, 1]) {
      B.in('trim').bar([x - 0.02, -0.4, s * 0.38], [x, 0.16, s * 0.34], 0.05, 0.05);
      B.in('trim').bar([x, 0.16, s * 0.34], [x - 0.1, 0.05, s * 0.76], 0.04, 0.04);
      B.in('trim').bar([x - 0.02, -0.12, s * 0.37], [x - 0.12, -0.12, s * 0.78], 0.04, 0.04);
    }
    B.in('trim').box(0.05, 0.05, 0.74, x, 0.155, 0).box(0.04, 0.04, 0.74, x, 0.0, 0).box(0.012, 0.2, 0.5, x - 0.03, -0.33, 0);
  }
}
