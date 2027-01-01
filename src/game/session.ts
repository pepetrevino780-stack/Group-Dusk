// One drive on one stage, in any mode: player vehicle + damage + race rules (countdown, tick timer,
// gates, splits, laps, finish) + PB / best-lap ghost record & playback + Challenge rivals + HUD +
// tutorial + game-feel FX. Results are reported to the app (which updates the save); the session
// itself only stores ghosts and the tutorial flag.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { InputState, CarSetup, CarId, DamagePart } from '../types';
import type { PhysicsWorld } from '../core/physics';
import { emptyInput } from '../core/input';
import type { SaveStore } from '../core/saveStore';
import { putGhost, touchGhost } from '../core/save';
import type { Platform } from '../platform/platform';
import { Vehicle, type Pose } from '../car/vehicle';
import { getCarDef } from '../car/carDefs';
import { CarVisual } from '../car/carVisual';
import { CarDamage, type DamageSystem } from '../car/damage';
import { DamageVisual } from '../car/damageVisual';
import { speedLevel, type CameraRig, type CameraTarget } from '../camera/cameras';
import { DustFx } from '../fx/dust';
import { Skidmarks } from '../fx/skidmarks';
import { CarFx } from '../fx/carFx';
import { DriftFx } from '../fx/driftFx';
import { RivalFx } from '../fx/rivalFx';
import { SlipstreamFx, type TowView } from '../fx/slipstream';
import { DriftScore, driftRating } from './driftScore';
import { Ambience } from '../fx/ambience';
import { WeatherSound } from '../fx/weatherSound';
import { WeatherFx, type LitCar } from '../render/weatherFx';
import { RaceLine, type LineSource } from '../stage/raceLine';
import { WindStreaks } from '../fx/windStreaks';
import { catchUp, defend, findTow, gaps, inTow, packMove, type PackCar, type PackMove } from './ai/pack';
import { TimeFx } from '../fx/timeFx';
import { SmokeFx } from '../fx/smoke';
import { CarSound, type AudioEngine, type NearRival } from '../fx/audio';
import { CoDriver } from '../fx/voice';
import type { RenderContext } from '../render/renderer';
import { HoodOverlay } from '../ui/hoodOverlay';
import { Hud, type HudCar } from '../ui/hud';
import { TutorialOverlay } from '../ui/tutorialOverlay';
import type { StagePhysics } from '../stage/stagePhysics';
import type { StageVisual } from '../stage/stageVisual';
import type { StageParams } from '../stage/stages';
import { skyOf } from '../stage/scenery';
import { makePose } from '../stage/stagePhysics';
import { poseAtSample, type StageData } from '../stage/stageGen';
import { forceBucket, track } from './analytics';
import type { Settings } from './settings';
import { RaceState } from './race';
import { GhostRecorder, decodeGhost, encodeGhost, type Ghost } from './ghost';
import { GhostCar } from './ghostCar';
import { MEDAL_RANK, medalFor, ticksToMs } from './medals';
import { Tutorial, tutorialSteps } from './tutorial';
import type { Opponent } from './ai/opponent';
import { bendHelp, crossing, easeHelp, forkRoom, helpedSteer, roadSteer, sideRoadUnder, slideRoom, type BendHelp, type HelpCar } from './steerHelp';
import { RIVALS, attitude, moodOf, type Encounter, type Grudges, type RivalId } from './grudge';
import { RivalHud, type Speech } from '../ui/rivalHud';
import { readS, type RoadEvent, type Scene, type Talk } from './talk';
import { EGGS } from '../stage/eggs';
import { makeRoadHit } from '../stage/roadIndex';
import { RunTracker, cleanRun, leadCoins, type RunStats, type RunTick } from './runStats';
import type { MapCar, MapView } from '../ui/minimap';
import type { Rival } from './challenge';
import type { CarDamageSnapshot } from './daily';
import type { GameMode } from './results';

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

export type GhostChoice = 'pb' | 'lap' | 'none';

export interface OpponentSpec {
  rival: Rival;
  setup: CarSetup;
  gripUse: number;
  /** Share of the tight bends he slides through. */
  drift?: number;
  tier: number;
  seed: number;
  /** Pack filler: stays in touch with the player. */
  rubber?: boolean;
  /** Ghost rival: translucent, kinematic, no contact. */
  ghost: boolean;
  /** One of the two rivals who remember you. */
  grudge?: { id: RivalId; heat: number };
  /** Chance of taking each alternative path. */
  explore?: number;
}

export interface SessionOptions {
  mode: GameMode;
  setup: CarSetup;
  tutorial: boolean;
  ghost: GhostChoice;
  /** Store a new PB / best-lap ghost when beaten (not in Challenge / Daily / test drives). */
  recordGhosts: boolean;
  opponents: readonly OpponentSpec[];
  /** Daily Rally: damage carried in from the previous stage (restored on every retry). */
  damageStart: CarDamageSnapshot | null;
  /** Seconds added to the timer when the car is auto-righted (Challenge: 5). */
  autoRightPenaltyS: number;
  /** Racing line to paint on the road (null = off). */
  raceLine: LineSource | null;
  /** The player owns nitro (rivals only use it then, too). */
  nitro: boolean;
  /** AI car class from the lazily loaded AI chunk (needed only when there are opponents). */
  opponentClass: typeof Opponent | null;
  /** The hidden find of this stage is still out there. */
  egg?: boolean;
  grudges?: Grudges;
  /** Their voices, and what there is to talk about in this race. */
  talk?: { talk: Talk; scene: Scene };
}

export interface RivalResult {
  /** One of the rivals who remember. */
  id?: RivalId;
  name: string;
  /** Car colours, for the podium. */
  primary: string;
  secondary: string;
  number: number;
  /** Metres driven so far. */
  u: number;
  carId: CarId;
  /** -1 = had not finished when the result was decided (behind the player). */
  finishMs: number;
}

export interface RaceResult {
  stageId: string;
  timeMs: number;
  splitsMs: number[];
  lapMs: number[];
  pbSplitsMs: number[] | null;
  legacyGhost: boolean;
  damage: CarDamageSnapshot;
  rivals: RivalResult[];
  /** Challenge: finished ahead of every rival. */
  won: boolean | null;
  restarts: number;
  penaltyMs: number;
  /** What happened during the run (contracts, achievements). */
  run: RunStats;
  /** What happened with the rivals who remember. */
  grudges: Encounter[];
  /** Hidden find reached. */
  egg: boolean;
}

export interface SessionHooks {
  /** Once per run, when the result is decided and the car has coasted (finish screen time). */
  onFinish(r: RaceResult): void;
  /** Pause button / Esc. */
  onPause(): void;
  /** Car wrecked (auto-righted). Return true if the app opened the crash dialog (it then calls
   *  revive() or restart()); false = the normal penalty applies. */
  onWreck(): boolean;
}

/** Grid slots, player first: 1 car = the spawn; 2 = side by side; 3 = two in front, one behind;
 *  4+ = rows of two with the player at the back (start last, fight to the front). The other slots
 *  run from the front row backwards. */
export function gridPoses(d: StageData, n: number): Pose[] {
  const C = CONFIG.challenge;
  const lift = CONFIG.stage.spawnLift;
  const out: Pose[] = [];
  const at = (i: number, frac: number): Pose => {
    const p = poseAtSample(d, i, lift, makePose());
    const k = Math.max(0, Math.min(d.count - 1, i)) * 3;
    const off = frac * (d.width[Math.max(0, Math.min(d.count - 1, i))] ?? 6);
    p.pos.x += (d.right[k] ?? 0) * off;
    p.pos.y += (d.right[k + 1] ?? 0) * off;
    p.pos.z += (d.right[k + 2] ?? 1) * off;
    return p;
  };
  if (n <= 1) {
    out.push(poseAtSample(d, d.spawnIndex, lift, makePose()));
    return out;
  }
  if (n >= 4) {
    const row = Math.round(CONFIG.field.rowM / CONFIG.stage.sampleM);
    const slot = (k: number): Pose => at(d.spawnIndex + Math.floor(k / 2) * row, k % 2 === 0 ? -C.gridSideFrac : C.gridSideFrac);
    out.push(slot(0));
    for (let k = n - 1; k >= 1; k--) out.push(slot(k));
    return out;
  }
  const front = n >= 3 ? d.spawnIndex + Math.round(C.gridBackM / CONFIG.stage.sampleM) : d.spawnIndex;
  out.push(at(front, -C.gridSideFrac), at(front, C.gridSideFrac));
  for (let k = 2; k < n; k++) out.push(at(d.spawnIndex, 0));
  return out;
}

const _still = new THREE.Vector3();
const _screen = new THREE.Vector3();
/** "How to drift" is shown at most this often per visit. */
let driftHints = 3;

export class RaceSession {
  readonly vehicle: Vehicle;
  readonly visual: CarVisual;
  readonly damage: CarDamage;
  readonly damageVisual: DamageVisual;
  readonly stage: LoadedStage;
  readonly race: RaceState;
  readonly hud: Hud;
  readonly opts: SessionOptions;
  readonly opponents: Opponent[] = [];
  /** Run statistics for contracts and achievements (reset with the run). */
  readonly runStats = new RunTracker();
  private readonly runTick: RunTick = { running: false, speedMs: 0, airTimeOnLand: 0, hitN: 0, respawned: false, autoRight: false, handbrake: false };
  readonly timeFx = new TimeFx();
  private readonly deps: SessionDeps;
  private readonly hooks: SessionHooks;
  private readonly dust: DustFx;
  private readonly smoke: SmokeFx;
  private readonly carFx: CarFx;
  private readonly driftFx: DriftFx;
  private readonly rivalFx: RivalFx;
  private readonly drift = new DriftScore();
  private readonly streaks: WindStreaks;
  private readonly slip: SlipstreamFx;
  private readonly tow = { car: -1, on: false, hint: 0 };
  private readonly towView: TowView;
  /** Leaves and motes; not in weather that brings its own. */
  private readonly ambience2: Ambience | null;
  private film = false;
  readonly weather: WeatherFx;
  private weatherSound: WeatherSound | null = null;
  private readonly litCars: LitCar[] = [];
  private readonly line: RaceLine | null = null;
  private lastDent = Number.NEGATIVE_INFINITY;
  private readonly pack: PackCar[] = [];
  private readonly packOut: PackMove = { shift: 0, cap: Infinity };
  private lastSpeed = 0;
  private lastYaw = 0;
  private shownPos = 0;
  private posHold = 0;
  private readonly passSide: number[] = [];
  private readonly skid: Skidmarks;
  private readonly hoodOverlay: HoodOverlay;
  private readonly coDriver: CoDriver;
  private readonly recorder = new GhostRecorder();
  private readonly lapRecorder = new GhostRecorder();
  private readonly bestLapRecorder = new GhostRecorder();
  private ghost: Ghost | null = null;
  private ghostB64: string | null = null;
  private ghostCar: GhostCar | null = null;
  private tutorial: Tutorial | null = null;
  private tutorialOverlay: TutorialOverlay | null = null;
  private readonly gated: InputState = emptyInput();
  private readonly hudCar: HudCar = { x: 0, z: 0, fx: 1, fz: 0, speed: 0, gear: 1, rpmNorm: 0 };
  private readonly mapCars: MapCar[] = [];
  private readonly mapView: MapView = { x: 0, z: 0, fx: 1, fz: 0, speed: 0, s: 0, u: 0, place: 1, nextGate: 0 };
  private lastCrashTick = Number.NEGATIVE_INFINITY;
  private carSound: CarSound | null = null;
  private readonly nearRival: NearRival = { carId: 'comet', distance: 99, rev: 0.4, throttle: 1, pan: 0 };
  /** Photo mode (from pause): the translucent PB ghost would cover the car, so it hides. */
  photoMode = false;
  private readonly camTarget: CameraTarget & { accel: number; yawRate: number; rough: number; boost: number; turn: number; slide: number; air: number; tow: number; kick: number };
  private readonly grid: Pose;
  /** drainCollisionEvents callback (collect only; preallocated). */
  readonly onCollision: (h1: number, h2: number, started: boolean) => void;
  /** Fixed ticks since GO (keeps running after the finish so ghosts and rivals can finish). */
  private sinceGo = 0;
  /** Player distance along the stage, unwrapped over laps (m). */
  private damageKey = '';
  private playerU = 0;
  /** Progress of the first car on the road (player or rival, no ghosts). */
  private leaderU = 0;
  private lastS = 0;
  private lapStartTicks = 0;
  private bestLapTicks = Infinity;
  private finishShowIn = -1;
  private pending: RaceResult | null = null;
  private playerFinishTick = -1;
  private reported = false;
  private restarts = 0;
  private lastSteer = 0;
  private readonly velBefore = new THREE.Vector3();
  private readonly bend: BendHelp = { hold: 0, ease: 0 };
  private readonly slideRoom = { tight: 1, pullMax: Infinity };
  private paused = false;
  private readonly rivalHud: RivalHud;
  private readonly meet: Array<{
    i: number; id: RivalId; heat: number; gave: number; took: number; knockT: number; ahead: boolean; passS: number; vx: number; vz: number; ox: number; oz: number;
    /** Right behind you for this long; when they last said so; their own trick has just begun; when they last spoke of it. */
    chaseS: number; chasedT: number; cueT: number; styleT: number; onPath: boolean;
  }> = [];
  /** Seconds since somebody last spoke; you have just hit something; the last words before the line were said. */
  private quietS = 0;
  private crashed = false;
  private endSaid = false;
  private bangT = -999;
  private eggFound = false;
  private leanT = 0;
  private slingT = 0;
  private readonly helpCar: HelpCar = { x: 0, z: 0, fx: 1, fz: 0, speed: 0 };
  private readonly helpHit = makeRoadHit();

  constructor(deps: SessionDeps, stage: LoadedStage, opts: SessionOptions, hooks: SessionHooks) {
    this.deps = deps;
    this.stage = stage;
    this.opts = opts;
    this.hooks = hooks;
    const { rc, pw } = deps;
    const st = stage.physics;
    const d = st.data;
    const setup = opts.setup;
    const real = opts.opponents.filter((o) => !o.ghost);
    const grid = gridPoses(d, real.length + 1);
    this.grid = grid[0] ?? st.spawn;
    this.vehicle = new Vehicle({ world: pw.world, surfaces: pw.surfaces, setup, spawn: this.grid, stageGripMul: stage.params.gripMul ?? 1, waterAt: st.waterAt, easy: deps.settings.handling === 'easy' });
    const chassis = this.vehicle.collider.handle;
    const cabin = this.vehicle.cabin.handle;
    this.race = new RaceState(st);
    this.onCollision = (h1, h2, started) => this.race.onCollision(h1, h2, started, chassis, cabin);
    this.visual = new CarVisual(setup.carId, setup.look);
    if (deps.settings.quality === 'low') this.visual.plainShadow();
    rc.scene.add(this.visual.root);
    rc.real?.coat(this.visual);
    this.damage = new CarDamage(pw.world, this.vehicle, deps.damage.debris);
    deps.damage.add(this.damage);
    this.damageVisual = new DamageVisual(rc.scene, this.visual, this.damage);
    const density = CONFIG.quality[deps.settings.quality].treeDensity;
    this.dust = new DustFx(rc.scene, density);
    this.dust.biome = stage.params.def.biome;
    this.smoke = new SmokeFx(rc.scene, density);
    this.carFx = new CarFx(rc.scene);
    this.driftFx = new DriftFx(rc.scene, CONFIG.quality[deps.settings.quality].treeDensity, CONFIG.driftFx.landPuff[stage.params.def.biome]);
    this.rivalFx = new RivalFx(rc.scene, CONFIG.quality[deps.settings.quality].treeDensity, CONFIG.driftFx.landPuff[stage.params.def.biome]);
    const sky = stage.params.weather ?? 'clear';
    this.ambience2 = CONFIG.weather[sky].fall ? null : new Ambience(rc.scene, stage.params.def.biome, density);
    if (opts.raceLine) this.line = new RaceLine(rc.scene, d, opts.raceLine);
    this.streaks = new WindStreaks(rc.scene, density);
    this.slip = new SlipstreamFx(rc.scene, density);
    const dark = (stage.params.night ?? 0) > 0.4 || stage.params.weather === 'night' || stage.params.weather === 'aurora';
    this.slip.setScene(dark ? 'night' : stage.params.def.biome === 'snow' ? 'snow' : 'day');
    this.towView = { lead: null, leadHalfLen: 2, me: this.visual.root, meHalfLen: getCarDef(setup.carId).cfg.dims.hx, vel: this.vehicle.vel, level: 0, hint: 0, boost: 0 };
    this.hoodOverlay = new HoodOverlay(deps.uiRoot);
    this.skid = new Skidmarks(rc.scene);
    this.hud = new Hud(deps.uiRoot);
    this.hud.setStage(d);
    this.hud.map.setSides(st.sides.map((x) => x.line));
    this.hud.onPause = () => this.hooks.onPause();
    this.hud.setCompact(deps.platform.isMobile());
    this.hud.root.classList.toggle('no-nitro', !opts.nitro);
    document.documentElement.classList.toggle('no-nitro', !opts.nitro); // hides the touch button
    this.coDriver = new CoDriver(deps.audio);
    // Rivals: real cars take grid slots 1.., ghost rivals start from the player's spawn.
    let slot = 1;
    const OpponentClass = opts.opponentClass;
    if (opts.opponents.length > 0 && !OpponentClass) throw new Error('opponents need the AI module');
    for (const o of opts.opponents) {
      if (!OpponentClass) break;
      const pose = o.ghost ? st.spawn : (grid[slot++] ?? st.spawn);
      this.opponents.push(new OpponentClass({ pw, stage: st, scene: rc.scene, rival: o.rival, setup: o.setup, gripUse: o.gripUse, ...(o.drift !== undefined ? { drift: o.drift } : {}), tier: o.tier, seed: o.seed, ghost: o.ghost, grid: pose, rubber: o.rubber ?? false, explore: o.explore ?? 0, nitro: opts.nitro, dust: density * 0.3 }));
      const car = this.opponents[this.opponents.length - 1]?.car;
      if (car && rc.real) {
        rc.real.coat(car);
        car.plainShadow();
      }
      this.passSide.push(0);
      this.mapCars.push({ x: 0, z: 0, u: 0, place: 0, color: o.setup.look.primary });
    }
    this.hud.map.setCars(this.mapCars);
    this.rivalHud = new RivalHud(this.hud.root);
    this.rivalHud.setCars(opts.opponents.map((o) => (o.grudge ? { name: o.rival.name, color: RIVALS[o.grudge.id].color, angry: o.grudge.heat >= 1 } : { name: o.rival.name })));
    opts.opponents.forEach((o, i) => {
      if (o.grudge) this.meet.push({ i, id: o.grudge.id, heat: o.grudge.heat, gave: 0, took: 0, knockT: -999, ahead: true, passS: -999, vx: 0, vz: 0, ox: 0, oz: 0, chaseS: 0, chasedT: -999, cueT: -999, styleT: -999, onPath: false });
    });
    if (opts.tutorial) this.startTutorial();
    this.camTarget = { object: this.visual.root, eye: this.visual.node('seat_eye'), speed: 0, vel: this.vehicle.vel, accel: 0, yawRate: 0, rough: 0, boost: 0, turn: 0, slide: 0, air: 0, tow: 0, kick: 0 };
    this.pack.push({ u: 0, lat: 0, speed: 0 });
    for (let i = 0; i < this.opponents.length; i++) this.pack.push({ u: 0, lat: 0, speed: 0 });
    deps.rig.setWorld(pw.world);
    deps.rig.mode = deps.settings.camera;
    this.applySettings(deps.settings);
    rc.setBiome(stage.params.def.biome, stage.params.night ?? 0, sky, skyOf(stage.params.def.id));
    for (let i = 0; i <= this.opponents.length; i++) this.litCars.push({ x: 0, y: -99, z: 0, fx: 1, fz: 0, slope: 0, speed: 0, brake: false, visible: false });
    this.weather = new WeatherFx(rc, stage.params.def.biome, sky, stage.params.night ?? 0, density, stage.visual.roadMats.values(), stage.visual.features.glows, stage.visual.features.roadLights, stage.physics.features.waters, this.litCars.length, deps.settings.reduceMotion, stage.physics.scenery.scene.cloud);
    this.dust.wet = this.driftFx.wet = this.rivalFx.wet = this.weather.wet > 0.5;
    stage.visual.setSky((rc.scene.fog as THREE.Fog).color, rc.daylight());
    this.loadGhost();
    this.resetRun();
    track('stage_start', { stageId: this.stageId, mode: opts.mode, carId: setup.carId, tyre: setup.tyre });
  }

  /** Replay (finish screen): this run's recording as a ghost (a copy, so Retry cannot
   *  overwrite it). Samples run from GO to the finish line at CONFIG.ghost.sampleHz. */
  replayGhost(): Ghost | null {
    const rec = this.recorder;
    if (rec.count < 2) return null;
    const steer = new Float32Array(rec.count);
    for (let i = 0; i < rec.count; i++) steer[i] = (rec.steer[i] ?? 0) / 127;
    return {
      header: {
        v: 1,
        physicsVersion: CONFIG.physics.version,
        stageId: this.stageId,
        totalMs: Math.round(((rec.count - 1) / CONFIG.ghost.sampleHz) * 1000),
        splitsMs: [],
        setup: this.vehicle.setup,
        name: 'Replay',
        sampleHz: CONFIG.ghost.sampleHz,
      },
      count: rec.count,
      data: rec.data.slice(0, rec.count * 7),
      steer,
      legacy: false,
    };
  }

  /** Replay view: hide the live car, its loose panels, rivals, the PB ghost and the HUD
   *  (on), or show them again (off; the next render() restores poses). */
  setReplayView(on: boolean): void {
    this.visual.root.visible = !on;
    if (on) this.damageVisual.hideLoose();
    for (const o of this.opponents) o.setVisible(!on);
    if (this.ghostCar) this.ghostCar.root.visible = !on;
    this.hud.root.style.display = on ? 'none' : '';
    if (on) {
      this.dust.clear();
      this.smoke.clear();
      this.carFx.clear();
      this.streaks.mesh.visible = false;
      this.slip.clear();
      if (this.line) this.line.mesh.visible = false;
      this.carSound?.silence();
    }
  }

  /** Podium: the world is not drawn, only the crowd is heard. */
  setPodium(on: boolean): void {
    this.hud.root.style.display = on ? 'none' : '';
    this.hoodOverlay.update(false, 0, this.vehicle.setup.look.primary);
    this.carSound?.silence();
  }

  /** Crowd at the podium, 0..1. */
  cheer(level: number): void {
    this.carSound?.ambience(level, null, true);
  }

  /** Opening shots: the race waits on the grid and the HUD stays away. */
  setIntro(on: boolean): void {
    this.race.hold = on;
    this.film = on;
    this.hud.root.style.display = on ? 'none' : '';
    if (!on) this.showGrid(true);
  }

  /** The cars on the grid, or none (the film shows your car somewhere else). */
  showGrid(on: boolean): void {
    this.visual.root.visible = on;
    for (const o of this.opponents) o.setVisible(on);
    if (this.ghostCar) this.ghostCar.root.visible = on;
  }

  /** Weather and lamps of the film before the race, after its camera has moved. `s`: metres along the road there;
   *  `car`: yours, parked for the film. null: the grid. Returns how dark it is (0..1). */
  drawFilm(dt: number, s: number, car: LitCar | null): number {
    if (!car) {
      this.drawWeather(dt);
      return this.weather.dark;
    }
    this.litCars.forEach((c, i) => {
      if (i === 0) Object.assign(c, car);
      else c.visible = false;
    });
    this.weather.update(dt, _still, this.stage.physics.data.zones, s, this.litCars);
    return this.weather.dark;
  }

  /** Where the front car of the grid stands. */
  gridFront(): THREE.Vector3 {
    let best = this.vehicle.currPos;
    let u = this.playerU;
    for (const o of this.opponents) {
      if (o.u <= u) continue;
      u = o.u;
      best = o.position;
    }
    return best.clone();
  }

  get stageId(): string {
    return this.stage.params.def.id;
  }

  get stageData(): StageData {
    return this.stage.physics.data;
  }

  /** 0..100 along the stage (laps included), for analytics. */
  get progressPercent(): number {
    const d = this.stage.physics.data;
    const total = d.lengthM * (d.closed ? d.params.def.laps : 1);
    return Math.max(0, Math.min(100, Math.round((100 * this.playerU) / Math.max(1, total))));
  }

  get finished(): boolean {
    return this.race.tracker.finished;
  }

  applySettings(s: Settings): void {
    this.deps.rig.reduceMotion = s.reduceMotion;
    this.timeFx.reduceMotion = s.reduceMotion;
    this.hud.units = s.units;
    this.hud.setColorBlind(s.colorBlind);
    this.hud.setTextScale(s.textSize);
    // Takes hold at once, also from the pause menu
    this.vehicle.easy = s.handling === 'easy';
    if (this.vehicle.easy) this.vehicle.mods.steerOffset = 0;
    this.coDriver.enabled = s.voice;
    if (!s.voice) this.coDriver.reset(this.race.progress.s);
  }

  private startTutorial(): void {
    const d = this.stage.physics.data;
    const barrier = d.params.barriers[0]?.from ?? null;
    this.tutorial = new Tutorial(tutorialSteps(d.notes, d.jumps, barrier, this.deps.platform.isMobile()));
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

  private ghostKey(): string {
    return this.opts.ghost === 'lap' ? lapGhostKey(this.stageId) : this.stageId;
  }

  /** PB or best-lap ghost from storage (if any) for this stage. */
  private loadGhost(): void {
    this.ghostCar?.dispose();
    this.ghostCar = null;
    this.ghost = null;
    this.ghostB64 = null;
    if (this.opts.ghost === 'none') return;
    const key = this.ghostKey();
    const b64 = this.deps.save.data.ghosts[key];
    if (!b64) return;
    const g = decodeGhost(b64);
    if (!g || g.header.stageId !== this.stageId) return;
    this.ghost = g;
    this.ghostB64 = b64;
    // With real rivals on the road the PB is only used for the splits, not drawn.
    if (this.opts.opponents.length === 0) {
      this.ghostCar = new GhostCar(g);
      this.ghostCar.update(0);
      this.deps.rc.scene.add(this.ghostCar.root);
    }
    touchGhost(this.deps.save.data, key);
  }

  private ensureSound(): void {
    if (!this.carSound && this.deps.audio.ready) {
      this.carSound = new CarSound(this.deps.audio, this.vehicle.def.id, this.vehicle.setup.upgrades.engine);
      this.weatherSound = new WeatherSound(this.deps.audio, this.stage.params.weather ?? 'clear');
    }
  }

  savePrev(): void {
    this.vehicle.savePrev();
    this.damage.savePrev();
    for (const o of this.opponents) o.savePrev();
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
      if (cd === 0 && !this.tutorialActive) this.hud.hint(this.line ? 'FOLLOW THE LINE:  GREEN = GAS · YELLOW = EASE OFF · RED = BRAKE' : '', 7);
      else if (cd === 3 && !this.tutorialActive && this.opts.nitro) this.hud.hint(this.deps.platform.isMobile() ? 'HOLD NITRO TO BOOST OFF THE LINE' : 'HOLD E OR SHIFT FOR NITRO', 4);
      this.deps.audio.countdownBeep(cd === 0);
      if (cd === 3) this.greet();
    }
    // Ghost sample k = state at time k / sampleHz (every recordEveryTicks race ticks).
    if (race.running) {
      const p = v.currPos;
      const q = v.currQuat;
      if (race.ticks % CONFIG.ghost.recordEveryTicks === 0) this.recorder.push(p.x, p.y, p.z, q.x, q.y, q.z, q.w, this.lastSteer);
      if ((race.ticks - this.lapStartTicks) % CONFIG.ghost.recordEveryTicks === 0) this.lapRecorder.push(p.x, p.y, p.z, q.x, q.y, q.z, q.w, this.lastSteer);
    }
    const g = this.gated;
    g.steer = input.steer;
    g.throttle = input.throttle;
    g.brake = input.brake;
    g.handbrake = input.handbrake;
    g.boost = input.boost === true && this.opts.nitro;
    g.resetPressed = false;
    g.cameraPressed = false;
    if (race.phase === 'countdown') {
      // Hold on the handbrake (brake at standstill would mean reverse).
      g.throttle = 0;
      g.brake = 0;
      g.handbrake = true;
      // Holding nitro on the grid must not empty the tank: it fires at GO.
      g.boost = false;
    } else if (race.phase === 'finished') {
      const rolling = v.speed > CONFIG.race.finishStopSpeed;
      g.throttle = 0;
      g.brake = rolling ? CONFIG.race.finishBrake : 0;
      g.handbrake = !rolling;
      g.boost = false;
    }
    g.steer = this.helpSteer(g);
    this.lastSteer = g.steer;
    if (this.damage.events.maxForce > CONFIG.drift.score.crashN) v.breakDrift();
    v.fixedUpdate(g, step);
    this.damage.fixedUpdate();
    const ev = v.events;
    if (ev.landingImpact > 0) {
      const fx = CONFIG.cameraFx;
      this.deps.rig.addTrauma(Math.min(fx.landingTraumaMax, ev.landingImpact / fx.landingTraumaDiv));
      this.deps.audio.landing(ev.landingImpact);
      if (ev.airTimeOnLand > 0.25) this.dust.burst(v, Math.min(1, ev.landingImpact / CONFIG.audio.landing.impactForFull));
    }
    if (ev.shifted) {
      this.carSound?.onShift();
      if (v.throttle > 0.8 && v.gear > 2) this.carFx.pop(v, this.visual.built.sprung, this.visual.built.exhaust);
    }
    this.timeFx.onAirTime(v.airTime);
    const going = race.phase !== 'countdown';
    this.updatePack(step);
    for (let i = 0; i < this.opponents.length; i++) {
      this.opponents[i]?.fixedUpdate(going, this.sinceGo, v.currPos, this.playerU, this.isNear(i), this.leaderU);
    }
    this.velBefore.copy(v.vel);
    if (going) this.sinceGo++;
    // Speeds just before the crash, to see who drove into whom
    for (const m of this.meet) {
      const o = this.opponents[m.i]?.vehicle;
      m.vx = v.vel.x;
      m.vz = v.vel.z;
      m.ox = o?.vel.x ?? 0;
      m.oz = o?.vel.z ?? 0;
    }
  }

  /** Full physics goes to the rivals nearest to the player. */
  private isNear(i: number): boolean {
    const max = CONFIG.quality[this.deps.settings.quality].maxFullAI;
    if (this.opponents.length <= max) return true;
    const mine = Math.abs((this.opponents[i]?.u ?? 0) - this.playerU);
    let closer = 0;
    for (let k = 0; k < this.opponents.length; k++) {
      const d = Math.abs((this.opponents[k]?.u ?? 0) - this.playerU);
      if (d < mine || (d === mine && k < i)) closer++;
    }
    return closer < max;
  }

  /** Rivals: lanes, overtaking and spacing. Player: slipstream behind a real car. */
  private updatePack(dt: number): void {
    const v = this.vehicle;
    const D = CONFIG.draft;
    const me = this.pack[0];
    if (!me || this.opponents.length === 0) return;
    me.u = this.playerU;
    me.lat = this.race.progress.hit.lateral;
    me.speed = v.speed;
    let lead = this.finished ? 0 : this.playerU;
    for (let i = 0; i < this.opponents.length; i++) {
      const o = this.opponents[i];
      const p = this.pack[i + 1];
      if (!o || !p) continue;
      if (!o.ghost && !o.finished) lead = Math.max(lead, o.u);
      p.u = o.ghost || o.finished ? -1e6 : o.u;
      p.lat = o.lateral;
      p.speed = o.speed;
    }
    findTow(this.pack, 0, this.tow);
    const m = v.mods;
    this.leaderU = lead;
    const help = this.race.running ? catchUp(lead - this.playerU) : 0;
    const C = CONFIG.catchUp;
    m.catchUp = help > m.catchUp ? Math.min(help, m.catchUp + C.rise * dt) : Math.max(help, m.catchUp - C.fall * dt);
    m.draft = Math.max(0, Math.min(1, m.draft + (this.tow.on && this.race.running ? D.rise : -D.fall) * dt));
    for (let i = 0; i < this.opponents.length; i++) {
      const o = this.opponents[i];
      if (!o || o.ghost) continue;
      packMove(this.pack, i + 1, o.lineOffset, o.halfRoad, this.packOut, o.bendAhead);
      const racing = this.race.running && !this.finished;
      const polite = this.meet.some((x) => x.i === i && x.heat <= CONFIG.grudge.respectAt);
      const shift = racing && !polite ? defend(this.pack[i + 1] ?? me, me, o.lineOffset, o.halfRoad, this.packOut.shift, o.aggression, o.bendAhead) : this.packOut.shift;
      o.setPack(this.style(i, o, me, shift, dt) + this.lean(i, o, dt), this.packOut.cap);
      o.setDraft(this.race.running && inTow(this.pack, i + 1));
      gaps(this.pack, i + 1, o.near);
    }
  }

  /** Cars next to each other: a touch at speed shoves, it does not launch (both of them). */
  private softenHits(): void {
    const near = CONFIG.carHit.nearM;
    const p = this.vehicle.currPos;
    let touched = false;
    for (const o of this.opponents) {
      if (o.ghost || o.mode !== 'full' || !o.vehicle) continue;
      if (Math.abs(o.vehicle.currPos.x - p.x) > near || Math.abs(o.vehicle.currPos.z - p.z) > near) continue;
      if (!this.vehicle.touches(o.vehicle)) continue;
      touched = true;
      if (!o.vehicle.againstWall()) o.vehicle.softenHit();
    }
    // Pushed into a tree is still a crash
    if (touched && !this.vehicle.againstWall()) this.vehicle.softenHit();
  }

  /** After world.step and the damage drain. */
  postPhysics(): void {
    const v = this.vehicle;
    this.softenHits();
    v.captureCurrent();
    this.damage.captureCurrent();
    this.visual.tickMotion(v, STEP);
    this.trackMotion();
    this.race.trying = this.gated.throttle > 0.5 || this.gated.brake > 0.5;
    this.race.postTick(v);
    const going = this.race.phase !== 'countdown';
    for (const o of this.opponents) o.postPhysics(this.sinceGo, going);
    this.trackPlayerU();
    const e = this.race.events;
    const rt = this.runTick;
    rt.running = this.race.running || e.finished;
    rt.speedMs = v.speed;
    rt.airTimeOnLand = v.events.airTimeOnLand;
    rt.hitN = this.damage.events.maxForce;
    rt.respawned = e.respawned;
    rt.autoRight = e.respawned && this.race.lastRespawnReason === 'autoRight';
    rt.leading = this.hasRealRivals && this.leaderU <= this.playerU && !this.opponents.some((o) => !o.ghost && o.finished);
    rt.handbrake = this.gated.handbrake && this.race.running;
    if (!this.finished || e.finished) this.runStats.tick(rt);
    this.scoreDrift(e.finished);
    if (e.gate >= 0) this.onGate(e.gate);
    if (e.finished) this.onPlayerFinish();
    if (e.respawned) {
      this.damage.snapHanging();
      this.deps.rig.snap();
      this.hud.showRespawn(this.race.lastRespawnReason === 'offTrack');
      this.coDriver.reset(this.race.progress.s - 1);
      if (this.race.lastRespawnReason === 'autoRight' && this.opts.autoRightPenaltyS > 0 && !this.finished) {
        if (!this.hooks.onWreck()) this.applyPenalty();
      }
    }
    if (this.pending && !this.reported) this.resolveRivals();
    this.onDamageEvents();
    this.watchRivals();
    this.lookForEgg();
    this.skid.update(v);
    this.updateTutorial();
  }

  /** Easy handling: the car follows the road while you do not steer (game/steerHelp.ts). */
  private helpSteer(g: InputState): number {
    const v = this.vehicle;
    const on = v.easy && this.deps.settings.steerHelp && this.race.running && !g.handbrake && v.driftDir === 0 && v.speed >= CONFIG.steerHelp.minSpeed;
    this.bend.hold = this.bend.ease = 0;
    const steer = on ? this.followRoad(g) : g.steer;
    // In a slide the steering is all the player's; only what it can hold counts for "too fast".
    if (v.driftDir !== 0 && v.easy && this.deps.settings.steerHelp) {
      const p = this.race.progress;
      const d = this.stage.physics.data;
      if (p.edge <= 9) bendHelp(d, d.curvature, p.sample, p.hit.lateral, v.speed, v.driftPull / Math.max(6, v.speed) / (1 + CONFIG.steerHelp.holdGrip * v.mods.hold), g.steer, this.bend, true);
      const w = this.slideRoom;
      if (p.edge <= 4) slideRoom(d, d.curvature, p.sample, p.hit.lateral, v.vel.x, v.vel.z, v.driftDir, forkRoom(this.stage.physics.sides, p.s, v.driftDir), w);
      else w.pullMax = Infinity;
      v.mods.tight += (w.tight - v.mods.tight) * Math.min(1, STEP * 7);
      v.mods.pullMax = w.pullMax;
    } else {
      // A new slide starts from the bend it begins in
      v.mods.tight = 1;
      v.mods.pullMax = Infinity;
    }
    easeHelp(v.mods, this.bend, STEP);
    return steer;
  }

  /** Steering along the road; this.bend = how much too fast the car is for it. */
  private followRoad(g: InputState): number {
    const v = this.vehicle;
    const c = this.helpCar;
    const q = v.currQuat;
    const fx = 1 - 2 * (q.y * q.y + q.z * q.z);
    const fz = 2 * (q.x * q.z - q.w * q.y);
    const l = Math.hypot(fx, fz) || 1;
    c.x = v.currPos.x;
    c.z = v.currPos.z;
    c.fx = fx / l;
    c.fz = fz / l;
    c.speed = v.speed;
    c.maxYaw = v.maxYaw;
    const p = this.race.progress;
    const st = this.stage.physics;
    const side = sideRoadUnder(st.sides, c.x, c.z, p.edge);
    if (side && side.index.nearest(c.x, c.z, 14, this.helpHit)) return helpedSteer(g.steer, roadSteer(side.line, this.helpHit.i, this.helpHit.lateral, c), c.speed, crossing(side.line, this.helpHit.i, c));
    if (p.edge > 9) return g.steer;
    bendHelp(st.data, st.data.curvature, p.sample, p.hit.lateral, v.speed, v.maxYaw / (1 + CONFIG.steerHelp.holdGrip * v.mods.hold), g.steer, this.bend);
    const cross = crossing(st.data, p.sample, c);
    return helpedSteer(g.steer, roadSteer(st.data, p.sample, p.hit.lateral, c), c.speed, cross, forkRoom(st.sides, p.s, cross));
  }

  private speech(id: RivalId, heat: number, text: string): Speech {
    const r = RIVALS[id];
    return { id, mood: moodOf(heat), name: r.name, color: r.color, text, seconds: readS(text) };
  }

  /** Somebody speaks, unless it was not quiet for long enough. A hit is always answered (`quiet` 0). */
  private tell(m: { id: RivalId; heat: number }, what: RoadEvent, quiet: number, gap?: number): boolean {
    const t = this.opts.talk;
    if (!t || (quiet > 0 && (this.rivalHud.talking || this.quietS < quiet))) return false;
    const text = t.talk.road(m.id, what, t.scene, gap);
    if (!text) return false;
    const s = this.speech(m.id, what === 'hit' ? 3 : m.heat, text);
    const now = this.sinceGo * STEP;
    // Two cars in one crash: the second speaks after the first
    if (quiet === 0 && this.rivalHud.talking && now - this.bangT < 1.5) this.rivalHud.answer(s);
    else this.rivalHud.say(s);
    if (quiet === 0) this.bangT = now;
    this.quietS = 0;
    return true;
  }

  /** On the grid: whoever has the stronger feelings has something to say, or two of them talk to each other. */
  private greet(): void {
    const g = this.opts.grudges;
    const t = this.opts.talk;
    if (!g || !t) return;
    const [first, ...rest] = t.talk.grid(this.meet.map((m) => m.id), g, t.scene).map((x) => this.speech(x.id, g[x.id].heat, x.text));
    if (first?.text) this.rivalHud.say(first, ...rest);
    this.quietS = 0;
  }

  /** Driving styles that need to know about the race: Juno's slingshot and Greta's long finish. */
  private style(i: number, o: Opponent, me: PackCar, shift: number, dt: number): number {
    const m = this.meet.find((x) => x.i === i);
    if (!m) return shift;
    const G = CONFIG.grudge;
    const kind = RIVALS[m.id].style;
    const d = this.stage.physics.data;
    const f = Math.max(0, Math.min(1, o.u / Math.max(1, d.lengthM * (d.closed ? d.params.def.laps : 1)))); // how much of the race is done
    if (kind === 'late') {
      o.tempo = G.lateFrom + (G.lateTo - G.lateFrom) * f;
      if (f > 0.55 && m.styleT < 0) {
        m.styleT = this.sinceGo * STEP;
        m.cueT = m.styleT + 9; // says so within the next seconds, once it is quiet
      }
      o.saving = f < CONFIG.craft.saveUntil;
    } else if (kind === 'sling') {
      const gap = me.u - o.u;
      const near = gap > G.slingM[0] && gap < G.slingM[1] && !o.onPath;
      if (this.slingT > G.slingTowS) {
        // Go!
        if (!o.burst) m.cueT = this.sinceGo * STEP;
        o.burst = true;
        o.tempo = G.slingGo;
        this.slingT += dt;
        if (this.slingT > G.slingTowS + G.slingGoS) this.slingT = 0;
      } else {
        o.burst = false;
        // In front of you she lets off a little, until she is back in your slipstream
        o.tempo = gap < 0 && f < G.slingWaitUntil ? G.slingWait[0] + (G.slingWait[1] - G.slingWait[0]) * Math.min(1, -gap / G.slingWaitM) : 1;
        const bend = Math.abs(o.bendAhead) > CONFIG.pack.tightCurv;
        if (!near) this.slingT = Math.max(0, this.slingT - dt);
        else if (!bend || this.slingT < G.slingTowS - 0.2) this.slingT += dt; // ready, but never fires into a tight bend
        if (near && !bend) {
          const room = Math.max(0, o.halfRoad - CONFIG.pack.edgeM);
          return Math.max(-room, Math.min(room, me.lat)) - o.lineOffset;
        }
      }
    }
    return shift;
  }

  /** Out for revenge: beside you, it leans over now and then. Never in a corner. */
  private lean(i: number, o: Opponent, dt: number): number {
    const G = CONFIG.grudge;
    const m = this.meet.find((x) => x.i === i);
    if (!m || !this.race.running || this.finished || !attitude(RIVALS[m.id], m.heat).leans) return 0;
    if (this.leanT <= G.leanS && this.leanT > G.leanS - 0.4 && Math.abs(o.u - this.playerU) < G.leanReachM) m.cueT = this.sinceGo * STEP;
    this.leanT = (this.leanT + dt) % G.leanEveryS;
    if (this.leanT > G.leanS || Math.abs(o.bendAhead) > CONFIG.pack.tightCurv * 0.6) return 0;
    const dl = this.race.progress.hit.lateral - o.lateral;
    if (Math.abs(o.u - this.playerU) > G.leanReachM || Math.abs(dl) > 5) return 0;
    const room = o.halfRoad - CONFIG.pack.edgeM;
    const want = Math.sign(dl) * G.leanM;
    return Math.max(-room - o.lateral, Math.min(room - o.lateral, want));
  }

  /** Knocks and passes between you and the rivals, and what they have to say about them. */
  private watchRivals(): void {
    if (!this.race.running || this.meet.length === 0) return;
    const G = CONFIG.grudge;
    const T = CONFIG.talk;
    const now = this.sinceGo * STEP;
    const v = this.vehicle;
    const f = this.damage.events.maxForce;
    if (!this.rivalHud.talking) this.quietS += STEP;
    let near: (typeof this.meet)[number] | null = null;
    let nearM = Infinity;
    let knocked = false;
    for (const m of this.meet) {
      const o = this.opponents[m.i];
      if (!o) continue;
      const gapM = o.u - this.playerU;
      const gapS = Math.abs(gapM) / Math.max(10, v.speed);
      const ahead = gapM > 0;
      if (Math.abs(gapM) < nearM) {
        nearM = Math.abs(gapM);
        near = m;
      }
      if (ahead !== m.ahead) {
        m.ahead = ahead;
        if (!ahead) m.passS = now;
        if (now > T.fromS) this.tell(m, ahead ? 'passed' : 'overtaken', T.passQuietS);
      }
      // Right behind you, and staying there
      m.chaseS = gapM < -T.chaseM[0] && gapM > -T.chaseM[1] ? m.chaseS + STEP : 0;
      if (m.chaseS > T.chaseS && now - m.chasedT > T.chaseEveryS && this.tell(m, 'chase', T.chatQuietS, gapS)) m.chasedT = now;
      // Their own trick: the fox leaves the road, the clock reads out the gap; the others give their cue themselves
      const kind = RIVALS[m.id].style;
      if (kind === 'fox' && o.onPath && !m.onPath && nearM < T.hearM) m.cueT = now;
      m.onPath = o.onPath;
      if (kind === 'clean' && ahead && gapS > 0.4 && gapS < 6 && now > T.fromS * 2 && now - m.styleT > T.clockEveryS) m.cueT = now;
      if (now - m.cueT < 1.2 && Math.abs(gapM) < T.hearM && this.tell(m, 'style', T.chatQuietS * 0.7, gapS)) {
        m.cueT = -999;
        m.styleT = now;
      }
      if (f < G.knockN || now - m.knockT < G.knockGapS) {
        knocked ||= now - m.knockT < 1;
        continue;
      }
      const dx = o.position.x - v.currPos.x;
      const dz = o.position.z - v.currPos.z;
      const d = Math.hypot(dx, dz);
      if (d > G.knockM || d < 0.01) continue;
      m.knockT = now;
      knocked = true;
      // Whoever was driving into the other
      const mine = m.vx * dx + m.vz * dz;
      const theirs = -(m.ox * dx + m.oz * dz);
      if (mine > theirs) {
        m.gave++;
        this.tell(m, 'hit', 0);
      } else {
        m.took++;
        this.tell(m, 'took', 0);
      }
    }
    const crashed = this.crashed && !knocked;
    this.crashed = false;
    if (!near || now < T.fromS) return;
    if (crashed && nearM < T.hearM) this.tell(near, 'crash', T.passQuietS);
    const d = this.stage.physics.data;
    const done = this.playerU / Math.max(1, d.lengthM * (d.closed ? d.params.def.laps : 1));
    if (!this.endSaid && done > T.endFrom && nearM < T.endM && this.tell(near, 'end', 2.5)) this.endSaid = true;
    // Quiet for a long time, and somebody within earshot: small talk
    if (this.quietS > T.banterS && nearM < T.hearM && done < T.endFrom) this.tell(near, 'banter', T.banterS);
  }

  private lookForEgg(): void {
    if (this.eggFound || !this.opts.egg || !this.race.running) return;
    const p = this.vehicle.currPos;
    if (!this.stage.visual.extras.eggNear(p.x, p.z)) return;
    this.eggFound = true;
    this.hud.callOut('SECRET FOUND!', true);
    this.hud.hint(`${EGGS[this.stageId]?.name ?? ''} · FINISH THE RACE TO KEEP IT`, 5);
    this.deps.audio.finishStinger(2);
  }

  /** Points for held slides; the banner beside the car shows them. */
  private scoreDrift(last: boolean): void {
    const v = this.vehicle;
    const d = this.drift;
    if (!this.race.running && !last) return;
    const off = v.wheelOffroad.filter((x) => x).length >= 3;
    const r = d.tick(STEP, v.driftDir !== 0 && !last, (Math.abs(v.slideAngle) * 180) / Math.PI, Math.abs(v.speed), off, this.damage.events.maxForce > CONFIG.drift.score.crashN, { dir: v.driftDir, gas: v.throttle > 0.2 || v.boosting });
    const st = this.runStats.stats;
    st.driftPoints = d.total;
    st.driftS = d.seconds;
    st.driftCombo = d.bestCombo;
    if (!r) return;
    this.hud.drift.result(r);
    if (r.kind === 'banked') this.deps.audio.overtake(true);
    else if (r.kind === 'crash') this.deps.audio.overtake(false);
  }

  /** Smoothed acceleration, turn rate and road roughness for the camera; roadside posts. */
  private trackMotion(): void {
    const v = this.vehicle;
    const t = this.camTarget;
    const q = v.currQuat;
    const yaw = Math.atan2(-2 * (q.x * q.z - q.w * q.y), 1 - 2 * (q.y * q.y + q.z * q.z));
    let dy = yaw - this.lastYaw;
    if (dy > Math.PI) dy -= Math.PI * 2;
    else if (dy < -Math.PI) dy += Math.PI * 2;
    this.lastYaw = yaw;
    const a = (v.speed - this.lastSpeed) / STEP;
    this.lastSpeed = v.speed;
    t.accel += (Math.max(-20, Math.min(20, a)) - t.accel) * 0.1;
    t.yawRate += (Math.max(-3, Math.min(3, dy / STEP)) - t.yawRate) * 0.15;
    t.boost += (v.boostLevel - t.boost) * 0.25;
    t.air = v.airTime;
    t.slide = v.driftDir !== 0 ? v.driftHold : Math.min(1, Math.max(0, Math.abs(v.slideAngle) - 0.1) * 3);
    t.turn = this.bendAhead();
    t.rough += (this.visual.motion.rough - t.rough) * 0.12;
    const side = this.stage.visual.roadside;
    if (this.race.progress.edge > -2 && Math.abs(v.speed) > 2) {
      if (side.hit(this.race.progress.sample, v.currPos.x, v.currPos.z, v.vel.x, v.vel.z) > 0) this.deps.audio.knock();
      if (this.stage.visual.extras.hit(v.currPos.x, v.currPos.z) > 0) this.deps.audio.clatter();
      const down = this.stage.visual.streets.hit(this.race.progress.sample, v.currPos.x, v.currPos.z, v.vel.x, v.vel.z);
      if (down.tall > 0) this.deps.audio.clatter();
      else if (down.small > 0) this.deps.audio.knock();
    }
    for (const o of this.opponents) if (o.mode === 'full' && !o.ghost) {
      side.hit(o.sample, o.position.x, o.position.z, 1, 0);
      this.stage.visual.extras.hit(o.position.x, o.position.z);
      this.stage.visual.streets.hit(o.sample, o.position.x, o.position.z, this.stageData.tan[o.sample * 3] ?? 1, this.stageData.tan[o.sample * 3 + 2] ?? 0);
    }
  }

  /** How much the road under the car bends over the next stretch (rad, + = left). */
  private bendAhead(): number {
    const v = this.vehicle;
    const st = this.stage.physics;
    const p = this.race.progress;
    const side = sideRoadUnder(st.sides, v.currPos.x, v.currPos.z, p.edge);
    if (side && !side.index.nearest(v.currPos.x, v.currPos.z, 14, this.helpHit)) return 0;
    const i = side ? this.helpHit.i : p.sample;
    const d = side ? side.line : st.data;
    const n = d.count;
    const ds = CONFIG.stage.sampleM;
    const at = (m: number): number => {
      const k = i + Math.round(m / ds);
      const j = (d.closed ? k % n : Math.min(n - 1, k)) * 3;
      return Math.atan2(-(d.tan[j + 2] ?? 0), d.tan[j] ?? 1);
    };
    const near = 4;
    const far = near + 14 + Math.abs(v.speed) * 0.9;
    const a = at(far) - at(near);
    return Math.atan2(Math.sin(a), Math.cos(a));
  }

  private trackPlayerU(): void {
    const d = this.stage.physics.data;
    const s = this.race.progress.s;
    let ds = s - this.lastS;
    if (d.closed) {
      if (ds < -d.lengthM / 2) {
        ds += d.lengthM;
        this.coDriver.reset(s - 1); // new lap: notes start over
      } else if (ds > d.lengthM / 2) ds -= d.lengthM;
    }
    this.lastS = s;
    this.playerU += ds;
  }

  /** Challenge: +5 s for being auto-righted (crash dialog declined or unavailable). */
  applyPenalty(): void {
    const s = this.opts.autoRightPenaltyS;
    if (s <= 0) return;
    this.race.addPenalty(s);
    // Keep ghost samples in step with the timer: the car "waits" during the penalty.
    const p = this.vehicle.currPos;
    const q = this.vehicle.currQuat;
    const n = Math.round(s * CONFIG.ghost.sampleHz);
    for (let i = 0; i < n; i++) this.recorder.push(p.x, p.y, p.z, q.x, q.y, q.z, q.w, 0);
  }

  /** Crash dialog "Revive": no penalty, damage repaired (the car is already at the checkpoint). */
  revive(): void {
    this.damage.reset();
    this.damageVisual.reset();
    this.visual.repair();
    this.smoke.clear();
  }

  private onGate(gate: number): void {
    this.stage.visual.gates.pass(gate);
    if (driftHints > 0 && this.drift.count === 0 && !this.tutorialActive && !this.finished) {
      driftHints--;
      this.hud.hint(this.deps.platform.isMobile() ? 'TURN + TAP HANDBRAKE TO DRIFT, KEEP THE GAS DOWN' : 'TURN + TAP SPACE TO DRIFT, KEEP THE GAS DOWN', 5);
    }
    const race = this.race;
    const total = this.stage.physics.data.gates.length;
    this.hud.setCheckpoint(gate + 1, total, race.tracker.lap, this.stage.params.def.laps);
    const ms = race.timeMs;
    const r = race.events.gateResult;
    if (r === 'lap' || r === 'finish') this.onLap();
    const k = race.tracker.splitTicks.length - 1;
    const pb = this.ghost && !this.ghost.legacy && this.opts.ghost === 'pb' ? this.ghost.header.splitsMs[k] : undefined;
    if (pb !== undefined) {
      this.hud.showSplit(ms - pb);
      this.deps.audio.checkpoint(ms <= pb);
    } else {
      this.deps.audio.checkpoint(null);
    }
  }

  /** Loops: a lap was completed (the tracker recorded its time). */
  private onLap(): void {
    const t = this.race.tracker;
    if (this.stage.params.def.kind !== 'loop') return;
    const lapTicks = t.lapTicks[t.lapTicks.length - 1] ?? Infinity;
    if (lapTicks < this.bestLapTicks) {
      this.bestLapTicks = lapTicks;
      this.bestLapRecorder.copyFrom(this.lapRecorder);
    }
    this.lapRecorder.reset();
    this.lapStartTicks = this.race.ticks;
    if (this.ghostCar && this.opts.ghost === 'lap') this.ghostCar.update(0);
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

  private onPlayerFinish(): void {
    const { save, platform, audio } = this.deps;
    const id = this.stageId;
    const def = this.stage.params.def;
    const timeMs = this.race.timeMs;
    const splitsMs = this.race.tracker.splitTicks.map(ticksToMs);
    const lapMs = def.kind === 'loop' ? this.race.tracker.lapTicks.map(ticksToMs) : [];
    const data = save.data;
    const pbSplits = this.ghost && !this.ghost.legacy && this.opts.ghost === 'pb' ? this.ghost.header.splitsMs : null;
    if (this.opts.recordGhosts) this.storeGhosts(timeMs, splitsMs);
    if (this.tutorialActive) {
      data.tutorialDone = true;
      track('tutorial_done');
      this.tutorialOverlay?.hide();
      this.tutorialOverlay?.setSkipVisible(false);
    }
    this.runStats.setParts(this.damage.parts.hood.state, this.damage.list.map((p) => p.state));
    audio.finishStinger(MEDAL_RANK[medalFor(timeMs, def.medalTimesMs)]);
    platform.gameplayStop();
    this.coDriver.reset(Infinity);
    this.playerFinishTick = this.sinceGo;
    this.pending = {
      stageId: id,
      timeMs,
      splitsMs,
      lapMs,
      pbSplitsMs: pbSplits,
      legacyGhost: this.ghost?.legacy ?? false,
      damage: this.damage.snapshot(),
      rivals: [],
      won: null,
      restarts: this.restarts,
      penaltyMs: ticksToMs(this.race.penaltyTicks),
      run: this.runStats.snapshot(),
      grudges: [],
      egg: this.eggFound,
    };
    this.finishShowIn = CONFIG.race.finishCoastS;
    this.resolveRivals();
  }

  /** Challenge: the player wins if no rival finished first. A rival still running after the
   *  player's (penalised) time can no longer win. */
  private resolveRivals(): void {
    const p = this.pending;
    if (!p || p.won !== null || this.opponents.length === 0) return;
    const playerTicks = this.playerFinishTick + this.race.penaltyTicks;
    let decided = true;
    let beaten = false;
    for (const o of this.opponents) {
      if (o.finished) {
        if (o.finishTick < playerTicks) beaten = true;
      } else if (this.sinceGo <= playerTicks) decided = false;
    }
    if (beaten || decided) p.won = !beaten;
  }

  private storeGhosts(timeMs: number, splitsMs: number[]): void {
    const data = this.deps.save.data;
    const id = this.stageId;
    const header = (key: string, totalMs: number, splits: number[]): Parameters<typeof encodeGhost>[0] => ({
      v: 1,
      physicsVersion: CONFIG.physics.version,
      stageId: id,
      totalMs,
      splitsMs: splits,
      setup: this.vehicle.setup,
      name: key === id ? 'PB' : 'LAP',
      sampleHz: CONFIG.ghost.sampleHz,
    });
    const stored = (key: string): number => {
      const b = data.ghosts[key];
      const g = b ? decodeGhost(b) : null;
      return g && !g.legacy ? g.header.totalMs : Infinity;
    };
    const best = data.bestMs[id];
    if ((best === undefined || timeMs < best || !data.ghosts[id]) && timeMs < stored(id)) putGhost(data, id, encodeGhost(header(id, timeMs, splitsMs), this.recorder));
    if (this.stage.params.def.kind === 'loop' && Number.isFinite(this.bestLapTicks)) {
      const key = lapGhostKey(id);
      const lapMs = ticksToMs(this.bestLapTicks);
      if (lapMs < stored(key)) putGhost(data, key, encodeGhost(header(key, lapMs, []), this.bestLapRecorder));
    }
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
        this.crashed = true;
        const s = Math.min(DMG.crashTraumaMax, f / DMG.crashTraumaDiv);
        rig.addTrauma(s * 0.8);
        rig.hit(this.vehicle.vel.x - this.velBefore.x, this.vehicle.vel.z - this.velBefore.z, Math.min(1, s * 1.6));
        track('crash', { stageId: this.stageId, part: e.maxPart ?? 'engine', force: forceBucket(f) });
      }
    }
    if (e.dentN > CONFIG.dents.fromN && this.sinceGo - this.lastDent >= CONFIG.dents.cooldownTicks) {
      this.lastDent = this.sinceGo;
      this.visual.dents.hit(e.dentN / this.vehicle.def.perk.armour, e.dentX, e.dentY, e.dentZ);
      const p = this.vehicle.currPos;
      this.dust.sparks(p.x, p.y, p.z, this.vehicle.vel.x, this.vehicle.vel.z, 18);
    }
    if (e.detached !== 0) {
      // Each part detaches once per life, so this is "once per part".
      for (const p of this.damage.list) if (e.detached & p.bit) this.deps.audio.clatter();
    }
  }

  private get hasRealRivals(): boolean {
    return this.opponents.some((o) => !o.ghost);
  }

  /** Place number of every rival for the map (finished cars keep their order). */
  private rankMap(): void {
    for (let i = 0; i < this.mapCars.length; i++) {
      const o = this.opponents[i];
      const m = this.mapCars[i];
      if (!o || !m) continue;
      let place = 1;
      for (const q of this.opponents) if (q !== o && (o.finished ? q.finished && q.finishTick < o.finishTick : q.finished || q.u > o.u)) place++;
      if (this.finished ? !o.finished || this.playerFinishTick < o.finishTick : !o.finished && this.playerU >= o.u) place++;
      m.place = place;
    }
  }

  /** Damage view: part colours and what the damage costs right now. */
  private showDamage(): void {
    const d = this.damage;
    const m = this.vehicle.mods;
    const q = (id: DamagePart): number => (d.parts[id].state === 'detached' ? 5 : Math.min(4, Math.floor((1 - d.parts[id].health / 100) * 5)));
    const eng = Math.round((1 - m.engineMul) * 100);
    const key = `${q('hood')}${q('doorL')}${q('doorR')}${q('bumperF')}${q('bumperR')}|${Math.round(d.engineDamage * 20)}|${eng}|${m.topSpeedMul}|${Math.sign(m.steerOffset)}`;
    if (key === this.damageKey) return;
    this.damageKey = key;
    const fx: string[] = [];
    if (eng > 0) fx.push(`ENGINE  -${eng}% POWER`);
    if (m.topSpeedMul < 1) fx.push(`HOOD GONE  -${Math.round((1 - m.topSpeedMul) * 100)}% TOP SPEED`);
    if (m.steerOffset !== 0) fx.push(`STEERING PULLS ${m.steerOffset > 0 ? 'RIGHT' : 'LEFT'}`);
    const parts = { hood: q('hood'), doorL: q('doorL'), doorR: q('doorR'), bumperF: q('bumperF'), bumperR: q('bumperR') };
    const looks = Object.values(parts).some((v) => v > 0);
    this.hud.setDamage(parts, d.engineDamage, fx.length > 0 ? fx : [looks ? 'BODYWORK ONLY' : 'NO DAMAGE']);
  }

  /** Position among the rivals (1 = leading) and the gap label for the HUD. */
  private updatePosition(dt: number): void {
    if (this.opponents.length === 0) return;
    const pu = this.playerU;
    let pos = 1;
    let nearestAhead = Infinity;
    let nearestBehind = Infinity;
    const playerDone = this.finished;
    for (const o of this.opponents) {
      const ahead = playerDone ? o.finished && o.finishTick < this.playerFinishTick + this.race.penaltyTicks : o.finished || o.u > pu;
      if (ahead) {
        pos++;
        nearestAhead = Math.min(nearestAhead, o.u - pu);
      } else nearestBehind = Math.min(nearestBehind, pu - o.u);
    }
    const sp = Math.max(CONFIG.challenge.gapMinSpeed, Math.abs(this.vehicle.speed));
    let label = '';
    if (!playerDone) {
      if (pos === 1 && Number.isFinite(nearestBehind)) label = `AHEAD ${(nearestBehind / sp).toFixed(1)}s`;
      else if (Number.isFinite(nearestAhead)) label = `BEHIND ${(Math.max(0, nearestAhead) / sp).toFixed(1)}s`;
    } else label = pos === 1 ? 'FINISHED 1ST' : `FINISHED P${pos}`;
    this.hud.setPosition(pos, this.opponents.length + 1, label);
    // Call out a gained or lost place once it has held for a moment.
    if (!this.race.running || playerDone) this.shownPos = this.race.running ? this.shownPos : pos;
    else if (pos !== this.shownPos) {
      this.posHold += dt;
      if (this.posHold > 0.35) {
        const up = pos < this.shownPos;
        this.hud.callOut(up && pos === 1 ? 'INTO THE LEAD!' : `${up ? '▲' : '▼'} P${pos}`, up);
        this.deps.audio.overtake(up);
        this.shownPos = pos;
        this.posHold = 0;
      }
    } else this.posHold = 0;
    this.hud.setDraft(this.vehicle.mods.draft > (this.tow.on ? 0.08 : 0.35) && !playerDone, this.vehicle.mods.draft);
  }

  /** Drift read-out next to the car. */
  private showDrift(dt: number): void {
    const d = this.drift;
    const cam = this.deps.rc.camera;
    const r = this.visual.root.position;
    _screen.set(r.x, r.y + 1.1, r.z).project(cam);
    const el = this.hud.root;
    // On the outside of the slide, clear of the car
    const side = this.vehicle.driftDir !== 0 ? -this.vehicle.driftDir : 0;
    this.hud.drift.update(dt, d, ((_screen.x + 1) / 2) * el.clientWidth, ((1 - _screen.y) / 2) * el.clientHeight, side, driftRating(d.timeS));
  }

  /** Driver names over their cars. */
  private placeNames(dt: number): void {
    this.rivalHud.update(dt);
    const N = CONFIG.nameTags;
    const cam = this.deps.rc.camera;
    const el = this.hud.root;
    const w = el.clientWidth;
    const hgt = el.clientHeight;
    this.opponents.forEach((o, i) => {
      const p = o.position;
      const d = p.distanceTo(cam.position);
      let show = !o.ghost && !this.finished && !this.photoMode && d > N.nearM && d < N.farM;
      if (show) {
        _screen.set(p.x, p.y + N.liftM, p.z).project(cam);
        show = _screen.z < 1 && Math.abs(_screen.x) < 1.05 && Math.abs(_screen.y) < 1;
      }
      const f = Math.min(1, d / N.farM);
      this.rivalHud.place(i, show, ((_screen.x + 1) / 2) * w, ((1 - _screen.y) / 2) * hgt, 1.05 - 0.4 * f, Math.min(1, (1 - f) * 4));
    });
  }

  /** Returns the timeScale the loop should use next. */
  render(dt: number, alpha: number): number {
    const scale = this.timeFx.update(dt);
    const v = this.vehicle;
    this.visual.updateFromVehicle(v, alpha);
    this.hud.setCatchUp(this.race.running && v.mods.catchUp > CONFIG.draftFx.boostFrom);
    this.showDamage();
    this.hud.setLimitWarning(this.race.running && this.race.limitEdge > CONFIG.boundary.warnM);
    this.visual.setBrake((this.gated.brake > 0.05 && !v.reversing) || this.gated.handbrake);
    this.damageVisual.update(alpha);
    for (let i = 0; i < this.opponents.length; i++) {
      const o = this.opponents[i];
      const m = this.mapCars[i];
      if (!o || !m) continue;
      o.render(alpha, dt * scale);
      this.passBy(i, o);
      m.x = o.position.x;
      m.z = o.position.z;
      m.u = o.u;
    }
    this.placeNames(dt);
    this.stage.visual.extras.update(dt * scale);
    this.stage.visual.features.update(dt * scale);
    this.rankMap();
    this.dust.update(dt * scale, v);
    this.carFx.update(dt * scale, v, this.visual.built.sprung, this.visual.built.exhaust);
    this.driftFx.update(dt * scale, v, this.drift);
    this.rivalFx.update(dt * scale, this.opponents, v.currPos);
    this.stage.visual.roadside.update(dt * scale);
    this.stage.visual.streets.update(dt * scale);
    this.stage.visual.gates.update(dt * scale, this.race.tracker.next, this.race.phase !== 'countdown', this.finished);
    this.ambience2?.update(dt * scale, this.deps.rc.camera.position);
    if (this.line) {
      this.line.mesh.visible = !this.finished && !this.photoMode;
      this.line.update(dt * scale, this.race.progress.s, v.speed);
    }
    this.hud.setNitro(v.nitro, v.boosting, v.boosting || v.nitro > CONFIG.nitro.minToStart);
    this.smoke.update(dt * scale, this.damage, this.visual.root, v.vel);
    this.visual.setInterior(this.deps.rig.mode !== 'incar');
    const hoodLoose = this.deps.rig.mode === 'incar' && this.damage.parts.hood.state === 'hanging';
    this.hoodOverlay.update(hoodLoose, hoodLoose ? this.damageVisual.hoodOpen() : 0, v.setup.look.primary);
    this.camTarget.speed = Math.abs(v.speed);
    this.drawTow(dt * scale);
    this.camTarget.tow = this.slip.show;
    this.camTarget.kick = this.slip.punch;
    this.deps.rig.update(dt, this.camTarget);
    this.streaks.update(dt, this.deps.rc.camera.position, v.vel, this.speedFeel, Math.max(this.slip.show * 0.7, this.slip.punch));
    const p = this.visual.root.position;
    this.deps.rc.followShadow(p.x, p.y, p.z);
    this.ensureSound();
    this.carSound?.update(v, !this.paused, this.slip.show, this.slip.punch);
    this.ambience();
    if (!this.film) this.drawWeather(dt * scale); // the film does it once its camera stands
    if (this.ghostCar) {
      const lap = this.opts.ghost === 'lap';
      const t = this.race.phase === 'countdown' ? 0 : lap ? (this.race.ticks - this.lapStartTicks + alpha) * STEP * 1000 : (this.sinceGo + alpha) * STEP * 1000;
      this.ghostCar.update(t);
      if (this.photoMode) this.ghostCar.root.visible = false;
    }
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
    hc.gear = v.reversing ? -1 : v.gear; // R only when reverse is in, not when a knock pushes the car back
    hc.rpmNorm = v.rpmNorm;
    this.showDrift(dt);
    this.hud.setTime(this.race.timeMs);
    this.hud.update(dt, hc, this.race.progress.s);
    const mv = this.mapView;
    mv.x = hc.x;
    mv.z = hc.z;
    mv.fx = hc.fx;
    mv.fz = hc.fz;
    mv.speed = hc.speed;
    mv.s = this.race.progress.s;
    mv.u = this.playerU;
    mv.nextGate = this.finished ? this.stage.physics.data.gates.length - 1 : this.race.tracker.next;
    this.hud.map.update(dt, mv);
    const st = this.runStats.stats;
    const mul = CONFIG.economy.tierMul[this.stage.params.def.tier - 1] ?? 1;
    this.hud.setBonus(this.hasRealRivals ? leadCoins(st.leadS) * mul : null, CONFIG.economy.cleanCoins * mul, cleanRun(st));
    this.updatePosition(dt);
    if (!this.finished && this.race.running) this.coDriver.update(this.stage.physics.data.notes, this.race.progress.s, v.speed);
    if (this.finishShowIn >= 0) this.finishShowIn -= dt;
    const p2 = this.pending;
    if (p2 && !this.reported && this.finishShowIn < 0 && (this.opponents.length === 0 || p2.won !== null)) {
      this.reported = true;
      p2.rivals = this.opponents.map((o, i) => {
        const id = this.opts.opponents[i]?.grudge?.id;
        return { ...(id ? { id } : {}), name: o.name, carId: o.setup.carId, primary: o.setup.look.primary, secondary: o.setup.look.secondary, number: o.setup.look.raceNumber, u: o.u, finishMs: o.finished ? o.finishMs : -1 };
      });
      p2.grudges = this.meet.map((m) => {
        const o = this.opponents[m.i];
        const beat = !o?.finished || o.finishTick > this.playerFinishTick + this.race.penaltyTicks;
        return { id: m.id, gave: m.gave, took: m.took, beat, stole: beat && p2.won === true && this.playerFinishTick * STEP - m.passS < CONFIG.grudge.stealS };
      });
      this.hooks.onFinish(p2);
    }
    return scale;
  }

  /** Rain, light, lamps: after the camera has moved. */
  private drawWeather(dt: number): void {
    const set = (c: LitCar, o: THREE.Object3D, speed: number, brake: boolean): void => {
      const e = o.matrixWorld.elements;
      o.updateMatrixWorld();
      const l = Math.hypot(e[0] ?? 1, e[2] ?? 0) || 1;
      c.x = e[12] ?? 0;
      c.y = e[13] ?? 0;
      c.z = e[14] ?? 0;
      c.fx = (e[0] ?? 1) / l;
      c.fz = (e[2] ?? 0) / l;
      c.slope = Math.max(-0.6, Math.min(0.6, (e[1] ?? 0) / l));
      c.speed = speed;
      c.brake = brake;
      c.visible = o.visible;
    };
    const eye = this.deps.rc.camera.position;
    const me = this.litCars[0];
    if (me) set(me, this.visual.root, this.vehicle.speed, this.gated.brake > 0.05);
    this.opponents.forEach((o, i) => {
      const c = this.litCars[i + 1];
      if (!c) return;
      const root = o.root;
      if (root) {
        set(c, root, o.vehicle?.speed ?? 0, o.braking);
        o.detail(Math.hypot(c.x - eye.x, c.z - eye.z));
      } else c.visible = false;
    });
    const w = this.weather;
    const v = this.vehicle;
    w.update(dt, v.vel, this.stage.physics.data.zones, this.race.progress.s, this.litCars);
    this.weatherSound?.update(dt, !this.paused, w.tunnel, Math.abs(v.speed), v.water);
    if (w.thunderIn >= 0) {
      w.thunderIn -= dt;
      if (w.thunderIn < 0 && !this.paused) this.weatherSound?.thunder();
    }
  }

  /** 0..1 strength of the speed effects (streaks, edge blur); 0 with "reduce motion". */
  get speedFeel(): number {
    if (this.deps.settings.reduceMotion || this.photoMode || this.finished) return 0;
    return Math.min(1, speedLevel(this.vehicle.vel.length()) + 0.25 * this.slip.show + 0.35 * Math.max(this.camTarget.boost, this.slip.punch));
  }

  /** The air behind the car ahead, as strong as the tow it gives, and the wave of a catch-up boost. */
  private drawTow(dt: number): void {
    const o = this.opponents[this.tow.car - 1];
    const racing = this.race.running && !this.finished;
    this.slip.calm = this.deps.settings.reduceMotion;
    this.towView.lead = racing && o ? o.root : null;
    this.towView.leadHalfLen = o ? getCarDef(o.setup.carId).cfg.dims.hx : 2;
    this.towView.level = racing ? this.vehicle.mods.draft : 0;
    this.towView.hint = racing ? this.tow.hint : 0;
    this.towView.boost = racing ? this.vehicle.mods.catchUp : 0;
    if (!this.slip.update(dt, this.towView)) return;
    if (!this.slip.calm) this.hud.pulseCatchUp();
    this.deps.audio.catchUp();
  }

  /** A rival going past close by: whoosh. */
  private passBy(i: number, o: Opponent): void {
    const side = Math.sign(o.u - this.playerU);
    const was = this.passSide[i] ?? 0;
    this.passSide[i] = side;
    const F = CONFIG.speedFx;
    if (was === 0 || side === was || this.finished) return;
    if (o.position.distanceTo(this.vehicle.currPos) > F.passM) return;
    const rel = Math.abs(o.speed - this.vehicle.speed);
    if (rel > F.passMinRel) this.deps.audio.whoosh(Math.min(1, 0.4 + rel / 15), Math.max(-0.8, Math.min(0.8, (o.lateral - this.race.progress.hit.lateral) / 3)));
  }

  private ambience(): void {
    if (!this.carSound) return;
    const p = this.vehicle.currPos;
    const crowd = Math.max(0, 1 - this.stage.visual.crowd.distance(p.x, p.z) / CONFIG.crowd.cheerM);
    let near: Opponent | null = null;
    let best = Infinity;
    for (const o of this.opponents) {
      const d = o.position.distanceTo(p);
      if (o.ghost || d >= best) continue;
      best = d;
      near = o;
    }
    if (near) {
      const cam = this.deps.rc.camera;
      const m = this.nearRival;
      m.carId = near.setup.carId;
      m.distance = best;
      m.rev = near.rev;
      m.throttle = near.throttle;
      // Right of the camera = the first column of its matrix
      const e = cam.matrixWorld.elements;
      m.pan = ((near.position.x - cam.position.x) * (e[0] ?? 1) + (near.position.z - cam.position.z) * (e[2] ?? 0)) / 9;
    }
    this.carSound.ambience(crowd, near ? this.nearRival : null, !this.paused);
  }

  /** Pause / resume (pause menu, crash dialog, ads): silences the engine and the co-driver. */
  setPaused(on: boolean, report = true): void {
    this.paused = on;
    if (on) {
      this.carSound?.silence();
      this.coDriver.reset(this.race.progress.s);
      if (report) this.deps.platform.gameplayStop();
    } else if (!this.finished) {
      this.deps.platform.gameplayStart();
    }
  }

  private resetRun(): void {
    const g = this.grid;
    this.vehicle.reset(g);
    if (this.opts.damageStart) this.damage.restore(this.opts.damageStart);
    else this.damage.reset();
    this.damageVisual.reset();
    this.skid.clear();
    this.dust.clear();
    this.smoke.clear();
    this.timeFx.reset();
    this.race.reset();
    this.runStats.reset();
    this.recorder.reset();
    this.lapRecorder.reset();
    this.bestLapRecorder.reset();
    this.bestLapTicks = Infinity;
    this.lapStartTicks = 0;
    this.sinceGo = 0;
    this.finishShowIn = -1;
    this.pending = null;
    this.reported = false;
    this.playerFinishTick = -1;
    this.lastCrashTick = Number.NEGATIVE_INFINITY;
    for (const o of this.opponents) o.reset();
    this.race.progress.update(g.pos.x, g.pos.z);
    this.lastS = this.race.progress.s;
    this.playerU = this.lastS;
    this.coDriver.reset();
    this.hud.setTime(0);
    this.hud.setCheckpoint(0, this.stage.physics.data.gates.length, 0, this.stage.params.def.laps);
    this.hud.setLegacyGhost(this.ghost?.legacy ?? false);
    this.carFx.clear();
    this.driftFx.clear();
    this.rivalFx.clear();
    this.slip.clear();
    this.drift.reset();
    this.hud.drift.clear();
    this.visual.motion.reset();
    this.stage.visual.roadside.reset();
    this.stage.visual.streets.reset();
    this.stage.visual.gates.reset();
    this.stage.visual.extras.reset();
    this.eggFound = false;
    for (const m of this.meet) Object.assign(m, { gave: 0, took: 0, knockT: -999, ahead: true, passS: -999, chaseS: 0, chasedT: -999, cueT: -999, styleT: -999, onPath: false });
    this.quietS = 0;
    this.crashed = false;
    this.endSaid = false;
    this.bangT = -999;
    this.rivalHud.hush();
    this.slingT = 0;
    this.vehicle.mods.draft = 0;
    this.vehicle.mods.catchUp = 0;
    this.vehicle.mods.hold = 0;
    this.vehicle.mods.ease = 0;
    this.vehicle.mods.tight = 1;
    this.vehicle.mods.pullMax = Infinity;
    this.leaderU = this.lastS;
    this.camTarget.accel = 0;
    this.camTarget.yawRate = 0;
    this.camTarget.rough = 0;
    this.camTarget.boost = 0;
    this.camTarget.turn = 0;
    this.camTarget.slide = 0;
    this.camTarget.air = 0;
    this.lastDent = Number.NEGATIVE_INFINITY;
    this.vehicle.nitro = 1;
    this.vehicle.easy = this.deps.settings.handling === 'easy';
    this.visual.repair();
    if (this.opts.damageStart) {
      const w = (id: 'hood' | 'bumperR' | 'doorL' | 'doorR'): number => 1 - (this.damage.parts[id].health / 100);
      this.visual.dents.wear(w('hood'), w('bumperR'), w('doorL'), w('doorR'));
    }
    this.lastSpeed = 0;
    this.passSide.fill(0);
    this.posHold = 0;
    this.shownPos = 0;
    this.hud.setDraft(false, 0);
    this.ghostCar?.update(0);
    this.visual.updateFromVehicle(this.vehicle, 1);
    for (const o of this.opponents) o.render(1);
    this.deps.rig.snap();
    this.paused = false;
    this.deps.platform.gameplayStart();
  }

  /** Restart: reset bodies, ticks, FX. No asset reload, no rebuild (< 1 s). */
  restart(): void {
    if (!this.finished && this.race.phase !== 'countdown') {
      this.restarts++;
      track('stage_restart', { stageId: this.stageId, atPercent: this.progressPercent });
    }
    if (this.tutorial && !this.tutorial.skipped && !this.deps.save.data.tutorialDone) {
      this.tutorial.reset();
    } else if (this.tutorial) {
      this.tutorialOverlay?.dispose();
      this.tutorialOverlay = null;
      this.tutorial = null;
    }
    // A new PB may have been saved: race against it.
    const key = this.ghostKey();
    const b64 = this.deps.save.data.ghosts[key];
    if (this.opts.ghost !== 'none' && b64 && b64 !== this.ghostB64) this.loadGhost();
    this.resetRun();
  }

  get skidQuads(): number {
    return this.skid.quadCount;
  }

  dispose(): void {
    this.deps.platform.gameplayStop();
    this.coDriver.reset();
    this.carSound?.dispose();
    this.deps.damage.remove(this.damage);
    this.damageVisual.dispose();
    this.damage.dispose();
    this.hoodOverlay.dispose();
    this.dust.dispose();
    this.smoke.dispose();
    this.carFx.dispose();
    this.driftFx.dispose();
    this.rivalFx.dispose();
    this.ambience2?.dispose();
    this.weather.dispose();
    this.weatherSound?.dispose();
    this.line?.dispose();
    this.streaks.dispose();
    this.slip.dispose();
    this.skid.dispose();
    this.visual.dispose();
    this.vehicle.dispose();
    for (const o of this.opponents) o.dispose();
    this.ghostCar?.dispose();
    this.hud.dispose();
    this.tutorialOverlay?.dispose();
  }
}

/** Storage key of a loop's best-lap ghost. */
export function lapGhostKey(stageId: string): string {
  return `${stageId}#lap`;
}

export type { Pose };
