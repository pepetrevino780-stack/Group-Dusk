// Car visual: model + per-instance materials (never shared/mutated across cars), wheel updates,
// interpolation from the Vehicle's prev/curr state.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { CarId, CarLook } from '../types';
import { getCarDef } from './carDefs';
import { buildCarModel, buildRim, type BuiltCar, type CarNodeName } from './carModel';
import { CarDecor } from './carDecor';
import type { Vehicle } from './vehicle';

/** finish -> metalness / roughness (section 13.9). */
export const FINISH: Record<CarLook['finish'], { metalness: number; roughness: number }> = {
  gloss: { metalness: 0.1, roughness: 0.3 },
  matte: { metalness: 0, roughness: 0.9 },
  metallic: { metalness: 0.8, roughness: 0.35 },
  pearl: { metalness: 0.5, roughness: 0.2 },
  chrome: { metalness: 1, roughness: 0.05 },
};

const TINT_COLORS = [0x5a5070, 0x2a2140, 0x15101f, 0x07050c] as const;

export class CarVisual {
  readonly carId: CarId;
  readonly root: THREE.Group;
  readonly built: BuiltCar;
  private readonly wheelNodes: THREE.Object3D[];
  private readonly wheelBaseY: number[];
  private readonly wheelRadius: number[];
  private readonly extraGeometries: THREE.BufferGeometry[] = [];
  private readonly decor: CarDecor;
  private look: CarLook;

  constructor(carId: CarId, look: CarLook) {
    this.carId = carId;
    this.look = look;
    this.built = buildCarModel(carId, look.rimId, look.rimScale);
    this.root = this.built.root;
    const n = this.built.nodes;
    this.wheelNodes = [n.wheel_FL, n.wheel_FR, n.wheel_RL, n.wheel_RR];
    const def = getCarDef(carId);
    this.wheelBaseY = def.wheels.map((w) => w.pos.y);
    this.wheelRadius = def.wheels.map((w) => w.radius);
    this.decor = new CarDecor(carId, n);
    this.applyLook(look);
  }

  node(name: CarNodeName): THREE.Object3D {
    return this.built.nodes[name];
  }

  /** Paint zones are separate per-instance materials (section 13.9). Cosmetic only. */
  applyLook(look: CarLook): void {
    const mats = this.built.materials;
    mats.body.color.set(look.primary);
    mats.secondary.color.set(look.secondary);
    const f = FINISH[look.finish];
    for (const m of [mats.body, mats.secondary]) {
      m.metalness = f.metalness;
      m.roughness = f.roughness;
    }
    mats.rim.color.set(look.rimColor);
    mats.glass.color.setHex(TINT_COLORS[look.tint] ?? TINT_COLORS[1]);
    if (look.rimId !== this.look.rimId || look.rimScale !== this.look.rimScale) this.swapRims(look.rimId, look.rimScale);
    this.decor.draw(look);
    this.look = look;
  }

  private swapRims(rimId: string, scale: number): void {
    const def = getCarDef(this.carId);
    this.wheelNodes.forEach((node, i) => {
      const old = node.getObjectByName('rim');
      if (old) {
        node.remove(old);
        old.traverse((o) => {
          if (o instanceof THREE.Mesh) o.geometry.dispose();
        });
      }
      const w = def.wheels[i];
      if (!w) return;
      const rim = buildRim(rimId, this.built.materials.rim, w.radius, scale);
      const side = Math.sign(w.pos.z) || 1;
      rim.position.z = side * (CONFIG.carModel.wheelWidth / 2 + 0.005);
      if (side < 0) rim.rotation.y = Math.PI;
      rim.traverse((o) => {
        if (o instanceof THREE.Mesh) this.extraGeometries.push(o.geometry);
      });
      node.add(rim);
    });
  }

  /** Interpolate chassis + wheels between the vehicle's prev and curr physics states. */
  updateFromVehicle(v: Vehicle, alpha: number): void {
    this.root.position.lerpVectors(v.prevPos, v.currPos, alpha);
    this.root.quaternion.slerpQuaternions(v.prevQuat, v.currQuat, alpha);
    for (let i = 0; i < 4; i++) {
      const node = this.wheelNodes[i];
      if (!node) continue;
      const susp = (v.prevSusp[i] ?? 0) + ((v.currSusp[i] ?? 0) - (v.prevSusp[i] ?? 0)) * alpha;
      const rot = (v.prevWheelRot[i] ?? 0) + ((v.currWheelRot[i] ?? 0) - (v.prevWheelRot[i] ?? 0)) * alpha;
      const steer = (v.prevSteer[i] ?? 0) + ((v.currSteer[i] ?? 0) - (v.prevSteer[i] ?? 0)) * alpha;
      node.position.y = (this.wheelBaseY[i] ?? 0) - susp;
      // Rapier: + steering turns left (rotation about +Y); rolling forward spins about -Z.
      node.rotation.set(0, steer, -rot);
    }
  }

  /** Static pose (garage / ghosts): wheels at rest. */
  setPose(pos: THREE.Vector3, quat: THREE.Quaternion): void {
    this.root.position.copy(pos);
    this.root.quaternion.copy(quat);
  }

  /** Replay pose for the wheels: front steer angle (rad) and rolled distance (m). */
  setWheelPose(steer: number, rolledM: number): void {
    for (let i = 0; i < 4; i++) {
      const node = this.wheelNodes[i];
      if (!node) continue;
      node.rotation.set(0, i < 2 ? steer : 0, -rolledM / (this.wheelRadius[i] ?? 0.36));
    }
  }

  dispose(): void {
    this.decor.dispose();
    for (const g of this.built.geometries) g.dispose();
    for (const g of this.extraGeometries) g.dispose();
    for (const m of Object.values(this.built.materials)) m.dispose();
    this.root.removeFromParent();
  }
}
