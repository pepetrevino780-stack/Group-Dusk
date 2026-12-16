// Replay director (section 13.8): plays this run's ghost recording on an opaque copy of the
// player's car, with chase / trackside / free cameras. The live car, rivals and PB ghost are
// hidden by the session meanwhile (RaceSession.setReplayView). Owns a CarVisual: dispose().
import * as THREE from 'three';
import { CONFIG } from '../config';
import { CarVisual } from '../car/carVisual';
import { CameraRig, type CameraTarget } from '../camera/cameras';
import { OrbitCam } from '../camera/orbitCam';
import type { RAPIER } from '../core/physics';
import type { StageData } from '../stage/stageGen';
import { makeGhostPose, sampleGhost, type Ghost } from './ghost';
import { advanceReplay, pickSpot, tracksideFov, tracksideSpots } from './replayPlan';

const R = CONFIG.replay;

export type ReplayCam = 'chase' | 'trackside' | 'free';
export const REPLAY_CAMS: readonly ReplayCam[] = ['chase', 'trackside', 'free'];

const _look = new THREE.Vector3();
const _prev = new THREE.Vector3();

export class Replay {
  readonly car: CarVisual;
  readonly orbit = new OrbitCam();
  readonly durationS: number;
  t = 0;
  playing = true;
  speedIdx = 0;
  private camMode: ReplayCam = 'chase';
  private readonly ghost: Ghost;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly world: RAPIER.World | null;
  private readonly rig: CameraRig;
  private readonly target: CameraTarget;
  private readonly spots: Float32Array;
  private spot = -1;
  private readonly baseFov: number;
  private readonly pose = makeGhostPose();
  private rolled = 0;
  private hasPose = false;

  constructor(ghost: Ghost, scene: THREE.Scene, camera: THREE.PerspectiveCamera, stage: StageData, world: RAPIER.World | null) {
    this.ghost = ghost;
    this.camera = camera;
    this.world = world;
    this.baseFov = camera.fov;
    this.durationS = (ghost.count - 1) / ghost.header.sampleHz;
    this.car = new CarVisual(ghost.header.setup.carId, ghost.header.setup.look);
    scene.add(this.car.root);
    this.rig = new CameraRig(camera);
    this.rig.setWorld(world);
    this.target = { object: this.car.root, eye: this.car.node('seat_eye'), speed: 0 };
    this.spots = tracksideSpots(stage);
    this.poseCar(0);
    this.rig.snap();
  }

  get cam(): ReplayCam {
    return this.camMode;
  }

  get speed(): number {
    return R.speeds[this.speedIdx] ?? 1;
  }

  /** Car position (orbit target for free camera / photo mode). */
  get focus(): THREE.Vector3 {
    return _look.copy(this.car.root.position).setY(this.car.root.position.y + R.lookHeightM);
  }

  setCam(c: ReplayCam): void {
    if (c === this.camMode) return;
    if (c === 'free') this.orbit.fromCamera(this.camera, this.focus);
    if (c === 'chase') this.rig.snap();
    this.spot = -1;
    this.camMode = c;
    this.restoreFov();
  }

  cycleCam(): ReplayCam {
    this.setCam(REPLAY_CAMS[(REPLAY_CAMS.indexOf(this.camMode) + 1) % REPLAY_CAMS.length] ?? 'chase');
    return this.camMode;
  }

  cycleSpeed(): number {
    this.speedIdx = (this.speedIdx + 1) % R.speeds.length;
    return this.speed;
  }

  seek(t: number): void {
    this.t = Math.max(0, Math.min(this.durationS, t));
    this.hasPose = false;
    this.rig.snap();
    this.spot = -1;
  }

  /** Render-time update: advance the clock, pose the car, place the camera. */
  update(dt: number): void {
    if (this.playing) {
      const next = advanceReplay(this.t, dt, this.speed, this.durationS);
      if (next < this.t) this.seek(0);
      else this.t = next;
    }
    const moved = this.poseCar(Math.min(this.t, this.durationS));
    const camDt = this.playing ? dt * this.speed : 0;
    this.target.speed = camDt > 0 ? moved / camDt : 0;
    switch (this.camMode) {
      case 'chase':
        this.rig.update(dt, this.target);
        break;
      case 'trackside':
        this.trackside();
        break;
      case 'free':
        this.orbit.apply(this.camera, this.focus, dt, this.world);
        break;
    }
  }

  private trackside(): void {
    const p = this.car.root.position;
    this.spot = pickSpot(this.spots, p.x, p.y, p.z, this.spot);
    const k = this.spot * 3;
    const cam = this.camera;
    cam.position.set(this.spots[k] ?? 0, this.spots[k + 1] ?? 0, this.spots[k + 2] ?? 0);
    cam.up.set(0, 1, 0);
    cam.lookAt(this.focus);
    const fov = tracksideFov(cam.position.distanceTo(p));
    if (Math.abs(fov - cam.fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }

  /** Pose the car at t (s); returns the distance moved since the last pose. */
  private poseCar(t: number): number {
    const ps = sampleGhost(this.ghost, t, this.pose);
    const root = this.car.root;
    _prev.copy(root.position);
    root.position.set(ps.x, ps.y, ps.z);
    root.quaternion.set(ps.qx, ps.qy, ps.qz, ps.qw);
    const moved = this.hasPose ? _prev.distanceTo(root.position) : 0;
    // Wheel roll follows the distance travelled; reversing would need the sign of the motion
    // along the car's nose, which the replay does not need to show.
    this.rolled += moved;
    this.hasPose = true;
    this.car.setWheelPose(-ps.steer * CONFIG.handling.maxSteerHigh * 2, this.rolled);
    return moved;
  }

  private restoreFov(): void {
    if (this.camera.fov !== this.baseFov) {
      this.camera.fov = this.baseFov;
      this.camera.updateProjectionMatrix();
    }
  }

  dispose(): void {
    this.orbit.detach();
    this.restoreFov();
    this.car.dispose();
  }
}
