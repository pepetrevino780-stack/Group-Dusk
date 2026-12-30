// Weather in the air around the camera: falling snow, drifting leaves, blowing sand. Fixed in the
// world and wrapped round the camera in the shader, so it also streams past at speed. One draw call.
import * as THREE from 'three';
import { filmed } from '../render/film';
import { CONFIG } from '../config';
import { mulberry32 } from '../core/rng';
import { POINT_SCALE } from '../render/pointScale';
import type { Biome } from '../types';

const A = CONFIG.ambience;

const vert = /* glsl */ `
attribute vec4 aSeed;
uniform vec3 uCam; uniform float uTime; uniform vec3 uBox; uniform vec3 uWind; uniform float uSway; uniform float uSize; uniform float uScale;
varying float vA; varying float vT;
void main() {
  vec3 p = aSeed.xyz * uBox + uWind * uTime * (0.7 + 0.6 * aSeed.w);
  p.x += sin(uTime * 1.3 + aSeed.w * 40.0) * uSway;
  p.z += cos(uTime * 1.1 + aSeed.w * 57.0) * uSway;
  p = uCam + mod(p - uCam, uBox) - uBox * 0.5;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float d = -mv.z;
  vA = smoothstep(0.8, 3.0, d) * (1.0 - smoothstep(uBox.x * 0.32, uBox.x * 0.5, d));
  vT = aSeed.w;
  gl_PointSize = clamp(uSize * (0.6 + 0.8 * aSeed.w) * uScale / max(0.5, d), 1.0, 0.05 * uScale);
  gl_Position = projectionMatrix * mv;
}`;
const frag = /* glsl */ `
uniform vec3 uColA; uniform vec3 uColB; uniform float uAlpha; uniform float uLeaf; uniform float uTime;
varying float vA; varying float vT;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float a = uTime * 2.0 * (vT - 0.5) * 3.0 + vT * 6.0;
  c = mat2(cos(a), -sin(a), sin(a), cos(a)) * c;
  c.y *= mix(1.0, 1.8 + 1.4 * abs(sin(uTime * 3.0 + vT * 30.0)), uLeaf); // leaves tumble
  float r = length(c) * 2.0;
  if (r > 1.0) discard;
  gl_FragColor = vec4(mix(uColA, uColB, vT), uAlpha * vA * mix(1.0 - r, 1.0, uLeaf));
}`;

export class Ambience {
  readonly points: THREE.Points;
  private readonly geo = new THREE.BufferGeometry();
  private readonly mat: THREE.ShaderMaterial;
  private readonly cam = new THREE.Vector3();

  constructor(scene: THREE.Scene, biome: Biome, density: number) {
    const look = A[biome];
    const n = Math.round(look.count * density);
    const rand = mulberry32(0xa1b1e);
    const seed = new Float32Array(n * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = rand();
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    this.mat = filmed(new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uCam: { value: this.cam },
        uTime: { value: 0 },
        uBox: { value: new THREE.Vector3(A.boxM, A.boxHighM, A.boxM) },
        uWind: { value: new THREE.Vector3(...look.wind) },
        uSway: { value: look.sway },
        uSize: { value: look.size },
        uScale: POINT_SCALE,
        uColA: { value: new THREE.Color(look.a) },
        uColB: { value: new THREE.Color(look.b) },
        uAlpha: { value: look.alpha },
        uLeaf: { value: look.leaf },
      },
    }));
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 15;
    scene.add(this.points);
  }

  update(dt: number, cam: THREE.Vector3): void {
    this.cam.copy(cam);
    const t = this.mat.uniforms['uTime'];
    if (t) t.value = (t.value as number) + dt;
  }

  dispose(): void {
    this.points.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}
