// The camera of the real look: the scene is drawn with its full brightness range and its depth, then gets contact shadows, sun
// rays, glow, and is developed like film. Nothing is ever blurred on purpose.
// The scene may be drawn smaller than the screen. Every picture looks at it from a hair's breadth elsewhere, and the last ones are
// laid over each other where they belong (`join`): that gives back the full size and makes edges smooth. Everything that works
// on every point of the screen (`join`, `finish`) costs the same whatever there is to see, so these two look up as little as they can.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { GpuClock } from '../render/gpuClock';
import { fitPoints } from '../render/pointScale';

const P = CONFIG.real.post;
const J = P.join;
/** Cars that are followed from picture to picture: yours and the nearest ones. */
export const REAL_CARS = 5;
const MOST = 12;

const vert = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DEPTH = /* glsl */ `
uniform sampler2D tDepth; uniform vec2 uRay; uniform vec2 uNearFar;
vec3 viewPos(vec2 uv) { float z = (uNearFar.x * uNearFar.y) / ((uNearFar.y - uNearFar.x) * texture2D(tDepth, uv).x - uNearFar.y); return vec3((uv * 2.0 - 1.0) * uRay * -z, z); }`;

const aoFrag = /* glsl */ `
varying vec2 vUv; uniform vec2 uTexel; uniform float uScale; uniform float uTurn;
${DEPTH}
void main() {
  vec3 p = viewPos(vUv);
  if (-p.z > 160.0) { gl_FragColor = vec4(1.0); return; }
  vec3 r = viewPos(vUv + vec2(uTexel.x, 0.0)), l = viewPos(vUv - vec2(uTexel.x, 0.0));
  vec3 t = viewPos(vUv + vec2(0.0, uTexel.y)), b = viewPos(vUv - vec2(0.0, uTexel.y));
  vec3 dx = abs(r.z - p.z) < abs(p.z - l.z) ? r - p : p - l;
  vec3 dy = abs(t.z - p.z) < abs(p.z - b.z) ? t - p : p - b;
  vec3 n = normalize(cross(dx, dy));
  float turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588 * uTurn, vec2(0.06711056, 0.00583715))));
  float reach = clamp(${P.aoRadiusM.toFixed(2)} * uScale / -p.z, 3.0, 90.0);
  float sum = 0.0;
  for (int i = 0; i < 5; i++) {
    float k = (float(i) + 0.5) / 5.0;
    float a = turn + float(i) * 2.39996;
    vec3 q = viewPos(vUv + vec2(cos(a), sin(a)) * sqrt(k) * reach * uTexel);
    vec3 v = q - p;
    float d2 = dot(v, v);
    float d = sqrt(d2) + 0.0001;
    sum += max(0.0, dot(v / d, n) - 0.08 - 0.0009 * -p.z) * (1.0 - smoothstep(0.35, 1.0, d / ${(P.aoRadiusM * 1.4).toFixed(2)}));
  }
  float ao = clamp(1.0 - sum * 0.4 * ${P.ao.toFixed(2)}, 0.0, 1.0);
  gl_FragColor = vec4(mix(ao, 1.0, smoothstep(90.0, 160.0, -p.z)), 0.0, 0.0, 1.0);
}`;
/** Down a size at a time, brightest single points held back so nothing flickers. */
const downFrag = /* glsl */ `
varying vec2 vUv; uniform sampler2D tFrame; uniform vec2 uTexel; uniform float uFirst;
void main() {
  vec3 c = vec3(0.0); float w = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i < 2 ? -1.0 : 1.0, i == 0 || i == 2 ? -1.0 : 1.0);
    vec3 s = clamp(texture2D(tFrame, vUv + o * uTexel).rgb, 0.0, 24.0);
    float k = 1.0;
    if (uFirst > 0.5) { k /= 1.0 + max(s.r, max(s.g, s.b)); s = max(vec3(0.0), s - 0.55); }
    c += s * k; w += k;
  }
  gl_FragColor = vec4(c / w, 1.0);
}`;
const upFrag = /* glsl */ `
varying vec2 vUv; uniform sampler2D tFrame; uniform vec2 uTexel;
void main() {
  vec3 c = texture2D(tFrame, vUv + uTexel * vec2(-0.7, -0.7)).rgb + texture2D(tFrame, vUv + uTexel * vec2(0.7, -0.7)).rgb
    + texture2D(tFrame, vUv + uTexel * vec2(-0.7, 0.7)).rgb + texture2D(tFrame, vUv + uTexel * vec2(0.7, 0.7)).rgb;
  gl_FragColor = vec4(c * 0.18, 1.0);
}`;
/** Light that comes past the trees: what is bright toward the sun, smeared away from it. */
const rayFrag = /* glsl */ `
varying vec2 vUv; uniform sampler2D tFrame; uniform sampler2D tDepth; uniform vec2 uSunAt; uniform float uAspect; uniform float uTurn;
void main() {
  vec2 d = (uSunAt - vUv) * 0.62 / 7.0;
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588 * uTurn, vec2(0.06711056, 0.00583715))));
  vec2 uv = vUv + d * j; vec3 c = vec3(0.0); float k = 1.0;
  for (int i = 0; i < 7; i++) {
    vec2 q = clamp(uv, 0.001, 0.999);
    float open = step(0.99999, texture2D(tDepth, q).x);
    float r = length((q - uSunAt) * vec2(uAspect, 1.0));
    c += max(min(texture2D(tFrame, q).rgb, 3.0) - 0.7, 0.0) * open * k * exp(-r * r * 7.0);
    uv += d; k *= 0.867;
  }
  gl_FragColor = vec4(c / 7.0, 1.0);
}`;
/** Develops the picture. In its alpha: which of the points round it is the nearest thing (0: itself), for `join`. */
const filmFrag = /* glsl */ `
varying vec2 vUv; uniform vec2 uTexel; uniform sampler2D tDepth;
uniform sampler2D tFrame; uniform sampler2D tAo; uniform sampler2D tBloom; uniform sampler2D tRays;
uniform float uRays; uniform float uAspect; uniform float uExposure; uniform float uPlain;
vec3 aces(vec3 v) {
  const mat3 a = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 b = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  v = a * v;
  vec3 n = v * (v + 0.0245786) - 0.000090537; vec3 d = v * (0.983729 * v + 0.4329510) + 0.238081;
  return clamp(b * (n / d), 0.0, 1.0);
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec3 col = clamp(texelFetch(tFrame, at, 0).rgb, 0.0, 30.0);
  if (uPlain < 0.5) col *= mix(vec3(0.32, 0.36, 0.46), vec3(1.0), 0.5 * (texture2D(tAo, vUv + uTexel * vec2(0.8, 0.5)).r + texture2D(tAo, vUv - uTexel * vec2(0.8, 0.5)).r));
  col += texture2D(tBloom, vUv).rgb * ${P.bloom.toFixed(3)};
  if (uRays > 0.0) col += texture2D(tRays, vUv).rgb * vec3(1.0, 0.78, 0.55) * uRays;
  // Darkroom: exposure, warm lights over blue shadows, a soft shoulder, darker corners
  vec2 v = (vUv - 0.5) * vec2(mix(1.0, uAspect, 0.5), 1.0);
  col *= uExposure * (1.0 - ${P.vignette.toFixed(2)} * smoothstep(0.25, 1.0, dot(v, v) * 1.7));
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col *= mix(vec3(0.88, 1.0, 1.13), vec3(1.02, 1.02, 0.945), smoothstep(0.04, 0.75, l));
  col = aces(col);
  l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, 1.1);
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.12);
  col = mix(col * 12.92, 1.055 * pow(max(col, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
  // The nearest thing in front decides how this place moves, so that its edges stay clean
  ivec2 top = textureSize(tDepth, 0) - 2; at = clamp(at, ivec2(1), top);
  float z = texelFetch(tDepth, at, 0).x, best = 0.0;
  float a = texelFetch(tDepth, at + ivec2(-1, -1), 0).x; if (a < z) { z = a; best = 1.0; }
  a = texelFetch(tDepth, at + ivec2(-1, 1), 0).x; if (a < z) { z = a; best = 2.0; }
  a = texelFetch(tDepth, at + ivec2(1, -1), 0).x; if (a < z) { z = a; best = 3.0; }
  a = texelFetch(tDepth, at + ivec2(1, 1), 0).x; if (a < z) best = 4.0;
  gl_FragColor = vec4(col, best * 0.25);
}`;

/** The new picture (small, `uIn` points) is worked into what was seen before (full size, `uOut` points). */
const joinFrag = /* glsl */ `
varying vec2 vUv; uniform sampler2D tNow; uniform sampler2D tDepth; uniform sampler2D tHist;
uniform vec2 uIn; uniform vec2 uOut; uniform vec2 uJit; uniform float uFresh;
uniform mat4 uBack; uniform mat4 uFromEye; uniform mat4 uToWas; uniform vec4 uCars;
uniform vec3 uCar[${REAL_CARS}]; uniform vec2 uCarDir[${REAL_CARS}]; uniform vec3 uCarWent[${REAL_CARS}]; uniform vec3 uCarSize;
vec3 toY(vec3 c) { return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
vec3 toC(vec3 y) { float t = y.x - y.z; return vec3(t + y.y, y.x + y.z, t - y.y); }
void main() {
  // Where this place was drawn in the small picture, and the points round it
  vec2 q = vUv * uIn + uJit;
  ivec2 top = ivec2(uIn) - 2; ivec2 c = clamp(ivec2(floor(q)), ivec2(1), top);
  vec4 mid = texelFetch(tNow, c, 0);
  vec3 s0 = toY(mid.rgb), s1 = toY(texelFetch(tNow, c + ivec2(1, 0), 0).rgb), s2 = toY(texelFetch(tNow, c + ivec2(-1, 0), 0).rgb), s3 = toY(texelFetch(tNow, c + ivec2(0, 1), 0).rgb), s4 = toY(texelFetch(tNow, c + ivec2(0, -1), 0).rgb);
  vec2 d = vec2(c) + 0.5 - q; vec2 dd = d * d;
  // (distance to each of the five, squared, on the exponent)
  vec4 w = exp(${J.tight.toFixed(2)} * vec4(-2.0 * d.x - 1.0, 2.0 * d.x - 1.0, -2.0 * d.y - 1.0, 2.0 * d.y - 1.0));
  vec3 now = (s0 + s1 * w.x + s2 * w.y + s3 * w.z + s4 * w.w) / (1.0 + w.x + w.y + w.z + w.w);
  // Where it was in the last picture: the world stands still, cars do not
  int n = int(mid.a * 4.0 + 0.5);
  float z = texelFetch(tDepth, c + (n == 0 ? ivec2(0) : ivec2(n < 3 ? -1 : 1, (n & 1) == 1 ? -1 : 1)), 0).x;
  vec4 here = vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
  vec4 h = uBack * here;
  if (vUv.x > uCars.x && vUv.y > uCars.y && vUv.x < uCars.z && vUv.y < uCars.w) {
    vec4 e = uFromEye * here; vec3 p = e.xyz / e.w;
    for (int i = 0; i < ${REAL_CARS}; i++) {
      vec3 o = p - uCar[i]; vec2 t = uCarDir[i];
      if (abs(o.y) < uCarSize.y && abs(o.x * t.x + o.z * t.y) < uCarSize.x && abs(o.z * t.x - o.x * t.y) < uCarSize.z) { h = uToWas * vec4(p - uCarWent[i], 1.0); break; }
    }
  }
  vec2 was = h.w > 0.05 ? h.xy / h.w * 0.5 + 0.5 : vUv;
  // What was seen there, sharply (five looks)
  vec2 p = was * uOut; vec2 f = floor(p - 0.5) + 0.5; vec2 t = p - f;
  vec2 w0 = t * (-0.5 + t * (1.0 - 0.5 * t)), w1 = 1.0 + t * t * (-2.5 + 1.5 * t), w2 = t * (0.5 + t * (2.0 - 1.5 * t)), w3 = t * t * (-0.5 + 0.5 * t);
  vec2 w12 = w1 + w2; vec2 a = (f - 1.0) / uOut, b = (f + w2 / w12) / uOut, e = (f + 2.0) / uOut;
  vec4 k5 = vec4(w12.x * w0.y, w0.x * w12.y, w3.x * w12.y, w12.x * w3.y); float k0 = w12.x * w12.y;
  vec3 old = (texture2D(tHist, b).rgb * k0 + texture2D(tHist, vec2(b.x, a.y)).rgb * k5.x + texture2D(tHist, vec2(a.x, b.y)).rgb * k5.y
    + texture2D(tHist, vec2(e.x, b.y)).rgb * k5.z + texture2D(tHist, vec2(b.x, e.y)).rgb * k5.w) / (k0 + k5.x + k5.y + k5.z + k5.w);
  old = toY(max(old, 0.0));
  // Only what could still be there: the old colour may not leave the range of the new ones
  vec3 mean = (s0 + s1 + s2 + s3 + s4) * 0.2;
  vec3 dev = sqrt(max((s0 * s0 + s1 * s1 + s2 * s2 + s3 * s3 + s4 * s4) * 0.2 - mean * mean, 0.0)) * ${J.room.toFixed(2)} + 0.002;
  vec3 off = old - mean; vec3 r = abs(off / dev); float far = max(r.x, max(r.y, r.z));
  if (far > 1.0) old = mean + off / far;
  // A point that was drawn right here counts more than one from next door
  vec2 near = d * uOut / uIn;
  float k = mix(${J.least.toFixed(3)}, ${J.most.toFixed(3)}, exp(-1.3 * dot(near, near)));
  k = max(k, min(${J.fast.toFixed(3)}, length((vUv - was) * uOut) * ${J.rise.toFixed(4)}));
  if (uFresh > 0.5 || was.x < 0.0 || was.y < 0.0 || was.x > 1.0 || was.y > 1.0) k = 1.0;
  gl_FragColor = vec4(clamp(toC(mix(old, now, k)), 0.0, 1.0), 1.0);
}`;

/** For wet roads: the finished picture small and soft, drawn out upright as wet ground does. */
const softFrag = /* glsl */ `
varying vec2 vUv; uniform sampler2D tFrame; uniform vec2 uTexel;
void main() {
  vec3 c = vec3(0.0);
  for (int y = 0; y < 4; y++) for (int x = 0; x < 2; x++) {
    vec3 s = texture2D(tFrame, vUv + vec2(float(x) - 0.5, (float(y) - 1.5) * 0.5) * uTexel * vec2(0.5, 1.0)).rgb;
    c += s * (s * (s * 0.305306 + 0.682171) + 0.012523); // (out of the screen's brightness)
  }
  gl_FragColor = vec4(c * 0.125, 1.0);
}`;

/** Last: gives back the crispness of a smaller picture, and lays the grain over it. */
const finishFrag = /* glsl */ `
varying vec2 vUv; uniform sampler2D tFrame; uniform vec2 uTexel; uniform float uSharp; uniform float uTurn;
void main() {
  vec3 m = texture2D(tFrame, vUv).rgb;
  vec3 a = texture2D(tFrame, vUv + vec2(0.0, -uTexel.y)).rgb, b = texture2D(tFrame, vUv + vec2(-uTexel.x, 0.0)).rgb;
  vec3 c = texture2D(tFrame, vUv + vec2(uTexel.x, 0.0)).rgb, d = texture2D(tFrame, vUv + vec2(0.0, uTexel.y)).rgb;
  vec3 lo = min(m, min(min(a, b), min(c, d))), hi = max(m, max(max(a, b), max(c, d)));
  // Less where there is little room left above or below
  vec3 room = sqrt(clamp(min(lo, 1.0 - hi) / max(hi, 0.001), 0.0, 1.0));
  vec3 w = -room * uSharp;
  vec3 col = clamp((m + (a + b + c + d) * w) / (1.0 + 4.0 * w), 0.0, 1.0);
  float g = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588 * uTurn, vec2(0.06711056, 0.00583715)))) - 0.5;
  col += g * ${P.grain.toFixed(3)} * (1.0 - 0.6 * dot(col, vec3(0.2126, 0.7152, 0.0722)));
  gl_FragColor = vec4(col, 1.0);
}`;

/** Where in its point the scene is looked at, picture by picture: spread evenly, never the same way twice in a row. */
const halton = (i: number, b: number): number => {
  let [f, v] = [1, 0];
  for (let k = i; k > 0; k = Math.floor(k / b)) {
    f /= b;
    v += f * (k % b);
  }
  return v - 0.5;
};
const JITTER: ReadonlyArray<readonly [number, number]> = Array.from({ length: 24 }, (_, i) => [halton(i + 1, 2), halton(i + 1, 3)]);

const LEVELS = 4;
/** (three.js has no name of its own for it and takes the browser's) */
const TEN_BITS = 'UNSIGNED_INT_2_10_10_10_REV' as unknown as THREE.TextureDataType;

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
  private readonly down: THREE.ShaderMaterial;
  private readonly up: THREE.ShaderMaterial;
  private readonly rays: THREE.ShaderMaterial;
  private readonly film: THREE.ShaderMaterial;
  private readonly join: THREE.ShaderMaterial;
  private readonly finish: THREE.ShaderMaterial;
  private readonly soft: THREE.ShaderMaterial;
  private small: THREE.WebGLRenderTarget | null = null;
  /** The road is wet: it will want to mirror this picture. */
  mirrored = false;
  private ldr: THREE.WebGLRenderTarget | null = null;
  private main: THREE.WebGLRenderTarget | null = null;
  private aoA: THREE.WebGLRenderTarget | null = null;
  /** The joined pictures: one is read while the other is drawn. */
  private seen: THREE.WebGLRenderTarget[] = [];
  private turn = 0;
  private known = false;
  /** Measures how long the graphics chip takes (render/gpuClock.ts). */
  clock: GpuClock | null = null;
  private rayT: THREE.WebGLRenderTarget | null = null;
  private readonly downs: THREE.WebGLRenderTarget[] = [];
  private readonly depth = { tDepth: { value: null as THREE.Texture | null }, uRay: { value: new THREE.Vector2() }, uNearFar: { value: new THREE.Vector2() } };
  private readonly turns = { value: 0 };
  private readonly size = new THREE.Vector2();
  private readonly viewProj = new THREE.Matrix4();
  private readonly prev = new THREE.Matrix4();
  /** From a place on the screen (with its depth) to where it was in the last picture; to metres from the eye; and from those to the last picture. */
  private readonly back = new THREE.Matrix4();
  private readonly fromEye = new THREE.Matrix4();
  private readonly toWas = new THREE.Matrix4();
  /** The part of the screen that has cars in it. */
  private readonly box = new THREE.Vector4();
  private readonly eye = new THREE.Vector3();
  private readonly last = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly lastLook = new THREE.Vector3();
  private readonly at = new THREE.Vector3();
  private readonly was: THREE.Vector3[] = Array.from({ length: MOST }, () => new THREE.Vector3(0, -999, 0));
  private readonly order: number[] = Array.from({ length: MOST }, (_, i) => i);
  private readonly far = new Float32Array(MOST);
  private readonly car: THREE.Vector3[] = Array.from({ length: REAL_CARS }, () => new THREE.Vector3(0, -999, 0));
  /** The same cars, metres from the eye. */
  private readonly near: THREE.Vector3[] = Array.from({ length: REAL_CARS }, () => new THREE.Vector3(0, -999, 0));
  private readonly dir: THREE.Vector2[] = Array.from({ length: REAL_CARS }, () => new THREE.Vector2(1, 0));
  private readonly went: THREE.Vector3[] = Array.from({ length: REAL_CARS }, () => new THREE.Vector3());
  private fresh = true;
  private hdr: { type: THREE.TextureDataType; format: THREE.PixelFormat; depthBuffer: boolean } = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false };
  /** For machines that need it: no contact shadows, no mirror on the ponds. */
  lite = false;
  /** The scene is drawn this much smaller than the screen (each way). */
  scale = 1;
  exposure: number = CONFIG.real.exposure;

  constructor() {
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const mat = (frag: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial => {
      const m = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, depthTest: false, depthWrite: false, toneMapped: false, uniforms });
      this.mats.push(m);
      return m;
    };
    const texel = { value: new THREE.Vector2() };
    this.ao = mat(aoFrag, { ...this.depth, uTexel: texel, uScale: { value: 1 }, uTurn: this.turns });
    this.down = mat(downFrag, { tFrame: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
    this.up = mat(upFrag, { tFrame: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.up.transparent = true;
    this.up.blending = THREE.AdditiveBlending;
    this.rays = mat(rayFrag, { tFrame: { value: null }, tDepth: this.depth.tDepth, uSunAt: { value: new THREE.Vector2() }, uAspect: { value: 1 }, uTurn: this.turns });
    this.film = mat(filmFrag, {
      tDepth: this.depth.tDepth, tFrame: { value: null }, tAo: { value: null }, tBloom: { value: null }, tRays: { value: null }, uTexel: texel,
      uRays: { value: 0 }, uAspect: { value: 1 }, uExposure: { value: 1 }, uPlain: { value: 0 },
    });
    this.join = mat(joinFrag, {
      tNow: { value: null }, tDepth: this.depth.tDepth, tHist: { value: null }, uIn: { value: new THREE.Vector2() }, uOut: { value: new THREE.Vector2() }, uJit: { value: new THREE.Vector2() }, uFresh: { value: 1 },
      uBack: { value: this.back }, uFromEye: { value: this.fromEye }, uToWas: { value: this.toWas }, uCars: { value: this.box },
      uCar: { value: this.near }, uCarDir: { value: this.dir }, uCarWent: { value: this.went }, uCarSize: { value: new THREE.Vector3(2.5, 0.88, 1.2) },
    });
    this.finish = mat(finishFrag, { tFrame: { value: null }, uTexel: { value: new THREE.Vector2() }, uSharp: { value: 0 }, uTurn: this.turns });
    this.soft = mat(softFrag, { tFrame: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.quad = new THREE.Mesh(this.geo, this.film);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  private fit(r: THREE.WebGLRenderer): void {
    r.getDrawingBufferSize(this.size);
    const [ow, oh] = [this.size.x, this.size.y];
    const w = Math.max(16, Math.round(ow * this.scale));
    const h = Math.max(16, Math.round(oh * this.scale));
    if (this.seen[0]?.width !== ow || this.seen[0].height !== oh) {
      for (const t of this.seen) t.dispose();
      this.seen = [0, 1].map(() => {
        const t = new THREE.WebGLRenderTarget(ow, oh, { depthBuffer: false, type: TEN_BITS });
        t.texture.internalFormat = 'RGB10_A2';
        return t;
      });
      this.known = false;
    }
    if (this.main && this.main.width === w && this.main.height === h) return;
    this.free();
    // Four bytes a point instead of eight where the browser has them: on small computers memory is what takes longest
    const small = r.extensions.has('EXT_color_buffer_float');
    const hdr = (this.hdr = { type: small ? THREE.UnsignedInt101111Type : THREE.HalfFloatType, format: small ? THREE.RGBFormat : THREE.RGBAFormat, depthBuffer: false });
    this.main = new THREE.WebGLRenderTarget(w, h, { ...hdr, depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    this.depth.tDepth.value = this.main.depthTexture;
    const [hw, hh] = [Math.max(4, w >> 1), Math.max(4, h >> 1)];
    this.ldr = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.aoA = new THREE.WebGLRenderTarget(hw, hh, { depthBuffer: false });
    this.rayT = new THREE.WebGLRenderTarget(Math.max(4, w >> 2), Math.max(4, h >> 2), hdr);
    for (let i = 0; i < LEVELS; i++) {
      const [lw, lh] = [Math.max(4, w >> (i + 2)), Math.max(4, h >> (i + 2))];
      this.downs.push(new THREE.WebGLRenderTarget(lw, lh, hdr));
    }
  }

  private pass(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, from?: THREE.Texture): void {
    if (from && m.uniforms['tFrame']) m.uniforms['tFrame'].value = from;
    this.quad.material = m;
    r.setRenderTarget(to);
    r.render(this.scene, this.cam);
  }

  /** Where the cars are now (chassis centre) and how far they went since the last picture. The first one is yours. */
  cars(list: readonly MovingCar[]): void {
    const me = list[0];
    for (let i = 0; i < MOST; i++) {
      const c = list[i];
      this.far[i] = !c?.visible || !me ? 1e9 : i === 0 ? -1 : (c.x - me.x) ** 2 + (c.z - me.z) ** 2;
    }
    this.order.sort((a, b) => (this.far[a] ?? 0) - (this.far[b] ?? 0));
    for (let k = 0; k < REAL_CARS; k++) {
      const i = this.order[k] ?? 0;
      const c = list[i];
      const v = this.car[k];
      const was = this.was[i];
      if (!v || !was) continue;
      if (!c?.visible) {
        v.set(0, -999, 0);
        continue;
      }
      v.set(c.x, c.y + 0.47, c.z);
      const l = Math.hypot(c.fx, c.fz) || 1;
      this.dir[k]?.set(c.fx / l, c.fz / l);
      const went = this.went[k];
      went?.set(c.x, c.y, c.z).sub(was);
      if (went && went.lengthSq() > 100) went.set(0, 0, 0);
    }
    for (let i = 0; i < MOST; i++) {
      const c = list[i];
      if (c?.visible) this.was[i]?.set(c.x, c.y, c.z);
      else this.was[i]?.set(0, -999, 0);
    }
  }

  /** Where the cars are on the screen, so that the rest of it need not ask. */
  private frame(camera: THREE.PerspectiveCamera): void {
    const b = this.box.set(2, 2, -1, -1);
    const E = camera.projectionMatrix.elements;
    for (let k = 0; k < REAL_CARS; k++) {
      const c = this.car[k];
      const n = this.near[k];
      if (!c || !n) continue;
      n.copy(c).sub(this.eye);
      if (c.y < -900) continue;
      const q = this.at.copy(c).applyMatrix4(camera.matrixWorldInverse);
      const [d, r] = [-q.z, 3.1];
      if (d < -r || d > 120) continue;
      if (d < r + camera.near) {
        b.set(-1, -1, 2, 2);
        return;
      }
      const [x, y, rx, ry] = [((E[0] ?? 1) * q.x) / d, ((E[5] ?? 1) * q.y) / d, ((E[0] ?? 1) * r) / (d - r), ((E[5] ?? 1) * r) / (d - r)];
      b.set(Math.min(b.x, (x - rx) * 0.5 + 0.5), Math.min(b.y, (y - ry) * 0.5 + 0.5), Math.max(b.z, (x + rx) * 0.5 + 0.5), Math.max(b.w, (y + ry) * 0.5 + 0.5));
    }
  }

  /** The last picture, for wet roads to mirror: as light, not as the screen shows it. */
  get picture(): THREE.Texture | null {
    return this.known && this.mirrored ? (this.small?.texture ?? null) : null;
  }

  /** Where the scene is drawn to (for getting its shaders ready). */
  target(r: THREE.WebGLRenderer): THREE.WebGLRenderTarget | null {
    this.fit(r);
    return this.main;
  }

  /** One picture. `sun`: toward it. */
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, sun: THREE.Vector3, sunOn: number): void {
    this.fit(r);
    const main = this.main;
    const ldr = this.ldr;
    const [a, ray] = [this.aoA, this.rayT];
    if (!main || !ldr || !a || !ray) return;
    const [w, h] = [main.width, main.height];
    this.turn = (this.turn + 1) % 240;
    this.turns.value = this.turn % 60;
    const set = (m: THREE.ShaderMaterial, name: string, v: unknown): void => {
      const u = m.uniforms[name];
      if (u) u.value = v;
    };
    const [jx, jy] = JITTER[this.turn % JITTER.length] ?? [0, 0];
    const E = camera.projectionMatrix.elements;
    const [e8, e9] = [E[8] ?? 0, E[9] ?? 0];
    E[8] = e8 - (2 * jx) / w;
    E[9] = e9 - (2 * jy) / h;
    r.setRenderTarget(main);
    this.clock?.begin();
    // (dust and lamps are measured in points of the picture they are drawn into, not of the screen)
    fitPoints(h);
    r.render(scene, camera);
    fitPoints(this.size.y);
    E[8] = e8;
    E[9] = e9;
    const auto = r.autoClear;
    r.autoClear = false;
    this.depth.uRay.value.set(1 / (E[0] ?? 1), 1 / (E[5] ?? 1));
    this.depth.uNearFar.value.set(camera.near, camera.far);
    // Contact shadows
    const [hw, hh] = [a.width, a.height];
    (this.ao.uniforms['uTexel']?.value as THREE.Vector2).set(1 / hw, 1 / hh);
    set(this.ao, 'uScale', (hh / 2) * (camera.projectionMatrix.elements[5] ?? 1));
    set(this.film, 'uPlain', this.lite ? 1 : 0);
    if (!this.lite) this.pass(r, this.ao, a);
    // Glow: four sizes down, and added up again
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
    set(this.film, 'uAspect', w / h);
    set(this.film, 'uExposure', this.exposure);
    this.pass(r, this.film, ldr, main.texture);
    // Joined with what was seen before, then out to the screen
    const to = this.seen[this.turn & 1];
    const from1 = this.seen[(this.turn + 1) & 1];
    if (to && from1) {
      set(this.join, 'tNow', ldr.texture);
      set(this.join, 'tHist', from1.texture);
      set(this.join, 'uFresh', cut || !this.known ? 1 : 0);
      (this.join.uniforms['uIn']?.value as THREE.Vector2).set(w, h);
      (this.join.uniforms['uOut']?.value as THREE.Vector2).set(to.width, to.height);
      (this.join.uniforms['uJit']?.value as THREE.Vector2).set(jx, jy);
      this.back.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse).premultiply(this.prev);
      this.fromEye.copy(camera.matrixWorld).setPosition(0, 0, 0).multiply(camera.projectionMatrixInverse);
      this.toWas.makeTranslation(this.eye.x, this.eye.y, this.eye.z).premultiply(this.prev);
      this.frame(camera);
      this.pass(r, this.join, to);
      this.known = true;
      (this.finish.uniforms['uTexel']?.value as THREE.Vector2).set(1 / to.width, 1 / to.height);
      set(this.finish, 'uSharp', P.sharpen[0] + (P.sharpen[1] - P.sharpen[0]) * Math.min(1, Math.max(0, (1 - this.scale) * 2)));
      this.pass(r, this.finish, null, to.texture);
      if (this.mirrored) {
        const [sw, sh] = [Math.max(8, to.width >> 2), Math.max(8, to.height >> 4)];
        if (this.small?.width !== sw || this.small.height !== sh) {
          this.small?.dispose();
          this.small = new THREE.WebGLRenderTarget(sw, sh, { ...this.hdr, depthBuffer: false });
        }
        (this.soft.uniforms['uTexel']?.value as THREE.Vector2).set(1 / sw, 1 / sh);
        this.pass(r, this.soft, this.small, to.texture);
      }
    }
    this.clock?.end();
    this.prev.copy(this.viewProj);
    this.last.copy(this.eye);
    this.lastLook.copy(this.look);
    r.autoClear = auto;
  }

  private free(): void {
    this.main?.depthTexture?.dispose();
    for (const t of [this.main, this.ldr, this.aoA, this.rayT, ...this.downs]) t?.dispose();
    this.main = this.ldr = this.aoA = this.rayT = null;
    this.downs.length = 0;
  }

  dispose(): void {
    this.free();
    for (const t of this.seen) t.dispose();
    this.seen = [];
    this.small?.dispose();
    this.small = null;
    this.geo.dispose();
    for (const m of this.mats) m.dispose();
  }
}
