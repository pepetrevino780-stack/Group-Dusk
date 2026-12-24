// Drift effects: thick puffs from the rear tyres, sparkles that change colour with the rating.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { Vehicle } from '../car/vehicle';
import type { DriftScore } from '../game/driftScore';
import { Particles } from './particles';

const F = CONFIG.driftFx;
const _c = new THREE.Color();

export class DriftFx {
  private readonly puffs: Particles;
  private readonly sparks: Particles;
  private puffAcc = 0;
  private sparkAcc = 0;
  private burstS = 0;

  constructor(scene: THREE.Scene, density: number) {
    this.puffs = new Particles({ max: Math.max(40, Math.round(F.puffMax * density)), drag: 1.8, gravity: -0.5, cel: true });
    this.sparks = new Particles({ max: Math.max(24, Math.round(F.sparkMax * density)), drag: 1.2, gravity: 3.5, additive: true });
    scene.add(this.puffs.points, this.sparks.points);
  }

  update(dt: number, v: Vehicle, d: DriftScore): void {
    const on = v.driftDir !== 0 && v.groundedCount > 0;
    const level = d.timeS >= F.levels[2] ? 3 : d.timeS >= F.levels[1] ? 2 : d.timeS >= F.levels[0] ? 1 : 0;
    this.burstS = v.kickS > 0 ? this.burstS + dt : 0;
    const rand = this.puffs.rand;
    const at = (i: number): readonly [number, number, number] => [v.wheelContactPos[i * 3] ?? 0, v.wheelContactPos[i * 3 + 1] ?? 0, v.wheelContactPos[i * 3 + 2] ?? 0];
    if (on) {
      this.puffAcc += F.puffPerS * dt;
      while (this.puffAcc >= 1) {
        this.puffAcc -= 1;
        for (const i of [2, 3]) {
          if (!v.wheelContact[i]) continue;
          const [x, y, z] = at(i);
          _c.setHex(F.puffColors[v.wheelSurface[i] ?? 'gravel']).multiplyScalar(0.86 + rand() * 0.2);
          this.puffs.emit(x + (rand() - 0.5) * 0.35, y + 0.22, z + (rand() - 0.5) * 0.35, v.vel.x * 0.22 + (rand() - 0.5) * 1.6, 0.9 + rand() * 1.1, v.vel.z * 0.22 + (rand() - 0.5) * 1.6, 0.55 + rand() * 0.45, 0.75 + rand() * 0.45, _c, 0.62, 1.5);
        }
      }
    } else this.puffAcc = 0;
    if ((on && level > 0) || (v.kickS > 0 && this.burstS < 0.25)) {
      this.sparkAcc += F.sparkPerS * (on ? 0.5 + level * 0.5 : 3) * dt;
      while (this.sparkAcc >= 1) {
        this.sparkAcc -= 1;
        const i = rand() < 0.5 ? 2 : 3;
        const [x, y, z] = at(i);
        _c.setHex(F.sparkColors[Math.max(0, level - 1)] ?? 0xffffff);
        if (rand() < 0.3) _c.setHex(0xffffff);
        this.sparks.emit(x, y + 0.12, z, v.vel.x * 0.35 + (rand() - 0.5) * 6, 1.4 + rand() * 3, v.vel.z * 0.35 + (rand() - 0.5) * 6, 0.35 + rand() * 0.4, 0.16 + rand() * 0.16, _c, 1, -0.4);
      }
    } else this.sparkAcc = 0;
    this.puffs.update(dt);
    this.sparks.update(dt);
  }

  clear(): void {
    this.puffs.clear();
    this.sparks.clear();
  }

  dispose(): void {
    this.puffs.dispose();
    this.sparks.dispose();
  }
}
