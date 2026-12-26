// Draws CarDamage: a hanging/detached part's node leaves the car and follows its physics body
// (interpolated); debris removed by the cap is hidden; restart puts every node back.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { DamagePart } from '../types';
import type { CarDamage } from './damage';
import type { CarVisual } from './carVisual';

const _qRel = new THREE.Quaternion();

interface PartNode {
  id: DamagePart;
  node: THREE.Object3D;
  homePos: THREE.Vector3;
  homeQuat: THREE.Quaternion;
  onCar: boolean;
}

export class DamageVisual {
  private readonly scene: THREE.Object3D;
  private readonly visual: CarVisual;
  private readonly damage: CarDamage;
  private readonly nodes: PartNode[];

  constructor(scene: THREE.Object3D, visual: CarVisual, damage: CarDamage) {
    this.scene = scene;
    this.visual = visual;
    this.damage = damage;
    this.nodes = damage.list.map((p) => {
      const node = visual.node(p.id);
      return { id: p.id, node, homePos: node.position.clone(), homeQuat: node.quaternion.clone(), onCar: true };
    });
  }

  update(alpha: number): void {
    const list = this.damage.list;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const n = this.nodes[i];
      if (!p || !n) continue;
      if (p.state === 'ok') {
        if (!n.onCar) this.reattach(n);
        continue;
      }
      if (p.removed || !p.body) {
        n.node.visible = false;
        continue;
      }
      if (n.onCar) {
        this.scene.add(n.node); // add() detaches it from the car
        n.onCar = false;
      }
      n.node.visible = true;
      n.node.position.lerpVectors(p.prevPos, p.currPos, alpha);
      n.node.quaternion.slerpQuaternions(p.prevQuat, p.currQuat, alpha);
    }
  }

  /** 0 = hood closed (or not hanging) .. 1 = at its open limit. For the in-car overlay. */
  hoodOpen(): number {
    const p = this.damage.parts.hood;
    if (p.state !== 'hanging') return 0;
    const n = this.nodes[0];
    if (!n || n.onCar) return 0;
    _qRel.copy(this.visual.root.quaternion).invert().multiply(n.node.quaternion);
    const angle = 2 * Math.acos(Math.min(1, Math.abs(_qRel.w)));
    return Math.min(1, angle / CONFIG.damage.hinge.hood.open);
  }

  private reattach(n: PartNode): void {
    this.visual.built.sprung.add(n.node);
    n.node.position.copy(n.homePos);
    n.node.quaternion.copy(n.homeQuat);
    n.node.visible = true;
    n.onCar = true;
  }

  /** Replay view: hide panels that left the car (update() shows them again). */
  hideLoose(): void {
    for (const n of this.nodes) if (!n.onCar) n.node.visible = false;
  }

  /** Restart: every panel back on the car. */
  reset(): void {
    for (const n of this.nodes) this.reattach(n);
  }

  /** Nodes go back under the car root so CarVisual.dispose() frees and removes them. */
  dispose(): void {
    this.reset();
  }
}
