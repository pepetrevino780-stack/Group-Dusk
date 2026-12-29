// The player's driver on a small stage: alive, turned by hand, close to the face or from head to foot.
import * as THREE from 'three';
import { Figure } from '../people/figure';
import type { FigureLook } from '../people/identity';
import { IDLE_ACT, sampleAct } from '../podium/acts';
import { duskSky } from './duskSky';

/** The free part of the window (0..1). */
export interface Area {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
/** Height of the look (m), and how much of the driver has to fit: high and wide. */
const VIEW = { face: { y: 1.56, h: 0.86, w: 0.8 }, suit: { y: 0.93, h: 2.12, w: 1.3 } } as const;
const FOV = 24;
/** Seconds after a turn by hand until the driver faces you again. */
const HOLD_S = 4;

export class DriverScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
  view: keyof typeof VIEW = 'face';
  area: Area = { left: 0, right: 1, top: 0, bottom: 1 };
  private readonly calm: boolean;
  private fig: Figure | null = null;
  private readonly own: Array<{ dispose(): void }> = [];
  private readonly sun: THREE.DirectionalLight;
  private t = 0;
  /** Seconds left of the joy over a new look. */
  private joy = 0;
  private hand = 0;
  private held = 0;
  private dragX: number | null = null;
  private dragId = -1;
  private y: number = VIEW.face.y;
  private h: number = VIEW.face.h;
  private w: number = VIEW.face.w;

  constructor(calm: boolean) {
    this.calm = calm;
    const keep = <T extends { dispose(): void }>(x: T): T => {
      this.own.push(x);
      return x;
    };
    this.scene.background = keep(duskSky());
    this.sun = new THREE.DirectionalLight(0xffe0b8, 2.9);
    this.sun.position.set(-3, 5.5, 5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.normalBias = 0.025;
    this.sun.shadow.bias = -0.0004;
    Object.assign(this.sun.shadow.camera, { left: -1.6, right: 1.6, top: 1.9, bottom: -1.5, near: 1, far: 14 });
    this.sun.target.position.set(0, 0.9, 0);
    const rim = new THREE.DirectionalLight(0xff6a8a, 2.2);
    rim.position.set(4, 3.6, -4.5);
    this.scene.add(new THREE.HemisphereLight(0xffe2cc, 0x5a3a80, 1.7), this.sun, this.sun.target, rim);
    const disc = new THREE.Mesh(keep(new THREE.CylinderGeometry(1.05, 1.15, 0.12, 12)), keep(new THREE.MeshStandardMaterial({ color: 0x2a2140, roughness: 0.6, metalness: 0.2, flatShading: true })));
    disc.position.y = -0.06;
    disc.receiveShadow = true;
    const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(1.1, 0.018, 6, 12)), keep(new THREE.MeshBasicMaterial({ color: 0xffb04a })));
    ring.rotation.set(Math.PI / 2, 0, Math.PI / 12);
    this.scene.add(disc, ring);
  }

  /** Puts somebody else on the stage; the movement goes on where it was. */
  setLook(l: FigureLook): void {
    const first = this.fig === null;
    this.fig?.dispose();
    this.fig = new Figure(l, 3);
    this.scene.add(this.fig.root);
    if (!first) this.joy = 1.3;
    this.pose(0);
  }

  private pose(dt: number): void {
    const f = this.fig;
    if (!f) return;
    const mood = sampleAct(IDLE_ACT, this.calm ? 1 : this.t, f.pose);
    f.setMood(this.joy > 0 ? 'grin' : mood);
    f.live(this.t, dt);
    f.apply();
    const back = this.held > 0 || this.dragX !== null ? 1 : Math.exp(-dt * 2.6);
    this.hand = Math.atan2(Math.sin(this.hand), Math.cos(this.hand)) * back;
    f.root.rotation.y = this.hand + (this.calm ? 0.1 : 0.16 * Math.sin(this.t * 0.42));
  }

  // --- turning by hand
  down(e: PointerEvent): void {
    this.dragX = e.clientX;
    this.dragId = e.pointerId;
  }
  move(e: PointerEvent): void {
    if (this.dragX === null || e.pointerId !== this.dragId) return;
    this.hand += (e.clientX - this.dragX) * 0.011;
    this.dragX = e.clientX;
    this.held = HOLD_S;
  }
  up(e: PointerEvent): void {
    if (e.pointerId === this.dragId) this.dragX = null;
  }

  update(dt: number, aspect: number): void {
    this.t += dt;
    this.joy = Math.max(0, this.joy - dt);
    if (this.dragX === null) this.held = Math.max(0, this.held - dt);
    this.pose(dt);
    const v = VIEW[this.view];
    const k = this.calm || this.t < 0.2 ? 1 : 1 - Math.exp(-dt * 6);
    this.y += (v.y - this.y) * k;
    this.h += (v.h - this.h) * k;
    this.w += (v.w - this.w) * k;
    const a = this.area;
    const free = { w: Math.max(0.15, a.right - a.left), h: Math.max(0.2, a.bottom - a.top) };
    const need = Math.max(this.h / free.h, this.w / (free.w * aspect));
    const d = need / (2 * Math.tan((FOV * Math.PI) / 360));
    this.camera.aspect = aspect;
    this.camera.position.set(0, this.y + d * 0.07, d);
    this.camera.lookAt(0, this.y, 0);
    const W = 1000 * aspect;
    this.camera.setViewOffset(W, 1000, (0.5 - (a.left + a.right) / 2) * W, (0.5 - (a.top + a.bottom) / 2) * 1000, W, 1000);
  }

  render(r: THREE.WebGLRenderer): void {
    r.render(this.scene, this.camera);
  }

  dispose(): void {
    this.fig?.dispose();
    this.fig = null;
    this.sun.shadow.map?.dispose();
    for (const o of this.own) o.dispose();
  }
}
