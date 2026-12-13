import { describe, expect, it } from 'vitest';
import { FixedLoop, type FixedStepHooks } from '../src/core/loop';

function countingHooks(): FixedStepHooks & { ticks: number; renders: number; order: string[] } {
  const h = {
    ticks: 0,
    renders: 0,
    order: [] as string[],
    savePrevTransforms: () => h.order.push('prev'),
    pollInput: () => h.order.push('input'),
    fixedUpdate: () => {
      h.ticks++;
      h.order.push('fixed');
    },
    stepPhysics: () => h.order.push('step'),
    drainEvents: () => h.order.push('drain'),
    postPhysics: () => h.order.push('post'),
    render: () => {
      h.renders++;
    },
  };
  return h;
}

function runAtHz(hz: number, seconds: number): number {
  const h = countingHooks();
  const loop = new FixedLoop(h);
  const frames = Math.round(hz * seconds);
  for (let i = 0; i <= frames; i++) loop.frame((i * 1000) / hz);
  return h.ticks;
}

describe('FixedLoop', () => {
  it('runs the same number of ticks at 30/60/144/165 Hz', () => {
    const counts = [30, 60, 144, 165].map((hz) => runAtHz(hz, 10));
    expect(counts).toEqual([600, 600, 600, 600]);
  });

  it('calls hooks in the spec order', () => {
    const h = countingHooks();
    const loop = new FixedLoop(h);
    loop.frame(0);
    loop.frame(1000 / 60);
    expect(h.order).toEqual(['prev', 'input', 'fixed', 'step', 'drain', 'post']);
  });

  it('clamps long frames (tab switch) to maxFrame', () => {
    const h = countingHooks();
    const loop = new FixedLoop(h);
    loop.frame(0);
    loop.frame(10_000); // 10 s gap
    expect(h.ticks).toBe(15); // 0.25 s * 60
  });

  it('slow-mo scales tick consumption, not step', () => {
    const h = countingHooks();
    const loop = new FixedLoop(h);
    loop.timeScale = 0.5;
    for (let i = 0; i <= 120; i++) loop.frame((i * 1000) / 60);
    expect(h.ticks).toBe(60);
    expect(loop.step).toBeCloseTo(1 / 60, 12);
  });

  it('does not tick while paused but still renders', () => {
    const h = countingHooks();
    const loop = new FixedLoop(h);
    loop.paused = true;
    for (let i = 0; i <= 60; i++) loop.frame((i * 1000) / 60);
    expect(h.ticks).toBe(0);
    expect(h.renders).toBe(61);
  });
});
