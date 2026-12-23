// Body surface helpers shared by the model builder (carModel.ts) and the livery quads
// (carDecor.ts), so decals follow the wheel arches and the sloped hood. Geometry only.
import * as THREE from 'three';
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
  if (x >= noseIn) return hoodFront + ((x - noseIn) / M.noseLen) * (b - M.noseLip - s.noseDrop - hoodFront);
  if (x >= s.cabinFront) return b + ((x - s.cabinFront) / Math.max(0.01, noseIn - s.cabinFront)) * (hoodFront - b);
  if (x >= s.cabinRear) return b;
  const tail = b + s.tailUp;
  if (x >= tailIn) return b + ((s.cabinRear - x) / Math.max(0.01, s.cabinRear - tailIn)) * (tail - b);
  return tail - ((tailIn - x) / M.tailLen) * M.tailLip;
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

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.computeVertexNormals();
    return g;
  }
}
