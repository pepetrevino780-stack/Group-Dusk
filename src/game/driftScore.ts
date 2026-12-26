// Scoring of drifts (pure): fed once per fixed tick. A slide counts from its first moment, gets a
// rating by how long it was held, and chains into a combo when the next one follows quickly.
// Hitting something loses the running drift and the combo.
import { CONFIG } from '../config';

const D = CONFIG.drift.score;

export type DriftRating = 'DRIFT' | 'GOOD' | 'GREAT' | 'PERFECT' | 'LEGENDARY';

export interface DriftResult {
  kind: 'banked' | 'scrappy' | 'crash';
  rating: DriftRating;
  points: number;
  combo: number;
  timeS: number;
}

export function driftRating(timeS: number): DriftRating {
  const t = D.ratings;
  return timeS >= t[3] ? 'LEGENDARY' : timeS >= t[2] ? 'PERFECT' : timeS >= t[1] ? 'GREAT' : timeS >= t[0] ? 'GOOD' : 'DRIFT';
}

/** Coins for a run's drift points, before the tier multiplier. */
export function driftCoins(points: number): number {
  return Math.min(D.coinsMax, Math.floor(points / D.pointsPerCoin));
}

export class DriftScore {
  /** Points banked this run, best single drift, seconds spent in banked drifts, how many. */
  total = 0;
  best = 0;
  seconds = 0;
  count = 0;
  bestCombo = 0;
  /** The running drift. */
  active = false;
  timeS = 0;
  points = 0;
  /** Drifts in the current chain, and seconds left to keep it alive. */
  combo = 0;
  comboLeftS = 0;
  private offS = 0;

  get multiplier(): number {
    return Math.min(D.comboMax, 1 + this.combo * D.comboStep);
  }

  reset(): void {
    this.total = this.best = this.seconds = this.count = this.bestCombo = 0;
    this.combo = 0;
    this.comboLeftS = 0;
    this.stop();
  }

  private stop(): void {
    this.active = false;
    this.timeS = this.points = this.offS = 0;
  }

  /** drifting: the car holds a slide; angleDeg / speed (m/s): how much; crashed: a real hit this tick. */
  tick(dt: number, drifting: boolean, angleDeg: number, speed: number, offroad: boolean, crashed: boolean): DriftResult | null {
    if (crashed && (this.active || this.combo > 0)) {
      const r: DriftResult = { kind: 'crash', rating: driftRating(this.timeS), points: 0, combo: this.combo, timeS: this.timeS };
      const show = this.combo > 0 || this.timeS >= D.minS;
      this.stop();
      this.combo = 0;
      this.comboLeftS = 0;
      return show ? r : null;
    }
    if (drifting) {
      this.active = true;
      this.timeS += dt;
      if (offroad) this.offS += dt;
      this.points += D.pointsPerS * Math.min(1.5, angleDeg / 30) * Math.min(1.6, speed / 20) * dt;
      return null;
    }
    if (!this.active) {
      if (this.comboLeftS > 0) {
        this.comboLeftS -= dt;
        if (this.comboLeftS <= 0) this.combo = 0;
      }
      return null;
    }
    const timeS = this.timeS;
    if (timeS < D.minS) {
      this.stop();
      return null;
    }
    const scrappy = this.offS > timeS * D.scrappyShare;
    const points = Math.round((this.points * this.multiplier * (scrappy ? D.scrappyMul : 1)) / 10) * 10;
    if (scrappy) this.combo = 0;
    else if (timeS >= D.ratings[0]) {
      // Only proper drifts chain: wiggling along a straight does not.
      this.combo++;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      this.comboLeftS = D.comboS;
    }
    this.total += points;
    this.best = Math.max(this.best, points);
    this.seconds += timeS;
    this.count++;
    this.stop();
    return { kind: scrappy ? 'scrappy' : 'banked', rating: driftRating(timeS), points, combo: this.combo, timeS };
  }
}
