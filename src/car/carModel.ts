// Procedural low-poly car models: two-tone, flat shaded, 80s rally silhouettes. The body is lofted
// from cross-sections with real wheel openings; everything but the wheels hangs in `sprung`. Node names match the glTF contract exactly so a Blender model
// can replace these later without code changes. Nose points +X.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { CarId, CarKit } from '../types';
import { getCarDef } from './carDefs';
import { Soup, archTop, columns, crown, deckY, halfAt as halfOf, ring, sideZ, type P3 } from './bodyShape';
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
    caliper: std(0xff5a1e, { roughness: 0.45 }),
    glass: std(m.glassColor, { roughness: 0.04, metalness: 0.6, envMapIntensity: m.glassEnv, transparent: true, opacity: m.glassOpacity[1], depthWrite: false }),
    trim: std(m.trimColor, { roughness: 0.8 }),
    tyre: std(m.tyreColor, { roughness: 0.95 }),
    rim: std(0xd9d9d9, { roughness: 0.35, metalness: 0.7 }),
    headlight: std(m.headlightColor, { emissive: new THREE.Color(m.headlightColor), emissiveIntensity: 1.2 }),
    taillight: std(m.taillightColor, { emissive: new THREE.Color(m.taillightColor), emissiveIntensity: m.tailGlow }),
    indicator: std(0xff9a2e, { emissive: new THREE.Color(0xff7a10), emissiveIntensity: 0.5 }),
    spring: std(m.springColor, { roughness: 0.5 }),
  };
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, name?: string, shadow = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = shadow;
  m.receiveShadow = true;
  if (name) m.name = name;
  return m;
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
function buildTyre(r: number, w: number): THREE.BufferGeometry {
  const s = new Soup();
  const n = 26;
  const ri = r * 0.7;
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
    const g = new THREE.BoxGeometry(r * 0.17, 0.025, w * 0.42);
    g.translate(0, r * 0.985, (k % 2 === 0 ? 1 : -1) * w * 0.2);
    s.geo(g.rotateZ((k / n) * Math.PI * 2));
  }
  return s.build();
}

/** Build a rim mesh. rimId selects a spoke style (cosmetic only). */
export function buildRim(rimId: string, mat: THREE.Material, radius: number, scale: number): THREE.Object3D {
  const r = radius * CONFIG.carModel.rimR * scale;
  const s = new Soup();
  const seg = 28;
  // Outer lip, dish and hub; spokes in front of a recessed face.
  for (let k = 0; k < seg; k++) {
    const p = (i: number, rad: number, z: number): P3 => [Math.cos((i / seg) * Math.PI * 2) * rad, Math.sin((i / seg) * Math.PI * 2) * rad, z];
    const m = p(k + 0.5, 1, 0);
    s.quad(p(k, r, 0), p(k + 1, r, 0), p(k + 1, r * 0.9, 0.012), p(k, r * 0.9, 0.012), [0, 0, 1]);
    s.quad(p(k, r * 0.9, 0.012), p(k + 1, r * 0.9, 0.012), p(k + 1, r * 0.84, -0.055), p(k, r * 0.84, -0.055), [-m[0], -m[1], 0.4]);
  }
  const spokes = rimId === 'rim-star' ? 5 : rimId === 'rim-mesh' ? 10 : rimId === 'rim-dish' ? 0 : rimId === 'rim-twin' ? 8 : rimId === 'rim-fan' ? 12 : rimId === 'rim-tri' ? 3 : rimId === 'rim-wire' ? 20 : 6;
  if (spokes === 0) s.discZ(r * 0.86, r * 0.55, 0.03, -0.015, 16);
  for (let i = 0; i < spokes; i++) {
    const twin = rimId === 'rim-twin';
    const fan = rimId === 'rim-fan';
    const w = rimId === 'rim-tri' ? r * 0.46 : rimId === 'rim-wire' ? r * 0.045 : fan ? r * 0.28 : twin ? r * 0.1 : rimId === 'rim-mesh' ? r * 0.1 : r * 0.24;
    const g = new THREE.BoxGeometry(w, r * 0.74, fan ? 0.012 : 0.035);
    if (fan) g.rotateY(0.6);
    g.translate(0, r * 0.5, -0.02);
    s.geo(g.rotateZ((i / spokes) * Math.PI * 2 + (twin && i % 2 === 1 ? -0.45 : 0)));
  }
  s.discZ(r * 0.24, r * 0.2, 0.05, -0.008, 12);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    s.geo(new THREE.CylinderGeometry(r * 0.035, r * 0.035, 0.02, 6).rotateX(Math.PI / 2).translate(Math.cos(a) * r * 0.15, Math.sin(a) * r * 0.15, 0.022));
  }
  return mesh(s.build(), mat, 'rim', false);
}

/** Put a rim on the outer face of a wheel. */
export function placeRim(rim: THREE.Object3D, side: number): THREE.Object3D {
  rim.position.z = side * (CONFIG.carModel.wheelWidth / 2 - 0.006);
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

const SHADOW_MATS: ReadonlySet<keyof CarMaterials> = new Set(['body', 'secondary', 'trim', 'glass', 'tyre']);

/** Collects one soup per material, so each node ends up as a few merged meshes. */
class Parts {
  private readonly soups = new Map<keyof CarMaterials, Soup>();
  in(m: keyof CarMaterials): Soup {
    let s = this.soups.get(m);
    if (!s) this.soups.set(m, (s = new Soup()));
    return s;
  }
  addTo(o: THREE.Object3D, mats: CarMaterials): void {
    for (const [k, s] of this.soups) if (!s.empty) o.add(mesh(s.build(), mats[k], undefined, SHADOW_MATS.has(k)));
  }
}

export function buildCarModel(carId: CarId, rimId: string, rimScale: number, kit?: CarKit): BuiltCar {
  const def = getCarDef(carId);
  const c = def.cfg;
  const m = CONFIG.carModel;
  const sil = kitSilhouette(carId, kit);
  const boxy = sil.flares === 'box' || sil.flares === 'blister' || sil.flares === 'wide';
  // Kit flares stick out further; the wheels move out with them (looks only).
  const flareOut = { round: 0, box: 0.02, rolled: 0.085, blister: 0.1, wide: 0.115 }[sil.flares];
  const wheelOut = flareOut > 0.05 ? flareOut * 0.6 : 0;
  const wide = sil.flares === 'wide';
  const has = (t: Trait): boolean => sil.traits.includes(t);
  const mats = createCarMaterials();
  const xf = c.dims.hx;
  const xr = -c.dims.hx;
  const hw = c.dims.hz; // half width
  const yb = m.bodyBottom;
  const yBelt = m.beltline;
  const deck = (x: number): number => deckY(carId, x);
  const root = new THREE.Group();
  root.name = `car_${carId}`;
  const sprung = new THREE.Group();
  sprung.name = 'sprung';
  root.add(sprung);
  const body = new THREE.Group();
  body.name = 'body';
  sprung.add(body);
  const P = new Parts();

  // ---- Shell: one cross-section per column, joined into flat panels ----
  const noseIn = xf - m.noseLen;
  const tailIn = xr + m.tailLen;
  const halfAt = (x: number): number => halfOf(carId, x);
  const steps: number[] = [noseIn, tailIn, sil.cabinFront, sil.cabinRear];
  for (let k = 1; k <= 7; k++) steps.push(xf - m.noseLen * (1 - Math.sin((k / 7) * (Math.PI / 2))), xr + m.tailLen * (1 - Math.sin((k / 7) * (Math.PI / 2))));
  for (let x = xr; x < xf; x += 0.3) steps.push(x);
  // Rows of one half section, from the sill up over the rounded shoulder.
  const R = m.shoulderM;
  const section = (x: number): Array<readonly [number, number]> => {
    const top = deck(x);
    const lift = x > noseIn || x < tailIn ? 0.05 : 0; // approach angle
    const low = Math.max(yb + lift, archTop(carId, x));
    const ys = [low, yb + m.sillM * 0.35, yb + m.sillM * 0.7, yb + m.sillM, m.ridgeY - m.ridgeW, m.ridgeY - 0.012, m.ridgeY + 0.012, m.ridgeY + m.ridgeW, top - R];
    ys.sort((p, q) => p - q);
    for (let k = 1; k <= m.shoulderSegs; k++) ys.push(top - R + Math.sin((k / m.shoulderSegs) * (Math.PI / 2)) * R);
    return ys.map((y) => {
      const yy = Math.min(top, Math.max(low, y));
      return [yy, sideZ(carId, x, yy)] as const;
    });
  };
  const xsShell = columns(carId, xr, xf, steps);
  const shell = P.in('body');
  const secs = xsShell.map((x) => ({ x, pts: section(x) }));
  for (const s of [-1, 1]) shell.loft(secs.map((c2) => c2.pts.map(([y, z]): P3 => [c2.x, y, s * z])), (p) => [0, p[1] > deck(p[0]) - R ? 0.8 : p[1] < yb + m.sillM ? -0.2 : 0, s]);
  // Top: crowned. Body colour, except the engine bay under the hood and the pickup's bed.
  const topRow = (x: number): P3[] => {
    const z = sideZ(carId, x, deck(x));
    return [-1, -0.75, -0.4, 0, 0.4, 0.75, 1].map((f): P3 => [x, deck(x) + crown(f * z, z), f * z]);
  };
  for (let i = 0; i + 1 < secs.length; i++) {
    const a = secs[i]?.x ?? 0;
    const b = secs[i + 1]?.x ?? 0;
    const mid = (a + b) / 2;
    const bay = mid > sil.cabinFront && mid < noseIn;
    if (has('bed') && mid < sil.cabinRear && mid > tailIn) continue;
    const inside = mid > sil.cabinRear + 0.06 && mid < sil.cabinFront - 0.04;
    if (inside) P.in('trim').loft([topRow(a).map((p): P3 => [p[0], p[1] - 0.05, p[2] * 0.96]), topRow(b).map((p): P3 => [p[0], p[1] - 0.05, p[2] * 0.96])], () => [0, 1, 0]);
    else if (bay) P.in('trim').loft([topRow(a).map((p): P3 => [p[0], p[1] - 0.012, p[2]]), topRow(b).map((p): P3 => [p[0], p[1] - 0.012, p[2]])], () => [0, 1, 0]);
    else shell.loft([topRow(a), topRow(b)], () => [0, 1, 0]);
  }
  for (const [c2, dir] of [[secs[0], -1], [secs[secs.length - 1], 1]] as const) {
    if (!c2) continue;
    shell.loft([-1, 1].map((s) => c2.pts.map(([y, z]): P3 => [c2.x, y, s * z])), () => [dir, 0, 0]);
    const top = topRow(c2.x);
    shell.loft([top, top.map((p): P3 => [p[0], deck(c2.x), p[2]])], () => [dir, 0, 0]);
  }
  // Underbody tub: closes the view through the wheel openings.
  const tubZ = c.track - m.wheelWidth / 2 - 0.09;
  P.in('trim').box(xf - xr - 0.16, yBelt - yb - 0.16 - sil.noseDrop, tubZ * 2, 0, (yb + yBelt - 0.16 - sil.noseDrop) / 2, 0);
  P.in('trim').box(xf - xr - 0.2, 0.03, hw * 2 - 0.1, 0, yb + 0.05, 0);

  // ---- Wheel arches: dark tunnel + body-colour flare ----
  const zOut = c.track + m.wheelWidth / 2 + flareOut;
  const a0 = Math.asin((yb + 0.02 - m.archY) / m.archR);
  for (const w of def.wheels) {
    const s = Math.sign(w.pos.z) || 1;
    const n = m.archSegs + 4;
    const pt = (r: number, k: number, z: number): P3 => {
      const a = a0 + ((Math.PI - 2 * a0) * k) / n;
      const x = w.pos.x + Math.cos(a) * r;
      const y = Math.max(yb, m.archY + Math.sin(a) * r);
      return [Math.max(xr, Math.min(xf, x)), Math.min(y, deck(x) + (boxy ? 0.02 : 0)), s * z];
    };
    // Flare profile, from the opening out and back down to the body: (radius, share of the bulge).
    const prof: Array<readonly [number, number]> = wide ? [[0, 0.95], [0.02, 1], [0.13, 0.96], [0.16, 0.7], [0.175, -0.04]]
      : sil.flares === 'rolled' ? [[0, 0.9], [0.014, 1.04], [0.045, 1.08], [0.066, 0.98], [0.1, 0.9], [0.14, 0.66], [0.18, 0.34], [0.215, 0.08], [0.235, -0.03]]
      : sil.flares === 'blister' ? [[0, 1], [0.035, 1.04], [0.04, 1], [0.15, 1], [0.165, 0.94], [0.19, -0.04]] : boxy ? [[0, 0.94], [0.018, 1], [0.07, 1], [0.095, 0.8], [0.115, 0]] : [[0, 0.9], [0.015, 0.99], [0.04, 1], [0.075, 0.84], [0.115, 0.5], [0.16, 0.14], [0.19, 0]];
    const zIn = hw - 0.012;
    for (let k = 0; k < n; k++) {
      const p = pt(1, k + 0.5, 0);
      const up: P3 = [p[0] - w.pos.x, p[1] - m.archY, 0];
      P.in('trim').quad(pt(m.archR, k, tubZ), pt(m.archR, k + 1, tubZ), pt(m.archR, k + 1, zOut), pt(m.archR, k, zOut), [-up[0], -up[1], 0]);
      for (let j = 0; j + 1 < prof.length; j++) {
        const [r0, f0] = prof[j] ?? [0, 0];
        const [r1, f1] = prof[j + 1] ?? [0, 0];
        const z0 = zIn + (zOut - zIn) * f0;
        const z1 = zIn + (zOut - zIn) * f1;
        (wide ? P.in('secondary') : sil.flares === 'blister' && j < 2 ? P.in('trim') : sil.flares === 'rolled' && j < 3 ? P.in('secondary') : shell).quad(pt(m.archR + r0, k, z0), pt(m.archR + r0, k + 1, z0), pt(m.archR + r1, k + 1, z1), pt(m.archR + r1, k, z1), [up[0] * 0.5, up[1] * 0.5, s]);
      }
    }
    if (wide) {
      // Bolt heads around the flare
      for (let k = 1; k < n; k += 2) {
        const b = pt(m.archR + 0.085, k, zOut - 0.004);
        P.in('rim').geo(new THREE.CylinderGeometry(0.016, 0.016, 0.02, 6).rotateX(Math.PI / 2).translate(b[0], b[1], b[2]));
      }
    }
    // Mud flap behind each wheel
    const front = w.pos.x > 0;
    const big = has('flaps');
    P.in(front && !big ? 'trim' : 'secondary').box(0.02, big ? 0.34 : 0.24, m.wheelWidth + (big ? 0.08 : 0), w.pos.x - m.archR - 0.03, yb - (big ? 0.06 : 0.02), s * (c.track - 0.01 + wheelOut), 0.12);
  }
  for (const s of [-1, 1]) P.in('trim').box((c.wheelX - m.archR) * 2 - 0.02, 0.07, 0.07, 0, yb + 0.03, s * (hw - 0.01)); // side skirts
  const skirtL = (c.wheelX - m.archR) * 2 - 0.06;
  if (has('skirtColour')) {
    for (const s of [-1, 1]) {
      shell.box(skirtL, 0.17, 0.05, 0, yb + 0.045, s * (hw + 0.022));
      P.in('trim').box(skirtL, 0.03, 0.08, 0, yb - 0.045, s * (hw + 0.02));
    }
  }
  if (has('skirtBlade')) {
    for (const s of [-1, 1]) {
      P.in('trim').box(skirtL, 0.025, 0.19, 0, yb - 0.03, s * (hw + 0.04));
      P.in('secondary').box(skirtL, 0.06, 0.018, 0, yb - 0.005, s * (hw + 0.13));
      for (const x of [-0.35, 0, 0.35]) P.in('trim').bar([x * skirtL, yb + 0.1, s * (hw - 0.01)], [x * skirtL, yb - 0.02, s * (hw + 0.11)], 0.02, 0.02);
    }
  }

  // ---- Cabin: glass block, body-colour pillars, roof ----
  const zBelt = hw - 0.075;
  const zRoof = hw - 0.2;
  const rf = sil.cabinFront - sil.wsRun;
  const rr = sil.cabinRear + sil.rearRun;
  const lay = carLayout(carId);
  const bX = sil.cabinFront - 0.05 - lay.doorLen;
  // Greenhouse: rounded rings from the belt to the roof, slightly bulged. The rounded corners and a
  // strip behind the door are painted pillars, the rest is glass; the roof closes it with a dome.
  const y0G = yBelt - 0.03;
  const fB = (sil.cabinFront - bX) / Math.max(0.2, sil.cabinFront - sil.cabinRear);
  const hasB = bX > sil.cabinRear + 0.3;
  const thickC = sil.rearRun > 0.3;
  const split = hasB ? [fB - 0.035, fB + 0.035, thickC ? 0.9 : 0.96] : [0.34, 0.67, thickC ? 0.88 : 0.96];
  const cornerN = 5;
  const lerp = (u: number, v: number, t: number): number => u + (v - u) * t;
  const cabRing = (t: number, grow = 0): P3[] => {
    const bulge = Math.sin(t * Math.PI) * 0.022;
    const ease = t * t * 0.18 + t * 0.82; // the sides curve in more near the roof
    return ring(lerp(sil.cabinRear, rr, t) - bulge * 0.6 - grow, lerp(sil.cabinFront, rf, t) + bulge + grow, lerp(zBelt, zRoof, ease) + bulge + grow, lerp(0.14, 0.17, t), lerp(y0G, sil.roof, t), split, cornerN);
  };
  const levels = [0, 0.18, 0.38, 0.6, 0.8, 0.93, 1].map((t) => cabRing(t));
  const mid: P3 = [(sil.cabinFront + sil.cabinRear) / 2, 0, 0];
  const outward = (p: P3): P3 => [(p[0] - mid[0]) * 0.8, 0.12, p[2] * 1.4];
  const nR = levels[0]?.length ?? 0;
  const glassS = new Soup();
  const sideStart = 2 + cornerN; // last point of the front corner (one side)
  for (let k = 0; k + 1 < nR; k++) {
    const h = k < (nR - 1) / 2 ? k : nR - 2 - k; // same segment on the other side
    const front = h >= 2 && h < sideStart;
    const bPillar = hasB && h === sideStart + 1;
    const rear = h >= sideStart + 3;
    const last = h >= sideStart + 4 + cornerN;
    const paint = front || bPillar || (rear && !last);
    (paint ? shell : glassS).loft(levels.map((l) => [l[k] ?? mid, l[k + 1] ?? mid]), outward);
  }
  // Window frame along the belt and under the roof
  for (const s of [-1, 1]) {
    P.in('trim').bar([sil.cabinRear + 0.12, yBelt + 0.004, s * (zBelt - 0.004)], [sil.cabinFront - 0.12, yBelt + 0.004, s * (zBelt - 0.004)], 0.028, 0.04);
    // Mirrors: stalk + rounded housing
    P.in('trim').bar([sil.cabinFront - 0.2, yBelt + 0.06, s * (hw - 0.09)], [sil.cabinFront - 0.18, yBelt + 0.1, s * (hw + 0.05)], 0.025, 0.03);
    shell.geo(new THREE.SphereGeometry(1, 12, 8).scale(0.065, 0.062, 0.1).translate(sil.cabinFront - 0.16, yBelt + 0.125, s * (hw + 0.11)));
    P.in('glass').geo(new THREE.CylinderGeometry(0.046, 0.046, 0.01, 12).rotateZ(Math.PI / 2).scale(1, 1, 1.6).translate(sil.cabinFront - 0.224, yBelt + 0.125, s * (hw + 0.11)));
  }
  const glass = mesh(glassS.build(), mats.glass, 'glass');
  sprung.add(glass);
  // Cowl and roof dome
  shell.quad([sil.cabinFront + 0.01, yBelt, -zBelt + 0.05], [sil.cabinFront + 0.01, yBelt, zBelt - 0.05], [sil.cabinFront - 0.04, yBelt + 0.05, zBelt - 0.08], [sil.cabinFront - 0.04, yBelt + 0.05, -zBelt + 0.08], [1, 1, 0]);
  const roofRows: P3[][] = [];
  for (let k = 0; k <= 6; k++) {
    const a = (k / 6) * (Math.PI / 2);
    const f = Math.cos(a);
    const lift = Math.sin(Math.min(1, a / 0.9) * (Math.PI / 2)) * 0.035 + (1 - f) * 0.02;
    roofRows.push(cabRing(1, 0.012 * f).map((p): P3 => [lerp((rf + rr) / 2, p[0], f), sil.roof + lift, p[2] * f]));
  }
  shell.loft(roofRows, (p) => [(p[0] - (rf + rr) / 2) * 0.3, 1, p[2] * 0.5]);
  const roofX = (rf + rr) / 2;
  P.in('trim').box(0.2, 0.05, 0.26, rf - 0.24, sil.roof + 0.06, 0, -0.12); // roof vent
  P.in('trim').bar([rr + 0.14, sil.roof + 0.04, zRoof - 0.12], [rr + 0.02, sil.roof + 0.42, zRoof - 0.12], 0.012, 0.012); // aerial
  for (const s of [-1, 1]) P.in('trim').bar([sil.cabinFront - 0.03, yBelt + 0.05, s * 0.05], [sil.cabinFront - 0.2, yBelt + 0.2, s * 0.05 + 0.32], 0.015, 0.02); // wipers

  // ---- Nose: lamps, grille ----
  const lampsF: P3[] = [];
  const lampsR: P3[] = [];
  const noseTop = deck(xf);
  const lampY = Math.min(noseTop - 0.13, yb + 0.42);
  const nz = halfAt(xf) + 0.035;
  for (const s of [-1, 1]) {
    const z = s * (nz - 0.21);
    const L = P.in('headlight');
    // Each lamp: bezel, polished bowl, a bright bulb, ribs behind a clear cover.
    const round = (r: number, zz: number): void => {
      P.in('trim').discX(r + 0.03, 0.05, xf + 0.008, lampY, zz, 20);
      P.in('chrome').geo(new THREE.TorusGeometry(r + 0.012, 0.012, 8, 28).rotateY(Math.PI / 2).translate(xf + 0.034, lampY, zz));
      P.in('chrome').geo(new THREE.SphereGeometry(r, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.28, 1).rotateZ(Math.PI / 2).translate(xf + 0.036, lampY, zz));
      L.geo(new THREE.SphereGeometry(r * 0.52, 16, 10).scale(0.32, 1, 1).translate(xf + 0.03, lampY, zz));
      P.in('trim').box(0.006, 0.008, r * 1.9, xf + 0.05, lampY, zz);
      P.in('lens').geo(new THREE.SphereGeometry(r, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.3, 1).rotateZ(-Math.PI / 2).translate(xf + 0.036, lampY, zz));
    };
    const slot = (h: number, w: number, y: number, bulbs: number): void => {
      P.in('trim').box(0.04, h + 0.045, w + 0.06, xf + 0.002, y, z);
      P.in('chrome').box(0.02, h, w, xf + 0.014, y, z);
      for (let k = 0; k < bulbs; k++) L.geo(new THREE.CapsuleGeometry(h * 0.3, Math.max(0.01, w / bulbs - h * 0.95), 4, 12).rotateX(Math.PI / 2).scale(0.5, 1, 1).translate(xf + 0.026, y, z + (k - (bulbs - 1) / 2) * (w / bulbs)));
      for (let k = 1; k < 4; k++) P.in('trim').box(0.004, h, 0.004, xf + 0.034, y, z - w / 2 + (k * w) / 4);
      P.in('lens').box(0.012, h, w, xf + 0.042, y, z);
    };
    if (sil.lamps === 'round') round(0.098, z);
    else if (sil.lamps === 'quad') {
      P.in('trim').box(0.03, 0.19, 0.4, xf + 0.002, lampY, z);
      for (const o of [-0.09, 0.09]) round(0.068, z + o);
    } else if (sil.lamps === 'slim') slot(0.066, 0.38, lampY + 0.02, 2);
    else slot(0.135, 0.29, lampY, 1);
    P.in('indicator').box(0.05, 0.08, 0.06, xf - 0.04, lampY, s * (nz + 0.004));
    lampsF.push([xf + 0.06, lampY, z]);
  }
  const gw = (nz - 0.45) * 2;
  if (gw > 0.2) {
    P.in('trim').box(0.02, 0.16, gw, xf + 0.004, lampY, 0);
    if (has('grille')) for (let k = 0; k < 5; k++) P.in('chrome').box(0.02, 0.009, gw - 0.04, xf + 0.016, lampY - 0.06 + k * 0.03, 0);
    else for (let k = 0; k < 9; k++) P.in('rim').box(0.012, 0.15, 0.006, xf + 0.014, lampY, -gw / 2 + ((k + 0.5) * gw) / 9);
    P.in('chrome').geo(new THREE.CylinderGeometry(0.034, 0.034, 0.02, 20).rotateZ(Math.PI / 2).translate(xf + 0.026, lampY, 0));
  }

  // ---- Tail ----
  const tailY = yb + 0.44;
  const tz = halfAt(xr) + 0.03;
  // Rear lamps by car style; every one has a dark housing, glowing elements and a clear cover.
  if (sil.lamps === 'slim') {
    // One bar across the car
    P.in('trim').box(0.03, 0.1, (tz - 0.05) * 2, xr - 0.004, tailY + 0.03, 0);
    P.in('taillight').box(0.02, 0.026, (tz - 0.08) * 2, xr - 0.018, tailY + 0.052, 0);
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) P.in('taillight').box(0.02, 0.028, 0.052, xr - 0.018, tailY + 0.012, s * (tz - 0.11 - k * 0.062));
  }
  for (const s of [-1, 1]) {
    const z = s * (tz - 0.24);
    if (sil.lamps === 'round' || sil.lamps === 'quad') {
      const n2 = sil.lamps === 'quad' ? 2 : 1;
      P.in('trim').box(0.03, 0.19, n2 === 2 ? 0.4 : 0.36, xr - 0.002, tailY, z);
      for (let k = 0; k < n2; k++) {
        const zz = z + s * (n2 === 2 ? 0.095 - k * 0.19 : 0.07);
        const rr2 = n2 === 2 ? 0.072 : 0.08;
        P.in('chrome').geo(new THREE.TorusGeometry(rr2 + 0.006, 0.01, 8, 24).rotateY(Math.PI / 2).translate(xr - 0.02, tailY, zz));
        P.in('taillight').geo(new THREE.TorusGeometry(rr2 * 0.68, rr2 * 0.2, 8, 24).rotateY(Math.PI / 2).translate(xr - 0.016, tailY, zz));
        P.in(k === 0 ? 'taillight' : 'indicator').geo(new THREE.SphereGeometry(rr2 * 0.3, 12, 8).scale(0.5, 1, 1).translate(xr - 0.02, tailY, zz));
      }
      if (n2 === 1) P.in('indicator').box(0.024, 0.11, 0.07, xr - 0.014, tailY, z - s * 0.11);
    } else if (sil.lamps === 'rect') {
      P.in('trim').box(0.03, 0.18, 0.42, xr - 0.004, tailY, z);
      for (let k = 0; k < 3; k++) P.in('taillight').box(0.022, 0.034, 0.25, xr - 0.018, tailY + (k - 1) * 0.048, z + s * 0.065);
      P.in('indicator').box(0.022, 0.13, 0.08, xr - 0.018, tailY, z - s * 0.125);
      P.in('lens').box(0.01, 0.15, 0.38, xr - 0.034, tailY, z);
    }
    lampsR.push([xr - 0.06, tailY, s * (tz - 0.19)]);
  }
  // Boot lid: a shut line across the tail and down its sides, a handle bar and the badge.
  const lidY = Math.min(deck(xr + 0.02) - 0.06, tailY + 0.16);
  P.in('trim').box(0.012, 0.01, (tz - 0.08) * 2, xr - 0.003, lidY, 0);
  P.in('chrome').box(0.018, 0.018, 0.3, xr - 0.012, tailY + 0.075, 0);
  P.in('trim').box(0.02, 0.13, 0.42, xr - 0.004, tailY - 0.02, 0); // plate recess
  P.in('rim').box(0.02, 0.09, 0.34, xr - 0.014, tailY - 0.02, 0);
  const exhaust: P3 = [xr - 0.1, yb + 0.055, tz - 0.34];
  for (const s of [-1, 1]) {
    const t2 = new THREE.CylinderGeometry(0.05, 0.05, 0.22, 18, 1, true).rotateZ(Math.PI / 2).translate(xr - 0.02, exhaust[1], s * exhaust[2]);
    P.in('chrome').geo(t2);
    P.in('chrome').geo(new THREE.TorusGeometry(0.05, 0.009, 8, 20).rotateY(Math.PI / 2).translate(xr - 0.13, exhaust[1], s * exhaust[2]));
    P.in('trim').discX(0.047, 0.12, xr - 0.03, exhaust[1], s * exhaust[2], 14);
  }
  P.in('secondary').geo(new THREE.TorusGeometry(0.05, 0.014, 5, 10).rotateY(Math.PI / 2).translate(xr - 0.07, yb + 0.05, -tz + 0.4)); // tow eye

  // Panel lines: front wing to door, rear quarter; fuel filler
  for (const s of [-1, 1]) {
    for (const x of [sil.cabinFront + 0.06, bX - 0.05]) {
      const lo = Math.max(archTop(carId, x) + 0.03, yb + m.sillM);
      if (Math.abs(Math.abs(x) - c.wheelX) < m.archR * 0.9) continue;
      const line: P3[] = [];
      for (let k = 0; k <= 10; k++) {
        const y = lo + ((yBelt - 0.03 - lo) * k) / 10;
        line.push([x, y, s * (sideZ(carId, x, y) + 0.003)]);
      }
      P.in('trim').loft([line.map(([a, b2, z2]): P3 => [a - 0.004, b2, z2]), line.map(([a, b2, z2]): P3 => [a + 0.004, b2, z2])], () => [0, 0, s]);
    }
  }
  const fx2 = -c.wheelX - 0.02;
  P.in('chrome').geo(new THREE.CylinderGeometry(0.048, 0.048, 0.012, 20).rotateX(Math.PI / 2).translate(fx2, Math.min(yBelt - 0.05, deck(fx2) - 0.05), sideZ(carId, fx2, yBelt - 0.05) + 0.002));

  // ---- Interior: seen through the glass (hidden in the in-car camera) ----
  const cab = new THREE.Group();
  cab.name = 'interior';
  const I = new Parts();
  const seatX = Math.max(sil.cabinRear + 0.42, sil.cabinFront - 0.95);
  const roofY = sil.roof - 0.02;
  for (const s of [-1, 1]) {
    // Bucket seat with side bolsters, then harness straps on it
    I.in('trim').box(0.12, 0.46, 0.4, seatX - 0.12, yBelt + 0.03, s * 0.31, 0.16);
    I.in('trim').geo(new THREE.CapsuleGeometry(0.075, 0.13, 4, 10).rotateX(Math.PI / 2).translate(seatX - 0.17, yBelt + 0.29, s * 0.31));
    for (const o of [-0.17, 0.17]) I.in('secondary').box(0.13, 0.3, 0.05, seatX - 0.07, yBelt + 0.02, s * 0.31 + o, 0.16);
  }
  // Dashboard, wheel and cage stay visible from the driver's seat.
  P.in('trim').box(0.34, 0.12, zBelt * 1.88, sil.cabinFront - 0.2, yBelt + 0.01, 0, -0.1); // dashboard
  for (const o of [-0.1, 0.02]) P.in('rim').discX(0.034, 0.008, sil.cabinFront - 0.372, yBelt + 0.045, -0.31 + o + 0.04, 18);
  for (const o of [-0.1, 0.02]) P.in('chrome').geo(new THREE.TorusGeometry(0.036, 0.006, 6, 18).rotateY(Math.PI / 2).translate(sil.cabinFront - 0.375, yBelt + 0.045, -0.31 + o + 0.04)); // dials
  P.in('trim').geo(new THREE.TorusGeometry(0.135, 0.016, 8, 24).rotateY(Math.PI / 2).rotateZ(-0.35).translate(sil.cabinFront - 0.42, yBelt - 0.03, -0.31)); // wheel
  const zc = zRoof - 0.05;
  const cageB = seatX - 0.3;
  for (const s of [-1, 1]) {
    P.in('rim').bar([cageB, yBelt - 0.04, s * (zBelt - 0.09)], [cageB, roofY - 0.03, s * zc], 0.036, 0.036);
    P.in('rim').bar([cageB, roofY - 0.03, s * zc], [rf - 0.05, roofY - 0.03, s * zc], 0.034, 0.034);
    P.in('rim').bar([rf - 0.05, roofY - 0.03, s * zc], [sil.cabinFront - 0.13, yBelt + 0.02, s * (zBelt - 0.08)], 0.034, 0.034);
    if (cageB - sil.cabinRear > 0.35) P.in('rim').bar([cageB, roofY - 0.05, s * zc], [sil.cabinRear + 0.16, yBelt, s * (zBelt - 0.16)], 0.032, 0.032);
  }
  P.in('rim').bar([cageB, roofY - 0.03, -zc], [cageB, roofY - 0.03, zc], 0.036, 0.036);
  P.in('rim').bar([cageB, yBelt, -(zBelt - 0.1)], [cageB, roofY - 0.05, zc], 0.03, 0.03);
  // Driver: suit, arms on the wheel, full-face helmet in the team colour
  const hx2 = seatX + 0.02;
  const hy2 = Math.min(yBelt + 0.33, roofY - 0.15);
  I.in('body').geo(new THREE.CapsuleGeometry(0.13, 0.16, 4, 12).scale(0.85, 1, 1.25).translate(hx2, yBelt + 0.02, -0.31));
  for (const o of [-0.17, 0.17]) I.in('body').bar([hx2 + 0.02, yBelt + 0.1, -0.31 + o], [sil.cabinFront - 0.44, yBelt + 0.02, -0.31 + o * 0.6], 0.07, 0.07);
  I.in('secondary').geo(new THREE.SphereGeometry(0.125, 20, 14).scale(1.1, 1.05, 0.95).translate(hx2 + 0.02, hy2, -0.31));
  I.in('trim').geo(new THREE.SphereGeometry(0.127, 18, 8, 0, Math.PI * 2, 1.15, 0.55).scale(1.1, 1.05, 0.96).rotateZ(-0.12).translate(hx2 + 0.026, hy2, -0.31));
  I.addTo(cab, mats);
  sprung.add(cab);

  // ---- Traits ----
  if (has('rack')) {
    for (const s of [-1, 1]) P.in('trim').bar([rr + 0.1, sil.roof + 0.1, s * (zRoof - 0.06)], [rf - 0.35, sil.roof + 0.1, s * (zRoof - 0.06)], 0.03, 0.03);
    for (let k = 0; k < 4; k++) P.in('trim').box(0.04, 0.03, zRoof * 2 - 0.1, rr + 0.18 + k * ((rf - rr - 0.65) / 3), sil.roof + 0.085, 0);
  }
  if (has('spare')) {
    const sx = has('bed') ? (sil.cabinRear + tailIn) / 2 : rr + 0.55;
    const sy = has('bed') ? yBelt - 0.04 : sil.roof + 0.16;
    P.in('tyre').geo(new THREE.CylinderGeometry(0.32, 0.32, 0.18, 14).translate(sx, sy, 0));
    P.in('rim').geo(new THREE.CylinderGeometry(0.17, 0.17, 0.19, 8).translate(sx, sy, 0));
  }
  if (has('bed')) {
    const x0 = tailIn;
    const x1 = sil.cabinRear;
    const floor = yBelt - 0.16;
    const zi = hw - m.shoulderM - 0.03;
    P.in('trim').quad([x0, floor, -zi], [x1, floor, -zi], [x1, floor, zi], [x0, floor, zi], [0, 1, 0]);
    for (const s of [-1, 1]) {
      P.in('trim').quad([x0, floor, s * zi], [x1, floor, s * zi], [x1, yBelt, s * zi], [x0, yBelt, s * zi], [0, 0, -s]);
      shell.box(x1 - x0, 0.03, 0.09, (x0 + x1) / 2, yBelt + 0.005, s * (zi + 0.01)); // rail
      P.in('trim').bar([x1 - 0.08, yBelt, s * (zi - 0.03)], [x1 - 0.08, sil.roof + 0.02, s * (zRoof - 0.02)], 0.055, 0.055); // roll hoop
      P.in('trim').bar([x1 - 0.1, sil.roof, s * (zRoof - 0.02)], [x0 + 0.35, yBelt, s * (zi - 0.03)], 0.05, 0.05);
    }
    P.in('trim').quad([x0, floor, -zi], [x0, floor, zi], [x0, yBelt, zi], [x0, yBelt, -zi], [1, 0, 0]);
    P.in('trim').quad([x1, floor, -zi], [x1, floor, zi], [x1, yBelt, zi], [x1, yBelt, -zi], [-1, 0, 0]);
    P.in('trim').box(0.055, 0.055, (zRoof - 0.02) * 2, x1 - 0.08, sil.roof + 0.03, 0);
    for (let k = 0; k < 4; k++) P.in('headlight').discX(0.075, 0.06, x1 - 0.03, sil.roof + 0.12, -0.36 + k * 0.24, 10);
  }
  if (has('louvres')) {
    // Engine cover slats over the rear window / tail deck
    const run = sil.cabinRear - tailIn;
    for (let k = 0; k < 5; k++) P.in('trim').box(0.09, 0.02, hw * 1.15, sil.cabinRear - run * ((k + 0.6) / 5.6), deck(sil.cabinRear - run * ((k + 0.6) / 5.6)) + 0.03, 0, 0.35);
  }
  if (has('vents')) {
    for (const s of [-1, 1]) {
      const vx = bX - 0.02;
      const free = -c.wheelX + m.archR + 0.12;
      if (vx > free) for (let k = 0; k < 3; k++) P.in('trim').box(0.035, 0.17, 0.02, Math.max(free, vx - 0.06) - k * 0.055, 0.02, s * (hw + 0.004), 0.25);
    }
  }
  if (has('snorkel')) {
    const z = hw - 0.08;
    P.in('trim').bar([sil.cabinFront + 0.12, yBelt - 0.02, z], [sil.cabinFront - 0.02, yBelt + 0.05, z + 0.02], 0.07, 0.06);
    P.in('trim').bar([sil.cabinFront - 0.02, yBelt + 0.05, z + 0.02], [rf + 0.02, sil.roof + 0.02, zRoof + 0.08], 0.06, 0.06);
    P.in('trim').box(0.12, 0.09, 0.09, rf + 0.04, sil.roof + 0.05, zRoof + 0.08);
  }
  if (has('roofScoop')) {
    P.in('secondary').geo(new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.3, 0.13, 0.2).translate(rf - 0.36, sil.roof + 0.03, 0));
    P.in('trim').geo(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.05, 0.095, 0.15).translate(rf - 0.09, sil.roof + 0.03, 0));
  }
  if (has('lightBar')) {
    const bw = zRoof * 1.7;
    const by = sil.roof + 0.11;
    const bx = rf - 0.06;
    P.in('trim').box(0.1, 0.1, bw, bx, by, 0);
    for (let k = 0; k < 6; k++) P.in('headlight').box(0.03, 0.064, bw / 6 - 0.03, bx + 0.05, by, (k - 2.5) * (bw / 6));
    for (const s of [-1, 1]) P.in('trim').bar([bx - 0.02, sil.roof, s * bw * 0.42], [bx, by, s * bw * 0.42], 0.04, 0.03);
  }
  if (has('diffuser')) {
    P.in('trim').quad([xr + 0.42, yb - 0.03, -tz * 0.8], [xr + 0.42, yb - 0.03, tz * 0.8], [xr - 0.13, yb + 0.07, tz * 0.8], [xr - 0.13, yb + 0.07, -tz * 0.8], [0, -1, 0]);
    P.in('trim').quad([xr + 0.42, yb - 0.02, -tz * 0.8], [xr + 0.42, yb - 0.02, tz * 0.8], [xr - 0.13, yb + 0.08, tz * 0.8], [xr - 0.13, yb + 0.08, -tz * 0.8], [0, 1, 0]);
    for (let k = -2; k <= 2; k++) P.in(k % 2 === 0 ? 'secondary' : 'trim').box(0.46, 0.13, 0.022, xr + 0.08, yb - 0.02, k * tz * 0.36, -0.1);
  }
  if (has('aero')) {
    // Deep lip with end plates and small canards
    P.in('secondary').box(0.34, 0.028, nz * 2 + 0.12, xf - 0.01, yb - 0.012, 0);
    for (const s of [-1, 1]) {
      P.in('trim').box(0.3, 0.13, 0.022, xf - 0.02, yb + 0.05, s * (nz + 0.055));
      for (const y of [0.17, 0.27]) P.in('secondary').box(0.2, 0.016, 0.1, xf - 0.16, yb + y, s * (nz + 0.06), 0.28);
    }
  }
  if (has('splitter')) P.in('trim').box(0.26, 0.025, nz * 2 + 0.06, xf - 0.03, yb - 0.005, 0);
  // Rear wing: part of the body group so it never detaches.
  if (sil.wing === 1) {
    if (sil.rearRun < 0.45 && sil.cabinRear < -1) shell.box(0.22, 0.03, zRoof * 2, rr - 0.06, sil.roof + 0.04, 0, 0.1); // hatch lip
    else P.in('secondary').box(0.16, 0.035, hw * 1.7, xr + 0.12, deck(tailIn) + 0.045, 0, -0.3);
  } else if (sil.wing >= 2) {
    const wx = xr + 0.16;
    const wy = Math.max(deck(tailIn) + 0.36, sil.roof - 0.12);
    P.in('secondary').geo(new THREE.CylinderGeometry(0.19, 0.19, hw * 1.92, 20).rotateX(Math.PI / 2).scale(1, 0.13, 1).rotateZ(-0.14).translate(wx, wy, 0));
    P.in('secondary').box(0.1, 0.03, hw * 1.92, wx - 0.19, wy + 0.055, 0, -0.5);
    if (sil.wing === 3) P.in('body').geo(new THREE.CylinderGeometry(0.15, 0.15, hw * 1.92, 20).rotateX(Math.PI / 2).scale(1, 0.13, 1).rotateZ(-0.22).translate(wx - 0.03, wy + 0.2, 0));
    for (const s of [-1, 1]) {
      P.in('trim').box(0.44, sil.wing === 3 ? 0.42 : 0.2, 0.025, wx - 0.02, wy + (sil.wing === 3 ? 0.09 : 0), s * hw * 0.97);
      P.in('trim').bar([wx + 0.12, deck(tailIn) - 0.02, s * hw * 0.55], [wx, wy, s * hw * 0.55], 0.12, 0.035);
    }
  }
  P.addTo(body, mats);

  // ---- Secondary colour: roof band + thin side stripe (follows the arches) ----
  const secondary = new THREE.Group();
  secondary.name = 'secondary';
  const sec = new Soup();
  sec.box(Math.max(0.2, (rf - rr) * 0.28), 0.012, zRoof * 1.1, roofX, sil.roof + 0.058, 0);
  const stripeY = yb + m.sillM + 0.07;
  sidePanel(sec, carId, xr + 0.3, xf - 0.42, stripeY - 0.035, stripeY + 0.035, 0.004);
  secondary.add(mesh(sec.build(), mats.secondary, undefined, false));
  sprung.add(secondary);

  // ---- Hood: pivot at the windscreen edge, panel follows the hood line ----
  const at = (o: THREE.Object3D, p: V3): void => {
    o.position.set(p.x, p.y, p.z);
  };
  const hood = new THREE.Group();
  hood.name = 'hood';
  at(hood, lay.parts.hood.pivot);
  const hl = lay.hoodLen;
  const dy = deck(noseIn) - yBelt;
  const H = new Parts();
  const zr = hw - m.shoulderM - 0.008; // half width
  const lift = 0.018;
  const hy = (x: number, z = 0): number => (dy * x) / hl + lift + crown(z, zr);
  // Curved skin with a raised centre panel, rounded front corners, thin edge.
  const hoodRow = (x: number, drop = 0): P3[] => {
    const e = Math.max(0, (x - (hl - 0.1)) / 0.1);
    const half = zr - 0.05 * (1 - Math.sqrt(Math.max(0, 1 - e * e)));
    return [-1, -0.8, -0.56, -0.5, -0.25, 0, 0.25, 0.5, 0.56, 0.8, 1].map((f): P3 => [x, hy(x, f * half) + (Math.abs(f) <= 0.5 ? 0.014 * Math.min(1, x / 0.12) : 0) - drop, f * half]);
  };
  const hxs = [0.015, 0.06, 0.13, hl * 0.35, hl * 0.65, hl - 0.1, hl - 0.06, hl - 0.03, hl - 0.01, hl];
  const skin = hxs.map((x) => hoodRow(x));
  const under = hxs.map((x) => hoodRow(x, 0.028));
  H.in('body').loft(skin, () => [0, 1, 0]).loft(under, () => [0, -1, 0]);
  H.in('body').loft([skin[skin.length - 1] ?? [], under[under.length - 1] ?? []], () => [1, 0, 0]).loft([skin[0] ?? [], under[0] ?? []], () => [-1, 0, 0]);
  for (const s of [-1, 1]) {
    const e = s < 0 ? 0 : 10;
    H.in('body').loft([skin.map((q) => q[e] ?? [0, 0, 0]), under.map((q) => q[e] ?? [0, 0, 0])], () => [0, 0, s]);
    H.in('rim').geo(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 10).translate(hl - 0.1, hy(hl - 0.1, zr * 0.72) + 0.008, s * zr * 0.72)); // hood pins
  }
  if (sil.scoop) {
    // Rounded air scoop, open at the front
    const sx = hl * 0.42;
    H.in('body').geo(new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.24, 0.085, 0.23).translate(sx, hy(sx) + 0.006, 0));
    H.in('trim').geo(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.05, 0.055, 0.17).translate(sx + 0.2, hy(sx + 0.2) + 0.004, 0));
  }
  if (has('ducts')) {
    // Two outlets: dark openings behind raised lips
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const x = hl * (0.32 + k * 0.13);
        H.in('trim').box(0.075, 0.012, zr * 0.52, x, hy(x) + 0.018, s * zr * 0.46);
        H.in('body').box(0.06, 0.014, zr * 0.56, x + 0.05, hy(x + 0.05) + 0.034, s * zr * 0.46, 0.32);
      }
    }
  }
  if (sil.lightPod > 0) {
    const n = sil.lightPod;
    const px = hl - 0.02;
    const r = n === 2 ? 0.115 : 0.09;
    const gap = n === 2 ? hw * 0.62 : hw * 0.42;
    H.in('trim').box(0.03, 0.03, gap * (n - 1), px - 0.04, hy(px) + 0.04, 0);
    for (let k = 0; k < n; k++) {
      const z = (k - (n - 1) / 2) * gap;
      const y = hy(px) + r + 0.03;
      H.in('trim').geo(new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 1).rotateZ(Math.PI / 2).translate(px + 0.02, y, z));
      H.in('chrome').geo(new THREE.TorusGeometry(r - 0.004, 0.009, 8, 26).rotateY(Math.PI / 2).translate(px + 0.022, y, z));
      H.in('chrome').discX(r - 0.012, 0.01, px + 0.016, y, z, 20);
      H.in('headlight').discX(r * 0.62, 0.012, px + 0.02, y, z, 18);
      for (const o of [-0.42, 0, 0.42]) H.in('trim').box(0.004, r * 1.75 * Math.sqrt(1 - o * o), 0.004, px + 0.028, y, z + o * r);
      H.in('lens').discX(r - 0.012, 0.008, px + 0.036, y, z, 20);
    }
  }
  H.addTo(hood, mats);
  sprung.add(hood);

  // ---- Doors: pivot at the front edge, panel extends backward, cut around the rear arch ----
  const dl = lay.doorLen;
  const y0 = yb + 0.12;
  const dTop = yBelt - m.shoulderM * 0.62;
  const doorRows = (x0: number, x1: number, lo: number, hi: number, gapY: number, off: number, side: number, ox: number, oy: number, oz: number): P3[][] =>
    columns(carId, x0, x1).map((x) => {
      const y1 = Math.min(hi, Math.max(lo, archTop(carId, x) + gapY));
      const rows = [0, 0.12, 0.25, 0.5, 0.75, 0.86, 0.94, 1].map((f) => y1 + (hi - y1) * f);
      rows.push(...[m.ridgeY - m.ridgeW, m.ridgeY - 0.012, m.ridgeY + 0.012, m.ridgeY + m.ridgeW].map((y) => Math.min(hi, Math.max(y1, y))));
      return rows.sort((p, q) => p - q).map((y): P3 => {
        return [x - ox, y - oy, side * (sideZ(carId, x, y) + off) - oz];
      });
    });
  for (const [name, side] of [['doorL', -1], ['doorR', 1]] as const) {
    const door = new THREE.Group();
    door.name = name;
    const pivot = lay.parts[name].pivot;
    at(door, pivot);
    const D = new Parts();
    const skinD = doorRows(pivot.x - dl, pivot.x, y0, dTop, 0.02, 0.019, side, pivot.x, y0, pivot.z);
    D.in('body').loft(skinD, () => [0, 0, side]).loft(skinD, () => [0, 0, -side]);
    D.in('trim').geo(new THREE.CapsuleGeometry(0.014, 0.12, 4, 8).rotateZ(Math.PI / 2).translate(-dl * 0.84, dTop - y0 - 0.075, side * 0.028));
    D.addTo(door, mats);
    sprung.add(door);
    // Shut line: a dark, slightly larger panel on the body behind the door.
    const gap = new Soup().loft(doorRows(pivot.x - dl - 0.014, pivot.x + 0.014, y0 - 0.014, dTop + 0.008, 0, 0.005, side, 0, 0, 0), () => [0, 0, side]);
    body.add(mesh(gap.build(), mats.trim, undefined, false));
  }

  // ---- Bumpers ----
  for (const [name, dir, half] of [['bumperF', 1, nz], ['bumperR', -1, tz]] as const) {
    const g = new THREE.Group();
    g.name = name;
    at(g, lay.parts[name].pivot);
    const B = new Parts();
    const t = B.in('trim');
    // Rounded beam that follows the nose and wraps round the corners
    const pathPts: Array<readonly [number, number]> = [];
    for (let k = 0; k <= 16; k++) {
      const f = (k / 16) * 2 - 1;
      const e = Math.max(0, (Math.abs(f) - 0.7) / 0.3);
      pathPts.push([dir * (0.07 + 0.025 * (1 - f * f) - 0.2 * e * e * e), f * (half + 0.02 + 0.03 * e)]);
    }
    const beam = pathPts.map(([bx, bz]): P3[] => {
      const row: P3[] = [];
      for (let k = 0; k <= 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const c1 = Math.cos(a);
        const s1 = Math.sin(a);
        row.push([bx + Math.sign(c1) * Math.abs(c1) ** 0.6 * 0.062, Math.sign(s1) * Math.abs(s1) ** 0.6 * 0.072, bz]);
      }
      return row;
    });
    for (let i = 0; i + 1 < beam.length; i++) {
      const c0: P3 = [pathPts[i]?.[0] ?? 0, 0, pathPts[i]?.[1] ?? 0];
      t.loft([beam[i] ?? [], beam[i + 1] ?? []], (p) => [p[0] - c0[0], p[1], 0]);
    }
    for (const s of [-1, 1]) B.in('rim').geo(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 10).rotateZ(Math.PI / 2).translate(dir * 0.152, 0, s * half * 0.45));
    if (name === 'bumperF') {
      B.in('body').geo(new THREE.CylinderGeometry(0.085, 0.085, half * 1.66, 16).rotateX(Math.PI / 2).scale(0.75, 1, 1).translate(0.0, -0.105, 0)); // lower valance
      if (has('bullbar')) {
        for (const s of [-1, 1]) t.bar([0.14, -0.05, s * 0.36], [0.12, 0.3, s * 0.32], 0.05, 0.05);
        t.box(0.05, 0.05, 0.72, 0.125, 0.29, 0);
        t.box(0.04, 0.04, 0.72, 0.135, 0.14, 0);
      } else for (const s of [-1, 1]) B.in('headlight').geo(new THREE.CapsuleGeometry(0.026, 0.09, 4, 10).rotateX(Math.PI / 2).scale(0.5, 1, 1).translate(0.142, 0, s * half * 0.68));
    }
    B.addTo(g, mats);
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
    node.position.set(w.pos.x, m.archY, w.pos.z + side * wheelOut);
    node.add(mesh(buildTyre(w.radius, m.wheelWidth), mats.tyre));
    node.add(placeRim(buildRim(rimId, mats.rim, w.radius, rimScale), side));
    root.add(node);
    const coil = new Soup().geo(new THREE.TubeGeometry(new Helix(0.062, 5), 40, 0.013, 4));
    coil.geo(new THREE.CylinderGeometry(0.026, 0.026, 1, 6).translate(0, 0.5, 0));
    const spring = mesh(coil.build(), mats.spring, undefined, false);
    spring.position.set(w.pos.x, m.archY, side * (Math.abs(w.pos.z) - m.springInM));
    spring.scale.y = m.springTopY - m.archY;
    root.add(spring);
    springs.push(spring);
    const reach = Math.abs(w.pos.z) - m.armInZ;
    const arm = mesh(new Soup().bar([-0.12, 0, 0], [0, 0, side * reach], 0.035, 0.05).bar([0.12, 0, 0], [0, 0, side * reach], 0.035, 0.05).build(), mats.trim, undefined, false);
    arm.position.set(w.pos.x, m.archY - 0.06, side * m.armInZ);
    const disc = new Soup();
    disc.geo(new THREE.CylinderGeometry(w.radius * 0.5, w.radius * 0.5, 0.022, 28).rotateX(Math.PI / 2).translate(0, 0.06, side * (reach + m.wheelWidth * 0.12)));
    arm.add(mesh(disc.build(), mats.chrome, 'disc', false));
    const cal = mesh(new Soup().box(0.11, 0.17, 0.075, -w.radius * 0.42, 0.09, side * (reach + m.wheelWidth * 0.12)).build(), mats.caliper, 'caliper', false);
    arm.add(cal);
    root.add(arm);
    arms.push(arm);
  });

  const eye = new THREE.Object3D();
  eye.name = 'seat_eye';
  eye.position.set(sil.cabinFront + m.seatEye.x - sil.wsRun * 0.55, Math.min(m.seatEye.y, sil.roof - 0.17), m.seatEye.z);
  sprung.add(eye);

  const geometries: THREE.BufferGeometry[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh && o.geometry instanceof THREE.BufferGeometry) geometries.push(o.geometry);
  });
  const nodes = assertCarNodes(root, carId);
  return { root, sprung, springs, arms, lamps: { front: lampsF, rear: lampsR }, exhaust, nodes, materials: mats, geometries };
}

/** Strip on both car sides between two heights, cut around the wheel openings. */
function sidePanel(s: Soup, carId: CarId, x0: number, x1: number, lo: number, hi: number, off: number): void {
  const xs = columns(carId, x0, x1);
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
