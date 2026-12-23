// Translucent car (section 13.5): PB ghosts and Challenge ghost rivals. Opacity 0.4, depthWrite
// false, drawn after an invisible depth pre-pass so it never shows its own insides. No colliders.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { CarSetup } from '../types';
import { getCarDef } from './carDefs';
import { buildCarModel, type BuiltCar } from './carModel';

const _prev = new THREE.Vector3();

export class TranslucentCar {
  readonly root = new THREE.Group();
  private readonly built: BuiltCar;
  private readonly colorMat: THREE.MeshStandardMaterial;
  private readonly depthMat: THREE.MeshBasicMaterial;
  private readonly wheels: THREE.Object3D[];
  private readonly radius: number[];
  private spin = 0;
  private hasPose = false;

  constructor(setup: CarSetup, name = 'ghost') {
    const look = setup.look;
    this.built = buildCarModel(setup.carId, look.rimId, look.rimScale, look.kit);
    this.colorMat = new THREE.MeshStandardMaterial({
      color: look.primary,
      emissive: new THREE.Color(look.secondary),
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: CONFIG.ghost.opacity,
      depthWrite: false,
      depthFunc: THREE.LessEqualDepth,
      roughness: 0.5,
    });
    this.depthMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, transparent: true });
    const meshes: THREE.Mesh[] = [];
    this.built.root.traverse((o) => {
      if (o instanceof THREE.Mesh) meshes.push(o);
    });
    for (const m of meshes) {
      // Pre-pass twin writes depth only; drawn first in the transparent queue.
      const twin = new THREE.Mesh(m.geometry, this.depthMat);
      twin.renderOrder = 10;
      twin.castShadow = false;
      m.parent?.add(twin);
      twin.position.copy(m.position);
      twin.quaternion.copy(m.quaternion);
      twin.scale.copy(m.scale);
      m.material = this.colorMat;
      m.renderOrder = 11;
      m.castShadow = false;
      m.receiveShadow = false;
    }
    const n = this.built.nodes;
    this.wheels = [n.wheel_FL, n.wheel_FR, n.wheel_RL, n.wheel_RR];
    this.radius = getCarDef(setup.carId).wheels.map((w) => w.radius);
    this.root.add(this.built.root);
    this.root.name = name;
  }

  /** Place the car; wheel spin follows the distance moved, steer in input units (-1..1). */
  setPose(x: number, y: number, z: number, qx: number, qy: number, qz: number, qw: number, steer: number): void {
    _prev.copy(this.root.position);
    this.root.position.set(x, y, z);
    this.root.quaternion.set(qx, qy, qz, qw);
    const moved = _prev.distanceTo(this.root.position);
    if (this.hasPose && moved < 5) this.spin += moved;
    this.hasPose = true;
    const st = -steer * CONFIG.handling.maxSteerHigh * 2;
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i];
      if (!w) continue;
      w.rotation.set(0, i < 2 ? st : 0, -this.spin / (this.radius[i] ?? 0.36));
    }
  }

  /** Next setPose is a jump (restart): no wheel spin from it. */
  teleported(): void {
    this.hasPose = false;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const g of this.built.geometries) g.dispose();
    for (const m of Object.values(this.built.materials)) m.dispose();
    this.colorMat.dispose();
    this.depthMat.dispose();
  }
}
