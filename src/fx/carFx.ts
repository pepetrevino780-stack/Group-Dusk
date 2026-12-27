// Exhaust: pops when lifting off, a long blue-violet flame on nitro.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { Vehicle } from '../car/vehicle';
import { Particles } from './particles';

const F = CONFIG.speedFx.flame;
const _c = new THREE.Color();
const _p = new THREE.Vector3();
const _back = new THREE.Vector3();

const jetVert = /* glsl */ `
varying float vT; varying vec3 vN; varying vec3 vE;
void main() {
  vT = uv.y; // 0 at the tailpipe, 1 at the tip
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalMatrix * normal; vE = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const jetFrag = /* glsl */ `
uniform float uTime; uniform float uAmt; uniform vec3 uHot; uniform vec3 uCool;
varying float vT; varying vec3 vN; varying vec3 vE;
void main() {
  // Bright in the middle, soft at the rim; shock rings run down the flame.
  float core = pow(abs(dot(normalize(vN), normalize(vE))), 1.2);
  float rings = 0.8 + 0.2 * sin(vT * 26.0 - uTime * 60.0);
  float a = (1.0 - vT) * (0.35 + core) * rings * uAmt;
  gl_FragColor = vec4(mix(uHot, uCool, smoothstep(0.0, 0.7, vT)) * 2.4, min(1.0, a * 1.7));
}`;

/** Two nitro jets that ride on a drawn car: the player's or a rival's. */
export class NitroJets {
  private readonly jets = new THREE.Group();
  private readonly jetGeo: THREE.ConeGeometry;
  private readonly jetMats: THREE.ShaderMaterial[] = [];
  private readonly rand: () => number;
  private amt = 0;
  private time = 0;

  constructor(rand: () => number) {
    this.rand = rand;
    this.jetGeo = new THREE.ConeGeometry(1, 1, 14, 1, true);
    this.jetGeo.translate(0, 0.5, 0).rotateZ(Math.PI / 2); // base at the pipe, tip backwards (-x)
    for (const [hot, cool] of [[0x5ab4ff, 0x7a3aff], [0xffffff, 0x6fd0ff]] as const) {
      this.jetMats.push(
        new THREE.ShaderMaterial({
          vertexShader: jetVert,
          fragmentShader: jetFrag,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: { uTime: { value: 0 }, uAmt: { value: 0 }, uHot: { value: new THREE.Color(hot) }, uCool: { value: new THREE.Color(cool) } },
        }),
      );
    }
    for (const side of [1, -1]) {
      for (const m of this.jetMats) {
        const j = new THREE.Mesh(this.jetGeo, m);
        j.renderOrder = 6; // over the dust
        j.userData['side'] = side;
        j.userData['inner'] = m === this.jetMats[1];
        this.jets.add(j);
      }
    }
    this.jets.visible = false;
  }

  /** exhaust: tailpipe in chassis space; root: the drawn car. */
  update(dt: number, on: boolean, root: THREE.Object3D, exhaust: readonly [number, number, number]): void {
    this.amt += ((on ? 1 : 0) - this.amt) * Math.min(1, dt * (on ? 16 : 9));
    this.jets.visible = this.amt > 0.03;
    if (!this.jets.visible) return;
    if (this.jets.parent !== root) root.add(this.jets);
    this.time = (this.time + dt) % 100;
    for (const m of this.jetMats) {
      if (m.uniforms['uTime']) m.uniforms['uTime'].value = this.time;
      if (m.uniforms['uAmt']) m.uniforms['uAmt'].value = this.amt;
    }
    const J = F.jet;
    for (const j of this.jets.children) {
      const inner = j.userData['inner'] === true;
      const flick = 0.85 + this.rand() * 0.3;
      j.position.set(exhaust[0] + 0.02, exhaust[1], exhaust[2] * (j.userData['side'] as number));
      const r = J.radiusM * (inner ? 0.55 : 1);
      j.scale.set(J.lengthM * (inner ? 0.55 : 1) * flick * (0.3 + 0.7 * this.amt), r, r);
    }
  }

  clear(): void {
    this.amt = 0;
    this.jets.visible = false;
  }

  dispose(): void {
    this.jets.removeFromParent();
    this.jetGeo.dispose();
    for (const m of this.jetMats) m.dispose();
  }
}

export class CarFx {
  private readonly flame: Particles;
  private lastThrottle = 0;
  private acc = 0;
  private readonly jets: NitroJets;

  constructor(scene: THREE.Scene) {
    this.flame = new Particles({ max: F.max, drag: 3, gravity: 0, additive: true });
    scene.add(this.flame.points);
    this.jets = new NitroJets(this.flame.rand);
  }

  /** exhaust: tailpipe in chassis space; root: the drawn car. */
  update(dt: number, v: Vehicle, root: THREE.Object3D, exhaust: readonly [number, number, number]): void {
    // Lift off at high revs: a pop from the exhaust.
    if (this.lastThrottle > 0.7 && v.throttle < 0.2 && v.rpmNorm > F.minRpm && this.flame.rand() < F.chance) this.pop(v, root, exhaust);
    this.lastThrottle = v.throttle;
    if (v.boosting) {
      const rand = this.flame.rand;
      _back.set(-1, 0, 0).transformDirection(root.matrixWorld);
      this.acc += F.nitroRate * dt;
      while (this.acc >= 1) {
        this.acc -= 1;
        for (const side of [1, -1]) {
          const t = rand();
          _p.set(exhaust[0] - 0.05 - t * 0.75, exhaust[1] + 0.02, exhaust[2] * side).applyMatrix4(root.matrixWorld);
          _c.setHex(t < 0.35 ? 0xbfe8ff : t < 0.7 ? 0x4aa8ff : 0x8a4aff);
          const s = 7 + rand() * 5;
          this.flame.emit(_p.x, _p.y, _p.z, v.vel.x + _back.x * s, v.vel.y, v.vel.z + _back.z * s, 0.05 + rand() * 0.07, 0.34 * (1.15 - t * 0.7), _c, 0.85, -0.6);
        }
      }
    } else this.acc = 0;
    this.jets.update(dt, v.boosting, root, exhaust);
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
    this.flame.clear();
    this.jets.clear();
    this.acc = 0;
    this.lastThrottle = 0;
  }

  dispose(): void {
    this.jets.dispose();
    this.flame.dispose();
  }
}
