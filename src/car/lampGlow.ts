// Soft glow in front of the head and tail lamps (additive sprites, one draw call per car).
import * as THREE from 'three';
import { filmed } from '../render/film';
import { CONFIG } from '../config';
import { POINT_SCALE } from '../render/pointScale';
import type { P3 } from './bodyShape';

const G = CONFIG.carModel.glow;

const vert = /* glsl */ `
attribute float aSize;
attribute vec3 aColor;
uniform float uScale;
varying vec3 vColor;
void main() {
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  // Glow only faces the way the lamp points (local +-x).
  vec3 n = normalize((modelViewMatrix * vec4(sign(position.x), 0.0, 0.0, 0.0)).xyz);
  float facing = clamp(dot(n, normalize(-mv.xyz)) * 1.6, 0.0, 1.0);
  gl_PointSize = min(0.42 * uScale, aSize * facing * uScale / max(0.1, -mv.z));
  gl_Position = projectionMatrix * mv;
  gl_Position.z -= 0.0006 * gl_Position.w;
}`;

const frag = /* glsl */ `
varying vec3 vColor;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = max(0.0, 1.0 - r);
  gl_FragColor = vec4(vColor * a * a, 1.0);
}`;

export class LampGlow {
  readonly points: THREE.Points;
  private readonly geo = new THREE.BufferGeometry();
  private readonly mat: THREE.ShaderMaterial;
  private readonly size: THREE.BufferAttribute;
  private readonly frontCount: number;

  constructor(lamps: { front: P3[]; rear: P3[] }) {
    const all = [...lamps.front, ...lamps.rear];
    this.frontCount = lamps.front.length;
    const col: number[] = [];
    const c = new THREE.Color();
    all.forEach((_, i) => {
      c.setHex(i < this.frontCount ? G.frontColor : G.rearColor).multiplyScalar(G.alpha);
      col.push(c.r, c.g, c.b);
    });
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute(all.flat(), 3));
    this.geo.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
    this.size = new THREE.Float32BufferAttribute(all.map((_, i) => (i < this.frontCount ? G.front : G.rear)), 1);
    this.geo.setAttribute('aSize', this.size);
    this.mat = filmed(new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uScale: POINT_SCALE } }));
    this.points = new THREE.Points(this.geo, this.mat);
  }

  setBrake(on: boolean): void {
    const s = on ? G.brake : G.rear;
    if (this.size.getX(this.frontCount) === Math.fround(s)) return;
    for (let i = this.frontCount; i < this.size.count; i++) this.size.setX(i, s);
    this.size.needsUpdate = true;
  }

  /** Only the first n front lamps glow (they are switched on one after another). */
  setFrontLit(n: number, size = 1): void {
    for (let i = 0; i < this.frontCount; i++) this.size.setX(i, i < n ? G.front * size : 0);
    this.size.needsUpdate = true;
  }

  dispose(): void {
    this.points.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}
