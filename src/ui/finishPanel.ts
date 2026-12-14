// Finish panel (section 19, phase-5 subset): time, splits vs PB, medal (shape + label), PB,
// [Retry] [Next]. Retry restarts instantly (no ad, no loading).
import './screens.css';
import type { Medal } from '../types';
import { formatDelta, formatTime } from '../game/medals';

export interface FinishInfo {
  stageName: string;
  timeMs: number;
  splitsMs: number[];
  pbSplitsMs: number[] | null;
  previousBestMs: number | null;
  improved: boolean;
  medal: Medal;
  legacyGhost: boolean;
  tip: string;
  nextLabel: string | null;
}

const MEDAL_LABEL: Record<Medal, string> = { none: 'NO MEDAL', bronze: 'BRONZE', silver: 'SILVER', gold: 'GOLD', author: 'AUTHOR' };

export class FinishPanel {
  private readonly root: HTMLDivElement;
  private readonly onRetry: () => void;
  private readonly onNext: () => void;
  private readonly keyHandler: (e: KeyboardEvent) => void;
  private panel: HTMLDivElement | null = null;
  private nextAvailable = false;

  constructor(parent: HTMLElement, onRetry: () => void, onNext: () => void) {
    this.onRetry = onRetry;
    this.onNext = onNext;
    this.root = document.createElement('div');
    this.root.className = 'gd-ui';
    parent.appendChild(this.root);
    this.keyHandler = (e) => {
      if (!this.panel) return;
      if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        const f = document.activeElement;
        if (f instanceof HTMLButtonElement && this.panel.contains(f)) f.click();
        else this.onRetry();
      } else if (e.code === 'KeyN' && this.nextAvailable) {
        this.onNext();
      }
    };
    window.addEventListener('keydown', this.keyHandler);
  }

  setColorBlind(on: boolean): void {
    this.root.classList.toggle('cb', on);
  }

  get visible(): boolean {
    return this.panel !== null;
  }

  show(f: FinishInfo): void {
    this.hide();
    const p = document.createElement('div');
    p.className = 'gd-panel finish';
    const add = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text: string, parent: HTMLElement = p): HTMLElementTagNameMap[K] => {
      const e = document.createElement(tag);
      e.className = cls;
      e.textContent = text;
      parent.appendChild(e);
      return e;
    };
    add('h2', '', `${f.stageName.toUpperCase()} — FINISH`);
    add('div', 'ftime', formatTime(f.timeMs));
    if (f.improved) add('div', 'fpb new', f.previousBestMs === null ? 'FIRST TIME SET' : `NEW BEST  ${formatDelta(f.timeMs - f.previousBestMs)}`);
    else if (f.previousBestMs !== null) add('div', 'fpb', `BEST ${formatTime(f.previousBestMs)}  ${formatDelta(f.timeMs - f.previousBestMs)}`);
    const medal = add('div', `medal medal-${f.medal}`, '');
    medal.appendChild(document.createElement('i'));
    add('span', '', MEDAL_LABEL[f.medal], medal);
    if (f.splitsMs.length > 0) {
      const t = add('table', '', '');
      f.splitsMs.forEach((ms, k) => {
        const tr = document.createElement('tr');
        const last = k === f.splitsMs.length - 1;
        add('td', '', last ? 'FINISH' : `CP ${k + 1}`, tr);
        add('td', '', formatTime(ms), tr);
        const pb = f.pbSplitsMs?.[k];
        if (pb !== undefined) {
          const d = ms - pb;
          add('td', d <= 0 ? 'ahead' : 'behind', `${d <= 0 ? '▼' : '▲'} ${formatDelta(d)}`, tr);
        }
        t.appendChild(tr);
      });
    }
    if (f.legacyGhost) add('div', 'fnote', 'PB ghost recorded with an older physics version (legacy)');
    if (f.tip) add('div', 'ftip', f.tip);
    const btns = add('div', 'fbtns', '');
    const retry = add('button', 'gd-btn', 'RETRY  [R]', btns);
    retry.addEventListener('click', () => this.onRetry());
    this.nextAvailable = f.nextLabel !== null;
    if (f.nextLabel !== null) {
      const next = add('button', 'gd-btn alt', `NEXT: ${f.nextLabel.toUpperCase()}  [N]`, btns);
      next.addEventListener('click', () => this.onNext());
    }
    this.root.appendChild(p);
    this.panel = p;
  }

  hide(): void {
    this.panel?.remove();
    this.panel = null;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.keyHandler);
    this.root.remove();
  }
}
