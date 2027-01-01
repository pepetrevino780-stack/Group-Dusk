// A Challenge AI car (CLAUDE.md section 13.6). Within the simulation bubble (150 m of the player)
// it is a full Rapier vehicle driven by the AutoDriver; farther away it moves kinematically along
// its racing line at profile speed (same mistake model). Switching matches pose and speed, so
// there is no visible pop. Ghost rivals (tiers 1-2) are kinematic only and translucent.
// Progress / finish are measured along the stage (AI cars do not trigger gate sensors).
import * as THREE from 'three';
import { CONFIG } from '../../config';
import type { PhysicsWorld } from '../../core/physics';
import { emptyInput } from '../../core/input';
import { Vehicle, type Pose } from '../../car/vehicle';
import { getCarDef, rideHeight } from '../../car/carDefs';
import { CarVisual } from '../../car/carVisual';
import { TranslucentCar } from '../../car/translucentCar';
import { ProgressTracker } from '../../stage/progress';
import { makePose, type StagePhysics } from '../../stage/stagePhysics';
import { terrainHeightAt } from '../../stage/terrain';
import { ticksToMs } from '../medals';
import type { CarSetup, InputState } from '../../types';
import { hashCombine } from '../../core/rng';
import { makeRoadHit } from '../../stage/roadIndex';
import { sideSpeeds, type SideRoad } from '../../stage/sideRoads';
import { roadSteer } from '../steerHelp';
import { sampleAtDist } from '../../stage/stageGen';
import { DustFx } from '../../fx/dust';
import { catchUp, draftStep, rubberBand } from './pack';
import { behindAssist, biorhythm, type Rival } from '../challenge';
import type { AutoDriver, CarKinematics } from './driver';
import type { KinematicRunner } from './kinematic';
import { brakeDecel, makeAutoDriver, makeKinematic, flatPace, planDriver, topSpeed, type AiPlan } from './aiSetup';
import { wantsNitro } from './craft';
import { DriftPilot } from './driftPilot';

const C = CONFIG.challenge;
const STEP = CONFIG.physics.step;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _t = new THREE.Vector3();
const _u = new THREE.Vector3();
const _r = new THREE.Vector3();

export interface OpponentOptions {
  pw: PhysicsWorld;
  stage: StagePhysics;
  scene: THREE.Scene;
  rival: Rival;
  setup: CarSetup;
  /** How much of its grip he uses: his skill. The car itself comes from `setup`. */
  gripUse: number;
  tier: number;
  seed: number;
  /** Ghost rival: kinematic only, translucent, no contact. */
  ghost: boolean;
  /** Part of a pack: eases off when far ahead, pushes when far behind. */
  rubber?: boolean;
  /** Chance of taking each alternative path. */
  explore?: number;
  /** Share of the bends made for it that he slides through (default 0.5). */
  drift?: number;
  /** May use nitro (default yes). */
  nitro?: boolean;
  /** Dust density (0 = no dust). */
  dust?: number;
  /** Grid slot (start pose). */
  grid: Pose;
}

export class Opponent {
  readonly name: string;
  readonly setup: CarSetup;
  readonly ghost: boolean;
  readonly vehicle: Vehicle | null;
  private readonly visual: CarVisual | null;
  private readonly ghostVisual: TranslucentCar | null;
  private readonly o: OpponentOptions;
  private readonly plan: AiPlan;
  private readonly driver: AutoDriver;
  private readonly kin: KinematicRunner;
  private readonly progress: ProgressTracker;
  private readonly input: InputState = emptyInput();
  private readonly kinState: CarKinematics = { x: 0, z: 0, fx: 1, fz: 0, speed: 0, slip: 0 };
  mode: 'full' | 'kinematic';
  /** Distance along the stage, unwrapped over laps (m). */
  u = 0;
  private lastS = 0;
  /** Race tick at the finish line, -1 = not finished. */
  finishTick = -1;
  private readonly finishU: number;
  private stuckTicks = 0;
  /** Progress check: distance and tick at the last look. */
  private markU = 0;
  private markTick = 0;
  private assist = 0;
  // Interpolated kinematic pose
  private readonly prevPos = new THREE.Vector3();
  private readonly currPos = new THREE.Vector3();
  private readonly prevQuat = new THREE.Quaternion();
  private readonly currQuat = new THREE.Quaternion();
  private kinSteer = 0;
  /** Pack racing: current sideways shift and speed limit (set by setPack each tick). */
  private shift = 0;
  private cap = Infinity;
  private readonly dust: DustFx | null = null;
  private readonly pose: Pose = makePose();
  /** Alternative path it is on, and those it takes this race (lap by lap). */
  private path: SideRoad | null = null;
  private pathSpeed: Float32Array | null = null;
  private readonly pathHit = makeRoadHit();
  pathsTaken = 0;
  /** The path it last took or gave up (with the lap), so it is not tried twice. */
  private pathKey = -1;
  /** Pace change from its driving style (session), and nitro held ready for a pass. */
  tempo = 1;
  burst = false;
  /** Keeps its nitro for the end (Greta). */
  saving = false;
  /** Cars around it (session, every tick). */
  readonly near = { ahead: Infinity, behind: Infinity };
  private readonly pilot: DriftPilot | null;
  /** Its top speed without nitro, as he drives it (m/s). */
  private readonly vmax: number;
  /** Its chassis rides this far above the road. */
  private readonly ride: number;
  /** Nitro beyond the simulation bubble. */
  private kinTank = 1;
  private kinBoost = false;
  private freeS = 0;
  private pauseS = 0;
  /** How often and how long it burnt nitro (tests). */
  boosts = 0;
  boostS = 0;

  constructor(o: OpponentOptions) {
    this.o = o;
    this.name = o.rival.name;
    this.setup = o.setup;
    this.ghost = o.ghost;
    const d = o.stage.data;
    const pace = o.gripUse * (o.ghost ? 1 : CONFIG.ai.racePace);
    this.ride = rideHeight(getCarDef(o.setup.carId));
    this.plan = planDriver(d, o.setup, { gripUse: pace, topMs: CONFIG.ai.noLimitMs, personality: o.rival.personality, seed: o.seed });
    this.vmax = topSpeed(o.setup) * flatPace(pace);
    // The far-away runner takes the same bends without the slides
    this.pilot = o.ghost ? null : new DriftPilot(d, this.plan, o.setup, o.drift ?? 0.5, o.seed, brakeDecel(d, o.setup));
    this.driver = makeAutoDriver(this.plan, o.setup);
    this.kin = makeKinematic(this.plan, pace);
    this.progress = new ProgressTracker(o.stage.index);
    const finishS = d.dist[d.gates[d.gates.length - 1] ?? d.count - 1] ?? d.lengthM;
    this.finishU = finishS + (d.closed ? d.lengthM * (d.params.def.laps - 1) : 0);
    if (o.ghost) {
      this.vehicle = null;
      this.visual = null;
      this.ghostVisual = new TranslucentCar(o.setup, 'rival');
      o.scene.add(this.ghostVisual.root);
      this.mode = 'kinematic';
    } else {
      this.vehicle = new Vehicle({ world: o.pw.world, surfaces: o.pw.surfaces, setup: o.setup, spawn: o.grid, isAI: true, easy: true, stageGripMul: d.params.gripMul ?? 1, waterAt: o.stage.waterAt });
      this.visual = new CarVisual(o.setup.carId, o.setup.look, true);
      o.scene.add(this.visual.root);
      this.ghostVisual = null;
      if (o.dust) {
        this.dust = new DustFx(o.scene, o.dust, true);
        this.dust.biome = d.params.def.biome;
        this.dust.wet = CONFIG.weather[d.params.weather ?? 'clear'].wet > 0.5;
      }
      this.mode = 'full';
    }
    this.reset();
  }

  get finished(): boolean {
    return this.finishTick >= 0;
  }

  get finishMs(): number {
    return this.finished ? ticksToMs(this.finishTick) : -1;
  }

  /** World position (for the bubble test and the HUD strip). */
  get position(): THREE.Vector3 {
    return this.mode === 'full' && this.vehicle ? this.vehicle.currPos : this.currPos;
  }

  get speed(): number {
    return this.mode === 'full' && this.vehicle ? this.vehicle.speed : this.kin.v;
  }

  /** Offset from the centre line (m, + = right). */
  /** Engine for the sound: 0 idle .. 1 red line. Kinematic cars fake it from their speed. */
  get rev(): number {
    if (this.mode === 'full' && this.vehicle) return this.vehicle.rpmNorm;
    return 0.35 + ((Math.abs(this.speed) / 11) % 1) * 0.55;
  }

  get throttle(): number {
    return this.mode === 'full' ? this.input.throttle : 0.8;
  }

  get lateral(): number {
    if (this.mode === 'full') return this.progress.hit.lateral;
    return this.lineOffset + this.shift;
  }

  /** Racing line offset where the car is now. */
  get lineOffset(): number {
    return this.plan.line.offset[this.progress.sample] ?? 0;
  }

  get halfRoad(): number {
    return (this.o.stage.data.width[this.progress.sample] ?? 6) / 2;
  }

  /** Tightest curvature over the next moments (1/m, + = left). */
  get curvAhead(): number {
    const c = this.plan.line.curvature;
    const n = this.o.stage.data.count;
    const len = Math.round((8 + this.speed * CONFIG.pack.curvLookS) / CONFIG.stage.sampleM);
    let best = 0;
    for (let k = 0; k <= len; k += 3) {
      const i = this.progress.sample + k;
      const v = c[this.o.stage.data.closed ? i % n : Math.min(n - 1, i)] ?? 0;
      if (Math.abs(v) > Math.abs(best)) best = v;
    }
    return best;
  }

  /** The same as the pack sees it: a share of what counts as a tight corner on this kind of stage. */
  get bendAhead(): number {
    return this.curvAhead * (this.o.stage.data.params.course ? CONFIG.pack.tightCurv / CONFIG.pack.courseTightCurv : 1);
  }

  get sample(): number {
    return this.progress.sample;
  }

  /** Out on an alternative path. */
  get onPath(): boolean {
    return this.path !== null;
  }

  get aggression(): number {
    return this.o.rival.personality.aggression;
  }

  /** Slipstream (session). */
  setDraft(tow: boolean): void {
    if (this.vehicle) this.vehicle.mods.draft = draftStep(this.vehicle.mods.draft, tow, STEP);
  }

  /** Pack decision for this tick (session): the shift is approached at a limited rate. */
  setPack(shift: number, cap: number): void {
    const max = CONFIG.pack.shiftRate * STEP;
    this.shift += Math.max(-max, Math.min(max, shift - this.shift));
    this.cap = cap;
  }

  reset(): void {
    this.path = null;
    this.pathsTaken = 0;
    this.pathKey = -1;
    this.tempo = 1;
    this.burst = false;
    this.saving = false;
    this.pilot?.reset();
    this.kinTank = 1;
    this.kinBoost = false;
    this.freeS = 0;
    this.pauseS = 0;
    this.boosts = 0;
    this.boostS = 0;
    if (this.vehicle) this.vehicle.nitro = 1;
    this.shift = 0;
    this.cap = Infinity;
    this.dust?.clear();
    this.visual?.motion.reset();
    const g = this.o.grid;
    const d = this.o.stage.data;
    this.finishTick = -1;
    this.stuckTicks = 0;
    this.markTick = 0;
    this.assist = 0;
    this.progress.reset(d.spawnIndex);
    this.progress.update(g.pos.x, g.pos.z);
    this.lastS = this.progress.s;
    this.u = this.lastS;
    this.driver.reset();
    this.driver.relocate(g.pos.x, g.pos.z);
    this.kin.set(this.plan.line.s[this.progress.sample] ?? 0, 0);
    if (this.vehicle) {
      this.vehicle.setActive(true);
      this.vehicle.reset(g);
      this.mode = 'full';
      this.visual?.updateFromVehicle(this.vehicle, 1);
    } else {
      this.kinematicPose();
      this.prevPos.copy(this.currPos);
      this.prevQuat.copy(this.currQuat);
      this.ghostVisual?.teleported();
    }
  }

  savePrev(): void {
    if (this.mode === 'full') this.vehicle?.savePrev();
    this.prevPos.copy(this.currPos);
    this.prevQuat.copy(this.currQuat);
  }

  /**
   * Before world.step. raceTicks: the race timer; running: after GO; player: the player's
   * position and progress (bubble + hidden assist); fullSlots: may this car use full physics.
   */
  fixedUpdate(running: boolean, raceTicks: number, playerPos: THREE.Vector3, playerU: number, fullSlot: boolean, leaderU = playerU): void {
    const tS = raceTicks * STEP;
    const d = this.o.stage.data;
    // Speed multiplier: biorhythm (+ the hidden tier 1-2 assist when far ahead). v ~ sqrt(mu).
    const ahead = this.u - playerU;
    if (this.assist === 0 && ahead > 0) {
      const aheadS = ahead / Math.max(10, this.speed);
      this.assist = behindAssist(this.o.tier, aheadS);
    }
    const grip = biorhythm(this.o.gripUse * (1 + this.assist), tS);
    let speedMul = Math.sqrt(grip / this.o.gripUse);
    const band = this.o.rubber ? rubberBand(ahead) : 1;
    speedMul *= band * this.tempo;
    // Letting off shows on the straights too; nobody gets a faster car out of it
    const top = this.vmax * Math.min(1, band) * Math.min(1, this.tempo);
    // Behind the leader: the same engine help the player gets.
    const help = running && !this.finished && !this.ghost ? catchUp(leaderU - this.u) : 0;
    if (this.vehicle) this.vehicle.mods.catchUp = help;
    if (this.mode !== 'full') speedMul *= 1 + CONFIG.catchUp.vmaxAdd * 0.5 * help;
    // Bubble with hysteresis.
    if (this.vehicle && !this.finished) {
      const dist = this.position.distanceTo(playerPos);
      if (this.mode === 'full' && (dist > C.bubbleM + C.bubbleHysteresisM || !fullSlot)) this.toKinematic();
      else if (this.mode === 'kinematic' && dist < C.bubbleM && fullSlot) this.toFull();
    }
    if (this.mode === 'full' && this.vehicle) {
      const v = this.vehicle;
      const k = this.kinState;
      const q = v.currQuat;
      k.x = v.currPos.x;
      k.z = v.currPos.z;
      const fx = 1 - 2 * (q.y * q.y + q.z * q.z);
      const fz = 2 * (q.x * q.z - q.w * q.y);
      const fl = Math.hypot(fx, fz) || 1;
      k.fx = fx / fl;
      k.fz = fz / fl;
      k.speed = v.speed;
      k.slip = Math.max(v.wheelSlip[2] ?? 0, v.wheelSlip[3] ?? 0);
      this.driver.speedMul = speedMul;
      this.driver.lateral = this.shift;
      const wasOn = v.boosting;
      this.driver.speedCap = Math.min(this.cap, wasOn || top >= this.vmax * 0.999 && this.vmax >= topSpeed(this.o.setup) * 0.999 ? Infinity : top);
      this.driver.update(k, STEP, this.input);
      if (running && !this.finished) this.followPath(k, speedMul);
      if (running && !this.finished && !this.path && this.pilot) {
        const lap = d.closed ? Math.floor(this.u / d.lengthM) : 0;
        this.pilot.update(k, v, this.driver.index, lap, this.driver.lineError, this.cap === Infinity, this.input);
      }
      this.input.boost = running && !this.finished && !this.pilot?.sliding && this.input.throttle > (wasOn ? 0 : 0.2) && this.input.brake === 0 && this.wants(v.nitro, wasOn, v.speed, tS, leaderU, raceTicks);
      if (!running) {
        this.input.throttle = 0;
        this.input.brake = 0;
        this.input.handbrake = true;
      } else if (this.finished) {
        this.input.throttle = 0;
        this.input.brake = v.speed > CONFIG.race.finishStopSpeed ? CONFIG.race.finishBrake : 0;
        this.input.handbrake = v.speed <= CONFIG.race.finishStopSpeed;
      }
      v.fixedUpdate(this.input, STEP);
      if (v.boosting) {
        if (!wasOn) this.boosts++;
        this.boostS += STEP;
      }
    } else if (running) {
      if (!this.finished || this.kin.v > 0.1) {
        // The same tank and the same rules, without the physics
        const N = CONFIG.nitro;
        this.kinBoost = !this.finished && !this.ghost && this.wants(this.kinTank, this.kinBoost, this.kin.v, tS, leaderU, raceTicks);
        this.kinTank = Math.max(0, Math.min(1, this.kinTank + (this.kinBoost ? -STEP / N.tankS : STEP / N.refillS)));
        this.kin.step(STEP, this.finished ? 0 : speedMul, Math.min(this.cap, top * (this.kinBoost ? N.vmaxMul : 1)), this.vmax * (this.kinBoost ? N.vmaxMul * 1.15 : 1.02));
        if (this.finished) this.kin.v = Math.max(0, this.kin.v - CONFIG.race.finishBrake * 9.81 * STEP);
      }
      this.kinematicPose();
    }
  }

  /** Nitro now? The same tank as the player's, and the reasons a good driver has. */
  private wants(tank: number, burning: boolean, speed: number, tS: number, leaderU: number, tick: number): boolean {
    if (this.o.nitro === false) return false;
    if (tick % 3 === 0) this.freeS = this.freeRoad(speed * CONFIG.craft.gain[burning ? 1 : 0]);
    this.pauseS = burning ? CONFIG.craft.pauseS : Math.max(0, this.pauseS - STEP);
    if (!burning && this.pauseS > 0) return false;
    return wantsNitro({
      tank,
      burning,
      speed,
      vmax: this.vmax,
      t: tS,
      freeS: this.freeS,
      ahead: this.near.ahead,
      behind: this.near.behind,
      toLeader: Math.max(0, leaderU - this.u),
      toFinishM: this.finishU - this.u,
      blocked: this.cap !== Infinity,
      aggression: this.aggression,
      saving: this.saving,
      burst: this.burst,
    });
  }

  /** Seconds at this speed until a bend asks for less. */
  private freeRoad(speed: number): number {
    const mul = this.path ? 1 : this.driver.speedMul;
    const P = this.path && this.pathSpeed ? this.pathSpeed : this.plan.profile;
    const n = this.path ? P.length : this.o.stage.data.count;
    const from = this.path ? this.pathHit.i : this.mode === 'full' ? this.driver.index : this.kin.index;
    const wrap = !this.path && this.o.stage.data.closed;
    const v = Math.max(8, speed);
    for (let q = 0; q < 170; q += 2) {
      const i = from + q;
      if (!wrap && i >= n) return this.path ? (q * CONFIG.stage.sampleM) / v : 9;
      if ((P[wrap ? i % n : i] ?? 0) * mul < v) return (q * CONFIG.stage.sampleM) / v;
    }
    return 9;
  }

  /** Leaves the main road for an alternative path, drives it, and comes back. Overwrites the input. */
  private followPath(k: CarKinematics, speedMul: number): void {
    const P = CONFIG.rivalPaths;
    const s = this.progress.s;
    if (!this.path) {
      const chance = this.o.explore ?? 0;
      if (chance <= 0) return;
      const sides = this.o.stage.sides;
      for (let i = 0; i < sides.length; i++) {
        const p = sides[i];
        if (!p || s < p.def.from - P.enterM || s > p.def.from + P.enterM) continue;
        const lap = Math.floor(this.u / this.o.stage.data.lengthM);
        const key = lap * 100 + i;
        if (key === this.pathKey) continue;
        if ((hashCombine(this.o.seed, i * 31 + lap * 7 + 1) % 1000) / 1000 >= chance) continue;
        this.path = p;
        this.pathKey = key;
        this.pathSpeed = sideSpeeds(p.line, P.latAcc * (this.o.stage.data.params.gripMul ?? 1) * CONFIG.surfaceGrip[p.chunk.surface] * CONFIG.grounds[p.chunk.ground].grip / CONFIG.surfaceGrip.gravel, P.brake, P.speed[0], P.speed[1]);
        // Back on the main road at a speed its next bend allows
        const L = p.line;
        const main = this.o.stage.data;
        const back = sampleAtDist(main, p.def.to);
        let cap = this.plan.profile[back] ?? Infinity;
        // He comes back somewhere on the road, not on the racing line: the bend itself has to be slow enough
        const lat = P.latAcc * P.backLat * (main.params.gripMul ?? 1);
        for (let j = 0; j * CONFIG.stage.sampleM < P.backLookM; j++) {
          const at = main.closed ? (back + j) % main.count : Math.min(main.count - 1, back + j);
          cap = Math.min(cap, Math.sqrt(lat / Math.max(1e-4, Math.abs(main.curvature[at] ?? 0)) + 2 * P.brake * j * CONFIG.stage.sampleM));
        }
        for (let q = L.count - 1; q >= 0; q--) {
          this.pathSpeed[q] = Math.min(this.pathSpeed[q] ?? cap, cap);
          cap = Math.sqrt(cap * cap + 2 * P.brake * CONFIG.stage.sampleM);
        }
        this.pathsTaken++;
        break;
      }
    }
    const p = this.path;
    if (!p) return;
    if (s > p.def.to - P.leaveM || s < p.def.from - P.enterM * 3 || !p.index.nearest(k.x, k.z, 40, this.pathHit)) {
      this.leavePath();
      return;
    }
    // Knocked off it, or spun round: back to the main road.
    const i3 = this.pathHit.i * 3;
    if (this.pathHit.dist > P.lostM || k.fx * (p.line.tan[i3] ?? 1) + k.fz * (p.line.tan[i3 + 2] ?? 0) < P.lostDot) {
      this.leavePath();
      return;
    }
    const inp = this.input;
    inp.steer = roadSteer(p.line, this.pathHit.i, 0, { x: k.x, z: k.z, fx: k.fx, fz: k.fz, speed: k.speed, maxYaw: this.vehicle?.maxYaw ?? 1 });
    const look = Math.min(p.line.count - 1, this.pathHit.i + Math.round((k.speed * P.lookS) / CONFIG.stage.sampleM));
    const target = (this.pathSpeed?.[look] ?? P.speed[0]) * speedMul;
    inp.throttle = k.speed < target ? 1 : 0;
    inp.brake = k.speed > target + 3 ? 0.7 : 0;
    inp.handbrake = false;
  }

  private leavePath(): void {
    if (!this.path) return;
    this.path = null;
    this.shift = 0;
    const v = this.vehicle;
    if (v) this.driver.relocate(v.currPos.x, v.currPos.z);
  }

  /** After world.step: progress, finish, stuck / off-track respawn. */
  postPhysics(raceTicks: number, running: boolean): void {
    const d = this.o.stage.data;
    if (this.mode === 'full' && this.vehicle) {
      const v = this.vehicle;
      v.captureCurrent();
      this.visual?.tickMotion(v, STEP);
      this.progress.update(v.currPos.x, v.currPos.z);
      let ds = this.progress.s - this.lastS;
      if (d.closed) {
        if (ds < -d.lengthM / 2) ds += d.lengthM;
        else if (ds > d.lengthM / 2) ds -= d.lengthM;
      }
      this.lastS = this.progress.s;
      this.u += ds;
      if (running && !this.finished) {
        this.stuckTicks = Math.abs(v.speed) < CONFIG.race.aiStuckSpeed ? this.stuckTicks + 1 : 0;
        // Wedged against a tree: moving a little, getting nowhere.
        let wedged = false;
        if (this.markTick === 0 || raceTicks - this.markTick >= CONFIG.pack.stuckS / STEP) {
          wedged = this.markTick > 0 && this.u - this.markU < CONFIG.pack.stuckM;
          this.markU = this.u;
          this.markTick = raceTicks;
        }
        const ground = terrainHeightAt(this.o.stage.terrain, v.currPos.x, v.currPos.z);
        const fell = v.currPos.y < ground - CONFIG.race.fallThroughM || this.o.stage.sunk(v.currPos.x, v.currPos.y, v.currPos.z);
        if (fell || wedged || (this.path === null && this.progress.edge > CONFIG.race.offTrackM) || v.events.autoRight || this.stuckTicks >= Math.round(CONFIG.race.aiStuckS / STEP)) {
          this.respawnOnLine();
        }
      }
    } else {
      // Kinematic: the stage sample under the line position.
      const i = this.kin.index;
      const lap = this.kin.lap;
      this.u = (d.dist[i] ?? 0) + lap * d.lengthM;
      this.progress.sample = i;
      this.progress.s = d.dist[i] ?? 0;
      this.lastS = this.progress.s;
    }
    if (running && !this.finished && this.u >= this.finishU) this.finishTick = raceTicks;
  }

  /** Back on the racing line a little behind, at rest (AI respawn). */
  private respawnOnLine(): void {
    const v = this.vehicle;
    if (!v) return;
    this.path = null;
    this.shift = 0;
    const d = this.o.stage.data;
    const back = Math.round(CONFIG.challenge.respawnBackM / CONFIG.stage.sampleM);
    let i = this.progress.sample - back;
    if (d.closed) i = ((i % d.count) + d.count) % d.count;
    else i = Math.max(0, i);
    this.linePose(i, 0, this.pose);
    v.respawn(this.pose);
    this.stuckTicks = 0;
    this.markTick = 0; // the progress check starts over
    this.driver.relocate(v.currPos.x, v.currPos.z);
    this.progress.update(v.currPos.x, v.currPos.z);
  }

  private toKinematic(): void {
    const v = this.vehicle;
    if (!v) return;
    this.path = null; // too far away to see: back on the main road
    const lap = Math.max(0, Math.floor(this.u / this.o.stage.data.lengthM));
    const i = this.progress.sample;
    this.kin.set((this.plan.line.s[i] ?? 0) + (this.plan.line.closed ? lap * this.plan.line.lengthM : 0), Math.max(0, v.speed));
    this.kinTank = v.nitro;
    this.currPos.copy(v.currPos);
    this.currQuat.copy(v.currQuat);
    this.prevPos.copy(v.prevPos);
    this.prevQuat.copy(v.prevQuat);
    v.setActive(false);
    this.mode = 'kinematic';
  }

  private toFull(): void {
    const v = this.vehicle;
    if (!v) return;
    this.linePose(this.kin.index, CONFIG.challenge.wakeLiftM, this.pose);
    v.setActive(true);
    v.place(this.pose, this.kin.v);
    v.nitro = this.kinTank;
    this.pilot?.reset();
    this.driver.relocate(this.pose.pos.x, this.pose.pos.z);
    this.progress.update(this.pose.pos.x, this.pose.pos.z);
    this.lastS = this.progress.s;
    this.mode = 'full';
  }

  /** Pose on the racing line at sample i (stage frame, line lateral offset). */
  private linePose(i: number, extraLift: number, out: Pose): Pose {
    const d = this.o.stage.data;
    const k = Math.max(0, Math.min(d.count - 1, i)) * 3;
    _t.set(d.tan[k] ?? 1, d.tan[k + 1] ?? 0, d.tan[k + 2] ?? 0);
    _u.set(d.up[k] ?? 0, d.up[k + 1] ?? 1, d.up[k + 2] ?? 0);
    _r.set(d.right[k] ?? 0, d.right[k + 1] ?? 0, d.right[k + 2] ?? 1);
    _m.makeBasis(_t, _u, _r);
    _q.setFromRotationMatrix(_m);
    const off = (this.plan.line.offset[Math.max(0, Math.min(d.count - 1, i))] ?? 0) + this.shift;
    const lift = this.ride + extraLift;
    out.pos.x = (d.pos[k] ?? 0) + _r.x * off + _u.x * lift;
    out.pos.y = (d.pos[k + 1] ?? 0) + _r.y * off + _u.y * lift;
    out.pos.z = (d.pos[k + 2] ?? 0) + _r.z * off + _u.z * lift;
    out.rot.x = _q.x;
    out.rot.y = _q.y;
    out.rot.z = _q.z;
    out.rot.w = _q.w;
    return out;
  }

  /** Kinematic pose: interpolate between the two line samples around the runner. */
  private kinematicPose(): void {
    const d = this.o.stage.data;
    const i = this.kin.index;
    const j = d.closed ? (i + 1) % d.count : Math.min(d.count - 1, i + 1);
    const f = this.kin.frac;
    this.linePose(i, 0, this.pose);
    const ax = this.pose.pos.x;
    const ay = this.pose.pos.y;
    const az = this.pose.pos.z;
    _q.set(this.pose.rot.x, this.pose.rot.y, this.pose.rot.z, this.pose.rot.w);
    this.linePose(j, 0, this.pose);
    this.currPos.set(ax + (this.pose.pos.x - ax) * f, ay + (this.pose.pos.y - ay) * f, az + (this.pose.pos.z - az) * f);
    _q2.set(this.pose.rot.x, this.pose.rot.y, this.pose.rot.z, this.pose.rot.w);
    this.currQuat.slerpQuaternions(_q, _q2, f);
    this.kinSteer = Math.max(-1, Math.min(1, -(this.plan.line.curvature[i] ?? 0) * CONFIG.challenge.kinSteerK));
  }

  render(alpha: number, dt = 0): void {
    if (this.vehicle) this.dust?.update(dt, this.vehicle, this.mode === 'full');
    if (this.mode === 'full' && this.vehicle && this.visual) {
      this.visual.setBrake(this.input.brake > 0.05 || this.input.handbrake);
      this.visual.updateFromVehicle(this.vehicle, alpha);
      return;
    }
    _t.lerpVectors(this.prevPos, this.currPos, alpha);
    _q.slerpQuaternions(this.prevQuat, this.currQuat, alpha);
    if (this.ghostVisual) {
      this.ghostVisual.setPose(_t.x, _t.y, _t.z, _q.x, _q.y, _q.z, _q.w, this.kinSteer);
    } else if (this.visual) {
      this.visual.setBrake(false);
      this.visual.setRollingPose(_t, _q, this.kinSteer);
    }
  }

  /** Replay view hides rivals (the replay shows only the player's run). */
  /** The drawn car itself (none for a ghost). */
  get car(): CarVisual | null {
    return this.visual;
  }

  /** Metres from the camera: how much of the car is worth drawing. */
  detail(distance: number): void {
    this.visual?.detail(distance);
  }

  /** The drawn car (null for a ghost). */
  get root(): THREE.Object3D | null {
    return this.visual?.root ?? null;
  }

  /** The parts flames hang on. */
  get body(): { sprung: THREE.Object3D; exhaust: readonly [number, number, number] } | null {
    return this.visual?.built ?? null;
  }

  /** Burning nitro right now (flames). */
  get boosting(): boolean {
    return this.mode === 'full' ? (this.vehicle?.boosting ?? false) : this.kinBoost;
  }

  get drifts(): number {
    return this.pilot?.count ?? 0;
  }

  get braking(): boolean {
    return this.mode === 'full' && (this.input.brake > 0.05 || this.input.handbrake);
  }

  setVisible(on: boolean): void {
    if (!on) this.dust?.clear();
    if (this.visual) this.visual.root.visible = on;
    if (this.ghostVisual) this.ghostVisual.root.visible = on;
  }

  dispose(): void {
    this.dust?.dispose();
    this.visual?.dispose();
    this.ghostVisual?.dispose();
    this.vehicle?.dispose();
  }
}
