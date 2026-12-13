// Fixed-step loop with render interpolation (CLAUDE.md section 6).
// The loop itself has no DOM dependency except requestAnimationFrame in start(), so tests can
// drive frame() with fake timestamps to prove refresh-rate independence.

import { CONFIG } from '../config';

export interface FixedStepHooks {
  /** Copy current transforms to previous (for interpolation). */
  savePrevTransforms(): void;
  /** Input is polled ONLY here, once per tick. */
  pollInput(): void;
  /** Vehicle, AI, ghost record, timers (integer ticks). */
  fixedUpdate(step: number, tick: number): void;
  /** world.step(eventQueue) */
  stepPhysics(): void;
  /** damage.drain(eventQueue) etc. */
  drainEvents(): void;
  /** Checkpoints, contracts. */
  postPhysics(tick: number): void;
  /** Interpolate visuals, cameras, fx, hud, render. dt is real (unscaled) seconds. */
  render(dt: number, alpha: number): void;
}

export class FixedLoop {
  readonly step: number;
  private readonly maxFrame: number;
  private readonly eps: number;
  private acc = 0;
  private last = -1;
  private rafId = 0;
  private running = false;
  /** Total ticks executed since construction (never reset; sessions keep their own counter). */
  tick = 0;
  paused = false;
  /** Slow-mo / hit-stop. Changes how fast ticks are consumed, never STEP. */
  timeScale = 1;

  private readonly hooks: FixedStepHooks;

  constructor(hooks: FixedStepHooks, step: number = CONFIG.physics.step, maxFrame: number = CONFIG.loop.maxFrameS) {
    this.hooks = hooks;
    this.step = step;
    this.maxFrame = maxFrame;
    this.eps = CONFIG.loop.accEpsilonS;
  }

  /** One display frame. Returns the number of fixed ticks executed. */
  frame(nowMs: number): number {
    const now = nowMs / 1000;
    if (this.last < 0) this.last = now;
    let dt = now - this.last;
    this.last = now;
    if (dt < 0) dt = 0;
    if (dt > this.maxFrame) dt = this.maxFrame; // prevents spiral of death
    if (!this.paused) this.acc += dt * this.timeScale;
    let ran = 0;
    // eps absorbs float error from summing many 1/144 s frames, so 10 s at any refresh rate
    // yields exactly 600 ticks.
    while (this.acc >= this.step - this.eps) {
      const h = this.hooks;
      h.savePrevTransforms();
      h.pollInput();
      h.fixedUpdate(this.step, this.tick);
      h.stepPhysics();
      h.drainEvents();
      h.postPhysics(this.tick);
      this.acc -= this.step;
      this.tick++;
      ran++;
    }
    let alpha = this.acc / this.step;
    if (alpha < 0) alpha = 0;
    else if (alpha > 1) alpha = 1;
    this.hooks.render(dt, alpha);
    return ran;
  }

  /** Drop accumulated time (after restart / unpause) so we don't fast-forward. */
  resetAccumulator(): void {
    this.acc = 0;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = -1;
    const cb = (t: number): void => {
      if (!this.running) return;
      this.frame(t);
      this.rafId = requestAnimationFrame(cb);
    };
    this.rafId = requestAnimationFrame(cb);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }
}
