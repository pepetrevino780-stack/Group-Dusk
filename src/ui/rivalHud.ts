// Names over the other cars, and what the two rivals shout at you while you race.
import type { Mood, RivalId } from '../game/grudge';
import { portrait } from '../people/portraits';
import { h } from './dom';

interface Tag {
  el: HTMLDivElement;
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
      this.tags.push({ el, on: false });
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
    t.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${scale.toFixed(2)})`;
    t.el.style.opacity = alpha.toFixed(2);
  }

  say(id: RivalId, mood: Mood, name: string, color: string, text: string, seconds: number): void {
    this.face.innerHTML = portrait(id, mood);
    this.who.textContent = name.toUpperCase();
    this.text.textContent = text;
    this.box.style.setProperty('--c', color);
    this.box.classList.remove('on');
    void this.box.offsetWidth;
    this.box.classList.add('on');
    this.left = seconds;
  }

  get talking(): boolean {
    return this.left > 0;
  }

  update(dt: number): void {
    if (this.left <= 0) return;
    this.left -= dt;
    if (this.left <= 0) this.box.classList.remove('on');
  }
}
