// Drift effects: thick puffs from the rear tyres, sparkles that change colour with the rating.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { Vehicle } from '../car/vehicle';
import type { DriftScore } from '../game/driftScore';
import { Particles } from './particles';

const F = CONFIG.driftFx;
const _c = new THREE.Color();

const _side = new THREE.Vector3();
const _q = new THREE.Quaternion();

/** Clouds from the sliding rear tyres: as many as the tyres really scrub, thrown to the side they slide to.
 *  On a wet road it is spray, not smoke. Returns what is left of `acc`. */
export function slidePuffs(p: Particles, v: Vehicle, acc: number, dt: number, wet: boolean, tint?: number): number {
  if (v.driftDir === 0 || v.groundedCount === 0) return 0;
  const rand = p.rand;
  const spray = wet && v.wheelGround[2] !== 'mud';
  const k = spray ? F.spray : F.puff[v.wheelGround[2] ?? 'gravel'];
  _side.set(0, 0, 1).applyQuaternion(_q.copy(v.currQuat));
  const out = v.vel.dot(_side); // sideways speed of the car over the ground
  const work = Math.min(1.7, Math.abs(out) / 11);
  let a = acc + F.puffPerS * k[0] * (0.25 + work) * dt;
  const push = out * F.throwOut;
  while (a >= 1) {
    a -= 1;
    for (const i of [2, 3]) {
      if (!v.wheelContact[i]) continue;
      _c.setHex(spray ? F.sprayColor : tint !== undefined && v.wheelGround[i] !== 'tarmac' ? tint : F.puffColors[v.wheelGround[i] ?? 'gravel']).multiplyScalar(0.86 + rand() * 0.2);
      p.emit(
        (v.wheelContactPos[i * 3] ?? 0) + (rand() - 0.5) * 0.35,
        (v.wheelContactPos[i * 3 + 1] ?? 0) + 0.22,
        (v.wheelContactPos[i * 3 + 2] ?? 0) + (rand() - 0.5) * 0.35,
        v.vel.x * 0.16 + _side.x * push * (0.5 + rand() * 0.7) + (rand() - 0.5) * 1.6,
        (0.9 + rand() * 1.1) * k[2],
        v.vel.z * 0.16 + _side.z * push * (0.5 + rand() * 0.7) + (rand() - 0.5) * 1.6,
        (0.55 + rand() * 0.45) * k[3],
        (0.75 + rand() * 0.45) * k[1] * (0.8 + 0.25 * work),
        _c,
        spray ? F.puffAlpha * 0.6 : F.puffAlpha,
        1.5,
      );
    }
  }
  return a;
}

export class DriftFx {
  private readonly puffs: Particles;
  private readonly sparks: Particles;
  private puffAcc = 0;
  private sparkAcc = 0;
  private burstS = 0;
  /** Rain: spray instead of smoke and dust. */
  wet = false;

  private readonly tint: number | undefined;

  constructor(scene: THREE.Scene, density: number, tint?: number) {
    this.tint = tint;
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
    this.puffAcc = slidePuffs(this.puffs, v, this.puffAcc, dt, this.wet, this.tint);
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
