// Tutorial logic (section 20): trigger order, done conditions, superseding, hood weakening.
import { CONFIG } from '../src/config';
import { describe, expect, it } from 'vitest';
import { Tutorial, tutorialSteps, type TutorialInput } from '../src/game/tutorial';
import { generateStage } from '../src/stage/stageGen';
import { getStage } from '../src/stage/stages';

const base = (s: number, o: Partial<TutorialInput> = {}): TutorialInput => ({ s, speed: 0, steer: 0, handbrake: false, airborne: false, landed: false, dt: 1 / 60, ...o });

describe('tutorial', () => {
  const d = generateStage(getStage('forest-01'));
  const steps = tutorialSteps(d.notes, d.jumps, d.params.barriers[0]?.from ?? null);

  const at2 = CONFIG.tutorial.steerAtM;

  it('has the six section-20 steps at their distances', () => {
    expect(steps.map((s) => s.id)).toEqual([1, 2, 3, 4, 5, 6]);
    const at = Object.fromEntries(steps.map((s) => [s.id, s.at]));
    expect(at[2]).toBe(CONFIG.tutorial.steerAtM);
    expect(at[4]).toBeGreaterThan(400); // jump
    expect(at[5]).toBeGreaterThan(at[4] ?? 0); // the bend after it
    expect(at[6]).toBeGreaterThan(at[5] ?? 0); // soft barrier
    expect(steps.find((s) => s.id === 3)?.text).toMatch(/= \S+ bend/);
  });

  it('prompt 1 waits for speed, prompt 2 for 0.5 s of steering', () => {
    const t = new Tutorial(steps);
    t.update(base(0));
    expect(t.active?.id).toBe(1);
    t.update(base(1, { speed: 2 }));
    expect(t.active?.id).toBe(1);
    t.update(base(2, { speed: 3 })); // 10.8 km/h
    expect(t.completed?.id).toBe(1);
    t.update(base(at2 + 1));
    expect(t.active?.id).toBe(2);
    for (let i = 0; i < 29; i++) t.update(base(at2 + 2, { steer: 1 }));
    expect(t.active?.id).toBe(2);
    t.update(base(at2 + 2, { steer: 1 }));
    expect(t.completed?.id).toBe(2);
  });

  it('a later trigger supersedes an unfinished prompt; step 6 weakens the hood once', () => {
    const t = new Tutorial(steps);
    t.update(base(0));
    t.update(base(at2 + 5)); // step 1 superseded by step 2
    expect(t.active?.id).toBe(2);
    let weakened = 0;
    for (let s = at2 + 5; s < 2600; s += 1) {
      t.update(base(s, { handbrake: s > 1900 }));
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
