// One drive on one track: player vehicle + damage + visuals + game-feel FX. Grows in later
// phases (checkpoints, ghosts, AI, contracts, tutorial).
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { InputState, CarSetup, Biome } from '../types';
import type { PhysicsWorld } from '../core/physics';
import { Vehicle, type Pose } from '../car/vehicle';
import { CarVisual } from '../car/carVisual';
import { CarDamage, type DamageSystem } from '../car/damage';
import { DamageVisual } from '../car/damageVisual';
import type { CameraRig } from '../camera/cameras';
import { DustFx } from '../fx/dust';
import { Skidmarks } from '../fx/skidmarks';
import { TimeFx } from '../fx/timeFx';
import { SmokeFx } from '../fx/smoke';
import { CarSound, type AudioEngine } from '../fx/audio';
import type { RenderContext } from '../render/renderer';
import { HoodOverlay } from '../ui/hoodOverlay';
import { forceBucket, track } from './analytics';
import type { Settings } from './settings';

const DMG = CONFIG.damage;

export interface Track {
  stageId: string;
  spawn: Pose;
  biome: Biome;
  dispose(): void;
}

export interface SessionDeps {
  rc: RenderContext;
  pw: PhysicsWorld;
  rig: CameraRig;
  audio: AudioEngine;
  settings: Settings;
  /** One per physics world; the loop calls its drain() after world.step. */
  damage: DamageSystem;
  /** Parent element for HTML overlays. */
  uiRoot: HTMLElement;
}

export class RaceSession {
  readonly vehicle: Vehicle;
  readonly visual: CarVisual;
  readonly damage: CarDamage;
  readonly damageVisual: DamageVisual;
  readonly track: Track;
  readonly timeFx = new TimeFx();
  private readonly deps: SessionDeps;
  private readonly dust: DustFx;
  private readonly smoke: SmokeFx;
  private readonly skid: Skidmarks;
  private readonly hoodOverlay: HoodOverlay;
  private lastCrashTick = Number.NEGATIVE_INFINITY;
  private carSound: CarSound | null = null;
  private readonly camTarget: { object: THREE.Object3D; eye: THREE.Object3D; speed: number };
  /** Ticks since (re)start: the race timer counts these, never wall-clock. */
  ticks = 0;

  constructor(deps: SessionDeps, track: Track, setup: CarSetup) {
    this.deps = deps;
    this.track = track;
    const { rc, pw } = deps;
    this.vehicle = new Vehicle({ world: pw.world, surfaces: pw.surfaces, setup, spawn: track.spawn });
    this.visual = new CarVisual(setup.carId, setup.look);
    rc.scene.add(this.visual.root);
    this.damage = new CarDamage(pw.world, this.vehicle, deps.damage.debris);
    deps.damage.add(this.damage);
    this.damageVisual = new DamageVisual(rc.scene, this.visual, this.damage);
    const density = CONFIG.quality[deps.settings.quality].treeDensity;
    this.dust = new DustFx(rc.scene, density);
    this.dust.biome = track.biome;
    this.smoke = new SmokeFx(rc.scene, density);
    this.hoodOverlay = new HoodOverlay(deps.uiRoot);
    this.skid = new Skidmarks(rc.scene);
    this.camTarget = { object: this.visual.root, eye: this.visual.node('seat_eye'), speed: 0 };
    deps.rig.setWorld(pw.world);
    deps.rig.mode = deps.settings.camera;
    deps.rig.snap();
    this.applySettings(deps.settings);
    rc.setBiome(track.biome);
  }

  applySettings(s: Settings): void {
    this.deps.rig.reduceMotion = s.reduceMotion;
    this.timeFx.reduceMotion = s.reduceMotion;
  }

  private ensureSound(): void {
    if (!this.carSound && this.deps.audio.ready) {
      this.carSound = new CarSound(this.deps.audio, this.vehicle.def.id, this.vehicle.setup.upgrades.engine);
    }
  }

  savePrev(): void {
    this.vehicle.savePrev();
    this.damage.savePrev();
  }

  fixedUpdate(input: InputState, step: number): void {
    const v = this.vehicle;
    if (input.resetPressed) {
      this.restart();
      return;
    }
    if (input.cameraPressed) this.deps.rig.cycleMode();
    v.fixedUpdate(input, step);
    this.damage.fixedUpdate();
    const ev = v.events;
    if (ev.autoRight) {
      v.respawn(this.track.spawn); // damage is kept; hanging panels follow the car
      this.damage.snapHanging();
      this.deps.rig.snap();
    }
    if (ev.landingImpact > 0) {
      const fx = CONFIG.cameraFx;
      this.deps.rig.addTrauma(Math.min(fx.landingTraumaMax, ev.landingImpact / fx.landingTraumaDiv));
      this.deps.audio.landing(ev.landingImpact);
    }
    if (ev.shifted) this.carSound?.onShift();
    this.timeFx.onAirTime(v.airTime);
    this.ticks++;
  }

  /** After world.step and the damage drain. */
  postPhysics(): void {
    this.vehicle.captureCurrent();
    this.damage.captureCurrent();
    this.onDamageEvents();
    this.skid.update(this.vehicle);
  }

  private onDamageEvents(): void {
    const e = this.damage.events;
    const f = e.maxForce;
    if (f > 0) {
      const { audio, rig } = this.deps;
      if (f > CONFIG.audio.crash.minN) audio.crash(f);
      this.timeFx.hitStop(f);
      if (f > DMG.damageThresholdN && this.ticks - this.lastCrashTick >= DMG.crashCooldownTicks) {
        this.lastCrashTick = this.ticks;
        rig.addTrauma(Math.min(DMG.crashTraumaMax, f / DMG.crashTraumaDiv));
        track('crash', { stageId: this.track.stageId, part: e.maxPart ?? 'engine', force: forceBucket(f) });
      }
    }
    if (e.detached !== 0) {
      // Each part detaches once per life, so this is "once per part".
      for (const p of this.damage.list) if (e.detached & p.bit) this.deps.audio.clatter();
    }
  }

  /** Returns the timeScale the loop should use next. */
  render(dt: number, alpha: number): number {
    const scale = this.timeFx.update(dt);
    const v = this.vehicle;
    this.visual.updateFromVehicle(v, alpha);
    this.damageVisual.update(alpha);
    this.dust.update(dt * scale, v);
    this.smoke.update(dt * scale, this.damage, this.visual.root, v.vel);
    const hoodLoose = this.deps.rig.mode === 'incar' && this.damage.parts.hood.state === 'hanging';
    this.hoodOverlay.update(hoodLoose, hoodLoose ? this.damageVisual.hoodOpen() : 0, v.setup.look.primary);
    this.camTarget.speed = Math.abs(v.speed);
    this.deps.rig.update(dt, this.camTarget);
    const p = this.visual.root.position;
    this.deps.rc.followShadow(p.x, p.y, p.z);
    this.ensureSound();
    this.carSound?.update(v, true);
    return scale;
  }

  /** Restart: reset bodies, ticks, FX. No asset reload, no rebuild (< 1 s). */
  restart(): void {
    this.vehicle.reset(this.track.spawn);
    this.damage.reset();
    this.damageVisual.reset();
    this.skid.clear();
    this.dust.clear();
    this.smoke.clear();
    this.timeFx.reset();
    this.ticks = 0;
    this.lastCrashTick = Number.NEGATIVE_INFINITY;
    this.deps.rig.snap();
  }

  get skidQuads(): number {
    return this.skid.quadCount;
  }

  dispose(): void {
    this.carSound?.dispose();
    this.deps.damage.remove(this.damage);
    this.damageVisual.dispose();
    this.damage.dispose();
    this.hoodOverlay.dispose();
    this.dust.dispose();
    this.smoke.dispose();
    this.skid.dispose();
    this.visual.dispose();
    this.vehicle.dispose();
  }
}
