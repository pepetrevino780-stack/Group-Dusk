// The main menu: the name of the game, the way to every mode, how far the Career is, the next reward and the next race,
// laid round the player's own car (home/homeView.ts draws it behind this page).
import './home.css';
import type { App, DrivePlan } from '../game/app';
import { ACHIEVEMENTS, unlockedCount } from '../game/achievements';
import { careerTotals, nextReward, type NextReward } from '../game/career';
import { DIFFICULTY_LABEL } from '../game/difficulty';
import { RIVAL_IDS } from '../game/grudge';
import { carPrice, medalPoints, nextCar } from '../game/progression';
import { progressView } from '../game/results';
import { boxReady, goalState, goalsFor, hoursToNewDay } from '../game/rewards';
import { shopItem } from '../game/shop';
import { playerLook } from '../people/player';
import { driverPortrait } from '../people/portraits';
import { BIOME_INFO } from '../stage/biomes';
import { getStage } from '../stage/stages';
import { careerHome } from './career';
import { button, h } from './dom';
import { ICON, LOGO } from './icons';
import { mapImage } from './mapPics';
import { medalIcon } from './medals';
import * as menus from './menus';
import { CRATE_ICON, mysteryBox } from './mystery';
import { rivals } from './rivalCards';
import type { Screen } from './router';

const icon = (parent: HTMLElement, svg: string, cls = 'ic'): HTMLElement => {
  const i = h('i', cls, '', parent);
  i.innerHTML = svg;
  return i;
};

function logo(parent: HTMLElement): void {
  const l = h('h1', 'home-logo', '', parent);
  l.innerHTML = LOGO;
}

/** Online races are not there yet: say so, and where to race until then. */
function comingOnline(app: App): Screen {
  const back = (): void => app.router.closeModal();
  return {
    id: 'online',
    enter(root) {
      const p = h('div', 'gd-panel dialog online-soon', '', root);
      icon(p, ICON.online, 'ic');
      h('h2', '', 'ONLINE', p);
      h('b', 'soon-tag', 'COMING SOON', p);
      h('p', '', 'Races against real players are on the way. Until then you can beat your own times in Time Attack, or settle it with your rivals.', p);
      const row = h('div', 'gd-row', '', p);
      button(row, 'OK', back);
      button(row, 'RIVALS', () => app.router.show(rivals(app)), { alt: true });
    },
    exit() {},
    back,
  };
}

// ---------------------------------------------------------------- the parts

/** The big buttons on the left. `tag`: something waits there. */
function navigation(app: App, parent: HTMLElement): HTMLElement {
  const s = app.save.data;
  const nav = h('nav', 'home-nav', '', parent);
  nav.setAttribute('aria-label', 'Main menu');
  let n = 0;
  const add = (label: string, svg: string, go: () => void, tag = ''): HTMLButtonElement => {
    const b = button(nav, '', go, { alt: n > 0, cls: `nav${n === 0 ? ' first' : ''}` });
    b.style.setProperty('--n', String(n++));
    icon(b, svg);
    h('span', '', label, b);
    if (tag) h('em', '', tag, b);
    if (n === 1) icon(b, ICON.next, 'ic more');
    return b;
  };
  const goal = nextCar(s.ownedCars);
  const duels = RIVAL_IDS.filter((id) => s.grudges[id].duel).length;
  add('CAREER', ICON.flag, () => app.router.show(careerHome(app)));
  add('GARAGE', ICON.garage, () => void menus.openGarage(app, 'cars'), goal && s.coins >= carPrice(goal) ? 'NEW CAR' : '');
  add('TIME ATTACK', ICON.watch, () => app.router.show(menus.timeAttack(app)));
  add('RIVALS', ICON.cup, () => app.router.show(rivals(app)), duels > 0 ? `${duels} DUEL${duels === 1 ? '' : 'S'}` : '');
  add('ONLINE', ICON.online, () => app.router.openModal(comingOnline(app)), 'COMING SOON').classList.add('soon');
  add('DAILY CHALLENGE', ICON.days, () => app.router.show(menus.daily(app)));
  add('SHOP', ICON.cart, () => void menus.openShop(app, 'featured'));
  add('SETTINGS', ICON.gear, () => app.router.show(menus.settings(app, () => app.showMain(), false)));
  return nav;
}

/** Who is driving: opens the driver page. */
function driverChip(app: App, parent: HTMLElement): void {
  const s = app.save.data;
  const look = app.setupFor(s.selectedCar).look;
  const b = button(parent, '', () => void menus.openDriver(app), { alt: true, cls: 'home-panel home-driver', title: 'Your driver: name, face and suit' });
  h('div', 'face', '', b).innerHTML = driverPortrait(playerLook(s.driver, { primary: look.primary, secondary: look.secondary, number: look.raceNumber }));
  const t = h('div', 'txt', '', b);
  h('small', '', 'YOUR DRIVER', t);
  h('b', s.driver.name ? '' : 'none', s.driver.name.toUpperCase() || 'WHO ARE YOU?', t);
  h('span', '', 'CHANGE', t);
  if (!s.hints.includes('driver')) h('em', '', 'NEW', b);
}

/** How far the Career is, medals and achievements. Opens the achievements. */
function careerPanel(app: App, parent: HTMLElement): void {
  const s = app.save.data;
  const got = unlockedCount(s);
  const done = Math.floor(careerTotals(s, progressView(s)).overall * 100 + 1e-6);
  const next = ACHIEVEMENTS.find((a) => !a.hidden && !s.achievements.includes(a.id));
  const b = button(parent, '', () => app.router.show(menus.achievements(app)), { alt: true, cls: 'home-panel home-career', title: next ? `Next achievement: ${next.desc}` : 'Achievements' });
  b.setAttribute('aria-label', `Career ${done}% complete. ${medalPoints(s.medals)} medals. Achievements: ${got} of ${ACHIEVEMENTS.length}`);
  icon(b, ICON.star);
  h('small', '', 'CAREER PROGRESS', b);
  h('b', '', `CAREER · ${done}% COMPLETE`, b);
  h('i', '', '', h('div', 'bar', '', b)).style.width = `${Math.max(done > 0 ? 2 : 0, done)}%`;
  h('span', '', `${medalPoints(s.medals)} MEDALS · ${got}/${ACHIEVEMENTS.length} ACHIEVEMENTS`, b);
}

/** Today's goals and the mystery box, small. */
function todayChip(app: App, parent: HTMLElement): void {
  const s = app.save.data;
  const st = goalState(s, app.day);
  const goals = goalsFor(app.day);
  const done = goals.map((g, i) => (st.progress[i] ?? 0) >= g.target);
  const ready = boxReady(s, app.day);
  const b = button(parent, '', () => app.router.show(mysteryBox(app)), { alt: true, cls: `home-panel home-today${ready ? ' ready' : ''}`, title: `Today's goals and the mystery box. New ones in ${hoursToNewDay()} h.` });
  h('small', '', "TODAY'S GOALS", b);
  const pips = h('span', 'pips', '', b);
  for (const d of done) h('i', d ? 'on' : '', d ? '✓' : '', pips);
  icon(b, CRATE_ICON, 'ic crate');
  if (ready) h('em', '', 'OPEN', b);
  b.setAttribute('aria-label', `Today's goals: ${done.filter(Boolean).length} of ${goals.length} done. ${ready ? 'Your mystery box is ready.' : 'Mystery box'}`);
}

const PLURAL = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 'S'}`;

export function rewardText(r: NextReward): { need: string; what: string } {
  const land = r.land ? BIOME_INFO[r.land].name : '';
  if (r.kind === 'livery') return { need: PLURAL(r.left, `${land} RACE`), what: `${land} LIVERY` };
  const need = PLURAL(r.left, 'HARD WIN');
  if (r.kind === 'landHard') return { need, what: `◆ ${r.coins.toLocaleString('en-US')} + LIVERY` };
  if (r.kind === 'legend') return { need, what: 'SECRET CAR' };
  return { need, what: r.item ? (shopItem(r.item)?.name ?? '').toUpperCase() : `◆ ${r.coins.toLocaleString('en-US')}` };
}

/** What the next Career races bring. */
function rewardPanel(app: App, parent: HTMLElement, plan: DrivePlan): void {
  const s = app.save.data;
  const r = nextReward(s.career, progressView(s), plan.params.def.biome, app.settings.rivals);
  if (!r) return;
  const t = rewardText(r);
  const b = button(parent, '', () => app.router.show(careerHome(app)), { alt: true, cls: 'home-panel home-reward', title: r.kind === 'livery' ? `Finish them for a random ${t.what.toLowerCase()}` : `Win them on Hard: ${t.what}` });
  icon(b, ICON.laurel);
  h('small', '', 'NEXT REWARD IN:', b);
  h('b', '', t.need, b);
  const w = h('span', 'what', '', b);
  icon(w, r.coins > 0 && !r.item && r.kind === 'milestone' ? ICON.coins : ICON.gift);
  h('small', '', t.what, w);
}

/** Picture, name and terms of a race, and the button that starts it. */
function racePanel(app: App, parent: HTMLElement, plan: DrivePlan, first = false): HTMLElement {
  const p = plan.params;
  const id = p.def.id;
  const box = h('section', 'home-race', '', parent);
  box.setAttribute('aria-label', 'Next race');
  h('div', 'plate', '', box);
  const pic = first ? h('div', 'rpic', '', box) : button(box, '', () => app.preStage(app.careerPlan(id)), { alt: true, cls: 'rpic', title: 'Race card: difficulty, car, tyres and contracts' });
  mapImage(pic, id, p.name).querySelector('img')?.setAttribute('loading', 'eager');
  if (!first) {
    const medal = app.save.data.medals[id] ?? 'none';
    if (medal !== 'none') medalIcon(pic, medal);
    h('em', '', 'RACE CARD', pic);
  }
  const tx = h('div', 'txt', '', box);
  h('small', '', first ? 'YOUR FIRST RACE' : 'NEXT RACE', tx);
  h('b', '', p.name.toUpperCase(), tx);
  const line = h('span', 'line', '', tx);
  h('i', 'land', BIOME_INFO[p.def.biome].name, line).style.setProperty('--c', LAND[p.def.biome]);
  if (plan.difficulty) h('i', `lv lv-${plan.difficulty}`, DIFFICULTY_LABEL[plan.difficulty], line);
  h('i', '', p.def.laps > 1 ? `${p.def.laps} LAPS` : `${(p.def.lengthM / 1000).toFixed(1)} KM`, line);
  const go = button(box, '', () => void app.drive(first ? plan : app.direct(app.nextPlan())), { cls: 'go' });
  icon(go, ICON.flag);
  h('span', '', first ? 'DRIVE' : 'START RACE', go);
  icon(go, ICON.go, 'ic arrow');
  go.dataset['autofocus'] = '';
  return box;
}
const LAND = { forest: '#4be08a', desert: '#ffa65c', snow: '#9fd0ff', city: '#ff7ac4', tunnel: '#58e6ee', coast: '#5fe3d8', volcano: '#ff7a4a', savanna: '#ffd65c' } as const;

// ---------------------------------------------------------------- the pages

/** Tells the picture behind the page which part of the window is free for the car. Measured without the movement of
 *  the panels coming in. */
function freeArea(app: App, root: HTMLElement): void {
  const box = (sel: string): { l: number; t: number; r: number; b: number } | null => {
    const e = root.querySelector<HTMLElement>(sel);
    if (!e || e.offsetWidth === 0) return null;
    let [l, t] = [0, 0];
    for (let q: HTMLElement | null = e; q && q !== root; q = q.offsetParent as HTMLElement | null) {
      l += q.offsetLeft;
      t += q.offsetTop;
    }
    return { l, t, r: l + e.offsetWidth, b: t + e.offsetHeight };
  };
  const [W, H] = [root.offsetWidth, root.offsetHeight];
  const nav = box('.home-nav') ?? box('.home-logo');
  const race = box('.home-race');
  const top = box('.home-top');
  const beside = nav !== null && nav.r < W * 0.62;
  app.setHomeArea({ left: beside && nav ? nav.r : 0, right: W, top: top ? top.b : 0, bottom: race && race.t > H * 0.3 ? race.t : H });
}

function homePage(id: string, build: (root: HTMLElement) => void, app: App): Screen {
  let measure: (() => void) | null = null;
  return {
    id,
    enter(root) {
      root.classList.add('home');
      build(root);
      measure = () => freeArea(app, root);
      window.addEventListener('resize', measure);
      measure();
    },
    exit() {
      if (measure) window.removeEventListener('resize', measure);
      app.setHomeArea(null);
    },
    back() {},
  };
}

export const mainMenu = (app: App): Screen =>
  homePage('main', (root) => {
    const plan = app.nextPlan();
    const left = h('div', 'home-left', '', root);
    logo(left);
    navigation(app, left);
    rewardPanel(app, left, plan);
    const top = h('div', 'home-top', '', root);
    driverChip(app, top);
    careerPanel(app, top);
    app.wallet(h('div', 'wallet', '', top));
    todayChip(app, root);
    racePanel(app, root, plan);
  }, app);

/** The very first start: the car, the first race, one button. */
export const firstRun = (app: App, plan: DrivePlan): Screen =>
  homePage('firstrun', (root) => {
    logo(h('div', 'home-left', '', root));
    racePanel(app, root, { ...plan, params: getStage('forest-01') }, true);
  }, app);
