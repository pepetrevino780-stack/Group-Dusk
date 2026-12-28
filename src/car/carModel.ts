// Procedural low-poly car models: two-tone, flat shaded, 80s rally silhouettes. The body is lofted
// from cross-sections with real wheel openings; everything but the wheels hangs in `sprung`. Node names match the glTF contract exactly so a Blender model
// can replace these later without code changes. Nose points +X.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { CarId, CarKit } from '../types';
import { getCarDef, wheelRoom } from './carDefs';
import { Soup, archTop, deckY, folds, hoodY, shellColumns, sideZ, topY, warpX, type P3 } from './bodyShape';
import { BODY } from './bodySpec';
import { buildCabin } from './carCabin';
import { Face, buildBumper, buildFaces } from './carFaces';
import { buildArmour, buildGills, buildOwnWing, buildPod, buildRoofPod, buildWingSlots } from './carExtras';
import { Parts, mesh } from './parts';
import { kitSilhouette } from './kit';
import { carLayout, type Trait, type V3 } from './layout';

export const REQUIRED_NODES = [
  'body', 'secondary', 'glass', 'hood', 'doorL', 'doorR', 'bumperF', 'bumperR',
  'wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR', 'seat_eye',
] as const;
export type CarNodeName = (typeof REQUIRED_NODES)[number];

/** Throws a clear error if a required node is missing (glTF contract, section 12). */
export function assertCarNodes(root: THREE.Object3D, label: string): Record<CarNodeName, THREE.Object3D> {
  const out: Partial<Record<CarNodeName, THREE.Object3D>> = {};
  const missing: string[] = [];
  for (const n of REQUIRED_NODES) {
    const o = root.getObjectByName(n);
    if (!o) missing.push(n);
    else out[n] = o;
  }
  if (missing.length) throw new Error(`Car model "${label}" is missing required node(s): ${missing.join(', ')}`);
  return out as Record<CarNodeName, THREE.Object3D>;
}

export interface CarMaterials {
  body: THREE.MeshPhysicalMaterial;
  secondary: THREE.MeshPhysicalMaterial;
  glass: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  tyre: THREE.MeshStandardMaterial;
  rim: THREE.MeshStandardMaterial;
  headlight: THREE.MeshStandardMaterial;
  taillight: THREE.MeshStandardMaterial;
  indicator: THREE.MeshStandardMaterial;
  spring: THREE.MeshStandardMaterial;
  /** Polished metal: bezels, exhaust tips, reflectors, brake discs. */
  chrome: THREE.MeshStandardMaterial;
  /** Clear covers over the lamps. */
  lens: THREE.MeshStandardMaterial;
  caliper: THREE.MeshStandardMaterial;
}

let carEnv: THREE.Texture | null = null;

/** Reflection map for paint, glass and rims (made once by the renderer; null in headless tests). */
export function setCarEnvironment(t: THREE.Texture | null): void {
  carEnv = t;
}

let coat = true;

/** Low quality skips the clear coat (a second reflection per pixel). */
export function setCarPaintQuality(high: boolean): void {
  coat = high;
}

export function carHasCoat(): boolean {
  return coat;
}

export function createCarMaterials(): CarMaterials {
  const m = CONFIG.carModel;
  const std = (color: number, opts: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial =>
    new THREE.MeshStandardMaterial({ envMap: carEnv, envMapIntensity: m.envIntensity, color, flatShading: false, roughness: 0.6, metalness: 0.1, ...opts });
  const paint = (): THREE.MeshPhysicalMaterial =>
    new THREE.MeshPhysicalMaterial({ envMap: carEnv, envMapIntensity: m.envIntensity, color: 0xffffff, roughness: 0.42, metalness: 0.1, vertexColors: true, clearcoat: coat ? m.clearcoat : 0, clearcoatRoughness: m.clearcoatRoughness });
  return {
    body: paint(),
    secondary: paint(),
    chrome: std(0xe8ecf4, { roughness: 0.14, metalness: 1, envMapIntensity: 1.3 }),
    lens: std(0xdfeaff, { roughness: 0.03, metalness: 0.2, envMapIntensity: 2, transparent: true, opacity: 0.22, depthWrite: false }),
    caliper: std(0xb83a1a, { roughness: 0.5 }),
    glass: std(m.glassColor, { roughness: 0.04, metalness: 0.6, envMapIntensity: m.glassEnv, transparent: true, opacity: m.glassOpacity[1], depthWrite: false }),
    trim: std(m.trimColor, { roughness: 0.8 }),
    tyre: std(m.tyreColor, { roughness: 0.95 }),
    rim: std(0xd9d9d9, { roughness: 0.42, metalness: 0.35 }),
    headlight: std(m.headlightColor, { emissive: new THREE.Color(m.headlightColor), emissiveIntensity: 1.2 }),
    taillight: std(m.taillightColor, { emissive: new THREE.Color(m.taillightColor), emissiveIntensity: m.tailGlow }),
    indicator: std(0xff9a2e, { emissive: new THREE.Color(0xff7a10), emissiveIntensity: 0.5 }),
    spring: std(m.springColor, { roughness: 0.5 }),
  };
}

/** Coil of unit height (scaled to the spring's length). */
class Helix extends THREE.Curve<THREE.Vector3> {
  private readonly r: number;
  private readonly turns: number;
  constructor(r: number, turns: number) {
    super();
    this.r = r;
    this.turns = turns;
  }
  override getPoint(t: number, out = new THREE.Vector3()): THREE.Vector3 {
    const a = t * this.turns * Math.PI * 2;
    return out.set(Math.cos(a) * this.r, t, Math.sin(a) * this.r);
  }
}

/** Chunky rally tyre: bevelled shoulders and tread blocks (visible spin). */
function buildTyre(r: number, w: number, rim = 1): THREE.BufferGeometry {
  const s = new Soup();
  const n = 26;
  const ri = r * 0.7 * rim;
  const chunky = rim < 1; // off-road: deeper blocks that reach over the shoulder
  const ring = (k: number, rad: number, z: number): P3 => {
    const a = (k / n) * Math.PI * 2;
    return [Math.cos(a) * rad, Math.sin(a) * rad, z];
  };
  const hw = w / 2;
  const prof: Array<readonly [number, number]> = [[ri, hw * 0.8], [r * 0.8, hw * 0.98], [r * 0.9, hw], [r * 0.96, hw * 0.9], [r * 0.985, hw * 0.72]];
  for (let k = 0; k < n; k++) {
    const m = ring(k + 0.5, 1, 0);
    for (const side of [-1, 1]) {
      for (let j = 0; j + 1 < prof.length; j++) {
        const [r0, z0] = prof[j] ?? [0, 0];
        const [r1, z1] = prof[j + 1] ?? [0, 0];
        s.quad(ring(k, r0, side * z0), ring(k + 1, r0, side * z0), ring(k + 1, r1, side * z1), ring(k, r1, side * z1), [m[0] * 0.3 * j, m[1] * 0.3 * j, side]);
      }
      s.quad(ring(k, ri, side * hw * 0.82), ring(k + 1, ri, side * hw * 0.82), ring(k + 1, ri, 0), ring(k, ri, 0), [-m[0], -m[1], 0]);
    }
    s.quad(ring(k, r * 0.985, -hw * 0.72), ring(k + 1, r * 0.985, -hw * 0.72), ring(k + 1, r * 0.985, hw * 0.72), ring(k, r * 0.985, hw * 0.72), [m[0], m[1], 0]);
    const g = new THREE.BoxGeometry(r * 0.17, chunky ? 0.04 : 0.025, w * (chunky ? 0.5 : 0.42));
    g.translate(0, r * (chunky ? 0.99 : 0.985), (k % 2 === 0 ? 1 : -1) * w * (chunky ? 0.24 : 0.2));
    s.geo(g.rotateZ((k / n) * Math.PI * 2));
  }
  return s.build();
}

/** Build a rim mesh. rimId selects a spoke style (cosmetic only). */
export function buildRim(rimId: string, mat: THREE.Material, radius: number, scale: number): THREE.Object3D {
  const r = radius * CONFIG.carModel.rimR * scale;
  const s = new Soup();
  const seg = 36;
  const p = (a: number, rad: number, z: number): P3 => [Math.cos(a) * rad, Math.sin(a) * rad, z];
  // Lip, step and deep barrel
  const lip: Array<readonly [number, number]> = [[1.0, -0.004], [0.985, 0.012], [0.945, 0.012], [0.925, 0.0], [0.9, -0.03], [0.885, -0.12]];
  for (let k = 0; k < seg; k++) {
    const a = (k / seg) * Math.PI * 2;
    const b = ((k + 1) / seg) * Math.PI * 2;
    const m = p((a + b) / 2, 1, 0);
    for (let j = 0; j + 1 < lip.length; j++) {
      const [r0, z0] = lip[j] ?? [1, 0];
      const [r1, z1] = lip[j + 1] ?? [1, 0];
      s.quad(p(a, r * r0, z0), p(b, r * r0, z0), p(b, r * r1, z1), p(a, r * r1, z1), [j === 0 ? m[0] : -m[0] * (j > 1 ? 1 : 0), j === 0 ? m[1] : -m[1] * (j > 1 ? 1 : 0), 0.5]);
    }
  }
  /** Spoke with a raised spine: half widths (rad * r) at hub and rim. */
  const spoke = (a: number, w0: number, w1: number, r0: number, r1: number, twist = 0): void => {
    const rows: P3[][] = [];
    for (let k = 0; k <= 4; k++) {
      const t = k / 4;
      const rad = r * (r0 + (r1 - r0) * t);
      const w = r * (w0 + (w1 - w0) * t);
      const z = -0.006 - 0.03 * (1 - t) * (1 - t) - 0.012 * t;
      const c = a + twist * t;
      const q = (o: number, dz: number): P3 => [Math.cos(c) * rad - Math.sin(c) * o, Math.sin(c) * rad + Math.cos(c) * o, z + dz];
      rows.push([q(-w, -0.045), q(-w, -0.01), q(-w * 0.55, 0), q(w * 0.55, 0), q(w, -0.01), q(w, -0.045)]);
    }
    const nx = -Math.sin(a);
    const ny = Math.cos(a);
    s.loft(rows, (o) => { const d = o[0] * nx + o[1] * ny; return [nx * d * 20, ny * d * 20, 0.35]; });
  };
  const ring = (n: number, f: (a: number, i: number) => void): void => {
    for (let i = 0; i < n; i++) f((i / n) * Math.PI * 2 + Math.PI / 2, i);
  };
  switch (rimId) {
    case 'rim-star': ring(5, (a) => spoke(a, 0.17, 0.13, 0.16, 0.95)); break;
    case 'rim-mesh': ring(9, (a) => { spoke(a, 0.045, 0.04, 0.18, 0.94, 0.3); spoke(a, 0.045, 0.04, 0.18, 0.94, -0.3); }); break;
    case 'rim-twin': ring(5, (a) => { spoke(a - 0.13, 0.05, 0.05, 0.2, 0.95, -0.04); spoke(a + 0.13, 0.05, 0.05, 0.2, 0.95, 0.04); }); break;
    case 'rim-tri': ring(3, (a) => spoke(a, 0.26, 0.2, 0.14, 0.95)); break;
    case 'rim-wire': ring(18, (a, i) => spoke(a, 0.016, 0.014, 0.2, 0.94, i % 2 === 0 ? 0.32 : -0.32)); break;
    case 'rim-legend': ring(12, (a) => spoke(a, 0.05, 0.032, 0.2, 0.95)); ring(12, (a) => s.geo(new THREE.CylinderGeometry(r * 0.016, r * 0.016, 0.012, 6).rotateX(Math.PI / 2).translate(Math.cos(a + 0.26) * r * 0.965, Math.sin(a + 0.26) * r * 0.965, 0.012))); break;
    case 'rim-turbine': ring(9, (a) => { spoke(a, 0.13, 0.05, 0.16, 0.95, 0.55); spoke(a + 0.35, 0.02, 0.05, 0.42, 0.95, 0.18); }); break;
    case 'rim-fan': ring(14, (a) => spoke(a, 0.075, 0.13, 0.22, 0.95, 0.22)); break;
    case 'rim-dish': s.discZ(r * 0.92, r * 0.5, 0.05, -0.03, 32); ring(10, (a) => s.geo(new THREE.CylinderGeometry(r * 0.05, r * 0.05, 0.004, 10).rotateX(Math.PI / 2).translate(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, -0.012))); break;
    default: ring(7, (a) => spoke(a, 0.115, 0.085, 0.16, 0.95)); break;
  }
  s.discZ(r * 0.23, r * 0.19, 0.045, -0.02, 20);
  s.discZ(r * 0.1, r * 0.09, 0.03, 0.008, 16);
  ring(5, (a) => s.geo(new THREE.CylinderGeometry(r * 0.03, r * 0.03, 0.02, 6).rotateX(Math.PI / 2).translate(Math.cos(a) * r * 0.155, Math.sin(a) * r * 0.155, 0.006)));
  return mesh(s.build(), mat, 'rim', false);
}

/** Put a rim on the outer face of a wheel. */
export function placeRim(rim: THREE.Object3D, side: number, width: number = CONFIG.wheels.w): THREE.Object3D {
  rim.position.z = side * (width / 2 - 0.006);
  if (side < 0) rim.rotation.y = Math.PI;
  return rim;
}

export interface BuiltCar {
  root: THREE.Group;
  /** Everything carried by the springs (all but the wheels); moved by CarVisual. */
  sprung: THREE.Group;
  /** Coil spring + lower arm per wheel (FL, FR, RL, RR). */
  springs: THREE.Object3D[];
  arms: THREE.Object3D[];
  /** Lamp centres (chassis space) for the glow sprites. */
  lamps: { front: P3[]; rear: P3[] };
  exhaust: P3;
  nodes: Record<CarNodeName, THREE.Object3D>;
  materials: CarMaterials;
  /** Geometries owned by this instance (disposed by CarVisual). */
  geometries: THREE.BufferGeometry[];
}

/** Round auxiliary lamp: black shell, chrome ring, ribbed lens. */
function spotLamp(P: Parts, at: P3, r: number): void {
  P.in('trim').geo(new THREE.SphereGeometry(r, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.7, 1).rotateZ(Math.PI / 2).translate(...at));
  P.in('chrome').geo(new THREE.TorusGeometry(r - 0.004, 0.008, 6, 24).rotateY(Math.PI / 2).translate(...at));
  P.in('chrome').discX(r - 0.01, 0.01, at[0] - 0.003, at[1], at[2], 20);
  P.in('headlight').discX(r * 0.6, 0.012, at[0], at[1], at[2], 18);
  for (const o of [-0.42, 0, 0.42]) P.in('trim').box(0.004, r * 1.75 * Math.sqrt(1 - o * o), 0.004, at[0] + 0.009, at[1], at[2] + o * r);
  P.in('lens').discX(r - 0.01, 0.008, at[0] + 0.014, at[1], at[2], 20);
}

export function buildCarModel(carId: CarId, rimId: string, rimScale: number, kit?: CarKit): BuiltCar {
  const def = getCarDef(carId);
  const c = def.cfg;
  const m = CONFIG.carModel;
  const room = wheelRoom(carId);
  const b = BODY[carId];
  const sil = kitSilhouette(carId, kit);
  const has = (t: Trait): boolean => sil.traits.includes(t);
  const kitFlares = sil.flares !== 'stock';
  const wide = sil.flares === 'wide';
  // Kit flares stick out further; the wheels move out with them (looks only).
  const flareOut = { stock: b.arch.out - 0.02, rolled: 0.085, blister: 0.1, wide: 0.115 }[sil.flares];
  const wheelOut = kitFlares ? flareOut * 0.6 : 0;
  const mats = createCarMaterials();
  const xf = c.dims.hx;
  const xr = -c.dims.hx;
  const hw = c.dims.hz + 0.03; // about the half width of the body
  const yb = m.bodyBottom;
  const yBelt = b.belt;
  const front = sil.cabinFront;
  const deck = (x: number): number => deckY(carId, x);
  const flank = (x: number, y: number): number => sideZ(carId, x, y);
  const root = new THREE.Group();
  root.name = `car_${carId}`;
  const sprung = new THREE.Group();
  sprung.name = 'sprung';
  root.add(sprung);
  const body = new THREE.Group();
  body.name = 'body';
  sprung.add(body);
  const P = new Parts(); // leans with the nose and tail
  const Q = new Parts(); // stands straight (wings, cabin gear)
  const lay = carLayout(carId);
  const bX = front - 0.05 - lay.doorLen;
  const backX = b.back[0]?.[1] ?? -1.4; // cabin base at the rear
  const hoodEnd = xf - b.noseCut;

  // ---- Shell: one cross-section per column, folds kept sharp ----
  const R = b.shoulder;
  const foldYs = folds(carId);
  const section = (x: number): Array<readonly [number, number]> => {
    const top = deck(x);
    const end = Math.max(0, (Math.abs(x) - 1.72) / 0.3);
    const low = Math.max(yb + Math.min(1, end) * 0.05, archTop(carId, x));
    const ys = [low, ...foldYs, top - R];
    for (let k = 1; k <= m.shoulderSegs; k++) ys.push(top - R + Math.sin((k / m.shoulderSegs) * (Math.PI / 2)) * R);
    ys.sort((p, q) => p - q);
    return ys.map((y) => {
      const yy = Math.min(top, Math.max(low, y));
      return [yy, flank(x, yy)] as const;
    });
  };
  const xsShell = shellColumns(carId, xr, xf);
  const shell = P.in('body');
  const secs = xsShell.map((x) => ({ x, pts: section(x) }));
  for (const s of [-1, 1]) shell.loft(secs.map((q) => q.pts.map(([y, z]): P3 => [q.x, y, s * z])), (p) => [0, p[1] > deck(p[0]) - R ? 0.8 : p[1] < yb + 0.1 ? -0.2 : 0, s]);
  // Top. The middle is dark under the hood and under the cabin, painted everywhere else.
  const fr = (inner: number): number[] => [-1, -0.93, -inner, -inner * 0.8, -inner * 0.4, 0, inner * 0.4, inner * 0.8, inner, 0.93, 1];
  const topRow = (x: number, inner: number, drop = 0): P3[] => {
    const z = flank(x, deck(x));
    return fr(inner).map((f): P3 => [x, topY(carId, x, f * z) - (Math.abs(f) <= inner + 1e-6 ? drop : 0), f * z]);
  };
  const bedX = backX;
  for (let i = 0; i + 1 < secs.length; i++) {
    const x0 = secs[i]?.x ?? 0;
    const x1 = secs[i + 1]?.x ?? 0;
    const mid = (x0 + x1) / 2;
    if (has('bed') && mid < bedX && mid > xr + 0.09) continue;
    const bay = mid > front && mid < hoodEnd;
    const under = mid > backX + 0.05 && mid < front - 0.02;
    const inner = bay ? b.hoodHalf : 0.88;
    const r0 = topRow(x0, inner, bay ? 0.02 : under ? 0.05 : 0);
    const r1 = topRow(x1, inner, bay ? 0.02 : under ? 0.05 : 0);
    if (!bay && !under) shell.loft([r0, r1], () => [0, 1, 0]);
    else {
      P.in('trim').loft([r0.slice(2, 9), r1.slice(2, 9)], () => [0, 1, 0]);
      const o0 = topRow(x0, inner);
      const o1 = topRow(x1, inner);
      shell.loft([o0.slice(0, 3), o1.slice(0, 3)], () => [0, 1, 0]).loft([o0.slice(8), o1.slice(8)], () => [0, 1, 0]);
    }
  }
  for (const [q, dir] of [[secs[0], -1], [secs[secs.length - 1], 1]] as const) {
    if (!q) continue;
    // End faces, split up so the lean and bow show.
    const f = [-1, -0.8, -0.55, -0.25, 0, 0.25, 0.55, 0.8, 1];
    shell.loft(q.pts.map(([y, z]) => f.map((k): P3 => [q.x, y, k * z])), () => [dir, 0, 0]);
    const z = flank(q.x, deck(q.x));
    shell.loft([f.map((k): P3 => [q.x, topY(carId, q.x, k * z), k * z]), f.map((k): P3 => [q.x, deck(q.x), k * z])], () => [dir, 0, 0]);
  }
  // Underbody tub: closes the view through the wheel openings.
  const tubZ = c.track - room.w / 2 - 0.09;
  P.in('trim').box(xf - xr - 0.5, 0.5, tubZ * 2, 0, yb + 0.25, 0);
  P.in('trim').box(xf - xr - 0.3, 0.03, hw * 2 - 0.16, 0, yb + 0.03, 0);
  if (b.cladding > 0) sidePanel(P.in('trim'), carId, xr + 0.25, xf - 0.25, yb, yb + b.cladding, 0.006);

  // ---- Wheel arches: dark tunnel + flare, round or boxed ----
  const zOut = c.track + room.w / 2 + flareOut;
  const a0 = Math.asin((yb + 0.015 - room.y) / room.R);
  const A = b.arch;
  // Flare profile from the opening out and back to the body: (distance, share of the bulge).
  const prof: Array<readonly [number, number]> = wide ? [[0, 0.95], [0.02, 1], [0.13, 0.96], [0.16, 0.7], [0.175, -0.03]]
    : sil.flares === 'rolled' ? [[0, 0.9], [0.014, 1.04], [0.045, 1.08], [0.066, 0.98], [0.1, 0.9], [0.14, 0.66], [0.18, 0.34], [0.215, 0.08], [0.235, -0.03]]
    : sil.flares === 'blister' ? [[0, 1], [0.035, 1.04], [0.04, 1], [0.15, 1], [0.165, 0.94], [0.19, -0.03]]
    : [[0, 0.93], [0.01, 1], [A.w * A.flat, 1], [A.w * (A.flat + (1 - A.flat) * 0.3), 0.9 - 0.12 * (1 - A.flat)], [A.w * (A.flat + (1 - A.flat) * 0.65), A.flat > 0.6 ? 0.45 : 0.42], [A.w, -0.02]];
  const power = kitFlares ? (sil.flares === 'blister' ? 5 : 2) : A.n;
  const dMax = prof[prof.length - 1]?.[0] ?? 0.1;
  for (const w of def.wheels) {
    const s = Math.sign(w.pos.z) || 1;
    const n = m.archSegs + 6;
    const pt = (d: number, k: number, f: number): P3 => {
      const a = a0 + ((Math.PI - 2 * a0) * k) / n;
      // Boxed arches: the outer edge squares off while the opening stays round.
      const sq = 1 / (Math.abs(Math.cos(a)) ** power + Math.abs(Math.sin(a)) ** power) ** (1 / power);
      const r = (room.R + d) * (1 + (sq - 1) * Math.min(1, d / dMax) * 0.8);
      const x = Math.max(xr + 0.03, Math.min(xf - 0.03, w.pos.x + Math.cos(a) * r));
      const y = Math.min(Math.max(yb, room.y + Math.sin(a) * r), deck(x) + A.h - 0.004);
      const z0 = flank(x, Math.min(y, deck(x))) - 0.004;
      return [x, y, s * (z0 + (zOut - z0) * f)];
    };
    const tun = (k: number, z: number): P3 => {
      const p = pt(0, k, 0);
      return [p[0], p[1], s * z];
    };
    for (let k = 0; k < n; k++) {
      const p = pt(0, k + 0.5, 0);
      const up: P3 = [p[0] - w.pos.x, p[1] - room.y, 0];
      P.in('trim').quad(tun(k, tubZ), tun(k + 1, tubZ), tun(k + 1, zOut - 0.006), tun(k, zOut - 0.006), [-up[0], -up[1], 0]);
      for (let j = 0; j + 1 < prof.length; j++) {
        const [r0, f0] = prof[j] ?? [0, 0];
        const [r1, f1] = prof[j + 1] ?? [0, 0];
        const mat = wide ? 'secondary' : sil.flares === 'blister' && j < 2 ? 'trim' : sil.flares === 'rolled' && j < 3 ? 'secondary' : has('armour') && !kitFlares ? 'trim' : 'body';
        P.in(mat).quad(pt(r0, k, f0), pt(r0, k + 1, f0), pt(r1, k + 1, f1), pt(r1, k, f1), [up[0] * 0.5, up[1] * 0.5, s]);
      }
    }
    if (wide || carId === 'blitz' || (!kitFlares && (carId === 'sturm' || carId === 'titan'))) {
      // Bolt heads along the flare
      for (let k = 1; k < n; k += 2) {
        const p = pt(wide ? 0.085 : A.w * 0.72, k, 1);
        if (p[1] < deck(p[0]) - 0.03) P.in('rim').geo(new THREE.CylinderGeometry(0.011, 0.011, 0.014, 6).rotateX(Math.PI / 2).translate(p[0], p[1], p[2]));
      }
    }
    const big = has('flaps');
    P.in(big ? 'secondary' : 'trim').box(0.014, big ? 0.32 : 0.2, room.w + (big ? 0.06 : 0), w.pos.x - room.R - 0.02, yb - (big ? 0.07 : 0.01), s * (c.track + wheelOut), 0.1);
  }
  const skirtL = (c.wheelX - room.R) * 2 - 0.06;
  for (const s of [-1, 1]) {
    P.in('trim').box(skirtL + 0.04, 0.05, 0.06, 0, yb + 0.012, s * (hw - 0.07));
    if (has('skirtColour')) {
      shell.box(skirtL, 0.15, 0.05, 0, yb + 0.05, s * (hw + 0.012));
      P.in('trim').box(skirtL, 0.03, 0.08, 0, yb - 0.035, s * (hw + 0.01));
    }
    if (has('skirtBlade')) {
      P.in('trim').box(skirtL, 0.025, 0.19, 0, yb - 0.03, s * (hw + 0.03));
      P.in('secondary').box(skirtL, 0.06, 0.018, 0, yb - 0.005, s * (hw + 0.12));
      for (const x of [-0.35, 0, 0.35]) P.in('trim').bar([x * skirtL, yb + 0.1, s * (hw - 0.02)], [x * skirtL, yb - 0.02, s * (hw + 0.1)], 0.02, 0.02);
    }
  }

  // ---- Cabin ----
  const glassS = new Soup();
  const cab = buildCabin(carId, Q, glassS);
  const glass = mesh(glassS.build(), mats.glass, 'glass');
  sprung.add(glass);
  const { rf, rr } = cab;
  const roof = cab.roof;
  const zRoof = b.zRoof;
  const zBelt = b.zBelt;
  // Scuttle: black panel with the wipers at the foot of the windscreen.
  Q.in('trim').box(0.09, 0.012, zBelt * 1.8, front + 0.03, topY(carId, front, 0) - 0.004, 0);
  for (const s of [-1, 0.12]) {
    const p = cab.screen(s * 0.12, 0.03);
    const q = cab.screen(s * 0.12 + (s < 0 ? -0.62 : 0.6), 0.17);
    Q.in('trim').bar([p[0] + 0.02, p[1] + 0.012, p[2]], [q[0] + 0.014, q[1] + 0.012, q[2]], 0.01, 0.014);
  }
  for (const s of [-1, 1]) {
    // Mirrors: arm, shell, glass
    const mx = front - 0.2;
    const my = yBelt + 0.105;
    Q.in('trim').bar([mx, yBelt + 0.03, s * (zBelt - 0.03)], [mx, my, s * (hw + 0.02)], 0.03, 0.03);
    const shellM = new THREE.BoxGeometry(0.07, 0.1, 0.17, 2, 2, 2);
    const pos = shellM.getAttribute('position');
    for (let i = 0; i < pos.count; i++) if (pos.getX(i) > 0.02) pos.setXYZ(i, pos.getX(i), pos.getY(i) * 0.6, pos.getZ(i) * 0.72);
    Q.in(b.bumper === 'beam' ? 'trim' : 'body').geo(shellM.translate(mx, my, s * (hw + 0.085)));
    Q.in('chrome').box(0.006, 0.076, 0.14, mx - 0.037, my, s * (hw + 0.085));
  }
  const vent = cab.roofAt(rf - 0.2, 0);
  if (!has('lightBar') && !has('roofScoop') && !has('roofPod')) Q.in('trim').box(0.2, 0.035, 0.24, vent[0], vent[1] + 0.01, 0, -0.08); // roof vent
  const ant = cab.roofAt(rr + 0.2, 0.45);
  Q.in('trim').bar([ant[0], ant[1], ant[2]], [ant[0] - 0.17, ant[1] + 0.36, ant[2]], 0.008, 0.008); // aerial

  // ---- Nose and tail ----
  const lamps = buildFaces(carId, P);
  const exhaust: P3 = [xr - 0.1, yb + 0.02, b.bumper === 'slim' ? 0.18 : 0.5];
  for (const s of b.tail === 'blocks' || b.tail === 'tower' ? [1] : [-1, 1]) {
    Q.in('chrome').geo(new THREE.CylinderGeometry(0.043, 0.043, 0.26, 18, 1, true).rotateZ(Math.PI / 2).translate(xr - 0.02, exhaust[1], s * exhaust[2]));
    Q.in('chrome').geo(new THREE.TorusGeometry(0.043, 0.007, 6, 18).rotateY(Math.PI / 2).translate(xr - 0.15, exhaust[1], s * exhaust[2]));
    Q.in('trim').discX(0.04, 0.12, xr - 0.04, exhaust[1], s * exhaust[2], 14);
  }
  P.in('secondary').geo(new THREE.TorusGeometry(0.045, 0.012, 5, 12).rotateY(Math.PI / 2).translate(xr - 0.06, yb + 0.03, -0.5)); // tow eye

  // ---- Shut lines, handles, filler ----
  const seam = (at: (y: number) => number, lo: number, hi: number): void => {
    for (const s of [-1, 1]) {
      const pts: P3[] = [];
      for (let k = 0; k <= 16; k++) {
        const y = lo + ((hi - lo) * k) / 16;
        const x = at(y);
        pts.push([x, Math.max(y, archTop(carId, x) + 0.02), 0]);
      }
      const row = (d: number): P3[] => pts.map((p) => [p[0] + d, p[1], s * (flank(p[0], p[1]) + 0.004)]);
      P.in('trim').loft([row(-0.004), row(0.004)], () => [0, 0, s]);
    }
  };
  if (b.doors4) {
    seam(() => -c.wheelX + room.R + 0.06, yb + 0.12, yBelt - 0.03);
    for (const s of [-1, 1]) P.in('trim').box(0.15, 0.028, 0.012, -c.wheelX + room.R + 0.19, 0.125, s * (flank(-0.75, 0.125) + 0.008));
  }
  if (Math.abs(front + 0.13 - c.wheelX) > room.R) seam(() => front + 0.13, yb + 0.12, deck(front + 0.13) - 0.03);
  for (const s of [-1, 1]) {
    P.in('indicator').box(0.06, 0.028, 0.01, c.wheelX - room.R - 0.08, 0.075, s * (flank(0.85, 0.075) + 0.006)); // side repeater
    if (carId === 'comet' || carId === 'vagn') sidePanel(P.in('trim'), carId, -c.wheelX + room.R + 0.11, c.wheelX - room.R - 0.11, -0.095, -0.05, 0.017);
  }
  const fx = -c.wheelX - 0.06;
  const fy = deck(fx) - 0.1;
  P.in('trim').geo(new THREE.TorusGeometry(0.062, 0.003, 4, 20).translate(fx, fy, flank(fx, fy) + 0.004));

  // ---- Interior: seen through the glass (hidden in the in-car camera) ----
  const inside = new THREE.Group();
  inside.name = 'interior';
  const I = new Parts();
  const seatX = Math.max(rr + 0.32, front - 0.95);
  const roofY = roof - 0.02;
  for (const s of [-1, 1]) {
    I.in('trim').box(0.12, 0.46, 0.4, seatX - 0.12, yBelt + 0.01, s * 0.31, 0.16);
    I.in('trim').geo(new THREE.CapsuleGeometry(0.07, 0.12, 4, 10).rotateX(Math.PI / 2).translate(seatX - 0.17, Math.min(yBelt + 0.27, roofY - 0.1), s * 0.31));
    for (const o of [-0.17, 0.17]) I.in('secondary').box(0.13, 0.3, 0.05, seatX - 0.07, yBelt, s * 0.31 + o, 0.16);
  }
  Q.in('trim').box(0.34, 0.1, zBelt * 1.72, front - 0.24, yBelt - 0.045, 0, -0.1); // dashboard
  for (const o of [-0.1, 0.02]) {
    Q.in('rim').discX(0.034, 0.008, front - 0.412, yBelt - 0.015, -0.27 + o, 18);
    Q.in('chrome').geo(new THREE.TorusGeometry(0.036, 0.006, 6, 18).rotateY(Math.PI / 2).translate(front - 0.415, yBelt - 0.015, -0.27 + o));
  }
  Q.in('trim').geo(new THREE.TorusGeometry(0.135, 0.016, 8, 24).rotateY(Math.PI / 2).rotateZ(-0.35).translate(front - 0.46, yBelt - 0.1, -0.31)); // wheel
  const zc = zRoof - 0.07;
  const cageB = seatX - 0.26;
  for (const s of [-1, 1]) {
    Q.in('rim').bar([cageB, yBelt - 0.04, s * (zBelt - 0.12)], [cageB, roofY - 0.05, s * zc], 0.034, 0.034);
    Q.in('rim').bar([cageB, roofY - 0.05, s * zc], [rf - 0.05, cab.roofY(rf) - 0.06, s * zc], 0.032, 0.032);
    Q.in('rim').bar([rf - 0.05, cab.roofY(rf) - 0.06, s * zc], [front - 0.17, yBelt + 0.0, s * (zBelt - 0.13)], 0.032, 0.032);
  }
  Q.in('rim').bar([cageB, roofY - 0.05, -zc], [cageB, roofY - 0.05, zc], 0.034, 0.034);
  Q.in('rim').bar([cageB, yBelt, -(zBelt - 0.13)], [cageB, roofY - 0.07, zc], 0.028, 0.028);
  const hx2 = seatX + 0.02;
  const hy2 = Math.min(yBelt + 0.3, roofY - 0.16);
  I.in('body').geo(new THREE.CapsuleGeometry(0.13, 0.16, 4, 12).scale(0.85, 1, 1.25).translate(hx2, hy2 - 0.3, -0.31));
  for (const o of [-0.17, 0.17]) I.in('body').bar([hx2 + 0.02, hy2 - 0.23, -0.31 + o], [front - 0.48, yBelt, -0.31 + o * 0.6], 0.07, 0.07);
  I.in('secondary').geo(new THREE.SphereGeometry(0.12, 20, 14).scale(1.1, 1.05, 0.95).translate(hx2 + 0.02, hy2, -0.31));
  I.in('trim').geo(new THREE.SphereGeometry(0.122, 18, 8, 0, Math.PI * 2, 1.15, 0.55).scale(1.1, 1.05, 0.96).rotateZ(-0.12).translate(hx2 + 0.026, hy2, -0.31));
  I.addTo(inside, mats);
  sprung.add(inside);

  // ---- Traits ----
  if (has('rack')) {
    const y = roof + 0.085;
    const z = zRoof - 0.08;
    for (const s of [-1, 1]) {
      Q.in('trim').bar([rr + 0.08, y, s * z], [rf - 0.18, y, s * z], 0.026, 0.026);
      for (const x of [rr + 0.15, rf - 0.25]) Q.in('trim').bar([x, roof - 0.01, s * z], [x, y, s * z], 0.024, 0.024);
    }
    const n = 5;
    for (let k = 0; k < n; k++) Q.in('trim').box(0.03, 0.02, z * 2, rr + 0.1 + (k * (rf - rr - 0.3)) / (n - 1), y, 0);
  }
  const armoured = has('armour');
  if (armoured) buildArmour(carId, P, Q, cab, yb, bedX);
  if (has('roofPod')) buildRoofPod(Q, cab, spotLamp);
  if (has('gills')) buildWingSlots(carId, P, c.wheelX - room.R - 0.24);
  if (has('spare') && !armoured) {
    const bed = has('bed');
    const sx = bed ? backX - 0.62 : rr + 0.6;
    const sy = bed ? yBelt - 0.03 : roof + 0.17;
    Q.in('tyre').geo(new THREE.CylinderGeometry(0.31, 0.31, 0.15, 24).translate(sx, sy, 0));
    Q.in('rim').geo(new THREE.CylinderGeometry(0.17, 0.17, 0.16, 16).translate(sx, sy, 0));
    if (!bed) Q.in('secondary').box(0.5, 0.13, 0.62, sx + 0.72, roof + 0.15, 0.1); // kit box
  }
  if (has('bed')) {
    const x0 = xr + 0.09;
    const x1 = bedX;
    const floor = yBelt - 0.2;
    const zi = flank(-1, yBelt) - 0.06;
    P.in('trim').quad([x0, floor, -zi], [x1, floor, -zi], [x1, floor, zi], [x0, floor, zi], [0, 1, 0]);
    for (const s of [-1, 1]) {
      P.in('trim').quad([x0, floor, s * zi], [x1, floor, s * zi], [x1, yBelt, s * zi], [x0, yBelt, s * zi], [0, 0, -s]);
      P.in('trim').box(x1 - x0, 0.024, 0.1, (x0 + x1) / 2, yBelt + 0.004, s * (zi + 0.02)); // rail cap
      Q.in('trim').bar([x1 - 0.12, yBelt, s * (zi - 0.06)], [x1 - 0.12, roof + 0.03, s * (zRoof - 0.02)], 0.05, 0.05); // roll hoop
      Q.in('trim').bar([x1 - 0.14, roof, s * (zRoof - 0.02)], [x0 + 0.3, yBelt, s * (zi - 0.05)], 0.045, 0.045);
    }
    P.in('trim').quad([x0, floor, -zi], [x0, floor, zi], [x0, yBelt, zi], [x0, yBelt, -zi], [1, 0, 0]);
    P.in('trim').quad([x1, floor, -zi], [x1, floor, zi], [x1, yBelt, zi], [x1, yBelt, -zi], [-1, 0, 0]);
    Q.in('trim').box(0.05, 0.05, (zRoof - 0.02) * 2, x1 - 0.12, roof + 0.03, 0);
    if (!armoured) for (let k = 0; k < 4; k++) spotLamp(Q, [x1 - 0.06, roof + 0.13, -0.36 + k * 0.24], 0.085);
  }
  if (has('louvres')) {
    // Slats over the rear window
    for (let k = 0; k < 6; k++) {
      const t = b.rearGlass[0] + 0.03 + ((b.rearGlass[1] - b.rearGlass[0] - 0.05) * k) / 6;
      const p = cab.back(0, t);
      const e = cab.back(0.78, t);
      Q.in('trim').box(0.1, 0.012, e[2] * 2, (p[0] + e[0]) / 2 - 0.03, p[1] + 0.02, 0, 0.22);
    }
    const lx = carId === 'lucciola' ? -1.36 : xr + 0.2;
    for (let k = 0; k < 6; k++) P.in('trim').box(0.022, 0.012, 0.62, lx + k * 0.035, topY(carId, lx + k * 0.035, 0) + 0.004, 0);
  }
  if (has('vents')) {
    // Air intake with slats, just ahead of the rear arch
    const x1 = bX - 0.03;
    const x0 = Math.min(x1 - 0.1, -c.wheelX + room.R + (kitFlares ? 0.03 : A.w * 0.75));
    for (const s of [-1, 1]) {
      const lo = -0.2;
      const hi = 0.12;
      const f = (x: number, y: number, o: number): P3 => [x, y, s * (flank(x, y) + o)];
      P.in('trim').loft([0, 0.5, 1].map((k) => { const y = lo + (hi - lo) * k; return [f(x0, y, 0.022), f(x1 - (1 - k) * 0.05, y, 0.006)]; }), () => [0, 0, s]);
      for (let k = 0; k < 6; k++) {
        const y = lo + 0.025 + ((hi - lo - 0.05) * k) / 5;
        P.in('body').bar(f(x0, y, 0.036), f(x1 - 0.04, y, 0.012), 0.012, 0.03);
      }
    }
  }
  if (has('snorkel')) {
    const z = flank(front, yBelt) - 0.05;
    const top = cab.screen(1, 1);
    Q.in('trim').bar([front + 0.14, yBelt - 0.02, z], [front - 0.02, yBelt + 0.05, z], 0.07, 0.06);
    Q.in('trim').bar([front - 0.02, yBelt + 0.05, z], [top[0] + 0.03, top[1] + 0.02, top[2] + 0.07], 0.055, 0.055);
    Q.in('trim').box(0.12, 0.1, 0.09, top[0] + 0.05, top[1] + 0.07, top[2] + 0.07);
  }
  if (has('roofScoop')) {
    const p = cab.roofAt(rf - 0.32, 0);
    const rows = [0, 0.35, 0.7, 1].map((k): P3[] => [-1, -0.8, 0, 0.8, 1].map((f): P3 => [p[0] + 0.24 - k * 0.55, p[1] + (Math.abs(f) === 1 ? -0.02 : 0.095 * (1 - k * k)), f * (0.19 - k * 0.05)]));
    Q.in('body').loft(rows, () => [0, 1, 0]);
    Q.in('trim').quad([p[0] + 0.235, p[1] - 0.01, -0.165], [p[0] + 0.235, p[1] - 0.01, 0.165], [p[0] + 0.235, p[1] + 0.08, 0.15], [p[0] + 0.235, p[1] + 0.08, -0.15], [1, 0, 0]);
  }
  if (has('lightBar')) {
    const bw = zRoof * 1.72;
    const p = cab.roofAt(rf - 0.05, 0);
    const by = p[1] + 0.07;
    Q.in('trim').box(0.09, 0.09, bw, p[0], by, 0);
    for (let k = 0; k < 6; k++) {
      Q.in('chrome').box(0.012, 0.066, bw / 6 - 0.02, p[0] + 0.045, by, (k - 2.5) * (bw / 6));
      Q.in('headlight').box(0.012, 0.04, bw / 6 - 0.06, p[0] + 0.052, by, (k - 2.5) * (bw / 6));
    }
    for (const s of [-1, 1]) Q.in('trim').bar([p[0] - 0.03, p[1] - 0.05, s * bw * 0.42], [p[0], by, s * bw * 0.42], 0.04, 0.03);
  }
  const faceF = new Face(carId, 1, 0.3);
  const tz = new Face(carId, -1, 0.3).corner;
  if (has('diffuser')) {
    P.in('trim').quad([xr + 0.42, yb - 0.03, -tz * 0.8], [xr + 0.42, yb - 0.03, tz * 0.8], [xr - 0.13, yb + 0.07, tz * 0.8], [xr - 0.13, yb + 0.07, -tz * 0.8], [0, -1, 0]);
    P.in('trim').quad([xr + 0.42, yb - 0.02, -tz * 0.8], [xr + 0.42, yb - 0.02, tz * 0.8], [xr - 0.13, yb + 0.08, tz * 0.8], [xr - 0.13, yb + 0.08, -tz * 0.8], [0, 1, 0]);
    for (let k = -2; k <= 2; k++) P.in(k % 2 === 0 ? 'secondary' : 'trim').box(0.46, 0.13, 0.022, xr + 0.08, yb - 0.02, k * tz * 0.36, -0.1);
  }
  if (has('aero')) {
    faceF.sweep(P.in('secondary'), [[yb - 0.028, 0.05], [yb - 0.03, 0.17], [yb - 0.045, 0.17], [yb - 0.047, 0.0]]);
    for (const s of [-1, 1]) for (const y of [0.13, 0.22]) P.in('secondary').box(0.2, 0.014, 0.1, xf - 0.24, yb + y, s * (flank(xf - 0.24, yb + y) + 0.05), 0.28);
  }
  if (has('splitter')) faceF.sweep(P.in('trim'), [[yb - 0.04, 0.04], [yb - 0.042, 0.12], [yb - 0.056, 0.12], [yb - 0.058, 0.0]]);
  // Rear wing: part of the body group so it never detaches.
  const hatch = rr < -1;
  if (sil.wing === 1) {
    if (carId === 'lucciola') {
      // Duck tail
      const x = -1.5;
      const w = flank(x, deck(x)) * 0.86;
      const rows = [-1, -0.75, 0, 0.75, 1].map((f): P3[] => [[x + 0.3, topY(carId, x + 0.3, f * w) - 0.01, f * w], [x + 0.05, topY(carId, x, f * w) + 0.09 * (1 - f ** 6), f * w], [x - 0.13, topY(carId, x, f * w) + 0.13 * (1 - f ** 6), f * w * 0.98], [x - 0.12, topY(carId, x - 0.12, f * w) - 0.02, f * w * 0.98]]);
      Q.in('body').loft(rows, (p) => [p[0] < x - 0.1 ? -1 : 0, p[0] < x - 0.1 ? 0 : 1, 0]);
      Q.in('trim').box(0.02, 0.014, w * 1.7, x - 0.135, topY(carId, x, 0) + 0.128, 0);
    } else if (hatch) {
      const p = cab.roofAt(rr, 0);
      const e = cab.roofAt(rr, 0.9);
      Q.in('body').loft([-1, -0.9, 0, 0.9, 1].map((f): P3[] => { const z = f * e[2] * 1.08; const d = Math.abs(f) === 1 ? 0.03 : 0; return [[p[0] + 0.12, p[1] + 0.012 - d, z], [p[0] - 0.1, p[1] + 0.055 - d, z], [p[0] - 0.24, p[1] + 0.05 - d, z], [p[0] - 0.24, p[1] + 0.025 - d, z], [p[0] - 0.05, p[1] - 0.005, z]]; }), (q) => [0, q[1] > p[1] + 0.018 ? 1 : -1, 0]);
    } else {
      const x = xr + 0.1;
      Q.in('body').box(0.2, 0.025, tz * 1.75, x, topY(carId, x, 0) + 0.05, 0, -0.28);
      Q.in('trim').box(0.05, 0.05, tz * 1.6, x + 0.05, topY(carId, x, 0) + 0.02, 0);
    }
  } else if (sil.ownWing) buildOwnWing(sil.ownWing, carId, Q, roof);
  else if (sil.wing >= 2) {
    const onRoof = hatch;
    const roofP = cab.roofAt(rr, 0);
    const wx = onRoof ? rr - 0.16 : xr + 0.14;
    const wy = onRoof ? roofP[1] + 0.13 : Math.max(deck(xr + 0.2) + 0.3, roof - 0.13) + (carId === 'leggenda' ? 0.1 : 0);
    const wz = onRoof ? zRoof * 1.18 : hw * 0.96;
    const works = carId === 'leggenda' && !onRoof; // stands taller, on plates that grow out of the hips
    const foil = (x: number, y: number, z: number, chord: number, mat: 'body' | 'secondary', tilt: number): void => {
      const top: Array<readonly [number, number]> = [[0.5, 0.0], [0.44, 0.045], [0.25, 0.085], [0, 0.09], [-0.3, 0.05], [-0.5, 0.0]];
      const under: Array<readonly [number, number]> = [[0.5, 0.0], [0.42, -0.035], [0.1, -0.03], [-0.25, -0.012], [-0.5, 0.0]];
      const cs = Math.cos(tilt);
      const sn = Math.sin(tilt);
      const row = (l: typeof top, zz: number): P3[] => l.map(([u, v]): P3 => [x + (u * cs - v * sn) * chord, y + (u * sn + v * cs) * chord, zz]);
      Q.in(mat).loft([row(top, -z), row(top, z)], () => [0, 1, 0]).loft([row(under, -z), row(under, z)], () => [0, -1, 0]);
    };
    foil(wx, wy, wz, works ? 0.44 : 0.36, 'body', works ? -0.2 : -0.16);
    if (works) for (const s of [-1, 1]) {
      // Swept plates, in the body colour, from the rear wings up to the wing
      const z = s * wz;
      const y0 = deck(xr + 0.35) - 0.02;
      const pts: Array<readonly [number, number]> = [[xr + 0.78, y0], [xr + 0.1, y0], [wx - 0.27, wy + 0.1], [wx + 0.2, wy + 0.1]];
      const at = (i: number, d: number): P3 => [pts[i]?.[0] ?? 0, pts[i]?.[1] ?? 0, z + d];
      for (const [d, n] of [[0.013, 1], [-0.013, -1]] as const) Q.in('body').quad(at(0, d), at(1, d), at(2, d), at(3, d), [0, 0, n]);
      Q.in('trim').quad(at(0, 0.013), at(3, 0.013), at(3, -0.013), at(0, -0.013), [1, 0.6, 0]).quad(at(1, 0.013), at(2, 0.013), at(2, -0.013), at(1, -0.013), [-1, 0, 0]).quad(at(2, 0.013), at(3, 0.013), at(3, -0.013), at(2, -0.013), [0, 1, 0]);
    }
    Q.in('trim').box(0.012, 0.03, wz * 2, wx - 0.175, wy + 0.04, 0);
    if (sil.wing === 3) foil(wx - 0.06, wy + 0.19, wz, 0.28, 'secondary', -0.26);
    if (!works) for (const s of [-1, 1]) {
      Q.in('secondary').box(0.42, sil.wing === 3 ? 0.36 : 0.17, 0.016, wx - 0.02, wy + (sil.wing === 3 ? 0.09 : 0.005), s * wz);
      const foot = onRoof ? cab.roofAt(rr + 0.1, 0.6)[1] : topY(carId, wx + 0.14, hw * 0.55);
      const sz = s * (onRoof ? zRoof * 0.62 : hw * 0.58);
      Q.in('body').quad([wx + 0.26, foot - 0.02, sz], [wx + 0.06, foot - 0.02, sz], [wx - 0.06, wy + 0.01, sz], [wx + 0.09, wy + 0.01, sz], [0, 0, 1]).quad([wx + 0.26, foot - 0.02, sz - 0.02], [wx + 0.06, foot - 0.02, sz - 0.02], [wx - 0.06, wy + 0.01, sz - 0.02], [wx + 0.09, wy + 0.01, sz - 0.02], [0, 0, -1]);
      Q.in('body').quad([wx + 0.26, foot - 0.02, sz], [wx + 0.09, wy + 0.01, sz], [wx + 0.09, wy + 0.01, sz - 0.02], [wx + 0.26, foot - 0.02, sz - 0.02], [1, 0.4, 0]);
    }
  }
  P.warp(carId).addTo(body, mats, room);
  Q.addTo(body, mats, room);

  // ---- Secondary colour: thin stripe along the sills (follows the arches) ----
  const secondary = new THREE.Group();
  secondary.name = 'secondary';
  const sec = new Soup();
  sidePanel(sec, carId, xr + 0.35, xf - 0.4, yb + b.cladding + 0.03, yb + b.cladding + 0.05, 0.005);
  secondary.add(mesh(sec.map((x, y, z) => [warpX(carId, x, y, z), y, z]).build(), mats.secondary, undefined, false));
  sprung.add(secondary);

  // ---- Hood: pivot at the windscreen edge, skin follows the body ----
  const at = (o: THREE.Object3D, p: V3): void => {
    o.position.set(p.x, p.y, p.z);
  };
  const hood = new THREE.Group();
  hood.name = 'hood';
  const hp = lay.parts.hood.pivot;
  at(hood, hp);
  const hl = lay.hoodLen;
  const H = new Parts();
  const zAt = (x: number): number => flank(x + hp.x, deck(x + hp.x)) * b.hoodHalf - 0.006;
  const hy = (x: number, z = 0): number => hoodY(carId, x + hp.x, z) - hp.y;
  const hoodRow = (x: number, drop = 0): P3[] => {
    const e = Math.max(0, (x - (hl - 0.06)) / 0.06);
    const half = zAt(x) - 0.03 * (1 - Math.sqrt(Math.max(0, 1 - e * e)));
    return [-1, -0.94, -0.72, -0.5, -0.44, -0.2, 0, 0.2, 0.44, 0.5, 0.72, 0.94, 1].map((f): P3 => [x, hy(x, f * half) - drop, f * half]);
  };
  const hxs: number[] = [0.012];
  for (let k = 1; k < 9; k++) hxs.push((hl * k) / 9);
  hxs.push(hl - 0.05, hl - 0.025, hl - 0.008);
  hxs.sort((p, q) => p - q);
  const skin = hxs.map((x) => hoodRow(x));
  const under = hxs.map((x) => hoodRow(x, 0.026));
  H.in('body').loft(skin, () => [0, 1, 0]).loft(under, () => [0, -1, 0]);
  H.in('body').loft([skin[skin.length - 1] ?? [], under[under.length - 1] ?? []], () => [1, 0, 0]).loft([skin[0] ?? [], under[0] ?? []], () => [-1, 0, 0]);
  for (const s of [-1, 1]) {
    const e = s < 0 ? 0 : 12;
    H.in('body').loft([skin.map((q) => q[e] ?? [0, 0, 0]), under.map((q) => q[e] ?? [0, 0, 0])], () => [0, 0, s]);
    const pz = s * zAt(hl - 0.12) * 0.74;
    H.in('chrome').geo(new THREE.CylinderGeometry(0.02, 0.02, 0.014, 12).translate(hl - 0.12, hy(hl - 0.12, pz) + 0.004, pz)); // hood pins
    H.in('trim').geo(new THREE.CylinderGeometry(0.03, 0.03, 0.004, 14).translate(hl - 0.12, hy(hl - 0.12, pz) + 0.002, pz));
  }
  if (sil.scoop) {
    // Squared air scoop, open at the front
    const L = Math.min(0.62, hl * 0.6);
    const sx = hl * 0.24;
    const w = 0.25;
    const f = [-1, -0.86, -0.4, 0, 0.4, 0.86, 1];
    const rise = [0, 0.03, 0.055, 0.068, 0.075];
    const rows = rise.map((h, k): P3[] => { const x = sx + (L * k) / 4; return f.map((q): P3 => [x, hy(x, q * w) + (Math.abs(q) === 1 ? -0.004 : h + 0.004), q * w * (Math.abs(q) === 1 ? 1.05 : 1)]); });
    H.in('body').loft(rows, () => [0, 1, 0]);
    const lip = rows[rows.length - 1] ?? [];
    H.in('trim').loft([lip.map((p): P3 => [p[0] - 0.012, p[1] - 0.012, p[2] * 0.95]), lip.map((p): P3 => [p[0] - 0.012, hy(p[0], p[2]) - 0.002, p[2] * 0.95])], () => [1, 0, 0]);
    for (const q of [-0.33, 0.33]) H.in('body').box(0.02, 0.06, 0.012, sx + L - 0.012, hy(sx + L) + 0.035, q * w);
  }
  if (has('ducts')) {
    // Slatted outlets either side
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
      const x = hl * (sil.scoop ? 0.5 : 0.3) + k * 0.042;
      const z = zAt(x) * 0.7;
      H.in('trim').box(0.03, 0.006, 0.24, x, hy(x, z) + 0.004, s * z);
      H.in('body').box(0.03, 0.006, 0.25, x + 0.018, hy(x, z) + 0.012, s * z, 0.3);
    }
  }
  if (has('gills')) buildGills(carId, H, hp.x, hp.y, hl);
  if (sil.pod) buildPod(sil.pod, carId, H, hp.x, hp.y, xf, spotLamp);
  else if (sil.lightPod > 0) {
    const n = sil.lightPod;
    const px = hl + (b.noseCut - 0.02);
    const r = n === 2 ? 0.12 : 0.105;
    const gap = n === 2 ? 0.52 : 0.27;
    const drop = b.bumper === 'chin' && n === 4;
    const row = b.bumper === 'works' && n === 4; // on a bar low in front of the grille
    if (row) {
      const y = hy(hl - 0.02) - 0.215;
      for (let k = 0; k < n; k++) {
        const z = (k - (n - 1) / 2) * 0.25;
        spotLamp(H, [px + 0.2 - Math.abs(z) * 0.06, y, z], 0.112);
        H.in('trim').bar([px + 0.02, y + 0.02, z], [px + 0.14, y, z], 0.04, 0.05);
      }
      H.in('chrome').geo(new THREE.CylinderGeometry(0.014, 0.014, 1.16, 10).rotateX(Math.PI / 2).translate(px + 0.13, y - 0.112, 0));
    } else for (let k = 0; k < n; k++) {
      const z = (k - (n - 1) / 2) * gap;
      const y0 = hy(hl - 0.02, z);
      const outer = drop && (k === 0 || k === n - 1);
      spotLamp(H, [px + (outer ? 0.12 : 0.05), y0 + (outer ? -0.1 : r + 0.012), z * (outer ? 1.02 : 1)], r);
      H.in('trim').bar([px - 0.08, y0 - 0.02, z], [px + 0.02, y0 + (outer ? -0.1 : 0.05), z], 0.03, 0.04);
    }
    if (!drop && !row) H.in('trim').box(0.024, 0.024, gap * (n - 1) + 0.1, px, hy(hl - 0.02) + 0.012, 0);
  }
  H.addTo(hood, mats, room, [hp.x, hp.y, hp.z]);
  sprung.add(hood);

  // ---- Doors: pivot at the front edge, skin extends backward, cut around the rear arch ----
  const dl = lay.doorLen;
  const y0 = yb + 0.12;
  const dTop = yBelt - 0.022;
  const doorRows = (x0: number, x1: number, lo: number, hi: number, gapY: number, off: number, side: number, ox: number, oy: number, oz: number): P3[][] =>
    shellColumns(carId, x0, x1).map((x) => {
      const y1 = Math.min(hi, Math.max(lo, archTop(carId, x) + gapY));
      const rows = [0, 0.2, 0.4, 0.6, 0.8, 0.9, 0.95, 1].map((f) => y1 + (hi - y1) * f);
      rows.push(...foldYs.map((y) => Math.min(hi, Math.max(y1, y))));
      return rows.sort((p, q) => p - q).map((y): P3 => [x - ox, y - oy, side * (flank(x, y) + off) - oz]);
    });
  for (const [name, side] of [['doorL', -1], ['doorR', 1]] as const) {
    const door = new THREE.Group();
    door.name = name;
    const pivot = lay.parts[name].pivot;
    at(door, pivot);
    const D = new Parts();
    const skinD = doorRows(pivot.x - dl, pivot.x, y0, dTop, 0.02, 0.011, side, pivot.x, y0, pivot.z);
    D.in('body').loft(skinD, () => [0, 0, side]).loft(skinD, () => [0, 0, -side]);
    const hz = side * (flank(pivot.x - dl * 0.86, dTop - 0.075) + 0.018) - pivot.z;
    D.in('trim').box(0.15, 0.028, 0.014, -dl * 0.86, dTop - y0 - 0.075, hz);
    if (carId === 'comet' || carId === 'vagn') D.in('trim').loft(doorRows(pivot.x - dl, pivot.x, -0.095, -0.05, 0, 0.022, side, pivot.x, y0, pivot.z), () => [0, 0, side]);
    D.addTo(door, mats, room, [pivot.x, y0, pivot.z]);
    sprung.add(door);
    // Shut line: a dark, slightly larger panel on the body behind the door.
    const gap = new Soup().loft(doorRows(pivot.x - dl - 0.007, pivot.x + 0.007, y0 - 0.007, dTop + 0.005, 0, 0.004, side, 0, 0, 0), () => [0, 0, side]);
    body.add(mesh(gap.build(), mats.trim, undefined, false));
  }

  // ---- Bumpers: built on the car, then handed to their nodes ----
  for (const [name, dir] of [['bumperF', 1], ['bumperR', -1]] as const) {
    const g = new THREE.Group();
    g.name = name;
    const p = lay.parts[name].pivot;
    at(g, p);
    const B = new Parts();
    buildBumper(carId, dir, B, has('bullbar'));
    B.warp(carId).shift(-p.x, -p.y, -p.z).addTo(g, mats, room, [p.x, p.y, p.z]);
    sprung.add(g);
  }

  // ---- Wheels (node = suspension/steer/spin pivot at the hub), springs, lower arms ----
  const wheelNames = ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'] as const;
  const springs: THREE.Object3D[] = [];
  const arms: THREE.Object3D[] = [];
  def.wheels.forEach((w, i) => {
    const side = Math.sign(w.pos.z) || 1;
    const node = new THREE.Group();
    node.name = wheelNames[i] ?? 'wheel';
    node.rotation.order = 'YXZ'; // spin about the axle first, then steer about Y
    node.position.set(w.pos.x, room.y, w.pos.z + side * wheelOut);
    node.add(mesh(buildTyre(w.radius, room.w, room.rim), mats.tyre));
    node.add(placeRim(buildRim(rimId, mats.rim, w.radius, rimScale * room.rim), side, room.w));
    root.add(node);
    const coil = new Soup().geo(new THREE.TubeGeometry(new Helix(0.062, 5), 40, 0.013, 4));
    coil.geo(new THREE.CylinderGeometry(0.026, 0.026, 1, 6).translate(0, 0.5, 0));
    const spring = mesh(coil.build(), mats.spring, undefined, false);
    spring.position.set(w.pos.x, room.y, side * (Math.abs(w.pos.z) - m.springInM));
    spring.scale.y = m.springTopY - room.y;
    root.add(spring);
    springs.push(spring);
    const reach = Math.abs(w.pos.z) - m.armInZ;
    const arm = mesh(new Soup().bar([-0.12, 0, 0], [0, 0, side * reach], 0.035, 0.05).bar([0.12, 0, 0], [0, 0, side * reach], 0.035, 0.05).build(), mats.trim, undefined, false);
    arm.position.set(w.pos.x, room.y - 0.06, side * m.armInZ);
    const disc = new Soup();
    disc.geo(new THREE.CylinderGeometry(w.radius * 0.5, w.radius * 0.5, 0.022, 28).rotateX(Math.PI / 2).translate(0, 0.06, side * (reach + room.w * 0.12)));
    arm.add(mesh(disc.build(), mats.chrome, 'disc', false));
    const cal = mesh(new Soup().box(0.08, 0.15, 0.06, -w.radius * 0.42, 0.09, side * (reach + room.w * 0.12)).build(), mats.caliper, 'caliper', false);
    arm.add(cal);
    root.add(arm);
    arms.push(arm);
  });

  const eye = new THREE.Object3D();
  eye.name = 'seat_eye';
  eye.position.set(front + m.seatEye.x - (front - rf) * 0.55, Math.min(yBelt + 0.27, roof - 0.09), m.seatEye.z);
  sprung.add(eye);

  const geometries: THREE.BufferGeometry[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh && o.geometry instanceof THREE.BufferGeometry) geometries.push(o.geometry);
  });
  const nodes = assertCarNodes(root, carId);
  return { root, sprung, springs, arms, lamps, exhaust, nodes, materials: mats, geometries };
}

/** Strip on both car sides between two heights, cut around the wheel openings. */
function sidePanel(s: Soup, carId: CarId, x0: number, x1: number, lo: number, hi: number, off: number): void {
  const xs = shellColumns(carId, x0, x1);
  for (const side of [-1, 1]) {
    s.loft(xs.map((x) => {
      const l = Math.min(hi, Math.max(lo, archTop(carId, x)));
      return [0, 0.5, 1].map((f): P3 => [x, l + (hi - l) * f, side * (sideZ(carId, x, l + (hi - l) * f) + off)]);
    }), () => [0, 0, side]);
  }
}

/** Cars that never lose panels (rivals): merge everything on the springs into one mesh per
 *  material and drop the hidden running gear. Far fewer draw calls for a full grid. */
export function mergeStaticCar(b: BuiltCar): void {
  const byMat = new Map<THREE.Material, { soup: Soup; shadow: boolean }>();
  const gone: THREE.Mesh[] = [];
  b.root.updateMatrixWorld(true);
  b.sprung.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.name === 'decor' || !(o.material instanceof THREE.Material)) return;
    const g = (o.geometry as THREE.BufferGeometry).clone().applyMatrix4(o.matrixWorld);
    if (o.material === b.materials.lens) {
      gone.push(o); // clear lamp covers: too small to see on a rival
      return;
    }
    let e = byMat.get(o.material);
    if (!e) byMat.set(o.material, (e = { soup: new Soup(), shadow: false }));
    e.soup.geo(g);
    e.shadow ||= o.castShadow;
    gone.push(o);
  });
  for (const o of gone) o.removeFromParent();
  for (const [mat, e] of byMat) {
    const m = mesh(e.soup.build(), mat, undefined, e.shadow);
    b.geometries.push(m.geometry);
    b.sprung.add(m);
  }
  for (const o of [...b.springs, ...b.arms]) o.visible = false;
}
