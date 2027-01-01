// Pooled point-sprite particle system (dust, smoke, snow powder, sparks).
// All buffers are preallocated; emit()/update() never allocate.
import * as THREE from 'three';
import { CONFIG } from '../config';
import { mulberry32 } from '../core/rng';
import { POINT_SCALE } from '../render/pointScale';
import { FILM, filming } from '../render/film';

const vert = /* glsl */ `
attribute float aSize;
attribute vec4 aColor;
varying vec4 vColor;
uniform float uScale;
uniform vec2 uNear; uniform float uFilm;
varying vec3 vWhat; // which piece of the noise, and 1 = a cloud, 0 = a bit
varying vec3 vSun; varying vec3 vLight; varying vec3 vShine; // film: toward the sun on the screen; light from all sides and from the sun
uniform vec3 uFilmSun; uniform vec3 uFilmSunC; uniform vec3 uFilmAir;
#include <fog_pars_vertex>
void main() {
  vColor = aColor;
  float id = float(gl_VertexID);
  vWhat = vec3(fract(id * 0.3771), fract(id * 0.7291), step(0.3, aSize));
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  // Clouds right in front of the lens would hide the road: fade them out.
  vColor.a *= mix(1.0, smoothstep(uNear.x, uNear.y, -mvPosition.z), step(0.3, aSize));
  float size = aSize;
  if (uFilm > 0.5 && aSize < 0.3) {
    // Clods never fly in a row
    mvPosition.xyz += (fract(id * vec3(0.7548, 0.5698, 0.3247)) - 0.5) * vec3(0.9, 0.5, 0.9);
    size *= 0.35 + 1.1 * fract(id * 0.6180) * fract(id * 0.4142);
  }
  if (uFilm > 0.5) {
    vSun = normalize((viewMatrix * vec4(uFilmSun, 0.0)).xyz);
    vLight = uFilmAir;
    // Against the light a cloud glows
    vShine = uFilmSunC * 0.3 * (vWhat.z < 0.5 ? 0.12 : 0.22 + 0.9 * pow(max(0.0, dot(normalize(mvPosition.xyz), vSun)), 5.0));
  }
  gl_PointSize = size * uScale / max(0.1, -mvPosition.z);
  gl_Position = projectionMatrix * mvPosition;
  // What has faded out is not drawn at all: right in front of the lens it would cover the whole screen with nothing
  if (vColor.a < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  #include <fog_vertex>
}`;

const frag = /* glsl */ `
varying vec4 vColor; varying vec3 vWhat; varying vec3 vSun; varying vec3 vLight; varying vec3 vShine;
uniform float uFilm; uniform vec3 uFilmSunC; uniform sampler2D uFilmNoise;
#include <fog_pars_fragment>
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = dot(d, d) * 4.0;
  if (r > 1.0) discard;
  if (uFilm > 0.5) {
    // Lit by the low sun: clods of snow are round, clouds torn at the edge and bright against the light
    float a = vColor.a;
    vec3 c = vColor.rgb;
  #ifndef SPARK
    c = mix(vec3(dot(c, vec3(0.3, 0.55, 0.15))), c, 0.62); // dust in the air is paler than dust on the ground
  #endif
    float l = max(0.0, 2.0 * (d.x * vSun.x - d.y * vSun.y) + sqrt(1.0 - r) * vSun.z);
    vec3 light = vLight + vShine;
    if (vWhat.z < 0.5) {
      a *= smoothstep(1.0, 0.6, r);
      light += uFilmSunC * (0.264 * l);
    } else {
      vec2 t = texture2D(uFilmNoise, gl_PointCoord * 0.42 + vWhat.xy).rg;
      a *= 0.8 * smoothstep(0.05, 0.75, (1.0 - r) * 0.95 + (t.r * 0.6 + t.g * 0.4 - 0.5) * 1.5 - 0.12) * (1.0 - r * r);
      light += uFilmSunC * (0.09 * l);
    }
  #ifdef SPARK
    // Sparks shine by themselves; white glitter is snow
    #ifdef GLITTER
      float own = smoothstep(0.12, 0.4, c.r - c.b);
    #else
      float own = 1.0;
    #endif
    gl_FragColor = vec4(mix(c * light * a, c * a * 3.0, own), a * (1.0 - own));
  #else
    gl_FragColor = vec4(c * light, a);
  #endif
    return;
  }
#ifdef CEL
  // Three overlapping blobs make a lumpy outline; the lower side is a shade darker.
  vec2 p = gl_PointCoord - 0.5;
  float b = min(length(p - vec2(-0.13, 0.08)) - 0.3, min(length(p - vec2(0.15, 0.1)) - 0.27, length(p - vec2(0.02, -0.12)) - 0.32));
  if (b > 0.0) discard;
  float lit = min(length(p - vec2(-0.17, 0.01)) - 0.24, length(p - vec2(-0.02, -0.18)) - 0.25);
  gl_FragColor = vec4(vColor.rgb * (lit < 0.0 ? 1.08 : 0.8), min(1.0, vColor.a * 1.5));
#else
  gl_FragColor = vec4(vColor.rgb, vColor.a * (1.0 - r));
#endif
#ifdef PREMADE
  gl_FragColor = vec4(gl_FragColor.rgb * gl_FragColor.a, 0.0); // (the blending expects it)
#endif
  #include <fog_fragment>
}`;

export interface ParticleOptions {
  max: number;
  additive?: boolean;
  /** Additive, but white ones are flakes of snow rather than sparks (matters in the realistic look). */
  glitter?: boolean;
  drag: number;
  gravity: number;
  /** Clouds closer to the camera than this fade out (m: gone .. full). */
  near?: readonly [number, number];
  /** Cartoon puffs: crisp edge, lit from above in two tones. */
  cel?: boolean;
}

export class Particles {
  readonly points: THREE.Points;
  private readonly max: number;
  private readonly pos: Float32Array;
  private readonly col: Float32Array;
  private readonly size: Float32Array;
  private readonly vel: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly baseAlpha: Float32Array;
  private readonly grow: Float32Array;
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.ShaderMaterial;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly colAttr: THREE.BufferAttribute;
  private readonly sizeAttr: THREE.BufferAttribute;
  private readonly drag: number;
  private readonly gravity: number;
  private next = 0;
  private alive = 0;
  /** Visual-only RNG (not gameplay). */
  readonly rand: () => number = mulberry32(0x5eed);

  constructor(o: ParticleOptions) {
    this.max = o.max;
    this.drag = o.drag;
    this.gravity = o.gravity;
    this.pos = new Float32Array(o.max * 3);
    this.col = new Float32Array(o.max * 4);
    this.size = new Float32Array(o.max);
    this.vel = new Float32Array(o.max * 3);
    this.life = new Float32Array(o.max);
    this.maxLife = new Float32Array(o.max);
    this.baseAlpha = new Float32Array(o.max);
    this.grow = new Float32Array(o.max);
    this.geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.colAttr = new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage);
    this.sizeAttr = new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', this.posAttr);
    this.geo.setAttribute('aColor', this.colAttr);
    this.geo.setAttribute('aSize', this.sizeAttr);
    this.mat = new THREE.ShaderMaterial({
      defines: { ...(o.cel ? { CEL: 1 } : {}), ...(o.additive ? { SPARK: 1 } : {}), ...(o.glitter ? { GLITTER: 1 } : {}), ...(o.additive && filming.on ? { PREMADE: 1 } : {}) },
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      fog: true,
      blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uScale: { value: CONFIG.particles.pointScale }, uNear: { value: new THREE.Vector2(...(o.near ?? [1.6, 4.6])) } }]),
    });
    this.mat.uniforms['uScale'] = POINT_SCALE; // (merge copies)
    Object.assign(this.mat.uniforms, FILM);
    if (o.additive && filming.on) {
      this.mat.blending = THREE.CustomBlending;
      this.mat.blendSrc = THREE.OneFactor;
      this.mat.blendDst = THREE.OneMinusSrcAlphaFactor;
    }
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: THREE.Color, alpha: number, grow: number): void {
    const i = this.next;
    this.next = (this.next + 1) % this.max;
    const i3 = i * 3;
    this.pos[i3] = x;
    this.pos[i3 + 1] = y;
    this.pos[i3 + 2] = z;
    this.vel[i3] = vx;
    this.vel[i3 + 1] = vy;
    this.vel[i3 + 2] = vz;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.size[i] = size;
    this.grow[i] = grow;
    this.baseAlpha[i] = alpha;
    const i4 = i * 4;
    this.col[i4] = color.r;
    this.col[i4 + 1] = color.g;
    this.col[i4 + 2] = color.b;
    this.col[i4 + 3] = alpha;
    if (this.alive < this.max) this.alive++;
  }

  update(dt: number): void {
    if (this.alive === 0) return;
    const damp = Math.exp(-this.drag * dt);
    let any = false;
    for (let i = 0; i < this.max; i++) {
      const l = this.life[i] ?? 0;
      if (l <= 0) continue;
      any = true;
      const nl = l - dt;
      const i3 = i * 3;
      const i4 = i * 4;
      if (nl <= 0) {
        this.life[i] = 0;
        this.col[i4 + 3] = 0;
        this.size[i] = 0;
        continue;
      }
      this.life[i] = nl;
      const vx = (this.vel[i3] ?? 0) * damp;
      const vy = ((this.vel[i3 + 1] ?? 0) + this.gravity * dt) * damp;
      const vz = (this.vel[i3 + 2] ?? 0) * damp;
      this.vel[i3] = vx;
      this.vel[i3 + 1] = vy;
      this.vel[i3 + 2] = vz;
      this.pos[i3] = (this.pos[i3] ?? 0) + vx * dt;
      this.pos[i3 + 1] = (this.pos[i3 + 1] ?? 0) + vy * dt;
      this.pos[i3 + 2] = (this.pos[i3 + 2] ?? 0) + vz * dt;
      this.size[i] = (this.size[i] ?? 0) + (this.grow[i] ?? 0) * dt;
      const t = nl / (this.maxLife[i] ?? 1);
      this.col[i4 + 3] = (this.baseAlpha[i] ?? 0) * t * t;
    }
    if (!any) this.alive = 0;
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
    this.sizeAttr.needsUpdate = true;
  }

  clear(): void {
    this.life.fill(0);
    this.col.fill(0);
    this.size.fill(0);
    this.alive = 0;
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
    this.sizeAttr.needsUpdate = true;
  }

  dispose(): void {
    this.points.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}
