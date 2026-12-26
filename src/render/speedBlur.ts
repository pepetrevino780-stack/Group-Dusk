// Radial blur at the edges of the screen at high speed. The finished frame is copied once and drawn
// back over the edges only, so the centre (road, rivals) stays sharp and colours do not change.
// High quality only; off with "reduce motion".
import * as THREE from 'three';
import { CONFIG } from '../config';

const B = CONFIG.speedFx.blur;

const vert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const frag = /* glsl */ `
uniform sampler2D tFrame; uniform float uAmount; uniform vec2 uCentre; uniform float uAspect;
varying vec2 vUv;
void main() {
  vec2 d = vUv - uCentre;
  float r = length(d * vec2(uAspect, 1.0)) / (0.5 * uAspect);
  float k = smoothstep(${B.clearRadius.toFixed(2)}, 1.05, r) * uAmount;
  if (k < 0.01) discard;
  vec3 c = vec3(0.0);
  // Fixed per-pixel offset hides the steps between samples.
  float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  for (int i = 0; i < ${B.samples}; i++) {
    float t = (float(i) + j) / float(${B.samples});
    c += texture2D(tFrame, vUv - d * t * k * ${B.length.toFixed(3)}).rgb;
  }
  c /= float(${B.samples});
  gl_FragColor = vec4(c * (1.0 - ${B.darken.toFixed(2)} * k), min(1.0, k * 2.5));
}`;

export class SpeedBlur {
  private frame: THREE.FramebufferTexture | null = null;
  private readonly scene = new THREE.Scene();
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly geo = new THREE.BufferGeometry();
  private readonly mat: THREE.ShaderMaterial;
  private readonly size = new THREE.Vector2();

  constructor() {
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: { tFrame: { value: null }, uAmount: { value: 0 }, uCentre: { value: new THREE.Vector2(0.5, B.centreY) }, uAspect: { value: 1.7 } },
    });
    const m = new THREE.Mesh(this.geo, this.mat);
    m.frustumCulled = false;
    this.scene.add(m);
  }

  /** Copies what is on the screen: for the blur, the bloom and the mirror on wet roads. */
  grab(renderer: THREE.WebGLRenderer): THREE.FramebufferTexture {
    renderer.getDrawingBufferSize(this.size);
    const w = this.size.x;
    const h = this.size.y;
    if (!this.frame || this.frame.image.width !== w || this.frame.image.height !== h) {
      this.frame?.dispose();
      this.frame = new THREE.FramebufferTexture(w, h);
      this.frame.minFilter = THREE.LinearFilter;
      this.frame.magFilter = THREE.LinearFilter;
    }
    renderer.copyFramebufferToTexture(this.frame);
    return this.frame;
  }

  /** The copy itself, or null before the first grab. */
  get picture(): THREE.FramebufferTexture | null {
    return this.frame;
  }

  /** Draws the rushing edges from the last grab. */
  render(renderer: THREE.WebGLRenderer, amount: number): void {
    if (amount < 0.02 || !this.frame) return;
    const w = this.size.x;
    const h = this.size.y;
    const u = this.mat.uniforms;
    if (u['tFrame']) u['tFrame'].value = this.frame;
    if (u['uAmount']) u['uAmount'].value = amount;
    if (u['uAspect']) u['uAspect'].value = w / Math.max(1, h);
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(this.scene, this.cam);
    renderer.autoClear = auto;
  }

  dispose(): void {
    this.frame?.dispose();
    this.geo.dispose();
    this.mat.dispose();
  }
}
