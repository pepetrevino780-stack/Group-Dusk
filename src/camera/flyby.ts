// The shots before a race: the land from above, coming down toward the road where your car is parked; a fast low run
// through the best part of the route; your car (home/parked.ts holds that camera); then the grid, ending exactly where the
// driving camera is. Pure maths on the stage data (no DOM); the app draws it.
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
  /** Your car at the map's best sight: metres along the road, where it stands and which way it is looked at. */
  car: { s: number; at: THREE.Vector3; view: THREE.Vector3 } | null;
  /** A roof of rock over the whole map: things hang from it down to 9 m over the road. */
  cave: boolean;
  /** Shorter and calmer: only your car. */
  calm: boolean;
}

export type ShotName = 'wide' | 'run' | 'car' | 'grid';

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
  /** The wide shot: where it starts (index of the sample), and whether it comes toward the car. */
  private readonly wideAt: number;
  private readonly toCar: boolean;
  private readonly roof: boolean;
  private roll = 0;

  constructor(w: FlybyWorld) {
    this.w = w;
    const car = w.car ? [{ name: 'car', s: F.carS } as const] : [];
    this.shots = w.calm ? [...car, { name: 'grid', s: F.gridS }] : [{ name: 'wide', s: F.wideS }, { name: 'run', s: F.runS }, ...car, { name: 'grid', s: F.gridS }];
    this.totalS = this.shots.reduce((a, s) => a + s.s, 0);
    this.from = bestStretch(w.data);
    // Toward the car where there is enough road before it, else over the best part of the track
    const ds = CONFIG.stage.sampleM;
    const s = w.car?.s ?? 0;
    this.toCar = w.car !== null && (w.data.closed || s + F.wideFromM > 5);
    this.wideAt = this.toCar ? (s + F.wideFromM) / ds : this.from + F.glideFromM / ds;
    const [a, b] = [this.wideAt * ds - 12, this.wideAt * ds + (this.toCar ? F.wideM : F.glideM) + 14];
    this.roof = w.data.zones.some((z) => z.kind === 'tunnel' && z.from < b && z.to > a);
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

  /** Metres along the road where the lens is, for tunnels and dust. -1: on the grid. */
  get place(): number {
    const { name, u } = this.now();
    const ds = CONFIG.stage.sampleM;
    if (name === 'wide') return this.wideAt * ds + (1 - (1 - u) ** 1.7) * (this.toCar ? F.wideM : F.glideM);
    if (name === 'run') return this.from * ds + F.runFromM + u * F.runM;
    return name === 'car' ? (this.w.car?.s ?? 0) : -1;
  }

  /** 0..1: how fast it feels (for the speed blur). */
  get rush(): number {
    const n = this.now();
    return n.name === 'run' ? Math.min(1, Math.min(n.u, 1 - n.u) * 6) : 0;
  }

  /** `cam` arrives with the driving camera's pose; it leaves with the shot's (your car: untouched, its own camera
   *  looks at it). Returns the point to light. */
  update(dt: number, cam: THREE.PerspectiveCamera, focus: THREE.Vector3): void {
    this.t = Math.min(this.totalS, this.t + dt);
    const { name, u } = this.now();
    if (name === 'grid') this.grid(u, cam, focus);
    else if (name === 'wide') this.wide(u, cam, focus);
    else if (name === 'run') this.run(u, dt, cam, focus);
    else if (this.w.car) focus.copy(this.w.car.at);
  }

  /** Place over the road, `x` samples from the start (round and round on a circuit). */
  private road(x: number, up: number, side: number, out: THREE.Vector3): THREE.Vector3 {
    const d = this.w.data;
    const n = d.count;
    const q = d.closed ? ((x % n) + n) % n : Math.max(0, Math.min(n - 1.001, x));
    const i = Math.min(n - 1, Math.floor(q));
    const j = d.closed ? (i + 1) % n : Math.min(n - 1, i + 1);
    const f = q - i;
    const p = (k: number): number => (d.pos[i * 3 + k] ?? 0) * (1 - f) + (d.pos[j * 3 + k] ?? 0) * f;
    return out.set(p(0) + (d.right[i * 3] ?? 0) * side, p(1) + up, p(2) + (d.right[i * 3 + 2] ?? 0) * side);
  }

  /** From high above the road down toward it, slower and slower, eyes on the car and what stands behind it. */
  private wide(u: number, cam: THREE.PerspectiveCamera, focus: THREE.Vector3): void {
    const ds = CONFIG.stage.sampleM;
    const k = 1 - (1 - u) ** 1.7;
    const x = this.wideAt + (k * (this.toCar ? F.wideM : F.glideM)) / ds;
    const [hi, lo] = this.roof ? F.wideTunnel : this.w.cave ? F.wideCave : F.wideOpen;
    const up = hi + (lo - hi) * ease(u);
    // The lens wanders over the road, never past its edges: nothing grows there.
    this.road(x, up, Math.sin(u * 2.2) * (this.roof ? 0.8 : 2.5), _a);
    this.smooth(x, this.roof ? 5 : 14, _a);
    _a.y = Math.max(_a.y, this.w.ground(_a.x, _a.z) + (this.roof ? 1.2 : 3));
    const car = this.w.car;
    if (this.toCar && car && !this.roof) _b.copy(car.at).addScaledVector(car.view, F.wideLookM).setY(car.at.y + 5 - 3 * u);
    else this.road(x + (this.roof ? 34 : F.glideLookM) / ds, this.roof ? 1.4 : 0.5, 0, _b);
    cam.position.copy(_a);
    _m.lookAt(_a, _b, UP);
    cam.quaternion.setFromRotationMatrix(_m);
    this.roll = 0;
    this.lens(cam, this.roof ? 62 : 50);
    focus.copy(this.toCar && car ? car.at : _b);
  }

  /** Low and fast through the best part of the route, banking into the bends like a drone. */
  private run(u: number, dt: number, cam: THREE.PerspectiveCamera, focus: THREE.Vector3): void {
    const d = this.w.data;
    const n = d.count;
    const ds = CONFIG.stage.sampleM;
    const go = F.runFromM + u * F.runM;
    const x = this.from + go / ds;
    this.road(x, F.runUp + Math.sin(u * 7) * 0.25, Math.sin(u * 5) * 1.2, _a);
    this.smooth(x, 7, _a);
    _a.y = Math.max(_a.y, this.w.ground(_a.x, _a.z) + F.runUp * 0.7);
    this.road(x + F.runLookM / ds, 1, 0, _b);
    cam.position.copy(_a);
    _m.lookAt(_a, _b, UP);
    cam.quaternion.setFromRotationMatrix(_m);
    const h = (m: number): number => {
      const i = Math.max(0, Math.min(n - 1, Math.round(this.from + m / ds)));
      return Math.atan2(-(d.tan[i * 3 + 2] ?? 0), d.tan[i * 3] ?? 1);
    };
    const turn = h(go + 45) - h(go);
    const want = Math.max(-F.bankMax, Math.min(F.bankMax, Math.atan2(Math.sin(turn), Math.cos(turn)) * F.bank));
    this.roll += (want - this.roll) * Math.min(1, dt * 5);
    cam.rotateZ(this.roll);
    this.lens(cam, 82);
    focus.copy(_b);
  }

  /** Cuts the corners of the sampled line a little, so the camera glides instead of following every bend. */
  private smooth(at: number, r: number, p: THREE.Vector3): void {
    const y = p.y;
    let x = p.x;
    let z = p.z;
    for (const m of [-r, r]) {
      this.road(at + m / CONFIG.stage.sampleM, 0, 0, _b);
      x += _b.x;
      z += _b.z;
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
