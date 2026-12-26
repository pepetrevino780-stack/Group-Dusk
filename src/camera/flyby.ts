// The shots before a race: a glide over the best bit of the track, a fast low run through it, then the grid,
// ending exactly where the driving camera is. Pure maths on the stage data (no DOM); the app draws it.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { StageData } from '../stage/stageGen';

const F = CONFIG.flyby;

export interface FlybyWorld {
  data: StageData;
  /** Ground height, for keeping the camera out of the hills. */
  ground(x: number, z: number): number;
  /** Cars on the grid: the front one, the player. */
  front: THREE.Vector3;
  player: THREE.Vector3;
  /** Shorter and calmer: only the grid. */
  calm: boolean;
}

export type ShotName = 'glide' | 'run' | 'grid';

const ease = (t: number): number => t * t * (3 - 2 * t);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _qa = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

/** Where the road is most worth showing: the tightest turning over ~120 m, a little more if it holds a jump. */
export function bestStretch(d: StageData): number {
  const n = d.count;
  const ds = CONFIG.stage.sampleM;
  const w = Math.round(F.stretchM / ds);
  const head = (i: number): number => Math.atan2(d.tan[i * 3 + 2] ?? 0, d.tan[i * 3] ?? 1);
  let best = 0;
  let at = Math.min(n - 1, d.spawnIndex + w);
  for (let i = d.spawnIndex + w; i < n - w * 2; i += 6) {
    let turn = 0;
    for (let k = 0; k < w; k += 4) {
      const a = head(i + k + 4) - head(i + k);
      turn += Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
    }
    const s = (d.dist[i] ?? 0);
    const jump = d.params.jumps.some((j) => j > s + 20 && j < s + F.stretchM);
    const v = turn + (jump ? 0.9 : 0);
    if (v > best) {
      best = v;
      at = i;
    }
  }
  return at;
}

export class Flyby {
  t = 0;
  readonly shots: ReadonlyArray<{ name: ShotName; s: number }>;
  readonly totalS: number;
  private readonly w: FlybyWorld;
  private readonly from: number;
  private roll = 0;

  constructor(w: FlybyWorld) {
    this.w = w;
    this.shots = w.calm ? [{ name: 'grid', s: F.gridS }] : [{ name: 'glide', s: F.glideS }, { name: 'run', s: F.runS }, { name: 'grid', s: F.gridS }];
    this.totalS = this.shots.reduce((a, s) => a + s.s, 0);
    this.from = bestStretch(w.data);
  }

  get done(): boolean {
    return this.t >= this.totalS;
  }

  /** The running shot and how far into it (0..1). */
  now(): { name: ShotName; u: number; k: number } {
    let t = this.t;
    for (let k = 0; k < this.shots.length; k++) {
      const s = this.shots[k];
      if (!s) break;
      if (t < s.s || k === this.shots.length - 1) return { name: s.name, u: Math.min(1, t / s.s), k };
      t -= s.s;
    }
    return { name: 'grid', u: 1, k: 0 };
  }

  /** 0..1: how fast it feels (for the speed blur). */
  get rush(): number {
    const n = this.now();
    return n.name === 'run' ? Math.min(1, Math.min(n.u, 1 - n.u) * 6) : 0;
  }

  /** `cam` arrives with the driving camera's pose; it leaves with the shot's. Returns the point to light. */
  update(dt: number, cam: THREE.PerspectiveCamera, focus: THREE.Vector3): void {
    this.t = Math.min(this.totalS, this.t + dt);
    const { name, u } = this.now();
    if (name === 'grid') {
      this.grid(u, cam, focus);
      return;
    }
    const d = this.w.data;
    const n = d.count;
    const ds = CONFIG.stage.sampleM;
    const glide = name === 'glide';
    const go = glide ? F.glideFromM + u * F.glideM : F.runFromM + u * F.runM;
    const at = (m: number, up: number, side: number, out: THREE.Vector3): THREE.Vector3 => {
      const x = Math.max(0, Math.min(n - 1.001, this.from + m / ds));
      const i = Math.floor(x);
      const f = x - i;
      const p = (k: number): number => (d.pos[i * 3 + k] ?? 0) * (1 - f) + (d.pos[(i + 1) * 3 + k] ?? 0) * f;
      out.set(p(0) + (d.right[i * 3] ?? 0) * side, p(1) + up, p(2) + (d.right[i * 3 + 2] ?? 0) * side);
      return out;
    };
    // The lens wanders over the road, never past its edges: nothing grows there.
    if (glide) at(go, F.glideHigh + (F.glideLow - F.glideHigh) * ease(u), Math.sin(u * 2.2) * 2.5, _a);
    else at(go, F.runUp + Math.sin(u * 7) * 0.25, Math.sin(u * 5) * 1.2, _a);
    this.smooth(go, glide, at, _a);
    _a.y = Math.max(_a.y, this.w.ground(_a.x, _a.z) + (glide ? 3 : F.runUp * 0.7));
    at(go + (glide ? F.glideLookM : F.runLookM), glide ? 0.5 : 1, 0, _b);
    cam.position.copy(_a);
    _m.lookAt(_a, _b, UP);
    cam.quaternion.setFromRotationMatrix(_m);
    if (!glide) {
      // Bank into the bends like a drone.
      const h = (m: number): number => {
        const i = Math.max(0, Math.min(n - 1, Math.round(this.from + m / ds)));
        return Math.atan2(-(d.tan[i * 3 + 2] ?? 0), d.tan[i * 3] ?? 1);
      };
      const turn = h(go + 45) - h(go);
      const want = Math.max(-F.bankMax, Math.min(F.bankMax, Math.atan2(Math.sin(turn), Math.cos(turn)) * F.bank));
      this.roll += (want - this.roll) * Math.min(1, dt * 5);
      cam.rotateZ(this.roll);
    } else this.roll = 0;
    this.lens(cam, glide ? 52 : 82);
    focus.copy(_b);
  }

  /** Cuts the corners of the sampled line a little, so the camera glides instead of following every bend. */
  private smooth(go: number, glide: boolean, at: (m: number, up: number, side: number, out: THREE.Vector3) => THREE.Vector3, p: THREE.Vector3): void {
    const y = p.y;
    const r = glide ? 14 : 7;
    const q = _b;
    let x = p.x;
    let z = p.z;
    for (const m of [-r, r]) {
      at(go + m, 0, 0, q);
      x += q.x;
      z += q.z;
    }
    p.set(x / 3, y, z / 3);
  }

  /** Low past the front row, then up behind the player's car, into the driving camera. */
  private grid(u: number, cam: THREE.PerspectiveCamera, focus: THREE.Vector3): void {
    const { front, player } = this.w;
    const d = this.w.data;
    const k = d.spawnIndex * 3;
    const tx = d.tan[k] ?? 1;
    const tz = d.tan[k + 2] ?? 0;
    const rx = -tz;
    const rz = tx;
    const endFov = cam.fov;
    _qa.copy(cam.quaternion);
    // From ahead of the front row, on the side away from the player, drifting back along the cars.
    const side = Math.sign((front.x - player.x) * rx + (front.z - player.z) * rz) || 1;
    const back = Math.min(1, u / (1 - F.blend * 0.5));
    const along = F.gridAheadM + (-1.5 - F.gridAheadM) * ease(back);
    const out = side * (F.gridSideM + 0.6 * Math.sin(u * 3));
    _a.set(front.x + tx * along + rx * out, 0, front.z + tz * along + rz * out);
    _a.y = Math.max(front.y - 0.1 + 0.5 * u, this.w.ground(_a.x, _a.z) + 0.7);
    _b.copy(front).lerp(player, 0.15 + 0.85 * ease(back));
    _b.y += 0.25;
    _m.lookAt(_a, _b, UP);
    _q.setFromRotationMatrix(_m);
    const b = u < 1 - F.blend ? 0 : ease((u - 1 + F.blend) / F.blend);
    cam.position.lerpVectors(_a, cam.position, b);
    // Up and over the car, not through it.
    cam.position.y += Math.sin(b * Math.PI) * F.overM;
    if (b > 0) {
      _m.lookAt(cam.position, _b, UP);
      _q.setFromRotationMatrix(_m);
    }
    cam.quaternion.slerpQuaternions(_q, _qa, b * b);
    this.lens(cam, 46 + (endFov - 46) * b);
    focus.copy(player);
  }

  private lens(cam: THREE.PerspectiveCamera, fov: number): void {
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }
}
