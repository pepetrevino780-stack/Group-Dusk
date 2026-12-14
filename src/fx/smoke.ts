// Engine smoke from a damaged engine bay: rate grows with engine damage above a threshold.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { CarDamage } from '../car/damage';
import { Particles } from './particles';

const S = CONFIG.smoke;
const _p = new THREE.Vector3();

export class SmokeFx {
  readonly particles: Particles;
  private readonly color = new THREE.Color(S.color);
  private readonly c = new THREE.Color();
  private acc = 0;

  constructor(scene: THREE.Scene, density: number) {
    this.particles = new Particles({ max: Math.max(32, Math.round(S.max * density)), drag: S.drag, gravity: S.gravity });
    scene.add(this.particles.points);
  }

  /** dt = scaled visual dt. root = the car's interpolated visual root; vel = car velocity. */
  update(dt: number, damage: CarDamage, root: THREE.Object3D, vel: THREE.Vector3): void {
    const above = CONFIG.damage.smokeAbove;
    const k = (damage.engineDamage - above) / (1 - above);
    if (k > 0) {
      this.acc += S.perSecond * Math.min(1, k) * dt;
      if (this.acc >= 1) {
        const e = damage.layout.engine;
        _p.set(e.x, e.y, e.z);
        root.localToWorld(_p);
        const rand = this.particles.rand;
        while (this.acc >= 1) {
          this.acc -= 1;
          this.c.copy(this.color).multiplyScalar(0.8 + rand() * 0.4);
          this.particles.emit(
            _p.x + (rand() - 0.5) * 0.3,
            _p.y,
            _p.z + (rand() - 0.5) * 0.3,
            vel.x * 0.5 + (rand() - 0.5) * S.spread,
            S.up * (0.6 + rand() * 0.8),
            vel.z * 0.5 + (rand() - 0.5) * S.spread,
            S.life * (0.7 + rand() * 0.6),
            S.size * (0.7 + rand() * 0.6),
            this.c,
            S.alpha * (0.5 + 0.5 * Math.min(1, k)),
            S.grow,
          );
        }
      }
    } else {
      this.acc = 0;
    }
    this.particles.update(dt);
  }

  clear(): void {
    this.particles.clear();
    this.acc = 0;
  }

  dispose(): void {
    this.particles.dispose();
  }
}
