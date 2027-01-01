// What the tyres throw up. Every kind of ground has its own cloud and its own bits: brown dust and
// stones on gravel, tall sand plumes in the desert, powder and glitter on snow, smoke and sparks on
// tarmac, grass and dirt off the road. Driven by the vehicle's wheel contacts.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { Vehicle } from '../car/vehicle';
import type { Biome } from '../types';
import { filming } from '../render/film';
import { Particles } from './particles';

const P = CONFIG.particles;
const G = CONFIG.groundFx;
type Kind = keyof typeof G;
const _c = new THREE.Color();
const _d = new THREE.Color();
const _side = new THREE.Vector3();

export class DustFx {
  readonly particles: Particles;
  /** Solid bits (stones, sand grains, grass) and glowing ones (sparks, snow glitter). */
  private readonly bits: Particles;
  private readonly glow: Particles;
  biome: Biome = 'forest';
  /** Rain: spray instead of dust. */
  wet = false;
  /** Opacity (rivals ahead raise a thinner cloud, so the road stays readable). */
  alpha: number;
  /** Opacity of bits and glitter: many rivals' glitter ahead adds up to a white wall. */
  private readonly sparkle: number;
  /** Realistic look: low, short-lived powder right behind every wheel. */
  private readonly spray: Particles | null = null;
  private readonly sprayAcc = new Float32Array(4);
  private readonly acc = new Float32Array(4);
  private readonly bitAcc = new Float32Array(4);

  /** rival: thinner clouds that also vanish near the camera, so they never hide the player. */
  constructor(scene: THREE.Scene, density: number, rival = false) {
    this.alpha = P.dustAlpha * (rival ? P.dustRival : 1);
    this.sparkle = rival ? 0.4 : 1;
    this.particles = new Particles({ max: Math.max(64, Math.round(P.dustMax * density)), drag: P.dustDrag, gravity: P.dustGravity, near: rival ? [6.5, 15] : [4.5, 9.5] });
    this.bits = new Particles({ max: Math.max(40, Math.round(P.bitsMax * density)), drag: 0.5, gravity: -9.8 });
    this.glow = new Particles({ max: Math.max(30, Math.round(P.glowMax * density * (filming.on ? 2 : 1))), drag: 1.2, gravity: -5, additive: true, glitter: true });
    scene.add(this.particles.points, this.bits.points, this.glow.points);
    if (filming.on) {
      this.spray = new Particles({ max: Math.round(CONFIG.real.spray.max * (rival ? 0.4 : 1)), drag: 2.6, gravity: -3, near: [1.8, 4.2] });
      scene.add(this.spray.points);
    }
  }

  private powder(i: number, v: Vehicle, dt: number, speed: number, slip: number, ox: number, oz: number): void {
    const p = this.spray;
    if (!p) return;
    const S = CONFIG.real.spray;
    const rand = p.rand;
    let a = (this.sprayAcc[i] ?? 0) + (speed > P.dustMinSpeed ? speed * S.perMetre * (i >= 2 ? 1 : 0.55) + slip * 4 : 0) * dt * (this.sparkle < 1 ? 0.4 : 1);
    const lin = v.vel;
    while (a >= 1) {
      a -= 1;
      const k = rand();
      const c = 0.35 + 0.4 * k;
      p.emit(
        (v.wheelContactPos[i * 3] ?? 0) + (rand() - 0.5) * 0.3 - lin.x * dt * rand(),
        (v.wheelContactPos[i * 3 + 1] ?? 0) + 0.08,
        (v.wheelContactPos[i * 3 + 2] ?? 0) + (rand() - 0.5) * 0.3 - lin.z * dt * rand(),
        lin.x * c + (rand() - 0.5) * 2.2 + ox, S.up * (0.3 + rand()) * Math.min(1, speed / 22), lin.z * c + (rand() - 0.5) * 2.2 + oz,
        S.life * (0.6 + 0.8 * rand()), S.size * (0.8 + 0.8 * rand()), _d.setRGB(0.95, 0.97, 1), S.alpha * (0.5 + 0.5 * rand()), S.grow,
      );
    }
    this.sprayAcc[i] = a;
  }

  private ground(v: Vehicle, i: number): Kind {
    if (v.water > 0) return 'splash';
    if (this.wet && v.wheelGround[i] !== 'mud' && !v.wheelOffroad[i]) return 'spray';
    if ((this.biome === 'volcano' || this.biome === 'savanna') && (v.wheelOffroad[i] || v.wheelGround[i] !== 'tarmac')) return this.biome === 'volcano' ? 'ash' : 'redDust';
    if (v.wheelOffroad[i]) return this.biome === 'desert' ? 'desert' : this.biome === 'snow' ? 'deepSnow' : 'grass';
    const g = v.wheelGround[i] ?? 'gravel';
    if (g === 'sand' || (g === 'gravel' && this.biome === 'desert')) return 'desert';
    return g;
  }

  /** dt = scaled visual dt (slow-mo slows dust too). */
  update(dt: number, v: Vehicle, emit = true): void {
    const speed = Math.abs(v.speed);
    const rand = this.particles.rand;
    const lin = v.vel;
    const power = v.boosting ? 1.8 : 1;
    // A sliding tyre throws the ground out to the side it slides to
    _side.set(0, 0, 1).applyQuaternion(v.currQuat);
    const across = lin.dot(_side);
    const push = Math.abs(across) > 2.5 ? across * P.throwOut : 0;
    for (let i = 0; i < 4; i++) {
      if (!emit || !v.wheelContact[i]) {
        this.acc[i] = 0;
        this.bitAcc[i] = 0;
        continue;
      }
      const name = this.ground(v, i);
      const g = G[name];
      const slip = v.wheelSlip[i] ?? 0;
      const rear = i >= 2;
      // Water flies off all four wheels, outward from the car, from the surface and not from the bed
      const splash = name === 'splash';
      const rolling = speed > P.dustMinSpeed && (rear || splash) ? speed : 0;
      const lift = splash ? 0.35 : 0;
      const out = splash ? (i % 2 === 0 ? -1 : 1) * Math.min(6.5, speed * 0.24) : 0;
      const vl = Math.hypot(lin.x, lin.z) || 1;
      const ox = (-lin.z / vl) * out + _side.x * push * (rear ? 1 : 0.6);
      const oz = (lin.x / vl) * out + _side.z * push * (rear ? 1 : 0.6);
      const slide = Math.max(0, slip - g.minSlip);
      const x = v.wheelContactPos[i * 3] ?? 0;
      const y = v.wheelContactPos[i * 3 + 1] ?? 0;
      const z = v.wheelContactPos[i * 3 + 2] ?? 0;
      if (this.spray && (name === 'snow' || name === 'deepSnow' || name === 'ice')) this.powder(i, v, dt, speed, slide, ox * 0.5, oz * 0.5);
      let a = (this.acc[i] ?? 0) + (rolling * g.perMetre + slide * g.perSlip) * power * dt;
      while (a >= 1) {
        a -= 1;
        _c.setHex(g.a).lerp(_d.setHex(g.b), rand());
        const s = P.dustSpread * g.spread;
        this.particles.emit(
          x + (rand() - 0.5) * 0.4,
          y + 0.1 + lift,
          z + (rand() - 0.5) * 0.4,
          lin.x * P.dustCarVelShare + (rand() - 0.5) * s + ox * rand(),
          P.dustUp * g.up * (0.5 + rand()),
          lin.z * P.dustCarVelShare + (rand() - 0.5) * s + oz * rand(),
          P.dustLife * g.life * (0.6 + rand() * 0.6),
          P.dustSize * g.size * (0.7 + rand() * 0.6),
          _c,
          this.alpha * g.alpha,
          P.dustGrow * g.grow,
        );
      }
      this.acc[i] = a;
      // Bits: fans of stones / sand / grass from the driven wheels and in slides
      let b = (this.bitAcc[i] ?? 0) + (rolling * g.bitsPerMetre + slide * g.bitsPerSlip) * power * dt * (this.spray ? (this.sparkle < 1 ? 0 : CONFIG.real.spray.clods) : 1);
      const pool = g.glow ? this.glow : this.bits;
      while (b >= 1) {
        b -= 1;
        _c.setHex(g.bitsA).lerp(_d.setHex(g.bitsB), rand());
        const sp = g.bitsSpread;
        pool.emit(
          x + (rand() - 0.5) * 0.25,
          y + 0.08 + lift,
          z + (rand() - 0.5) * 0.25,
          lin.x * g.bitsCarry + (rand() - 0.5) * sp + ox * (0.4 + rand()),
          g.bitsUp * (0.35 + rand()),
          lin.z * g.bitsCarry + (rand() - 0.5) * sp + oz * (0.4 + rand()),
          g.bitsLife * (0.6 + rand() * 0.7),
          g.bitsSize * (0.6 + rand()),
          _c,
          this.sparkle,
          0,
        );
      }
      this.bitAcc[i] = b;
    }
    this.particles.update(dt);
    this.bits.update(dt);
    this.glow.update(dt);
    this.spray?.update(dt);
  }

  /** Landing or bump: a ring of whatever is on the ground (and sparks from the floor pan). */
  burst(v: Vehicle, strength: number): void {
    const rand = this.particles.rand;
    for (let i = 0; i < 4; i++) {
      const g = G[this.ground(v, i)];
      const x = v.wheelContactPos[i * 3] ?? v.currPos.x;
      const y = v.wheelContactPos[i * 3 + 1] ?? v.currPos.y;
      const z = v.wheelContactPos[i * 3 + 2] ?? v.currPos.z;
      const n = Math.round(5 + 9 * strength);
      for (let k = 0; k < n; k++) {
        const a = rand() * Math.PI * 2;
        const sp = (2 + rand() * 4) * (0.5 + strength);
        _c.setHex(g.a).lerp(_d.setHex(g.b), rand());
        this.particles.emit(x, y + 0.1, z, v.vel.x * 0.4 + Math.cos(a) * sp, 0.6 + rand() * 1.6 * strength, v.vel.z * 0.4 + Math.sin(a) * sp, P.dustLife * g.life * 0.8, P.dustSize * g.size, _c, this.alpha * Math.max(0.5, g.alpha), P.dustGrow);
      }
    }
    if (strength > 0.45) this.sparks(v.currPos.x, v.currPos.y - 0.35, v.currPos.z, v.vel.x, v.vel.z, Math.round(26 * strength));
  }

  /** Orange sparks: metal on something hard. */
  sparks(x: number, y: number, z: number, vx: number, vz: number, n: number): void {
    const rand = this.particles.rand;
    for (let k = 0; k < n; k++) {
      _c.setHex(0xffd27a).lerp(_d.setHex(0xff6a1a), rand());
      this.glow.emit(x + (rand() - 0.5) * 0.8, y, z + (rand() - 0.5) * 0.8, vx * 0.6 + (rand() - 0.5) * 7, 1 + rand() * 4, vz * 0.6 + (rand() - 0.5) * 7, 0.25 + rand() * 0.45, 0.07 + rand() * 0.06, _c, 1, 0);
    }
  }

  clear(): void {
    this.particles.clear();
    this.bits.clear();
    this.glow.clear();
    this.spray?.clear();
    this.acc.fill(0);
    this.bitAcc.fill(0);
  }

  dispose(): void {
    this.particles.dispose();
    this.bits.dispose();
    this.glow.dispose();
    this.spray?.dispose();
  }
}
