// Loading screen between races: a drawn dusk scene with your own car, the stage's name, who is racing and a
// tip. It stays as the frame of the opening shots (camera/flyby.ts); any key, tap or pad button skips those.
import type { SkyColors } from '../stage/scenery';
import './loading.css';
import { h } from './dom';
import { strips } from './loadingArt';
import { tipText, type Tip } from '../game/tips';
import type { Biome } from '../types';

export interface LoadingRival {
  name: string;
  sub: string;
  color: string;
  /** Portrait SVG. */
  face?: string;
}

export interface LoadingInfo {
  biome: Biome;
  /** Sky colours of the map, where they differ from its land's. */
  sky?: Partial<SkyColors> | undefined;
  seed: number;
  kicker: string;
  name: string;
  facts: readonly string[];
  /** Sponsor contracts of this race. */
  deals: readonly string[];
  /** Straight from another race: no fade-in, so nothing shows in between. */
  cut: boolean;
  tip: Tip;
  rivals: readonly LoadingRival[];
  rivalsTitle: string;
  car: HTMLCanvasElement | null;
  colors: { top: string; mid: string; horizon: string; sun: string; ground: string };
  touch: boolean;
  calm: boolean;
  /** Opening shots follow (they can be skipped). */
  shots: boolean;
}

/** Keys that would do something else while driving. */
const SWALLOW = new Set(['Escape', 'KeyP', 'KeyR', 'KeyC']);
const GUARD_MS = 250;

export class LoadingScreen {
  readonly root: HTMLDivElement;
  readonly openedAt = performance.now();
  /** The player asked to go straight to the race. */
  skipped = false;
  onSkip: () => void = () => {};
  private readonly bar: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly cards: HTMLElement;
  private readonly info: LoadingInfo;
  private pad: boolean[] | null = null;
  private closed = false;

  constructor(host: HTMLElement, o: LoadingInfo) {
    this.info = o;
    const root = h('div', `gd-load lb-${o.biome}${o.calm ? ' calm' : ''}${o.cut ? ' cut' : ''}`, '', host);
    this.root = root;
    root.setAttribute('role', 'status');
    for (const [k, v] of Object.entries(o.colors)) root.style.setProperty(`--${k}`, v);
    const art = h('div', 'art', '', root);
    h('div', 'sun', '', art);
    const layers = strips(o.biome, o.seed, o.sky);
    for (const s of layers) {
      if (s.cls === 'near') this.addCar(art, o.car);
      const el = h('div', `strip ${s.cls}`, '', art);
      el.style.setProperty('--s', `${s.s}s`);
      el.innerHTML = `<div>${s.svg}${s.svg}</div>`;
    }
    h('div', 'shade', '', root);
    h('div', 'lb top', '', root);
    const low = h('div', 'lb low', '', root);
    const title = h('div', 'title', '', root);
    h('div', 'kicker', o.kicker, title);
    h('div', 'name', o.name, title);
    const facts = h('div', 'facts', '', title);
    for (const f of o.facts) h('span', '', f, facts);
    for (const d of o.deals) h('div', 'deal', d, title);
    this.cards = h('div', 'cards', '', root);
    if (o.rivals.length > 0) {
      h('div', 'ctitle', o.rivalsTitle, this.cards);
      o.rivals.forEach((r, i) => {
        const c = h('div', 'rcard', '', this.cards);
        c.style.setProperty('--c', r.color);
        c.style.setProperty('--i', String(i));
        if (r.face) h('div', 'face', '', c).innerHTML = r.face;
        const t = h('div', '', '', c);
        h('b', '', r.name, t);
        h('span', '', r.sub, t);
      });
    }
    const tip = h('div', 'tip', '', low);
    h('b', '', o.tip.tag, tip);
    const text = h('span', '', '', tip);
    for (const part of tipText(o.tip, o.touch).split(/(\[[^\]]+\])/)) {
      if (part.startsWith('[')) h('kbd', '', part.slice(1, -1), text);
      else text.append(part);
    }
    this.hint = h('div', 'hint', 'LOADING', low);
    this.bar = h('i', '', '', h('div', 'load-bar', '', low));
    window.addEventListener('keydown', this.onKey, true);
    root.addEventListener('pointerdown', this.onPointer);
  }

  private addCar(art: HTMLElement, pic: HTMLCanvasElement | null): void {
    if (!pic) return;
    const c = h('div', 'lcar', '', art);
    h('div', 'shadow', '', c);
    for (let i = 0; i < 6; i++) h('i', 'puff', '', c).style.setProperty('--d', `${(-i * 0.17).toFixed(2)}s`);
    pic.className = 'pic';
    c.appendChild(pic);
  }

  /** 0..1 of the loading. */
  progress(v: number): void {
    this.bar.style.transform = `scaleX(${Math.max(0.02, Math.min(1, v))})`;
  }

  /** The track is ready: the drawing fades, the opening shots show behind the frame. */
  reveal(): void {
    this.root.classList.add('live');
    this.hint.textContent = this.info.touch ? 'TAP TO SKIP' : 'ANY KEY TO SKIP';
  }

  showCards(): void {
    this.root.classList.add('grid');
  }

  /** Once per frame: pad buttons skip too. */
  poll(): void {
    const g = typeof navigator.getGamepads === 'function' ? [...navigator.getGamepads()].find((p) => p) : null;
    if (!g) return;
    const now = g.buttons.map((b) => b.pressed);
    if (this.pad && now.some((b, i) => b && !this.pad?.[i])) this.skip();
    this.pad = now;
  }

  private skip(): void {
    if (this.closed || this.skipped || performance.now() - this.openedAt < GUARD_MS) return;
    this.skipped = true;
    this.onSkip();
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (this.closed) return;
    if (SWALLOW.has(e.code)) {
      e.stopImmediatePropagation();
      e.preventDefault();
    }
    if (!e.repeat) this.skip();
  };

  private readonly onPointer = (e: PointerEvent): void => {
    e.preventDefault();
    this.skip();
  };

  close(): void {
    if (this.closed) return;
    this.closed = true;
    window.removeEventListener('keydown', this.onKey, true);
    this.root.classList.add('out');
    setTimeout(() => this.root.remove(), 450);
  }
}
