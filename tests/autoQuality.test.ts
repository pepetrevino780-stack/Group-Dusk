// QUALITY: AUTO finds a level that runs smoothly on made-up devices, and leaves good ones alone.
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { AutoQuality, ladder, type Level } from '../src/render/autoQuality';
import { defaultSettings } from '../src/game/settings';
import { parseSave } from '../src/core/save';

/** Races of `seconds` on a device that shows `fps(level)` pictures a second (at most its screen's `hz`). */
function drive(a: AutoQuality, fps: (l: Level) => number, seconds: number, hz = 60, hitch = 0): number {
  let changes = 0;
  let next = 5;
  for (let t = 0; t < seconds; ) {
    let dt = 1 / Math.min(hz, fps(a.level));
    if (hitch && t > next) {
      dt = hitch;
      next = t + 5;
    }
    t += dt;
    if (a.note(dt)) changes++;
  }
  return changes;
}

describe('automatic quality', () => {
  it('leaves a quick computer on the best picture, also with a hitch now and then', () => {
    const a = new AutoQuality('high', 1, 0);
    expect(drive(a, () => 200, 120, 60, 0.4)).toBe(0);
    expect(a.level.quality).toBe('high');
    expect(a.climb()).toBe(false);
  });

  it('takes a slow computer down to the first level that runs, within seconds', () => {
    const a = new AutoQuality('high', 1, 0);
    drive(a, (l) => (l.quality === 'high' ? 30 : 58), 9);
    expect(a.level.quality).toBe('low');
    const settled = a.level.pixels;
    drive(a, (l) => (l.quality === 'high' ? 30 : 58), 60);
    expect(a.level.pixels).toBe(settled);
  });

  it('a weak phone loses pixels until it runs, a strong one gains them between races, never during one', () => {
    const weak = new AutoQuality('low', 3, 0);
    expect(weak.level.pixels).toBe(CONFIG.autoQuality.lowStart);
    drive(weak, (l) => 40 / l.pixels ** 1.2, 30);
    expect(weak.level.pixels).toBeLessThanOrEqual(0.8);
    expect(40 / weak.level.pixels ** 1.2).toBeGreaterThan(CONFIG.autoQuality.downFps);
    const strong = new AutoQuality('low', 3, 0);
    for (let race = 0; race < 4; race++) {
      expect(drive(strong, () => 60, 60)).toBe(0);
      strong.climb();
    }
    expect(strong.level).toEqual({ quality: 'low', pixels: 2 });
  });

  it('a step up that was too much is taken back and not tried again', () => {
    const a = new AutoQuality('low', 3, 0);
    const fps = (l: Level): number => (l.pixels > 1.25 ? 38 : 60);
    drive(a, fps, 60);
    expect(a.climb()).toBe(true);
    drive(a, fps, 60);
    expect(a.level.pixels).toBe(1.25);
    expect(a.climb()).toBe(false);
  });

  it('a screen that shows 30 pictures a second whatever happens gets its sharp picture back', () => {
    const a = new AutoQuality('low', 2, 0);
    drive(a, () => 30, 60);
    expect(a.level.pixels).toBe(CONFIG.autoQuality.lowStart);
    expect(drive(a, () => 30, 60)).toBe(0);
  });

  it('a hopelessly slow device stays at the bottom, also when nothing seems to help', () => {
    const a = new AutoQuality('high', 2, 0);
    drive(a, () => 5, 120);
    expect(a.level).toEqual({ quality: 'low', pixels: 0.65 });
  });

  it('has only steps that this screen can show', () => {
    expect(ladder('high', 1)).toEqual([{ quality: 'high', pixels: 1 }, { quality: 'low', pixels: 1 }, { quality: 'low', pixels: 0.8 }, { quality: 'low', pixels: 0.65 }]);
    expect(ladder('high', 2).map((l) => l.pixels)).toEqual([2, 1.5, 1, 1, 0.8, 0.65]);
    expect(new AutoQuality('low', 1, 0).level.pixels).toBe(1);
  });

  it('is on for everybody, and what it found stays in the save', () => {
    expect(defaultSettings(true).autoQuality).toBe(true);
    const s = parseSave(JSON.stringify({ settings: { quality: 'low', autoQuality: true, pixels: 0.8 } }), false).settings;
    expect([s.quality, s.autoQuality, s.pixels]).toEqual(['low', true, 0.8]);
    expect(new AutoQuality(s.quality, 1, s.pixels).level.pixels).toBe(0.8);
    expect(parseSave(JSON.stringify({ settings: { pixels: 'many' } }), false).settings.pixels).toBe(0);
  });
});
