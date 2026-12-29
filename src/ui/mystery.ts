// Today's goals and the mystery box screen.
import { CONFIG } from '../config';
import type { App } from '../game/app';
import { track } from '../game/analytics';
import { adBoxReady, boxReady, goalState, goalsFor, hoursToNewDay, openBox, type BoxKind, type Prize } from '../game/rewards';
import { button, h } from './dom';
import { page } from './menus';
import type { Screen } from './router';
import type * as CrateModule from './crateScene';
import type { CrateScene, PrizeModel, Tier } from './crateScene';
import { lookWith } from '../game/shop';

const PART: Record<string, string> = { engine: 'ENGINE', turbo: 'TURBO', suspension: 'SUSPENSION', tyres: 'TYRES', brakes: 'BRAKES', chassis: 'CHASSIS' };
const KIND: Record<string, string> = { paint: 'PAINT', finish: 'FINISH', rim: 'RIMS', decal: 'DECAL', livery: 'LIVERY', body: 'BODY PART' };

export function goalRows(app: App, parent: HTMLElement): void {
  const st = goalState(app.save.data, app.day);
  goalsFor(app.day).forEach((g, i) => {
    const p = Math.min(g.target, st.progress[i] ?? 0);
    const done = p >= g.target;
    const row = h('div', `goal${done ? ' done' : ''}`, '', parent);
    h('span', 'txt', `${done ? '✓ ' : ''}${g.text}`, row);
    h('span', 'rw', done ? 'PAID' : `◆ ${g.coins}`, row);
    h('i', '', '', h('div', 'bar', '', row)).style.width = `${Math.round((100 * p) / g.target)}%`;
    if (!done && g.target > 1) h('small', '', `${Math.floor(p)}/${g.target}`, row);
  });
}

/** Today's goals, what they pay and the mystery box: part of the Daily Challenge screen. */
export function todayPanel(app: App, root: HTMLElement): void {
  const box = h('div', 'gd-panel sub today', '', root);
  h('h3', '', "TODAY'S GOALS", box);
  goalRows(app, box);
  const ready = boxReady(app.save.data, app.day);
  const b = button(box, ready ? 'OPEN YOUR MYSTERY BOX' : app.adsOn && adBoxReady(app.save.data, app.day) ? 'ONE MORE BOX' : 'MYSTERY BOX', () => app.router.show(mysteryBox(app)), { alt: !ready, cls: 'box-btn' });
  b.innerHTML = `${CRATE_ICON}<span>${b.textContent ?? ''}</span>`;
  if (ready) b.classList.add('ready');
  h('small', 'muted', `All 3 goals = an extra box · new ones in ${hoursToNewDay()} h`, box);
}

/** The crate of ui/crateScene.ts as a small drawing. */
export const CRATE_ICON = `<svg viewBox="0 0 64 58" aria-hidden="true"><g class="lid"><path d="M4 16L32 8L60 16L32 25Z" fill="#a868f4"/><path d="M4 16L32 25V32L4 22Z" fill="#6a38b0"/><path d="M60 16L32 25V32L60 22Z" fill="#4e2c90"/><path d="M4 16L12 13.7L16 20V26L4 22ZM60 16L52 13.7L48 20V26L60 22Z" fill="#ffb04a"/></g><path d="M7 24L32 33V56L7 46Z" fill="#8a4ad8"/><path d="M57 24L32 33V56L57 46Z" fill="#6634a4"/><path d="M7 32L32 41V43L7 34ZM57 32L32 41V43L57 34Z" fill="#ffd88a"/><path d="M7 46L13 48.4V42L7 39.6ZM57 46L51 48.4V42L57 39.6ZM32 56L26 53.6V47L32 49.4L38 47V53.6Z" fill="#ffb04a"/><path d="M17 27.6L22 29.4V52L17 50ZM47 27.6L42 29.4V52L47 50Z" fill="#2de2e6"/></svg>`;

function prizeText(app: App, p: Prize): { big: string; small: string } {
  if (p.kind === 'coins') return { big: `◆ ${p.coins.toLocaleString('en-US')}`, small: p.jackpot ? 'JACKPOT!' : 'COINS' };
  if (p.kind === 'item') return { big: p.item.name.toUpperCase(), small: `NEW ${KIND[p.item.category] ?? 'ITEM'} · FIT IT IN THE GARAGE` };
  return { big: `${PART[p.part] ?? p.part} LEVEL ${p.level}`, small: `FREE UPGRADE FOR YOUR ${app.carName(app.save.data.selectedCar).toUpperCase()}` };
}

const TIER_OF: Readonly<Record<string, Tier>> = CONFIG.crate.tierOf;
const css = (t: Tier): string => `#${CONFIG.crate.tiers[t].color.toString(16).padStart(6, '0')}`;

export function tierOf(p: Prize): Tier {
  if (p.kind === 'item') return TIER_OF['item'] ?? 'rare';
  if (p.kind === 'upgrade') return TIER_OF['upgrade'] ?? 'epic';
  return (p.jackpot ? TIER_OF['jackpot'] : p.coins >= CONFIG.rewards.bigCoins ? TIER_OF['big'] : TIER_OF['small']) ?? 'common';
}

/** What comes out of the crate. */
function modelOf(app: App, p: Prize): PrizeModel {
  if (p.kind === 'coins') return { kind: 'coins', count: p.jackpot ? 130 : p.coins >= CONFIG.rewards.bigCoins ? 46 : 12 + Math.round(p.coins / 12) };
  if (p.kind === 'upgrade') return { kind: 'part', part: p.part };
  if (p.item.category === 'rim') return { kind: 'rim', rimId: p.item.value };
  const id = app.save.data.selectedCar;
  return { kind: 'car', carId: id, look: lookWith(app.setupFor(id).look, p.item) };
}

export function mysteryBox(app: App): Screen {
  let crate: CrateScene | null = null;
  let gone = false;
  let hurry: ((e: Event) => void) | null = null;
  return {
    id: 'mystery',
    enter(root) {
      const s = app.save.data;
      root.classList.add('mystery-root');
      const panel = page(root, app, 'MYSTERY BOX', () => this.back());
      panel.classList.add('mystery');
      const odds = CONFIG.rewards.odds;
      const total = odds.reduce((a, o) => a + o.weight, 0);
      h('h3', '', "WHAT'S INSIDE", panel);
      for (const o of odds) {
        const t = CONFIG.crate.tierOf[o.prize];
        const row = h('div', 'odd', '', panel);
        row.style.setProperty('--c', css(t));
        h('i', '', '', row);
        h('span', '', o.label, row);
        h('b', '', `${Math.round((100 * o.weight) / total)}%`, row);
      }
      h('h3', '', "TODAY'S GOALS", panel);
      goalRows(app, panel);
      h('small', 'muted', `All 3 = an extra box · new ones in ${hoursToNewDay()} h`, panel);
      const out = h('div', 'prize', '', root);
      const row = h('div', 'box-row', '', root);

      const calm = app.settings.reduceMotion;
      let prize: Prize | null = null;
      const show = (): void => {
        const p = prize;
        if (!p || gone) return;
        prize = null;
        const tier = tierOf(p);
        const t = prizeText(app, p);
        out.replaceChildren();
        out.style.setProperty('--c', css(tier));
        h('i', '', CONFIG.crate.tiers[tier].label, out);
        h('b', '', t.big, out);
        h('span', '', t.small, out);
        out.classList.add('on');
        app.coinsChanged();
        draw();
      };
      // Loaded on demand: most players open the menu without opening a box.
      const start = (m: typeof CrateModule): void => {
        if (gone) return;
        const c = new m.CrateScene({ calm, low: app.settings.quality === 'low' });
        crate = c;
        let left = 0;
        app.showMenuScene({
          update: (dt, aspect) => {
            // The crate stands beside the panel, or above it on narrow screens.
            const box = panel.getBoundingClientRect();
            const free = box.left / Math.max(1, window.innerWidth);
            left += ((free > 0.4 ? (1 - free) / 2 : 0) - left) * (left === 0 ? 1 : Math.min(1, dt * 6));
            c.short = window.innerHeight < 480;
            c.update(dt, aspect, left);
          },
          render: (r) => c.render(r),
        });
        c.onBeat = (k) => {
          const a = app.audio;
          if (k < 0) {
            a.clatter();
            a.whoosh(1);
            const tier = prize ? tierOf(prize) : 'common';
            a.finishStinger(tier === 'common' ? 1 : tier === 'rare' ? 2 : tier === 'epic' ? 3 : 4);
            if (tier === 'legendary') a.finishStinger(4);
            setTimeout(show, calm ? 100 : 420);
          } else {
            a.knock();
            a.tone(150 + k * 45, 0.16, 0.2, 'triangle', 'ui', 70);
            a.tone(420 + k * 140, 0.09, 0.09, 'square', 'ui', undefined, 0.09);
          }
        };
        hurry = (e) => {
          if (!c.opening || (e instanceof KeyboardEvent && (e.repeat || e.code === 'Escape'))) return;
          if (e instanceof KeyboardEvent) e.preventDefault();
          c.hurry();
        };
        window.addEventListener('keydown', hurry, true);
        root.addEventListener('pointerdown', hurry);
        c.reset(!boxReady(s, app.day) && !(app.adsOn && adBoxReady(s, app.day)));
        draw();
      };
      const open = (kind: BoxKind): void => {
        if (!crate || crate.opening || prize) return;
        const p = openBox(s, kind, app.day);
        if (!p) return;
        prize = p;
        app.save.saveNow();
        track('mystery_box', { kind, prize: p.kind });
        row.replaceChildren();
        out.classList.remove('on');
        out.replaceChildren();
        crate.start(tierOf(p), modelOf(app, p));
      };
      const draw = (): void => {
        row.replaceChildren();
        const ready = boxReady(s, app.day);
        if (ready) {
          const b = button(row, ready === 'free' ? "OPEN TODAY'S BOX" : 'OPEN YOUR GOALS BOX', () => open(ready), { cls: 'big' });
          b.dataset['autofocus'] = '';
          b.focus({ preventScroll: true });
        } else if (app.adsOn && adBoxReady(s, app.day)) {
          button(row, '▶ ONE MORE BOX (WATCH AD)', async () => {
            if (!prize && (await app.rewarded('mystery_box'))) open('ad');
          }, { alt: true });
        } else h('p', 'next', `NEXT FREE BOX IN ${hoursToNewDay()} H`, row);
      };
      void import('./crateScene').then(start);
    },
    exit() {
      gone = true;
      if (hurry) window.removeEventListener('keydown', hurry, true);
      app.showMenuScene(null);
      crate?.dispose();
      crate = null;
    },
    back() {
      app.showMain();
    },
  };
}
