// QUALITY: AUTO. Watches how smoothly the race runs on this device and takes the picture down a step when it is not:
// fewer pixels first, then the low preset. A device that has room to spare gets a sharper picture at the next race.
// Pure logic (no DOM); game/app.ts applies the level and keeps it in the settings.
import { CONFIG } from '../config';

export interface Level {
  quality: 'low' | 'high';
  /** Largest pixel ratio. */
  pixels: number;
}

const A = CONFIG.autoQuality;

/** The steps this screen can show, best first. */
export function ladder(from: Level['quality'], screenRatio: number): Level[] {
  const steps: Level[] = from === 'high' ? A.high.map((pixels) => ({ quality: 'high', pixels })) : [];
  for (const pixels of A.low) if (from === 'low' || pixels <= 1) steps.push({ quality: 'low', pixels });
  const ratio = Math.max(1, screenRatio);
  return steps.filter((s, i) => {
    const next = steps[i + 1];
    // On a screen that cannot show the difference, the smallest of the equal steps stands for all of them
    return !next || next.quality !== s.quality || Math.min(ratio, next.pixels) < Math.min(ratio, s.pixels);
  });
}

/** The same for the realistic snow look (src/real/): its own steps, then `low` = that look is too much for this device. */
export function realLadder(screenRatio: number): Level[] {
  const ratio = Math.max(1, screenRatio);
  const px = CONFIG.real.pixels.filter((p, i, all) => Math.min(ratio, all[i + 1] ?? 0) < Math.min(ratio, p));
  return [...px.map((pixels): Level => ({ quality: 'high', pixels })), { quality: 'low', pixels: px[px.length - 1] ?? 1 }];
}

export class AutoQuality {
  readonly levels: readonly Level[];
  private at: number;
  private readonly start: number;
  /** Never above this one again: it was too much. */
  private top = 0;
  /** All the way down: nothing more to try. */
  private locked = false;
  private firstFps = 0;
  private wait: number = A.settleS;
  private time = 0;
  private frames = 0;
  private longest = 0;
  private second = 0;
  private smooth = 0;

  constructor(from: Level['quality'], screenRatio: number, saved: number, steps: readonly Level[] = ladder(from, screenRatio)) {
    this.levels = steps;
    const want = saved > 0 ? saved : from === 'high' ? Infinity : A.lowStart;
    const i = this.levels.findIndex((l) => l.pixels <= want);
    this.at = this.start = i < 0 ? this.levels.length - 1 : i;
  }

  get level(): Level {
    return this.levels[this.at] ?? { quality: 'low', pixels: 1 };
  }

  /** Not driving (menu, pause, countdown): the next measurement starts afresh. */
  rest(): void {
    this.wait = A.settleS;
    this.clear();
  }

  /** One picture of the race took `dt` seconds. True when the level changed. */
  note(dt: number): boolean {
    if (this.locked) return false;
    if (this.wait > 0) {
      this.wait -= dt;
      return false;
    }
    this.time += dt;
    this.frames++;
    if (dt > this.longest) {
      this.second = this.longest;
      this.longest = dt;
    } else if (dt > this.second) this.second = dt;
    if (this.time < A.windowS) return false;
    // Two hitches (something loading) do not make a slow device
    const rest = this.time - this.longest - this.second;
    const fps = this.frames > 4 && rest > 0 ? (this.frames - 2) / rest : this.frames / this.time;
    this.clear();
    return this.judge(fps);
  }

  /** Before a race: one step sharper after a long smooth stretch. True when the level changed. */
  climb(): boolean {
    const up = this.levels[this.at - 1];
    if (this.locked || this.smooth < A.upWindows || this.at <= this.top || !up || up.quality !== this.level.quality) return false;
    this.at--;
    this.smooth = 0;
    this.rest();
    return true;
  }

  private judge(fps: number): boolean {
    if (fps >= A.downFps) {
      this.smooth = fps >= A.upFps ? this.smooth + 1 : 0;
      this.firstFps = 0;
      return false;
    }
    this.smooth = 0;
    if (this.firstFps === 0) this.firstFps = fps;
    if (this.at >= this.levels.length - 1) {
      this.locked = true;
      // Hardly faster than at the start, but not slow: the screen shows no more than 30 pictures a second. Back to the
      // sharp one. Anything slower keeps what it can get.
      if (fps > this.firstFps * A.gain || fps < A.screenFps) return false;
      this.at = this.start;
      return this.at !== this.levels.length - 1;
    }
    this.at = Math.min(this.levels.length - 1, this.at + (fps < A.farDownFps ? 2 : 1));
    this.top = this.at;
    this.wait = A.settleS;
    return true;
  }

  private clear(): void {
    this.time = this.frames = this.longest = this.second = 0;
  }
}
