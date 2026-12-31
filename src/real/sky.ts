// Evening sky of the real look: gradient, lit clouds and a small sun, all worked out per pixel; a ring of steep, snowy
// mountains on the horizon; and the light both throw on the world (an environment map made from them).
import * as THREE from 'three';
import { CONFIG } from '../config';
import { fbm2, smoothstep, valueNoise2 } from '../core/noise';
import { realNoise } from './noise';

const R = CONFIG.real;

const skyVert = /* glsl */ `
varying vec3 vDir;
void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;

/** The colour of the empty sky; shared with the haze on everything far away. */
export const AIR = /* glsl */ `
vec3 airColor(vec3 d, vec3 sun) {
  float h = max(d.y, 0.0);
  float to = clamp(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(sun.x, 0.0, sun.z))) * 0.5 + 0.5, 0.0, 1.0);
  vec3 low = mix(vec3(0.5, 0.53, 0.64), vec3(1.25, 0.93, 0.64), to * to * to);
  vec3 mid = mix(vec3(0.3, 0.4, 0.62), vec3(0.62, 0.6, 0.66), to * to);
  vec3 top = vec3(0.09, 0.19, 0.42);
  vec3 c = mix(low, mid, smoothstep(0.0, 0.22, h));
  c = mix(c, top, smoothstep(0.12, 0.85, h));
  float a = max(dot(d, sun), 0.0);
  return c + vec3(1.6, 0.85, 0.4) * (0.35 * pow(a, 24.0) + 0.16 * pow(a, 5.0));
}`;

const skyFrag = /* glsl */ `
uniform sampler2D uNoise; uniform vec3 uSunW; uniform float uTime; uniform float uDisc;
varying vec3 vDir;
${AIR}
float cover(vec2 p) {
  float a = texture2D(uNoise, p * 0.21).r;
  float b = texture2D(uNoise, p * vec2(0.62, 0.8) + 0.31).r;
  float c = texture2D(uNoise, p * 2.3 + 0.7).g;
  return a * 0.62 + b * 0.27 + c * 0.11;
}
void main() {
  vec3 d = normalize(vDir);
  vec3 col = airColor(d, uSunW);
  if (d.y > 0.0) {
    vec2 p = d.xz / (d.y + 0.16) * vec2(0.55, 0.75) + vec2(uTime * 0.0016, 0.0);
    float n = cover(p);
    float thick = smoothstep(0.5, 0.74, n);
    // Toward the sun the cloud is thinner or thicker: which side of it is lit
    vec2 s = normalize(uSunW.xz) * 0.09;
    float lit = clamp((n - cover(p + s)) * 5.0 + 0.55, 0.0, 1.0);
    float to = pow(max(dot(d, uSunW), 0.0), 6.0);
    vec3 warm = mix(vec3(1.05, 0.72, 0.6), vec3(2.4, 1.5, 0.85), to);
    vec3 shade = mix(vec3(0.27, 0.29, 0.42), vec3(0.6, 0.42, 0.4), to);
    vec3 cloud = mix(shade, warm, lit * (1.0 - 0.35 * thick));
    float a = thick * smoothstep(0.02, 0.16, d.y) * 0.9;
    col = mix(col, cloud, a);
    col += vec3(1.8, 1.0, 0.5) * to * 0.4 * smoothstep(0.4, 0.55, n) * (1.0 - thick);
  }
  float a = acos(clamp(dot(d, uSunW), -1.0, 1.0));
  col += vec3(22.0, 14.0, 7.0) * smoothstep(0.022, 0.014, a) * uDisc;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const hillVert = /* glsl */ `
varying vec3 vN; varying vec3 vP;
void main() {
  vN = normal; vP = position;
  vec4 q = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position = q.xyww;
}`;
const hillFrag = /* glsl */ `
uniform sampler2D uNoise; uniform vec3 uSunW; uniform vec3 uSunC;
varying vec3 vN; varying vec3 vP;
${AIR}
void main() {
  vec3 d = normalize(vP);
  float dist = length(vP.xz);
  vec3 n = normalize(vN);
  vec2 p = vP.xz * 0.0016;
  float e = 0.006;
  // Gullies run down the slope
  float a = texture2D(uNoise, p * 1.7).g + 0.6 * texture2D(uNoise, p * 5.3).g + 0.3 * texture2D(uNoise, p * 15.0).g;
  float ax = texture2D(uNoise, (p + vec2(e, 0.0)) * 1.7).g + 0.6 * texture2D(uNoise, (p + vec2(e, 0.0)) * 5.3).g;
  float az = texture2D(uNoise, (p + vec2(0.0, e)) * 1.7).g + 0.6 * texture2D(uNoise, (p + vec2(0.0, e)) * 5.3).g;
  float a0 = texture2D(uNoise, p * 1.7).g + 0.6 * texture2D(uNoise, p * 5.3).g;
  n = normalize(n - vec3(ax - a0, 0.0, az - a0) * 1.1);
  float snow = smoothstep(0.42, 0.62, n.y + (a - 0.95) * 0.3);
  vec3 rock = mix(vec3(0.17, 0.13, 0.115), vec3(0.36, 0.28, 0.235), texture2D(uNoise, vec2(p.x + p.y, vP.y * 0.004) * 3.0).r);
  vec3 col = mix(rock, vec3(0.84, 0.88, 0.95), snow);
  float l = max(dot(n, uSunW), 0.0);
  col *= uSunC * l * 0.5 + vec3(0.24, 0.31, 0.48) * (0.6 + 0.4 * n.y);
  // Air between: thicker toward the foot and with distance
  float air = 1.0 - exp(-dist * 0.00012 * (1.0 + 2.2 * exp(-max(vP.y, 0.0) * 0.006)));
  col = mix(col, airColor(normalize(vec3(d.x, 0.03, d.z)), uSunW) * 0.92, clamp(air, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Ridges: high where two slopes meet. */
function ridge(x: number, y: number, seed: number): number {
  let sum = 0;
  let amp = 1;
  let w = 1;
  let f = 1;
  for (let o = 0; o < 6; o++) {
    const n = 1 - Math.abs(valueNoise2(x * f, y * f, seed + o * 71));
    const v = n * n * w;
    sum += v * amp;
    w = Math.min(1, v * 1.9);
    amp *= 0.52;
    f *= 2.07;
  }
  return sum / 2;
}

/** Ring of mountains (metres round the camera), farthest first so nearer ones cover them. */
export function mountainRing(seed: number): THREE.BufferGeometry {
  const around = 540;
  const rows = 34;
  const near = 1500;
  const far = 5200;
  const pos = new Float32Array((around + 1) * (rows + 1) * 3);
  const h = (x: number, z: number): number => {
    const r = Math.hypot(x, z);
    const a = Math.atan2(z, x);
    // Passes between the massifs
    const mass = 0.42 + 0.58 * smoothstep(-0.35, 0.4, valueNoise2(Math.cos(a) * 2.1 + 9, Math.sin(a) * 2.1 + 4, seed + 5));
    const up = smoothstep(near, near + 1500, r);
    return -60 + up * mass * (1500 * ridge(x * 0.00062, z * 0.00062, seed) + 130 * fbm2(x * 0.004, z * 0.004, seed + 9, 4)) - 40 * (1 - up);
  };
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= around; i++) {
    const r = far - (far - near) * (j / rows) ** 0.85;
    const a = (i / around) * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    pos.set([x, h(x, z), z], (j * (around + 1) + i) * 3);
  }
  const idx: number[] = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < around; i++) {
    const a = j * (around + 1) + i;
    const b = a + around + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  // One seam, and all of them up
  for (let j = 0; j <= rows; j++) {
    const a = j * (around + 1);
    const b = a + around;
    n.setXYZ(b, n.getX(a), n.getY(a), n.getZ(a));
  }
  for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}

export class RealSky {
  readonly group = new THREE.Group();
  readonly sunDir = new THREE.Vector3();
  readonly sunColor = new THREE.Color(R.sun.color).multiplyScalar(R.sun.power);
  private readonly sky: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly hills: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private env: THREE.WebGLRenderTarget | null = null;

  constructor(seed: number) {
    const el = (R.sun.elevationDeg * Math.PI) / 180;
    const az = (R.sun.azimuthDeg * Math.PI) / 180;
    this.sunDir.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
    const uniforms = { uNoise: { value: realNoise() }, uSunW: { value: this.sunDir }, uSunC: { value: this.sunColor }, uTime: { value: 0 }, uDisc: { value: 1 } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(600, 48, 24), new THREE.ShaderMaterial({ vertexShader: skyVert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false, fog: false, uniforms }));
    this.hills = new THREE.Mesh(mountainRing(seed), new THREE.ShaderMaterial({ vertexShader: hillVert, fragmentShader: hillFrag, side: THREE.DoubleSide, depthWrite: false, fog: false, uniforms }));
    // Last of all solid things: only where nothing stands in front
    this.sky.renderOrder = 8;
    this.hills.renderOrder = 9;
    this.sky.frustumCulled = this.hills.frustumCulled = false;
    this.group.name = 'real_sky';
    this.group.add(this.sky, this.hills);
  }

  /** Sky, mountains and white ground as light from all sides and as what paint and ice mirror. */
  light(renderer: THREE.WebGLRenderer): THREE.Texture {
    const scene = new THREE.Scene();
    const ground = new THREE.Mesh(new THREE.CircleGeometry(900, 24).rotateX(-Math.PI / 2).translate(0, -30, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.42, 0.43, 0.52), fog: false }));
    const parent = this.group.parent;
    const u = this.sky.material.uniforms;
    if (u['uDisc']) u['uDisc'].value = 0;
    scene.add(this.group, ground);
    const pmrem = new THREE.PMREMGenerator(renderer);
    this.env?.dispose();
    this.env = pmrem.fromScene(scene, 0, 1, 9000);
    pmrem.dispose();
    if (u['uDisc']) u['uDisc'].value = 1;
    ground.geometry.dispose();
    ground.material.dispose();
    this.group.removeFromParent();
    parent?.add(this.group);
    return this.env.texture;
  }

  update(dt: number, camera: THREE.Vector3): void {
    this.group.position.copy(camera);
    const t = this.sky.material.uniforms['uTime'];
    if (t) t.value += dt;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.env?.dispose();
    for (const m of [this.sky, this.hills]) {
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}
