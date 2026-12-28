// Achievement unlock toasts (top centre). Queued, one at a time; never shown while driving
// (the App only evaluates achievements outside a running stage). Pointer-transparent.
import { CONFIG } from '../config';
import type { AchievementDef } from '../game/achievements';

const C = CONFIG.achievements;

export class AchToasts {
  private readonly el: HTMLDivElement;
  private readonly queue: string[][] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private held = false;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'gd-ach';
    this.el.setAttribute('role', 'status');
    this.el.setAttribute('aria-live', 'polite');
    parent.appendChild(this.el);
  }

  /** Queue toasts for new unlocks; more than toastMax at once collapse into a summary. */
  push(list: readonly AchievementDef[]): void {
    const shown = list.slice(0, C.toastMax);
    for (const a of shown) this.queue.push([`★ ACHIEVEMENT`, a.name.toUpperCase(), `+◆ ${a.reward}`]);
    const rest = list.slice(C.toastMax);
    if (rest.length > 0) {
      const coins = rest.reduce((n, a) => n + a.reward, 0);
      this.queue.push([`★ ACHIEVEMENTS`, `+${rest.length} MORE`, `+◆ ${coins}`]);
    }
    if (this.timer === null) this.next();
  }

  /** Nothing shows while another announcement has the screen. */
  hold(on: boolean): void {
    this.held = on;
    this.el.style.visibility = on ? 'hidden' : '';
    if (!on && this.timer === null && this.queue.length > 0) this.next();
  }

  private next(): void {
    const item = this.held ? undefined : this.queue.shift();
    if (!item) {
      this.el.classList.remove('on');
      this.timer = null;
      return;
    }
    this.el.replaceChildren();
    const [head, name, coins] = item;
    for (const [cls, text] of [['head', head], ['name', name], ['coins', coins]] as const) {
      const s = document.createElement('span');
      s.className = cls;
      s.textContent = text ?? '';
      this.el.appendChild(s);
    }
    this.el.classList.add('on');
    this.timer = setTimeout(() => {
      this.el.classList.remove('on');
      this.timer = setTimeout(() => this.next(), CONFIG.achievements.gapS * 1000);
    }, C.toastS * 1000);
  }

  dispose(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.el.remove();
  }
}
