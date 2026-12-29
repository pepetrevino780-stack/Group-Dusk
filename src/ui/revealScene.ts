// The stage of an unlock: a dark hall, the player's car on a turntable, and light. For a design or a part the lamps
// come on at once. For the secret car they wait: first an outline, then its headlights one after another, then all.
import * as THREE from 'three';
import { CONFIG } from '../config';
import { CarVisual } from '../car/carVisual';
import { getCarDef } from '../car/carDefs';
import { Rng } from '../core/rng';
import type { CarId, CarLook } from '../types';

const R = CONFIG.reveal;

export interface RevealInfo {
  carId: CarId;
  look: CarLook;
  /** Light, beams and confetti. */
  metal: string;
  light: string;
  /** Two more confetti colours. */
  extra: readonly [string, string];
  legend: boolean;
  low: boolean;
  calm: boolean;
}

/** What just happened, for the sounds and the texts. */
export type RevealBeat = 'lamp' | 'lights' | 'text';

const smooth = (a: number, b: number, t: number): number => {
  const k = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();

export class RevealScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 80);
  onBeat: (b: RevealBeat) => void = () => {};
  private t = 0;
  private lit = 0;
  private lightsOn = false;
  private textOn = false;
  private readonly o: RevealInfo;
  private readonly car: CarVisual;
  private readonly table: THREE.Group;
  private readonly own: Array<{ dispose(): void }> = [];
  private readonly key: THREE.DirectionalLight;
  private readonly fill: THREE.HemisphereLight;
  private readonly rims: THREE.DirectionalLight[] = [];
  private readonly beams: THREE.Mesh[] = [];
  private readonly beamMat: THREE.MeshBasicMaterial;
  private readonly burst: THREE.Mesh;
  private readonly burstMat: THREE.MeshBasicMaterial;
  private readonly bits: THREE.InstancedMesh;
  private readonly bit: number[] = [];
  private readonly glowing: Array<{ m: THREE.MeshStandardMaterial; k: number }> = [];
  private readonly lightAt: number;
  private aspect = 0;

  constructor(o: RevealInfo) {
    this.o = o;
    const keep = <T extends { dispose(): void }>(x: T): T => {
      this.own.push(x);
      return x;
    };
    this.lightAt = o.legend ? R.legendLightS : R.lightS;
    this.scene.background = new THREE.Color(0x0b0714);
    this.scene.fog = new THREE.Fog(0x0b0714, 11, 26);
    const metal = new THREE.Color(o.metal);

    // Floor, turntable with a ring of the metal
    const floor = new THREE.Mesh(keep(new THREE.CircleGeometry(24, 48).rotateX(-Math.PI / 2)), keep(new THREE.MeshStandardMaterial({ color: 0x1a1226, roughness: 0.55, metalness: 0.3 })));
    floor.receiveShadow = true;
    this.scene.add(floor);
    this.table = new THREE.Group();
    const disc = new THREE.Mesh(keep(new THREE.CylinderGeometry(3.05, 3.2, 0.16, 10)), keep(new THREE.MeshStandardMaterial({ color: 0x241a38, roughness: 0.5, metalness: 0.3, flatShading: true })));
    disc.position.y = 0.08;
    disc.receiveShadow = true;
    const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(3.12, 0.035, 6, 10)), keep(new THREE.MeshBasicMaterial({ color: metal })));
    ring.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    ring.position.y = 0.16;
    this.table.add(disc, ring);
    this.scene.add(this.table);
    // Tall panels round the hall, so the light has something to fall on
    const wall = keep(new THREE.MeshStandardMaterial({ color: 0x2b1f44, roughness: 0.8, flatShading: true }));
    const pg = keep(new THREE.BoxGeometry(2.5, 7, 0.4));
    const walls = new THREE.InstancedMesh(pg, wall, 26);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      _q.setFromEuler(_e.set(0, -a + Math.PI / 2 + (i % 2 ? 0.16 : -0.16), 0));
      walls.setMatrixAt(i, _m.compose(_v.set(Math.cos(a) * 11.4, 3.2, Math.sin(a) * 11.4), _q, _s.set(1, i % 2 ? 1 : 1.18, 1)));
    }
    this.scene.add(walls);
    this.own.push(walls);

    // The car
    this.car = new CarVisual(o.carId, o.look);
    const w = getCarDef(o.carId).wheels[0];
    this.car.root.position.y = 0.16 - (w ? w.pos.y - w.restLength - w.radius : -0.6);
    this.table.add(this.car.root);
    if (o.legend) {
      // Its own lamps are dark until their turn comes
      const seen = new Set<THREE.Material>();
      this.car.root.traverse((n) => {
        if (!(n instanceof THREE.Mesh)) return;
        for (const m of Array.isArray(n.material) ? n.material : [n.material]) {
          if (seen.has(m) || !(m instanceof THREE.MeshStandardMaterial) || m.emissive.getHex() === 0) continue;
          seen.add(m);
          this.glowing.push({ m, k: m.emissiveIntensity });
          m.emissiveIntensity = 0;
        }
      });
      this.car.setFrontLit(0);
    }

    // Light
    this.fill = new THREE.HemisphereLight(0xffe6cc, 0x3a2458, 0);
    this.key = new THREE.DirectionalLight(0xffe2bc, 0);
    this.key.position.set(5, 7, 4);
    this.key.castShadow = !o.low;
    this.key.shadow.mapSize.set(1024, 1024);
    this.key.shadow.normalBias = 0.03;
    Object.assign(this.key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 });
    this.scene.add(this.fill, this.key);
    for (const [x, z] of [[-6, -5], [5, -6]] as const) {
      const r = new THREE.DirectionalLight(metal, 0);
      r.position.set(x, 3.2, z);
      this.rims.push(r);
      this.scene.add(r);
    }
    this.beamMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(o.light).lerp(metal, 0.5), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    if (!o.low) {
      const g = keep(new THREE.ConeGeometry(1.25, 9, 20, 1, true).translate(0, -4.5, 0));
      for (let i = 0; i < 4; i++) {
        const b = new THREE.Mesh(g, this.beamMat);
        b.position.set((i - 1.5) * 3.1, 8.2, -2.6);
        this.beams.push(b);
        this.scene.add(b);
      }
    }
    // A sunburst behind the car
    const at: number[] = [];
    const n = 18;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const len = i % 2 ? 6.4 : 8;
      at.push(0, 0, 0, Math.cos(a - 0.1) * len, Math.sin(a - 0.1) * len, 0, Math.cos(a + 0.1) * len, Math.sin(a + 0.1) * len, 0);
    }
    const bg = keep(new THREE.BufferGeometry());
    bg.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    bg.setAttribute('color', new THREE.Float32BufferAttribute(at.flatMap((_x, i) => (i % 3 ? [] : i % 9 === 0 ? [metal.r * 0.55, metal.g * 0.55, metal.b * 0.55] : [0, 0, 0])), 3));
    this.burstMat = keep(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.burst = new THREE.Mesh(bg, this.burstMat);
    this.scene.add(this.burst);

    // Confetti, thrown when the light comes on
    const rng = new Rng(41);
    const K = o.low ? 80 : o.legend ? 320 : 200;
    this.bits = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(0.085, 0.05)), keep(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false })), K);
    this.bits.frustumCulled = false;
    this.bits.visible = false;
    const cols = [o.metal, o.light, o.extra[0], o.metal, o.extra[1]].map((c) => new THREE.Color(c));
    for (let i = 0; i < K; i++) {
      this.bits.setColorAt(i, cols[i % cols.length] ?? metal);
      const a = rng.range(0, Math.PI * 2);
      this.bit.push(Math.cos(a) * rng.range(0.6, 3.4), rng.range(3.6, 7.2), Math.sin(a) * rng.range(0.6, 3.4), rng.range(0, 6), rng.range(1.5, 4.5));
    }
    this.scene.add(this.bits);
    this.own.push(this.bits);
  }

  /** Straight to the end of the sequence. */
  hurry(): void {
    this.t = Math.max(this.t, this.lightAt - 0.01);
  }

  get done(): boolean {
    return this.textOn;
  }

  update(dt: number, aspect: number): void {
    this.t += dt;
    const { o, t } = this;
    const on = t - this.lightAt;
    if (o.legend) {
      // Headlights: in pairs, then the row of spot lamps
      const n = this.car.frontLamps;
      const lit = on >= 0 ? n : Math.max(0, Math.min(n, Math.floor((t - R.lampsFromS) / R.lampEveryS) + 1));
      if (lit !== this.lit) {
        if (lit < n || on < 0) this.onBeat('lamp');
        this.lit = lit;
        this.car.setFrontLit(lit, on < 0 ? 2.4 : 1.2);
      }
      const k = Math.max(lit / Math.max(1, n), smooth(0, 0.3, on));
      for (const g of this.glowing) g.m.emissiveIntensity = g.k * k;
    }
    if (on >= 0 && !this.lightsOn) {
      this.lightsOn = true;
      this.onBeat('lights');
    }
    if (on >= R.textAfterS && !this.textOn) {
      this.textOn = true;
      this.onBeat('text');
    }
    const full = smooth(0, 0.18, on);
    const flash = o.calm || on < 0 ? 0 : Math.exp(-on * 5) * 1.5;
    this.fill.intensity = 0.05 + 1.15 * full;
    this.key.intensity = 2.35 * full + flash * 2;
    const outline = smooth(0.1, 1.1, t);
    for (const r of this.rims) r.intensity = outline * (o.legend && on < 0 ? 0.26 : 1.5);
    this.beamMat.opacity = 0.085 * full;
    this.burstMat.opacity = full * 0.62;
    const move = o.calm ? 0.35 : 1;
    this.beams.forEach((b, i) => b.rotation.set(-0.25 + 0.1 * Math.sin(t * 0.8 * move + i), 0, (i - 1.5) * 0.16 + 0.22 * Math.sin(t * 0.7 * move + i * 1.7)));
    // The nose looks at you while the lamps come on, then the table turns
    const base = o.legend ? 0.28 : 0.62;
    this.table.rotation.y = -base - (on > 0 ? (on * R.spin + 0.5 * smooth(0, 1.4, on)) * move : 0);
    const a = o.legend ? smooth(0, this.lightAt, t) : 1;
    const back = o.legend ? 1 - smooth(0, 1.2, on) : 0;
    const wide = Math.max(1, 1.45 / aspect);
    const cam = this.camera;
    cam.position.set((8.4 - 2.6 * back + 0.5 * (1 - a)) * wide, 2.0 - 0.95 * back, (1.1 * back + 0.4) * wide);
    cam.lookAt(0, 0.92 - 0.12 * back, 0);
    this.burst.position.set(-3.2, 1.7, 0);
    this.burst.rotation.set(0, Math.PI / 2, t * 0.1 * move);
    if (on >= 0) this.confetti(dt, on);
    if (Math.abs(this.aspect - aspect) > 1e-3) {
      this.aspect = aspect;
      cam.aspect = aspect;
      cam.updateProjectionMatrix();
    }
  }

  private confetti(dt: number, on: number): void {
    this.bits.visible = true;
    const b = this.bit;
    for (let i = 0; i < b.length / 5; i++) {
      const o = i * 5;
      const ph = b[o + 3] ?? 0;
      const w = b[o + 4] ?? 2;
      let y = (b[o + 1] ?? 0) - dt * (0.7 + (i % 5) * 0.16) * (this.o.calm ? 0.5 : 1);
      if (y < 0.02) y = this.o.legend || on < 6 ? 5.5 + (i % 9) * 0.3 : 0.02;
      b[o + 1] = y;
      const flat = y <= 0.021;
      _q.setFromEuler(flat ? _e.set(Math.PI / 2, 0, ph) : _e.set(on * w + ph, on * w * 0.6, ph));
      this.bits.setMatrixAt(i, _m.compose(_v.set((b[o] ?? 0) + Math.sin(on * 1.2 + ph) * 0.2, y, b[o + 2] ?? 0), _q, _s.setScalar(1)));
    }
    this.bits.instanceMatrix.needsUpdate = true;
  }

  render(r: THREE.WebGLRenderer): void {
    const e = r.toneMappingExposure;
    r.toneMappingExposure = 1.05;
    r.render(this.scene, this.camera);
    r.toneMappingExposure = e;
  }

  dispose(): void {
    for (const g of this.glowing) g.m.emissiveIntensity = g.k;
    this.key.shadow.map?.dispose();
    this.car.dispose();
    for (const x of this.own) x.dispose();
  }
}
