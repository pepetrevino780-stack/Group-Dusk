// Air streaks: thin light lines hanging in the world around the camera. They stand still while the
// car rushes past, so they stretch and fly by faster the faster you go. One draw call, no per-frame
// allocation; the box of streaks wraps around the camera in the vertex shader.
import * as THREE from 'three';
import { filmed } from '../render/film';
import { CONFIG } from '../config';
import { mulberry32 } from '../core/rng';

const W = CONFIG.speedFx.streaks;

const vert = /* glsl */ `
attribute vec3 aSeed; attribute vec2 aCorner;
uniform vec3 uCam; uniform vec3 uVel; uniform float uAmount; uniform vec3 uBox; uniform float uWidth; uniform float uStretch;
varying float vA;
void main() {
  // Fixed world position, repeated every uBox metres, folded into the box around the camera.
  vec3 w = uCam + mod(aSeed * uBox - uCam, uBox) - uBox * 0.5;
  vec3 dir = normalize(uVel + vec3(1e-4, 0.0, 0.0));
  vec4 a = viewMatrix * vec4(w, 1.0);
  vec4 b = viewMatrix * vec4(w - dir * uStretch * length(uVel), 1.0);
  vec4 p = mix(a, b, aCorner.x);
  vec2 along = normalize(b.xy / min(-0.3, b.z) - a.xy / min(-0.3, a.z) + vec2(1e-5, 0.0));
  p.xy += vec2(-along.y, along.x) * aCorner.y * uWidth;
  // Keep the middle of the view clear, fade near and far.
  float off = length((mix(a, b, 0.5)).xy) / max(0.5, -a.z);
  vA = uAmount * smoothstep(0.25, 0.8, off) * smoothstep(1.0, 3.0, -a.z) * (1.0 - smoothstep(uBox.x * 0.3, uBox.x * 0.5, -a.z)) * (1.0 - aCorner.x);
  if (max(a.z, b.z) > -0.4) vA = 0.0;
  gl_Position = vA > 0.002 ? projectionMatrix * p : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const frag = /* glsl */ `
uniform vec3 uColor; varying float vA;
void main() { gl_FragColor = vec4(uColor, vA); }`;

const warm = new THREE.Color(W.color);
const cold = new THREE.Color(0x9feaf4);

export class WindStreaks {
  readonly mesh: THREE.Mesh;
  private readonly geo = new THREE.BufferGeometry();
  private readonly mat: THREE.ShaderMaterial;
  private readonly cam = new THREE.Vector3();
  private readonly vel = new THREE.Vector3();
  private readonly tint = new THREE.Color(W.color);
  private amount = 0;

  constructor(scene: THREE.Scene, density: number) {
    const n = Math.round(W.count * density);
    const rand = mulberry32(0x57e4);
    const seed = new Float32Array(n * 12);
    const corner = new Float32Array(n * 8);
    const idx: number[] = [];
    for (let i = 0; i < n; i++) {
      const s = [rand(), rand(), rand()];
      for (let v = 0; v < 4; v++) {
        seed.set(s, i * 12 + v * 3);
        corner[i * 8 + v * 2] = v >> 1;
        corner[i * 8 + v * 2 + 1] = v & 1 ? 1 : -1;
      }
      const o = i * 4;
      idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3);
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 12), 3));
    this.geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    this.geo.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2));
    this.geo.setIndex(idx);
    this.mat = filmed(new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uCam: { value: this.cam },
        uVel: { value: this.vel },
        uAmount: { value: 0 },
        uBox: { value: new THREE.Vector3(W.boxM, W.boxHighM, W.boxM) },
        uWidth: { value: W.widthM },
        uStretch: { value: W.stretchS },
        uColor: { value: this.tint },
      },
    }));
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** level 0..1 (speed feel); vel = car velocity (world); tow = slipstream 0..1. */
  update(dt: number, cam: THREE.Vector3, vel: THREE.Vector3, level: number, tow = 0): void {
    this.amount += (level - this.amount) * (1 - Math.exp(-W.damp * dt));
    this.mesh.visible = this.amount > 0.01;
    if (!this.mesh.visible) return;
    this.cam.copy(cam);
    this.vel.copy(vel);
    const u = this.mat.uniforms['uAmount'];
    if (u) u.value = this.amount * W.alpha;
    this.tint.lerpColors(warm, cold, tow); // in a slipstream the air turns to its colour
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}
