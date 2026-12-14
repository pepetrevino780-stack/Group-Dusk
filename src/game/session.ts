// One drive on one stage: player vehicle + damage + race rules (countdown, tick timer, gates,
// splits, finish) + PB ghost record/playback + HUD + tutorial + game-feel FX.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { InputState, CarSetup } from '../types';
import type { PhysicsWorld } from '../core/physics';
import { emptyInput } from '../core/input';
import type { SaveStore } from '../core/saveStore';
import { putGhost, touchGhost } from '../core/save';
import type { Platform } from '../platform/platform';
import { Vehicle } from '../car/vehicle';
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
import { Hud, type HudCar } from '../ui/hud';
import { FinishPanel, type FinishInfo } from '../ui/finishPanel';
import { TutorialOverlay } from '../ui/tutorialOverlay';
import type { StagePhysics } from '../stage/stagePhysics';
import type { StageVisual } from '../stage/stageVisual';
import type { StageParams } from '../stage/stages';
import { forceBucket, track } from './analytics';
import type { Settings } from './settings';
import { RaceState } from './race';
import { GhostRecorder, decodeGhost, encodeGhost, type Ghost } from './ghost';
import { GhostCar } from './ghostCar';
import { MEDAL_RANK, betterMedal, medalFor, ticksToMs } from './medals';
import { Tutorial, tutorialSteps } from './tutorial';

const DMG = CONFIG.damage;
const STEP = CONFIG.physics.step;

export interface LoadedStage {
  params: StageParams;
  physics: StagePhysics;
  visual: StageVisual;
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
  save: SaveStore;
  platform: Platform;
}

export interface SessionOptions {
  tutorial: boolean;
  nextLabel: string | null;
  onNext: () => void;
}

export class RaceSession {
  readonly vehicle: Vehicle;
  readonly visual: CarVisual;
  readonly damage: CarDamage;
  readonly damageVisual: DamageVisual;
  readonly stage: LoadedStage;
  readonly race: RaceState;
  readonly hud: Hud;
  readonly timeFx = new TimeFx();
  private readonly deps: SessionDeps;
  private readonly opts: SessionOptions;
  private readonly dust: DustFx;
  private readonly smoke: SmokeFx;
  private readonly skid: Skidmarks;
  private readonly hoodOverlay: HoodOverlay;
  private readonly finishPanel: FinishPanel;
  private readonly recorder = new GhostRecorder();
  private ghost: Ghost | null = null;
  private ghostCar: GhostCar | null = null;
  private tutorial: Tutorial | null = null;
  private tutorialOverlay: TutorialOverlay | null = null;
  private readonly gated: InputState = emptyInput();
  private readonly hudCar: HudCar = { x: 0, z: 0, fx: 1, fz: 0, speed: 0, gear: 1, rpmNorm: 0 };
  private lastCrashTick = Number.NEGATIVE_INFINITY;
  private carSound: CarSound | null = null;
  private readonly camTarget: { object: THREE.Object3D; eye: THREE.Object3D; speed: number };
  /** drainCollisionEvents callback (collect only; preallocated). */
  readonly onCollision: (h1: number, h2: number, started: boolean) => void;
  /** Fixed ticks since GO (keeps running after the finish so the ghost can finish too). */
  private sinceGo = 0;
  private finishShowIn = -1;
  private finishInfo: FinishInfo | null = null;
  private restarts = 0;
  private lastSteer = 0;

  constructor(deps: SessionDeps, stage: LoadedStage, setup: CarSetup, opts: SessionOptions) {
    this.deps = deps;
    this.stage = stage;
    this.opts = opts;
    const { rc, pw } = deps;
    const st = stage.physics;
    this.vehicle = new Vehicle({ world: pw.world, surfaces: pw.surfaces, setup, spawn: st.spawn });
    const chassis = this.vehicle.collider.handle;
    const cabin = this.vehicle.cabin.handle;
    this.race = new RaceState(st);
    this.onCollision = (h1, h2, started) => this.race.onCollision(h1, h2, started, chassis, cabin);
    this.visual = new CarVisual(setup.carId, setup.look);
    rc.scene.add(this.visual.root);
    this.damage = new CarDamage(pw.world, this.vehicle, deps.damage.debris);
    deps.damage.add(this.damage);
    this.damageVisual = new DamageVisual(rc.scene, this.visual, this.damage);
    const density = CONFIG.quality[deps.settings.quality].treeDensity;
    this.dust = new DustFx(rc.scene, density);
    this.dust.biome = stage.params.def.biome;
    this.smoke = new SmokeFx(rc.scene, density);
    this.hoodOverlay = new HoodOverlay(deps.uiRoot);
    this.skid = new Skidmarks(rc.scene);
    this.hud = new Hud(deps.uiRoot);
    this.hud.setStage(st.data);
    this.finishPanel = new FinishPanel(
      deps.uiRoot,
      () => this.restart(),
      () => this.opts.onNext(),
    );
    if (opts.tutorial) this.startTutorial();
    this.camTarget = { object: this.visual.root, eye: this.visual.node('seat_eye'), speed: 0 };
    deps.rig.setWorld(pw.world);
    deps.rig.mode = deps.settings.camera;
    this.applySettings(deps.settings);
    rc.setBiome(stage.params.def.biome);
    this.loadGhost();
    this.resetHud();
    this.visual.updateFromVehicle(this.vehicle, 1);
    deps.rig.snap();
    deps.platform.gameplayStart();
    track('stage_start', { stageId: this.stageId, mode: 'career', carId: setup.carId, tyre: setup.tyre });
  }

  get stageId(): string {
    return this.stage.params.def.id;
  }

  applySettings(s: Settings): void {
    this.deps.rig.reduceMotion = s.reduceMotion;
    this.timeFx.reduceMotion = s.reduceMotion;
    this.hud.units = s.units;
    this.hud.setColorBlind(s.colorBlind);
    this.finishPanel.setColorBlind(s.colorBlind);
    this.hud.setTextScale(s.textSize);
  }

  private startTutorial(): void {
    const d = this.stage.physics.data;
    const barrier = d.params.barriers[0]?.from ?? null;
    this.tutorial = new Tutorial(tutorialSteps(d.notes, d.jumps, barrier));
    this.tutorialOverlay = new TutorialOverlay(this.deps.uiRoot, () => this.skipTutorial());
  }

  private skipTutorial(): void {
    if (!this.tutorial || this.tutorial.skipped) return;
    this.tutorial.skipped = true;
    this.tutorialOverlay?.hide();
    this.tutorialOverlay?.setSkipVisible(false);
    track('tutorial_skip');
    this.deps.save.data.tutorialDone = true;
    this.deps.save.save();
  }

  get tutorialActive(): boolean {
    return this.tutorial !== null && !this.tutorial.skipped;
  }

  /** PB ghost from storage (if any) for this stage. */
  private loadGhost(): void {
    this.ghostCar?.dispose();
    this.ghostCar = null;
    this.ghost = null;
    const b64 = this.deps.save.data.ghosts[this.stageId];
    if (!b64) return;
    const g = decodeGhost(b64);
    if (!g || g.header.stageId !== this.stageId) return;
    this.ghost = g;
    this.ghostCar = new GhostCar(g);
    this.ghostCar.update(0);
    this.deps.rc.scene.add(this.ghostCar.root);
    touchGhost(this.deps.save.data, this.stageId);
  }

  private resetHud(): void {
    this.hud.setTime(0);
    this.hud.setCheckpoint(0, this.stage.physics.data.gates.length, 0, this.stage.params.def.laps);
    this.hud.setLegacyGhost(this.ghost?.legacy ?? false);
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
    const race = this.race;
    if (input.resetPressed) {
      this.restart();
      return;
    }
    if (input.cameraPressed) this.deps.rig.cycleMode();
    race.preTick();
    const cd = race.events.countdown;
    if (cd >= 0) {
      this.hud.showCountdown(cd);
      this.deps.audio.countdownBeep(cd === 0);
    }
    // Ghost sample k = state at time k / sampleHz (every recordEveryTicks race ticks).
    if (race.running && race.ticks % CONFIG.ghost.recordEveryTicks === 0) {
      const p = v.currPos;
      const q = v.currQuat;
      this.recorder.push(p.x, p.y, p.z, q.x, q.y, q.z, q.w, this.lastSteer);
    }
    const g = this.gated;
    g.steer = input.steer;
    g.throttle = input.throttle;
    g.brake = input.brake;
    g.handbrake = input.handbrake;
    g.resetPressed = false;
    g.cameraPressed = false;
    if (race.phase === 'countdown') {
      // Hold on the handbrake (brake at standstill would mean reverse).
      g.throttle = 0;
      g.brake = 0;
      g.handbrake = true;
    } else if (race.phase === 'finished') {
      const rolling = v.speed > CONFIG.race.finishStopSpeed;
      g.throttle = 0;
      g.brake = rolling ? CONFIG.race.finishBrake : 0;
      g.handbrake = !rolling;
    }
    this.lastSteer = g.steer;
    v.fixedUpdate(g, step);
    this.damage.fixedUpdate();
    const ev = v.events;
    if (ev.landingImpact > 0) {
      const fx = CONFIG.cameraFx;
      this.deps.rig.addTrauma(Math.min(fx.landingTraumaMax, ev.landingImpact / fx.landingTraumaDiv));
      this.deps.audio.landing(ev.landingImpact);
    }
    if (ev.shifted) this.carSound?.onShift();
    this.timeFx.onAirTime(v.airTime);
    if (race.phase !== 'countdown') this.sinceGo++;
  }

  /** After world.step and the damage drain. */
  postPhysics(): void {
    const v = this.vehicle;
    v.captureCurrent();
    this.damage.captureCurrent();
    this.race.postTick(v);
    const e = this.race.events;
    if (e.gate >= 0) this.onGate(e.gate);
    if (e.finished) this.onFinish();
    if (e.respawned) {
      this.damage.snapHanging();
      this.deps.rig.snap();
      this.hud.showRespawn();
    }
    this.onDamageEvents();
    this.skid.update(v);
    this.updateTutorial();
  }

  private onGate(gate: number): void {
    const race = this.race;
    const total = this.stage.physics.data.gates.length;
    this.hud.setCheckpoint(gate + 1, total, race.tracker.lap, this.stage.params.def.laps);
    const ms = race.timeMs;
    const pb = this.ghost && !this.ghost.legacy ? this.ghost.header.splitsMs[gate] : undefined;
    if (pb !== undefined) {
      this.hud.showSplit(ms - pb);
      this.deps.audio.checkpoint(ms <= pb);
    } else {
      this.deps.audio.checkpoint(null);
    }
  }

  private updateTutorial(): void {
    const t = this.tutorial;
    if (!t || t.skipped) return;
    const v = this.vehicle;
    t.update({
      s: this.race.progress.s,
      speed: v.speed,
      steer: this.gated.steer,
      handbrake: this.gated.handbrake,
      airborne: v.airTime > CONFIG.tutorial.airborneS,
      landed: v.events.airTimeOnLand > 0,
      dt: STEP,
    });
    if (t.started) {
      track('tutorial_step', { step: t.started.id, secondsSinceStart: Math.round(this.race.timeMs / 1000) });
      if (t.started.text) this.tutorialOverlay?.show(t.started.text);
      if (t.started.id === 3) this.hud.pulseNote();
    }
    if (t.completed && t.completed.text) this.tutorialOverlay?.hide();
    if (t.weakenHood) this.damage.setPartHealth('hood', Math.min(this.damage.parts.hood.health, CONFIG.tutorial.weakHoodHealth));
  }

  private onFinish(): void {
    const { save, platform, audio } = this.deps;
    const id = this.stageId;
    const def = this.stage.params.def;
    const timeMs = this.race.timeMs;
    const splitsMs = this.race.tracker.splitTicks.map(ticksToMs);
    const medal = medalFor(timeMs, def.medalTimesMs);
    const data = save.data;
    const prevBest = data.bestMs[id];
    const improved = prevBest === undefined || timeMs < prevBest;
    const pbSplits = this.ghost && !this.ghost.legacy ? this.ghost.header.splitsMs : null;
    if (improved) {
      data.bestMs[id] = timeMs;
      const b64 = encodeGhost(
        {
          v: 1,
          physicsVersion: CONFIG.physics.version,
          stageId: id,
          totalMs: timeMs,
          splitsMs,
          setup: this.vehicle.setup,
          name: 'PB',
          sampleHz: CONFIG.ghost.sampleHz,
        },
        this.recorder,
      );
      putGhost(data, id, b64);
    }
    data.medals[id] = betterMedal(data.medals[id] ?? 'none', medal);
    const wasTutorial = this.tutorialActive;
    if (wasTutorial) {
      data.tutorialDone = true;
      track('tutorial_done');
      this.tutorialOverlay?.hide();
      this.tutorialOverlay?.setSkipVisible(false);
    }
    save.saveNow(); // always save on stage finish
    track('stage_finish', { stageId: id, timeMs, medal, improved, restartsBeforeFinish: this.restarts });
    audio.finishStinger(MEDAL_RANK[medal]);
    platform.gameplayStop();
    this.finishInfo = {
      stageName: this.stage.params.name,
      timeMs,
      splitsMs,
      pbSplitsMs: pbSplits,
      previousBestMs: prevBest ?? null,
      improved,
      medal,
      legacyGhost: this.ghost?.legacy ?? false,
      tip: this.stage.params.tutorial ? 'Press R / ↻ to retry instantly and beat your time' : '',
      nextLabel: this.opts.nextLabel,
    };
    this.finishShowIn = CONFIG.race.finishCoastS;
    this.restarts = 0;
  }

  private onDamageEvents(): void {
    const e = this.damage.events;
    const f = e.maxForce;
    if (f > 0) {
      const { audio, rig } = this.deps;
      if (f > CONFIG.audio.crash.minN) audio.crash(f);
      this.timeFx.hitStop(f);
      if (f > DMG.damageThresholdN && this.sinceGo - this.lastCrashTick >= DMG.crashCooldownTicks) {
        this.lastCrashTick = this.sinceGo;
        rig.addTrauma(Math.min(DMG.crashTraumaMax, f / DMG.crashTraumaDiv));
        track('crash', { stageId: this.stageId, part: e.maxPart ?? 'engine', force: forceBucket(f) });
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
    if (this.ghostCar) this.ghostCar.update(this.race.phase === 'countdown' ? 0 : (this.sinceGo + alpha) * STEP * 1000);
    // HUD
    const q = v.currQuat;
    const hc = this.hudCar;
    hc.x = p.x;
    hc.z = p.z;
    const fx = 1 - 2 * (q.y * q.y + q.z * q.z);
    const fz = 2 * (q.x * q.z - q.w * q.y);
    const fl = Math.hypot(fx, fz) || 1;
    hc.fx = fx / fl;
    hc.fz = fz / fl;
    hc.speed = v.speed;
    hc.gear = v.gear;
    hc.rpmNorm = v.rpmNorm;
    this.hud.setTime(this.race.timeMs);
    this.hud.update(dt, hc, this.race.progress.s);
    if (this.finishShowIn >= 0) {
      this.finishShowIn -= dt;
      if (this.finishShowIn < 0 && this.finishInfo) this.finishPanel.show(this.finishInfo);
    }
    return scale;
  }

  /** Restart: reset bodies, ticks, FX. No asset reload, no rebuild (< 1 s). */
  restart(): void {
    if (!this.race.tracker.finished && this.race.phase !== 'countdown') {
      this.restarts++;
      track('stage_restart', { stageId: this.stageId, atPercent: Math.round((100 * this.race.progress.s) / this.stage.physics.data.lengthM) });
    }
    this.vehicle.reset(this.stage.physics.spawn);
    this.damage.reset();
    this.damageVisual.reset();
    this.skid.clear();
    this.dust.clear();
    this.smoke.clear();
    this.timeFx.reset();
    this.race.reset();
    this.recorder.reset();
    this.sinceGo = 0;
    this.finishShowIn = -1;
    this.finishInfo = null;
    this.finishPanel.hide();
    this.lastCrashTick = Number.NEGATIVE_INFINITY;
    if (this.tutorial && !this.tutorial.skipped && !this.deps.save.data.tutorialDone) {
      this.tutorial.reset();
    } else if (this.tutorial) {
      this.tutorialOverlay?.dispose();
      this.tutorialOverlay = null;
      this.tutorial = null;
    }
    // A new PB may have been saved: race against it.
    const best = this.deps.save.data.bestMs[this.stageId];
    if (this.deps.save.data.ghosts[this.stageId] && this.ghost?.header.totalMs !== best) this.loadGhost();
    this.resetHud();
    this.visual.updateFromVehicle(this.vehicle, 1);
    this.deps.rig.snap();
    this.deps.platform.gameplayStart();
  }

  get skidQuads(): number {
    return this.skid.quadCount;
  }

  dispose(): void {
    this.deps.platform.gameplayStop();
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
    this.ghostCar?.dispose();
    this.hud.dispose();
    this.finishPanel.dispose();
    this.tutorialOverlay?.dispose();
  }
}
