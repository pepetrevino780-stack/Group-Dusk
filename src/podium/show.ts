// The podium between the finish line and the results: runs the ceremony, its captions and its sounds.
import './podium.css';
import type { App, DrivePlan } from '../game/app';
import { RIVALS } from '../game/grudge';
import { winCount } from '../game/career';
import { DIFFICULTY_LABEL } from '../game/difficulty';
import type { CareerOutcome } from '../game/results';
import { CAREER_IDS } from '../stage/stages';
import { cup } from '../ui/cups';
import { formatTime } from '../game/medals';
import type { RaceResult } from '../game/session';
import { h } from '../ui/dom';
import type { Screen } from '../ui/router';
import { castOf, type CastMember, type Racer } from './cast';
import { Ceremony } from './ceremony';

const PLACE = ['1ST', '2ND', '3RD'] as const;
const nth = (n: number): string => PLACE[n - 1] ?? `${n}TH`;
/** Keys still held from the last corner must not skip it. */
const GUARD_MS = 900;

/** Races that end on a podium: rivals on the road, and not the first lesson. */
export function hasPodium(app: App, plan: DrivePlan, r: RaceResult): boolean {
  return app.settings.podium && !plan.tutorial && !plan.testDrive && (plan.mode === 'career' || plan.mode === 'challenge') && r.rivals.length >= 1;
}

export class PodiumShow {
  private readonly app: App;
  private readonly ceremony: Ceremony;
  private readonly top: readonly CastMember[];
  private readonly place: number;
  /** What each of them says when the camera is on them. */
  private readonly lines = new Map<number, string>();
  private readonly career: CareerOutcome | null;
  private readonly onDone: () => void;
  private readonly openedAt = performance.now();
  private caption: HTMLElement | null = null;
  private spot = -1;
  private over = false;
  private noise = 0;

  constructor(app: App, plan: DrivePlan, r: RaceResult, career: CareerOutcome | null, onDone: () => void) {
    this.app = app;
    this.career = career;
    this.onDone = onDone;
    const look = plan.setup.look;
    const list: Racer[] = [
      { name: app.save.data.driver.name || 'YOU', you: true, driver: app.save.data.driver, carId: plan.setup.carId, primary: look.primary, secondary: look.secondary, number: look.raceNumber, timeMs: r.timeMs, u: Infinity },
      ...r.rivals.map((v): Racer => ({ name: v.name, you: false, ...(v.id ? { id: v.id } : {}), carId: v.carId, primary: v.primary, secondary: v.secondary, number: v.number, timeMs: v.finishMs, u: v.u })),
    ];
    const cast = castOf(list, (id) => RIVALS[id].color);
    this.top = cast.top;
    this.place = cast.place;
    for (const m of cast.top) {
      if (m.racer.you) continue;
      const p = m.place as 1 | 2 | 3;
      this.lines.set(p, m.racer.id ? app.talk.podium(m.racer.id, p, cast.place, app.save.data.driver.name) : app.talk.filler(m.racer.name, p));
    }
    this.ceremony = new Ceremony({ top: cast.top, beside: cast.beside, title: plan.params.name, biome: plan.params.def.biome, low: app.settings.quality === 'low', calm: app.settings.reduceMotion, level: career?.difficulty ?? null });
  }

  /** The captions, over the 3D view. */
  screen(): Screen {
    return {
      id: 'podium',
      enter: (root) => {
        root.classList.add('clear');
        const box = h('div', 'pod', '', root);
        const c = this.career;
        if (c) box.classList.add(`lv-${c.difficulty}`);
        if (c?.won) this.victory(box, c);
        else {
          const head = h('div', 'pod-head', '', box);
          h('b', '', this.place <= 3 ? `YOU FINISHED ${nth(this.place)}` : 'PODIUM', head);
          if (this.place > 3) h('span', '', `YOU FINISHED ${nth(this.place)}`, head);
          if (c) h('em', 'pod-lv', DIFFICULTY_LABEL[c.difficulty], head);
        }
        this.caption = h('div', 'pod-cap', '', box);
        h('div', 'pod-skip', this.app.mobile ? 'TAP FOR THE RESULTS' : 'ANY KEY FOR THE RESULTS', box);
        window.addEventListener('keydown', this.onKey, true);
        root.addEventListener('pointerdown', this.onTap);
        this.spot = -1;
        this.captions();
      },
      exit: () => {
        window.removeEventListener('keydown', this.onKey, true);
        this.caption = null;
      },
      back: () => this.next(),
    };
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.code === 'KeyR') return; // straight into the next attempt
    e.preventDefault(); // the same press must not hit a button of the results
    if (e.repeat || performance.now() - this.openedAt < GUARD_MS) return;
    e.stopImmediatePropagation();
    this.next();
  };

  private readonly onTap = (): void => {
    if (performance.now() - this.openedAt >= GUARD_MS) this.next();
  };

  /** Results open; the podium goes on behind them. */
  private next(): void {
    if (this.over) return;
    this.over = true;
    this.ceremony.skip();
    this.ceremony.shift = -0.23;
    this.onDone();
  }

  /** A Career win, in the metal of its difficulty; on Hard with the count toward the whole Career. */
  private victory(box: HTMLElement, c: CareerOutcome): void {
    const v = h('div', 'pod-win', '', box);
    cup(v, c.difficulty, true);
    const t = h('div', '', '', v);
    h('b', '', `${DIFFICULTY_LABEL[c.difficulty]} VICTORY`, t);
    const n = winCount(this.app.save.data.career, c.difficulty);
    h('span', '', c.difficulty === 'hard' ? `${c.first ? 'HARD ACHIEVEMENT · ' : ''}${n} OF ${CAREER_IDS.length} HARD WINS` : c.first ? `FIRST TIME · ${n} OF ${CAREER_IDS.length} RACES` : 'WON AGAIN', t);
  }

  private card(m: CastMember, big: boolean): HTMLElement {
    const c = h('div', `pod-card p${m.place}${m.racer.you ? ' you' : ''}`);
    c.style.setProperty('--c', m.color);
    h('i', '', nth(m.place), c);
    const t = h('div', '', '', c);
    h('b', '', m.racer.name, t);
    const first = this.top[0]?.racer.timeMs ?? -1;
    const time = m.racer.timeMs < 0 ? '' : m.place === 1 ? formatTime(m.racer.timeMs) : `+${((m.racer.timeMs - first) / 1000).toFixed(2)} s`;
    h('span', '', [m.racer.id ? RIVALS[m.racer.id].nick : this.app.carName(m.racer.carId).toUpperCase(), time].filter(Boolean).join('  ·  '), t);
    const line = this.lines.get(m.place);
    if (big && line) h('em', '', `“${line}”`, t);
    return c;
  }

  private captions(): void {
    const s = this.ceremony.spot;
    if (s === this.spot || !this.caption) return;
    const first = this.spot === -1 && s === 0;
    this.spot = s;
    this.caption.replaceChildren();
    this.caption.classList.toggle('all', s === 0);
    this.caption.parentElement?.classList.toggle('wide', s === 0);
    const one = this.top.find((m) => m.place === s);
    if (one) this.caption.appendChild(this.card(one, true));
    else for (const p of [2, 1, 3]) {
      const m = this.top.find((x) => x.place === p);
      if (m) this.caption.appendChild(this.card(m, false));
    }
    if (first) return;
    const a = this.app.audio;
    if (s === 1) a.finishStinger(4);
    else if (s > 1) a.tone(s === 3 ? 392 : 494, 0.28, 0.16, 'triangle', 'sfx', undefined, 0.3);
  }

  /** Instead of the race view, once per frame. */
  frame(dt: number): void {
    const rc = this.app.rc;
    this.ceremony.update(Math.min(dt, 0.05), rc.camera.aspect);
    this.captions();
    const loud = this.over ? 0.35 : this.ceremony.spot === 1 || this.ceremony.spot === 0 ? 1 : 0.6;
    this.noise += (loud - this.noise) * Math.min(1, dt * 2);
    this.app.crowdNoise(this.noise);
    this.ceremony.render(rc.renderer);
    if (!this.over && this.ceremony.done) this.next();
  }

  dispose(): void {
    this.over = true;
    this.ceremony.dispose();
  }
}
