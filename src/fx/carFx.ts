// Small stuff thrown around by the player's car: stones flicked up by the tyres and exhaust pops.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { Vehicle } from '../car/vehicle';
import { Particles } from './particles';

const S = CONFIG.speedFx.stones;
const F = CONFIG.speedFx.flame;
const _c = new THREE.Color();
const _p = new THREE.Vector3();

export class CarFx {
  private readonly stones: Particles;
  private readonly flame: Particles;
  private readonly acc = new Float32Array(4);
  private lastThrottle = 0;

  constructor(scene: THREE.Scene, density: number) {
    this.stones = new Particles({ max: Math.max(40, Math.round(S.max * density)), drag: 0.5, gravity: -9.8 });
    this.flame = new Particles({ max: F.max, drag: 3, gravity: 0, additive: true });
    scene.add(this.stones.points, this.flame.points);
  }

  /** exhaust: tailpipe in chassis space; root: the drawn car. */
  update(dt: number, v: Vehicle, root: THREE.Object3D, exhaust: readonly [number, number, number]): void {
    const rand = this.stones.rand;
    const speed = Math.abs(v.speed);
    for (let i = 0; i < 4; i++) {
      const surf = v.wheelSurface[i] ?? 'gravel';
      if (!v.wheelContact[i] || (surf === 'tarmac' && !v.wheelOffroad[i])) continue;
      let a = (this.acc[i] ?? 0) + ((v.wheelSlip[i] ?? 0) * S.perSlip + (i >= 2 ? speed * S.perMetre : 0)) * dt;
      while (a >= 1) {
        a -= 1;
        _c.setHex(S.color[surf]).multiplyScalar(0.6 + rand() * 0.8);
        this.stones.emit(
          v.wheelContactPos[i * 3] ?? 0,
          (v.wheelContactPos[i * 3 + 1] ?? 0) + 0.08,
          v.wheelContactPos[i * 3 + 2] ?? 0,
          v.vel.x * S.back + (rand() - 0.5) * S.spread,
          S.up * (0.4 + rand()),
          v.vel.z * S.back + (rand() - 0.5) * S.spread,
          S.life * (0.6 + rand() * 0.7),
          S.size * (0.6 + rand()),
          _c,
          1,
          0,
        );
      }
      this.acc[i] = a;
    }
    // Lift off at high revs: a pop from the exhaust.
    if (this.lastThrottle > 0.7 && v.throttle < 0.2 && v.rpmNorm > F.minRpm && this.flame.rand() < F.chance) this.pop(v, root, exhaust);
    this.lastThrottle = v.throttle;
    this.stones.update(dt);
    this.flame.update(dt);
  }

  pop(v: Vehicle, root: THREE.Object3D, exhaust: readonly [number, number, number]): void {
    const rand = this.flame.rand;
    for (let k = 0; k < 6; k++) {
      _p.set(exhaust[0] - 0.1 - k * 0.07, exhaust[1], exhaust[2]).applyMatrix4(root.matrixWorld);
      _c.setHex(k < 2 ? 0xffe0a0 : 0xff7a20);
      this.flame.emit(_p.x, _p.y, _p.z, v.vel.x * 0.96, v.vel.y + 0.2, v.vel.z * 0.96, F.life * (0.7 + rand() * 0.8), F.size * (1 - k * 0.12), _c, 0.9, 0.6);
    }
  }

  clear(): void {
    this.stones.clear();
    this.flame.clear();
    this.acc.fill(0);
    this.lastThrottle = 0;
  }

  dispose(): void {
    this.stones.dispose();
    this.flame.dispose();
  }
}
