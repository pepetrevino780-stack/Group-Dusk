// Tutorial on forest-01 (section 20): prompts appear at trigger distances, stay until done, then
// fade. Never pauses or blocks input. Logic only (no DOM); ui/tutorialOverlay.ts shows it.
import { CONFIG } from '../config';
import type { PaceNote } from '../types';

export type TutorialStepId = 1 | 2 | 3 | 4 | 5 | 6;

export interface TutorialInput {
  /** Distance along the stage (m). */
  s: number;
  speed: number;
  steer: number;
  handbrake: boolean;
  airborne: boolean;
  landed: boolean;
  dt: number;
}

export interface TutorialStep {
  id: TutorialStepId;
  text: string;
  /** Distance where the prompt appears. */
  at: number;
  /** Distance after which the step counts as done anyway ("corner passed"). */
  passAt: number;
}

const TU = CONFIG.tutorial;

/** `touch`: a phone, where the car keeps its foot down by itself. */
export function tutorialSteps(notes: readonly PaceNote[], jumps: readonly number[], barrierFrom: number | null, touch = false): TutorialStep[] {
  // Step 3 explains the first real pace note after the steering bend (spec: "4 = medium bend").
  const firstNote = notes.find((n) => n.dir !== 'S' && n.distanceM > TU.steerAtM + TU.cornerPassM);
  const hairpin = notes.find((n) => n.dir !== 'S' && n.severity <= 2);
  const jump = jumps[0];
  const steps: TutorialStep[] = [{ id: 1, text: touch ? 'The car drives by itself: you steer' : 'Hold ▲ or W to drive', at: 0, passAt: Infinity }];
  steps.push({ id: 2, text: touch ? 'Steer with ◀ ▶' : 'Steer with ◀ ▶ or A D', at: TU.steerAtM, passAt: Infinity });
  if (firstNote) {
    steps.push({ id: 3, text: `This is a pace note: ${firstNote.severity} = ${severityWord(firstNote.severity)} bend`, at: firstNote.distanceM - TU.noteLeadM, passAt: firstNote.distanceM + TU.cornerPassM });
  }
  if (jump !== undefined) steps.push({ id: 4, text: 'In the air: steer to land straight', at: jump - TU.jumpLeadM, passAt: jump + TU.jumpPassM });
  // No tight bend here (the tracks are built for full speed): show that the gas can stay down
  const last = notes.filter((n) => n.dir !== 'S' && n.distanceM > (jump ?? 0) + TU.jumpPassM + TU.hairpinLeadM)[0];
  if (!hairpin && last) steps.push({ id: 5, text: 'Keep the gas down: this bend goes flat out', at: last.distanceM - TU.hairpinLeadM, passAt: last.distanceM + TU.cornerPassM });
  if (hairpin) steps.push({ id: 5, text: touch ? 'Tap HANDBRAKE to slide round' : 'Tap SPACE to slide round', at: hairpin.distanceM - TU.hairpinLeadM, passAt: hairpin.distanceM + TU.cornerPassM });
  if (barrierFrom !== null) steps.push({ id: 6, text: '', at: barrierFrom - TU.barrierLeadM, passAt: barrierFrom + TU.cornerPassM });
  return steps;
}

export function severityWord(sev: PaceNote['severity']): string {
  return ['', 'hairpin', 'tight', 'slow', 'medium', 'fast', 'flat-out'][sev] ?? '';
}

export class Tutorial {
  readonly steps: TutorialStep[];
  private idx = 0;
  /** Step currently shown (null between prompts). */
  active: TutorialStep | null = null;
  private steerTime = 0;
  private wasAir = false;
  skipped = false;
  /** Set for one update when a step starts or ends (for analytics / the overlay). */
  started: TutorialStep | null = null;
  completed: TutorialStep | null = null;
  /** Step 6: weaken the hood once, when entering the soft-barrier zone. */
  weakenHood = false;

  constructor(steps: TutorialStep[]) {
    this.steps = steps;
  }

  reset(): void {
    this.idx = 0;
    this.active = null;
    this.steerTime = 0;
    this.wasAir = false;
    this.started = null;
    this.completed = null;
    this.weakenHood = false;
  }

  get done(): boolean {
    return this.idx >= this.steps.length && this.active === null;
  }

  update(i: TutorialInput): void {
    this.started = null;
    this.completed = null;
    this.weakenHood = false;
    if (this.skipped) return;
    const a = this.active;
    if (a !== null) {
      // The next prompt's trigger supersedes an unfinished one (prompts never pile up or block).
      const upcoming = this.steps[this.idx];
      if ((upcoming && i.s >= upcoming.at) || this.isDone(a, i)) {
        this.completed = a;
        this.active = null;
      }
    }
    if (this.active !== null) return;
    const next = this.steps[this.idx];
    if (!next || i.s < next.at) return;
    this.idx++;
    this.started = next;
    if (next.id === 6) {
      this.weakenHood = true; // no prompt: a light hit flaps the hood
      return;
    }
    this.active = next;
    this.steerTime = 0;
    this.wasAir = false;
  }

  private isDone(a: TutorialStep, i: TutorialInput): boolean {
    switch (a.id) {
      case 1:
        return Math.abs(i.speed) * 3.6 > TU.driveKmh;
      case 2:
        if (Math.abs(i.steer) > TU.steerMin) this.steerTime += i.dt;
        return this.steerTime >= TU.steerS - 1e-6;
      case 4:
        if (i.airborne && i.s > a.at) this.wasAir = true;
        return i.s >= a.passAt || (this.wasAir && i.landed);
      case 5:
        return i.s >= a.passAt || i.handbrake;
      default:
        return i.s >= a.passAt;
    }
  }
}
