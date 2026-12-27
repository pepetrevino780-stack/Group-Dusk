// Small building blocks for low-poly models: painted parts that merge into one geometry, and a triangle
// builder with a colour per corner. All models here stand on y = 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Rng } from '../core/rng';

/** A part and its colour (-1: it has colours of its own at every corner). */
export type Painted = [THREE.BufferGeometry, number];

/** Merges parts; `jitter` gives every triangle its own shade, so the facets show. */
export function paint(parts: readonly Painted[], jitter = 0, rng?: Rng): THREE.BufferGeometry | null {
  if (parts.length === 0) return null;
  const c = new THREE.Color();
  const list = parts.map(([g, color]) => {
    const n = g.index ? g.toNonIndexed() : g;
    if (n !== g) g.dispose();
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && !(k === 'color' && color < 0)) n.deleteAttribute(k);
    if (color < 0) return n;
    const count = n.getAttribute('position').count;
    const a = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 3) {
      const k = jitter > 0 && rng ? 1 + (rng.float() - 0.5) * jitter : 1;
      c.setHex(color).multiplyScalar(k);
      for (let v = 0; v < 3; v++) a.set([c.r, c.g, c.b], (i + v) * 3);
    }
    n.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return n;
  });
  const out = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  if (!out) throw new Error('merge failed');
  out.computeVertexNormals();
  out.computeBoundingSphere();
  return out;
}

export const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
export const cyl = (top: number, bottom: number, h: number, x = 0, y = 0, z = 0, n = 8): THREE.BufferGeometry => new THREE.CylinderGeometry(top, bottom, h, n).translate(x, y, z);
export const cone = (r: number, h: number, x = 0, y = 0, z = 0, n = 6): THREE.BufferGeometry => new THREE.ConeGeometry(r, h, n).translate(x, y, z);
export const place = (g: THREE.BufferGeometry, x: number, y: number, z: number, yaw: number, pitch = 0): THREE.BufferGeometry => g.rotateZ(pitch).rotateY(yaw).translate(x, y, z);

/** A beam from a to b. */
export function beam(ax: number, ay: number, az: number, bx: number, by: number, bz: number, thick: number): THREE.BufferGeometry {
  const d = new THREE.Vector3(bx - ax, by - ay, bz - az);
  const l = d.length() || 1;
  const g = new THREE.BoxGeometry(thick, l, thick);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(l)));
  return g.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
}

/** Gable roof over a w (x) by d (z) house: ridge along x, eaves `over` wide, `h` high, on y. */
export function gable(w: number, d: number, h: number, y: number, over = 0.45, thick = 0.16): THREE.BufferGeometry[] {
  const hw = w / 2 + over;
  const hd = d / 2 + over;
  const drop = (over / (d / 2)) * h;
  const l = Math.hypot(hd, h + drop);
  const a = Math.atan2(h + drop, hd);
  const out: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) out.push(new THREE.BoxGeometry(hw * 2, thick, l).rotateX(s * a).translate(0, y + (h - drop) / 2 + thick * 0.4, (s * hd) / 2));
  return out;
}

/** The two triangles of wall under a gable roof. */
export function gableEnds(w: number, d: number, h: number, y: number): THREE.BufferGeometry {
  const p: number[] = [];
  for (const s of [-1, 1]) {
    const x = (s * w) / 2;
    const A = [x, y, -d / 2];
    const B = [x, y, d / 2];
    const C = [x, y + h, 0];
    p.push(...(s > 0 ? [...B, ...A, ...C] : [...A, ...B, ...C]));
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
}

/** A rough stone: pushed-about icosahedron. */
export function stone(rng: Rng, detail: 0 | 1, sx: number, sy: number, sz: number, rough = 0.3, square = 1): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.getAttribute('position');
  const push = new Map<string, number>();
  const q = (v: number): number => Math.sign(v) * Math.abs(v) ** square;
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`;
    let k = push.get(key);
    if (k === undefined) push.set(key, (k = 1 + (rng.float() - 0.5) * rough * 2));
    p.setXYZ(i, q(p.getX(i)) * k * sx, q(p.getY(i)) * k * sy, q(p.getZ(i)) * k * sz);
  }
  return g;
}

type V3 = readonly [number, number, number];

/** Triangles with a colour at every corner. */
export class Tris {
  private readonly p: number[] = [];
  private readonly c: number[] = [];
  private readonly t = new THREE.Color();

  private vert(v: V3, color: number, k: number): void {
    this.p.push(v[0], v[1], v[2]);
    this.t.setHex(color).multiplyScalar(k);
    this.c.push(this.t.r, this.t.g, this.t.b);
  }

  tri(a: V3, b: V3, c: V3, ca: number, cb = ca, cc = ca, k = 1): this {
    this.vert(a, ca, k);
    this.vert(b, cb, k);
    this.vert(c, cc, k);
    return this;
  }

  quad(a: V3, b: V3, c: V3, d: V3, ca: number, cb = ca, cc = ca, cd = ca, k = 1): this {
    return this.tri(a, b, c, ca, cb, cc, k).tri(a, c, d, ca, cc, cd, k);
  }

  /** Tapered prism from (x0,y0,z0) to (x1,y1,z1): trunks and branches. */
  limb(a: V3, b: V3, r0: number, r1: number, n: number, color: number, top = color): this {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const u = new THREE.Vector3(0, 0, 1).cross(d);
    if (u.lengthSq() < 0.01) u.set(1, 0, 0).cross(d);
    u.normalize();
    const w = new THREE.Vector3().crossVectors(d, u);
    const at = (p: V3, r: number, k: number): V3 => {
      const q = (k / n) * Math.PI * 2;
      const c = Math.cos(q) * r;
      const s = Math.sin(q) * r;
      return [p[0] + u.x * c + w.x * s, p[1] + u.y * c + w.y * s, p[2] + u.z * c + w.z * s];
    };
    for (let k = 0; k < n; k++) this.quad(at(a, r0, k), at(a, r0, k + 1), at(b, r1, k + 1), at(b, r1, k), color, color, top, top, 0.9 + 0.2 * ((k * 0.37) % 1));
    return this;
  }

  /** One skirt of a conifer: a ragged cone with a dark underside. */
  skirt(rng: Rng, y0: number, y1: number, r: number, n: number, rag: number, rim: number, top: number, under: number, cx = 0, cz = 0): this {
    const ring: V3[] = [];
    const off = rng.float() * 6;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + off;
      const out = r * (1 + (k % 2 ? -1 : 1) * rag + (rng.float() - 0.5) * rag);
      ring.push([cx + Math.cos(a) * out, y0 + (k % 2 ? 0.16 : -0.1) * r + (rng.float() - 0.5) * 0.2, cz - Math.sin(a) * out]);
    }
    const tip: V3 = [cx, y1, cz];
    const mid: V3 = [cx, y0 + (y1 - y0) * 0.22, cz];
    for (let k = 0; k < n; k++) {
      const a = ring[k] as V3;
      const b = ring[(k + 1) % n] as V3;
      this.tri(a, b, tip, rim, rim, top, 0.92 + 0.16 * rng.float());
      this.tri(b, a, mid, under);
    }
    return this;
  }

  /** A lump of leaves or snow. */
  blob(rng: Rng, x: number, y: number, z: number, sx: number, sy: number, sz: number, lo: number, hi: number, detail: 0 | 1 = 0, rough = 0.16): this {
    const g = stone(rng, detail, sx, sy, sz, rough);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i += 3) {
      const v = [0, 1, 2].map((k): V3 => [p.getX(i + k) + x, p.getY(i + k) + y, p.getZ(i + k) + z]);
      const shade = (q: V3): number => (q[1] - y > sy * 0.15 ? hi : lo);
      const [a, b, c] = v as [V3, V3, V3];
      this.tri(a, b, c, shade(a), shade(b), shade(c), 0.9 + 0.2 * rng.float());
    }
    g.dispose();
    return this;
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}
