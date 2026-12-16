// Chase / in-car / bumper cameras + trauma shake (CLAUDE.md section 13.1).
// Camera updates use real (render) dt, never the physics step.
import * as THREE from 'three';
import { COLLISION, CONFIG } from '../config';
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
}

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  mode: CameraMode = 'chase';
  reduceMotion = false;
  /** 0..1, shake = trauma^2 */
  trauma = 0;
  private world: RAPIER.World | null = null;
  private readonly pos = new THREE.Vector3();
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
      _target.copy(obj.position).addScaledVector(_flatFwd, -C.chaseDist).addScaledVector(WORLD_UP, C.chaseHeight);
      _look.copy(obj.position).addScaledVector(_flatFwd, C.lookAhead).addScaledVector(WORLD_UP, C.lookHeight);
      if (!this.initialised) {
        this.pos.copy(_target);
        this.lookAt.copy(_look);
        this.initialised = true;
      } else {
        this.pos.lerp(_target, 1 - Math.exp(-C.posK * dt));
        this.lookAt.lerp(_look, 1 - Math.exp(-C.lookK * dt));
      }
      // Keep the camera out of hills/walls: ray from the car to the camera.
      this.resolveCollision(obj.position);
      const kick = this.reduceMotion ? 0 : Math.min(1, Math.max(0, t.speed / C.fovSpeedRef));
      targetFov = C.fovMin + (C.fovMax - C.fovMin) * kick;
      this.camera.position.copy(this.pos);
      this.camera.up.copy(WORLD_UP);
      this.camera.lookAt(this.lookAt);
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
      targetFov = C.incarFov;
      this.initialised = false;
    } else {
      _eye.copy(obj.position).addScaledVector(_fwd, C.bumperOffset.x).addScaledVector(_up, C.bumperOffset.y);
      this.camera.position.copy(_eye);
      _m.lookAt(_eye, _look.copy(_eye).add(_fwd), _up);
      this.camera.quaternion.setFromRotationMatrix(_m);
      targetFov = C.bumperFov;
      this.initialised = false;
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
