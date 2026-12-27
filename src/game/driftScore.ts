// Scoring of drifts (pure): fed once per fixed tick. A slide counts from its first moment, gets a
// rating by how long it was held, and chains into a combo when the next one follows quickly.
// Hitting something loses the running drift and the combo. Control pays: a steady angle and a clean exit on the
// gas earn more, a spin earns nothing, and swinging over into the next corner chains.
import { CONFIG } from '../config';

const D = CONFIG.drift.score;

export type DriftRating = 'DRIFT' | 'GOOD' | 'GREAT' | 'PERFECT' | 'LEGENDARY';

export interface DriftResult {
  kind: 'banked' | 'scrappy' | 'crash';
  rating: DriftRating;
  points: number;
  combo: number;
  timeS: number;
  /** Left on the gas, on the road, with the speed kept. */
  clean: boolean;
}

/** What the slide is doing (optional in tests). */
export interface DriftHow {
  /** +1 / -1: turning right / left. */
  dir: number;
  gas: boolean;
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
  private wildS = 0;
  private moved = 0;
  private lastDeg = 0;
  private dir = 0;
  private entry = 0;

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
    this.timeS = this.points = this.offS = this.wildS = this.moved = this.lastDeg = this.dir = this.entry = 0;
  }

  /** drifting: the car holds a slide; angleDeg / speed (m/s): how much; crashed: a real hit this tick. */
  tick(dt: number, drifting: boolean, angleDeg: number, speed: number, offroad: boolean, crashed: boolean, how?: DriftHow): DriftResult | null {
    if (crashed && (this.active || this.combo > 0)) {
      const r: DriftResult = { kind: 'crash', rating: driftRating(this.timeS), points: 0, combo: this.combo, timeS: this.timeS, clean: false };
      const show = this.combo > 0 || this.timeS >= D.minS;
      this.stop();
      this.combo = 0;
      this.comboLeftS = 0;
      return show ? r : null;
    }
    // Swung over into the next corner: that one is done, the next begins
    const over = drifting && this.active && how !== undefined && this.dir !== 0 && how.dir !== this.dir;
    if (drifting && !over) {
      if (!this.active) this.entry = speed;
      this.active = true;
      this.dir = how?.dir ?? 0;
      if (angleDeg > D.wildDeg || speed < D.minMs) {
        this.wildS += dt;
        return null;
      }
      this.timeS += dt;
      this.moved += Math.abs(angleDeg - this.lastDeg);
      this.lastDeg = angleDeg;
      if (offroad) this.offS += dt;
      this.points += D.pointsPerS * Math.min(1.5, angleDeg / D.fullDeg) * Math.min(1.6, speed / 20) * dt;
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
    const scrappy = this.offS > timeS * D.scrappyShare || this.wildS > D.wildS;
    const clean = !scrappy && how?.gas === true && !offroad && speed > this.entry * D.exitKeep;
    const steady = Math.max(0, Math.min(1, (D.restless[1] - this.moved / timeS) / (D.restless[1] - D.restless[0])));
    const care = scrappy ? D.scrappyMul : 1 + D.smooth * steady + (clean ? D.exit : 0);
    const points = Math.round((this.points * this.multiplier * care) / 10) * 10;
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
    return { kind: scrappy ? 'scrappy' : 'banked', rating: driftRating(timeS), points, combo: this.combo, timeS, clean };
  }
}
