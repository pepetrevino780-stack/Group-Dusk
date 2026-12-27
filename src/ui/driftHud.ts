// Drift read-out beside the car: a ring with the seconds, the rating so far and the points; when the
// drift ends a stamp with the verdict.
import { CONFIG } from '../config';
import type { DriftRating, DriftResult, DriftScore } from '../game/driftScore';

const D = CONFIG.drift.score;
const COLOR: Record<DriftRating, string> = { DRIFT: '#fff4e0', GOOD: '#39d98a', GREAT: '#2de2e6', PERFECT: '#ffd166', LEGENDARY: '#ff5ac8' };

export class DriftHud {
  private readonly live: HTMLDivElement;
  private readonly ring: HTMLDivElement;
  private readonly time: HTMLElement;
  private readonly label: HTMLElement;
  private readonly pts: HTMLElement;
  private readonly stamp: HTMLDivElement;
  private readonly chain: HTMLDivElement;
  private x = -1;
  private y = -1;
  private side = -1;
  private shown = false;
  private last = '';

  constructor(parent: HTMLElement) {
    const add = (cls: string, p: HTMLElement): HTMLDivElement => {
      const e = document.createElement('div');
      e.className = cls;
      p.appendChild(e);
      return e;
    };
    this.live = add('drift-live', parent);
    this.label = add('rate', this.live);
    this.ring = add('ring', this.live);
    this.time = document.createElement('b');
    this.ring.appendChild(this.time);
    this.pts = add('pts', this.live);
    this.stamp = add('drift-stamp', parent);
    this.chain = add('drift-chain', parent);
  }

  update(dt: number, d: DriftScore, x: number, y: number, side: number, rating: DriftRating): void {
    const on = d.active && d.timeS > 0.15;
    if (on !== this.shown) {
      this.shown = on;
      this.live.classList.toggle('on', on);
      if (on) this.x = -1;
    }
    if (side !== 0) this.side = side;
    const tx = x + this.side * Math.max(90, Math.min(190, window.innerWidth * 0.12));
    const k = this.x < 0 ? 1 : Math.min(1, dt * 9);
    this.x += (tx - this.x) * k;
    this.y += (y - this.y) * k;
    if (on) {
      this.live.style.transform = `translate(${this.x.toFixed(1)}px, ${this.y.toFixed(1)}px) translate(-50%, -60%)`;
      const t = d.timeS.toFixed(1);
      const key = `${t}|${rating}`;
      if (key !== this.last) {
        this.last = key;
        this.time.textContent = t;
        if (this.label.textContent !== rating) {
          this.label.textContent = rating;
          this.live.classList.remove('bump');
          void this.live.offsetWidth;
          this.live.classList.add('bump');
        }
        this.pts.textContent = `+${Math.round((d.points * d.multiplier) / 10) * 10}`;
        this.live.style.setProperty('--c', COLOR[rating]);
        const next = D.ratings.find((r) => r > d.timeS) ?? d.timeS;
        const prev = [...D.ratings].reverse().find((r) => r <= d.timeS) ?? 0;
        this.ring.style.setProperty('--p', `${next > prev ? Math.round(((d.timeS - prev) / (next - prev)) * 100) : 100}%`);
      }
    }
    const chain = d.combo > 0 && (d.comboLeftS > 0 || d.active);
    this.chain.classList.toggle('on', chain);
    if (chain) {
      const text = `DRIFT CHAIN ×${d.multiplier}`;
      if (this.chain.textContent !== text) this.chain.textContent = text;
      this.chain.style.setProperty('--p', `${d.active ? 100 : Math.round((d.comboLeftS / D.comboS) * 100)}%`);
    }
  }

  result(r: DriftResult): void {
    const s = this.stamp;
    const bad = r.kind === 'crash';
    s.replaceChildren();
    const head = document.createElement('b');
    head.textContent = bad ? 'BONK!' : r.kind === 'scrappy' ? 'SCRAPPY' : r.rating === 'DRIFT' ? 'NICE' : r.rating;
    const sub = document.createElement('span');
    sub.textContent = bad ? (r.combo > 0 ? 'CHAIN LOST' : 'DRIFT LOST') : `+${r.points} · ${r.timeS.toFixed(2)} s${r.clean ? ' · CLEAN EXIT' : ''}${r.combo > 1 ? ` · CHAIN ${r.combo}` : ''}`;
    s.append(head, sub);
    s.style.setProperty('--c', bad ? '#ff4f4f' : r.kind === 'scrappy' ? '#b9a8d0' : COLOR[r.rating]);
    s.style.left = `${this.x.toFixed(0)}px`;
    s.style.top = `${(this.y - 34).toFixed(0)}px`;
    s.classList.remove('on');
    void s.offsetWidth;
    s.classList.add('on');
  }

  clear(): void {
    this.stamp.classList.remove('on');
    this.chain.classList.remove('on');
    this.live.classList.remove('on');
    this.shown = false;
  }
}
