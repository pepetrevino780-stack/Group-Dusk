// What happened during one run (pure, no Three/DOM): fed once per fixed tick by the session and
// read at the finish by sponsor contracts (section 13.8) and achievements. Reset on restart.
import { CONFIG } from '../config';
import type { PartState } from '../types';

export interface RunStats {
  /** Highest speed while the race clock ran (km/h). */
  topSpeedKmh: number;
  /** Landed jumps with at least CONFIG.contracts.jumpAirS of air time. */
  bigJumps: number;
  longestAirS: number;
  /** Strongest contact force (N) and hits strong enough to do damage. */
  maxHitN: number;
  damagingHits: number;
  /** Respawns of any kind (auto-right, fell, lost, off track); the restart key starts a new run. */
  respawns: number;
  autoRights: number;
  /** Handbrake pulls (rising edges) while running. */
  handbrakeUses: number;
  /** Part states, filled in at the finish. */
  hood: PartState;
  partsDetached: number;
  partsDamaged: number;
}

export function newRunStats(): RunStats {
  return {
    topSpeedKmh: 0,
    bigJumps: 0,
    longestAirS: 0,
    maxHitN: 0,
    damagingHits: 0,
    respawns: 0,
    autoRights: 0,
    handbrakeUses: 0,
    hood: 'ok',
    partsDetached: 0,
    partsDamaged: 0,
  };
}

/** One tick of input for the tracker (a reused object, no allocation per tick). */
export interface RunTick {
  running: boolean;
  speedMs: number;
  /** Air time of a jump that landed this tick (0 = none). */
  airTimeOnLand: number;
  /** Strongest contact force this tick (0 = none). */
  hitN: number;
  respawned: boolean;
  autoRight: boolean;
  handbrake: boolean;
}

export class RunTracker {
  readonly stats: RunStats = newRunStats();
  private handbrakePrev = false;

  reset(): void {
    Object.assign(this.stats, newRunStats());
    this.handbrakePrev = false;
  }

  tick(t: RunTick): void {
    const s = this.stats;
    if (t.running) {
      const kmh = Math.abs(t.speedMs) * 3.6;
      if (kmh > s.topSpeedKmh) s.topSpeedKmh = kmh;
      if (t.handbrake && !this.handbrakePrev) s.handbrakeUses++;
    }
    this.handbrakePrev = t.handbrake;
    if (t.airTimeOnLand > 0) {
      if (t.airTimeOnLand > s.longestAirS) s.longestAirS = t.airTimeOnLand;
      if (t.airTimeOnLand >= CONFIG.contracts.jumpAirS) s.bigJumps++;
    }
    if (t.hitN > s.maxHitN) s.maxHitN = t.hitN;
    if (t.hitN > CONFIG.damage.damageThresholdN) s.damagingHits++;
    if (t.respawned) {
      s.respawns++;
      if (t.autoRight) s.autoRights++;
    }
  }

  /** At the finish: the damage parts' states. */
  setParts(hood: PartState, states: readonly PartState[]): void {
    const s = this.stats;
    s.hood = hood;
    s.partsDetached = states.filter((x) => x === 'detached').length;
    s.partsDamaged = states.filter((x) => x !== 'ok').length;
  }

  snapshot(): RunStats {
    return { ...this.stats };
  }
}
