// Body surface helpers shared by the model builder (carModel.ts) and the livery quads
// (carDecor.ts), so decals follow the wheel arches and the sloped hood. Geometry only.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from '../config';
import type { CarId } from '../types';
import { getCarDef } from './carDefs';
import { SIL } from './layout';
import { BODY, lookup, smoothAt } from './bodySpec';

const M = CONFIG.carModel;

export type P3 = readonly [number, number, number];

/** Height of the body's top edge (hood line, beltline, tail) at x. */
export function deckY(carId: CarId, x: number): number {
  const b = BODY[carId];
  const hx = getCarDef(carId).cfg.dims.hx;
  // Less rounding toward the ends, so the tips keep their height.
  return smoothAt(b.deck, x, Math.min(b.soft, Math.max(0, hx - Math.abs(x)) + 0.01));
}

/** Half width of the body at x (rounded nose and tail corners, seen from above). */
export function halfAt(carId: CarId, x: number): number {
  const b = BODY[carId];
  const hx = getCarDef(carId).cfg.dims.hx;
  const r = x > 0 ? b.corner[1] : b.corner[0];
  const into = Math.max(0, r - (hx - Math.abs(x)));
  return smoothAt(b.plan, x, 0.12) - (r - Math.sqrt(Math.max(0, r * r - into * into))) * 0.8;
}

/** Side surface: half width at height y (folded flank, rounded shoulder). */
export function sideZ(carId: CarId, x: number, y: number): number {
  const b = BODY[carId];
  const top = deckY(carId, x);
  const h = halfAt(carId, x) + lookup(b.section, y);
  const up = y - (top - b.shoulder);
  return up > 0 ? h - b.shoulder + Math.sqrt(Math.max(0, b.shoulder ** 2 - Math.min(b.shoulder, up) ** 2)) : h;
}

/** Heights of the folds along the flank. */
export function folds(carId: CarId): number[] {
  return BODY[carId].section.map((p) => p[0]);
}

/** Top surface at (x, z): crowned; on some cars the hood lies lower than the wings. */
export function topY(carId: CarId, x: number, z: number): number {
  const b = BODY[carId];
  const deck = deckY(carId, x);
  const t = Math.min(1, Math.abs(z) / Math.max(0.01, sideZ(carId, x, deck)));
  let y = deck + b.crown * (1 - t * t);
  if (b.dip > 0) {
    const front = SIL[carId].cabinFront;
    const on = Math.max(0, Math.min(1, (x - front) / 0.35));
    const k = Math.max(0, Math.min(1, (0.82 - t) / 0.2));
    y -= b.dip * on * k * k * (3 - 2 * k);
  }
  return y;
}

/** Hood skin: sits in the body with a raised centre. */
export function hoodY(carId: CarId, x: number, z: number): number {
  const half = sideZ(carId, x, deckY(carId, x)) * BODY[carId].hoodHalf;
  const t = Math.abs(z) / Math.max(0.1, half);
  const dome = Math.max(0, Math.min(1, (0.5 - t) / 0.06));
  const s = SIL[carId];
  const hx = getCarDef(carId).cfg.dims.hx;
  const ends = Math.min(1, Math.max(0, x - s.cabinFront) / 0.15, Math.max(0, hx - BODY[carId].noseCut - x) / 0.2);
  return topY(carId, x, z) + 0.004 + 0.011 * dome * ends;
}

/** Lean and bow of the front and rear face: every part of the body near them is pushed along. */
export function warpX(carId: CarId, x: number, y: number, z: number): number {
  const b = BODY[carId];
  const hx = getCarDef(carId).cfg.dims.hx;
  const front = x > 0;
  const t = Math.max(0, Math.min(1.3, (Math.abs(x) - hx + 0.5) / 0.5));
  if (t <= 0) return x;
  const w = t * t * (3 - 2 * Math.min(1, t));
  const back = (front ? b.rake[1] : b.rake[0]) * Math.max(-0.35, Math.min(0.35, y + 0.15)) + (front ? b.bow[1] : b.bow[0]) * Math.min(1.3, Math.abs(z) / 0.8) ** 2.4;
  return x - Math.sign(x) * back * w;
}

/** Top of the wheel opening at x, or -Infinity away from the wheels. */
export function archTop(carId: CarId, x: number): number {
  const wx = getCarDef(carId).cfg.wheelX;
  const d = Math.min(Math.abs(x - wx), Math.abs(x + wx));
  return d < M.archR ? M.archY + Math.sqrt(M.archR * M.archR - d * d) : Number.NEGATIVE_INFINITY;
}

/** Column positions along x: the ends, the arch curves and the given extra breaks. */
export function columns(carId: CarId, x0: number, x1: number, extra: readonly number[] = []): number[] {
  const wx = getCarDef(carId).cfg.wheelX;
  const xs = [x0, x1, ...extra];
  for (const c of [wx, -wx]) {
    for (let k = 0; k <= M.archSegs; k++) xs.push(c + Math.cos((k / M.archSegs) * Math.PI) * M.archR);
    // Just outside the opening, so the arch edge is vertical down to the sill.
    xs.push(c - M.archR - 0.001, c + M.archR + 0.001);
  }
  const s = xs.filter((x) => x >= x0 - 1e-6 && x <= x1 + 1e-6).sort((a, b) => a - b);
  return s.filter((x, i) => i === 0 || x - (s[i - 1] ?? x) > 5e-4);
}

/** The columns the shell is built from; everything laid over it uses the same ones. */
export function shellColumns(carId: CarId, x0: number, x1: number, extra: readonly number[] = []): number[] {
  const b = BODY[carId];
  const hx = getCarDef(carId).cfg.dims.hx;
  const steps: number[] = [hx - b.noseCut, SIL[carId].cabinFront, b.back[0]?.[1] ?? 0, ...extra];
  for (let k = 1; k <= 8; k++) {
    const e = 1 - Math.sin((k / 8) * (Math.PI / 2));
    steps.push(hx - b.corner[1] * e, -hx + b.corner[0] * e);
  }
  for (let x = -hx; x < hx; x += 0.1) steps.push(x);
  return columns(carId, x0, x1, steps);
}

/** Triangle soup with outward-facing quads: every panel is flat shaded, no index, no UVs. */
export class Soup {
  private readonly pos: number[] = [];

  get empty(): boolean {
    return this.pos.length === 0;
  }

  /** Triangle, wound so its normal points along `out`. */
  tri(a: P3, b: P3, c: P3, out: P3): this {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz < 1e-14) return this;
    if (nx * out[0] + ny * out[1] + nz * out[2] >= 0) this.pos.push(...a, ...b, ...c);
    else this.pos.push(...a, ...c, ...b);
    return this;
  }

  quad(a: P3, b: P3, c: P3, d: P3, out: P3): this {
    return this.tri(a, b, c, out).tri(a, c, d, out);
  }

  add(o: Soup): this {
    for (const v of o.pos) this.pos.push(v);
    return this;
  }

  /** Move every point. */
  map(f: (x: number, y: number, z: number) => P3): this {
    for (let i = 0; i < this.pos.length; i += 3) {
      const p = f(this.pos[i] ?? 0, this.pos[i + 1] ?? 0, this.pos[i + 2] ?? 0);
      this.pos[i] = p[0];
      this.pos[i + 1] = p[1];
      this.pos[i + 2] = p[2];
    }
    return this;
  }

  /** Append any geometry (its triangles only) and free it. */
  geo(g: THREE.BufferGeometry): this {
    const n = g.index ? g.toNonIndexed() : g;
    const p = n.getAttribute('position');
    for (let i = 0; i < p.count; i++) this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
    if (n !== g) n.dispose();
    g.dispose();
    return this;
  }

  box(sx: number, sy: number, sz: number, x: number, y: number, z: number, tiltZ = 0): this {
    const g = new THREE.BoxGeometry(sx, sy, sz);
    if (tiltZ !== 0) g.rotateZ(tiltZ);
    return this.geo(g.translate(x, y, z));
  }

  /** Box between two points: h across (roughly up), w sideways. */
  bar(a: P3, b: P3, h: number, w: number): this {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const dir = vb.clone().sub(va);
    const len = dir.length();
    dir.normalize();
    const side = Math.abs(dir.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const z = new THREE.Vector3().crossVectors(dir, side).normalize();
    const y = new THREE.Vector3().crossVectors(z, dir);
    const g = new THREE.BoxGeometry(len, h, w);
    g.applyMatrix4(new THREE.Matrix4().makeBasis(dir, y, z).setPosition(va.add(vb).multiplyScalar(0.5)));
    return this.geo(g);
  }

  /** Cylinder whose axis points along the car (lamps, exhausts). */
  discX(r: number, len: number, x: number, y: number, z: number, seg = 10): this {
    return this.geo(new THREE.CylinderGeometry(r, r, len, seg).rotateZ(Math.PI / 2).translate(x, y, z));
  }

  discZ(r0: number, r1: number, len: number, z: number, seg = 12): this {
    return this.geo(new THREE.CylinderGeometry(r1, r0, len, seg).rotateX(Math.PI / 2).translate(0, 0, z));
  }

  /** Truncated pyramid between two horizontal rectangles (x0..x1 by +-z). */
  frustum(y0: number, ax0: number, ax1: number, az: number, y1: number, bx0: number, bx1: number, bz: number): this {
    for (const s of [-1, 1]) this.quad([ax0, y0, s * az], [ax1, y0, s * az], [bx1, y1, s * bz], [bx0, y1, s * bz], [0, 0, s]);
    this.quad([ax1, y0, -az], [ax1, y0, az], [bx1, y1, bz], [bx1, y1, -bz], [1, 0.01, 0]);
    this.quad([ax0, y0, -az], [ax0, y0, az], [bx0, y1, bz], [bx0, y1, -bz], [-1, 0.01, 0]);
    this.quad([bx0, y1, -bz], [bx1, y1, -bz], [bx1, y1, bz], [bx0, y1, bz], [0, 1, 0]);
    this.quad([ax0, y0, -az], [ax1, y0, -az], [ax1, y0, az], [ax0, y0, az], [0, -1, 0]);
    return this;
  }

  /** Smooth over gentle bends, sharp over real edges. White vertex colours (dents darken them). */
  build(smooth = true, shade?: (x: number, y: number, z: number) => number): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.computeVertexNormals();
    if (smooth) toCreasedNormals(g, M.creaseRad); // works in place on non-indexed geometry
    const col = new Float32Array(this.pos.length).fill(1);
    if (shade) for (let i = 0; i < col.length; i += 3) col[i] = col[i + 1] = col[i + 2] = shade(this.pos[i] ?? 0, this.pos[i + 1] ?? 0, this.pos[i + 2] ?? 0);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  }

  /** Surface through rows of points (same length each); out(point) gives the outside. */
  loft(rows: ReadonlyArray<readonly P3[]>, out: (p: P3) => P3): this {
    for (let i = 0; i + 1 < rows.length; i++) {
      const a = rows[i];
      const b = rows[i + 1];
      if (!a || !b) continue;
      for (let k = 0; k + 1 < a.length; k++) {
        const p = a[k];
        const q = a[k + 1];
        const r = b[k + 1];
        const s = b[k];
        if (p && q && r && s) this.quad(p, q, r, s, out([(p[0] + r[0]) / 2, (p[1] + r[1]) / 2, (p[2] + r[2]) / 2]));
      }
    }
    return this;
  }
}
