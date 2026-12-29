// Chase / in-car / bumper cameras + trauma shake (CLAUDE.md section 13.1).
// Camera updates use real (render) dt, never the physics step.
import * as THREE from 'three';
import { COLLISION, CONFIG } from '../config';
import { bumpNoise } from '../core/noise';
import { RAPIER } from '../core/physics';
import type { CameraMode } from '../types';

const C = CONFIG.camera;
const _fwd = new THREE.Vector3();
const _flatFwd = new THREE.Vector3();
const _up = new THREE.Vector3();
const _right = new THREE.Vector3();
const _target = new THREE.Vector3();
const _look = new THREE.Vector3();
const _pivot = new THREE.Vector3();
const _lookW = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _eye = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const WORLD_UP = new THREE.Vector3(0, 1, 0);
const _ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });

function damp(cur: number, target: number, k: number, dt: number): number {
  return cur + (target - cur) * (1 - Math.exp(-k * dt));
}

export interface CameraTarget {
  /** Interpolated car root (position/quaternion) */
  object: THREE.Object3D;
  /** seat_eye node for the in-car view */
  eye: THREE.Object3D;
  speed: number; // m/s
  /** World velocity (m/s), if known: the view leans toward where the car is going. */
  vel?: THREE.Vector3;
  /** Forward acceleration (m/s^2, smoothed here) and turn rate (rad/s, + = left). */
  accel?: number;
  yawRate?: number;
  /** 0..1: how rough the ground is. */
  rough?: number;
  /** 0..1 nitro burning. */
  boost?: number;
  /** Bend of the road ahead (rad over the next stretch, + = left): the view leads into the corner. */
  turn?: number;
  /** 0..1: how sideways the car is. */
  slide?: number;
  /** Seconds in the air (0 on the ground). */
  air?: number;
  /** 0..1: in a slipstream, and the moment a catch-up boost comes on. */
  tow?: number;
  kick?: number;
}

/** 0 when slow .. 1 at full speed feel. */
export function speedLevel(speed: number): number {
  const F = CONFIG.speedFx;
  const x = Math.max(0, Math.min(1, (speed - F.fromMs) / (F.fullMs - F.fromMs)));
  return x * x * (3 - 2 * x) * 0.5 + x * 0.5;
}

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  mode: CameraMode = 'chase';
  reduceMotion = false;
  /** 0..1, shake = trauma^2 */
  trauma = 0;
  private world: RAPIER.World | null = null;
  private readonly pos = new THREE.Vector3();
  /** Chase camera position relative to the car (smoothed), so speed never leaves it behind. */
  private readonly offset = new THREE.Vector3();
  private carY = 0;
  private pull = 0;
  private roll = 0;
  private lead = 0;
  private sideways = 0;
  private aloft = 0;
  /** Knock from an impact: a damped spring, metres. */
  private readonly knock = new THREE.Vector3();
  private readonly knockVel = new THREE.Vector3();
  private readonly lookAt = new THREE.Vector3();
  private readonly lastFlatFwd = new THREE.Vector3(1, 0, 0);
  private fov: number = C.fovMin;
  private swayVel = 0;
  private sway = 0;
  private lastLateralSpeed = 0;
  private time = 0;
  private initialised = false;

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
  }

  setWorld(world: RAPIER.World | null): void {
    this.world = world;
  }

  cycleMode(): CameraMode {
    const order: CameraMode[] = ['chase', 'incar', 'bumper'];
    this.mode = order[(order.indexOf(this.mode) + 1) % order.length] ?? 'chase';
    return this.mode;
  }

  /** Snap behind the target (stage start / restart / respawn). */
  snap(): void {
    this.initialised = false;
  }

  addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /** An impact pushes the camera the way the car was thrown (world direction x strength 0..1). */
  hit(x: number, z: number, strength: number): void {
    const l = Math.hypot(x, z) || 1;
    this.knockVel.x += (x / l) * strength * C.knockV;
    this.knockVel.z += (z / l) * strength * C.knockV;
  }

  update(dt: number, t: CameraTarget): void {
    this.time += dt;
    const obj = t.object;
    _q.copy(obj.quaternion);
    _fwd.set(1, 0, 0).applyQuaternion(_q);
    _up.set(0, 1, 0).applyQuaternion(_q);
    _right.set(0, 0, 1).applyQuaternion(_q);

    // Flattened forward so a tumbling car never flips the chase camera.
    _flatFwd.set(_fwd.x, 0, _fwd.z);
    if (_flatFwd.lengthSq() > 0.04) this.lastFlatFwd.copy(_flatFwd.normalize());
    else _flatFwd.copy(this.lastFlatFwd);

    let targetFov: number = C.fovMin;
    if (this.mode === 'chase') {
      const level = this.reduceMotion ? 0 : speedLevel(t.speed);
      if (t.vel && t.speed > 5) {
        // Blend in the direction of travel, so a drift shows the side of the car.
        _dir.set(t.vel.x, 0, t.vel.z).normalize();
        // In a drift it swings out further: you see where you are going and the flank of the car.
        this.sideways = damp(this.sideways, this.reduceMotion ? 0 : (t.slide ?? 0), 5, dt);
        if (_dir.dot(_flatFwd) > 0) _flatFwd.lerp(_dir, C.velLook + C.driftLook * this.sideways).normalize();
      }
      // Lead into the next corner: the camera slides to the outside and looks through the bend.
      this.lead = damp(this.lead, Math.max(-C.leadMax, Math.min(C.leadMax, (t.turn ?? 0) * C.leadK)) * Math.min(1, t.speed / 12), C.leadDamp, dt);
      _flatFwd.applyAxisAngle(WORLD_UP, this.lead);
      // Jumps: back and up a little, looking down at the landing.
      this.aloft = damp(this.aloft, (t.air ?? 0) > C.airFromS && !this.reduceMotion ? 1 : 0, (t.air ?? 0) > 0 ? 3.5 : 5, dt);
      const want = Math.max(-C.accelPullMax, Math.min(C.accelPullMax, (t.accel ?? 0) * C.accelPull));
      const bo = t.boost ?? 0;
      const A = CONFIG.draftFx.camera;
      // Drawn in behind the car ahead; a boost leaves the camera behind for a moment
      this.pull = damp(this.pull, this.reduceMotion ? 0 : want + bo * CONFIG.nitro.pull - (t.tow ?? 0) * A.towIn + (t.kick ?? 0) * A.kickBack, 3, dt);
      const dist = C.chaseDist + (C.chaseDistFast - C.chaseDist) * level + this.pull + C.airBack * this.aloft + C.driftBack * this.sideways;
      const height = C.chaseHeight + (C.chaseHeightFast - C.chaseHeight) * level + C.airUp * this.aloft;
      _target.copy(_flatFwd).multiplyScalar(-dist).addScaledVector(WORLD_UP, height);
      _look.copy(_flatFwd).multiplyScalar(C.lookAhead).addScaledVector(WORLD_UP, C.lookHeight - C.airDown * this.aloft);
      if (!this.initialised) {
        this.lead = this.sideways = this.aloft = 0;
        this.knock.set(0, 0, 0);
        this.knockVel.set(0, 0, 0);
        this.offset.copy(_target);
        this.lookAt.copy(_look);
        this.carY = obj.position.y;
        this.pull = 0;
        this.initialised = true;
      } else {
        this.offset.lerp(_target, 1 - Math.exp(-C.posK * dt));
        this.lookAt.lerp(_look, 1 - Math.exp(-C.lookK * dt));
        // Follow the height a little late: the car visibly rides its suspension and jumps.
        this.carY = damp(this.carY, obj.position.y, C.heightK, dt);
      }
      this.pos.set(obj.position.x, this.carY, obj.position.z).add(this.offset);
      _lookW.set(obj.position.x, this.carY, obj.position.z).add(this.lookAt);
      // Impact: a push that springs back within half a second.
      const h = Math.min(dt, 1 / 30);
      this.knockVel.addScaledVector(this.knock, -C.knockSpring * h).multiplyScalar(Math.exp(-C.knockDamp * h));
      this.knock.addScaledVector(this.knockVel, h).clampLength(0, C.knockMax);
      if (!this.reduceMotion) this.pos.add(this.knock);
      this.pos.y -= this.trauma * this.trauma * C.landingDip * (this.reduceMotion ? 0 : 1);
      // Keep the camera out of hills/walls: ray from the car to the camera.
      this.resolveCollision(obj.position);
      const kick = this.reduceMotion ? 0 : Math.min(1, Math.max(0, t.speed / C.fovSpeedRef));
      targetFov = C.fovMin + (C.fovMax - C.fovMin) * kick * Math.sqrt(kick) + (this.reduceMotion ? 0 : bo * CONFIG.nitro.fov + (t.tow ?? 0) * A.towFov + (t.kick ?? 0) * A.kickFov);
      this.camera.position.copy(this.pos);
      this.camera.up.copy(WORLD_UP);
      this.camera.lookAt(_lookW);
      const lean = Math.max(-C.turnRollMax, Math.min(C.turnRollMax, (t.yawRate ?? 0) * C.turnRoll));
      this.roll = damp(this.roll, this.reduceMotion ? 0 : lean, 4, dt);
      this.camera.rotateZ(this.roll);
    } else if (this.mode === 'incar') {
      // Head sway spring driven by lateral acceleration (max swayMax).
      t.eye.getWorldPosition(_eye);
      const latSpeed = this.estimateLateral(obj, dt);
      const latAcc = dt > 0 ? (latSpeed - this.lastLateralSpeed) / dt : 0;
      this.lastLateralSpeed = latSpeed;
      const targetSway = Math.max(-C.swayMax, Math.min(C.swayMax, -latAcc * C.swayK));
      this.swayVel += (targetSway - this.sway) * C.swaySpring * dt;
      this.swayVel *= Math.exp(-C.swayDamping * dt);
      this.sway += this.swayVel * dt;
      _eye.addScaledVector(_right, this.reduceMotion ? 0 : this.sway);
      this.camera.position.copy(_eye);
      _m.lookAt(_eye, _look.copy(_eye).add(_fwd), _up);
      this.camera.quaternion.setFromRotationMatrix(_m);
      this.camera.up.copy(_up);
      targetFov = C.incarFov + (this.reduceMotion ? 0 : speedLevel(t.speed) * C.innerFovAdd);
      this.initialised = false;
    } else {
      _eye.copy(obj.position).addScaledVector(_fwd, C.bumperOffset.x).addScaledVector(_up, C.bumperOffset.y);
      this.camera.position.copy(_eye);
      _m.lookAt(_eye, _look.copy(_eye).add(_fwd), _up);
      this.camera.quaternion.setFromRotationMatrix(_m);
      targetFov = C.bumperFov + (this.reduceMotion ? 0 : speedLevel(t.speed) * C.innerFovAdd);
      this.initialised = false;
    }

    // Speed shake: a fast, fine buzz that grows with speed and with rough ground.
    if (!this.reduceMotion) {
      const S = CONFIG.speedFx.shake;
      const lv = speedLevel(t.speed) + (t.boost ?? 0) * CONFIG.nitro.shake + (t.kick ?? 0) * CONFIG.draftFx.camera.kickShake;
      const rough = (t.rough ?? 0) * Math.min(1, t.speed / 20);
      const inside = this.mode === 'chase' ? 1 : 0.55;
      const ap = (S.pos * lv * lv + S.roughPos * rough) * inside;
      const ar = (S.rot * lv * lv + S.roughRot * rough) * inside;
      if (ap > 1e-4) {
        const f = this.time * S.hz;
        this.camera.position.y += (bumpNoise(f) + 0.5 * bumpNoise(f * 2.3 + 40)) * ap;
        this.camera.position.addScaledVector(_right, bumpNoise(f * 0.8 + 90) * ap * 0.7);
        this.camera.rotateX((bumpNoise(f * 1.1 + 7) + 0.5 * bumpNoise(f * 2.7 + 11)) * ar);
        this.camera.rotateY(bumpNoise(f * 0.9 + 23) * ar * 0.7);
        this.camera.rotateZ(bumpNoise(f * 0.7 + 61) * ar * 1.2);
      }
    }

    // Trauma shake (visual only).
    if (this.trauma > 0) {
      const amp = this.trauma * this.trauma * (this.reduceMotion ? CONFIG.cameraFx.reduceMotionShake : 1);
      const tt = this.time * CONFIG.cameraFx.shakeFreq;
      this.camera.position.x += Math.sin(tt * 1.7) * Math.cos(tt * 0.9) * CONFIG.cameraFx.shakeMaxOffset * amp;
      this.camera.position.y += Math.sin(tt * 2.3 + 1.3) * CONFIG.cameraFx.shakeMaxOffset * amp;
      this.camera.rotateZ(Math.sin(tt * 1.1 + 0.4) * CONFIG.cameraFx.shakeMaxRoll * amp);
      this.trauma = Math.max(0, this.trauma - CONFIG.cameraFx.traumaDecay * dt);
    }

    const newFov = damp(this.fov, targetFov, C.fovDamp, dt);
    if (Math.abs(newFov - this.camera.fov) > C.fovEpsilon) {
      this.camera.fov = newFov;
      this.camera.updateProjectionMatrix();
    }
    this.fov = newFov;
  }

  private readonly prevPosForLat = new THREE.Vector3();
  private estimateLateral(obj: THREE.Object3D, dt: number): number {
    if (dt <= 0) return this.lastLateralSpeed;
    _dir.subVectors(obj.position, this.prevPosForLat);
    this.prevPosForLat.copy(obj.position);
    if (_dir.lengthSq() > C.teleportDistSq) return 0; // teleport
    return _dir.dot(_right) / dt;
  }

  private resolveCollision(carPos: THREE.Vector3): void {
    if (!this.world) return;
    _pivot.copy(carPos).addScaledVector(WORLD_UP, C.lookHeight);
    pullCameraIn(this.world, _pivot, this.pos);
  }

}

/** Keep a camera out of hills and walls: ray from the pivot (the car) to the camera; on a hit
 *  move the camera in front of it. World group only: never the car, debris or ghosts. */
export function pullCameraIn(world: RAPIER.World, pivot: THREE.Vector3, cam: THREE.Vector3): void {
  _dir.subVectors(cam, pivot);
  const dist = _dir.length();
  if (dist < 0.01) return;
  _dir.multiplyScalar(1 / dist);
  _ray.origin.x = pivot.x;
  _ray.origin.y = pivot.y;
  _ray.origin.z = pivot.z;
  _ray.dir.x = _dir.x;
  _ray.dir.y = _dir.y;
  _ray.dir.z = _dir.z;
  const hit = world.castRay(_ray, dist, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, COLLISION.worldQuery);
  if (hit) {
    const d = Math.max(0.5, hit.timeOfImpact - C.collisionPad);
    cam.copy(pivot).addScaledVector(_dir, d);
  }
}
