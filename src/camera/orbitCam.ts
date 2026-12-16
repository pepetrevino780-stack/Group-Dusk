// Free orbit camera for replay ("free") and photo mode (section 13.8). Orbits a moving target:
// drag (mouse / one finger) to turn, wheel or pinch to zoom, W A S D to turn and Q / E to zoom
// on a keyboard. Camera-only (no physics); listeners live on the element given to attach().
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { RAPIER } from '../core/physics';
import { pullCameraIn } from './cameras';

const C = CONFIG.orbit;
const _off = new THREE.Vector3();

const KEY_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE']);

export class OrbitCam {
  private yaw = 0;
  private pitch = 0.3;
  private dist: number = C.startDistM;
  // Smoothed values actually used by the camera.
  private sYaw = 0;
  private sPitch = 0.3;
  private sDist: number = C.startDistM;
  private el: HTMLElement | null = null;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private pinchDist = 0;
  private readonly keys = new Set<string>();

  private readonly onDown = (e: PointerEvent): void => {
    if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.el?.setPointerCapture?.(e.pointerId);
    this.pinchDist = this.pointerSpread();
  };

  private readonly onMove = (e: PointerEvent): void => {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    if (this.pointers.size === 1) {
      this.yaw -= (e.clientX - p.x) * C.dragRadPerPx;
      this.pitch += (e.clientY - p.y) * C.dragRadPerPx;
      this.clamp();
    }
    p.x = e.clientX;
    p.y = e.clientY;
    if (this.pointers.size === 2) {
      const d = this.pointerSpread();
      if (this.pinchDist > 0 && d > 0) this.zoom(this.pinchDist / d);
      this.pinchDist = d;
    }
  };

  private readonly onUp = (e: PointerEvent): void => {
    this.pointers.delete(e.pointerId);
    this.pinchDist = this.pointerSpread();
  };

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.zoom(Math.exp(e.deltaY * C.wheelZoom));
  };

  private readonly onKey = (e: KeyboardEvent): void => {
    if (!KEY_CODES.has(e.code)) return;
    if (e.type === 'keydown') this.keys.add(e.code);
    else this.keys.delete(e.code);
  };

  private readonly onBlur = (): void => {
    this.keys.clear();
    this.pointers.clear();
  };

  attach(el: HTMLElement): void {
    this.detach();
    this.el = el;
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointercancel', this.onUp);
    el.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('keyup', this.onKey);
    window.addEventListener('blur', this.onBlur);
  }

  detach(): void {
    const el = this.el;
    if (el) {
      el.removeEventListener('pointerdown', this.onDown);
      el.removeEventListener('pointermove', this.onMove);
      el.removeEventListener('pointerup', this.onUp);
      el.removeEventListener('pointercancel', this.onUp);
      el.removeEventListener('wheel', this.onWheel);
    }
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('keyup', this.onKey);
    window.removeEventListener('blur', this.onBlur);
    this.el = null;
    this.onBlur();
  }

  /** Start from wherever the camera is now (no jump when switching to the free camera). */
  fromCamera(camera: THREE.Camera, target: THREE.Vector3): void {
    _off.subVectors(camera.position, target);
    const d = _off.length();
    // From a far camera (trackside) start at a sensible distance, not 30 m away.
    this.dist = Math.max(C.distM[0] ?? 3, Math.min(C.startDistM * C.maxStartFactor, d || C.startDistM));
    this.yaw = Math.atan2(_off.z, _off.x);
    this.pitch = d > 0 ? Math.asin(Math.max(-1, Math.min(1, _off.y / d))) : 0.3;
    this.clamp();
    this.sYaw = this.yaw;
    this.sPitch = this.pitch;
    this.sDist = this.dist;
  }

  /** Place the camera around the target (render dt); with a world, it stays out of hills. */
  apply(camera: THREE.PerspectiveCamera, target: THREE.Vector3, dt: number, world: RAPIER.World | null = null): void {
    const k = this.keys;
    if (k.size > 0) {
      const r = C.keyRadPerS * dt;
      if (k.has('KeyA')) this.yaw += r;
      if (k.has('KeyD')) this.yaw -= r;
      if (k.has('KeyW')) this.pitch += r;
      if (k.has('KeyS')) this.pitch -= r;
      if (k.has('KeyQ')) this.zoom(1 - C.keyZoomPerS * dt);
      if (k.has('KeyE')) this.zoom(1 + C.keyZoomPerS * dt);
      this.clamp();
    }
    const a = 1 - Math.exp(-C.smoothK * dt);
    this.sYaw += (this.yaw - this.sYaw) * a;
    this.sPitch += (this.pitch - this.sPitch) * a;
    this.sDist += (this.dist - this.sDist) * a;
    const cp = Math.cos(this.sPitch);
    camera.position.set(
      target.x + Math.cos(this.sYaw) * cp * this.sDist,
      target.y + Math.sin(this.sPitch) * this.sDist,
      target.z + Math.sin(this.sYaw) * cp * this.sDist,
    );
    if (world) pullCameraIn(world, target, camera.position);
    camera.up.set(0, 1, 0);
    camera.lookAt(target);
  }

  private zoom(f: number): void {
    this.dist = Math.max(C.distM[0] ?? 3, Math.min(C.distM[1] ?? 30, this.dist * f));
  }

  private clamp(): void {
    this.pitch = Math.max(C.pitch[0] ?? 0, Math.min(C.pitch[1] ?? 1.3, this.pitch));
  }

  private pointerSpread(): number {
    if (this.pointers.size !== 2) return 0;
    const [a, b] = [...this.pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }
}
