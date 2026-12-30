// The loading screen: a rally broadcast before the start. In the middle the real place with your own car (the film of
// game/intro.ts, or a picture of the map until its road stands), on the left the race, on the right who is waiting there, at
// the bottom how far the loading is, a tip and the secret car. Any key, tap or pad button skips the film.
import type { SkyColors } from '../stage/scenery';
import './loading.css';
import { h } from './dom';
import { LOGO } from './icons';
import { LOAD_ICON } from './loadIcons';
import { strips } from './loadingArt';
import { tipText, type Tip } from '../game/tips';
import type { FreeArea } from '../home/parked';
import type { Biome, Difficulty } from '../types';

export interface LoadingRival {
  name: string;
  color: string;
  /** What is between you ("HOLDS A GRUDGE"), and its colour. */
  status: string;
  tone: 'good' | 'cool' | 'angry' | 'revenge';
  /** What they are good at, or the car they drive. */
  trait: string;
  quote?: string;
  /** -5 (friends) .. 5 (enemies): the rivalry meter. */
  heat?: number;
  /** Portrait SVG. */
  face?: string;
}

export interface LoadingFact {
  icon: string;
  text: string;
  cls?: string;
}

export interface LoadingInfo {
  biome: Biome;
  /** Picture of this very map, for as long as its road is being built. */
  picture: string | undefined;
  /** Sky colours of the map, where they differ from its land's. */
  sky?: Partial<SkyColors> | undefined;
  seed: number;
  level: Difficulty | undefined;
  kicker: string;
  /** Which race of how many. */
  event: string;
  name: string;
  /** One sentence about the road. */
  line: string;
  facts: readonly LoadingFact[];
  /** Sponsor contracts of this race. */
  deals: ReadonlyArray<{ who: string; text: string; bonus: string }>;
  /** Straight from another race: no fade-in, so nothing shows in between. */
  cut: boolean;
  /** The place is already there behind the page: no picture needed. */
  live: boolean;
  tip: Tip;
  /** What is known about the secret car. */
  secret: string | null;
  rivals: readonly LoadingRival[];
  rivalsTitle: string;
  /** `who`: the name you chose, '' = none. */
  car: { who: string; name: string; tag: string; number: number; color: string; shot: HTMLCanvasElement | null };
  colors: { top: string; mid: string; horizon: string; sun: string; ground: string };
  touch: boolean;
  calm: boolean;
}

/** Keys that would do something else while driving. */
const SWALLOW = new Set(['Escape', 'KeyP', 'KeyR', 'KeyC']);
const GUARD_MS = 250;
/** From here the wipe hides the whole picture (see the keyframes in loading.css). */
const COVER_MS = 250;

export class LoadingScreen {
  readonly root: HTMLDivElement;
  readonly openedAt = performance.now();
  /** The player asked to go straight to the race. */
  skipped = false;
  onSkip: () => void = () => {};
  private readonly bar: HTMLElement;
  private readonly status: HTMLElement;
  private readonly pct: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly foot: HTMLElement;
  private readonly side: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly strap: HTMLElement;
  private readonly info: LoadingInfo;
  private pad: boolean[] | null = null;
  private closed = false;

  constructor(host: HTMLElement, o: LoadingInfo) {
    this.info = o;
    const root = h('div', `gd-load lb-${o.biome}${o.calm ? ' calm' : ''}${o.cut ? ' cut' : ''}${o.live ? ' live' : ''}`, '', host);
    this.root = root;
    root.setAttribute('role', 'status');
    for (const [k, v] of Object.entries(o.colors)) root.style.setProperty(`--${k}`, v);
    if (!o.live) this.backdrop(root, o);
    h('div', 'shade', '', root);
    h('div', 'wipe', '', root);
    h('div', 'ident', '', root).innerHTML = LOGO;
    this.panel = this.race(root, o);
    this.side = this.rivals(root, o);

    // Which car it is: under the car
    const strap = h('div', 'strap', '', root);
    this.strap = strap;
    strap.style.setProperty('--c', o.car.color);
    h('i', 'no', String(o.car.number), strap);
    const st = h('div', '', '', strap);
    h('small', '', o.car.who ? `${o.car.who} DRIVES` : 'YOUR CAR', st);
    h('b', '', o.car.name, st);
    h('em', '', o.car.tag, strap);

    // Bottom: loading, tip, secret car
    const foot = h('div', `foot${o.secret ? ' has-secret' : ''}`, '', root);
    this.foot = foot;
    this.bar = h('i', '', '', h('div', 'load-bar', '', foot));
    const load = h('div', 'load', '', foot);
    this.pct = h('b', '', '0%', load);
    const words = h('div', '', '', load);
    this.status = h('span', 'state', 'LOADING', words);
    this.hint = h('span', 'hint', '', words);
    const tip = h('div', 'tip', '', foot);
    h('b', '', o.tip.tag, tip);
    const text = h('span', '', '', tip);
    for (const part of tipText(o.tip, o.touch).split(/(\[[^\]]+\])/)) {
      if (part.startsWith('[')) h('kbd', '', part.slice(1, -1), text);
      else text.append(part);
    }
    if (o.secret) {
      const s = h('div', 'secret', '', foot);
      h('i', 'emblem', '', s).innerHTML = LOAD_ICON.secret;
      const t = h('div', '', '', s);
      h('b', '', 'SECRET CAR', t);
      h('span', '', o.secret, t);
    }
    this.fitName();
    const a = this.freeArea();
    strap.style.left = `${Math.round((a.left + a.right) / 2)}px`;
    window.addEventListener('keydown', this.onKey, true);
    root.addEventListener('pointerdown', this.onPointer);
  }

  /** Until the road stands: the map's own picture and your car in front of it. Maps of the day have no picture yet:
   *  their land is drawn. Everything here moves without the main thread, which is busy building. */
  private backdrop(root: HTMLElement, o: LoadingInfo): void {
    const back = h('div', 'back', '', root);
    if (o.picture) {
      const img = h('img', 'place', '', back);
      img.src = o.picture;
      img.alt = '';
    } else {
      back.classList.add('drawn');
      const art = h('div', 'art', '', back);
      h('div', 'sun', '', art);
      for (const s of strips(o.biome, o.seed, o.sky)) {
        const el = h('div', `strip ${s.cls}`, '', art);
        el.style.setProperty('--s', `${s.s}s`);
        el.innerHTML = `<div>${s.svg}${s.svg}</div>`;
      }
    }
    if (!o.car.shot) return;
    const c = h('div', 'lcar', '', back);
    h('div', 'shadow', '', c);
    o.car.shot.className = 'pic';
    c.appendChild(o.car.shot);
  }

  private race(root: HTMLElement, o: LoadingInfo): HTMLElement {
    const box = h('section', 'race', '', root);
    const head = h('div', `kicker${o.level ? ` lv-${o.level}` : ''}`, '', box);
    h('b', '', o.kicker, head);
    if (o.event) h('span', '', o.event, head);
    h('div', 'name', o.name, box);
    const card = h('div', 'card', '', box);
    const facts = h('div', 'facts', '', card);
    for (const f of o.facts) {
      const x = h('span', f.cls ?? '', '', facts);
      h('i', '', '', x).innerHTML = f.icon;
      h('em', '', f.text, x);
    }
    if (o.line) h('p', 'line', o.line, card);
    if (o.deals.length > 0) {
      const d = h('div', 'deals', '', card);
      h('i', 'aim', '', d).innerHTML = LOAD_ICON.target;
      h('small', '', o.deals.length > 1 ? 'SPECIAL OBJECTIVES' : 'SPECIAL OBJECTIVE', d);
      for (const x of o.deals) {
        const r = h('div', 'deal', '', d);
        h('span', '', x.text, r);
        const b = h('div', '', '', r);
        h('em', '', x.who, b);
        h('b', '', x.bonus, b);
      }
    }
    return box;
  }

  private rivals(root: HTMLElement, o: LoadingInfo): HTMLElement {
    const box = h('section', 'rivs', '', root);
    if (o.rivals.length === 0) {
      box.classList.add('none');
      return box;
    }
    h('div', 'ctitle', o.rivalsTitle, box);
    o.rivals.forEach((r, i) => {
      const c = h('div', `riv ${r.tone}`, '', box);
      c.style.setProperty('--c', r.color);
      c.style.setProperty('--i', String(i));
      h('div', r.face ? 'face' : 'face own', '', c).innerHTML = r.face ?? LOAD_ICON.car;
      const t = h('div', 'txt', '', c);
      const top = h('div', 'top', '', t);
      h('b', '', r.name, top);
      h('small', '', r.trait, top);
      const st = h('div', 'st', '', t);
      if (r.status) h('span', '', r.status, st);
      if (r.heat !== undefined) {
        const m = h('i', 'meter', '', st);
        m.title = 'Rivalry';
        for (let k = 1; k <= 5; k++) h('u', k <= Math.abs(r.heat) ? 'on' : '', '', m);
      }
      if (r.quote) h('q', '', r.quote, t);
    });
    return box;
  }

  /** The name as large as its longest word allows. */
  private fitName(): void {
    const el = this.root.querySelector<HTMLElement>('.name');
    if (!el || el.clientWidth === 0) return;
    const full = parseFloat(getComputedStyle(el).fontSize);
    for (let k = 1; k > 0.45 && el.scrollWidth > el.clientWidth + 1; k -= 0.06) el.style.fontSize = `${Math.max(11, full * k).toFixed(1)}px`;
  }

  /** The part of the window the panels leave to the picture, without the way they come in. */
  freeArea(): FreeArea {
    const [W, H] = [this.root.offsetWidth || window.innerWidth, this.root.offsetHeight || window.innerHeight];
    // Higher than wide: rivals above, race below
    if (W < H * 1.25) return { left: 0, right: W, top: this.side.offsetTop + this.side.offsetHeight, bottom: this.panel.offsetTop };
    const left = this.panel.offsetLeft + this.panel.offsetWidth;
    const none = this.side.classList.contains('none');
    const right = none ? W * 0.97 : this.side.offsetLeft;
    const strap = this.strap.offsetHeight;
    // Too narrow between the two: the car goes where there is most room
    const thin = right - left < W * 0.24;
    return { left: thin ? W * 0.28 : left, right: thin ? W : right, top: H * 0.06, bottom: H - this.foot.offsetHeight - strap - H * 0.02 };
  }

  /** What is being done now, and how much of it all is done (0..1). */
  step(v: number, what: string): void {
    const k = Math.max(0.02, Math.min(1, v));
    this.bar.style.transform = `scaleX(${k})`;
    this.pct.textContent = `${Math.round(k * 100)}%`;
    this.status.textContent = what;
  }

  /** Everything is built and the film follows: a wipe hides the change of picture. Returns when it does (ms from now). */
  wipe(): number {
    this.step(1, 'READY TO RACE');
    this.root.classList.add('ready');
    this.hint.textContent = this.info.touch ? 'TAP TO START' : 'ANY KEY TO START';
    if (this.info.calm) return 0;
    this.root.classList.add('wiping');
    return COVER_MS;
  }

  /** The place is there: the picture that stood for it goes. */
  reveal(): void {
    this.root.classList.add('live');
  }

  /** The grid: your car stands somewhere else now. */
  onGrid(): void {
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
    this.root.classList.add('ready');
    this.hint.textContent = 'STARTING';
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
