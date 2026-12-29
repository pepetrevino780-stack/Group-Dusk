// A low-poly driver in one skinned mesh: rally suit, gloves with fingers, boots, a face that moves. Faces +Z, feet at 0.
// The acts (podium/acts.ts) give the numbers, this turns them into joints and keeps the figure alive in between.
import * as THREE from 'three';
import { channel, N_CH, type Channel, type Mood } from '../podium/acts';
import { armX, buildBody, lanyard, legX, neck, watch } from './body';
import { buildHead, extras, headFrame } from './heads';
import type { FigureLook } from './identity';
import { ARM_Y, B, BONES, BROW_Y, CHEST_Y, EYE_Y, FIST, FULL, HAND, HEAD_Y, HIP_Y, LEG_Y, LOWER, NECK_Y, PALM, SHIN, SPINE_Y, THIGH, UPPER, type BoneName, type Side } from './rig';
import { Sculpt } from './sculpt';

export type { FigureLook, HeadKind } from './identity';

const D = Math.PI / 180;
const MOUTHS: readonly Mood[] = ['smile', 'grin', 'shout', 'flat', 'sad', 'proud'];
/** Per mood: brow turn (inner end down = +), brow height, extra height of one brow, how far the eyes are open. */
const FACE: Readonly<Record<Mood, readonly [turn: number, lift: number, cock: number, open: number]>> = {
  smile: [-0.04, 0.004, 0, 0.86],
  proud: [0.1, -0.001, 0.008, 0.76],
  grin: [0.16, -0.001, 0.009, 0.8],
  shout: [-0.1, 0.011, 0, 1.06],
  flat: [0.09, -0.004, 0, 0.84],
  sad: [-0.34, 0.004, 0, 0.8],
};

const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _x = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const X_AXIS = new THREE.Vector3(1, 0, 0);

const DUMMY = { roughness: 1, metalness: 1 } as const;

/** One material for every figure: colour, roughness and metal come with the vertices. */
export function figureMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, ...DUMMY });
  m.onBeforeCompile = (s): void => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSurf;\nvarying vec2 vSurf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSurf;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= vSurf.x;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= vSurf.y;');
  };
  m.customProgramCacheKey = (): string => 'figure';
  return m;
}

interface ArmBones {
  s: Side;
  clav: THREE.Bone;
  up: THREE.Bone;
  elb: THREE.Bone;
  low: THREE.Bone;
  hand: THREE.Bone;
  thumb: THREE.Bone;
  idx: THREE.Bone;
  idx2: THREE.Bone;
  fin: THREE.Bone;
  fin2: THREE.Bone;
}

export class Figure {
  readonly root = new THREE.Group();
  /** Middle of the right and of the left fist: cup and bottle go here. */
  readonly hand = new THREE.Group();
  readonly handL = new THREE.Group();
  readonly pose = new Float32Array(N_CH);
  /** Which way the winner stands (+1 = this driver's left, -1 = right, 0 = in front). */
  toWinner = 0;
  readonly mesh: THREE.SkinnedMesh;
  readonly triangles: number;
  private readonly bones: THREE.Bone[] = [];
  private readonly arms: ArmBones[] = [];
  private readonly mat = figureMaterial();
  private mood: Mood | null = null;
  private readonly shown = new Float32Array(MOUTHS.length);
  private readonly face = new Float32Array(4);
  private readonly len = THIGH + SHIN;
  private readonly seed: number;
  /** Breath, blink and sway of hair, from `live`. */
  private breath = 0;
  private blink = 0;
  private weight = 0;
  private gaze = 0;
  private swing = 0;
  private swingV = 0;
  private lastTurn = 0;

  constructor(l: FigureLook, seed = 0) {
    this.seed = seed;
    const s = new Sculpt();
    neck(s, l);
    buildBody(s, l);
    buildHead(s, l);
    extras(s, l);
    if (l.head === 'silas') watch(s, l);
    if (l.suit.cut === 'vest') lanyard(s, l, l.suit.third);
    this.triangles = s.triangles;
    const geo = s.build();

    for (const n of BONES) {
      const b = new THREE.Bone();
      b.name = n;
      this.bones.push(b);
    }
    // Rest places in the world, from which the local offsets follow
    const at = new Map<number, THREE.Vector3>();
    const put = (n: BoneName, p: BoneName | null, x: number, y: number, z: number): THREE.Bone => {
      const b = this.bone(n);
      const w = new THREE.Vector3(x, y, z);
      at.set(B[n], w);
      const up = p ? at.get(B[p]) : undefined;
      b.position.copy(w).sub(up ?? new THREE.Vector3());
      if (p) this.bone(p).add(b);
      return b;
    };
    put('body', null, 0, 0, 0);
    put('hips', 'body', 0, HIP_Y, 0);
    put('spine', 'hips', 0, SPINE_Y, 0);
    put('chest', 'spine', 0, CHEST_Y, 0);
    put('neck', 'chest', 0, NECK_Y, -0.004);
    put('head', 'neck', 0, HEAD_Y, 0);
    const f = headFrame(l).clone();
    const inHead = (n: BoneName, x: number, y: number, z: number, p: BoneName = 'head'): void => {
      const v = new THREE.Vector3(x, y, z).applyMatrix4(f);
      put(n, p, v.x, v.y, v.z);
    };
    inHead('eyes', 0, EYE_Y, 0.09);
    inHead('gaze', 0, EYE_Y, 0.09, 'eyes');
    inHead('browL', 0.042, BROW_Y, 0.09);
    inHead('browR', -0.042, BROW_Y, 0.09);
    for (const m of MOUTHS) inHead(m, 0, 0.066, 0.085);
    if (l.head === 'greta') put('sway', 'chest', 0.035, 1.482, 0.116);
    else inHead('sway', 0, l.head === 'long' ? 0.262 : 0.2, -0.09);
    for (const k of [1, -1] as const) {
      const S = k > 0 ? 'L' : 'R';
      const x = k * armX(l);
      const wrist = ARM_Y - UPPER - LOWER;
      this.arms.push({
        s: k,
        clav: put(`clav${S}`, 'chest', k * 0.04, 1.44, -0.004),
        up: put(`up${S}`, `clav${S}`, x, ARM_Y, -0.004),
        elb: put(`elb${S}`, `up${S}`, x, ARM_Y - UPPER, -0.004),
        low: put(`low${S}`, `elb${S}`, x, ARM_Y - UPPER, -0.004),
        hand: put(`hand${S}`, `low${S}`, x, wrist, -0.004),
        thumb: put(`thumb${S}`, `hand${S}`, x, wrist - 0.026 * HAND, 0.022 * HAND),
        idx: put(`idx${S}`, `hand${S}`, x, wrist - 0.088 * HAND, 0.029 * HAND),
        idx2: put(`idx2${S}`, `idx${S}`, x, wrist - 0.124 * HAND, 0.029 * HAND),
        fin: put(`fin${S}`, `hand${S}`, x, wrist - 0.088 * HAND, -0.014 * HAND),
        fin2: put(`fin2${S}`, `fin${S}`, x, wrist - 0.125 * HAND, -0.014 * HAND),
      });
      const X = k * legX(l);
      put(`leg${S}`, 'hips', X, LEG_Y, 0);
      put(`knee${S}`, `leg${S}`, X, LEG_Y - THIGH, 0);
      put(`shin${S}`, `knee${S}`, X, LEG_Y - THIGH, 0);
      put(`foot${S}`, `shin${S}`, X, LEG_Y - THIGH - SHIN, 0);
    }
    for (const a of this.arms) {
      a.up.rotation.order = 'ZXY';
      a.hand.rotation.order = 'YXZ';
    }
    for (const n of ['legL', 'legR', 'footL', 'footR'] as const) this.bone(n).rotation.order = 'ZXY';

    this.mesh = new THREE.SkinnedMesh(geo, this.mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    // Arms up, jumps and all: one generous sphere, so nothing is measured per frame
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), 1.7);
    this.mesh.add(this.bone('body'));
    this.root.add(this.mesh);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(this.bones));
    this.hand.position.set(PALM, -FIST, 0);
    this.bone('handR').add(this.hand);
    this.handL.position.set(-PALM, -FIST, 0);
    this.bone('handL').add(this.handL);
    this.root.scale.setScalar(l.shape.height / FULL);
    this.setMood('flat');
    this.live(0, 0);
    this.apply();
  }

  private bone(n: BoneName): THREE.Bone {
    return this.bones[B[n]] as THREE.Bone;
  }

  setMood(m: Mood): void {
    const first = this.mood === null;
    this.mood = m;
    if (first) this.expression(1);
  }

  /** Moves the face a share `k` of the way to the current mood. */
  private expression(k: number): void {
    const m = this.mood ?? 'flat';
    MOUTHS.forEach((x, i) => {
      const v = (this.shown[i] ?? 0) + ((x === m ? 1 : 0) - (this.shown[i] ?? 0)) * k;
      this.shown[i] = v;
      const b = this.bone(x);
      // The old mouth is gone before the new one is full: never two at once
      const o = Math.max(0, (v - 0.45) / 0.55);
      b.scale.set(o > 0 ? 0.7 + 0.3 * o : 1e-4, Math.max(1e-4, o), o > 0 ? 1 : 1e-4);
    });
    const to = FACE[m];
    for (let i = 0; i < 4; i++) this.face[i] = (this.face[i] ?? 0) + ((to[i] ?? 0) - (this.face[i] ?? 0)) * k;
    const [turn = 0, lift = 0, cock = 0, open = 1] = this.face;
    const [bl, br] = [this.bone('browL'), this.bone('browR')];
    bl.rotation.z = turn + cock * 6;
    br.rotation.z = -turn;
    if (!bl.userData.y) bl.userData.y = bl.position.y;
    if (!br.userData.y) br.userData.y = br.position.y;
    bl.position.y = (bl.userData.y as number) + lift + cock;
    br.position.y = (br.userData.y as number) + lift;
    this.bone('eyes').scale.y = Math.max(0.06, open * (1 - this.blink * 0.94));
  }

  /** Breath, blinks, glances, the swing of hair and scarf. t = seconds since the figure appeared. */
  live(t: number, dt: number): void {
    const s = this.seed * 0.37;
    this.breath = Math.sin((t + s * 3) * 1.9);
    // Nobody stands perfectly still: the weight wanders from foot to foot
    this.weight = 0.011 * Math.sin((t + s * 7) * 0.83) + 0.005 * Math.sin((t + s) * 1.9);
    const w = 3.1 + ((this.seed * 7) % 5) * 0.35;
    const b = (t + s * 5) % w;
    this.blink = b < 0.16 ? Math.sin((b / 0.16) * Math.PI) : 0;
    const g = Math.floor((t + s * 9) / 2.3) * 12.9898 + this.seed;
    const aim = ((Math.sin(g) * 43758.5) % 1) * 0.0042;
    this.gaze += (aim - this.gaze) * Math.min(1, dt * 14);
    this.bone('gaze').position.x = this.gaze;
    this.expression(dt > 0 ? 1 - Math.exp(-dt * 15) : 0);
    if (dt > 0) {
      const turn = this.root.rotation.y + this.bone('body').rotation.y + this.bone('chest').rotation.y + this.bone('head').rotation.y * 0.5;
      const push = Math.max(-0.4, Math.min(0.4, turn - this.lastTurn));
      this.lastTurn = turn;
      const h = Math.min(dt, 1 / 30);
      this.swingV += (-this.swing * 70 - this.swingV * 7) * h - push * 2.4;
      this.swing = Math.max(-0.5, Math.min(0.5, this.swing + this.swingV * h));
    }
    this.bone('sway').rotation.set(0.05 * this.breath, 0, this.swing);
  }

  private v(c: Channel): number {
    return this.pose[channel(c)] ?? 0;
  }

  /** Joints from `pose`. `hop` lifts the whole driver (m). */
  apply(hop = 0): void {
    const v = (c: Channel): number => this.v(c);
    const crouch = Math.max(0, Math.min(0.55, v('crouch')));
    const body = this.bone('body');
    body.position.set(v('side'), v('up') + hop - crouch, 0);
    body.rotation.y = v('turn') * D;
    const shift = v('shift') + this.weight * (1 - Math.min(1, crouch * 8));
    const hips = this.bone('hips');
    hips.position.x = shift;
    hips.rotation.set(0, v('twist') * 0.16 * D, 0);
    const watching = v('winner') * this.toWinner;
    const twist = v('twist') * 0.84 + watching * 0.25;
    const tilt = v('tilt') + shift * 150;
    this.bone('spine').rotation.set(v('lean') * 0.45 * D, twist * 0.42 * D, tilt * 0.45 * D);
    const chest = this.bone('chest');
    chest.rotation.set((v('lean') * 0.55 - this.breath * 0.5) * D, twist * 0.58 * D, tilt * 0.55 * D);
    chest.scale.set(1 + this.breath * 0.004, 1, 1 + this.breath * 0.009);
    const look = (v('look') + watching * 0.75) * D;
    // Neck and head share every turn
    this.bone('neck').rotation.set(v('nod') * 0.35 * D, look * 0.35, v('cock') * 0.35 * D);
    this.bone('head').rotation.set((v('nod') * 0.65 + this.breath * 0.35) * D, look * 0.65, v('cock') * 0.65 * D - shift * 1.2);
    for (const a of this.arms) {
      const k = a.s > 0 ? 'L' : 'R';
      const [o, f] = [v(`${k}o`) * D, v(`${k}f`) * D];
      // The shoulder comes up with a raised arm
      const lift = Math.max(0, Math.min(1, (0.35 - Math.cos(o) * Math.cos(f)) / 1.2));
      a.clav.rotation.z = a.s * lift * 0.2;
      a.up.rotation.set(-f, -a.s * v(`${k}r`) * D, a.s * (o - lift * 0.2));
      this.bend(a, v(`${k}b`) * D);
      a.hand.rotation.set(0, -a.s * v(`${k}p`) * D, 0);
      this.fingers(a, v(`${k}g`), v(`${k}i`));
    }
    // Feet stay on the ground: the knees take up the crouch.
    const bend = Math.acos(Math.max(-1, Math.min(1, (this.len - crouch) / this.len)));
    for (const s of [1, -1] as const) {
      const S = s > 0 ? 'L' : 'R';
      const k = s > 0 ? 'l' : 'r';
      const f = v(`${k}f`) * D;
      const kn = v(`${k}k`) * D;
      const out = s * v('spread') * D - shift / this.len;
      this.bone(`leg${S}`).rotation.set(-bend - f, -hips.rotation.y, out);
      this.bone(`knee${S}`).rotation.x = bend + kn / 2;
      this.bone(`shin${S}`).rotation.x = bend + kn / 2;
      // Toes a little out
      this.bone(`foot${S}`).rotation.set(-bend + f - kn, s * 0.16, -out);
    }
  }

  private bend(a: ArmBones, b: number): void {
    a.elb.rotation.x = -b / 2;
    a.low.rotation.x = -b / 2;
  }

  /** grip 0 = open hand, 1 = fist; point 0..1 keeps the index finger straight. */
  private fingers(a: ArmBones, grip: number, point: number): void {
    const g = Math.max(0, Math.min(1, grip));
    const i = g * (1 - point);
    a.fin.rotation.z = -a.s * (0.1 + g * 1.36);
    a.fin2.rotation.z = -a.s * (0.12 + g * 1.62);
    a.idx.rotation.z = -a.s * (0.06 + i * 1.34);
    a.idx2.rotation.z = -a.s * (0.1 * (1 - point) + i * 1.6);
    a.thumb.rotation.set(-g * 0.25, -a.s * (0.25 + g * 0.95), 0);
  }

  /** Turns a wrist so that what it holds stands along `up` (world), as far as a wrist can. */
  grasp(up: THREE.Vector3, w = 1, s: Side = -1): void {
    const a = this.arms[s > 0 ? 0 : 1];
    if (a) this.wrist(a, up, w);
  }

  private wrist(a: ArmBones, up: THREE.Vector3, w: number): void {
    a.low.updateWorldMatrix(true, false);
    a.low.getWorldQuaternion(_q);
    // Thumb side of the fist (+z), in the world
    _a.set(0, 0, 1).applyQuaternion(_q);
    _q2.setFromUnitVectors(_a, _b.copy(up).normalize());
    const ang = 2 * Math.acos(Math.min(1, Math.abs(_q2.w)));
    if (ang > 1.2) _q2.slerp(_q3.identity(), 1 - 1.2 / ang);
    _q3.copy(_q).invert().multiply(_q2).multiply(_q);
    a.hand.quaternion.slerp(_q3, w);
  }

  /** Puts a hand on a point in the world (middle of the fist), `w` = how much. The elbow hangs down and out. */
  reach(s: Side, to: THREE.Vector3, w: number, up?: THREE.Vector3): void {
    const a = this.arms[s > 0 ? 0 : 1];
    if (!a || w <= 0) return;
    a.clav.updateWorldMatrix(true, false);
    _m.copy(a.clav.matrixWorld).invert();
    const t = _a.copy(to).applyMatrix4(_m).sub(a.up.position);
    const lo = LOWER + FIST;
    const d = Math.max(0.14, Math.min((UPPER + lo) * 0.985, t.length()));
    const b = Math.PI - Math.acos(Math.max(-1, Math.min(1, (UPPER * UPPER + lo * lo - d * d) / (2 * UPPER * lo))));
    // The hand as it would hang with this bend, and its frame: along, elbow side, across
    const along = _b.set(0, -UPPER - lo * Math.cos(b), lo * Math.sin(b)).normalize();
    const across = _x.copy(X_AXIS);
    _m2.makeBasis(along, _c.crossVectors(across, along).normalize(), across.clone());
    const dir = t.clone().normalize();
    // The elbow side should point down and out
    const pole = new THREE.Vector3(s * 0.55, -1, -0.15);
    const e = pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    // In the rest frame the elbow lies on the side of cross(across, along) turned away from the bend
    const el = new THREE.Vector3(0, -UPPER, 0);
    const sign = el.addScaledVector(along, -el.dot(along)).dot(_c) >= 0 ? 1 : -1;
    e.multiplyScalar(sign);
    const m = new THREE.Matrix4().makeBasis(dir, e, new THREE.Vector3().crossVectors(dir, e));
    _q.setFromRotationMatrix(m.multiply(_m2.transpose()));
    a.up.quaternion.slerp(_q, w);
    const now = -a.elb.rotation.x * 2;
    this.bend(a, now + (b - now) * w);
    if (up) this.wrist(a, up, w);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.skeleton.dispose();
    this.mat.dispose();
    this.root.removeFromParent();
  }
}
