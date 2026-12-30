// Names over the other cars, and what the rivals say while you race.
import type { Mood, RivalId } from '../game/grudge';
import { portrait } from '../people/portraits';
import { h } from './dom';

export interface Speech {
  id: RivalId;
  mood: Mood;
  name: string;
  color: string;
  text: string;
  seconds: number;
}

interface Tag {
  el: HTMLDivElement;
  /** Smallest scale at which the name still has 11 px. */
  min: number;
  on: boolean;
}

export class RivalHud {
  private readonly layer: HTMLDivElement;
  private readonly tags: Tag[] = [];
  private readonly box: HTMLDivElement;
  private readonly face: HTMLDivElement;
  private readonly who: HTMLElement;
  private readonly text: HTMLElement;
  private left = 0;
  /** Answers that wait until the first one is through. */
  private readonly next: Speech[] = [];

  constructor(root: HTMLElement) {
    this.layer = h('div', 'rtags', '', root);
    this.box = h('div', 'rsay', '', root);
    this.face = h('div', 'face', '', this.box);
    const t = h('div', 'txt', '', this.box);
    this.who = h('b', '', '', t);
    this.text = h('span', '', '', t);
  }

  /** One label per rival car. color set = one of the two named rivals. */
  setCars(cars: ReadonlyArray<{ name: string; color?: string; angry?: boolean }>): void {
    this.layer.replaceChildren();
    this.tags.length = 0;
    for (const c of cars) {
      const el = h('div', `rtag${c.color ? ' star' : ''}${c.angry ? ' angry' : ''}`, c.name.split(' ')[0]?.toUpperCase() ?? '', this.layer);
      if (c.color) el.style.setProperty('--c', c.color);
      this.tags.push({ el, on: false, min: 11 / (parseFloat(getComputedStyle(el).fontSize) || 11) });
    }
  }

  /** Screen position (px) of a label, or hidden. */
  place(i: number, show: boolean, x: number, y: number, scale: number, alpha: number): void {
    const t = this.tags[i];
    if (!t) return;
    if (show !== t.on) {
      t.on = show;
      t.el.style.display = show ? 'block' : 'none';
    }
    if (!show) return;
    t.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${Math.max(t.min, scale).toFixed(2)})`;
    t.el.style.opacity = alpha.toFixed(2);
  }

  /** Says it now; whatever was waiting is dropped. The others answer one after another. */
  say(first: Speech, ...answers: readonly Speech[]): void {
    this.next.length = 0;
    this.next.push(...answers);
    this.show(first);
  }

  /** Waits for the one who is speaking. One answer is enough. */
  answer(s: Speech): void {
    if (this.next.length === 0) this.next.push(s);
  }

  private show(s: Speech): void {
    this.face.innerHTML = portrait(s.id, s.mood);
    this.who.textContent = s.name.toUpperCase();
    this.text.textContent = s.text;
    this.box.style.setProperty('--c', s.color);
    this.box.classList.remove('on');
    void this.box.offsetWidth;
    this.box.classList.add('on');
    this.left = s.seconds;
  }

  /** A new start: nobody finishes an old sentence. */
  hush(): void {
    this.next.length = 0;
    this.left = 0;
    this.box.classList.remove('on');
  }

  get talking(): boolean {
    return this.left > 0;
  }

  update(dt: number): void {
    if (this.left <= 0) return;
    this.left -= dt;
    if (this.left > 0) return;
    const s = this.next.shift();
    if (s) this.show(s);
    else this.box.classList.remove('on');
  }
}
