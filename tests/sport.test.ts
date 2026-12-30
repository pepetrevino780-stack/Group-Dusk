// SPORT handling: the wheel answers at once in every car, nobody spins without asking for it, and Easy stays Easy.
import { beforeAll, describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { emptyInput, smoothDigital } from '../src/core/input';
import { initRapier } from '../src/core/physics';
import { ALL_CARS, type CarId, type Ground, type InputState } from '../src/types';
import { makeOpenSim } from './helpers/sim';

beforeAll(() => initRapier());

const DT = 1 / 60;
type Hands = (k: number) => Partial<InputState>;

/** Drives up to speed, then keys only. */
async function drive(car: CarId, ground: Ground, easy: boolean, kmh: number, ticks: number, hands: Hands, each: (k: number, yaw: number, slip: number) => void): Promise<void> {
  const s = await makeOpenSim(car, ground, easy);
  const input = emptyInput();
  for (let t = 0; s.car.speed * 3.6 < kmh && t < 2000; t++) s.tick(Object.assign(input, { throttle: 1 }));
  let steer = 0;
  for (let k = 1; k <= ticks; k++) {
    const h = { throttle: 0.6, brake: 0, handbrake: false, ...hands(k) };
    steer = smoothDigital(steer, h.steer ?? 0, DT, s.car.tuning.keys);
    s.tick(Object.assign(input, h, { steer }));
    each(k, -s.car.yawNow, s.car.speed > 5 ? Math.abs(s.car.slideAngle) * 57.3 : 0);
  }
  s.dispose();
}

interface Answer { early: number; second: number; flick: number; stop: number }

/** A second of right, half a second of left, then hands off. */
async function answer(car: CarId, ground: Ground, easy: boolean, kmh: number): Promise<Answer> {
  const out: Answer = { early: 0, second: 0, flick: 1, stop: 0 };
  let full = 0;
  await drive(car, ground, easy, kmh, 150, (k) => ({ steer: k <= 60 ? 1 : k <= 90 ? -1 : 0 }), (k, yaw) => {
    if (k <= 60) out.second += yaw * DT * 57.3;
    if (k === 15) out.early = out.second;
    if (k > 40 && k <= 60) full += yaw / 20;
    if (k > 60 && k <= 90 && out.flick === 1 && yaw < -full * 0.5) out.flick = (k - 60) * DT;
    if (k > 90 && Math.abs(yaw) > full * 0.12) out.stop = (k - 90) * DT;
  });
  return out;
}

describe('Sport handling', () => {
  it('answers a key at least as quickly as Easy, in every car, slow and fast', async () => {
    for (const car of ALL_CARS) for (const [ground, kmh] of [['gravel', 80], ['gravel', 170], ['tarmac', 140], ['snow', 110]] as const) {
      const sport = await answer(car, ground, false, kmh);
      const easy = await answer(car, ground, true, kmh);
      const who = `${car} on ${ground} at ${kmh}`;
      expect(sport.early, `${who}: turned after 0.25 s`).toBeGreaterThanOrEqual(easy.early);
      expect(sport.second, `${who}: turned after 1 s`).toBeGreaterThan(easy.second * 0.9);
      expect(sport.flick, `${who}: left to right`).toBeLessThan(easy.flick);
      expect(sport.stop, `${who}: runs straight again`).toBeLessThan(0.32);
    }
  }, 120000);

  it('never spins by itself: gas out of a slow bend, gas off or brakes in a fast one, quick flicks', async () => {
    const moves: Array<[string, number, Hands]> = [
      ['gas', 45, () => ({ steer: 1, throttle: 1 })],
      ['lift', 150, (k) => ({ steer: 1, throttle: k < 35 ? 1 : 0 })],
      ['brake', 150, (k) => ({ steer: 1, throttle: k < 35 ? 1 : 0, brake: k < 35 ? 0 : 1 })],
      ['flicks', 130, (k) => ({ steer: Math.floor(k / 22) % 2 ? -1 : 1, throttle: 1 })],
    ];
    for (const car of ALL_CARS) for (const ground of ['gravel', 'snow'] as const) for (const [name, kmh, hands] of moves) {
      let worst = 0;
      await drive(car, ground, false, kmh, 110, hands, (_, __, slip) => (worst = Math.max(worst, slip)));
      expect(worst, `${car} on ${ground}, ${name}`).toBeLessThan(40);
    }
  }, 120000);

  it('has the held slide too: a tap of the handbrake throws the tail out, letting go brings it back', async () => {
    for (const car of ALL_CARS) {
      let worst = 0;
      let last = 0;
      await drive(car, 'gravel', false, 90, 200, (k) => (k <= 80 ? { steer: 1, throttle: 1, handbrake: k > 6 && k < 16 } : { throttle: 0.5 }), (_, __, slip) => { worst = Math.max(worst, slip); last = slip; });
      expect(worst, car).toBeGreaterThan(20);
      expect(worst, car).toBeLessThan(75);
      expect(last, car).toBeLessThan(5);
    }
  }, 60000);

  it('is looser than Easy: less grip, less help, a tail that goes further', () => {
    const [E, S] = [CONFIG.easy, CONFIG.sport];
    expect(S.grip).toBeLessThan(E.grip);
    expect(S.maxG[3]).toBeLessThan(E.maxG[3]);
    expect(S.driftMaxDeg).toBeGreaterThan(E.driftMaxDeg);
    expect(S.throttleLossMul).toBeGreaterThan(E.throttleLossMul);
    expect(Object.keys(S).sort()).toEqual(Object.keys(E).sort());
  });

  it('turns the wheel faster per key press; Easy keeps its own pace', () => {
    expect(CONFIG.easy.keys).toBe(1);
    expect(smoothDigital(0, 1, DT, CONFIG.sport.keys)).toBeGreaterThan(smoothDigital(0, 1, DT) * 1.5);
    expect(smoothDigital(0.9, 1, 1, CONFIG.sport.keys)).toBe(1);
  });
});
