// Wheel dust / smoke / snow powder emitter driven by the vehicle's wheel contacts.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { Vehicle } from '../car/vehicle';
import type { Biome, Surface } from '../types';
import { Particles } from './particles';

const P = CONFIG.particles;
const _c = new THREE.Color();

export class DustFx {
  readonly particles: Particles;
  biome: Biome = 'forest';
  /** Opacity (rivals ahead raise a thinner cloud, so the road stays readable). */
  alpha: number = P.dustAlpha;
  private readonly acc = new Float32Array(4);
  private readonly colors: Record<Surface, THREE.Color>;
  private readonly desertGravel = new THREE.Color(P.colors.desertGravel);

  constructor(scene: THREE.Scene, density: number) {
    this.particles = new Particles({ max: Math.max(64, Math.round(P.dustMax * density)), drag: P.dustDrag, gravity: P.dustGravity });
    scene.add(this.particles.points);
    this.colors = {
      gravel: new THREE.Color(P.colors.gravel),
      tarmac: new THREE.Color(P.colors.tarmac),
      snow: new THREE.Color(P.colors.snow),
    };
  }

  /** dt = scaled visual dt (slow-mo slows dust too). */
  update(dt: number, v: Vehicle, emit = true): void {
    const speed = Math.abs(v.speed);
    const rand = this.particles.rand;
    const lin = v.vel;
    for (let i = 0; i < 4; i++) {
      if (!emit || !v.wheelContact[i]) {
        this.acc[i] = 0;
        continue;
      }
      const surface = v.wheelSurface[i] ?? 'gravel';
      const slip = v.wheelSlip[i] ?? 0;
      const rear = i >= 2;
      let rate = 0; // particles per second
      if (surface === 'tarmac') {
        if (slip > P.tarmacDustMinSlip) rate = slip * P.dustPerSlip;
      } else if (speed > P.dustMinSpeed) {
        rate = (rear ? speed * P.dustPerMeter : 0) + slip * P.dustPerSlip;
      }
      if (rate <= 0) continue;
      let a = (this.acc[i] ?? 0) + rate * dt;
      const base = surface === 'gravel' && this.biome === 'desert' ? this.desertGravel : this.colors[surface];
      const x = v.wheelContactPos[i * 3] ?? 0;
      const y = v.wheelContactPos[i * 3 + 1] ?? 0;
      const z = v.wheelContactPos[i * 3 + 2] ?? 0;
      while (a >= 1) {
        a -= 1;
        const s = P.dustSpread;
        _c.copy(base).multiplyScalar(0.85 + rand() * 0.3);
        this.particles.emit(
          x + (rand() - 0.5) * 0.4,
          y + 0.1,
          z + (rand() - 0.5) * 0.4,
          lin.x * P.dustCarVelShare + (rand() - 0.5) * s,
          P.dustUp * (0.5 + rand()),
          lin.z * P.dustCarVelShare + (rand() - 0.5) * s,
          P.dustLife * (0.6 + rand() * 0.6),
          P.dustSize * (0.7 + rand() * 0.6),
          _c,
          this.alpha * (surface === 'tarmac' ? 0.6 : 1),
          P.dustGrow,
        );
      }
      this.acc[i] = a;
    }
    this.particles.update(dt);
  }

  clear(): void {
    this.particles.clear();
    this.acc.fill(0);
  }

  dispose(): void {
    this.particles.dispose();
  }
}
