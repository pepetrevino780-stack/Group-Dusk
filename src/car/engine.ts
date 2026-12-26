// Engine and gearbox (pure): torque over the rev range, gears with a short cut in power at every
// change, engine braking off the gas. The vehicle asks for the push at the wheels each tick.
import { CONFIG } from '../config';

const D = CONFIG.drivetrain;

export type EngineKind = keyof typeof CONFIG.drivetrain.torque;

/** Share of the peak-average torque at rpm 0..1 (1 = red line). */
export function torqueAt(kind: EngineKind, rpm: number): number {
  const c = D.torque[kind];
  const x = Math.max(0, Math.min(1, rpm)) * (c.length - 1);
  const i = Math.min(c.length - 2, Math.floor(x));
  return (c[i] ?? 1) + ((c[i + 1] ?? 1) - (c[i] ?? 1)) * (x - i);
}

export class Gearbox {
  gear = 1;
  /** Engine speed 0..1 (red line). */
  rpm: number = D.idleRpmNorm;
  /** Seconds of the power cut left after a change. */
  cutS = 0;
  private readonly kind: EngineKind;

  constructor(kind: EngineKind) {
    this.kind = kind;
  }

  reset(): void {
    this.gear = 1;
    this.rpm = D.idleRpmNorm;
    this.cutS = 0;
  }

  /** One tick. Returns true when it changed gear. */
  step(absV: number, vmax: number, grounded: boolean, throttle: number, dt: number): boolean {
    this.cutS = Math.max(0, this.cutS - dt);
    const tops = D.gearTop;
    const n = tops.length;
    const revs = (g: number): number => absV / Math.max(1e-3, vmax * (tops[g - 1] ?? 1));
    let changed = false;
    if (grounded) {
      if (this.gear < n && revs(this.gear) > D.upAt) {
        this.gear++;
        this.cutS = D.shiftS;
        changed = true;
      } else if (this.gear > 1 && revs(this.gear - 1) < D.downAt) {
        this.gear--;
        changed = true;
      }
    }
    // The clutch slips off the line: the engine never drops below its pulling speed.
    const want = grounded ? Math.max(this.gear === 1 ? D.clutchRpm * throttle : 0, D.idleRpmNorm, Math.min(1, revs(this.gear))) : Math.max(D.idleRpmNorm, throttle);
    this.rpm += (want - this.rpm) * Math.min(1, dt * D.revRate);
    return changed;
  }

  /** Push relative to the car's nominal engine force. */
  get pull(): number {
    return (D.gearPull[this.gear - 1] ?? 1) * torqueAt(this.kind, this.rpm) * (this.cutS > 0 ? D.shiftCut : 1);
  }

  /** Engine braking off the gas (m/s^2 at 1). */
  get drag(): number {
    return (D.gearPull[this.gear - 1] ?? 1) * (0.3 + 0.7 * this.rpm);
  }
}
