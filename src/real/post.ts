// The camera of the real look: the scene is drawn with its full brightness range and its depth, then gets contact
// shadows, motion blur (every car keeps its own), sun rays, glow, and is developed like film.
import * as THREE from 'three';
import { CONFIG } from '../config';
import { realNoise } from './noise';

const P = CONFIG.real.post;
/** Cars that are followed by the motion blur. */
export const REAL_CARS = 9;

const vert = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DEPTH = /* glsl */ `
uniform sampler2D tDepth; uniform mat4 uInvProj; uniform vec2 uNearFar;
float viewZ(vec2 uv) { float d = texture2D(tDepth, uv).x; return (uNearFar.x * uNearFar.y) / ((uNearFar.y - uNearFar.x) * d - uNearFar.y); }
vec3 viewPos(vec2 uv) { float z = viewZ(uv); vec4 r = uInvProj * vec4(uv * 2.0 - 1.0, 0.5, 1.0); r.xyz /= r.w; return r.xyz * (z / r.z); }`;

const aoFrag = /* glsl */ `
varying vec2 vUv; uniform vec2 uTexel; uniform float uScale;
${DEPTH}
void main() {
  vec3 p = viewPos(vUv);
  if (-p.z > 160.0) { gl_FragColor = vec4(1.0); return; }
  vec3 r = viewPos(vUv + vec2(uTexel.x, 0.0)), l = viewPos(vUv - vec2(uTexel.x, 0.0));
  vec3 t = viewPos(vUv + vec2(0.0, uTexel.y)), b = viewPos(vUv - vec2(0.0, uTexel.y));
  vec3 dx = abs(r.z - p.z) < abs(p.z - l.z) ? r - p : p - l;
  vec3 dy = abs(t.z - p.z) < abs(p.z - b.z) ? t - p : p - b;
  vec3 n = normalize(cross(dx, dy));
  float turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float reach = clamp(${P.aoRadiusM.toFixed(2)} * uScale / -p.z, 3.0, 90.0);
  float sum = 0.0;
  for (int i = 0; i < 10; i++) {
    float k = (float(i) + 0.5) / 10.0;
    float a = turn + float(i) * 2.39996;
    vec3 q = viewPos(vUv + vec2(cos(a), sin(a)) * sqrt(k) * reach * uTexel);
    vec3 v = q - p;
    float d2 = dot(v, v);
    float d = sqrt(d2) + 0.0001;
    sum += max(0.0, dot(v / d, n) - 0.08 - 0.0009 * -p.z) * (1.0 - smoothstep(0.35, 1.0, d / ${(P.aoRadiusM * 1.4).toFixed(2)}));
  }
  float ao = clamp(1.0 - sum * 0.2 * ${P.ao.toFixed(2)}, 0.0, 1.0);
  gl_FragColor = vec4(mix(ao, 1.0, smoothstep(90.0, 160.0, -p.z)), 0.0, 0.0, 1.0);
}`;
const aoBlurFrag = /* glsl */ `
varying vec2 vUv; uniform sampler2D tFrame; uniform vec2 uStep;
${DEPTH}
void main() {
  float z = viewZ(vUv); float c = 0.0; float w = 0.0;
  for (int i = -3; i <= 3; i++) {
    vec2 uv = vUv + uStep * float(i);
    float k = exp(-float(i * i) * 0.16) * max(0.0, 1.0 - abs(viewZ(uv) - z) / (0.25 - 0.02 * z));
    c += texture2D(tFrame, uv).r * k; w += k;
  }
  gl_FragColor = vec4(w > 0.0 ? c / w : 1.0, 0.0, 0.0, 1.0);
}`;
/** Down a size at a time, brightest single points held back so nothing flickers. */
const downFrag = /* glsl */ `
varying vec2 vUv; uniform sampler2D tFrame; uniform vec2 uTexel; uniform float uFirst;
void main() {
  vec3 c = vec3(0.0); float w = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    vec3 s = clamp(texture2D(tFrame, vUv + vec2(float(x), float(y)) * uTexel).rgb, 0.0, 24.0);
    float k = (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0);
    if (uFirst > 0.5) { k /= 1.0 + max(s.r, max(s.g, s.b)); s = max(vec3(0.0), s - 0.55); }
    c += s * k; w += k;
  }
  gl_FragColor = vec4(c / w, 1.0);
}`;
const upFrag = /* glsl */ `
varying vec2 vUv; uniform sampler2D tFrame; uniform vec2 uTexel;
void main() {
  vec3 c = vec3(0.0);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += texture2D(tFrame, vUv + vec2(float(x), float(y)) * uTexel).rgb * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0) / 16.0;
  gl_FragColor = vec4(c * 0.72, 1.0);
}`;
/** Light that comes past the trees: what is bright toward the sun, smeared away from it. */
const rayFrag = /* glsl */ `
varying vec2 vUv; uniform sampler2D tFrame; uniform sampler2D tDepth; uniform vec2 uSunAt; uniform float uAspect;
void main() {
  vec2 d = (uSunAt - vUv) * 0.62 / 28.0;
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec2 uv = vUv + d * j; vec3 c = vec3(0.0); float k = 1.0;
  for (int i = 0; i < 28; i++) {
    vec2 q = clamp(uv, 0.001, 0.999);
    float open = step(0.99999, texture2D(tDepth, q).x);
    float r = length((q - uSunAt) * vec2(uAspect, 1.0));
    c += max(min(texture2D(tFrame, q).rgb, 3.0) - 0.7, 0.0) * open * k * exp(-r * r * 7.0);
    uv += d; k *= 0.965;
  }
  gl_FragColor = vec4(c / 28.0, 1.0);
}`;
const filmFrag = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tFrame; uniform sampler2D tAo; uniform sampler2D tBloom; uniform sampler2D tRays; uniform sampler2D uNoise;
uniform mat4 uInvView; uniform mat4 uPrevViewProj; uniform mat4 uViewProj; uniform float uBlur; uniform float uRays; uniform float uTime; uniform float uAspect; uniform float uExposure; uniform float uRush; uniform float uPlain;
uniform vec4 uCar[${REAL_CARS}]; uniform vec3 uCarWent[${REAL_CARS}]; uniform vec3 uCarSize;
${DEPTH}
vec3 aces(vec3 v) {
  const mat3 a = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 b = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  v = a * v;
  vec3 n = v * (v + 0.0245786) - 0.000090537; vec3 d = v * (0.983729 * v + 0.4329510) + 0.238081;
  return clamp(b * (n / d), 0.0, 1.0);
}
vec3 lit(vec2 uv) { return clamp(texture2D(tFrame, uv).rgb, 0.0, 30.0) * mix(vec3(0.32, 0.36, 0.46), vec3(1.0), max(texture2D(tAo, uv).r, uPlain)); }
void main() {
  vec3 col;
  vec2 went = vec2(0.0);
  if (uBlur > 0.0) {
    vec4 w = uInvView * vec4(viewPos(vUv), 1.0);
    vec3 was = w.xyz; float own = 0.0;
    for (int i = 0; i < ${REAL_CARS}; i++) {
      vec3 d = w.xyz - uCar[i].xyz; float c = cos(uCar[i].w), s = sin(uCar[i].w);
      vec3 q = abs(vec3(d.x * c + d.z * s, d.y, -d.x * s + d.z * c));
      if (q.x < uCarSize.x && q.y < uCarSize.y && q.z < uCarSize.z) { was = w.xyz - uCarWent[i]; own = 1.0; }
    }
    vec4 p = uPrevViewProj * vec4(was, 1.0);
    if (p.w > 0.05) went = (vUv - (p.xy / p.w * 0.5 + 0.5)) * uBlur;
    // The film also rushes at the edges when the nitro burns
    vec2 c = vUv - vec2(0.5, 0.55);
    went += c * uRush * smoothstep(0.32, 0.95, length(c * vec2(uAspect, 1.0))) * (1.0 - own);
    float m = length(went * vec2(uAspect, 1.0));
    went *= min(1.0, ${P.blurMax.toFixed(3)} / max(m, 0.00001));
  }
  if (length(went) > 0.0012) {
    float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
    vec3 sum = vec3(0.0);
    for (int i = 0; i < ${P.blurSteps}; i++) sum += lit(vUv + went * ((float(i) + 0.5 + j) / ${P.blurSteps.toFixed(1)} - 0.5));
    col = sum / ${P.blurSteps.toFixed(1)};
  } else col = lit(vUv);
  col += texture2D(tBloom, vUv).rgb * ${P.bloom.toFixed(3)};
  col += texture2D(tRays, vUv).rgb * vec3(1.0, 0.78, 0.55) * uRays;
  // Darkroom: exposure, warm lights over blue shadows, a soft shoulder, darker corners, grain
  vec2 v = (vUv - 0.5) * vec2(mix(1.0, uAspect, 0.5), 1.0);
  col *= uExposure * (1.0 - ${P.vignette.toFixed(2)} * smoothstep(0.25, 1.0, dot(v, v) * 1.7));
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col *= mix(vec3(0.88, 1.0, 1.13), vec3(1.035, 1.015, 0.93), smoothstep(0.04, 0.75, l));
  col = aces(col);
  l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, 1.06);
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.22);
  col = mix(col * 12.92, 1.055 * pow(max(col, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
  float g = texture2D(uNoise, gl_FragCoord.xy / 512.0 + fract(vec2(uTime * 7.13, uTime * 3.71))).b - 0.5;
  col += g * ${P.grain.toFixed(3)} * (1.0 - 0.6 * l);
  gl_FragColor = vec4(col, 1.0);
}`;

const LEVELS = 5;

export interface MovingCar {
  x: number;
  y: number;
  z: number;
  fx: number;
  fz: number;
  visible: boolean;
}

export class RealPost {
  private readonly scene = new THREE.Scene();
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly geo = new THREE.BufferGeometry();
  private readonly quad: THREE.Mesh;
  private readonly mats: THREE.ShaderMaterial[] = [];
  private readonly ao: THREE.ShaderMaterial;
  private readonly aoBlur: THREE.ShaderMaterial;
  private readonly down: THREE.ShaderMaterial;
  private readonly up: THREE.ShaderMaterial;
  private readonly rays: THREE.ShaderMaterial;
  private readonly film: THREE.ShaderMaterial;
  private main: THREE.WebGLRenderTarget | null = null;
  private aoA: THREE.WebGLRenderTarget | null = null;
  private aoB: THREE.WebGLRenderTarget | null = null;
  private rayT: THREE.WebGLRenderTarget | null = null;
  private readonly downs: THREE.WebGLRenderTarget[] = [];
  private readonly depth = { tDepth: { value: null as THREE.Texture | null }, uInvProj: { value: new THREE.Matrix4() }, uNearFar: { value: new THREE.Vector2() } };
  private readonly size = new THREE.Vector2();
  private readonly viewProj = new THREE.Matrix4();
  private readonly prev = new THREE.Matrix4();
  private readonly eye = new THREE.Vector3();
  private readonly last = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly lastLook = new THREE.Vector3();
  private readonly at = new THREE.Vector3();
  private readonly was: THREE.Vector3[] = Array.from({ length: REAL_CARS }, () => new THREE.Vector3(0, -999, 0));
  private readonly car: THREE.Vector4[] = Array.from({ length: REAL_CARS }, () => new THREE.Vector4(0, -999, 0, 0));
  private readonly went: THREE.Vector3[] = Array.from({ length: REAL_CARS }, () => new THREE.Vector3());
  private fresh = true;
  /** For machines that need it: no contact shadows, no smoothing of edges. */
  lite = false;
  /** Motion blur 0..1 (0 with "reduce motion"). */
  blur = 1;
  exposure: number = CONFIG.real.sky.exposure;

  constructor() {
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const mat = (frag: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial => {
      const m = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, depthTest: false, depthWrite: false, toneMapped: false, uniforms });
      this.mats.push(m);
      return m;
    };
    const texel = { value: new THREE.Vector2() };
    this.ao = mat(aoFrag, { ...this.depth, uTexel: texel, uScale: { value: 1 } });
    this.aoBlur = mat(aoBlurFrag, { ...this.depth, tFrame: { value: null }, uStep: { value: new THREE.Vector2() } });
    this.down = mat(downFrag, { tFrame: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
    this.up = mat(upFrag, { tFrame: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.up.transparent = true;
    this.up.blending = THREE.AdditiveBlending;
    this.rays = mat(rayFrag, { tFrame: { value: null }, tDepth: this.depth.tDepth, uSunAt: { value: new THREE.Vector2() }, uAspect: { value: 1 } });
    this.film = mat(filmFrag, {
      ...this.depth, tFrame: { value: null }, tAo: { value: null }, tBloom: { value: null }, tRays: { value: null }, uNoise: { value: realNoise() },
      uInvView: { value: new THREE.Matrix4() }, uPrevViewProj: { value: this.prev }, uViewProj: { value: this.viewProj }, uBlur: { value: 0 }, uRays: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1 }, uExposure: { value: 1 }, uRush: { value: 0 }, uPlain: { value: 0 },
      uCar: { value: this.car }, uCarWent: { value: this.went }, uCarSize: { value: new THREE.Vector3(2.5, 0.88, 1.2) },
    });
    this.quad = new THREE.Mesh(this.geo, this.film);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  private fit(w: number, h: number): void {
    if (this.main && this.main.width === w && this.main.height === h && this.main.samples === (this.lite ? 0 : P.samples)) return;
    this.free();
    const hdr = { type: THREE.HalfFloatType, depthBuffer: false } as const;
    this.main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.lite ? 0 : P.samples, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    this.depth.tDepth.value = this.main.depthTexture;
    const [hw, hh] = [Math.max(4, w >> 1), Math.max(4, h >> 1)];
    this.aoA = new THREE.WebGLRenderTarget(hw, hh, { depthBuffer: false });
    this.aoB = new THREE.WebGLRenderTarget(hw, hh, { depthBuffer: false });
    this.rayT = new THREE.WebGLRenderTarget(Math.max(4, w >> 2), Math.max(4, h >> 2), hdr);
    for (let i = 0; i < LEVELS; i++) {
      const [lw, lh] = [Math.max(4, w >> (i + 1)), Math.max(4, h >> (i + 1))];
      this.downs.push(new THREE.WebGLRenderTarget(lw, lh, hdr));
    }
    this.fresh = true;
  }

  private pass(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, from?: THREE.Texture): void {
    if (from && m.uniforms['tFrame']) m.uniforms['tFrame'].value = from;
    this.quad.material = m;
    r.setRenderTarget(to);
    r.render(this.scene, this.cam);
  }

  /** Where the cars are now (chassis centre) and how far they went since the last picture. */
  cars(list: readonly MovingCar[]): void {
    for (let i = 0; i < REAL_CARS; i++) {
      const c = list[i];
      const v = this.car[i];
      const was = this.was[i];
      const went = this.went[i];
      if (!v || !was || !went) continue;
      if (!c?.visible) {
        v.set(0, -999, 0, 0);
        was.set(0, -999, 0);
        continue;
      }
      v.set(c.x, c.y + 0.47, c.z, Math.atan2(c.fz, c.fx));
      went.set(c.x, c.y, c.z).sub(was);
      if (went.lengthSq() > 100) went.set(0, 0, 0);
      was.set(c.x, c.y, c.z);
    }
  }

  /** One picture. `dt`: seconds since the last one; `rush`: 0..1 nitro and top speed; `sun`: toward it. */
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, sun: THREE.Vector3, sunOn: number, dt: number, rush: number): void {
    r.getDrawingBufferSize(this.size);
    const w = this.size.x;
    const h = this.size.y;
    this.fit(w, h);
    const main = this.main;
    const [a, b, ray] = [this.aoA, this.aoB, this.rayT];
    if (!main || !a || !b || !ray) return;
    const set = (m: THREE.ShaderMaterial, name: string, v: unknown): void => {
      const u = m.uniforms[name];
      if (u) u.value = v;
    };
    r.setRenderTarget(main);
    r.render(scene, camera);
    const auto = r.autoClear;
    r.autoClear = false;
    this.depth.uInvProj.value.copy(camera.projectionMatrixInverse);
    this.depth.uNearFar.value.set(camera.near, camera.far);
    // Contact shadows
    const [hw, hh] = [a.width, a.height];
    (this.ao.uniforms['uTexel']?.value as THREE.Vector2).set(1 / hw, 1 / hh);
    set(this.ao, 'uScale', (hh / 2) * (camera.projectionMatrix.elements[5] ?? 1));
    const step = this.aoBlur.uniforms['uStep']?.value as THREE.Vector2;
    set(this.film, 'uPlain', this.lite ? 1 : 0);
    if (!this.lite) {
      this.pass(r, this.ao, a);
      this.pass(r, this.aoBlur, b, (step.set(1 / hw, 0), a.texture));
      this.pass(r, this.aoBlur, a, (step.set(0, 1 / hh), b.texture));
    }
    // Glow: five sizes down, and added up again
    let from: THREE.Texture = main.texture;
    this.downs.forEach((t, i) => {
      (this.down.uniforms['uTexel']?.value as THREE.Vector2).set(0.5 / t.width, 0.5 / t.height);
      set(this.down, 'uFirst', i === 0 ? 1 : 0);
      this.pass(r, this.down, t, from);
      from = t.texture;
    });
    for (let i = LEVELS - 2; i >= 0; i--) {
      const t = this.downs[i];
      const s = this.downs[i + 1];
      if (!t || !s) continue;
      (this.up.uniforms['uTexel']?.value as THREE.Vector2).set(1 / s.width, 1 / s.height);
      this.pass(r, this.up, t, s.texture);
    }
    // Rays, while the sun is in front of the camera
    this.at.copy(sun).multiplyScalar(100).add(this.eye.setFromMatrixPosition(camera.matrixWorld)).project(camera);
    camera.getWorldDirection(this.look);
    const ahead = Math.max(0, this.look.dot(sun));
    const shine = ahead > 0.05 ? sunOn * Math.min(1, ahead * 1.6) * Math.max(0, 1 - Math.max(0, Math.hypot(this.at.x, this.at.y) - 1.1) / 1.1) : 0;
    set(this.film, 'uRays', shine * P.rays);
    if (shine > 0.01) {
      (this.rays.uniforms['uSunAt']?.value as THREE.Vector2).set(this.at.x * 0.5 + 0.5, this.at.y * 0.5 + 0.5);
      set(this.rays, 'uAspect', w / h);
      this.pass(r, this.rays, ray, main.texture);
    }
    // Film
    this.viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const cut = this.fresh || this.eye.distanceTo(this.last) > 12 || this.look.dot(this.lastLook) < 0.8;
    if (cut) this.prev.copy(this.viewProj);
    this.fresh = false;
    set(this.film, 'tAo', a.texture);
    set(this.film, 'tBloom', this.downs[0]?.texture ?? null);
    set(this.film, 'tRays', ray.texture);
    (this.film.uniforms['uInvView']?.value as THREE.Matrix4).copy(camera.matrixWorld);
    // The same trail whatever the frame rate
    set(this.film, 'uBlur', cut || dt <= 0 ? 0 : (this.blur * P.shutter) / Math.max(0.5, Math.min(6, dt * 60)));
    set(this.film, 'uRush', this.blur * rush * 0.032);
    set(this.film, 'uTime', ((this.film.uniforms['uTime']?.value as number) + 0.0167) % 100);
    set(this.film, 'uAspect', w / h);
    set(this.film, 'uExposure', this.exposure);
    this.pass(r, this.film, null, main.texture);
    this.prev.copy(this.viewProj);
    this.last.copy(this.eye);
    this.lastLook.copy(this.look);
    r.autoClear = auto;
  }

  private free(): void {
    this.main?.depthTexture?.dispose();
    for (const t of [this.main, this.aoA, this.aoB, this.rayT, ...this.downs]) t?.dispose();
    this.main = this.aoA = this.aoB = this.rayT = null;
    this.downs.length = 0;
  }

  dispose(): void {
    this.free();
    this.geo.dispose();
    for (const m of this.mats) m.dispose();
  }
}
