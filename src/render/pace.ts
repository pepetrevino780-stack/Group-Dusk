// QUALITY: AUTO in the realistic look. Keeps the race at the screen's own rhythm by drawing the scene with more or fewer
// points; the finished picture always has as many as the screen (src/real/post.ts joins it), so a step is hardly seen and the
// browser never has to stretch anything. Knows how long the graphics chip works where the browser tells, and otherwise goes
// by the time between pictures.
// Pure logic (no DOM); game/app.ts applies it and keeps the step in the settings.
import { CONFIG } from '../config';

const P = CONFIG.real.pace;

export interface PaceLevel {
  /** Points of the scene per point of the page. */
  pixels: number;
  /** Points of the finished picture per point of the page. */
  out: number;
  /** One divided by the other. */
  scale: number;
  /** Small computers also go without the contact shadows and the mirror on the ponds. */
  lite: boolean;
}

const middle = (v: number[]): number => [...v].sort((a, b) => a - b)[v.length >> 1] ?? 0;

export class Pace {
  readonly steps: readonly number[];
  /** All steps are open to it (QUALITY: AUTO). */
  readonly free: boolean;
  private readonly screen: number;
  private at: number;
  private out = 1;
  /** Not above this step for a while: it was too much. */
  private top = 0;
  private topFor = 0;
  private wait: number = P.settleS;
  private time = 0;
  private readonly all: number[] = [];
  private readonly chip: number[] = [];
  private easy = 0;
  private slow = 0;
  private first = 0;
  private locked = false;
  /** Seconds a picture may take: the screen's rhythm, or a whole number of them on fast screens. */
  private beat = 1 / 60;

  /** `screenRatio`: points of the screen per point of the page; `saved`: the step of the last race (0: none yet); `least`: no step below this one. */
  constructor(screenRatio: number, saved: number, least = 0) {
    this.free = least === 0;
    this.screen = Math.max(1, screenRatio);
    const most = Math.min(this.screen, P.out);
    this.steps = P.steps.filter((v, i) => v <= most + 0.001 || (i < P.steps.length - 1 && (P.steps[i + 1] ?? 0) < most && v < most + 0.001)).filter((v) => v >= least);
    // (less than the last step: from a time when there were smaller ones)
    const want = saved >= (P.steps[P.steps.length - 1] ?? 0) ? saved : P.start;
    const i = this.steps.findIndex((v) => v <= want + 0.001);
    this.at = i < 0 ? this.steps.length - 1 : i;
    this.begin();
  }

  /** Before a race: the size of the finished picture that goes with the step. */
  begin(): void {
    this.out = Math.min(this.screen, P.out);
    this.rest();
  }

  get level(): PaceLevel {
    const pixels = this.steps[this.at] ?? 1;
    return { pixels, out: this.out, scale: Math.min(1, pixels / this.out), lite: pixels <= P.lite };
  }

  /** Least of everything and still not smooth. */
  get tooSlow(): boolean {
    return this.slow >= 3;
  }

  /** Not driving: the next measurement starts afresh. */
  rest(): void {
    this.wait = P.settleS;
    this.time = this.all.length = this.chip.length = 0;
  }

  /** One picture took `dt` seconds; `chip`: a new answer from the graphics chip (ms) or null. True when the step changed. */
  note(dt: number, chip: number | null): boolean {
    if (this.locked) return false;
    if (this.wait > 0) {
      this.wait -= dt;
      return false;
    }
    this.time += dt;
    this.all.push(dt);
    if (chip !== null) this.chip.push(chip / 1000);
    if (this.time < P.windowS) return false;
    const sorted = [...this.all].sort((a, b) => a - b);
    // Two hitches (something loading) do not make a slow computer
    const n = Math.max(1, sorted.length - 2);
    const mean = sorted.slice(0, n).reduce((a, b) => a + b, 0) / n;
    const quick = sorted[sorted.length >> 3] ?? mean;
    const gpu = this.chip.length >= 2 ? middle(this.chip) : null;
    this.topFor -= this.time;
    if (this.topFor <= 0) this.top = 0;
    this.time = this.all.length = this.chip.length = 0;
    return this.judge(mean, quick, gpu);
  }

  private judge(mean: number, quick: number, gpu: number | null): boolean {
    // A screen with 120 or more pictures a second does not need all of them
    const hz = Math.max(1 / 240, Math.min(1 / 50, quick));
    const beat = hz * Math.max(1, Math.round(1 / 60 / hz));
    if (mean < 1 / 50 || gpu !== null) this.beat = mean < 1 / 50 ? beat : this.beat;
    const B = this.beat;
    const late = mean > B * 1.12;
    if (gpu !== null) {
      const now = this.steps[this.at] ?? 1;
      const at = (step: number): number => gpu * (P.fixed + (1 - P.fixed) * (step / now) ** 2);
      if (gpu > B * 0.94 || (late && gpu > B * 0.7)) {
        const k = Math.sqrt(Math.max(0.12, (B * 0.84 - gpu * P.fixed) / (gpu * (1 - P.fixed))));
        return this.down(now * Math.min(0.97, k), mean);
      }
      this.slow = mean > P.slowS ? this.slow + 1 : 0;
      this.easy = !late && at(this.steps[this.at - 1] ?? Infinity) < B * 0.84 ? this.easy + 1 : 0;
      if (this.easy < 2 || this.at <= this.top) return false;
      // Straight to where it fits
      let i = this.at - 1;
      while (i > this.top && at(this.steps[i - 1] ?? Infinity) < B * 0.84) i--;
      return this.move(i);
    }
    if (late) {
      if (this.first === 0) this.first = mean;
      const now = this.steps[this.at] ?? 1;
      return this.down(now * (mean > B * 1.7 ? 0.8 : 0.95), mean);
    }
    this.slow = 0;
    this.first = 0;
    this.easy++;
    if (this.easy >= P.trySmooth && this.at > this.top) return this.move(this.at - 1);
    return false;
  }

  private down(to: number, mean: number): boolean {
    this.easy = 0;
    if (this.at >= this.steps.length - 1) {
      // A big screen on a small chip: only here, and only when it is really slow, the finished picture gets smaller too
      if (this.free && mean > P.shrinkS && this.out > P.outLeast + 0.01) {
        this.out = Math.max(P.outLeast, this.out * 0.8);
        this.wait = P.settleS * 0.5;
        return true;
      }
      // Hardly faster than at the start, but not slow either: a screen with 30 pictures a second
      if (this.first > 0 && mean > this.first * 0.9 && mean < 1 / 27) {
        this.locked = true;
        const i = this.steps.findIndex((v) => v <= P.start);
        return this.move(i < 0 ? 0 : i);
      }
      if (mean > P.slowS) this.slow++;
      return false;
    }
    let i = this.at + 1;
    while (i < this.steps.length - 1 && (this.steps[i] ?? 0) > to) i++;
    this.top = i;
    this.topFor = P.againS;
    return this.move(i);
  }

  private move(i: number): boolean {
    this.at = Math.max(0, Math.min(this.steps.length - 1, i));
    this.easy = 0;
    this.wait = P.settleS * 0.5;
    return true;
  }
}
