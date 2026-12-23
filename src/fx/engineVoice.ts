// One running engine: recordings at several engine speeds, pulling and lifted, blended by rpm and
// throttle. Neighbouring recordings are pitched to the exact rpm, so the note climbs without steps.
import { CONFIG } from '../config';
import type { CarId } from '../types';
import type { Samples } from './samples';
import { ENGINE_BANKS } from './soundMap';

const E = CONFIG.audio.engine;

interface Layer {
  src: AudioBufferSourceNode;
  gain: GainNode;
  rpm: number;
  on: boolean;
  index: number;
}

/** Blend weights (equal power) of the recordings around `rpm`. Pure, for tests. */
export function blend(points: readonly number[], rpm: number, out: number[]): number[] {
  const r = Math.max(points[0] ?? 1, Math.min(points[points.length - 1] ?? 1, rpm));
  for (let i = 0; i < points.length; i++) {
    const p = points[i] ?? 1;
    const lo = points[i - 1];
    const hi = points[i + 1];
    let w = 0;
    if (r === p) w = 1;
    else if (r < p && lo !== undefined && r > lo) w = Math.log(r / lo) / Math.log(p / lo);
    else if (r > p && hi !== undefined && r < hi) w = Math.log(hi / r) / Math.log(hi / p);
    out[i] = Math.sin((w * Math.PI) / 2);
  }
  return out;
}

export class EngineVoice {
  readonly out: GainNode;
  private readonly ctx: AudioContext;
  private readonly layers: Layer[] = [];
  private readonly weights: number[] = [];
  private readonly points: readonly number[];

  /** every: 1 = all recordings (the player), 2 = every second one (rivals). */
  constructor(ctx: AudioContext, samples: Samples, buffer: AudioBuffer, carId: CarId, every = 1) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    const bank = ENGINE_BANKS[carId];
    const pick = bank.rpm.map((_, i) => i).filter((i) => i % every === 0);
    this.points = pick.map((i) => bank.rpm[i] ?? 1000);
    for (const on of every === 1 ? [true, false] : [true]) {
      pick.forEach((i, index) => {
        const span = (on ? bank.on : bank.off)[i];
        if (!span) return;
        const src = samples.loop(buffer, span);
        const gain = ctx.createGain();
        gain.gain.value = 0;
        src.connect(gain).connect(this.out);
        src.start(ctx.currentTime, span[0] + Math.random() * span[1]);
        this.layers.push({ src, gain, rpm: bank.rpm[i] ?? 1000, on, index });
      });
    }
  }

  /** rev: 0 idle .. 1 red line; load: 0 lifted .. 1 flat out; level: overall gain. */
  update(rev: number, load: number, level: number): void {
    const t = this.ctx.currentTime;
    const lo = this.points[0] ?? 900;
    const hi = this.points[this.points.length - 1] ?? 7000;
    const rpm = lo + (hi - lo) * Math.max(0, Math.min(1.04, rev));
    blend(this.points, rpm, this.weights);
    const single = this.layers.length === this.points.length;
    const on = (single ? 1 : Math.sqrt(load)) * (E.onLow + (1 - E.onLow) * rev);
    const off = Math.sqrt(1 - load) * (E.offLow + (E.offHigh - E.offLow) * rev);
    for (const l of this.layers) {
      l.src.playbackRate.setTargetAtTime(rpm / l.rpm, t, E.revLagS);
      l.gain.gain.setTargetAtTime((this.weights[l.index] ?? 0) * (l.on ? on : off), t, E.loadLagS);
    }
    this.out.gain.setTargetAtTime(level, t, E.loadLagS);
  }

  dispose(): void {
    for (const l of this.layers) {
      l.src.stop();
      l.src.disconnect();
      l.gain.disconnect();
    }
    this.out.disconnect();
  }
}
