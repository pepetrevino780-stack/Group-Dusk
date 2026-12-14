// Procedural low-poly car models (placeholder art per section 12, but styled: two-tone, flat
// shaded, 80s rally silhouettes). Node names match the glTF contract exactly so a Blender model
// can replace these later without code changes. Nose points +X.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { CarId } from '../types';
import { getCarDef } from './carDefs';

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

/** Shape parameters per car (silhouette only; physics dims come from CONFIG.cars). */
interface Silhouette {
  cabinFront: number; // x of windscreen base
  cabinRear: number; // x of rear window base
  wsRun: number; // windscreen slope run
  rearRun: number; // rear window slope run (negative = hatch overhang)
  noseDrop: number; // how much the nose slopes down
  tailUp: number;
  wing: 0 | 1 | 2; // none / lip / big wing
  flares: boolean;
  lightPod: boolean;
  scoop: boolean;
}

const SIL: Record<CarId, Silhouette> = {
  comet: { cabinFront: 0.15, cabinRear: -1.15, wsRun: 0.55, rearRun: 0.35, noseDrop: 0.08, tailUp: 0.02, wing: 1, flares: false, lightPod: true, scoop: false },
  lucciola: { cabinFront: 0.55, cabinRear: -0.7, wsRun: 0.6, rearRun: 0.2, noseDrop: 0.16, tailUp: 0.0, wing: 1, flares: true, lightPod: false, scoop: true },
  ferro: { cabinFront: 0.6, cabinRear: -0.75, wsRun: 0.7, rearRun: 0.55, noseDrop: 0.18, tailUp: 0.04, wing: 2, flares: true, lightPod: true, scoop: true },
  blitz: { cabinFront: 0.2, cabinRear: -1.0, wsRun: 0.5, rearRun: 0.15, noseDrop: 0.1, tailUp: 0.06, wing: 2, flares: true, lightPod: true, scoop: true },
  zero: { cabinFront: 0.5, cabinRear: -0.85, wsRun: 0.62, rearRun: -0.1, noseDrop: 0.14, tailUp: 0.02, wing: 2, flares: true, lightPod: false, scoop: false },
  kaze: { cabinFront: 0.25, cabinRear: -1.1, wsRun: 0.5, rearRun: 0.3, noseDrop: 0.1, tailUp: 0.05, wing: 2, flares: true, lightPod: true, scoop: true },
};

export interface CarMaterials {
  body: THREE.MeshStandardMaterial;
  secondary: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  tyre: THREE.MeshStandardMaterial;
  rim: THREE.MeshStandardMaterial;
  headlight: THREE.MeshStandardMaterial;
  taillight: THREE.MeshStandardMaterial;
}

export function createCarMaterials(): CarMaterials {
  const m = CONFIG.carModel;
  const std = (color: number, opts: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial =>
    new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.6, metalness: 0.1, ...opts });
  return {
    body: std(0xffffff, { roughness: 0.3 }),
    secondary: std(0xffffff, { roughness: 0.3 }),
    glass: std(m.glassColor, { roughness: 0.08, metalness: 0.6 }),
    trim: std(m.trimColor, { roughness: 0.8 }),
    tyre: std(m.tyreColor, { roughness: 0.95 }),
    rim: std(0xd9d9d9, { roughness: 0.35, metalness: 0.7 }),
    headlight: std(m.headlightColor, { emissive: new THREE.Color(m.headlightColor), emissiveIntensity: 1.2 }),
    taillight: std(m.taillightColor, { emissive: new THREE.Color(m.taillightColor), emissiveIntensity: 1.4 }),
  };
}

function extrudeProfile(points: Array<[number, number]>, width: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, steps: 1 });
  g.translate(0, 0, -width / 2);
  g.computeVertexNormals();
  return g;
}

function box(w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, name?: string): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  if (name) m.name = name;
  return m;
}

/** Build a rim mesh. rimId selects a spoke style (cosmetic only). */
export function buildRim(rimId: string, mat: THREE.Material, radius: number, scale: number): THREE.Object3D {
  const g = new THREE.Group();
  g.name = 'rim';
  const r = radius * 0.62 * scale;
  const spokes = rimId === 'rim-star' ? 5 : rimId === 'rim-mesh' ? 10 : rimId === 'rim-dish' ? 0 : 6;
  const disc = new THREE.CylinderGeometry(r, r, 0.04, spokes >= 6 ? 12 : 10);
  disc.rotateX(Math.PI / 2);
  g.add(mesh(disc, mat));
  for (let i = 0; i < spokes; i++) {
    const s = new THREE.BoxGeometry(0.035, r * 1.9, 0.05);
    s.rotateZ((i / spokes) * Math.PI);
    s.translate(0, 0, 0.02);
    g.add(mesh(s, mat));
  }
  const hub = new THREE.CylinderGeometry(r * 0.25, r * 0.25, 0.08, 8);
  hub.rotateX(Math.PI / 2);
  g.add(mesh(hub, mat));
  return g;
}

export interface BuiltCar {
  root: THREE.Group;
  nodes: Record<CarNodeName, THREE.Object3D>;
  materials: CarMaterials;
  /** Geometries owned by this instance (disposed by CarVisual). */
  geometries: THREE.BufferGeometry[];
}

export function buildCarModel(carId: CarId, rimId: string, rimScale: number): BuiltCar {
  const def = getCarDef(carId);
  const c = def.cfg;
  const m = CONFIG.carModel;
  const sil = SIL[carId];
  const mats = createCarMaterials();
  const L = c.dims.hx * 2;
  const W = c.dims.hz * 2;
  const xf = L / 2;
  const xr = -L / 2;
  const yb = m.bodyBottom;
  const yBelt = m.beltline;
  const yRoof = m.roof;
  const root = new THREE.Group();
  root.name = `car_${carId}`;

  // Lower body: side profile extruded across the width.
  const lower = extrudeProfile(
    [
      [xr, yb + 0.06],
      [xr + 0.15, yb],
      [xf - 0.3, yb],
      [xf, yb + 0.14],
      [xf, yBelt - 0.12 - sil.noseDrop],
      [xf - 0.35, yBelt - sil.noseDrop * 0.3],
      [sil.cabinFront, yBelt],
      [sil.cabinRear, yBelt],
      [xr + 0.25, yBelt + sil.tailUp],
      [xr, yBelt - 0.08 + sil.tailUp],
    ],
    W,
  );
  const body = new THREE.Group();
  body.name = 'body';
  body.add(mesh(lower, mats.body));
  // Roof slab (body colour) sits on the glasshouse.
  const roofLen = sil.cabinFront - sil.wsRun - (sil.cabinRear + Math.max(0.05, sil.rearRun));
  const roofX = (sil.cabinFront - sil.wsRun + sil.cabinRear + Math.max(0.05, sil.rearRun)) / 2;
  body.add(mesh(box(roofLen + 0.06, 0.05, W * 0.84, roofX, yRoof + 0.02, 0), mats.body));
  // Wheel arch flares
  if (sil.flares) {
    for (const w of def.wheels) {
      const side = Math.sign(w.pos.z);
      body.add(mesh(box(0.95, 0.12, 0.1, w.pos.x, yb + 0.48, side * (W / 2 + 0.03)), mats.body));
    }
  }
  root.add(body);

  // Glasshouse (dark glass trapezoid).
  const glassGeo = extrudeProfile(
    [
      [sil.cabinFront, yBelt],
      [sil.cabinFront - sil.wsRun, yRoof],
      [sil.cabinRear + Math.max(0.05, sil.rearRun), yRoof],
      [sil.cabinRear + Math.min(0, sil.rearRun), yBelt],
    ],
    W * 0.86,
  );
  const glass = mesh(glassGeo, mats.glass, 'glass');
  root.add(glass);

  // Secondary colour: side stripes + nose band.
  const secondary = new THREE.Group();
  secondary.name = 'secondary';
  const stripeY = (yb + yBelt) / 2 + 0.05;
  for (const side of [-1, 1]) {
    secondary.add(mesh(box(L * 0.92, 0.1, 0.02, 0, stripeY, side * (W / 2 + 0.012)), mats.secondary));
  }
  secondary.add(mesh(box(0.42, 0.012, W * 0.5, roofX, yRoof + 0.05, 0), mats.secondary));
  root.add(secondary);

  // Hood: pivot at the windscreen edge, panel extends forward.
  const hood = new THREE.Group();
  hood.name = 'hood';
  hood.position.set(sil.cabinFront, yBelt, 0);
  const hoodLen = xf - 0.35 - sil.cabinFront;
  const hoodGeo = box(Math.max(0.3, hoodLen), 0.04, W * 0.9, Math.max(0.3, hoodLen) / 2, 0.005 - sil.noseDrop * 0.15, 0);
  hood.add(mesh(hoodGeo, mats.body));
  hood.add(mesh(box(Math.max(0.3, hoodLen) * 0.9, 0.012, 0.22, Math.max(0.3, hoodLen) / 2, 0.03 - sil.noseDrop * 0.15, 0), mats.secondary));
  if (sil.scoop) hood.add(mesh(box(0.35, 0.07, 0.4, hoodLen * 0.45, 0.05, 0), mats.trim));
  if (sil.lightPod) {
    const podX = Math.max(0.3, hoodLen) - 0.1;
    hood.add(mesh(box(0.08, 0.16, W * 0.7, podX, 0.08 - sil.noseDrop * 0.15, 0), mats.trim));
    for (let i = 0; i < 4; i++) {
      const lamp = new THREE.CylinderGeometry(0.065, 0.065, 0.05, 8);
      lamp.rotateZ(Math.PI / 2);
      lamp.translate(podX + 0.05, 0.08 - sil.noseDrop * 0.15, -W * 0.27 + i * W * 0.18);
      hood.add(mesh(lamp, mats.headlight));
    }
  }
  root.add(hood);

  // Doors: pivot at the front edge, panel extends backward.
  const doorLen = Math.min(1.1, sil.cabinFront - sil.cabinRear - 0.1);
  const doorH = yBelt - (yb + 0.12);
  for (const [name, side] of [['doorL', -1], ['doorR', 1]] as const) {
    const door = new THREE.Group();
    door.name = name;
    door.position.set(sil.cabinFront - 0.05, yb + 0.12, side * (W / 2 + 0.006));
    door.add(mesh(box(doorLen, doorH, 0.03, -doorLen / 2, doorH / 2, 0), mats.body));
    door.add(mesh(box(doorLen * 0.95, 0.1, 0.035, -doorLen / 2, stripeY - (yb + 0.12), side * 0.004), mats.secondary));
    door.add(mesh(box(0.14, 0.03, 0.04, -doorLen * 0.8, doorH * 0.8, side * 0.01), mats.trim));
    root.add(door);
  }

  // Bumpers + lights.
  const bumperF = new THREE.Group();
  bumperF.name = 'bumperF';
  bumperF.position.set(xf, yb + 0.12, 0);
  bumperF.add(mesh(box(0.14, 0.18, W * 1.0, 0.03, 0, 0), mats.trim));
  for (const side of [-1, 1]) bumperF.add(mesh(box(0.05, 0.1, 0.26, -0.02, 0.2, side * W * 0.33), mats.headlight));
  root.add(bumperF);

  const bumperR = new THREE.Group();
  bumperR.name = 'bumperR';
  bumperR.position.set(xr, yb + 0.12, 0);
  bumperR.add(mesh(box(0.14, 0.18, W * 1.0, -0.03, 0, 0), mats.trim));
  for (const side of [-1, 1]) bumperR.add(mesh(box(0.05, 0.1, 0.3, 0.02, 0.24, side * W * 0.32), mats.taillight));
  root.add(bumperR);

  // Rear wing (part of the body group so it never detaches).
  if (sil.wing > 0) {
    const big = sil.wing === 2;
    const wy = yBelt + sil.tailUp + (big ? 0.28 : 0.06);
    body.add(mesh(box(big ? 0.38 : 0.2, 0.04, W * (big ? 0.98 : 0.85), xr + 0.25, wy, 0), mats.secondary));
    if (big) for (const side of [-1, 1]) body.add(mesh(box(0.08, 0.26, 0.04, xr + 0.28, wy - 0.14, side * W * 0.35), mats.trim));
  }

  // Wheels (node = suspension/steer/spin pivot at the hub).
  const wheelNames = ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'] as const;
  def.wheels.forEach((w, i) => {
    const node = new THREE.Group();
    node.name = wheelNames[i] ?? 'wheel';
    node.rotation.order = 'YXZ'; // spin about the axle first, then steer about Y
    node.position.set(w.pos.x, w.pos.y - w.restLength, w.pos.z);
    const tyreGeo = new THREE.CylinderGeometry(w.radius, w.radius, m.wheelWidth, 12);
    tyreGeo.rotateX(Math.PI / 2);
    node.add(mesh(tyreGeo, mats.tyre));
    const rim = buildRim(rimId, mats.rim, w.radius, rimScale);
    const side = Math.sign(w.pos.z) || 1;
    rim.position.z = side * (m.wheelWidth / 2 + 0.005);
    if (side < 0) rim.rotation.y = Math.PI;
    node.add(rim);
    root.add(node);
  });

  const eye = new THREE.Object3D();
  eye.name = 'seat_eye';
  eye.position.set(m.seatEye.x + (sil.cabinFront - 0.15) * 0.4, m.seatEye.y, m.seatEye.z);
  root.add(eye);

  const geometries: THREE.BufferGeometry[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh && o.geometry instanceof THREE.BufferGeometry) geometries.push(o.geometry);
  });
  const nodes = assertCarNodes(root, carId);
  return { root, nodes, materials: mats, geometries };
}
