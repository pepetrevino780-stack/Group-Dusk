// Race rules for one run on one stage (Node-safe, shared by the game session and the headless
// tests): countdown, tick timer, in-order gates, respawn points, fall-through safety net.
import { CONFIG } from '../config';
import type { Vehicle, Pose } from '../car/vehicle';
import { GateTracker, type GateResult } from '../stage/checkpoints';
import { trackLimitEdge } from '../stage/boundary';
import { ProgressTracker } from '../stage/progress';
import { makeRoadHit } from '../stage/roadIndex';
import { makePose, type StagePhysics } from '../stage/stagePhysics';
import { terrainHeightAt } from '../stage/terrain';
import { ticksToMs } from './medals';

export type RacePhase = 'countdown' | 'running' | 'finished';
export type RespawnReason = 'fell' | 'lost' | 'offTrack' | 'autoRight' | 'stuck' | 'manual';

export interface RaceEvents {
  /** Countdown digit that just appeared (3, 2, 1), 0 = GO, -1 = none. */
  countdown: number;
  /** Gate index passed this tick (-1 = none). */
  gate: number;
  gateResult: GateResult;
  finished: boolean;
  respawned: boolean;
  fellThrough: boolean;
}

const MAX_HITS = 8;

export class RaceState {
  readonly stage: StagePhysics;
  readonly tracker: GateTracker;
  readonly progress: ProgressTracker;
  readonly events: RaceEvents = { countdown: -1, gate: -1, gateResult: 'ignored', finished: false, respawned: false, fellThrough: false };
  phase: RacePhase = 'countdown';
  /** The countdown waits (opening shots). */
  hold = false;
  /** Race ticks since GO (the timer). */
  ticks = 0;
  /** Time penalties (Challenge auto-right), in ticks; added to the timer and the splits. */
  penaltyTicks = 0;
  /** Ticks into the countdown. */
  private countTicks = 0;
  private readonly countdownTicks: number;
  readonly respawnPose: Pose = makePose();
  /** Total fall-through safety-net respawns (should stay 0; logged by tests). */
  fallCount = 0;
  lastRespawnReason: RespawnReason = 'manual';
  /** Metres past the edge of the nearest road (track limits). */
  limitEdge = 0;
  private readonly limitHit = makeRoadHit();
  private readonly hits = new Int32Array(MAX_HITS);
  private hitCount = 0;

  /** Seconds nearly stopped before an automatic respawn (AI drivers); 0 = never (player). */
  private readonly stuckTicksMax: number;
  private stuckTicks = 0;
  /** The player is on the gas or in reverse (session, every tick): wedged if the car goes nowhere. */
  trying = false;
  private readonly mark = { x: 0, z: 0, ticks: 0 };

  constructor(stage: StagePhysics, countdownS: number = CONFIG.race.countdownS, stuckRespawnS = 0) {
    this.stage = stage;
    this.stuckTicksMax = Math.round(stuckRespawnS / CONFIG.physics.step);
    this.tracker = new GateTracker(stage.data.gates.length, stage.data.params.def.laps);
    this.progress = new ProgressTracker(stage.index);
    this.countdownTicks = Math.round(countdownS / CONFIG.physics.step);
    this.reset();
  }

  get timeMs(): number {
    return ticksToMs(this.ticks + this.penaltyTicks);
  }

  addPenalty(seconds: number): void {
    this.penaltyTicks += Math.round(seconds / CONFIG.physics.step);
  }

  get running(): boolean {
    return this.phase === 'running';
  }

  reset(): void {
    this.phase = this.countdownTicks > 0 ? 'countdown' : 'running';
    this.ticks = 0;
    this.penaltyTicks = 0;
    this.countTicks = 0;
    this.tracker.reset();
    this.hitCount = 0;
    this.fallCount = 0;
    this.stuckTicks = 0;
    this.limitEdge = 0;
    copyPose(this.stage.spawn, this.respawnPose);
    this.progress.reset(this.stage.data.spawnIndex);
    this.clearEvents();
  }

  private clearEvents(): void {
    const e = this.events;
    e.countdown = -1;
    e.gate = -1;
    e.gateResult = 'ignored';
    e.finished = false;
    e.respawned = false;
    e.fellThrough = false;
  }

  /** Start of a fixed tick, before the vehicle update. */
  preTick(): void {
    this.clearEvents();
    if (this.hold) return;
    if (this.phase === 'countdown') {
      const before = this.countdownTicks - this.countTicks;
      this.countTicks++;
      const left = this.countdownTicks - this.countTicks;
      const secBefore = Math.ceil((before * CONFIG.physics.step) - 1e-9);
      const secNow = Math.ceil((left * CONFIG.physics.step) - 1e-9);
      if (this.countTicks === 1) this.events.countdown = secBefore;
      else if (secNow !== secBefore) this.events.countdown = secNow;
      if (left <= 0) {
        this.phase = 'running';
        this.events.countdown = 0;
      }
    }
  }

  /** Called from drainCollisionEvents (collect only; act in postTick). */
  onCollision(h1: number, h2: number, started: boolean, carA: number, carB: number): void {
    if (!started || this.hitCount >= MAX_HITS) return;
    let other = -1;
    if (h1 === carA || h1 === carB) other = h2;
    else if (h2 === carA || h2 === carB) other = h1;
    if (other < 0) return;
    const g = this.stage.gateByHandle.get(other);
    if (g === undefined) return;
    this.hits[this.hitCount++] = g;
  }

  /** After the physics step and the event drain. */
  postTick(v: Vehicle): void {
    if (this.phase === 'running') this.ticks++;
    for (let k = 0; k < this.hitCount; k++) {
      if (this.phase !== 'running') break;
      const g = this.hits[k] ?? -1;
      const r = this.tracker.pass(g, this.ticks + this.penaltyTicks);
      if (r === 'ignored') continue;
      this.events.gate = g;
      this.events.gateResult = r;
      this.stage.respawnAtGate(g, this.respawnPose);
      if (r === 'finish') {
        this.phase = 'finished';
        this.events.finished = true;
      }
    }
    this.hitCount = 0;
    const p = v.currPos;
    this.progress.update(p.x, p.z);
    const ground = terrainHeightAt(this.stage.terrain, p.x, p.z);
    const fell = p.y < ground - CONFIG.race.fallThroughM;
    const lost = p.y < this.stage.terrain.minH - CONFIG.stage.killBelowM || this.stage.sunk(p.x, p.y, p.z);
    this.limitEdge = trackLimitEdge(this.progress, this.stage.index, p.x, p.z, this.limitHit, this.stage.sides);
    const offTrack = this.phase === 'running' ? this.limitEdge > CONFIG.boundary.resetM : this.progress.edge > CONFIG.race.offTrackM;
    if (this.stuckTicksMax > 0 && this.phase === 'running') {
      this.stuckTicks = Math.abs(v.speed) < CONFIG.race.aiStuckSpeed ? this.stuckTicks + 1 : 0;
    }
    const m = this.mark;
    if (!this.trying || this.phase !== 'running' || Math.hypot(p.x - m.x, p.z - m.z) > CONFIG.race.wedgedM) {
      m.x = p.x;
      m.z = p.z;
      m.ticks = 0;
    } else m.ticks++;
    const stuck = (this.stuckTicksMax > 0 && this.stuckTicks >= this.stuckTicksMax) || m.ticks >= CONFIG.race.wedgedS / CONFIG.physics.step;
    if (fell || lost || offTrack || v.events.autoRight || stuck) {
      if (fell) {
        this.fallCount++;
        this.events.fellThrough = true;
      }
      this.respawn(v, fell ? 'fell' : lost ? 'lost' : offTrack ? 'offTrack' : v.events.autoRight ? 'autoRight' : 'stuck');
    }
  }

  respawn(v: Vehicle, reason: RespawnReason = 'manual'): void {
    this.lastRespawnReason = reason;
    v.respawn(this.respawnPose);
    this.stuckTicks = 0;
    this.mark.ticks = 0;
    this.progress.update(v.currPos.x, v.currPos.z);
    this.limitEdge = this.progress.edge;
    this.events.respawned = true;
  }
}

export function copyPose(a: Pose, b: Pose): Pose {
  b.pos.x = a.pos.x;
  b.pos.y = a.pos.y;
  b.pos.z = a.pos.z;
  b.rot.x = a.rot.x;
  b.rot.y = a.rot.y;
  b.rot.z = a.rot.z;
  b.rot.w = a.rot.w;
  return b;
}
