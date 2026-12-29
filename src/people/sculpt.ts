// A small workbench for low-poly people: lofted tubes, plates, locks of hair and curls, all cut flat, coloured by the
// face and bound to bones. One figure is one geometry. Pure maths on arrays; no DOM.
import * as THREE from 'three';

export type P3 = readonly [x: number, y: number, z: number];
/** Up to two bones and their shares. */
export type Bind = readonly [bone: number, w: number, bone2?: number, w2?: number];
/** Cloth, leather, skin, metal ...: how light sits on it. */
export type Surf = readonly [rough: number, metal: number];
/** Colour of the piece between ring k and k+1, on side i. Negative = no face there. */
export type Paint = number | ((k: number, i: number) => number);

const _v = new THREE.Vector3();
const _c = new THREE.Color();

export const CLOTH: Surf = [0.82, 0];
export const LEATHER: Surf = [0.52, 0.02];
export const SKIN: Surf = [0.62, 0];
export const HAIR: Surf = [0.58, 0.02];
export const SHINE: Surf = [0.22, 0.12];
export const STEEL: Surf = [0.3, 0.75];

export class Sculpt {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  private readonly surfs: number[] = [];
  private readonly ix: number[] = [];
  private readonly wt: number[] = [];
  private readonly m = new THREE.Matrix4();
  private flip = false;
  private bone: Bind = [0, 1];
  private surf: Surf = CLOTH;
  private tint = 1;
  private faces = 0;

  /** Everything that follows is built in this frame and bound to this bone (unless a ring says otherwise). */
  on(bone: Bind, m?: THREE.Matrix4): this {
    this.bone = bone;
    if (m) this.m.copy(m);
    else this.m.identity();
    this.flip = this.m.determinant() < 0;
    return this;
  }

  of(s: Surf): this {
    this.surf = s;
    return this;
  }

  private put(p: P3, color: number, b: Bind): void {
    _v.set(p[0], p[1], p[2]).applyMatrix4(this.m);
    this.pos.push(_v.x, _v.y, _v.z);
    _c.setHex(color).multiplyScalar(this.tint);
    this.col.push(_c.r, _c.g, _c.b);
    this.surfs.push(this.surf[0], this.surf[1]);
    this.ix.push(b[0], b[2] ?? 0, 0, 0);
    this.wt.push(b[1], b[3] ?? 0, 0, 0);
  }

  tri(a: P3, b: P3, c: P3, color: number, ba: Bind = this.bone, bb: Bind = this.bone, bc: Bind = this.bone): this {
    if (this.flip) {
      this.put(a, color, ba);
      this.put(c, color, bc);
      this.put(b, color, bb);
    } else {
      this.put(a, color, ba);
      this.put(b, color, bb);
      this.put(c, color, bc);
    }
    return this;
  }

  /** Corners in order, seen from outside against the clock. */
  quad(a: P3, b: P3, c: P3, d: P3, color: number, lo: Bind = this.bone, hi: Bind = lo): this {
    if (color < 0) return this;
    // Cloth and hair: every facet a touch lighter or darker, as if cut from its own piece
    this.tint = this.surf === CLOTH || this.surf === HAIR ? 0.955 + 0.09 * ((this.faces++ * 0.618) % 1) : 1;
    this.tri(a, b, c, color, lo, lo, hi).tri(a, c, d, color, lo, hi, hi);
    this.tint = 1;
    return this;
  }

  /** Skin over rings of the same number of points (bottom to top, points against the clock seen from above).
   *  `open`: the rings do not close (a strip). `lid`: colour of the caps at the start / end. */
  loft(rings: ReadonlyArray<readonly P3[]>, paint: Paint, o: { binds?: readonly Bind[]; open?: boolean; start?: number; end?: number } = {}): this {
    const n = rings[0]?.length ?? 0;
    const of = typeof paint === 'number' ? (): number => paint : paint;
    for (let k = 0; k + 1 < rings.length; k++) {
      const [lo, hi] = [rings[k], rings[k + 1]];
      if (!lo || !hi) continue;
      const bl = o.binds?.[k] ?? this.bone;
      const bh = o.binds?.[k + 1] ?? this.bone;
      for (let i = 0; i < (o.open ? n - 1 : n); i++) {
        const j = (i + 1) % n;
        const [a, b, c, d] = [lo[i], lo[j], hi[j], hi[i]];
        if (!a || !b || !c || !d) continue;
        this.quad(a, b, c, d, of(k, i), bl, bh);
      }
    }
    if (o.start !== undefined) this.lid(rings[0] ?? [], o.start, true, o.binds?.[0]);
    if (o.end !== undefined) this.lid(rings[rings.length - 1] ?? [], o.end, false, o.binds?.[rings.length - 1]);
    return this;
  }

  /** Closes a ring with a fan. */
  lid(r: readonly P3[], color: number, down: boolean, b: Bind = this.bone): this {
    const n = r.length;
    const mid: P3 = [0, 1, 2].map((k) => r.reduce((a, p) => a + (p[k] ?? 0), 0) / n) as unknown as P3;
    for (let i = 0; i < n; i++) {
      const [a, c] = [r[i], r[(i + 1) % n]];
      if (!a || !c) continue;
      if (down) this.tri(mid, c, a, color, b, b, b);
      else this.tri(mid, a, c, color, b, b, b);
    }
    return this;
  }

  /** Box with its own turn (rad), slightly narrower toward the outside (+z) when `cut` > 0. */
  box(w: number, h: number, d: number, at: P3, color: Paint, turn: P3 = [0, 0, 0], cut = 0): this {
    const e = new THREE.Euler(turn[0], turn[1], turn[2]);
    const p = (x: number, y: number, z: number): P3 => {
      const k = z > 0 ? 1 - cut : 1;
      _v.set(x * w * 0.5 * k, y * h * 0.5 * k, z * d * 0.5).applyEuler(e);
      return [_v.x + at[0], _v.y + at[1], _v.z + at[2]];
    };
    const of = typeof color === 'number' ? (): number => color : color;
    const f = (a: P3, b: P3, c: P3, q: P3, i: number): void => void this.quad(a, b, c, q, of(0, i));
    f(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), 0); // front
    f(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), 1); // back
    f(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), 2);
    f(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), 3);
    f(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), 4); // top
    f(p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1), 5);
    return this;
  }

  /** A curved, pointed lock from a over b to c. w = half widths, flat across `side` by `thick`. */
  lock(a: P3, b: P3, c: P3, w: readonly [number, number, number], color: Paint, thick = 0.55, side: P3 = [1, 0, 0], steps = 4): this {
    const rings: P3[][] = [];
    const s0 = new THREE.Vector3(side[0], side[1], side[2]).normalize();
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const q = (i: 0 | 1 | 2): number => (1 - t) * (1 - t) * a[i] + 2 * t * (1 - t) * b[i] + t * t * c[i];
      const d = new THREE.Vector3(2 * (1 - t) * (b[0] - a[0]) + 2 * t * (c[0] - b[0]), 2 * (1 - t) * (b[1] - a[1]) + 2 * t * (c[1] - b[1]), 2 * (1 - t) * (b[2] - a[2]) + 2 * t * (c[2] - b[2])).normalize();
      const u = s0.clone().addScaledVector(d, -s0.dot(d));
      if (u.lengthSq() < 1e-6) u.set(0, 0, 1).addScaledVector(d, -d.z);
      u.normalize();
      const v = new THREE.Vector3().crossVectors(d, u);
      const r = t < 0.5 ? w[0] + (w[1] - w[0]) * t * 2 : w[1] + (w[2] - w[1]) * (t - 0.5) * 2;
      const ring: P3[] = [];
      for (const [x, y] of [[1, 0], [0.25, 1], [-0.25, 1], [-1, 0], [0, -0.8]] as const) ring.push([q(0) + (u.x * x - v.x * y * thick) * r, q(1) + (u.y * x - v.y * y * thick) * r, q(2) + (u.z * x - v.z * y * thick) * r]);
      rings.push(ring);
    }
    const first = typeof color === 'number' ? color : color(0, 0);
    // The ring order above runs with the clock for a rising curve: turn it round
    return this.loft(rings.map((r) => [...r].reverse()), typeof color === 'number' ? color : (k, i) => color(k, 4 - i), { start: first, end: first });
  }

  /** A curl: a rough ball of flat faces. */
  curl(r: number, at: P3, color: number, seed = 0, squash: P3 = [1, 1, 1], detail = 0): this {
    const g = new THREE.IcosahedronGeometry(1, detail);
    const p = g.getAttribute('position');
    const key = (i: number): number => Math.abs(Math.sin((p.getX(i) * 12.9 + p.getY(i) * 78.2 + p.getZ(i) * 37.7 + seed) * 43.7));
    const at3 = (i: number): P3 => {
      const k = r * (0.9 + 0.2 * (key(i) % 1));
      return [at[0] + p.getX(i) * k * squash[0], at[1] + p.getY(i) * k * squash[1], at[2] + p.getZ(i) * k * squash[2]];
    };
    for (let i = 0; i < p.count; i += 3) this.tri(at3(i), at3(i + 1), at3(i + 2), color);
    g.dispose();
    return this;
  }

  /** A bent bar along points (glasses, straps, wires). */
  bar(pts: readonly P3[], r: number, color: number, flat = 1): this {
    const rings: P3[][] = [];
    for (let k = 0; k < pts.length; k++) {
      const p = pts[k];
      const [a, b] = [pts[Math.max(0, k - 1)], pts[Math.min(pts.length - 1, k + 1)]];
      if (!p || !a || !b) continue;
      const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      const u = new THREE.Vector3(0, 0, 1).addScaledVector(d, -d.z);
      if (u.lengthSq() < 0.05) u.set(0, 1, 0).addScaledVector(d, -d.y);
      u.normalize();
      const v = new THREE.Vector3().crossVectors(d, u);
      rings.push(([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).map(([x, y]): P3 => [p[0] + (u.x * x * flat + v.x * y) * r, p[1] + (u.y * x * flat + v.y * y) * r, p[2] + (u.z * x * flat + v.z * y) * r]));
    }
    return this.loft(rings, color, { start: color, end: color });
  }

  get triangles(): number {
    return this.pos.length / 9;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aSurf', new THREE.Float32BufferAttribute(this.surfs, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.ix, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.wt, 4));
    g.computeVertexNormals();
    return g;
  }
}

/** A closed ring: half-ellipses front and back, `pow` > 2 squarer. Point 0 is in front (+z), then toward +x. */
export function ring(n: number, y: number, rx: number, front: number, back: number, o: { x?: number; z?: number; pow?: number } = {}): P3[] {
  const out: P3[] = [];
  const e = 2 / (o.pow ?? 2);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    out.push([(o.x ?? 0) + rx * Math.sign(s) * Math.abs(s) ** e, y, (o.z ?? 0) + (c > 0 ? front : back) * Math.sign(c) * Math.abs(c) ** e]);
  }
  return out;
}
