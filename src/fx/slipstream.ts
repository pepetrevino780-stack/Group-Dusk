// The slipstream made visible: thin ribbons of air stream off the car ahead, back along the path between the two
// cars, and close around the player's car as the tow builds up. Before that a faint start of it shows where to
// tuck in; pulling out with a good tow bursts it open. Drawn from the real tow (Vehicle.mods.draft), one draw call,
// no allocation per frame: the ribbons follow a curve between the cars in the vertex shader.
import * as THREE from 'three';
import { CONFIG } from '../config';
import { mulberry32 } from '../core/rng';

const F = CONFIG.draftFx;
const SEG = 9;

const vert = /* glsl */ `
attribute vec4 aSeed; attribute vec2 aCorner;
uniform vec3 uP0; uniform vec3 uP1; uniform vec3 uP2; uniform vec3 uP3; uniform vec3 uBack;
uniform float uTail; uniform float uFlow; uniform float uTime; uniform float uLevel; uniform float uReach; uniform float uBurst; uniform float uAlpha; uniform float uWidth;
varying float vA; varying float vHead;
// t 0 = tail of the car ahead, 1 = the player's car, beyond = behind him
vec3 spine(float t) {
  float k = clamp(t, 0.0, 1.0);
  float m = 1.0 - k;
  vec3 p = m * m * m * uP0 + 3.0 * m * m * k * uP1 + 3.0 * m * k * k * uP2 + k * k * k * uP3;
  return p + uBack * max(0.0, t - 1.0);
}
vec3 air(float t, float turn, float seed) {
  vec3 along = normalize(spine(t + 0.02) - spine(t - 0.02) + vec3(1e-4, 0.0, 0.0));
  vec3 side = normalize(cross(along, vec3(0.0, 1.0, 0.0)));
  float open = smoothstep(0.0, 1.0, t);
  float wob = 1.0 + 0.07 * sin(uTime * 5.0 + seed * 40.0 + t * 7.0);
  float r = wob * (1.0 + uBurst * 0.75 * smoothstep(0.3, 1.0, t));
  float a = turn + 0.16 * sin(uTime * 1.7 + seed * 25.0) * t;
  return spine(t) + side * cos(a) * mix(0.8, 1.5, open) * r + vec3(0.0, 1.0, 0.0) * sin(a) * mix(0.62, 1.18, open) * r;
}
void main() {
  float len = aSeed.z * (0.55 + 0.45 * uLevel);
  float head = fract(aSeed.y + uFlow * (0.8 + 0.4 * aSeed.w)) * (1.0 + len);
  float u = head - len * aCorner.x;
  float t = clamp(u, 0.0, 1.0) * (1.0 + uTail);
  // From a little under the sills up over the roof
  float turn = mix(-0.22, 3.36, aSeed.x);
  vec4 a = viewMatrix * vec4(air(t, turn, aSeed.w), 1.0);
  vec4 b = viewMatrix * vec4(air(t + 0.03, turn, aSeed.w), 1.0);
  vec2 dir = normalize(b.xy / min(-0.3, b.z) - a.xy / min(-0.3, a.z) + vec2(1e-5, 0.0));
  float taper = (1.0 - aCorner.x) * smoothstep(0.0, 0.12, aCorner.x + 0.04);
  a.xy += vec2(-dir.y, dir.x) * aCorner.y * (uWidth + 0.0024 * -a.z) * (0.25 + 0.75 * taper);
  vHead = 1.0 - aCorner.x;
  vA = uAlpha * taper * step(0.0, u) * step(u, 1.0)
    * smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(uReach * 0.72, uReach, t))
    * smoothstep(0.9, 3.2, -a.z);
  gl_Position = vA > 0.003 ? projectionMatrix * a : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const frag = /* glsl */ `
uniform vec3 uCool; uniform vec3 uHot; uniform float uLevel; varying float vA; varying float vHead;
void main() {
  vec3 c = mix(uCool, uHot, pow(vHead, 3.0) * (0.15 + 0.65 * uLevel));
  // Half paint, half light: stays cyan over orange gravel and still glows at night
  gl_FragColor = vec4(c * vA, vA * 0.7);
}`;

const _back = new THREE.Vector3();
const _fwd = new THREE.Vector3();

export interface TowView {
  /** The drawn car ahead, or null when there is none to follow. */
  lead: THREE.Object3D | null;
  leadHalfLen: number;
  me: THREE.Object3D;
  vel: THREE.Vector3;
  /** The tow the car really has, 0..1. */
  level: number;
  /** 0..1: how near the car is to the place where a tow starts. */
  hint: number;
}

export class SlipstreamFx {
  readonly mesh: THREE.Mesh;
  /** "Reduce motion": a calm, faint version without the burst. */
  calm = false;
  /** 1 the moment the player pulls out with a good tow, then fading. */
  burst = 0;
  private readonly geo = new THREE.BufferGeometry();
  private readonly mat: THREE.ShaderMaterial;
  private readonly u: Record<'uP0' | 'uP1' | 'uP2' | 'uP3' | 'uBack', { value: THREE.Vector3 }>;
  private readonly n: Record<'uTail' | 'uFlow' | 'uTime' | 'uLevel' | 'uReach' | 'uBurst' | 'uAlpha' | 'uWidth', { value: number }>;
  private lead: THREE.Object3D | null = null;
  private leadHalf = 2;
  private fade = 0;
  private waited = 0;
  private best = 0;
  private last = 0;

  constructor(scene: THREE.Scene, density: number) {
    const n = Math.max(F.countMin, Math.round(F.count * density));
    const rand = mulberry32(0x70a1);
    const per = (SEG + 1) * 2;
    const seed = new Float32Array(n * per * 4);
    const corner = new Float32Array(n * per * 2);
    const idx: number[] = [];
    for (let i = 0; i < n; i++) {
      // Spread evenly over the arch, then a little chance
      const s = [(i + rand() * 0.8) / n, rand(), F.streak[0] + rand() * (F.streak[1] - F.streak[0]), rand()];
      for (let k = 0; k <= SEG; k++) {
        for (const e of [0, 1]) {
          const o = i * per + k * 2 + e;
          seed.set(s, o * 4);
          corner[o * 2] = k / SEG;
          corner[o * 2 + 1] = e ? 1 : -1;
        }
        const o = i * per + k * 2;
        if (k < SEG) idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3);
      }
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * per * 3), 3));
    this.geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    this.geo.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2));
    this.geo.setIndex(idx);
    const v3 = (): { value: THREE.Vector3 } => ({ value: new THREE.Vector3() });
    this.u = { uP0: v3(), uP1: v3(), uP2: v3(), uP3: v3(), uBack: v3() };
    this.n = { uTail: { value: 0.3 }, uFlow: { value: 0 }, uTime: { value: 0 }, uLevel: { value: 0 }, uReach: { value: 0 }, uBurst: { value: 0 }, uAlpha: { value: 0 }, uWidth: { value: F.widthM } };
    this.mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...this.u, ...this.n, uCool: { value: new THREE.Color(F.cool) }, uHot: { value: new THREE.Color(F.hot) } },
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 19;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** Returns true the moment a good tow bursts open (sound). */
  update(dt: number, w: TowView): boolean {
    let popped = false;
    // Only a tow that is building counts, so one pull-out is one burst
    if (w.level > this.last) this.best = Math.max(this.best, w.level);
    this.last = w.level;
    if (this.best > F.popFrom && w.level < this.best - 0.12) {
      this.burst = this.calm ? 0 : 1;
      this.best = 0;
      popped = true;
    } else if (w.level < 0.05) this.best = 0;
    this.burst = Math.max(0, this.burst - F.popFall * dt);

    // In a pack the car ahead can change back and forth: stay with one for a moment, then change over quickly
    const other = w.lead !== null && w.lead !== this.lead;
    this.waited = other ? this.waited + dt : 0;
    if (other && this.fade < 0.05) {
      this.lead = w.lead;
      this.leadHalf = w.leadHalfLen;
      this.waited = 0;
    }
    const stay = w.lead !== null && (w.lead === this.lead || this.waited < F.stayS);
    this.fade = stay ? Math.min(1, this.fade + dt * 8) : Math.max(0, this.fade - dt * (w.lead ? 14 : 3));
    const strength = Math.max(w.level, this.burst * 0.9, w.hint * F.hint);
    const lead = this.lead;
    const n = this.n;
    n.uAlpha.value = this.fade * F.alpha * (0.15 + 0.85 * strength) * Math.min(1, strength * 5) * (this.calm ? 0.55 : 1) * (w.level > 0.97 && !this.calm ? 1 + 0.12 * Math.sin(n.uTime.value * 11) : 1);
    this.mesh.visible = lead !== null && lead.visible && n.uAlpha.value > 0.01;
    if (!this.mesh.visible || !lead) return popped;

    const dist = this.place(lead, w);
    n.uTail.value = F.behindM / dist;
    n.uLevel.value = Math.max(w.level, this.burst);
    // The hint stays near the car ahead; with the tow it reaches the player and closes round him
    n.uReach.value = (F.hintReach + (1.02 + n.uTail.value - F.hintReach) * Math.max(Math.min(1, w.level * 1.6), this.burst)) as number;
    n.uBurst.value = this.burst > 0 ? 1 - this.burst : 0;
    n.uTime.value = (n.uTime.value + dt) % 1000;
    n.uFlow.value = (n.uFlow.value + (dt * (F.flow[0] + (F.flow[1] - F.flow[0]) * n.uLevel.value) * (this.calm ? 0.4 : 1)) / (dist + F.behindM)) % 1000;
    return popped;
  }

  /** Curve from the tail of the car ahead to the player's car, leaving each the way it points. */
  private place(lead: THREE.Object3D, w: TowView): number {
    const { uP0, uP1, uP2, uP3, uBack } = this.u;
    _back.set(-1, 0, 0).applyQuaternion(lead.quaternion);
    uP0.value.copy(lead.position).addScaledVector(_back, this.leadHalf * 0.85);
    uP0.value.y += F.liftM;
    // Along the way the player's car moves: in a slide its nose points elsewhere
    const sp = w.vel.length();
    if (sp > 4) _fwd.copy(w.vel).multiplyScalar(1 / sp);
    else _fwd.set(1, 0, 0).applyQuaternion(w.me.quaternion);
    uP3.value.copy(w.me.position);
    uP3.value.y += F.liftM;
    const dist = Math.max(2.5, uP0.value.distanceTo(uP3.value));
    uP1.value.copy(uP0.value).addScaledVector(_back, dist / 3);
    uP2.value.copy(uP3.value).addScaledVector(_fwd, dist / 3);
    uBack.value.copy(_fwd).multiplyScalar(-dist);
    return dist;
  }

  clear(): void {
    this.fade = this.burst = this.best = this.last = this.waited = 0;
    this.lead = null;
    this.mesh.visible = false;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}
