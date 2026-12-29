import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { defend, draftStep, inTow, type PackCar } from '../src/game/ai/pack';

const car = (u: number, lat: number, speed = 30): PackCar => ({ u, lat, speed });

describe('competitive rivals', () => {
  it('get a tow only right behind a car', () => {
    expect(inTow([car(0, 0), car(12, 0.5)], 0)).toBe(true);
    expect(inTow([car(0, 0), car(12, 3)], 0)).toBe(false);
    expect(inTow([car(0, 0), car(60, 0)], 0)).toBe(false);
    expect(draftStep(1, true, 1)).toBe(1);
    expect(draftStep(0, false, 1)).toBe(0);
  });

  it('cover the line of a car closing in, but leave room and never in a tight corner', () => {
    const me = car(20, 0, 30);
    const move = defend(me, car(8, 2.5, 33), 0, 5, 0, 0.8, 0);
    expect(move).toBeGreaterThan(0.5);
    expect(move).toBeLessThanOrEqual(CONFIG.pack.defendMax * 0.8);
    expect(defend(me, car(8, 2.5, 33), 0, 5, 0, 0.8, 0.03)).toBe(0); // corner
    expect(defend(me, car(18, 2.5, 33), 0, 5, 0, 0.8, 0)).toBe(0); // already alongside
  });
});
