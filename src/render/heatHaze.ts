// Hot air over the desert: the picture shimmers in a narrow band at the horizon. Uses the frame that the speed
// blur has copied anyway. High quality, clear desert days, off with "reduce motion".
import * as THREE from 'three';

const vert = /* glsl */ `
uniform float uAt;
varying vec2 vUv;
void main() { vUv = vec2(position.x * 0.5 + 0.5, uAt + position.y * 0.05); gl_Position = vec4(position.x, vUv.y * 2.0 - 1.0, 0.0, 1.0); }`;
const frag = /* glsl */ `
uniform sampler2D tFrame; uniform float uTime; uniform float uAt;
varying vec2 vUv;
void main() {
  float d = (vUv.y - uAt) / 0.05;
  float k = (1.0 - smoothstep(0.35, 1.0, abs(d)));
  float w = sin(vUv.y * 420.0 + uTime * 5.0) + 0.6 * sin(vUv.y * 250.0 - uTime * 3.4 + vUv.x * 14.0);
  vec2 o = vec2(w * 0.0011, 0.0012 * sin(vUv.x * 90.0 + uTime * 4.0)) * k;
  gl_FragColor = vec4(texture2D(tFrame, vUv + o).rgb, k);
}`;

const _d = new THREE.Vector3();

export class HeatHaze {
  private readonly scene = new THREE.Scene();
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tFrame: { value: null }, uTime: { value: 0 }, uAt: { value: 0.5 } } });
  private readonly geo = new THREE.PlaneGeometry(2, 2);

  constructor() {
    const m = new THREE.Mesh(this.geo, this.mat);
    m.frustumCulled = false;
    this.scene.add(m);
  }

  render(renderer: THREE.WebGLRenderer, frame: THREE.Texture, camera: THREE.Camera, time: number): void {
    // Where the level line of sight is on the screen
    camera.getWorldDirection(_d);
    const l = Math.hypot(_d.x, _d.z);
    if (l < 0.5) return;
    _d.set(_d.x / l, 0, _d.z / l).multiplyScalar(500).add(camera.position).project(camera);
    const at = _d.y * 0.5 + 0.5 + 0.012;
    if (at < 0 || at > 1) return;
    const u = this.mat.uniforms;
    if (u['tFrame']) u['tFrame'].value = frame;
    if (u['uTime']) u['uTime'].value = time;
    if (u['uAt']) u['uAt'].value = at;
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(this.scene, this.cam);
    renderer.autoClear = auto;
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}
