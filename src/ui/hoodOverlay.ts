// In-car view with a hanging hood: the bent panel blocks the lower part of the windscreen and
// rises as the hood flaps open (section 9). HTML overlay; transform-only updates (no layout),
// written only when the value changes.
import { CONFIG } from '../config';

const O = CONFIG.hoodOverlay;

export class HoodOverlay {
  private readonly el: HTMLDivElement;
  private shown = false;
  private lastCover = -1;
  private lastColor = '';

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'hood-overlay';
    this.el.setAttribute('aria-hidden', 'true');
    parent.appendChild(this.el);
  }

  /** open: 0 closed .. 1 at the hinge limit. color: the car's body colour ('#rrggbb'). */
  update(visible: boolean, open: number, color: string): void {
    if (visible !== this.shown) {
      this.shown = visible;
      this.el.classList.toggle('on', visible);
    }
    if (!visible) return;
    if (color !== this.lastColor) {
      this.lastColor = color;
      this.el.style.setProperty('--hood', color);
    }
    const cover = O.baseCover + open * O.openCover; // fraction of the screen height
    if (Math.abs(cover - this.lastCover) < O.minDelta) return;
    this.lastCover = cover;
    const ty = (1 - cover / O.height) * 100;
    this.el.style.transform = `translateY(${ty.toFixed(1)}%) rotate(${(-open * O.tiltDeg).toFixed(2)}deg)`;
  }

  dispose(): void {
    this.el.remove();
  }
}
