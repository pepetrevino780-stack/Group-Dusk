// Body surface helpers shared by the model builder (carModel.ts) and the livery quads
// (carDecor.ts), so decals follow the wheel arches and the sloped hood. Geometry only.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from '../config';
import type { CarId } from '../types';
import { getCarDef } from './carDefs';
import { SIL } from './layout';

const M = CONFIG.carModel;

export type P3 = readonly [number, number, number];

/** Height of the body's top edge (hood line, beltline, tail) at x. */
export function deckY(carId: CarId, x: number): number {
  const s = SIL[carId];
  const hx = getCarDef(carId).cfg.dims.hx;
  const b = M.beltline;
  const noseIn = hx - M.noseLen;
  const tailIn = -hx + M.tailLen;
  const hoodFront = b - s.noseDrop * M.hoodSlope;
  if (x >= noseIn) {
    // The nose rolls over: gentle at first, steep at the tip.
    const t = (x - noseIn) / M.noseLen;
    return hoodFront + (0.35 * t + 0.65 * t * t * t) * (b - M.noseLip - s.noseDrop - 0.02 - hoodFront);
  }
  if (x >= s.cabinFront) return b + ((x - s.cabinFront) / Math.max(0.01, noseIn - s.cabinFront)) * (hoodFront - b);
  if (x >= s.cabinRear) return b;
  const tail = b + s.tailUp;
  if (x >= tailIn) return b + ((s.cabinRear - x) / Math.max(0.01, s.cabinRear - tailIn)) * (tail - b);
  const t = (tailIn - x) / M.tailLen;
  return tail - t * t * M.tailLip;
}

/** Half width of the body at x (rounded nose and tail corners, seen from above). */
export function halfAt(carId: CarId, x: number): number {
  const d = getCarDef(carId).cfg.dims;
  const nose = (x - (d.hx - M.noseLen)) / M.noseLen;
  const tail = (-d.hx + M.tailLen - x) / M.tailLen;
  const t = Math.max(nose, tail, 0);
  const taper = nose > 0 ? M.noseTaper : M.tailTaper;
  return d.hz * (1 - (1 - taper) * t) - M.cornerM * (1 - Math.sqrt(Math.max(0, 1 - t ** 6)));
}

/** Side surface: half width at height y (rounded sill and shoulder). */
export function sideZ(carId: CarId, x: number, y: number): number {
  const h = halfAt(carId, x);
  const top = deckY(carId, x);
  const R = M.shoulderM;
  const up = y - (top - R);
  if (up > 0) return h - R + Math.sqrt(Math.max(0, R * R - Math.min(R, up) ** 2));
  const low = (M.bodyBottom + M.sillM - y) / M.sillM;
  if (low > 0) return h - M.sillTuckM * low * low;
  // Character line: a soft ridge along the flank that catches the light.
  return h + M.ridgeM * Math.max(0, 1 - Math.abs(y - M.ridgeY) / M.ridgeW);
}

/** Extra height of the top surface at z (0 at the edges). */
export function crown(z: number, half: number): number {
  const t = Math.min(1, Math.abs(z) / Math.max(0.01, half));
  return M.crownM * (1 - t * t);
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
  build(smooth = true): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.computeVertexNormals();
    if (smooth) toCreasedNormals(g, M.creaseRad); // works in place on non-indexed geometry
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.pos.length).fill(1), 3));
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

/** Rounded rectangle in plan (x0..x1 by +-z, corner radius r), starting at the front centre and
 *  going round over +z. Every ring has the same point count, so rings can be lofted. `split` adds
 *  points on the long sides at these fractions (0 = front). */
export function ring(x0: number, x1: number, z: number, r: number, y: number, split: readonly number[], n = 5): P3[] {
  const out: P3[] = [];
  const half: Array<readonly [number, number]> = [[x1, 0], [x1, (z - r) * 0.5]];
  for (let k = 0; k <= n; k++) {
    const a = (k / n) * (Math.PI / 2);
    half.push([x1 - r + Math.cos(a) * r, z - r + Math.sin(a) * r]);
  }
  for (const f of split) half.push([x1 - r + (x0 + r - (x1 - r)) * f, z]);
  for (let k = 0; k <= n; k++) {
    const a = Math.PI / 2 + (k / n) * (Math.PI / 2);
    half.push([x0 + r + Math.cos(a) * r, z - r + Math.sin(a) * r]);
  }
  half.push([x0, (z - r) * 0.5], [x0, 0]);
  for (const [px, pz] of half) out.push([px, y, pz]);
  for (let i = half.length - 2; i >= 0; i--) out.push([half[i]?.[0] ?? 0, y, -(half[i]?.[1] ?? 0)]);
  return out;
}
