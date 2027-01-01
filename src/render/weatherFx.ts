// The weather of a stage, drawn: rain, snow and sand round the camera, low-poly clouds, stars and northern
// lights, lightning, headlight beams, lamp glow, the wet road and its streaks of tail light. Also the dark
// inside tunnels and the thick air in dust sections. Everything it makes it also removes.
import { baseOf } from '../stage/biomes';
import * as THREE from 'three';
import { filmed } from './film';
import { CONFIG } from '../config';
import { mulberry32 } from '../core/rng';
import { MIRROR_LAMPS, MIRROR_TAILS, makeWetUniforms, wetMaterial, type WetUniforms } from '../fx/wetRoad';
import { WaterSplash } from '../fx/splash';
import { inWater, type Water } from '../stage/features';
import type { Biome } from '../types';
import type { Zone } from '../stage/course';
import type { WeatherId } from '../stage/weather';
import { POINT_SCALE } from './pointScale';
import type { RenderContext } from './renderer';

const X = CONFIG.weatherFx;
interface Fall { kind: 'rain' | 'snow' | 'sand'; count: number; size: number; speed: number; wind: readonly [number, number]; color: number; alpha: number }
interface Look { wet: number; beam: number; clouds: number; cloud: number; stars: number; aurora: number; lightning: boolean; fall: Fall | null; sun: number; haze: number }

/** A car as the weather sees it: where its lamps are. */
export interface LitCar {
  x: number;
  y: number;
  z: number;
  /** Horizontal forward unit vector, and the slope it stands on. */
  fx: number;
  fz: number;
  slope: number;
  /** m/s. */
  speed: number;
  brake: boolean;
  visible: boolean;
}

const lineVert = /* glsl */ `
attribute vec3 aSeed; attribute float aEnd;
uniform vec3 uCam; uniform vec3 uShift; uniform vec3 uBox; uniform vec3 uTail;
varying float vA;
void main() {
  vec3 p = aSeed * uBox + uShift;
  p = uCam + mod(p - uCam, uBox) - uBox * 0.5;
  p += uTail * aEnd;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float d = -mv.z;
  vA = smoothstep(0.6, 2.5, d) * (1.0 - smoothstep(uBox.x * 0.3, uBox.x * 0.5, d)) * (1.0 - 0.75 * aEnd);
  gl_Position = projectionMatrix * mv;
}`;
const lineFrag = /* glsl */ `
uniform vec3 uColor; uniform float uAlpha; varying float vA;
void main() { gl_FragColor = vec4(uColor, uAlpha * vA); }`;

const dotVert = /* glsl */ `
attribute vec3 aSeed; attribute float aR;
uniform vec3 uCam; uniform vec3 uShift; uniform vec3 uBox; uniform float uTime; uniform float uSize; uniform float uScale; uniform float uSway;
varying float vA; varying float vR;
void main() {
  vec3 p = aSeed * uBox + uShift * (0.75 + 0.5 * aR);
  p.x += sin(uTime * 1.7 + aR * 40.0) * uSway;
  p.z += cos(uTime * 1.3 + aR * 57.0) * uSway;
  p = uCam + mod(p - uCam, uBox) - uBox * 0.5;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float d = -mv.z;
  vA = smoothstep(0.7, 2.6, d) * (1.0 - smoothstep(uBox.x * 0.32, uBox.x * 0.5, d));
  vR = aR;
  gl_PointSize = clamp(uSize * (0.6 + 0.9 * aR) * uScale / max(0.5, d), 1.0, 0.0423 * uScale);
  gl_Position = projectionMatrix * mv;
}`;
const dotFrag = /* glsl */ `
uniform vec3 uColor; uniform float uAlpha; varying float vA; varying float vR;
void main() {
  #ifdef SOFT
    float r = length(gl_PointCoord - 0.5) * 2.0;
    gl_FragColor = vec4(uColor, uAlpha * vA * smoothstep(1.0, 0.35, r));
  #else
  // Little cut diamonds rather than round dots
  vec2 c = abs(gl_PointCoord - 0.5);
  float a = vR * 1.4;
  if (c.x * (1.0 + a * 0.4) + c.y > 0.5) discard;
  gl_FragColor = vec4(uColor * (0.85 + 0.15 * vR), uAlpha * vA);
  #endif
}`;

const glowVert = /* glsl */ `
attribute float aSize; attribute vec3 aColor; uniform float uScale; uniform float uPower; varying vec3 vColor;
void main() {
  vColor = aColor * uPower;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float d = max(1.0, -mv.z);
  gl_PointSize = min(0.5 * uScale, aSize * uScale / d);
  gl_Position = projectionMatrix * mv;
  gl_Position.z -= 0.0008 * gl_Position.w;
  vColor *= 1.0 - smoothstep(170.0, 260.0, d);
}`;
const glowFrag = /* glsl */ `
varying vec3 vColor;
void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = max(0.0, 1.0 - r); gl_FragColor = vec4(vColor * a * a * 0.8, 1.0); }`;

const auroraVert = /* glsl */ `
attribute float aAlong; attribute float aUp; uniform float uTime; uniform float uPhase; varying float vU; varying float vUp;
void main() {
  vU = aAlong; vUp = aUp;
  vec3 p = position;
  p.x += sin(aAlong * 9.0 + uTime * 0.35 + uPhase) * 60.0 + sin(aAlong * 23.0 - uTime * 0.5) * 18.0;
  p.y += sin(aAlong * 6.0 + uTime * 0.27 + uPhase) * 26.0;
  gl_Position = (projectionMatrix * modelViewMatrix * vec4(p, 1.0)).xyww;
}`;
const auroraFrag = /* glsl */ `
uniform float uTime; uniform float uPhase; uniform vec3 uA; uniform vec3 uB; uniform float uPower; varying float vU; varying float vUp;
void main() {
  float ray = 0.55 + 0.45 * sin(vU * 70.0 + uTime * 0.9 + uPhase + sin(vU * 21.0) * 2.0);
  float edge = smoothstep(0.0, 0.12, vU) * smoothstep(1.0, 0.88, vU);
  float v = smoothstep(0.0, 0.08, vUp) * pow(1.0 - vUp, 1.6);
  gl_FragColor = vec4(mix(uA, uB, vUp * 1.3) * ray * edge * v * uPower, 1.0);
}`;

const beamVert = /* glsl */ `
attribute float aT; varying float vT; varying vec3 vN; varying vec3 vV; varying float vUpM;
void main() { vT = aT; vUpM = position.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
const beamFrag = /* glsl */ `
uniform vec3 uColor; uniform float uPower; varying float vT; varying vec3 vN; varying vec3 vV; varying float vUpM;
// (gone before it reaches the road, 0.6 m below the lamps: else the road would cut it off in a hard line)
void main() { float soft = pow(abs(dot(normalize(vN), normalize(vV))), 1.5) * smoothstep(-0.5, 0.1, vUpM); gl_FragColor = vec4(uColor * uPower * soft * pow(max(0.0, 1.0 - vT), 1.7), 1.0); }`;

const _v = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _c = new THREE.Color();

export class WeatherFx {
  readonly wet: number;
  readonly uniforms: WetUniforms;
  /** Something for the ears: thunder rolls this long after the flash (s), or -1. */
  thunderIn = -1;
  /** 0..1 right now: inside a tunnel, in a dust section. */
  tunnel = 0;
  dust = 0;
  /** As of the last update, for what follows the cars in the picture. */
  cars: readonly LitCar[] = [];
  private readonly rc: RenderContext;
  private readonly look: Look;
  private readonly biome: Biome;
  private readonly group = new THREE.Group();
  private readonly far = new THREE.Group();
  private readonly own: Array<{ dispose(): void }> = [];
  private readonly rand = mulberry32(0x3ea7e);
  private readonly shift = new THREE.Vector3();
  private readonly tail = new THREE.Vector3();
  private readonly cam = new THREE.Vector3();
  private readonly time = { value: 0 };
  private readonly fallObj: THREE.Object3D | null = null;
  private readonly glowPower = { value: 1 };
  private readonly beamPower = { value: 0 };
  private readonly beams: THREE.InstancedMesh | null = null;
  private readonly bolt: THREE.Mesh | null = null;
  private readonly splash: WaterSplash | null = null;
  private readonly wades: readonly Water[];
  private readonly glowList: readonly number[];
  private readonly near: Array<{ i: number; d: number }> = [];
  /** Fewer lamps shine on the road on low quality. */
  private readonly lampSlots: number;
  private nextFlash = 4;
  private flash = 0;
  private flashAge = 9;
  private readonly calm: boolean;

  constructor(rc: RenderContext, biome: Biome, weather: WeatherId, night: number, density: number, roadMats: Iterable<THREE.MeshStandardMaterial>, glows: readonly number[], roadLights: readonly number[], waters: readonly Water[], cars: number, reduceMotion: boolean, cloud?: number) {
    this.rc = rc;
    this.biome = biome;
    this.calm = reduceMotion;
    this.glowList = roadLights;
    this.lampSlots = rc.quality === 'low' ? 3 : MIRROR_LAMPS;
    const W: Look = CONFIG.weather[weather];
    // The realistic look has a sky and flakes of its own
    const L: Look = rc.real ? { ...W, clouds: 0, stars: 0, fall: W.fall && (W.fall.kind === 'snow' && weather !== 'ashfall' ? { ...W.fall, count: Math.min(W.fall.count, CONFIG.real.fall.count * (weather === 'blizzard' ? 2 : 1)), size: CONFIG.real.fall.size * (weather === 'blizzard' ? 1.4 : 1), alpha: CONFIG.real.fall.alpha } : W.fall) } : W;
    this.look = L;
    this.wet = L.wet;
    this.group.name = 'weather';
    const mats = [...roadMats];
    this.uniforms = (mats.find((m) => m.userData['wet'])?.userData['wet'] as WetUniforms | undefined) ?? makeWetUniforms(L.wet, L.fall?.kind === 'rain');
    if (L.wet > 0) for (const m of mats) wetMaterial(m, this.uniforms, this.lampSlots);
    this.far.renderOrder = -1;
    if (L.fall) this.fallObj = this.precipitation(L.fall, density);
    if (L.clouds > 0) this.clouds(L.clouds, weather === 'clear' ? (cloud ?? L.cloud) : L.cloud, night);
    if (L.stars > 0) this.stars(density);
    if (L.aurora > 0) this.aurora();
    if (L.lightning && !this.calm) this.bolt = this.makeBolt();
    if (glows.length) this.glows(glows);
    this.beams = this.makeBeams(cars);
    this.wades = waters.filter((w) => w.zone.kind === 'wade');
    if (this.wades.length) {
      this.splash = this.keep(new WaterSplash(rc.quality === 'low'));
      this.group.add(this.splash.mesh);
    }
    this.glowPower.value = Math.min(1, 0.5 + (1 - L.sun) * 0.5 + night * 0.3);
    this.group.add(this.far);
    rc.scene.add(this.group);
  }

  private keep<T extends { dispose(): void }>(x: T): T {
    this.own.push(x);
    return x;
  }

  private film(m: THREE.ShaderMaterial): THREE.ShaderMaterial {
    return this.keep(filmed(m));
  }

  private precipitation(F: Fall, density: number): THREE.Object3D {
    const n = Math.round(F.count * Math.min(1, 0.2 + density));
    const geo = this.keep(new THREE.BufferGeometry());
    const box = new THREE.Vector3(X.boxM, X.boxHighM, X.boxM);
    const color = new THREE.Color(F.color);
    let o: THREE.Object3D;
    if (F.kind === 'rain') {
      const seed = new Float32Array(n * 6);
      const end = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        const s = [this.rand(), this.rand(), this.rand()];
        seed.set([...s, ...s], i * 6);
        end[i * 2 + 1] = 1;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
      geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
      geo.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
      const m = this.film(new THREE.ShaderMaterial({ vertexShader: lineVert, fragmentShader: lineFrag, transparent: true, depthWrite: false, uniforms: { uCam: { value: this.cam }, uShift: { value: this.shift }, uBox: { value: box }, uTail: { value: this.tail }, uColor: { value: color }, uAlpha: { value: F.alpha } } }));
      o = new THREE.LineSegments(geo, m);
    } else {
      const seed = new Float32Array(n * 3);
      const r = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        seed.set([this.rand(), this.rand(), this.rand()], i * 3);
        r[i] = this.rand();
      }
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
      geo.setAttribute('aR', new THREE.BufferAttribute(r, 1));
      const m = this.film(new THREE.ShaderMaterial({ vertexShader: dotVert, fragmentShader: dotFrag, defines: this.rc.real ? { SOFT: '' } : {}, transparent: true, depthWrite: false, uniforms: { uCam: { value: this.cam }, uShift: { value: this.shift }, uBox: { value: box }, uTime: this.time, uSize: { value: F.size }, uScale: POINT_SCALE, uSway: { value: F.kind === 'snow' ? 0.35 : 0.12 }, uColor: { value: color }, uAlpha: { value: F.alpha } } }));
      o = new THREE.Points(geo, m);
    }
    o.frustumCulled = false;
    o.renderOrder = 16;
    this.group.add(o);
    return o;
  }

  /** Flat-bottomed heaps of facets, far away, moving with the camera. */
  private clouds(n: number, color: number, night: number): void {
    const geo = this.keep(new THREE.IcosahedronGeometry(1, 0));
    const mat = this.keep(new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true, opacity: 0.92 }));
    const puffs = 5;
    const im = this.keep(new THREE.InstancedMesh(geo, mat, n * puffs));
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const base = new THREE.Color(color).multiplyScalar(1 - 0.55 * night);
    let k = 0;
    // Kept inside the far plane whatever the fog does to it
    const R = Math.min(560, this.rc.camera.far * 0.62);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + this.rand() * 0.5;
      const r = R * (0.8 + 0.4 * this.rand());
      const y = R * (0.2 + 0.24 * this.rand());
      const s = R * (0.05 + 0.05 * this.rand());
      for (let p = 0; p < puffs; p++) {
        const t = p / (puffs - 1) - 0.5;
        _v.set(Math.cos(a) * r - Math.sin(a) * t * s * 5, y + (0.5 - Math.abs(t)) * s * 0.7, Math.sin(a) * r + Math.cos(a) * t * s * 5);
        const w = s * (1.25 - Math.abs(t) * 1.1) * (0.85 + 0.3 * this.rand());
        im.setMatrixAt(k, _m.compose(_v, q.setFromEuler(e.set(0, this.rand() * 6.3, 0)), _x.set(w * 1.6, w * (0.62 + 0.25 * this.rand()), w * 1.6)));
        im.setColorAt(k, _c.copy(base).multiplyScalar(0.86 + 0.28 * this.rand()));
        k++;
      }
    }
    im.frustumCulled = false;
    im.renderOrder = -1;
    this.far.add(im);
    // Long thin streaks higher up, lit from below
    const bars = 9;
    const thin = this.keep(new THREE.InstancedMesh(geo, this.keep(new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true, opacity: 0.34, depthWrite: false })), bars * 2));
    for (let i = 0; i < bars * 2; i++) {
      const a = (Math.floor(i / 2) / bars) * Math.PI * 2 + 0.35 + (i % 2) * 0.16 + this.rand() * 0.2;
      const y = R * (0.13 + 0.3 * this.rand());
      _v.set(Math.cos(a) * R * 1.15, y, Math.sin(a) * R * 1.15);
      const s = R * (0.12 + 0.13 * this.rand());
      thin.setMatrixAt(i, _m.compose(_v, q.setFromEuler(e.set(0, -a + Math.PI / 2, 0)), _x.set(s, s * 0.035 + 1, s * 0.3)));
      thin.setColorAt(i, _c.copy(base).multiplyScalar(0.95 + 0.25 * this.rand()));
    }
    thin.frustumCulled = false;
    thin.renderOrder = -1.5;
    this.far.add(thin);
  }

  private stars(density: number): void {
    const n = Math.round(420 * Math.min(1, 0.4 + density));
    const p = new Float32Array(n * 3);
    const R = this.rc.camera.far * 0.9;
    for (let i = 0; i < n; i++) {
      const a = this.rand() * Math.PI * 2;
      const h = 0.06 + 0.9 * this.rand() ** 1.3;
      const c = Math.sqrt(1 - h * h);
      p.set([Math.cos(a) * c * R, h * R, Math.sin(a) * c * R], i * 3);
    }
    const g = this.keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = this.keep(new THREE.PointsMaterial({ color: 0xeef0ff, size: 2.1, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.9, depthWrite: false }));
    const o = new THREE.Points(g, m);
    o.frustumCulled = false;
    o.renderOrder = -1;
    this.far.add(o);
  }

  private aurora(): void {
    const seg = 60;
    for (const [phase, z, y, a, b, turn] of [[0, -520, 150, 0x2affa0, 0x7a4aff, 0.2], [2.1, -600, 210, 0x3affd0, 0xc84aff, -0.5], [4, -560, 180, 0x5aff8a, 0x4a7aff, 1.0]] as const) {
      const pos: number[] = [];
      const along: number[] = [];
      const upA: number[] = [];
      const idx: number[] = [];
      for (let i = 0; i <= seg; i++) {
        for (const u of [0, 1]) {
          pos.push((i / seg - 0.5) * 1100, y + u * 190, z);
          along.push(i / seg);
          upA.push(u);
        }
        if (i < seg) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      }
      const g = this.keep(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1));
      g.setAttribute('aUp', new THREE.Float32BufferAttribute(upA, 1));
      g.setIndex(idx);
      const m = this.film(new THREE.ShaderMaterial({ vertexShader: auroraVert, fragmentShader: auroraFrag, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: this.time, uPhase: { value: phase }, uA: { value: new THREE.Color(a) }, uB: { value: new THREE.Color(b) }, uPower: { value: 0.75 } } }));
      const o = new THREE.Mesh(g, m);
      o.rotation.y = -Math.PI / 2 + turn;
      o.frustumCulled = false;
      o.renderOrder = -1;
      this.far.add(o);
    }
  }

  private makeBolt(): THREE.Mesh {
    const g = this.keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9 * 18), 3));
    const m = new THREE.Mesh(g, this.keep(new THREE.MeshBasicMaterial({ color: 0xe8ecff, fog: false, transparent: true, side: THREE.DoubleSide })));
    m.visible = false;
    m.frustumCulled = false;
    this.far.add(m);
    return m;
  }

  /** A new zigzag somewhere ahead. */
  private strike(): void {
    const b = this.bolt;
    if (!b) return;
    const p = b.geometry.getAttribute('position') as THREE.BufferAttribute;
    const R = Math.min(420, this.rc.camera.far * 0.8);
    const dir = this.rc.camera.getWorldDirection(_v);
    const a = Math.atan2(dir.z, dir.x) + (this.rand() - 0.5) * 1.3;
    let x = Math.cos(a) * R;
    let y = R * 0.55;
    let z = Math.sin(a) * R;
    const sx = -Math.sin(a);
    const sz = Math.cos(a);
    let v = 0;
    for (let i = 0; i < 9; i++) {
      const w = 3.4 * (1 - i / 11);
      const off = (this.rand() - 0.5) * 46;
      const nx = x + sx * off;
      const nz = z + sz * off;
      const ny = y - R * 0.066 - this.rand() * R * 0.02;
      const quad = [x - sx * w, y, z - sz * w, x + sx * w, y, z + sz * w, nx, ny, nz, nx, ny, nz, nx + sx * w * 1.6, ny, nz + sz * w * 1.6, x + sx * w, y, z + sz * w];
      for (let k = 0; k < 6; k++) p.setXYZ(v++, quad[k * 3] ?? 0, quad[k * 3 + 1] ?? 0, quad[k * 3 + 2] ?? 0);
      x = nx;
      y = ny;
      z = nz;
    }
    p.needsUpdate = true;
  }

  private glows(list: readonly number[]): void {
    const n = list.length / 7;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const size = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos.set(list.slice(i * 7, i * 7 + 3), i * 3);
      size[i] = list[i * 7 + 3] ?? 1;
      col.set(list.slice(i * 7 + 4, i * 7 + 7), i * 3);
    }
    const g = this.keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.computeBoundingSphere();
    const m = this.film(new THREE.ShaderMaterial({ vertexShader: glowVert, fragmentShader: glowFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uScale: POINT_SCALE, uPower: this.glowPower } }));
    const o = new THREE.Points(g, m);
    o.renderOrder = 14;
    this.group.add(o);
  }

  /** Cones of light in front of every car (two per car). */
  private makeBeams(cars: number): THREE.InstancedMesh {
    const len = 15;
    const g = this.keep(new THREE.CylinderGeometry(0.14, 1.9, len, 9, 4, true));
    const t = new Float32Array(g.getAttribute('position').count);
    for (let i = 0; i < t.length; i++) t[i] = 0.5 - g.getAttribute('position').getY(i) / len;
    g.setAttribute('aT', new THREE.BufferAttribute(t, 1));
    // Points forward (+x) from the lamp
    g.translate(0, -len / 2, 0).rotateZ(Math.PI / 2);
    const m = this.keep(new THREE.ShaderMaterial({ vertexShader: beamVert.replace('modelViewMatrix * vec4(position', 'modelViewMatrix * instanceMatrix * vec4(position').replace('normalMatrix * normal', 'normalMatrix * mat3(instanceMatrix) * normal'), fragmentShader: beamFrag, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uColor: { value: new THREE.Color(0xffe2b4) }, uPower: this.beamPower } }));
    const im = this.keep(new THREE.InstancedMesh(g, m, cars * 2));
    im.frustumCulled = false;
    im.renderOrder = 13;
    this.group.add(im);
    return im;
  }

  /** How dark it is around the player: 0 bright dusk .. 1 tunnel or night. */
  get dark(): number {
    return Math.min(1, this.look.beam + this.tunnel * 0.8);
  }

  /** Once per drawn frame. vel: the player's speed vector; zones: around him. */
  update(dt: number, vel: THREE.Vector3, zones: readonly Zone[], s: number, cars: readonly LitCar[]): void {
    this.time.value += dt;
    this.cars = cars;
    const rc = this.rc;
    this.cam.copy(rc.camera.position);
    this.far.position.copy(rc.camera.position);
    // The sky drifts
    this.far.rotation.y = this.time.value * 0.0022;
    // Tunnels and dust
    let tunnel = 0;
    let dust = 0;
    for (const z of zones) {
      if (z.kind !== 'tunnel' && z.kind !== 'dust') continue;
      const into = Math.min(s - z.from, z.to - s) + (z.kind === 'dust' ? X.zoneInM : 6);
      const k = Math.max(0, Math.min(1, into / (z.kind === 'dust' ? X.zoneInM * 2 : 16)));
      if (z.kind === 'tunnel') tunnel = Math.max(tunnel, k);
      else dust = Math.max(dust, k);
    }
    this.tunnel += (tunnel - this.tunnel) * Math.min(1, dt * 7);
    this.dust += (dust - this.dust) * Math.min(1, dt * 3);
    // Lightning: one soft pulse
    if (this.look.lightning && !this.calm) {
      this.nextFlash -= dt;
      this.flashAge += dt;
      if (this.nextFlash <= 0) {
        this.nextFlash = X.lightningS[0] + this.rand() * (X.lightningS[1] - X.lightningS[0]);
        this.flashAge = 0;
        this.thunderIn = 0.5 + this.rand() * 1.6;
        this.strike();
      }
      this.flash = this.flashAge < 0.06 ? this.flashAge / 0.06 : Math.exp(-(this.flashAge - 0.06) * 5.5);
      if (this.bolt) {
        this.bolt.visible = this.flashAge < 0.3;
        (this.bolt.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - this.flashAge / 0.3);
      }
    }
    rc.shade(1 - (1 - X.tunnelLight) * this.tunnel, this.flash * X.flash * (1 - this.tunnel));
    rc.dust(this.dust, X.dustColor[baseOf(this.biome)]);
    // What falls: its own speed plus wind; rain leans with the speed of the car
    const F = this.look.fall;
    if (F) {
      _v.set(F.wind[0], -F.speed, F.wind[1]);
      this.shift.addScaledVector(_v, dt);
      if (F.kind === 'rain') this.tail.copy(_v).addScaledVector(vel, -0.62).multiplyScalar(-0.026 * F.size);
      if (this.fallObj) this.fallObj.visible = this.tunnel < 0.6;
    }
    this.lamps(cars);
    if (this.splash) {
      cars.forEach((c, i) => {
        const w = c.visible ? this.wades.find((f) => c.y < f.y + 1.1 && inWater(f, c.x, c.z, 0)) : undefined;
        if (w) this.splash?.drive(i, c.x, w.y, c.z, c.fx, c.fz, c.speed, dt);
      });
      this.splash.update(dt);
    }
    // Mirror: the sky's own colours for rays that leave the screen
    if (this.wet > 0) {
      const u = this.uniforms;
      u.uWetTime.value = this.time.value;
      const su = rc.sky.mat.uniforms;
      const haze = su['uHazeCol']?.value as THREE.Color;
      const h = (su['uHaze']?.value as number) ?? 0;
      const f = (su['uFlash']?.value as number) ?? 0;
      const dim = 1 - 0.8 * this.tunnel;
      for (const [to, from, k] of [[u.uSkyTop, 'uTop', 0.7], [u.uSkyMid, 'uMid', 0.85], [u.uSkyLow, 'uHorizon', 1]] as const) {
        to.value.copy(su[from]?.value as THREE.Color).lerp(haze, h * k).multiplyScalar(dim);
        to.value.r += 0.5 * f;
        to.value.g += 0.52 * f;
        to.value.b += 0.72 * f;
      }
      if (rc.real) {
        rc.real.sky.mirrored(u.uSkyTop.value, u.uSkyMid.value, u.uSkyLow.value, this.rc.camera.getWorldDirection(_v));
        for (const c of [u.uSkyTop.value, u.uSkyMid.value, u.uSkyLow.value]) c.multiplyScalar(dim);
      }
      u.uSpecks.value = F?.kind === 'rain' ? 1 - this.tunnel : 0;
      this.mirrorLamps(u);
      this.mirrorTails(u, cars);
    }
  }

  /** The nearest lamps get a streak on the wet road. */
  private mirrorLamps(u: WetUniforms): void {
    const g = this.glowList;
    const near = this.near;
    near.length = 0;
    const reach = X.lampReachM;
    const look = this.rc.camera.getWorldDirection(_v);
    for (let i = 0; i < g.length; i += 7) {
      const d = Math.hypot((g[i] ?? 0) - this.cam.x, (g[i + 2] ?? 0) - this.cam.z);
      // Behind the camera it cannot be seen in the road
      if (d < reach && ((g[i] ?? 0) - this.cam.x) * look.x + ((g[i + 2] ?? 0) - this.cam.z) * look.z > -4) near.push({ i, d });
    }
    near.sort((a, b) => a.d - b.d);
    // The one that would be the ninth sets where the others have faded out, so none pops in or out
    const edge = Math.min(reach, near[this.lampSlots]?.d ?? reach);
    for (let k = 0; k < this.lampSlots; k++) {
      const n = near[k];
      const v = u.uLamp.value[MIRROR_TAILS + k];
      if (!v) continue;
      if (!n) {
        v.w = 0;
        continue;
      }
      const fade = Math.min(1, (edge - n.d) / (edge * 0.3));
      v.set(g[n.i] ?? 0, g[n.i + 1] ?? 0, g[n.i + 2] ?? 0, Math.max(0, fade) * this.glowPower.value * ((g[n.i + 3] ?? 4) / 4.5));
      u.uLampCol.value[MIRROR_TAILS + k]?.setRGB(g[n.i + 4] ?? 1, g[n.i + 5] ?? 1, g[n.i + 6] ?? 1);
    }
  }

  /** Red streaks behind the player and the nearest cars ahead. */
  private mirrorTails(u: WetUniforms, cars: readonly LitCar[]): void {
    const near = this.near;
    near.length = 0;
    cars.forEach((c, i) => {
      if (c.visible) near.push({ i, d: i === 0 ? 0 : Math.hypot(c.x - this.cam.x, c.z - this.cam.z) });
    });
    near.sort((a, b) => a.d - b.d);
    const slots = MIRROR_TAILS / 2;
    const edge = Math.min(90, near[slots]?.d ?? 90);
    for (let k = 0; k < slots; k++) {
      const n = near[k];
      const c = n ? cars[n.i] : undefined;
      for (const side of [0, 1]) {
        const v = u.uLamp.value[k * 2 + side];
        if (!v) continue;
        if (!n || !c) {
          v.w = 0;
          continue;
        }
        const q = side ? 0.6 : -0.6;
        const x = c.x - c.fx * 2.1 - c.fz * q;
        const z = c.z - c.fz * 2.1 + c.fx * q;
        const dx = this.cam.x - x;
        const dz = this.cam.z - z;
        const d = Math.hypot(dx, dz) || 1;
        const facing = Math.max(0, -(c.fx * dx + c.fz * dz) / d);
        const fade = n.i === 0 ? 1 : Math.max(0, Math.min(1, (edge - d) / (edge * 0.3)));
        v.set(x, c.y + X.tailUpM - c.slope * 2.1, z, facing * fade * (c.brake ? 1.6 : 0.62));
        u.uLampCol.value[k * 2 + side]?.setRGB(1, 0.05, 0.07);
      }
    }
  }

  /** Last frame's picture for the road to mirror (render/post.ts), and the camera that will draw this one. */
  mirror(tex: THREE.Texture | null): void {
    const u = this.uniforms;
    u.uMirror.value = tex;
    u.uMirrorOn.value = tex ? 1 : 0;
    const c = this.rc.camera;
    c.updateMatrixWorld();
    u.uViewProj.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
  }

  private lamps(cars: readonly LitCar[]): void {
    const power = this.dark;
    this.beamPower.value = Math.max(0, power - 0.15) * (this.rc.real ? CONFIG.real.beam : 0.16);
    const me = cars[0];
    const head = this.rc.head;
    if (head && me) {
      const H = X.head;
      head.intensity = me.visible ? H.intensity * Math.max(0, power - 0.1) * (this.rc.real ? CONFIG.real.headlight : 1) : 0;
      head.position.set(me.x + me.fx * 1.6, me.y + 0.9, me.z + me.fz * 1.6);
      head.target.position.set(me.x + me.fx * 26, me.y - 1.1 + me.slope * 26, me.z + me.fz * 26);
      head.target.updateMatrixWorld();
      this.rc.real?.headlights(me.visible ? Math.max(0, power - 0.1) : 0, head.position.x, head.position.y, head.position.z, head.target.position);
    }
    const b = this.beams;
    cars.forEach((c, i) => {
      for (const side of [-1, 1]) {
        const k = i * 2 + (side > 0 ? 1 : 0);
        const rx = -c.fz * side;
        const rz = c.fx * side;
        if (b) {
          if (!c.visible) b.setMatrixAt(k, _m.makeScale(0, 0, 0));
          else {
            // Dipped a little, turned out a little
            _x.set(c.fx + rx * 0.035, c.slope - 0.07, c.fz + rz * 0.035).normalize();
            _z.set(rx * side, 0, rz * side);
            _y.crossVectors(_z, _x).normalize();
            _z.crossVectors(_x, _y);
            _m.makeBasis(_x, _y, _z).setPosition(c.x + c.fx * 1.95 + rx * 0.58, c.y + 0.12, c.z + c.fz * 1.95 + rz * 0.58);
            b.setMatrixAt(k, _m);
          }
        }
      }
    });
    if (b) b.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mirror(null);
    this.group.removeFromParent();
    for (const o of this.own) o.dispose();
    this.rc.shade(1, 0);
    this.rc.dust(0, 0);
    if (this.rc.head) this.rc.head.intensity = 0;
  }
}
