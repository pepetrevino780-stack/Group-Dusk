// Slow-mo on big air and hit-stop on big crashes (visual only: they change the loop's
// timeScale, never STEP, so race times are unaffected). Disabled by "reduce motion".
import { CONFIG } from '../config';

export class TimeFx {
  reduceMotion = false;
  private slowLeft = 0; // real seconds
  private stopLeft = 0;
  private slowUsedThisJump = false;

  /** Returns the loop timeScale to use this frame. Call once per render frame with REAL dt. */
  update(realDt: number): number {
    if (this.stopLeft > 0) {
      this.stopLeft -= realDt;
      return 0;
    }
    if (this.slowLeft > 0) {
      this.slowLeft -= realDt;
      return CONFIG.fx.slowMoScale;
    }
    return 1;
  }

  /** Called each tick with the car's current airtime. */
  onAirTime(airTime: number): void {
    if (airTime <= 0) {
      this.slowUsedThisJump = false;
      return;
    }
    if (!this.reduceMotion && !this.slowUsedThisJump && airTime > CONFIG.fx.slowMoAirS) {
      this.slowUsedThisJump = true;
      this.slowLeft = CONFIG.fx.slowMoDurS;
    }
  }

  hitStop(force: number): void {
    if (this.reduceMotion || force <= CONFIG.fx.hitStopForce) return;
    this.stopLeft = CONFIG.fx.hitStopS;
  }

  reset(): void {
    this.slowLeft = 0;
    this.stopLeft = 0;
    this.slowUsedThisJump = false;
  }

  get active(): boolean {
    return this.slowLeft > 0 || this.stopLeft > 0;
  }
}
