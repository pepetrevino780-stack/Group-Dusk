// Rivals show what they do: blue flames while they burn nitro, thick smoke from the rear tyres in a drift.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { Opponent } from '../game/ai/opponent';
import { NitroJets } from './carFx';
import { Particles } from './particles';

const F = CONFIG.driftFx;
const _c = new THREE.Color();

export class RivalFx {
  private readonly puffs: Particles;
  private readonly jets = new Map<Opponent, NitroJets>();
  private readonly acc = new Map<Opponent, number>();

  constructor(scene: THREE.Scene, density: number) {
    this.puffs = new Particles({ max: Math.max(60, Math.round(F.puffMax * 1.4 * density)), drag: 1.8, gravity: -0.5, cel: true });
    scene.add(this.puffs.points);
  }

  update(dt: number, rivals: readonly Opponent[], eye: THREE.Vector3): void {
    const rand = this.puffs.rand;
    for (const o of rivals) {
      const body = o.body;
      if (o.ghost || !body) continue;
      const near = o.position.distanceTo(eye) < F.rivalM;
      const on = o.boosting && near;
      let j = this.jets.get(o);
      if (!j && on) this.jets.set(o, (j = new NitroJets(rand)));
      j?.update(dt, on, body.sprung, body.exhaust);
      const v = o.vehicle;
      if (!v || o.mode !== 'full' || v.driftDir === 0 || v.groundedCount === 0 || !near) {
        this.acc.set(o, 0);
        continue;
      }
      let a = (this.acc.get(o) ?? 0) + F.puffPerS * dt;
      while (a >= 1) {
        a -= 1;
        for (const i of [2, 3]) {
          if (!v.wheelContact[i]) continue;
          _c.setHex(F.puffColors[v.wheelGround[i] ?? 'gravel']).multiplyScalar(0.86 + rand() * 0.2);
          this.puffs.emit((v.wheelContactPos[i * 3] ?? 0) + (rand() - 0.5) * 0.35, (v.wheelContactPos[i * 3 + 1] ?? 0) + 0.22, (v.wheelContactPos[i * 3 + 2] ?? 0) + (rand() - 0.5) * 0.35, v.vel.x * 0.22 + (rand() - 0.5) * 1.6, 0.9 + rand() * 1.1, v.vel.z * 0.22 + (rand() - 0.5) * 1.6, 0.55 + rand() * 0.45, 0.75 + rand() * 0.45, _c, 0.62, 1.5);
        }
      }
      this.acc.set(o, a);
    }
    this.puffs.update(dt);
  }

  clear(): void {
    this.puffs.clear();
    for (const j of this.jets.values()) j.clear();
  }

  dispose(): void {
    this.puffs.dispose();
    for (const j of this.jets.values()) j.dispose();
  }
}
