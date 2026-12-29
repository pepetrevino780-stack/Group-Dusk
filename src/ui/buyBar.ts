// The one place in the garage and the shop where coins are spent: a bar that always stands in the bottom right corner.
// Touching something in a list only picks it and shows it on the car; nothing but the bar's own button buys it. That
// button never moves, waits a moment after every pick and every purchase, and ignores a key that is held down.
import './buyBar.css';
import type { App } from '../game/app';
import { button, h, onWalk } from './dom';

export interface Offer {
  /** The same thing after the page was built again. */
  key: string;
  /** Small line over the name: "PAINT", "ENGINE". */
  kind: string;
  name: string;
  /** What you get, in a few words. */
  line?: string;
  /** Coins; null: not for sale (yours already, or to be won). */
  price: number | null;
  /** Spends the coins. True when it worked. The page is built again after it. */
  buy?: () => boolean;
  /** Not for sale: what stands on the button, and what it does. */
  own?: { text: string; run?: () => void };
  /** Other ways to it: an ad, a test drive. */
  more?: ReadonlyArray<{ text: string; run: () => void }>;
  /** Colour of a paint. */
  color?: string;
  /** Shows it on the car. */
  look: () => void;
}

/** The button is deaf until the pick stood on the screen for this long: a double tap must never reach it. */
const PICK_MS = 350;
/** After a purchase it says so for this long before it can buy again. */
const DONE_MS = 900;

const coins = (n: number): string => `◆ ${n.toLocaleString('en-US')}`;

/** What is picked, kept while a page is built again; another page starts without a pick. */
let picked: { page: string; key: string } | null = null;
/** Just bought, and on which page. */
let done: Offer | null = null;
let donePage = '';
/** The bar's button had the focus when the page was built again. */
let holdFocus = false;

/** Something you own was put on: what was tried before must not come back over it. */
export function unpick(): void {
  picked = null;
}

export class BuyBar {
  readonly root: HTMLElement;
  private readonly app: App;
  private readonly page: string;
  private readonly offers = new Map<string, { o: Offer; el: HTMLElement }>();
  private readonly empty: string;
  private now: Offer | null = null;
  private readyAt = 0;
  private timer = 0;

  /** `empty`: what the bar says while nothing is picked. */
  constructor(app: App, screen: HTMLElement, page: string, empty: string) {
    this.app = app;
    this.page = page;
    this.empty = empty;
    if (picked?.page !== page) picked = null;
    if (donePage !== page) done = null;
    this.root = h('section', 'gd-panel buybar', '', screen);
    this.root.setAttribute('aria-label', 'Buy');
  }

  /** `el` (a button in the list) stands for this offer: pressing it picks it, no more. */
  offer(el: HTMLElement, o: Offer): void {
    this.offers.set(o.key, { o, el });
    el.addEventListener('click', () => this.pick(o));
  }

  /** The list is complete: shows what was picked before, or nothing. */
  ready(): void {
    const was = picked ? this.offers.get(picked.key) : undefined;
    if (was) {
      this.now = was.o;
      was.el.classList.add('picked');
      was.o.look();
    } else {
      picked = null;
      // Bought and gone from the list of offers: the bar still says so for its moment
      this.now = done;
    }
    this.draw();
    if (holdFocus) {
      holdFocus = false;
      // After the page has put its own focus somewhere
      requestAnimationFrame(() => this.root.querySelector<HTMLElement>('.buy')?.focus({ preventScroll: true }));
    }
  }

  private pick(o: Offer): void {
    if (this.now) this.offers.get(this.now.key)?.el.classList.remove('picked');
    this.now = o;
    picked = { page: this.page, key: o.key };
    done = null;
    this.offers.get(o.key)?.el.classList.add('picked');
    o.look();
    this.draw();
    this.arm(PICK_MS);
  }

  /** Deaf until the next picture is out, and `ms` more. Building a car can hold that picture up on a slow phone. */
  private arm(ms: number): void {
    this.readyAt = Infinity;
    requestAnimationFrame(() => (this.readyAt = performance.now() + ms));
  }

  /** Something that is not for sale was pressed: nothing is picked any more. */
  clear(): void {
    if (this.now) this.offers.get(this.now.key)?.el.classList.remove('picked');
    this.now = null;
    picked = null;
    done = null;
    this.draw();
  }

  /** Leaves the page. */
  close(): void {
    clearTimeout(this.timer);
  }

  private draw(): void {
    clearTimeout(this.timer);
    const { root, now: o } = this;
    const have = this.app.save.data.coins;
    root.replaceChildren();
    root.classList.toggle('none', o === null);
    const more = h('div', 'more', '', root);
    const fresh = o !== null && done?.key === o.key;
    for (const m of (fresh ? undefined : o?.more) ?? []) button(more, m.text, m.run, { alt: true, cls: 'small-btn' });
    const what = h('div', 'what', '', root);
    if (!o) {
      h('span', 'line', this.empty, what);
      const b = button(root, 'BUY', () => {}, { cls: 'buy', disabled: true });
      b.tabIndex = -1;
      return;
    }
    if (o.color) h('i', 'dot', '', what).style.setProperty('--sw', o.color);
    const tx = h('div', '', '', what);
    h('small', '', o.kind, tx);
    h('b', '', o.name, tx);
    const short = o.price === null ? 0 : o.price - have;
    const line = fresh ? `You have ${coins(have)}` : short > 0 ? `${coins(short)} more needed` : (o.line ?? (o.price !== null ? `${coins(have - o.price)} left after this` : ''));
    if (line) h('span', `line${short > 0 && !fresh ? ' short' : ''}`, line, tx);

    if (fresh) {
      const b = button(root, '✓ BOUGHT', () => {}, { cls: 'buy done' });
      b.setAttribute('aria-disabled', 'true');
      const over = (): void => {
        const at = document.activeElement === b;
        done = null;
        if (!this.offers.has(o.key)) this.now = null;
        this.draw();
        this.arm(0);
        if (at) this.root.querySelector<HTMLElement>('.buy')?.focus({ preventScroll: true });
      };
      // Counts from the first picture that shows it
      requestAnimationFrame(() => {
        if (b.isConnected) this.timer = window.setTimeout(over, DONE_MS);
      });
      return;
    }
    if (o.price === null || !o.buy) {
      const run = o.own?.run;
      const b = button(root, o.own?.text ?? '✓ YOURS', () => {}, { alt: true, cls: 'buy own', disabled: !run });
      this.press(b, () => run?.());
      return;
    }
    const { price, buy } = o;
    const b = button(root, '', () => {}, { cls: 'buy', disabled: short > 0, title: `Buy ${o.name} for ${price} coins` });
    h('span', '', 'BUY', b);
    h('b', '', coins(price), b);
    this.press(b, () => {
      holdFocus = document.activeElement === b;
      done = o;
      donePage = this.page;
      if (buy()) return;
      done = null;
      holdFocus = false;
    });
    onWalk(b, o.look);
  }

  /** `run` on a press, unless the press was made (not: handled) too early or comes from a key that is held down. */
  private press(b: HTMLElement, run: () => void): void {
    b.addEventListener('click', (e) => {
      if (e.timeStamp >= this.readyAt) run();
    });
    b.addEventListener('keydown', (e) => {
      if (e.repeat && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space')) e.preventDefault();
    });
  }
}
