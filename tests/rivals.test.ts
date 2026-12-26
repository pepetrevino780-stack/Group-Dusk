import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { parseSave } from '../src/core/save';
import { defend, draftStep, inTow, type PackCar } from '../src/game/ai/pack';
import { careerPace } from '../src/game/field';
import { nextForm } from '../src/game/form';

const F = CONFIG.field.form;
const car = (u: number, lat: number, speed = 30): PackCar => ({ u, lat, speed });

describe('competitive rivals', () => {
  it('follow the player\'s form: faster after wins, slower after bad races, within limits', () => {
    expect(nextForm(0, 1, 6)).toBe(1);
    expect(nextForm(0, 2, 6)).toBe(0);
    expect(nextForm(0, 5, 6)).toBe(-1);
    expect(nextForm(F.max, 1, 6)).toBe(F.max);
    expect(nextForm(F.min, 6, 6)).toBe(F.min);
    expect(nextForm(2, 1, 1)).toBe(2); // nobody to beat
    expect(careerPace(1, 3)[1]).toBeGreaterThan(careerPace(1, 0)[1]);
  });

  it('saves keep the form; newcomers start easy, old saves with races do not', () => {
    expect(parseSave(null).form).toBe(F.start);
    expect(parseSave(JSON.stringify({ v: 2, races: 9 })).form).toBe(F.veteran);
    expect(parseSave(JSON.stringify({ v: 2, races: 9, form: 4 })).form).toBe(4);
  });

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
