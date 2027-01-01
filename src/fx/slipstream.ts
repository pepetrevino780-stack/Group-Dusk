// The slipstream made visible: streamlines leave the outline of the car ahead, narrow into a stream between the two
// cars, part at the player's nose, run along his flanks and close again behind the bumper. Everything follows what
// the race really does: the tow (Vehicle.mods.draft), the catch-up boost (mods.catchUp), both cars' positions and
// the way the player is turning. One draw call; ribbons, veils and motes are placed in the vertex shader, so nothing
// is created or moved on the CPU while driving.
//
// Stages: detect (a car within reach: a few motes and faint lines at its tail) -> build (more lines, reaching
// further) -> active (the whole stream) -> exit (the source dries up, the last air flows past). A catch-up boost
// is its own thing: a wave of brighter, faster air that runs over the player's car from nose to tail.
import * as THREE from 'three';
import { filmed } from '../render/film';
import { CONFIG } from '../config';
import { mulberry32 } from '../core/rng';

const F = CONFIG.draftFx;
const SEG = 22;
/** What an instance is drawn as. */
const KIND = { line: 0, veil: 1, own: 2, mote: 3 } as const;

const vert = /* glsl */ `
attribute vec4 aSeed;   // place on the outline -1..1, start, length, chance
attribute vec4 aCorner; // along 0 (front) .. 1, across -1..1, kind, rank
uniform vec3 uP0; uniform vec3 uP1; uniform vec3 uP2; uniform vec3 uP3; uniform vec3 uBack; uniform vec3 uBend;
uniform float uDist; uniform float uHalf; uniform float uTail; uniform float uFlow; uniform float uOwnFlow; uniform float uTime;
uniform float uShow; uniform float uDense; uniform float uReach; uniform float uFrom; uniform float uGain; uniform float uOwn; uniform float uPunch; uniform float uWave; uniform float uWidth;
varying vec4 vShape; varying float vA; varying float vTone;
const float PI = 3.14159265;

// s: metres from the tail of the car ahead, uDist = the middle of the player's car
vec3 spine(float s) {
  float k = clamp(s / uDist, 0.0, 1.0);
  float m = 1.0 - k;
  vec3 p = m * m * m * uP0 + 3.0 * m * m * k * uP1 + 3.0 * m * k * k * uP2 + k * k * k * uP3;
  float b = max(0.0, s - uDist);
  return p + uBack * b + uBend * b * b;
}
// Half width and height of the stream
vec2 tube(float s) {
  float nose = max(1.0, uDist - uHalf);
  vec2 r = mix(vec2(0.86, 0.62), mix(vec2(0.8, 0.58), vec2(0.6, 0.4), uShow), smoothstep(0.0, nose * 0.62, s));
  r = mix(r, vec2(1.16, 0.8), smoothstep(nose - 4.2, nose + 1.6, s));
  return mix(r, vec2(0.74, 0.44), smoothstep(uDist + uHalf - 0.5, uDist + uHalf + 3.4, s));
}
vec3 air(float s, float a, float seed, float spread) {
  vec3 d = normalize(spine(s + 0.3) - spine(s - 0.3) + vec3(1e-4, 0.0, 0.0));
  vec3 side = normalize(cross(d, vec3(0.0, 1.0, 0.0)));
  // The two halves roll in toward each other, slowly
  a -= sign(cos(a)) * (0.16 * sin(s * 0.21 + seed * 6.3) - 0.42 * smoothstep(uDist, uDist + uTail, s));
  vec2 r = tube(s) * spread;
  return spine(s) + side * (cos(a) * r.x + 0.07 * sin(s * 0.45 - uTime * 1.5 + seed * 31.0)) + vec3(0.0, 1.0, 0.0) * (sin(a) * r.y + 0.045 * sin(s * 0.38 - uTime * 1.2 + seed * 17.0));
}
void main() {
  float kind = aCorner.z;
  bool own = kind > 1.5 && kind < 2.5;
  bool mote = kind > 2.5;
  float along = aCorner.x;
  float from = own ? max(0.2, uDist - uHalf - 4.0) : 0.0;
  float len = aSeed.z * (mote ? 0.07 : 1.0) * (0.7 + 0.3 * uShow + 0.7 * uPunch);
  float span = uDist + uTail + len - from;
  float s = from + fract(aSeed.y + (own ? uOwnFlow : uFlow) * (0.86 + 0.28 * aSeed.w)) * span - len * along;
  // Most lines run along the flanks, few over the roof
  float v = aSeed.x;
  float a = 0.5 * PI * (1.0 - sign(v) * pow(abs(v), 0.62) * 1.1);
  // The boost: a wave that opens the stream as it passes
  float wave = uPunch * exp(-pow((s - uWave) / 2.6, 2.0));
  float spread = (mote ? 0.72 + 0.5 * aSeed.w : own ? 1.0 + 0.16 * aSeed.w : 0.86 + 0.24 * aSeed.w) + 0.2 * wave;
  vec4 p = viewMatrix * vec4(air(s, a, aSeed.w, spread), 1.0);
  vec4 q = viewMatrix * vec4(air(s + 0.12, a, aSeed.w, spread), 1.0);
  vec2 dir = normalize(q.xy / min(-0.3, q.z) - p.xy / min(-0.3, p.z) + vec2(1e-5, 0.0));
  float depth = -p.z;
  float ends = mote ? 1.0 : pow(max(0.0, sin(PI * along)), 0.75);
  float wide = mote ? 0.026 + 0.02 * aSeed.w + 0.0036 * depth : (kind > 0.5 && kind < 1.5 ? 0.3 : uWidth * (own ? 1.0 + 0.35 * uPunch : 1.0)) + 0.0048 * depth;
  p.xy += vec2(-dir.y, dir.x) * aCorner.y * wide * (0.35 + 0.65 * ends);
  float there = smoothstep(from, from + (own ? 3.4 : 1.2), s) * (1.0 - smoothstep(uDist + uHalf + 0.8, uDist + uTail, s));
  if (!own) there *= smoothstep(uFrom - 0.5, uFrom + 2.2, s) * (mote ? 1.0 : 1.0 - smoothstep(uReach - 3.2, uReach, s));
  // Lines join in one after another as the tow grows
  float joined = smoothstep(aCorner.w, aCorner.w + 0.22, (own ? uOwn : uDense) * 1.22);
  float light = own ? uOwn * (0.8 - 0.12 * uShow) + 0.15 * uPunch : uGain * mix(2.0, 1.0, smoothstep(0.0, uDist, s)); // small in the distance: a little stronger there
  vA = joined * there * ends * light * (1.0 + 0.55 * wave) * smoothstep(1.1, 3.6, depth)
    * mix(1.0, 0.22, smoothstep(0.5, 0.9, sin(a)) * smoothstep(uDist - uHalf - 1.0, uDist - uHalf + 1.5, s)); // hardly any over the player's roof and window
  if (mote) vA *= 0.55 + 0.45 * sin(uTime * 3.0 + aSeed.w * 40.0);
  vShape = vec4(along * 2.0 - 1.0, aCorner.y, mote ? 2.0 : kind > 0.5 && kind < 1.5 ? 1.0 : 0.0, clamp(0.15 + 0.35 * uShow + 0.55 * wave, 0.0, 1.0));
  vTone = fract(aSeed.w * 7.0);
  gl_Position = vA > 0.004 ? projectionMatrix * p : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const frag = /* glsl */ `
uniform vec3 uCool; uniform vec3 uTeal; uniform vec3 uHot; uniform float uPaint; uniform float uSolid;
varying vec4 vShape; varying float vA; varying float vTone;
void main() {
  float y = abs(vShape.y);
  // A fine thread in a soft edge; veils are all edge, motes are round
  float core = exp(-y * y * 24.0);
  float edge = exp(-y * y * 3.4) * (1.0 - smoothstep(0.7, 1.0, y));
  float a = vShape.z < 0.5 ? 0.62 * core + 0.26 * edge : 0.13 * edge;
  if (vShape.z > 1.5) {
    float r = min(1.0, dot(vShape.xy, vShape.xy));
    core = (1.0 - r) * (1.0 - r);
    a = 0.85 * core;
  }
  a *= vA * uSolid;
  vec3 c = mix(mix(uCool, uTeal, vTone), uHot, core * vShape.w);
  gl_FragColor = vec4(film(c) * a, a * uPaint);
}`;

const _back = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _acc = new THREE.Vector3();
const _tail = new THREE.Vector3();

export interface TowView {
  /** The drawn car ahead, or null when there is none to follow. */
  lead: THREE.Object3D | null;
  leadHalfLen: number;
  me: THREE.Object3D;
  meHalfLen: number;
  vel: THREE.Vector3;
  /** The tow the car really has, 0..1. */
  level: number;
  /** 0..1: how near the car is to the place where a tow starts. */
  hint: number;
  /** The catch-up boost the car really has, 0..1. */
  boost: number;
}

export type TowStage = 'off' | 'detect' | 'build' | 'active' | 'exit';

type Vec = 'uP0' | 'uP1' | 'uP2' | 'uP3' | 'uBack' | 'uBend';
type Num = 'uDist' | 'uHalf' | 'uTail' | 'uFlow' | 'uOwnFlow' | 'uTime' | 'uShow' | 'uDense' | 'uReach' | 'uFrom' | 'uGain' | 'uOwn' | 'uPunch' | 'uWave' | 'uWidth' | 'uPaint';

const toward = (v: number, to: number, step: number): number => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));
const smooth = (x: number): number => {
  const k = Math.max(0, Math.min(1, x));
  return k * k * (3 - 2 * k);
};

export class SlipstreamFx {
  readonly mesh: THREE.Mesh;
  /** "Reduce motion": fainter, slower, no boost wave. */
  calm = false;
  /** How much of the stream is drawn, 0..1: follows the tow, never in jumps. Camera and sound use it too. */
  show = 0;
  /** The boost wave, 0..1: up at once, gone in about a second. */
  punch = 0;
  stage: TowStage = 'off';
  private readonly geo = new THREE.BufferGeometry();
  private readonly mat: THREE.ShaderMaterial;
  private readonly u: Record<Vec, { value: THREE.Vector3 }>;
  private readonly n: Record<Num, { value: number }>;
  private lead: THREE.Object3D | null = null;
  private leadHalf = 2;
  /** Faint start of the stream near the car ahead. */
  private near = 0;
  private waited = 0;
  /** Just changed to another car: the source glides over to it instead of jumping. */
  private readonly glide = new THREE.Vector3();
  /** Exit: the stream has dried up this far (m from its source). */
  private dried = 0;
  /** Where the source was, from the player's car: kept while the stream dries up. */
  private readonly source = new THREE.Vector3(12, 0, 0);
  private sinceBoost = Infinity;
  private restS = Infinity;
  private carried = 0;
  private readonly velWas = new THREE.Vector3();
  private readonly bend = new THREE.Vector3();

  constructor(scene: THREE.Scene, density: number) {
    const rand = mulberry32(0x70a1);
    const many = (n: number): number => Math.max(3, Math.round(n * Math.max(F.leastDensity, Math.min(1, density))));
    const list: Array<[number, number]> = [[KIND.veil, many(F.veils)], [KIND.line, many(F.lines)], [KIND.own, many(F.own)], [KIND.mote, many(F.motes)]];
    const seed: number[] = [];
    const corner: number[] = [];
    const idx: number[] = [];
    let at = 0;
    for (const [kind, n] of list) {
      const seg = kind === KIND.mote ? 1 : SEG;
      for (let i = 0; i < n; i++) {
        const place = ((i + 0.15 + rand() * 0.7) / n) * 2 - 1; // spread evenly over the outline, then a little chance
        const s = [place, rand(), F.lengthM[0] + rand() * (F.lengthM[1] - F.lengthM[0]), rand()];
        const rank = ((i * 0.618) % 1) * 0.92;
        for (let k = 0; k <= seg; k++) {
          for (const e of [-1, 1]) {
            seed.push(...s);
            corner.push(k / seg, e, kind, rank);
          }
          if (k < seg) idx.push(at, at + 1, at + 2, at + 2, at + 1, at + 3);
          at += 2;
        }
      }
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at * 3), 3));
    this.geo.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(seed), 4));
    this.geo.setAttribute('aCorner', new THREE.BufferAttribute(new Float32Array(corner), 4));
    this.geo.setIndex(idx);
    const v3 = (): { value: THREE.Vector3 } => ({ value: new THREE.Vector3() });
    this.u = { uP0: v3(), uP1: v3(), uP2: v3(), uP3: v3(), uBack: v3(), uBend: v3() };
    const num = (value = 0): { value: number } => ({ value });
    this.n = { uDist: num(12), uHalf: num(2), uTail: num(F.behindM), uFlow: num(), uOwnFlow: num(), uTime: num(), uShow: num(), uDense: num(), uReach: num(), uFrom: num(-9), uGain: num(), uOwn: num(), uPunch: num(), uWave: num(), uWidth: num(F.widthM), uPaint: num(F.paint.day) };
    // Drawn as they are on the screen: no conversion happens after this shader
    const color = (c: number): { value: THREE.Color } => ({ value: new THREE.Color().setHex(c, THREE.LinearSRGBColorSpace) });
    this.mat = filmed(new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...this.u, ...this.n, uCool: color(F.cool), uTeal: color(F.teal), uHot: color(F.hot), uSolid: { value: F.solid } },
    }), true);
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 19;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** What the air is seen against: on snow it has to be paint, at night it may be light. */
  setScene(kind: 'day' | 'snow' | 'night'): void {
    this.n.uPaint.value = F.paint[kind];
    const set = (k: 'uCool' | 'uTeal' | 'uHot', c: number): void => void (this.mat.uniforms[k]?.value as THREE.Color).setHex(c, THREE.LinearSRGBColorSpace);
    const snow = kind === 'snow';
    set('uCool', snow ? F.onSnow.cool : F.cool);
    set('uTeal', snow ? F.onSnow.teal : F.teal);
    set('uHot', snow ? F.onSnow.hot : F.hot);
  }

  /** Once per frame. True when a catch-up boost has just begun (sound, camera, HUD). */
  update(dt: number, w: TowView): boolean {
    const n = this.n;
    const calm = this.calm;
    // ---- The boost: only when it comes on fresh, not every time it flickers around the threshold
    let kicked = false;
    if (w.boost > F.boostFrom) {
      if (this.restS > F.boostRestS) {
        this.sinceBoost = 0;
        kicked = true;
      }
      this.restS = 0;
    } else this.restS += dt;
    this.sinceBoost += dt;
    const B = this.sinceBoost;
    this.punch = B < F.boostS ? Math.min(1, B / F.boostUpS) * (1 - smooth((B - F.boostUpS) / (F.boostS - F.boostUpS))) : 0;
    this.carried = toward(this.carried, w.boost > F.boostFrom ? F.boostStays : 0, dt * 0.5);
    const punch = calm ? 0 : this.punch;

    // ---- Which car: in a pack it can change back and forth, so stay with one for a moment, then glide over
    const other = w.lead !== null && w.lead !== this.lead;
    this.waited = other ? this.waited + dt : 0;
    if (other && (this.lead === null || this.waited >= F.stayS || this.show + this.near < 0.05)) {
      const fresh = this.lead === null || this.show + this.near < 0.05;
      this.lead = w.lead;
      this.leadHalf = w.leadHalfLen;
      this.waited = 0;
      if (fresh) this.glide.set(0, 0, 0);
      else this.glide.copy(this.source).sub(this.tailOf(this.lead as THREE.Object3D, w.me)); // where it was, seen from there
    }
    const mine = w.lead !== null;

    // ---- Stages
    const was = this.show;
    const leaving = w.level < this.show - 0.02;
    this.show = leaving ? Math.max(w.level, this.show - dt / F.outS) : Math.min(w.level, this.show + dt / F.inS);
    this.near = toward(this.near, w.lead ? w.hint : 0, dt / (w.lead ? F.hintInS : F.outS));
    const held = mine && !(leaving && w.level < 0.6);
    this.stage = this.show > 0.02 ? (leaving && !held ? 'exit' : this.show > 0.9 ? 'active' : this.show >= was ? 'build' : 'exit') : this.near > 0.02 ? 'detect' : 'off';
    // Out of it: the source dries up and the last of the air flows past the car
    const dist = this.place(dt, w);
    this.dried = held ? toward(this.dried, 0, dt * 60) : this.dried + dt * (dist + F.behindM) / F.outS;

    const show = smooth(this.show);
    const far = 1 - F.farLess * Math.max(0, Math.min(1, dist / CONFIG.draft.maxM));
    const soft = calm ? 0.6 : 1;
    n.uShow.value = show;
    n.uDense.value = Math.max(show, this.near * F.hintDense, punch * 0.8 * show);
    n.uGain.value = F.alpha * soft * far * Math.min(1.2, Math.max(show, this.near * F.hint) + 0.35 * punch * show);
    n.uOwn.value = soft * Math.min(1, Math.max(show * F.ownShare, this.near * F.hintOwn, this.carried, punch));
    n.uPunch.value = punch;
    n.uWave.value = dist - w.meHalfLen - 3 + (this.sinceBoost / F.waveS) * (w.meHalfLen * 2 + F.behindM + 3);
    // The start stays near the car ahead; with the tow it reaches the player and closes behind him
    n.uReach.value = dist * F.hintReach + 1.5 + (dist * (1 - F.hintReach) + F.behindM + 2) * Math.max(smooth(this.show * 1.5), punch * show);
    n.uFrom.value = this.dried - 2.2;
    this.mesh.visible = (this.lead !== null && n.uGain.value > 0.01) || n.uOwn.value > 0.01;
    if (!this.mesh.visible) return kicked;

    const speed = w.vel.length();
    const flow = (Math.max(8, speed) * (F.flow[0] + (F.flow[1] - F.flow[0]) * show) + F.boostFlow * punch) * (calm ? 0.45 : 1);
    n.uTime.value = (n.uTime.value + dt) % 1000;
    n.uFlow.value = (n.uFlow.value + (dt * flow) / (dist + F.behindM)) % 1000;
    n.uOwnFlow.value = (n.uOwnFlow.value + (dt * (flow + 0.25 * speed)) / (2 * w.meHalfLen + F.behindM)) % 1000;
    return kicked;
  }

  /** The tail of that car, seen from the player's. */
  private tailOf(lead: THREE.Object3D, me: THREE.Object3D): THREE.Vector3 {
    _back.set(-1, 0, 0).applyQuaternion(lead.quaternion);
    return _tail.copy(lead.position).addScaledVector(_back, this.leadHalf * 0.9).sub(me.position);
  }

  /** The way of the stream: from the tail of the car ahead to the player's car, leaving each the way it points,
   *  and on behind him along the bend he drives. Returns its length. */
  private place(dt: number, w: TowView): number {
    const { uP0, uP1, uP2, uP3, uBack, uBend } = this.u;
    // Along the way the player's car moves: in a slide its nose points elsewhere
    const sp = w.vel.length();
    if (sp > 4) _fwd.copy(w.vel).multiplyScalar(1 / sp);
    else _fwd.set(1, 0, 0).applyQuaternion(w.me.quaternion);
    uP3.value.copy(w.me.position);
    uP3.value.y += F.liftM;
    const lead = this.lead;
    let straight = 0;
    if (lead && w.lead !== null) {
      this.glide.multiplyScalar(Math.exp(-F.glide * dt));
      this.source.copy(this.tailOf(lead, w.me)).add(this.glide);
      _back.set(-1, 0, 0).applyQuaternion(lead.quaternion);
      straight = 1;
    } else {
      // Passed or lost: the stream stays in front of the player and swings into line with him
      const d = Math.max(F.leastM, Math.min(CONFIG.draft.maxM, this.source.length()));
      _acc.copy(_fwd).multiplyScalar(d);
      this.source.lerp(_acc, 1 - Math.exp(-5 * dt));
      _back.copy(_fwd).negate();
    }
    // Level with it already: the stream needs some length to be one
    if (this.source.dot(_fwd) < F.leastM) this.source.addScaledVector(_fwd, F.leastM - this.source.dot(_fwd));
    uP0.value.copy(uP3.value).add(this.source);
    const dist = this.source.length();
    uP1.value.copy(uP0.value).addScaledVector(straight ? _back : _fwd, straight ? dist / 3 : -dist / 3);
    uP2.value.copy(uP3.value).addScaledVector(_fwd, dist / 3);
    uBack.value.copy(_fwd).negate();
    // The bend: sideways acceleration over speed squared is how tightly he turns
    if (dt > 1e-4 && sp > 6) {
      _acc.subVectors(w.vel, this.velWas).multiplyScalar(1 / dt);
      _acc.addScaledVector(_fwd, -_acc.dot(_fwd)).multiplyScalar(0.5 / (sp * sp));
      _acc.y = 0;
      this.bend.lerp(_acc.clampLength(0, F.bendMax), 1 - Math.exp(-F.bendDamp * dt));
    }
    this.velWas.copy(w.vel);
    uBend.value.copy(this.bend);
    this.n.uDist.value = dist;
    this.n.uHalf.value = w.meHalfLen;
    return dist;
  }

  clear(): void {
    this.show = this.near = this.punch = this.waited = this.dried = this.carried = 0;
    this.sinceBoost = this.restS = Infinity;
    this.stage = 'off';
    this.lead = null;
    this.bend.set(0, 0, 0);
    this.glide.set(0, 0, 0);
    this.mesh.visible = false;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}
