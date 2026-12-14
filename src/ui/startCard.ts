// Pre-drive card (phase 5 stand-in for the main menu / pre-stage screens of phase 6): stage
// name, medal targets or PB, and one big "Drive" button per available stage.
import './screens.css';
import type { Medal } from '../types';
import { formatTime } from '../game/medals';

export interface StartChoice {
  id: string;
  name: string;
  bestMs: number | null;
  medal: Medal;
  goldMs: number;
}

export class StartCard {
  private readonly root: HTMLDivElement;
  private readonly keyHandler: (e: KeyboardEvent) => void;

  constructor(parent: HTMLElement, title: string, subtitle: string, choices: StartChoice[], onDrive: (id: string) => void) {
    this.root = document.createElement('div');
    this.root.className = 'gd-ui';
    const card = document.createElement('div');
    card.className = 'gd-panel start-card';
    const h = document.createElement('h1');
    h.textContent = title;
    const p = document.createElement('p');
    p.textContent = subtitle;
    card.append(h, p);
    const buttons: HTMLButtonElement[] = [];
    for (const c of choices) {
      const info = document.createElement('div');
      info.className = 'medals';
      info.textContent = c.bestMs !== null ? `${c.name.toUpperCase()}  BEST ${formatTime(c.bestMs)}  ${c.medal.toUpperCase()}` : `${c.name.toUpperCase()}  GOLD ${formatTime(c.goldMs)}`;
      const b = document.createElement('button');
      b.className = buttons.length === 0 ? 'gd-btn' : 'gd-btn alt';
      b.textContent = choices.length === 1 ? 'DRIVE' : `DRIVE ${c.name.toUpperCase()}`;
      b.addEventListener('click', () => onDrive(c.id));
      buttons.push(b);
      card.append(info, b);
    }
    this.root.appendChild(card);
    parent.appendChild(this.root);
    buttons[0]?.focus();
    this.keyHandler = (e) => {
      if (e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter') {
        e.preventDefault();
        const f = document.activeElement;
        (f instanceof HTMLButtonElement && card.contains(f) ? f : buttons[0])?.click();
      } else if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
        e.preventDefault();
        const i = buttons.findIndex((b) => b === document.activeElement);
        const n = buttons.length;
        buttons[(i + (e.code === 'ArrowDown' ? 1 : n - 1) + n) % n]?.focus();
      }
    };
    window.addEventListener('keydown', this.keyHandler);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.keyHandler);
    this.root.remove();
  }
}
