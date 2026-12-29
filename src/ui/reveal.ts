// Unlock screens: a Career livery, a milestone part, the reward for a land won on Hard, and the secret car. Each is
// shown once (career.unseen in the save), after the podium or on the way into the menu.
import './career.css';
import { CONFIG } from '../config';
import { defaultSetup } from '../car/setup';
import type { App } from '../game/app';
import { LEGEND_REWARD } from '../game/career';
import { lookWith, shopItem, type ShopItem } from '../game/shop';
import { CAREER_IDS } from '../stage/stages';
import { SECRET_CAR, type Biome, type CarId, type CarLook } from '../types';
import { BIOME_INFO } from '../stage/biomes';
import { button, h } from './dom';
import type * as SceneModule from './revealScene';
import type { RevealScene } from './revealScene';
import type { Screen } from './router';

export const LEGEND_TITLE = 'LEGEND OF THE RALLY';
export const LEGEND_TEXT = 'You conquered the entire career on Hard. Your reward: an exclusive rally legend.';

interface Unlock {
  id: string;
  kicker: string;
  title: string;
  big: string;
  text: string;
  item: ShopItem | null;
  level: 'land' | 'hard';
}

/** What a reward id says on the screen; null when there is nothing to look at. */
function unlockOf(app: App, id: string): Unlock | null {
  const c = app.save.data.career;
  if (id === LEGEND_REWARD) {
    return { id, kicker: `CAREER COMPLETE · ${CAREER_IDS.length} OF ${CAREER_IDS.length} ON HARD`, title: app.carName(SECRET_CAR).toUpperCase(), big: LEGEND_TITLE, text: LEGEND_TEXT, item: null, level: 'hard' };
  }
  const [kind, what = ''] = id.split(':');
  const item = shopItem(kind === 'milestone' ? (CONFIG.career.milestones.find((m) => String(m.wins) === what)?.item ?? '') : (c.liveries[id] ?? ''));
  if (!item) return null;
  const land = BIOME_INFO[what as Biome]?.name ?? '';
  const now = 'It is yours for every car you own.';
  if (kind === 'livery') return { id, kicker: `${land} COMPLETE`, title: 'NEW LIVERY UNLOCKED', big: item.name.toUpperCase(), text: `An exclusive ${land.toLowerCase()} design, drawn by luck. ${now}`, item, level: 'land' };
  if (kind === 'land-hard') return { id, kicker: `ALL OF ${land} WON ON HARD`, title: 'SECOND LIVERY UNLOCKED', big: item.name.toUpperCase(), text: `◆ ${CONFIG.career.landHardCoins.toLocaleString('en-US')} and another exclusive ${land.toLowerCase()} design. ${now}`, item, level: 'hard' };
  const part = item.category === 'rim' ? 'RIMS' : item.category === 'finish' ? 'PAINT FINISH' : 'DECAL';
  return { id, kicker: `${what} WINS ON HARD`, title: `NEW ${part} UNLOCKED`, big: item.name.toUpperCase(), text: `A Hard reward: not for sale anywhere. ${now}`, item, level: 'hard' };
}

/** Shows everything that is unlocked and unseen, one after another. `wanted`: still the moment for it? */
export async function openReveal(app: App, done: () => void, wanted: () => boolean): Promise<void> {
  let m: typeof SceneModule | null = null;
  try {
    m = await import('./revealScene');
  } catch {
    // no connection: the texts alone
  }
  if (!wanted()) return;
  const next = (): void => {
    const c = app.save.data.career;
    for (;;) {
      const id = c.unseen[0];
      if (id === undefined) break;
      const u = unlockOf(app, id);
      if (u) {
        app.router.openModal(revealScreen(app, u, m, next));
        return;
      }
      c.unseen.shift();
    }
    done();
  };
  next();
}

function seen(app: App, id: string): void {
  const c = app.save.data.career;
  c.unseen = c.unseen.filter((x) => x !== id);
  app.save.save();
}

/** `test`: the private test page shows a reveal without giving anything; DRIVE IT does this instead. */
export function revealScreen(app: App, u: Unlock, m: typeof SceneModule | null, next: () => void, test: (() => void) | null = null): Screen {
  let scene: RevealScene | null = null;
  let onKey: ((e: KeyboardEvent) => void) | null = null;
  let left = false;
  const legend = u.id === LEGEND_REWARD;
  const go = (then: () => void): void => {
    if (left) return;
    left = true;
    if (!test) seen(app, u.id);
    then();
  };
  return {
    id: 'reveal',
    enter(root) {
      const s = app.save.data;
      app.holdToasts(true);
      root.classList.add(`lv-${u.level}`);
      const box = h('div', `rv${legend ? ' leg' : ''}`, '', root);
      const head = h('div', 'head', '', box);
      h('small', '', u.kicker, head);
      h('b', '', legend ? 'THE REWARD FOR IT ALL' : u.title, head);
      const foot = h('div', 'foot', '', box);
      h('b', '', u.big, foot);
      h('span', '', u.text, foot);
      const row = h('div', 'gd-row', '', foot);
      const carId: CarId = legend ? SECRET_CAR : s.selectedCar;
      const own = legend && test ? defaultSetup(carId).look : app.setupFor(carId).look;
      const look: CarLook = u.item ? lookWith(own, u.item) : own;
      const buttons = (): void => {
        const wear = button(row, legend ? 'DRIVE IT' : 'PUT IT ON', () => {
          if (!test) {
            if (legend) s.selectedCar = SECRET_CAR;
            const st = s.setups[carId];
            if (st && u.item) st.look = look;
          }
          go(test ?? next);
        }, { cls: 'big' });
        wear.dataset['autofocus'] = '';
        button(row, 'KEEP GOING', () => go(next), { alt: true, cls: 'big' });
        wear.focus({ preventScroll: true });
      };
      const text = (): void => {
        box.classList.add('b');
        if (legend) box.querySelector('.head b')!.textContent = u.title;
        if (row.childElementCount === 0) buttons();
      };
      requestAnimationFrame(() => box.classList.add('a'));
      if (!m) {
        text();
        return;
      }
      const L = u.level === 'hard' ? CONFIG.podium.levels.hard : CONFIG.reveal.land;
      const c = new m.RevealScene({ carId, look, metal: L.metal, light: L.light, extra: [look.primary, look.secondary], legend, low: app.settings.quality === 'low', calm: app.settings.reduceMotion });
      scene = c;
      const a = app.audio;
      let lamp = 0;
      c.onBeat = (b) => {
        if (b === 'lamp') {
          a.knock();
          a.tone(196 * 2 ** ((lamp++ * 2) / 12), 0.3, 0.14, 'triangle', 'ui');
        } else if (b === 'lights') {
          a.whoosh(1);
          a.finishStinger(4);
          if (legend) setTimeout(() => !left && a.finishStinger(4), 900);
        } else text();
      };
      app.showMenuScene({ update: (dt, aspect) => c.update(dt, aspect), render: (r) => c.render(r) });
      onKey = (e) => {
        if (c.done || e.repeat || e.code === 'Escape') return;
        e.preventDefault();
        e.stopImmediatePropagation();
        c.hurry();
      };
      window.addEventListener('keydown', onKey, true);
      root.addEventListener('pointerdown', () => c.hurry());
    },
    exit() {
      if (onKey) window.removeEventListener('keydown', onKey, true);
      app.holdToasts(false);
      app.showMenuScene(null);
      scene?.dispose();
      scene = null;
      if (!left && !test) seen(app, u.id); // left another way (retry)
    },
    back() {
      go(next);
    },
  };
}

/** The private test page only: how the secret car arrives, without winning it. */
export async function previewLegend(app: App, done: () => void): Promise<void> {
  const u = unlockOf(app, LEGEND_REWARD);
  const m = await import('./revealScene');
  const close = (then: () => void) => (): void => {
    app.router.closeModal();
    then();
  };
  if (u) app.router.openModal(revealScreen(app, u, m, close(done), close(() => void app.drive(app.testDrivePlan(SECRET_CAR)))));
}
