// Dusk gradient sky with a striped low sun (gradient shader, not an HDRI — section 12.1).
import * as THREE from 'three';
import { CONFIG } from '../config';

export interface SkyPalette {
  top: number;
  mid: number;
  horizon: number;
  ground: number;
  sun: number;
}

const vert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww; // always at the far plane
}`;

const frag = /* glsl */ `
uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHorizon; uniform vec3 uGround; uniform vec3 uSun;
uniform vec3 uSunDir; uniform float uSunSize; uniform float uStripes;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col;
  if (h > 0.0) {
    float t1 = smoothstep(0.0, 0.18, h);
    float t2 = smoothstep(0.18, 0.75, h);
    col = mix(mix(uHorizon, uMid, t1), uTop, t2);
  } else {
    col = mix(uHorizon * 0.55, uGround, smoothstep(0.0, -0.25, h));
  }
  float a = acos(clamp(dot(d, uSunDir), -1.0, 1.0));
  // glow
  col += uSun * 0.55 * exp(-a * 6.0);
  // striped disc: stripes only in the lower half, getting thicker toward the horizon
  if (a < uSunSize) {
    float v = (d.y - uSunDir.y) / uSunSize; // -1 bottom .. 1 top
    float stripe = 1.0;
    if (v < 0.15) {
      float s = fract((v + 1.0) * uStripes * 0.5);
      float gap = mix(0.45, 0.08, clamp((v + 1.0) / 1.15, 0.0, 1.0));
      stripe = step(gap, s);
    }
    vec3 sunCol = mix(uSun, vec3(1.0, 0.55, 0.4) * uSun, clamp(-v, 0.0, 1.0) * 0.6);
    col = mix(col, sunCol * 1.25, stripe * smoothstep(uSunSize, uSunSize * 0.97, a));
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export class Sky {
  readonly mesh: THREE.Mesh;
  private readonly mat: THREE.ShaderMaterial;
  private readonly sunDir = new THREE.Vector3();

  constructor() {
    const el = (CONFIG.sky.sunElevationDeg * Math.PI) / 180;
    // Sun sits low behind the starting straight (stages start heading +X, so the sun is at -X
    // and the camera, which trails the car, faces away from it -> long shadows ahead).
    this.sunDir.set(-Math.cos(el), Math.sin(el), 0.25).normalize();
    this.mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new THREE.Color() },
        uMid: { value: new THREE.Color() },
        uHorizon: { value: new THREE.Color() },
        uGround: { value: new THREE.Color() },
        uSun: { value: new THREE.Color() },
        uSunDir: { value: this.sunDir },
        uSunSize: { value: (CONFIG.sky.sunSizeDeg * Math.PI) / 180 },
        uStripes: { value: CONFIG.sky.sunStripes },
      },
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(CONFIG.render.far * 0.9, 32, 16), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
  }

  setPalette(p: SkyPalette): void {
    const u = this.mat.uniforms;
    (u['uTop']?.value as THREE.Color).setHex(p.top);
    (u['uMid']?.value as THREE.Color).setHex(p.mid);
    (u['uHorizon']?.value as THREE.Color).setHex(p.horizon);
    (u['uGround']?.value as THREE.Color).setHex(p.ground);
    (u['uSun']?.value as THREE.Color).setHex(p.sun);
  }

  /** Point the sun along a heading (yaw of the stage's main direction) so it sits behind the camera. */
  setSunYaw(yaw: number): void {
    const el = (CONFIG.sky.sunElevationDeg * Math.PI) / 180;
    // Behind the car = opposite of the heading direction.
    this.sunDir.set(-Math.cos(yaw) * Math.cos(el), Math.sin(el), Math.sin(yaw) * Math.cos(el)).normalize();
  }

  getSunDirection(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.sunDir);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
