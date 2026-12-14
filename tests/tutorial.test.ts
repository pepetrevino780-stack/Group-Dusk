// Tutorial logic (section 20): trigger order, done conditions, superseding, hood weakening.
import { describe, expect, it } from 'vitest';
import { Tutorial, tutorialSteps, type TutorialInput } from '../src/game/tutorial';
import { generateStage } from '../src/stage/stageGen';
import { getStage } from '../src/stage/stages';

const base = (s: number, o: Partial<TutorialInput> = {}): TutorialInput => ({ s, speed: 0, steer: 0, handbrake: false, airborne: false, landed: false, dt: 1 / 60, ...o });

describe('tutorial', () => {
  const d = generateStage(getStage('forest-01'));
  const steps = tutorialSteps(d.notes, d.jumps, d.params.barriers[0]?.from ?? null);

  it('has the six section-20 steps at their distances', () => {
    expect(steps.map((s) => s.id)).toEqual([1, 2, 3, 4, 5, 6]);
    const at = Object.fromEntries(steps.map((s) => [s.id, s.at]));
    expect(at[2]).toBe(120);
    expect(at[4]).toBeGreaterThan(300); // jump ~400 m
    expect(at[5]).toBeGreaterThan(420); // hairpin ~530 m
    expect(at[6]).toBeGreaterThan(560); // soft barrier ~620 m
    expect(steps.find((s) => s.id === 3)?.text).toContain('4 = medium bend');
  });

  it('prompt 1 waits for speed, prompt 2 for 0.5 s of steering', () => {
    const t = new Tutorial(steps);
    t.update(base(0));
    expect(t.active?.id).toBe(1);
    t.update(base(1, { speed: 2 }));
    expect(t.active?.id).toBe(1);
    t.update(base(2, { speed: 3 })); // 10.8 km/h
    expect(t.completed?.id).toBe(1);
    t.update(base(121));
    expect(t.active?.id).toBe(2);
    for (let i = 0; i < 29; i++) t.update(base(122, { steer: 1 }));
    expect(t.active?.id).toBe(2);
    t.update(base(122, { steer: 1 }));
    expect(t.completed?.id).toBe(2);
  });

  it('a later trigger supersedes an unfinished prompt; step 6 weakens the hood once', () => {
    const t = new Tutorial(steps);
    t.update(base(0));
    t.update(base(130)); // step 1 superseded by step 2
    expect(t.active?.id).toBe(2);
    let weakened = 0;
    for (let s = 130; s < 700; s += 1) {
      t.update(base(s, { handbrake: s > 500 }));
      if (t.weakenHood) weakened++;
    }
    expect(weakened).toBe(1);
    expect(t.done).toBe(true);
  });

  it('skip stops everything', () => {
    const t = new Tutorial(steps);
    t.skipped = true;
    t.update(base(0));
    expect(t.active).toBeNull();
  });
});
