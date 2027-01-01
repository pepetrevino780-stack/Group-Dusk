// Car visual: model + per-instance materials (never shared/mutated across cars), wheel updates,
// interpolation from the Vehicle's prev/curr state.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from '../config';
import { BodyMotion, type MotionInput } from './bodyMotion';
import { Dents } from './dents';
import { LampGlow } from './lampGlow';
import type { CarId, CarLook } from '../types';
import { getCarDef, wheelRoom, type WheelRoom } from './carDefs';
import { buildCarModel, buildRim, carHasCoat, mergeStaticCar, placeRim, type BuiltCar, type CarNodeName } from './carModel';
import { CarDecor } from './carDecor';
import type { Vehicle } from './vehicle';

/** finish -> metalness / roughness (section 13.9). */
export const FINISH: Record<CarLook['finish'], { metalness: number; roughness: number }> = {
  gloss: { metalness: 0.1, roughness: 0.42 },
  matte: { metalness: 0, roughness: 0.9 },
  metallic: { metalness: 0.8, roughness: 0.35 },
  pearl: { metalness: 0.5, roughness: 0.2 },
  chrome: { metalness: 1, roughness: 0.05 },
  flip: { metalness: 0.55, roughness: 0.24 },
};

const M = CONFIG.carModel;
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();

const TINT_COLORS = [0x5a5070, 0x2a2140, 0x15101f, 0x07050c] as const;

export class CarVisual {
  readonly carId: CarId;
  readonly root: THREE.Group;
  readonly built: BuiltCar;
  private readonly wheelNodes: THREE.Object3D[];
  private readonly wheelBaseY: number[];
  private readonly wheelRadius: number[];
  private readonly extraGeometries: THREE.BufferGeometry[] = [];
  private readonly decor: CarDecor;
  private look: CarLook;
  private readonly glow: LampGlow;
  /** Body and glasshouse, standing at the origin (low quality only). */
  private hull: [THREE.Box3, THREE.Box3] | null = null;
  private shade: THREE.Mesh<THREE.BufferGeometry, THREE.Material> | null = null;
  readonly motion: BodyMotion;
  private dentField: Dents | null = null;
  private readonly room: WheelRoom;
  private readonly motionIn: MotionInput = { fwd: 0, up: 0, right: 0, yawRate: 0, wheelX: 1.3, contact: [], surface: [], offroad: [] };
  /** Kinematic poses: distance rolled so far, for the wheel spin. */
  private rolled = 0;
  private level = 0;
  private small: [THREE.Object3D[], THREE.Object3D[]] | null = null;

  /** merged: rivals (panels never come off), see mergeStaticCar. */
  constructor(carId: CarId, look: CarLook, merged = false) {
    this.carId = carId;
    this.look = look;
    this.built = buildCarModel(carId, look.rimId, look.rimScale, look.kit);
    this.root = this.built.root;
    const n = this.built.nodes;
    this.wheelNodes = [n.wheel_FL, n.wheel_FR, n.wheel_RL, n.wheel_RR];
    this.room = wheelRoom(carId);
    const def = getCarDef(carId);
    this.wheelBaseY = def.wheels.map((w) => w.pos.y);
    this.wheelRadius = def.wheels.map((w) => w.radius);
    if (merged || !carHasCoat()) this.hull = [new THREE.Box3().setFromObject(n.body), new THREE.Box3().setFromObject(n.glass)]; // before the parts are merged
    if (merged) mergeStaticCar(this.built);
    this.decor = new CarDecor(carId, n);
    this.glow = new LampGlow(this.built.lamps);
    this.built.sprung.add(this.glow.points);
    this.motionIn.wheelX = def.cfg.wheelX;
    this.motion = new BodyMotion(def.cfg.lean, def.cfg.spring);
    this.applyLook(look);
    if (merged && !carHasCoat()) this.plainShadow();
  }

  /** Low quality: a few boxes cast the shadow instead of the whole car (20,000 triangles less for each car in the
   *  race). On a shadow map that coarse nobody sees the difference. */
  plainShadow(): void {
    if (this.shade || !this.hull) return;
    const [body, glass] = this.hull;
    const parts: THREE.BufferGeometry[] = [];
    const add = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, taper = 1): void => {
      const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * taper, p.getY(i), p.getZ(i) * (0.5 + taper / 2));
      parts.push(g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
    };
    add(body.min.x, body.max.x, body.min.y, glass.min.y + 0.03, body.min.z, body.max.z);
    add(glass.min.x, glass.max.x, glass.min.y, glass.max.y, glass.min.z, glass.max.z, 0.72);
    getCarDef(this.carId).wheels.forEach((w) => add(w.pos.x - w.radius * 0.8, w.pos.x + w.radius * 0.8, body.min.y - 0.2, body.min.y + 0.1, w.pos.z - 0.11, w.pos.z + 0.11));
    const geo = mergeGeometries(parts);
    this.extraGeometries.push(geo);
    for (const g of parts) g.dispose();
    this.root.traverse((o) => (o.castShadow = false));
    this.shade = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    this.shade.castShadow = true;
    this.built.sprung.add(this.shade);
  }

  /** Far away (m) nobody sees brakes behind the rims, and later no stickers: fewer things to draw. */
  detail(distance: number): void {
    const F = CONFIG.carModel.farM;
    const level = distance > F[1] ? 2 : distance > F[0] ? 1 : 0;
    if (level === this.level) return;
    this.level = level;
    this.small ??= (() => {
      const s: [THREE.Object3D[], THREE.Object3D[]] = [[], []];
      this.root.traverse((o) => {
        if (o.name === 'disc' || o.name === 'caliper') s[0].push(o);
        else if (o.name === 'decor') s[1].push(o);
      });
      return s;
    })();
    for (const o of this.small[0]) o.visible = level < 1;
    for (const o of this.small[1]) o.visible = level < 2;
  }

  node(name: CarNodeName): THREE.Object3D {
    return this.built.nodes[name];
  }

  /** Paint zones are separate per-instance materials (section 13.9). Cosmetic only. */
  applyLook(look: CarLook): void {
    const mats = this.built.materials;
    mats.body.color.set(look.primary);
    mats.secondary.color.set(look.secondary);
    const f = FINISH[look.finish];
    for (const m of [mats.body, mats.secondary]) {
      m.metalness = f.metalness;
      m.roughness = f.roughness;
      m.clearcoat = look.finish === 'matte' || !carHasCoat() ? 0 : M.clearcoat;
      // Colour that turns with the light (thin film)
      const flip = look.finish === 'flip' ? 0.7 : 0;
      if (m.iridescence !== flip) m.needsUpdate = true;
      m.iridescence = flip;
      m.iridescenceIOR = 1.75;
      Object.assign(m, { iridescenceThicknessMinimum: 260, iridescenceThicknessMaximum: 420 }); // (new names, not in the types yet)
    }
    mats.rim.color.set(look.rimColor);
    mats.glass.color.setHex(TINT_COLORS[look.tint] ?? TINT_COLORS[1]);
    mats.glass.opacity = M.glassOpacity[look.tint] ?? M.glassOpacity[1];
    if (look.rimId !== this.look.rimId || look.rimScale !== this.look.rimScale) this.swapRims(look.rimId, look.rimScale);
    this.decor.draw(look);
    this.look = look;
  }

  private swapRims(rimId: string, scale: number): void {
    const def = getCarDef(this.carId);
    this.wheelNodes.forEach((node, i) => {
      const old = node.getObjectByName('rim');
      if (old) {
        node.remove(old);
        old.traverse((o) => {
          if (o instanceof THREE.Mesh) o.geometry.dispose();
        });
      }
      const w = def.wheels[i];
      if (!w) return;
      const rim = placeRim(buildRim(rimId, this.built.materials.rim, w.radius, scale * this.room.rim), Math.sign(w.pos.z) || 1, this.room.w);
      rim.traverse((o) => {
        if (o instanceof THREE.Mesh) this.extraGeometries.push(o.geometry);
      });
      node.add(rim);
    });
  }

  /** Dents, made on the first crash (keeps a clean copy of the bodywork). */
  get dents(): Dents {
    this.dentField ??= new Dents(this.built.sprung, getCarDef(this.carId).cfg.dims);
    return this.dentField;
  }

  /** Undented again (no-op for a clean car). */
  repair(): void {
    this.dentField?.reset();
  }

  /** The in-car camera sits where the driver's head is. */
  setInterior(on: boolean): void {
    const i = this.built.sprung.getObjectByName('interior');
    if (i) i.visible = on;
  }

  /** Nothing on the car shines by itself (its outline in the garage). */
  setDark(on: boolean): void {
    this.glow.points.visible = !on;
    const seen = new Set<THREE.Material>();
    this.root.traverse((n) => {
      if (!(n instanceof THREE.Mesh)) return;
      for (const m of (Array.isArray(n.material) ? n.material : [n.material]) as THREE.Material[]) {
        if (seen.has(m) || !(m instanceof THREE.MeshStandardMaterial)) continue;
        seen.add(m);
        const u = m.userData as { shine?: number };
        u.shine ??= m.emissiveIntensity;
        m.emissiveIntensity = on ? 0 : u.shine;
      }
    });
  }

  get frontLamps(): number {
    return this.built.lamps.front.length;
  }

  setFrontLit(n: number, size = 1): void {
    this.glow.setFrontLit(n, size);
  }

  /** Brake lights: brighter lamps and glow while the brakes are on. */
  setBrake(on: boolean): void {
    this.built.materials.taillight.emissiveIntensity = on ? M.brakeGlow : M.tailGlow;
    this.glow.setBrake(on);
  }

  /** Fixed tick, after the vehicle captured its state: moves the body on its springs. */
  tickMotion(v: Vehicle, dt: number): void {
    const m = this.motionIn;
    _q.copy(v.currQuat).invert();
    _v.copy(v.vel).applyQuaternion(_q);
    m.fwd = _v.x;
    m.up = _v.y;
    m.right = _v.z;
    // Yaw rate from the last two poses (+ = left).
    _v.set(1, 0, 0).applyQuaternion(v.prevQuat);
    _w.set(1, 0, 0).applyQuaternion(v.currQuat);
    m.yawRate = Math.atan2(_v.z * _w.x - _v.x * _w.z, _v.x * _w.x + _v.z * _w.z) / dt;
    m.contact = v.wheelContact;
    m.surface = v.wheelGround;
    m.offroad = v.wheelOffroad;
    this.motion.tick(m, dt);
  }

  /** Interpolate chassis + wheels between the vehicle's prev and curr physics states. */
  updateFromVehicle(v: Vehicle, alpha: number): void {
    this.root.position.lerpVectors(v.prevPos, v.currPos, alpha);
    this.root.quaternion.slerpQuaternions(v.prevQuat, v.currQuat, alpha);
    this.applyMotion(alpha);
    for (let i = 0; i < 4; i++) {
      const node = this.wheelNodes[i];
      if (!node) continue;
      const susp = (v.prevSusp[i] ?? 0) + ((v.currSusp[i] ?? 0) - (v.prevSusp[i] ?? 0)) * alpha;
      const rot = (v.prevWheelRot[i] ?? 0) + ((v.currWheelRot[i] ?? 0) - (v.prevWheelRot[i] ?? 0)) * alpha;
      const steer = (v.prevSteer[i] ?? 0) + ((v.currSteer[i] ?? 0) - (v.prevSteer[i] ?? 0)) * alpha;
      this.setHub(i, (this.wheelBaseY[i] ?? 0) - susp + this.channel(3 + i, alpha));
      // Rapier: + steering turns left (rotation about +Y); rolling forward spins about -Z.
      node.rotation.set(0, steer, -rot);
    }
  }

  private channel(k: number, alpha: number): number {
    const m = this.motion;
    return (m.prev[k] ?? 0) + ((m.curr[k] ?? 0) - (m.prev[k] ?? 0)) * alpha;
  }

  private applyMotion(alpha: number): void {
    const s = this.built.sprung;
    s.position.y = this.channel(2, alpha);
    s.rotation.set(this.channel(1, alpha), 0, this.channel(0, alpha));
  }

  /** Hub height: the wheel, its coil spring and lower arm move together. */
  private setHub(i: number, y: number): void {
    const node = this.wheelNodes[i];
    const spring = this.built.springs[i];
    const arm = this.built.arms[i];
    if (!node || !spring || !arm) return;
    const hub = Math.min(y, this.room.top);
    node.position.y = hub;
    spring.position.y = hub;
    const side = Math.sign(node.position.z) || 1;
    const sprung = this.built.sprung;
    const top = M.springTopY + sprung.position.y - sprung.rotation.x * side * (Math.abs(node.position.z) - M.springInM) + sprung.rotation.z * node.position.x;
    spring.scale.y = Math.max(0.1, top - hub);
    arm.rotation.x = -side * Math.atan2(hub - this.room.y, Math.abs(node.position.z) - M.armInZ);
  }

  /** Static pose (garage / ghosts): wheels at rest. */
  setPose(pos: THREE.Vector3, quat: THREE.Quaternion): void {
    this.root.position.copy(pos);
    this.root.quaternion.copy(quat);
  }

  /** Kinematic rival: pose plus wheels that roll with the distance moved. */
  setRollingPose(pos: THREE.Vector3, quat: THREE.Quaternion, steer: number): void {
    const d = this.root.position.distanceTo(pos);
    if (d < CONFIG.challenge.teleportM) this.rolled += d;
    this.setPose(pos, quat);
    this.motion.reset();
    this.applyMotion(1);
    for (let i = 0; i < 4; i++) this.setHub(i, this.room.y);
    this.setWheelPose(-steer * CONFIG.handling.showSteer, this.rolled);
  }

  /** Parked with the engine running: the body on its springs (m, rad) over wheels that stay put, front wheels turned. */
  setIdle(heave: number, roll: number, pitch: number, steer: number): void {
    const s = this.built.sprung;
    s.position.y = heave;
    s.rotation.set(roll, 0, pitch);
    for (let i = 0; i < 4; i++) this.setHub(i, this.room.y);
    this.setWheelPose(steer, 0);
  }

  /** Replay pose for the wheels: front steer angle (rad) and rolled distance (m). */
  setWheelPose(steer: number, rolledM: number): void {
    for (let i = 0; i < 4; i++) {
      const node = this.wheelNodes[i];
      if (!node) continue;
      node.rotation.set(0, i < 2 ? steer : 0, -rolledM / (this.wheelRadius[i] ?? 0.36));
    }
  }

  dispose(): void {
    this.decor.dispose();
    this.glow.dispose();
    for (const g of this.built.geometries) g.dispose();
    for (const g of this.extraGeometries) g.dispose();
    for (const m of Object.values(this.built.materials)) m.dispose();
    this.root.removeFromParent();
  }
}
