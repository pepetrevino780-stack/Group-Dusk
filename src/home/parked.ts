// The player's own car (the same model, paint and parts as on the road) parked on the road of a race, at that map's best
// sight: behind the main menu (homeView.ts) and in the film before a race (game/intro.ts). It is parked, not driven: it
// breathes on its springs, turns its front wheels a little and blips the throttle now and then, with dust round its rear
// wheels. The camera keeps it in the part of the screen that the panels leave free.
import * as THREE from 'three';
import { CONFIG } from '../config';
import { getCarDef, rideHeight } from '../car/carDefs';
import { CarVisual } from '../car/carVisual';
import { kitKey } from '../car/kit';
import { Particles } from '../fx/particles';
import type { LoadedStage } from '../game/session';
import type { RenderContext } from '../render/renderer';
import type { LitCar } from '../render/weatherFx';
import { makeRoadHit } from '../stage/roadIndex';
import { chunkAt } from '../stage/stageGen';
import { terrainHeightAt } from '../stage/terrain';
import type { CarSetup } from '../types';
import { spotOf } from './spots';

const V = CONFIG.homeView;
const D = V.dust;
const RAD = Math.PI / 180;

/** The part of the screen the panels leave free for the car (CSS px). */
export interface FreeArea {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _c = new THREE.Color();

/** Toward the grey of the same brightness. */
function pale(c: THREE.Color, k: number): THREE.Color {
  const l = c.r * 0.3 + c.g * 0.55 + c.b * 0.15;
  return c.lerp(new THREE.Color().setRGB(l, l, l, THREE.LinearSRGBColorSpace), k);
}

export class ParkedCar {
  readonly stage: LoadedStage;
  /** The car for the lights of the scene. */
  readonly lit: LitCar = { x: 0, y: -99, z: 0, fx: 1, fz: 0, slope: 0, speed: 0, brake: false, visible: false };
  /** Metres along the road. */
  readonly s: number;
  /** Where it stands: on the road, and the way it is looked at (horizontal unit vector). */
  readonly at = new THREE.Vector3();
  readonly view = new THREE.Vector3();
  private readonly rc: RenderContext;
  private readonly calm: boolean;
  private readonly dust: Particles;
  private readonly dustLook: { alpha: number };
  private readonly dustA = new THREE.Color();
  private readonly dustB = new THREE.Color();
  private readonly rand: () => number;
  private car: CarVisual | null = null;
  private key = '';
  private readonly right = new THREE.Vector3();
  private readonly camHome = new THREE.Vector3();
  private readonly sunTurn: number;
  private sunWas: THREE.Vector3 | null = null;
  private area: FreeArea | null = null;
  /** Now: where the car is on the screen (-1..1) and the lens (tan of half its height). */
  private nx = 0.25;
  private ny = -0.1;
  private lens = 0;
  private time = 0;
  private emit = 0;
  private arrive: number;
  private rev = 9;
  private nextRev: number;
  /** Share of the free width the car may fill, of the window's height, and where its middle is in the free width. */
  fill: number = V.fill;
  highest: number = V.highest;
  mid: number = V.at;
  /** The camera's way in: metres to the side and back from its place. */
  readonly dolly = { side: 0, back: 0, up: 0 };

  /** `wet`: rain on the ground. The light of the scene must be set already: the dust takes its colour from it. */
  constructor(rc: RenderContext, stage: LoadedStage, calm: boolean, wet: boolean) {
    this.rc = rc;
    this.stage = stage;
    this.calm = calm;
    const p = stage.params;
    const d = stage.physics.data;
    const density = CONFIG.quality[rc.quality].treeDensity;
    const spot = spotOf(p.def.id);
    this.s = spot.s;
    const i = Math.max(4, Math.min(d.count - 5, Math.round((spot.s / d.lengthM) * (d.count - 1)))) * 3;
    _x.set(d.tan[i] ?? 1, 0, d.tan[i + 2] ?? 0).normalize();
    _z.set(d.right[i] ?? 0, 0, d.right[i + 2] ?? 1).normalize();
    this.at.set((d.pos[i] ?? 0) + _z.x * spot.u, 0, (d.pos[i + 2] ?? 0) + _z.z * spot.u);
    this.at.y = this.floor(this.at.x, this.at.z);
    const turn = spot.turn * RAD;
    this.view.copy(_x).multiplyScalar(Math.cos(turn)).addScaledVector(_z, Math.sin(turn)).normalize();
    this.right.set(-this.view.z, 0, this.view.x);
    this.camHome.copy(this.at).addScaledVector(this.view, -V.distanceM);
    // Never in a bank or a ditch
    this.camHome.y = Math.max(this.at.y + V.highM, this.floor(this.camHome.x, this.camHome.z) + 0.9);
    this.sunTurn = spot.sun * RAD;

    const g = this.ground();
    const look = wet ? CONFIG.groundFx.spray : g.look;
    this.dustLook = { alpha: wet ? D.wet : D.alpha * (g.hard ? D.tarmac : 1) };
    // The puffs are not lit by the scene: they get its light in their colour, paler than the ground they come from
    const { hemi, sun } = rc;
    const light = new THREE.Color().copy(hemi.color).multiplyScalar(hemi.intensity * 0.45).add(_c.copy(sun.color).multiplyScalar(sun.intensity * 0.24));
    for (const [to, from] of [[this.dustA, look.a], [this.dustB, look.b]] as const) {
      to.setHex(from).convertLinearToSRGB();
      pale(to, D.pale).multiply(pale(light.clone(), 0.55)).multiplyScalar(D.light);
      const top = Math.max(to.r, to.g, to.b);
      if (top > 0.96) to.multiplyScalar(0.96 / top);
    }
    this.dust = new Particles({ max: Math.max(50, Math.round(D.max * Math.min(1, 0.4 + density))), drag: 0.7, gravity: 0.02, near: [2, 5], cel: true });
    this.dust.points.renderOrder = 12;
    this.rand = this.dust.rand;
    rc.scene.add(this.dust.points);
    this.arrive = calm ? 0 : D.arriveS;
    this.nextRev = V.revEveryS[0];
  }

  /** The unit vector this far to the right (rad) of the view, level. */
  private turned(a: number, out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.view).multiplyScalar(Math.cos(a)).addScaledVector(this.right, Math.sin(a));
  }

  private readonly hit = makeRoadHit();
  /** Height of the road, or of the land beside it. */
  private floor(x: number, z: number): number {
    const p = this.stage.physics;
    const land = terrainHeightAt(p.terrain, x, z);
    return p.index.nearest(x, z, 30, this.hit) && Math.abs(this.hit.lateral) <= this.hit.width / 2 ? Math.max(land, this.hit.planeY) : land;
  }

  private ground(): { look: { a: number; b: number }; hard: boolean } {
    const G = CONFIG.groundFx;
    const p = this.stage.physics;
    const biome = this.stage.params.def.biome;
    const g = p.data.chunkGround[chunkAt(p.data, this.s)] ?? 'gravel';
    if (g === 'tarmac') return { look: G.tarmac, hard: true };
    if (biome === 'volcano') return { look: G.ash, hard: false };
    if (biome === 'savanna') return { look: G.redDust, hard: false };
    if (g === 'sand' || (g === 'gravel' && biome === 'desert')) return { look: G.desert, hard: false };
    return { look: G[g], hard: false };
  }

  /** The player's car as it is now: rebuilt when the model or its parts changed, else just its look. */
  setCar(setup: CarSetup): void {
    const key = `${setup.carId} ${kitKey(setup.look.kit)}`;
    if (this.car && key === this.key) {
      this.car.applyLook(setup.look);
      return;
    }
    const first = this.car === null;
    this.car?.dispose();
    this.key = key;
    const car = new CarVisual(setup.carId, setup.look);
    this.car = car;
    // Reflections fill in the side the sun does not reach
    const seen = new Set<THREE.Material>();
    car.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      for (const m of (Array.isArray(o.material) ? o.material : [o.material]) as THREE.Material[]) {
        if (!(m instanceof THREE.MeshStandardMaterial) || seen.has(m)) continue;
        seen.add(m);
        m.envMapIntensity *= V.fillLight;
      }
    });
    this.place(car);
    this.rc.scene.add(car.root);
    this.rc.real?.coat(car);
    if (!first && !this.calm) this.arrive = D.arriveS;
  }

  /** On its four wheels, whatever the road does under them. */
  private place(car: CarVisual): void {
    const def = getCarDef(car.carId);
    const a = V.noseDeg * RAD;
    // Nose toward the camera, turned to the right of the picture
    _x.copy(this.view).multiplyScalar(-Math.cos(a)).addScaledVector(this.right, Math.sin(a));
    _z.set(-_x.z, 0, _x.x); // the car's right side
    const wx = def.cfg.wheelX;
    const wz = Math.abs(def.wheels[0]?.pos.z ?? 0.8);
    const h = (f: number, r: number): number => this.floor(this.at.x + _x.x * f + _z.x * r, this.at.z + _x.z * f + _z.z * r);
    const [fl, fr, rl, rr] = [h(wx, -wz), h(wx, wz), h(-wx, -wz), h(-wx, wz)];
    const mid = (fl + fr + rl + rr) / 4;
    _x.y = (fl + fr - rl - rr) / 4 / wx;
    _z.y = (fr + rr - fl - rl) / 4 / wz;
    _x.normalize();
    _y.crossVectors(_z, _x).normalize();
    _z.crossVectors(_x, _y);
    _m.makeBasis(_x, _y, _z);
    car.root.quaternion.setFromRotationMatrix(_m);
    car.root.position.set(this.at.x, mid, this.at.z).addScaledVector(_y, rideHeight(def));
    car.root.updateMatrixWorld(true);
    const c = this.lit;
    const l = Math.hypot(_x.x, _x.z) || 1;
    Object.assign(c, { x: car.root.position.x, y: car.root.position.y, z: car.root.position.z, fx: _x.x / l, fz: _x.z / l, slope: _x.y / l, visible: true });
  }

  /** Where the panels leave room. null: as it is (another screen lies over the picture). */
  setArea(a: FreeArea | null): void {
    if (a) this.area = a;
  }

  /** Straight to where it belongs, without gliding there. */
  snap(): void {
    this.lens = 0;
  }

  private idle(car: CarVisual, dt: number): void {
    const t = this.time;
    if (this.calm) {
      car.setIdle(0, 0, 0, V.steerDeg * RAD);
      return;
    }
    this.rev += dt;
    this.nextRev -= dt;
    if (this.nextRev <= 0) {
      this.rev = 0;
      this.nextRev = V.revEveryS[0] + this.rand() * (V.revEveryS[1] - V.revEveryS[0]);
    }
    // A blip: the body leans against the engine's turn and settles
    const k = this.rev / V.revS;
    const blip = k < 1 ? Math.sin(Math.min(1, k * 3.2) * Math.PI) * 0.9 + Math.sin(k * 21) * Math.exp(-k * 4.2) * 0.28 : 0;
    const w = (Math.PI * 2) / V.breathS;
    const shiver = Math.sin(t * 61) * 0.0011;
    car.setIdle(
      Math.sin(t * w) * V.heave + shiver,
      Math.sin(t * w * 0.63 + 1) * V.roll + blip * 0.017,
      Math.sin(t * w * 0.81 + 2) * V.roll * 0.6 + blip * 0.01,
      (V.steerDeg + 5 * Math.sin((t * Math.PI * 2) / V.steerS)) * RAD,
    );
  }

  /** The lens: the car fills its share of the free area, whatever the window looks like. */
  private aim(dt: number): void {
    const cam = this.rc.camera;
    const [W, H] = [window.innerWidth, window.innerHeight];
    if (W < 2 || H < 2) return; // a frame that is not shown yet
    const a = this.area ?? { left: W * 0.3, top: H * 0.12, right: W, bottom: H * 0.72 };
    const dim = getCarDef(this.car?.carId ?? 'comet').cfg.dims;
    const nose = V.noseDeg * RAD;
    const wide = 2 * (dim.hx * Math.sin(nose) + dim.hz * Math.cos(nose)) * 1.04;
    const tall = 1.62;
    const px = Math.max(40, Math.min((a.right - a.left) * this.fill, (H * this.highest * wide) / tall, ((a.bottom - a.top) * 0.86 * wide) / tall));
    const f = (px * V.distanceM) / wide; // focal length in px
    const [lo, hi] = V.fov;
    const lens = Math.max(Math.tan((lo * RAD) / 2), Math.min(Math.tan((hi * RAD) / 2), H / 2 / f));
    const nx = ((a.left + (a.right - a.left) * this.mid) / W) * 2 - 1;
    // Its wheels stand just above the panel below
    const half = (tall / 2 / V.distanceM / lens) * 0.94;
    const ny = 1 - ((a.bottom - H * V.below) / H) * 2 + half;
    const k = this.lens === 0 ? 1 : 1 - Math.exp(-V.follow * dt);
    if (this.lens === 0) this.lens = lens;
    this.nx += (nx - this.nx) * k;
    this.ny += (ny - this.ny) * k;
    this.lens += (lens - this.lens) * k;

    const w = this.calm ? 0 : (this.time * Math.PI * 2) / V.driftS;
    const [dx, dy] = V.drift;
    const go = this.dolly;
    cam.position.copy(this.camHome).addScaledVector(this.right, Math.sin(w) * dx + go.side).addScaledVector(this.view, -go.back);
    cam.position.y += Math.sin(w * 1.37 + 1) * dy + go.up;
    // Turned so that the middle of the car lies at (nx, ny); the horizon stays level
    _a.copy(this.at).setY(this.at.y + tall / 2 - 0.08).sub(cam.position);
    const x = this.nx * this.lens * cam.aspect;
    const y = this.ny * this.lens;
    const L = Math.hypot(x, y, 1);
    const pitch = Math.asin(Math.max(-1, Math.min(1, ((L * _a.y) / _a.length()) / Math.hypot(1, y)))) - Math.atan(y);
    const fwd = Math.cos(pitch) - y * Math.sin(pitch);
    const yaw = Math.atan2(-_a.x, -_a.z) + Math.atan2(x, fwd);
    cam.rotation.set(pitch, yaw, 0, 'YXZ');
    const fov = (2 * Math.atan(this.lens)) / RAD;
    if (Math.abs(cam.fov - fov) > 1e-3) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }

  /** Dust from under the rear wheels, drifting away behind the car: a cloud when it has just come, then wisps. */
  private puffs(dt: number): void {
    const car = this.car;
    if (car) {
      const def = getCarDef(car.carId);
      const arriving = this.arrive > 0;
      this.arrive -= dt;
      const revving = !this.calm && this.rev < V.revS * 0.5;
      this.emit += dt * (arriving ? D.arrive : D.perS * (revving ? 2.4 : 1)) * (this.calm ? 0.6 : 1);
      const rand = this.rand;
      while (this.emit >= 1) {
        this.emit -= 1;
        const side = rand() < 0.5 ? -1 : 1;
        // In the arrival the cloud already hangs along the way it came
        const back = arriving ? rand() ** 1.6 * 4.6 : rand() ** 2 * 1.8;
        _a.set(-def.cfg.wheelX - 0.35 - back, -rideHeight(def) + 0.14 + rand() * 0.1, side * (0.55 + rand() * 0.4)).applyMatrix4(car.root.matrixWorld);
        _b.set(-1, 0, 0).transformDirection(car.root.matrixWorld);
        const v = D.back * (0.35 + rand());
        const spread = (rand() - 0.5) * 2 * D.side;
        _c.copy(this.dustA).lerp(this.dustB, rand() * 0.8);
        this.dust.emit(
          _a.x, _a.y, _a.z,
          _b.x * v - _b.z * spread, D.up * (0.15 + 1.2 * rand() ** 2), _b.z * v + _b.x * spread,
          D.life * (0.55 + rand() * 0.6), D.size * (0.45 + rand() ** 2 * 1.1) * (arriving ? 1.25 : 1), _c, this.dustLook.alpha * (0.6 + rand() * 0.4), D.grow,
        );
      }
    }
    this.dust.update(dt);
  }

  /** The sky's sun of this picture: beside the sight, where the panels do not hide it. Until `leave`. */
  enter(): void {
    const sun = this.rc.sky.sun;
    if (this.sunWas) return;
    this.sunWas = sun.clone();
    const el = Math.asin(sun.y);
    this.turned(this.sunTurn, _a);
    sun.set(_a.x * Math.cos(el), Math.sin(el), _a.z * Math.cos(el));
    this.rc.sky.setSunSize(V.sunSizeDeg);
  }

  /** The light of the race again. */
  leave(): void {
    if (!this.sunWas) return;
    this.rc.sky.sun.copy(this.sunWas);
    this.sunWas = null;
    this.rc.sky.setSunSize(CONFIG.sky.sunSizeDeg);
    if (this.rc.head) this.rc.head.intensity = 0;
    this.rc.camera.rotation.order = 'XYZ';
  }

  /** The car lives (always); the camera looks at it, with the light beside it (only between `enter` and `leave`). */
  update(dt: number): void {
    this.time += dt;
    if (this.car) this.idle(this.car, dt);
    if (this.sunWas) this.aim(dt);
    this.puffs(dt);
  }

  /** Light from beside the camera, soft shadows away from it. After everything else that sets the lights. */
  light(dark: number): void {
    const { rc } = this;
    rc.followShadow(this.at.x, this.at.y, this.at.z);
    this.turned(Math.PI + (Math.PI - V.lightDeg * RAD) + Math.sin(this.time / 23) * 0.05, _a);
    const up = V.lightUpDeg * RAD;
    const far = CONFIG.render.sunDistance;
    rc.sun.position.set(this.at.x + _a.x * Math.cos(up) * far, this.at.y + Math.sin(up) * far, this.at.z + _a.z * Math.cos(up) * far);
    if (!rc.head) return;
    // In the dark: a lamp beside the camera instead of the beam on the road
    rc.head.intensity = V.key * Math.max(0, dark - 0.1);
    this.turned(-0.95, _b);
    rc.head.position.copy(this.at).addScaledVector(_b, -9).setY(this.at.y + 4.6);
    rc.head.target.position.copy(this.at).setY(this.at.y + 0.6);
    rc.head.target.updateMatrixWorld();
  }

  /** Here or not (the race has its own copy on the grid). */
  show(on: boolean): void {
    if (this.car) this.car.root.visible = on;
    this.dust.points.visible = on;
    this.lit.visible = on;
  }

  dispose(): void {
    this.leave();
    this.car?.dispose();
    this.car = null;
    this.dust.dispose();
  }
}
