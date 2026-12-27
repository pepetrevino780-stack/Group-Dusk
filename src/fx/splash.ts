// Water thrown up at a water crossing: low-poly drops that fan out from the front wheels of any car.
import * as THREE from 'three';
import { CONFIG } from '../config';
import { mulberry32 } from '../core/rng';

const S = CONFIG.weatherFx.splash;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

export class WaterSplash {
  readonly mesh: THREE.InstancedMesh;
  private readonly n: number;
  /** x y z vx vy vz age life size, per drop. */
  private readonly d: Float32Array;
  private readonly rand = mulberry32(0x5b1a5);
  private next = 0;
  private live = 0;
  private readonly owed: number[] = [];

  constructor(low: boolean) {
    this.n = low ? Math.round(S.count * 0.5) : S.count;
    this.d = new Float32Array(this.n * 9);
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 }), this.n);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    for (let i = 0; i < this.n; i++) {
      this.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
      this.mesh.setColorAt(i, _c.setHex(S.colors[i % S.colors.length] ?? 0xffffff));
    }
  }

  /** A car (number k) goes through water whose surface is at y. fx, fz: where it points; v: m/s. */
  drive(k: number, x: number, y: number, z: number, fx: number, fz: number, v: number, dt: number): void {
    if (v < 4) return;
    let owe = (this.owed[k] ?? 0) + Math.min(S.maxPerS, v * S.perMetre) * dt;
    const r = this.rand;
    const push = Math.min(1, v / 26);
    while (owe >= 1) {
      owe -= 1;
      const side = r() < 0.5 ? -1 : 1;
      const front = r() < 0.7 ? 1.35 : -1.3;
      const i = this.next * 9;
      this.next = (this.next + 1) % this.n;
      const out = side * (1.5 + S.outMs * r()) * push;
      this.d.set(
        [
          x + fx * front - fz * side * 0.85,
          y + 0.05,
          z + fz * front + fx * side * 0.85,
          fx * v * (0.5 + 0.3 * r()) - fz * out,
          (1.2 + S.upMs * r()) * push,
          fz * v * (0.5 + 0.3 * r()) + fx * out,
          0,
          S.lifeS * (0.6 + 0.6 * r()),
          S.sizeM * (0.35 + r() * r()) * (0.6 + 0.4 * push),
        ],
        i,
      );
    }
    this.owed[k] = owe;
    this.live = S.lifeS * 1.3;
  }

  update(dt: number): void {
    if (this.live <= 0) {
      this.mesh.visible = false;
      return;
    }
    this.live -= dt;
    this.mesh.visible = true;
    const d = this.d;
    for (let i = 0; i < this.n; i++) {
      const k = i * 9;
      const life = d[k + 7] ?? 0;
      if (life <= 0) continue;
      const age = (d[k + 6] = (d[k + 6] ?? 0) + dt);
      if (age >= life) {
        d[k + 7] = 0;
        this.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
        continue;
      }
      d[k + 4] = (d[k + 4] ?? 0) - 9.8 * dt;
      for (let a = 0; a < 3; a++) d[k + a] = (d[k + a] ?? 0) + (d[k + 3 + a] ?? 0) * dt;
      const t = age / life;
      const w = (d[k + 8] ?? 0) * Math.min(1, t * 6) * Math.sqrt(1 - t);
      // Drops drawn out along the way they fly
      _p.set(d[k + 3] ?? 0, (d[k + 4] ?? 0) + 0.01, d[k + 5] ?? 0);
      const long = 1 + Math.min(1.1, _p.length() * 0.055);
      _q.setFromUnitVectors(UP, _p.normalize());
      _m.compose(_p.set(d[k] ?? 0, d[k + 1] ?? 0, d[k + 2] ?? 0), _q, _s.set(w * 0.72, w * long, w * 0.72));
      this.mesh.setMatrixAt(i, _m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
