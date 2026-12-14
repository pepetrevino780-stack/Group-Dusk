// One drive on one track: player vehicle + visuals + game-feel FX. Grows in later phases
// (damage, checkpoints, ghosts, AI, contracts, tutorial).
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { InputState, CarSetup, Biome } from '../types';
import type { PhysicsWorld } from '../core/physics';
import { Vehicle, type Pose } from '../car/vehicle';
import { CarVisual } from '../car/carVisual';
import type { CameraRig } from '../camera/cameras';
import { DustFx } from '../fx/dust';
import { Skidmarks } from '../fx/skidmarks';
import { TimeFx } from '../fx/timeFx';
import { CarSound, type AudioEngine } from '../fx/audio';
import type { RenderContext } from '../render/renderer';
import type { Settings } from './settings';

export interface Track {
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
}

export class RaceSession {
  readonly vehicle: Vehicle;
  readonly visual: CarVisual;
  readonly track: Track;
  readonly timeFx = new TimeFx();
  private readonly deps: SessionDeps;
  private readonly dust: DustFx;
  private readonly skid: Skidmarks;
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
    const density = CONFIG.quality[deps.settings.quality].treeDensity;
    this.dust = new DustFx(rc.scene, density);
    this.dust.biome = track.biome;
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
  }

  fixedUpdate(input: InputState, step: number): void {
    const v = this.vehicle;
    if (input.resetPressed) {
      this.restart();
      return;
    }
    if (input.cameraPressed) this.deps.rig.cycleMode();
    v.fixedUpdate(input, step);
    const ev = v.events;
    if (ev.autoRight) {
      v.respawn(this.track.spawn);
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

  postPhysics(): void {
    this.vehicle.captureCurrent();
    this.skid.update(this.vehicle);
  }

  /** Returns the timeScale the loop should use next. */
  render(dt: number, alpha: number): number {
    const scale = this.timeFx.update(dt);
    const v = this.vehicle;
    this.visual.updateFromVehicle(v, alpha);
    this.dust.update(dt * scale, v);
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
    this.skid.clear();
    this.dust.clear();
    this.timeFx.reset();
    this.ticks = 0;
    this.deps.rig.snap();
  }

  get skidQuads(): number {
    return this.skid.quadCount;
  }

  dispose(): void {
    this.carSound?.dispose();
    this.dust.dispose();
    this.skid.dispose();
    this.visual.dispose();
    this.vehicle.dispose();
  }
}
