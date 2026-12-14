// PB ghost playback visual (section 13.5): the recorded car and look, translucent (opacity 0.4,
// depthWrite false) after an invisible depth pre-pass so the ghost never shows its own insides.
// No colliders. Wheel spin is derived from the ghost's speed.
import * as THREE from 'three';
import { CONFIG } from '../config';
import { getCarDef } from '../car/carDefs';
import { buildCarModel, type BuiltCar } from '../car/carModel';
import { makeGhostPose, sampleGhost, type Ghost } from './ghost';

const _prev = new THREE.Vector3();

export class GhostCar {
  readonly root = new THREE.Group();
  readonly ghost: Ghost;
  private readonly built: BuiltCar;
  private readonly colorMat: THREE.MeshStandardMaterial;
  private readonly depthMat: THREE.MeshBasicMaterial;
  private readonly wheels: THREE.Object3D[];
  private readonly radius: number[];
  private readonly pose = makeGhostPose();
  private spin = 0;
  private lastT = 0;

  constructor(ghost: Ghost) {
    this.ghost = ghost;
    const look = ghost.header.setup.look;
    this.built = buildCarModel(ghost.header.setup.carId, look.rimId, look.rimScale);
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
    this.radius = getCarDef(ghost.header.setup.carId).wheels.map((w) => w.radius);
    this.root.add(this.built.root);
    this.root.name = 'ghost';
  }

  /** Show the ghost at race time tMs (ms since GO). */
  update(tMs: number): void {
    const t = tMs / 1000;
    _prev.set(this.pose.x, this.pose.y, this.pose.z);
    sampleGhost(this.ghost, t, this.pose);
    const p = this.pose;
    this.root.position.set(p.x, p.y, p.z);
    this.root.quaternion.set(p.qx, p.qy, p.qz, p.qw);
    const dt = t - this.lastT;
    if (dt > 0 && dt < 0.5) this.spin += _prev.distanceTo(this.root.position);
    this.lastT = t;
    const steer = -p.steer * CONFIG.handling.maxSteerHigh * 2;
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i];
      if (!w) continue;
      w.rotation.set(0, i < 2 ? steer : 0, -this.spin / (this.radius[i] ?? 0.36));
    }
    this.root.visible = t * 1000 <= this.ghost.header.totalMs + CONFIG.race.finishCoastS * 1000;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const g of this.built.geometries) g.dispose();
    for (const m of Object.values(this.built.materials)) m.dispose();
    this.colorMat.dispose();
    this.depthMat.dispose();
  }
}
