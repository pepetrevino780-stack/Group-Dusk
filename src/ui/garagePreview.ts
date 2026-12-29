// Garage preview (section 13.9): the car on a turntable in its own small scene, orbit by drag,
// slow 360 degree spin otherwise. Rendered instead of the stage while garage / shop screens are up.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { CarId, CarLook } from '../types';
import { kitKey } from '../car/kit';
import { CarVisual } from '../car/carVisual';
import { getCarDef } from '../car/carDefs';

const G = CONFIG.garage;

function gradientTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#1a1030');
    grad.addColorStop(0.45, '#5b2a6e');
    grad.addColorStop(0.75, '#e8604c');
    grad.addColorStop(1, '#ffb04a');
    g.fillStyle = grad;
    g.fillRect(0, 0, 4, 256);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class GaragePreview {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(G.fov, 1, 0.1, 100);
  private car: CarVisual | null = null;
  private readonly bg: THREE.CanvasTexture;
  private readonly disc: THREE.Mesh;
  private readonly ring: THREE.Mesh;
  private readonly lights: THREE.Light[] = [];
  private yaw: number = G.startYaw;
  private pitch: number = G.pitch;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private idle = 0;
  private zoom = 1;
  private pinch = 0;
  private readonly fingers = new Map<number, [number, number]>();
  private target: HTMLElement | null = null;

  constructor() {
    this.bg = gradientTexture();
    this.scene.background = this.bg;
    const hemi = new THREE.HemisphereLight(0xffd6b0, 0x4a2a6a, 2);
    const sun = new THREE.DirectionalLight(0xffd2a0, 3.4);
    sun.position.set(-4, 6, 3);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.normalBias = 0.03;
    sun.shadow.bias = -0.0004;
    const s = sun.shadow.camera;
    s.left = -4;
    s.right = 4;
    s.top = 4;
    s.bottom = -4;
    const rim = new THREE.DirectionalLight(0xff5a8a, 1.2);
    rim.position.set(5, 2, -4);
    this.lights.push(hemi, sun, rim);
    for (const l of this.lights) this.scene.add(l);
    this.disc = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.2, 48), new THREE.MeshStandardMaterial({ color: 0x2a2140, roughness: 0.6, metalness: 0.2 }));
    this.disc.position.y = -0.1;
    this.disc.receiveShadow = true;
    this.scene.add(this.disc);
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(3.3, 0.04, 6, 64), new THREE.MeshBasicMaterial({ color: 0xffb04a }));
    this.ring.rotation.x = Math.PI / 2;
    this.scene.add(this.ring);
  }

  private kit = '';

  /** Show a car (rebuilt when the model changes, otherwise just its look). */
  setCar(carId: CarId, look: CarLook): void {
    if (this.car && this.car.carId === carId && this.kit === kitKey(look.kit)) {
      this.car.applyLook(look);
      return;
    }
    this.car?.dispose();
    this.kit = kitKey(look.kit);
    this.car = new CarVisual(carId, look);
    const w = getCarDef(carId).wheels[0];
    const groundY = w ? w.pos.y - w.restLength - w.radius : -0.6;
    this.car.root.position.set(0, -groundY, 0);
    this.scene.add(this.car.root);
  }

  /** Only an outline: a car that is not won yet. */
  setSecret(on: boolean): void {
    const [hemi, sun, rim] = this.lights;
    if (hemi) hemi.intensity = on ? 0 : 2;
    if (sun) sun.intensity = on ? 0 : 3.4;
    if (rim) rim.intensity = on ? 0.16 : 1.2;
    this.car?.setDark(on);
  }

  /** Drag to orbit on this element. */
  attach(el: HTMLElement): void {
    this.detach();
    this.target = el;
    // On the window: the menu layer lies over the canvas and would swallow the press.
    window.addEventListener('pointerdown', this.onDown);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
  }

  detach(): void {
    if (!this.target) return;
    window.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('wheel', this.onWheel);
    this.fingers.clear();
    this.dragging = false;
    document.body.classList.remove('grabbing');
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
    this.target = null;
  }

  private readonly onDown = (e: PointerEvent): void => {
    if (!this.onStage(e.target)) return;
    this.fingers.set(e.pointerId, [e.clientX, e.clientY]);
    this.pinch = this.spread();
    this.dragging = true;
    document.body.classList.add('grabbing');
    this.lastX = e.clientX;
    this.lastY = e.clientY;
  };
  private readonly onMove = (e: PointerEvent): void => {
    if (!this.dragging || !this.fingers.has(e.pointerId)) return;
    this.fingers.set(e.pointerId, [e.clientX, e.clientY]);
    this.idle = 0;
    if (this.fingers.size > 1) {
      // Two fingers: zoom
      const d = this.spread();
      if (this.pinch > 0 && d > 0) this.setZoom(this.zoom * (this.pinch / d));
      this.pinch = d;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      return;
    }
    this.yaw -= (e.clientX - this.lastX) * G.dragK;
    this.pitch = Math.max(G.pitchMin, Math.min(G.pitchMax, this.pitch + (e.clientY - this.lastY) * G.dragK * 0.5));
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.idle = 0;
  };
  private readonly onUp = (e: PointerEvent): void => {
    if (!this.fingers.delete(e.pointerId)) return;
    const left = this.fingers.values().next().value;
    if (left) [this.lastX, this.lastY] = left;
    else {
      this.dragging = false;
      document.body.classList.remove('grabbing');
    }
  };
  private readonly onWheel = (e: WheelEvent): void => {
    if (!this.onStage(e.target)) return;
    this.setZoom(this.zoom * Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.002));
    this.idle = 0;
  };

  /** Empty space around the car: the canvas or the bare menu layer, not a panel or button. */
  private onStage(t: EventTarget | null): boolean {
    return t === this.target || (t instanceof Element && t.closest('.gd-screen') !== null && !t.closest('.gd-screen.modal, .gd-panel, button, input, .wallet'));
  }

  private setZoom(z: number): void {
    this.zoom = Math.max(G.zoom[0], Math.min(G.zoom[1], z));
  }

  private spread(): number {
    const [a, b] = [...this.fingers.values()];
    return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0;
  }

  update(dt: number, aspect: number): void {
    this.idle += dt;
    if (!this.dragging && this.idle > G.resumeSpinS) this.yaw += dt * G.spinRadS;
    const tall = aspect < G.tall.below;
    const r = G.distance * this.zoom * (tall ? G.tall.back : 1);
    // Car sits right of centre so the menu panel on the left does not cover it.
    this.camera.position.set(Math.cos(this.yaw) * Math.cos(this.pitch) * r, G.lookY + Math.sin(this.pitch) * r, Math.sin(this.yaw) * Math.cos(this.pitch) * r);
    this.camera.lookAt(0, G.lookY, 0);
    if (Math.abs(this.camera.aspect - aspect) > 1e-3) {
      this.camera.aspect = aspect;
      // Shift the view so the car sits right of the menu panel (setViewOffset updates the matrix).
      this.camera.setViewOffset(1000 * aspect, 1000, tall ? 0 : -G.viewShift * 1000 * aspect, tall ? -G.tall.down * 1000 : 0, 1000 * aspect, 1000);
    }
  }

  render(renderer: THREE.WebGLRenderer): void {
    renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.detach();
    this.car?.dispose();
    this.car = null;
    this.disc.geometry.dispose();
    (this.disc.material as THREE.Material).dispose();
    this.ring.geometry.dispose();
    (this.ring.material as THREE.Material).dispose();
    this.bg.dispose();
    for (const l of this.lights) {
      if (l instanceof THREE.DirectionalLight) l.shadow.map?.dispose();
      l.removeFromParent();
    }
  }
}
