// Procedural low-poly car models: two-tone, flat shaded, 80s rally silhouettes. The body is lofted
// from cross-sections with real wheel openings; everything but the wheels hangs in `sprung`. Node names match the glTF contract exactly so a Blender model
// can replace these later without code changes. Nose points +X.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { CarId } from '../types';
import { getCarDef } from './carDefs';
import { Soup, archTop, columns, deckY, type P3 } from './bodyShape';
import { SIL, carLayout, type Trait, type V3 } from './layout';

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
  body: THREE.MeshStandardMaterial;
  secondary: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  tyre: THREE.MeshStandardMaterial;
  rim: THREE.MeshStandardMaterial;
  headlight: THREE.MeshStandardMaterial;
  taillight: THREE.MeshStandardMaterial;
  indicator: THREE.MeshStandardMaterial;
  spring: THREE.MeshStandardMaterial;
}

let carEnv: THREE.Texture | null = null;

/** Reflection map for paint, glass and rims (made once by the renderer; null in headless tests). */
export function setCarEnvironment(t: THREE.Texture | null): void {
  carEnv = t;
}

export function createCarMaterials(): CarMaterials {
  const m = CONFIG.carModel;
  const std = (color: number, opts: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial =>
    new THREE.MeshStandardMaterial({ envMap: carEnv, envMapIntensity: m.envIntensity, color, flatShading: true, roughness: 0.6, metalness: 0.1, ...opts });
  return {
    body: std(0xffffff, { roughness: 0.3 }),
    secondary: std(0xffffff, { roughness: 0.3 }),
    glass: std(m.glassColor, { roughness: 0.06, metalness: 0.9, envMapIntensity: m.glassEnv }),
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
  const n = 16;
  const ri = r * 0.64;
  const ring = (k: number, rad: number, z: number): P3 => {
    const a = (k / n) * Math.PI * 2;
    return [Math.cos(a) * rad, Math.sin(a) * rad, z];
  };
  const hw = w / 2;
  const prof: Array<readonly [number, number]> = [[ri, hw * 0.82], [r * 0.9, hw], [r * 0.985, hw * 0.72]];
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
  const r = radius * 0.66 * scale;
  const s = new Soup();
  const seg = 16;
  // Outer lip, dish and hub; spokes in front of a recessed face.
  for (let k = 0; k < seg; k++) {
    const p = (i: number, rad: number, z: number): P3 => [Math.cos((i / seg) * Math.PI * 2) * rad, Math.sin((i / seg) * Math.PI * 2) * rad, z];
    const m = p(k + 0.5, 1, 0);
    s.quad(p(k, r, 0), p(k + 1, r, 0), p(k + 1, r * 0.9, 0.012), p(k, r * 0.9, 0.012), [0, 0, 1]);
    s.quad(p(k, r * 0.9, 0.012), p(k + 1, r * 0.9, 0.012), p(k + 1, r * 0.84, -0.055), p(k, r * 0.84, -0.055), [-m[0], -m[1], 0.4]);
  }
  const spokes = rimId === 'rim-star' ? 5 : rimId === 'rim-mesh' ? 10 : rimId === 'rim-dish' ? 0 : rimId === 'rim-twin' ? 8 : rimId === 'rim-fan' ? 12 : 6;
  if (spokes === 0) s.discZ(r * 0.86, r * 0.55, 0.03, -0.015, 16);
  for (let i = 0; i < spokes; i++) {
    const twin = rimId === 'rim-twin';
    const fan = rimId === 'rim-fan';
    const w = fan ? r * 0.28 : twin ? r * 0.1 : rimId === 'rim-mesh' ? r * 0.1 : r * 0.24;
    const g = new THREE.BoxGeometry(w, r * 0.74, fan ? 0.012 : 0.035);
    if (fan) g.rotateY(0.6);
    g.translate(0, r * 0.5, -0.02);
    s.geo(g.rotateZ((i / spokes) * Math.PI * 2 + (twin && i % 2 === 1 ? -0.45 : 0)));
  }
  s.discZ(r * 0.24, r * 0.2, 0.05, -0.008, 8);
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

export function buildCarModel(carId: CarId, rimId: string, rimScale: number): BuiltCar {
  const def = getCarDef(carId);
  const c = def.cfg;
  const m = CONFIG.carModel;
  const sil = SIL[carId];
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
  const halfAt = (x: number): number => {
    if (x > noseIn) return hw * (1 - (1 - m.noseTaper) * ((x - noseIn) / m.noseLen));
    if (x < tailIn) return hw * (1 - (1 - m.tailTaper) * ((tailIn - x) / m.tailLen));
    return hw;
  };
  type Col = { x: number; pts: Array<readonly [number, number]> }; // (y, z) from the sill up
  const cols: Col[] = columns(carId, xr, xf, [noseIn, tailIn, sil.cabinFront, sil.cabinRear]).map((x) => {
    const z = halfAt(x);
    const top = deck(x);
    const arch = archTop(carId, x);
    const lift = x > noseIn || x < tailIn ? 0.05 : 0; // approach angle
    const low = Math.max(yb + lift, arch);
    const shoulder = Math.max(low, top - m.shoulderM);
    const sill = Math.max(low, yb + m.sillM);
    return { x, pts: [[low, arch > yb + lift ? z : z - 0.035], [sill, z], [shoulder, z], [top, Math.min(z, z - m.shoulderM)]] };
  });
  const shell = P.in('body');
  const at3 = (col: Col, k: number, s: number): P3 => [col.x, col.pts[k]?.[0] ?? 0, s * (col.pts[k]?.[1] ?? 0)];
  for (let i = 0; i + 1 < cols.length; i++) {
    const a = cols[i];
    const b = cols[i + 1];
    if (!a || !b) continue;
    for (const s of [-1, 1]) {
      shell.quad(at3(a, 0, s), at3(b, 0, s), at3(b, 1, s), at3(a, 1, s), [0, -0.2, s]);
      shell.quad(at3(a, 1, s), at3(b, 1, s), at3(b, 2, s), at3(a, 2, s), [0, 0, s]);
      shell.quad(at3(a, 2, s), at3(b, 2, s), at3(b, 3, s), at3(a, 3, s), [0, 0.6, s]);
    }
    // Top: body colour, except the engine bay under the hood and the pickup's bed.
    const mid = (a.x + b.x) / 2;
    const bay = mid > sil.cabinFront && mid < noseIn;
    const bed = has('bed') && mid < sil.cabinRear && mid > tailIn;
    if (bed) continue;
    (bay ? P.in('trim') : shell).quad(at3(a, 3, -1), at3(b, 3, -1), at3(b, 3, 1), at3(a, 3, 1), [0, 1, 0]);
  }
  for (const [col, dir] of [[cols[0], -1], [cols[cols.length - 1], 1]] as const) {
    if (!col) continue;
    for (let k = 0; k < 3; k++) shell.quad(at3(col, k, -1), at3(col, k, 1), at3(col, k + 1, 1), at3(col, k + 1, -1), [dir, 0, 0]);
  }
  // Underbody tub: closes the view through the wheel openings.
  const tubZ = c.track - m.wheelWidth / 2 - 0.09;
  P.in('trim').box(xf - xr - 0.16, yBelt - yb - 0.16 - sil.noseDrop, tubZ * 2, 0, (yb + yBelt - 0.16 - sil.noseDrop) / 2, 0);
  P.in('trim').box(xf - xr - 0.2, 0.03, hw * 2 - 0.1, 0, yb + 0.05, 0);

  // ---- Wheel arches: dark tunnel + body-colour flare ----
  const zOut = c.track + m.wheelWidth / 2 + (sil.flares === 'box' ? 0.02 : 0);
  const a0 = Math.asin((yb + 0.02 - m.archY) / m.archR);
  for (const w of def.wheels) {
    const s = Math.sign(w.pos.z) || 1;
    const n = m.archSegs + 4;
    const pt = (r: number, k: number, z: number): P3 => {
      const a = a0 + ((Math.PI - 2 * a0) * k) / n;
      const x = w.pos.x + Math.cos(a) * r;
      const y = Math.max(yb, m.archY + Math.sin(a) * r);
      return [Math.max(xr, Math.min(xf, x)), Math.min(y, deck(x) + (sil.flares === 'box' ? 0.02 : 0)), s * z];
    };
    const lip = m.archR + (sil.flares === 'box' ? 0.075 : 0.03);
    const foot = m.archR + (sil.flares === 'box' ? 0.1 : 0.13);
    for (let k = 0; k < n; k++) {
      const p = pt(1, k + 0.5, 0);
      const up: P3 = [p[0] - w.pos.x, p[1] - m.archY, 0];
      P.in('trim').quad(pt(m.archR, k, tubZ), pt(m.archR, k + 1, tubZ), pt(m.archR, k + 1, zOut), pt(m.archR, k, zOut), [-up[0], -up[1], 0]);
      shell.quad(pt(m.archR, k, zOut), pt(m.archR, k + 1, zOut), pt(lip, k + 1, zOut), pt(lip, k, zOut), [0, 0, s]);
      shell.quad(pt(lip, k, zOut), pt(lip, k + 1, zOut), pt(foot, k + 1, hw - 0.01), pt(foot, k, hw - 0.01), [up[0], up[1], s * 0.4]);
    }
    // Mud flap behind each wheel
    const front = w.pos.x > 0;
    P.in(front ? 'trim' : 'secondary').box(0.02, 0.24, m.wheelWidth, w.pos.x - m.archR - 0.03, yb - 0.02, s * (c.track - 0.01), 0.12);
  }
  for (const s of [-1, 1]) P.in('trim').box((c.wheelX - m.archR) * 2 - 0.02, 0.07, 0.07, 0, yb + 0.03, s * (hw - 0.01)); // side skirts

  // ---- Cabin: glass block, body-colour pillars, roof ----
  const zBelt = hw - 0.075;
  const zRoof = hw - 0.2;
  const rf = sil.cabinFront - sil.wsRun;
  const rr = sil.cabinRear + sil.rearRun;
  const glassS = new Soup().frustum(yBelt - 0.02, sil.cabinRear, sil.cabinFront, zBelt, sil.roof, rr, rf, zRoof);
  const glass = mesh(glassS.build(), mats.glass, 'glass');
  sprung.add(glass);
  const lay = carLayout(carId);
  const bX = sil.cabinFront - 0.05 - lay.doorLen;
  const onSide = (x: number, t: number, s: number): P3 => [x, yBelt - 0.02 + (sil.roof - yBelt + 0.02) * t, s * (zBelt + (zRoof - zBelt) * t)];
  for (const s of [-1, 1]) {
    shell.bar(onSide(sil.cabinFront - 0.01, 0, s), onSide(rf, 1, s), 0.055, 0.07); // A
    shell.bar(onSide(sil.cabinRear + 0.03, 0, s), onSide(rr + 0.02, 1, s), sil.rearRun > 0.3 ? 0.2 : 0.12, 0.06); // C / D
    if (bX > sil.cabinRear + 0.25) shell.bar(onSide(bX, 0, s), onSide(Math.max(bX, rr) + 0.03, 1, s), 0.1, 0.045); // B
    shell.bar(onSide(rr, 1, s), onSide(rf, 1, s), 0.05, 0.07); // roof rail
    P.in('trim').bar([sil.cabinRear, yBelt + 0.005, s * zBelt], [sil.cabinFront, yBelt + 0.005, s * zBelt], 0.03, 0.05); // window seal
    // Mirrors: stalk + body-colour housing
    P.in('trim').bar([sil.cabinFront - 0.2, yBelt + 0.06, s * (hw - 0.09)], [sil.cabinFront - 0.18, yBelt + 0.1, s * (hw + 0.05)], 0.025, 0.03);
    shell.box(0.09, 0.1, 0.17, sil.cabinFront - 0.17, yBelt + 0.13, s * (hw + 0.1));
  }
  shell.quad([sil.cabinFront, yBelt, -zBelt], [sil.cabinFront, yBelt, zBelt], [sil.cabinFront - 0.05, yBelt + 0.045, zBelt], [sil.cabinFront - 0.05, yBelt + 0.045, -zBelt], [1, 1, 0]); // cowl
  shell.frustum(sil.roof - 0.01, rr - 0.03, rf + 0.03, zRoof + 0.03, sil.roof + 0.045, rr + 0.03, rf - 0.06, zRoof - 0.04);
  const roofX = (rf + rr) / 2;
  P.in('trim').box(0.2, 0.05, 0.26, rf - 0.24, sil.roof + 0.06, 0, -0.12); // roof vent
  P.in('trim').bar([rr + 0.14, sil.roof + 0.04, zRoof - 0.12], [rr + 0.02, sil.roof + 0.42, zRoof - 0.12], 0.012, 0.012); // aerial
  for (const s of [-1, 1]) P.in('trim').bar([sil.cabinFront - 0.03, yBelt + 0.05, s * 0.05], [sil.cabinFront - 0.2, yBelt + 0.2, s * 0.05 + 0.32], 0.015, 0.02); // wipers

  // ---- Nose: lamps, grille ----
  const lampsF: P3[] = [];
  const lampsR: P3[] = [];
  const noseTop = deck(xf);
  const lampY = Math.min(noseTop - 0.115, yb + 0.42);
  const nz = hw * m.noseTaper;
  for (const s of [-1, 1]) {
    const z = s * (nz - 0.21);
    const L = P.in('headlight');
    if (sil.lamps === 'round') {
      P.in('trim').discX(0.115, 0.04, xf + 0.01, lampY, z, 12);
      L.discX(0.095, 0.05, xf + 0.02, lampY, z, 12);
    } else if (sil.lamps === 'quad') {
      P.in('trim').box(0.03, 0.17, 0.36, xf + 0.005, lampY, z);
      for (const o of [-0.085, 0.085]) L.discX(0.07, 0.05, xf + 0.015, lampY, z + o, 10);
    } else if (sil.lamps === 'slim') {
      P.in('trim').box(0.03, 0.1, 0.42, xf + 0.005, lampY + 0.02, z);
      L.box(0.04, 0.06, 0.36, xf + 0.012, lampY + 0.02, z);
    } else {
      P.in('trim').box(0.03, 0.18, 0.34, xf + 0.005, lampY, z);
      L.box(0.04, 0.13, 0.28, xf + 0.012, lampY, z);
    }
    P.in('indicator').box(0.05, 0.08, 0.06, xf - 0.04, lampY, s * (nz + 0.004));
    lampsF.push([xf + 0.06, lampY, z]);
  }
  const gw = (nz - 0.45) * 2;
  if (gw > 0.2) {
    P.in('trim').box(0.02, 0.16, gw, xf + 0.004, lampY, 0);
    if (has('grille')) for (let k = 0; k < 4; k++) P.in('rim').box(0.02, 0.012, gw - 0.04, xf + 0.016, lampY - 0.055 + k * 0.037, 0);
  }

  // ---- Tail ----
  const tailY = yb + 0.44;
  const tz = hw * m.tailTaper;
  for (const s of [-1, 1]) {
    P.in('trim').box(0.03, 0.17, 0.42, xr - 0.004, tailY, s * (tz - 0.26));
    P.in('taillight').box(0.04, 0.12, 0.24, xr - 0.012, tailY, s * (tz - 0.19));
    P.in('indicator').box(0.04, 0.12, 0.09, xr - 0.012, tailY, s * (tz - 0.38));
    lampsR.push([xr - 0.06, tailY, s * (tz - 0.19)]);
  }
  P.in('trim').box(0.02, 0.13, 0.42, xr - 0.004, tailY - 0.02, 0); // plate recess
  P.in('rim').box(0.02, 0.09, 0.34, xr - 0.014, tailY - 0.02, 0);
  const exhaust: P3 = [xr - 0.1, yb + 0.03, tz - 0.34];
  P.in('rim').discX(0.045, 0.2, xr - 0.02, exhaust[1], exhaust[2], 8);
  P.in('secondary').geo(new THREE.TorusGeometry(0.05, 0.014, 5, 10).rotateY(Math.PI / 2).translate(xr - 0.07, yb + 0.05, -tz + 0.4)); // tow eye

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
  if (has('splitter')) P.in('trim').box(0.26, 0.025, nz * 2 + 0.06, xf - 0.03, yb - 0.005, 0);
  // Rear wing: part of the body group so it never detaches.
  if (sil.wing === 1) {
    if (sil.rearRun < 0.45 && sil.cabinRear < -1) shell.box(0.22, 0.03, zRoof * 2, rr - 0.06, sil.roof + 0.04, 0, 0.1); // hatch lip
    else P.in('secondary').box(0.16, 0.035, hw * 1.7, xr + 0.12, deck(tailIn) + 0.045, 0, -0.3);
  } else if (sil.wing === 2) {
    const wx = xr + 0.16;
    const wy = Math.max(deck(tailIn) + 0.36, sil.roof - 0.12);
    P.in('secondary').box(0.36, 0.035, hw * 1.92, wx, wy, 0, -0.14);
    P.in('secondary').box(0.1, 0.03, hw * 1.92, wx - 0.19, wy + 0.055, 0, -0.5);
    for (const s of [-1, 1]) {
      P.in('trim').box(0.44, 0.2, 0.025, wx - 0.02, wy, s * hw * 0.97);
      P.in('trim').bar([wx + 0.12, deck(tailIn) - 0.02, s * hw * 0.55], [wx, wy, s * hw * 0.55], 0.12, 0.035);
    }
  }
  P.addTo(body, mats);

  // ---- Secondary colour: roof band + thin side stripe (follows the arches) ----
  const secondary = new THREE.Group();
  secondary.name = 'secondary';
  const sec = new Soup();
  sec.box(Math.max(0.2, (rf - rr) * 0.3), 0.012, zRoof * 1.6, roofX, sil.roof + 0.046, 0);
  const stripeY = yb + m.sillM + 0.07;
  sidePanel(sec, carId, xr + 0.3, xf - 0.42, () => stripeY - 0.035, () => stripeY + 0.035, hw + 0.004);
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
  const zr = hw - m.shoulderM - 0.012; // rear and front half widths
  const lift = 0.018;
  const hy = (x: number): number => (dy * x) / hl + lift;
  H.in('body')
    .quad([0.015, hy(0.015), -zr], [hl, hy(hl), -zr], [hl, hy(hl), zr], [0.015, hy(0.015), zr], [0, 1, 0])
    .quad([0.015, hy(0.015) - 0.03, -zr], [hl, hy(hl) - 0.03, -zr], [hl, hy(hl) - 0.03, zr], [0.015, hy(0.015) - 0.03, zr], [0, -1, 0])
    .quad([hl, hy(hl) - 0.03, -zr], [hl, hy(hl) - 0.03, zr], [hl, hy(hl), zr], [hl, hy(hl), -zr], [1, 0, 0])
    .quad([0.015, hy(0.015) - 0.03, -zr], [0.015, hy(0.015) - 0.03, zr], [0.015, hy(0.015), zr], [0.015, hy(0.015), -zr], [-1, 0, 0]);
  for (const s of [-1, 1]) {
    H.in('body').quad([0.015, hy(0.015) - 0.03, s * zr], [hl, hy(hl) - 0.03, s * zr], [hl, hy(hl), s * zr], [0.015, hy(0.015), s * zr], [0, 0, s]);
    H.in('body').bar([0.05, hy(0.05), s * zr * 0.62], [hl - 0.05, hy(hl - 0.05), s * zr * 0.5], 0.03, 0.05); // pressed ridges
    H.in('rim').box(0.05, 0.02, 0.05, hl - 0.09, hy(hl - 0.09) + 0.008, s * zr * 0.75); // hood pins
  }
  if (sil.scoop) {
    H.in('body').box(0.34, 0.07, 0.42, hl * 0.42, hy(hl * 0.42) + 0.035, 0, dy / hl);
    H.in('trim').box(0.02, 0.05, 0.36, hl * 0.42 + 0.172, hy(hl * 0.42 + 0.17) + 0.035, 0);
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
      H.in('trim').discX(r, 0.09, px - 0.02, y, z, 12);
      H.in('headlight').discX(r - 0.018, 0.02, px + 0.032, y, z, 12);
    }
  }
  H.addTo(hood, mats);
  sprung.add(hood);

  // ---- Doors: pivot at the front edge, panel extends backward, cut around the rear arch ----
  const dl = lay.doorLen;
  const y0 = yb + 0.12;
  const dTop = yBelt - m.shoulderM - 0.005;
  for (const [name, side] of [['doorL', -1], ['doorR', 1]] as const) {
    const door = new THREE.Group();
    door.name = name;
    const pivot = lay.parts[name].pivot;
    at(door, pivot);
    const local = (x: number): number => x - pivot.x;
    const D = new Parts();
    const xs = columns(carId, pivot.x - dl, pivot.x);
    const low = (x: number): number => Math.min(dTop, Math.max(y0, archTop(carId, x) + 0.02));
    const zo = side * 0.015;
    for (let i = 0; i + 1 < xs.length; i++) {
      const a = xs[i] ?? 0;
      const b = xs[i + 1] ?? 0;
      const A: P3 = [local(a), low(a) - y0, zo];
      const B: P3 = [local(b), low(b) - y0, zo];
      const T1: P3 = [local(b), dTop - y0, zo];
      const T0: P3 = [local(a), dTop - y0, zo];
      D.in('body').quad(A, B, T1, T0, [0, 0, side]).quad(A, B, T1, T0, [0, 0, -side]);
      // Shut line: a dark, slightly larger panel stays on the body behind the door.
    }
    D.in('trim').box(0.15, 0.03, 0.03, -dl * 0.84, dTop - y0 - 0.06, zo + side * 0.012);
    D.addTo(door, mats);
    sprung.add(door);
    const gap = new Soup();
    const g0 = pivot.x - dl - 0.016;
    const g1 = pivot.x + 0.016;
    const gx = columns(carId, g0, g1);
    for (let i = 0; i + 1 < gx.length; i++) {
      const a = gx[i] ?? 0;
      const b = gx[i + 1] ?? 0;
      const lo = (x: number): number => Math.min(dTop, Math.max(y0 - 0.016, archTop(carId, x)));
      gap.quad([a, lo(a), side * (hw + 0.005)], [b, lo(b), side * (hw + 0.005)], [b, dTop + 0.006, side * (hw + 0.005)], [a, dTop + 0.006, side * (hw + 0.005)], [0, 0, side]);
    }
    body.add(mesh(gap.build(), mats.trim, undefined, false));
  }

  // ---- Bumpers ----
  for (const [name, dir, half] of [['bumperF', 1, nz], ['bumperR', -1, tz]] as const) {
    const g = new THREE.Group();
    g.name = name;
    at(g, lay.parts[name].pivot);
    const B = new Parts();
    const t = B.in('trim');
    // Chamfered beam with wrapped ends
    t.box(0.13, 0.13, half * 2 - 0.16, dir * 0.06, 0, 0);
    for (const s of [-1, 1]) {
      t.bar([dir * 0.075, 0, s * (half - 0.1)], [dir * -0.06, 0, s * (half + 0.035)], 0.13, 0.1);
      B.in('rim').box(0.02, 0.05, 0.05, dir * 0.13, 0, s * half * 0.45);
    }
    if (name === 'bumperF') {
      B.in('body').box(0.1, 0.13, half * 1.62, 0.015, -0.115, 0); // lower valance
      if (has('bullbar')) {
        for (const s of [-1, 1]) t.bar([0.14, -0.05, s * 0.36], [0.12, 0.3, s * 0.32], 0.05, 0.05);
        t.box(0.05, 0.05, 0.72, 0.125, 0.29, 0);
        t.box(0.04, 0.04, 0.72, 0.135, 0.14, 0);
      } else for (const s of [-1, 1]) B.in('headlight').box(0.03, 0.055, 0.13, 0.125, -0.005, s * half * 0.72);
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
    node.position.set(w.pos.x, m.archY, w.pos.z);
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

/** Flat strip on both car sides between two heights, cut around the wheel openings. */
function sidePanel(s: Soup, carId: CarId, x0: number, x1: number, lo: () => number, hi: () => number, z: number): void {
  const xs = columns(carId, x0, x1);
  for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i] ?? 0;
    const b = xs[i + 1] ?? 0;
    const la = Math.min(hi(), Math.max(lo(), archTop(carId, a)));
    const lb = Math.min(hi(), Math.max(lo(), archTop(carId, b)));
    for (const side of [-1, 1]) s.quad([a, la, side * z], [b, lb, side * z], [b, hi(), side * z], [a, hi(), side * z], [0, 0, side]);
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
