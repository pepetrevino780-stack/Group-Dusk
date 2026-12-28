// Garage (car select, upgrades, customization) and Shop (featured, catalogue, earned) — sections
// 13.4, 13.9, 19. The car turns on a turntable in the right part of the screen. Cosmetics never
// change performance. Banner ads are only allowed on these screens (slot filled in phase 7).
import './screens.css';
import { CONFIG } from '../config';
import { CAR_IDS, PART_IDS, SECRET_CAR, type CarId, type KitSlot, type CarLook, type CarSetup, type PartId } from '../types';
import type { App } from '../game/app';
import type { Screen } from './router';
import { button, h } from './dom';
import { KIT_SLOTS, kitOption, sameAsStock } from '../car/kit';
import { carPrice } from '../game/progression';
import { nextUpgradeCost, performanceClass, performanceRating, trySpend, nitroPrice } from '../game/economy';
import { upgradeMultipliers, clampLevel } from '../car/upgrades';
import { getCarDef } from '../car/carDefs';
import { defaultSetup } from '../car/setup';
import { CATALOGUE, addAdProgress, adsToday, buyWithCoins, canClaimFree, claimFree, featuredItems, isFeatured, isOwned, lookWith, priceToday, type ShopCategory, type ShopItem } from '../game/shop';
import { track } from '../game/analytics';
import { page } from './menus';
import { GaragePreview } from './garagePreview';
import { BIOMES, CAREER_IDS } from '../stage/stages';
import { winCount } from '../game/career';
import { previewLegend } from './reveal';

const newPreview = (): GaragePreview => new GaragePreview();

export type GarageTab = 'cars' | 'upgrades' | 'body' | 'paint';
export type ShopTab = 'featured' | 'catalogue' | 'earned';

const PART_LABEL: Record<PartId, string> = { engine: 'ENGINE', turbo: 'TURBO / TOP SPEED', suspension: 'SUSPENSION', tyres: 'TYRE COMPOUND (GRIP)', brakes: 'BRAKES', chassis: 'CHASSIS' };
const RIM_COLORS = ['#d9d9d9', '#2a2438', '#ffd27a', '#e8604c', '#3aa7a3', '#f7f3ea'] as const;

function tabs<T extends string>(parent: HTMLElement, list: ReadonlyArray<[T, string]>, current: T, go: (t: T) => void): void {
  const row = h('div', 'gd-row tabs', '', parent);
  for (const [id, label] of list) {
    const b = button(row, label, () => go(id), { alt: id !== current, cls: 'tab' });
    if (id === current) b.classList.add('sel');
  }
}

function rating(st: CarSetup): string {
  const r = performanceRating(upgradeMultipliers(st.upgrades, st.chassisChoice));
  return `CLASS ${performanceClass(r)} · ${r}`;
}

/** Rebuild the open page after a change, keeping the scroll position and the focused button. */
function refresh(app: App, next: Screen, keepFocus = true): void {
  const page = (): HTMLElement | null => document.querySelector<HTMLElement>('.gd-screen .gd-page');
  const controls = (el: HTMLElement | null): HTMLElement[] => Array.from(el?.querySelectorAll<HTMLElement>('button, input') ?? []);
  const old = page();
  const top = old?.scrollTop ?? 0;
  const at = controls(old).findIndex((c) => c === document.activeElement);
  app.router.show(next);
  const now = page();
  const f = keepFocus && at >= 0 ? controls(now)[at] : undefined;
  if (f && !(f as HTMLButtonElement).disabled) f.focus({ preventScroll: true });
  if (now) now.scrollTop = top;
}

/** Store a look for a car and refresh the preview. */
function setLook(app: App, carId: CarId, look: CarLook): void {
  const st = app.save.data.setups[carId];
  if (!st) return;
  st.look = look;
  app.save.save();
  app.showGarageView(carId, app.setupFor(carId), newPreview);
}

// ---------------------------------------------------------------- garage

export function garage(app: App, tab: GarageTab): Screen {
  return {
    id: `garage-${tab}`,
    enter(root) {
      const s = app.save.data;
      const panel = page(root, app, 'GARAGE', () => this.back());
      panel.classList.add('side');
      app.banners.acquire(); // banner screens: garage, upgrades, shop (section 13.10)
      tabs(panel, [['cars', 'CARS'], ['upgrades', 'UPGRADES'], ['body', 'BODY'], ['paint', 'PAINT']], tab, (t) => app.router.show(garage(app, t)));
      const body = h('div', 'tab-body', '', panel);
      if (tab === 'cars') carsTab(app, body);
      else if (tab === 'upgrades') upgradesTab(app, body);
      else if (tab === 'body') bodyTab(app, body);
      else paintTab(app, body);
      h('div', 'spin-hint', app.mobile ? 'DRAG TO TURN · PINCH TO ZOOM' : 'DRAG TO TURN · SCROLL TO ZOOM', root);
      app.showGarageView(s.selectedCar, app.setupFor(s.selectedCar), newPreview);
      // Focus the first control of the tab body rather than the tabs.
      (body.querySelector<HTMLElement>('button.current') ?? body.querySelector<HTMLElement>('button:not([disabled])'))?.setAttribute('data-autofocus', '');
    },
    exit() {
      app.banners.release();
    },
    back() {
      app.hideGarageView();
      app.showMain();
    },
  };
}

/** Stat bars, 0..1 across the whole garage (real numbers from CONFIG.cars). */
function carStats(id: CarId): Array<[string, number]> {
  const all = [...CAR_IDS, ...(id === SECRET_CAR ? [SECRET_CAR] : [])].map((c) => CONFIG.cars[c]);
  const c = CONFIG.cars[id];
  const norm = (f: (x: (typeof all)[number]) => number): number => {
    const v = all.map(f);
    const lo = Math.min(...v);
    const hi = Math.max(...v);
    return 0.25 + (0.75 * (f(c) - lo)) / Math.max(1e-6, hi - lo);
  };
  return [
    ['TOP SPEED', norm((x) => x.vmax)],
    ['ACCELERATION', norm((x) => (x.engineForce / x.massKg) * (0.5 + 0.5 * x.lagMin) * x.perk.launch)],
    ['GRIP', norm((x) => x.baseGrip * (x.gripFront + x.gripRear) * x.gravelMul * x.perk.offroad)],
    ['DRIFT', norm((x) => x.driftMaxDeg * x.rotation)],
    ['NITRO', norm((x) => x.perk.nitroTank * x.perk.nitroPower * Math.sqrt(x.perk.driftNitro))],
    ['TOUGHNESS', norm((x) => x.massKg * x.perk.armour)],
  ];
}

function carsTab(app: App, body: HTMLElement): void {
  const s = app.save.data;
  const info = h('div', 'car-info', '', body);
  const showInfo = (id: CarId): void => {
    const c = getCarDef(id).cfg;
    const owned = s.ownedCars.includes(id);
    info.replaceChildren();
    h('b', '', c.name.toUpperCase(), info);
    h('div', 'small', `${c.drive}${c.turbo ? ' · TURBO' : c.supercharged ? ' · SUPERCHARGED' : ''} · ${c.massKg} KG · ${Math.round(c.vmax * 3.6 * CONFIG.hud.speedShown)} KM/H`, info);
    const bars = h('div', 'stats', '', info);
    for (const [label, v] of carStats(id)) {
      h('span', 'small', label, bars);
      const bar = h('div', 'stat', '', bars);
      h('i', '', '', bar).style.width = `${Math.round(v * 100)}%`;
    }
    const perk = h('div', 'perk', '', info);
    h('b', '', `★ ${c.perk.name.toUpperCase()}: `, perk);
    h('span', '', c.perk.text, perk);
    if (owned) h('div', 'small', rating(app.setupFor(id)), info);
    app.showGarageView(id, owned ? app.setupFor(id) : defaultSetup(id), newPreview);
  };
  const list = h('div', 'gd-col', '', body);
  for (const id of CAR_IDS) {
    const owned = s.ownedCars.includes(id);
    const row = h('div', 'gd-row car-row', '', list);
    const b = button(row, `${owned ? '' : '🔒 '}${getCarDef(id).name.toUpperCase()}${id === s.selectedCar ? '  ✓' : ''}`, () => {
      showInfo(id);
      if (owned && s.selectedCar !== id) {
        s.selectedCar = id;
        app.save.save();
        refresh(app, garage(app, 'cars'), false);
      }
    }, { alt: id !== s.selectedCar, cls: id === s.selectedCar ? 'card wide current' : 'card wide' });
    b.addEventListener('focus', () => showInfo(id));
    if (owned) continue;
    const price = carPrice(id);
    const short = price - s.coins;
    const buy = button(row, short > 0 ? `◆ ${price.toLocaleString('en-US')}` : `BUY ◆ ${price.toLocaleString('en-US')}`, () => {
      const left = trySpend(s.coins, price);
      if (left === null || s.ownedCars.includes(id)) return;
      s.coins = left;
      s.ownedCars.push(id);
      s.selectedCar = id;
      track('car_buy', { carId: id, price });
      app.audio.uiPurchase();
      app.coinsChanged();
      app.save.saveNow();
      refresh(app, garage(app, 'cars'), false);
    }, { alt: short > 0, disabled: short > 0, cls: 'small-btn', title: short > 0 ? `${short} more coins needed` : `Buy the ${getCarDef(id).name}` });
    buy.addEventListener('focus', () => showInfo(id));
    button(row, app.adsOn ? '▶ TRY (AD)' : 'TRY IT', async () => {
      if (!app.adsOn || (await app.rewarded('test_drive'))) void app.drive(app.testDrivePlan(id));
    }, { alt: true, cls: 'small-btn' });
  }
  secretRow(app, list, showInfo);
  h('p', 'muted small', 'Win coins in races: every finish pays, medals and podium places pay more.', body);
  showInfo(s.selectedCar);
}

/** The reward for winning the whole Career on Hard: an outline until it is yours. */
function secretRow(app: App, list: HTMLElement, showInfo: (id: CarId) => void): void {
  const s = app.save.data;
  const row = h('div', 'gd-row car-row', '', list);
  if (s.ownedCars.includes(SECRET_CAR)) {
    const on = s.selectedCar === SECRET_CAR;
    const b = button(row, `★ ${getCarDef(SECRET_CAR).name.toUpperCase()}${on ? '  ✓' : ''}`, () => {
      showInfo(SECRET_CAR);
      if (on) return;
      s.selectedCar = SECRET_CAR;
      app.save.save();
      refresh(app, garage(app, 'cars'), false);
    }, { alt: !on, cls: on ? 'card wide current secret' : 'card wide secret' });
    b.addEventListener('focus', () => showInfo(SECRET_CAR));
    return;
  }
  const n = winCount(s.career, 'hard');
  const all = CAREER_IDS.length;
  const show = (): void => {
    const info = list.parentElement?.querySelector<HTMLElement>('.car-info');
    if (info) {
      info.replaceChildren();
      h('b', '', '? ? ?', info);
      h('div', 'small', 'SECRET CAR · NOT FOR SALE', info);
      h('div', 'perk', `Win every Career race on Hard. ${all - n} to go.`, info);
      h('i', '', '', h('div', 'bar', '', h('div', 'cbar lv-hard', '', info))).style.width = `${(100 * n) / all}%`;
    }
    app.showGarageView(SECRET_CAR, defaultSetup(SECRET_CAR), newPreview, true);
  };
  const b = button(row, `🔒 ? ? ?   ·   HARD ${n}/${all}`, show, { alt: true, cls: 'card wide secret' });
  b.addEventListener('focus', show);
  if ((globalThis as { groupDuskAllOpen?: boolean }).groupDuskAllOpen !== true) return;
  // The private test page: see it arrive and drive it, without getting it
  button(row, 'TEST: UNLOCK SCENE', () => void previewLegend(app, () => app.router.show(garage(app, 'cars'))), { alt: true, cls: 'small-btn' });
  button(row, 'TEST: DRIVE IT', () => void app.drive(app.testDrivePlan(SECRET_CAR)), { alt: true, cls: 'small-btn' });
}

function upgradesTab(app: App, body: HTMLElement): void {
  const s = app.save.data;
  const id = s.selectedCar;
  const st = s.setups[id];
  if (!st) return;
  h('div', 'car-info', `${getCarDef(id).name.toUpperCase()} · ${rating(st)}`, body);
  const list = h('div', 'gd-col', '', body);
  // Nitro: one bottle for every car
  const nr = h('div', `upg nitro-row${s.nitro ? ' got' : ''}`, '', list);
  h('span', 'lbl', 'NITRO', nr);
  const need = CONFIG.nitro.unlockRaces;
  const open = s.races >= need;
  h('span', 'small', s.nitro ? 'ON ALL YOUR CARS · HOLD E / SHIFT' : open ? 'A HARD KICK OF SPEED' : `FINISH ${need} RACES TO UNLOCK (${s.races}/${need})`, nr);
  const np = open ? nitroPrice(s.coins) : CONFIG.nitro.price;
  button(nr, s.nitro ? '✓ FITTED' : open ? `BUY ◆ ${np}` : `🔒 ◆ ${np}`, () => {
    if (buyNitro(app)) refresh(app, garage(app, 'upgrades'));
  }, { alt: s.nitro || !open, disabled: s.nitro || !open, cls: 'small-btn' });
  for (const part of PART_IDS) {
    const lvl = clampLevel(st.upgrades[part]);
    const row = h('div', 'upg', '', list);
    h('span', 'lbl', PART_LABEL[part], row);
    const pips = h('span', 'pips', '', row);
    for (let i = 1; i <= CONFIG.upgrades.maxLevel; i++) h('i', i <= lvl ? 'on' : '', '', pips);
    const cost = nextUpgradeCost(part, lvl, id);
    button(row, cost === null ? 'MAX' : `BUY ◆ ${cost}`, () => {
      if (cost === null) return;
      const left = trySpend(s.coins, cost);
      if (left === null) return;
      s.coins = left;
      st.upgrades[part] = lvl + 1;
      track('upgrade_buy', { carId: id, part, level: lvl + 1 });
      app.audio.uiPurchase();
      app.coinsChanged();
      app.save.saveNow();
      refresh(app, garage(app, 'upgrades'));
    }, { alt: true, disabled: cost === null || s.coins < cost, cls: 'small-btn' });
  }
  h('h3', '', 'CHASSIS UPGRADE GOES TO', body);
  const ch = h('div', 'gd-row', '', body);
  for (const c of ['armour', 'light'] as const) {
    const b = button(ch, c === 'armour' ? 'ARMOUR (LESS DAMAGE)' : 'LIGHT (LESS MASS)', () => {
      st.chassisChoice = c;
      app.save.save();
      refresh(app, garage(app, 'upgrades'));
    }, { alt: st.chassisChoice !== c });
    if (st.chassisChoice === c) b.classList.add('sel');
  }
}

function buyNitro(app: App): boolean {
  const s = app.save.data;
  const left = trySpend(s.coins, nitroPrice(s.coins));
  if (s.nitro || left === null) return false;
  s.coins = left;
  s.nitro = true;
  track('upgrade_buy', { carId: s.selectedCar, part: 'nitro', level: 1 });
  app.audio.uiPurchase();
  app.coinsChanged();
  app.save.saveNow();
  return true;
}

/** Forced stop after the first races: buy the nitro bottle, then back to racing. */
export function nitroShop(app: App): Screen {
  return {
    id: 'garage-nitro',
    enter(root) {
      const s = app.save.data;
      const id = s.selectedCar;
      const top = h('div', 'gd-topbar', '', root);
      h('h1', '', 'NITRO UNLOCKED', top);
      app.wallet(h('div', 'wallet', '', top));
      const panel = h('div', 'gd-panel gd-page side nitro-shop', '', root);
      h('h2', '', s.nitro ? 'NITRO FITTED!' : 'TIME FOR SOME NITRO', panel);
      h('p', '', s.nitro ? 'Your rivals have it now too. Use it on the straights.' : `${s.races} races done: your mechanic will let you run nitro. A short, hard kick of speed that refills while you drive, and faster while you drift.`, panel);
      h('div', 'perk', app.mobile ? 'HOLD THE NITRO BUTTON' : 'HOLD  E  OR  SHIFT', panel);
      const price = nitroPrice(s.coins);
      const b = s.nitro
        ? button(panel, "LET'S RACE", () => this.back(), { cls: 'big' })
        : button(panel, `FIT NITRO  ◆ ${price}`, () => {
            if (buyNitro(app)) app.router.show(nitroShop(app));
          }, { cls: 'big' });
      b.dataset['autofocus'] = '';
      h('div', 'spin-hint', app.mobile ? 'DRAG TO TURN · PINCH TO ZOOM' : 'DRAG TO TURN · SCROLL TO ZOOM', root);
      app.showGarageView(id, app.setupFor(id), newPreview);
    },
    exit() {},
    back() {
      if (!app.save.data.nitro) return; // the one stop you cannot skip
      app.hideGarageView();
      app.showMain();
    },
  };
}

/** The button whose item is previewed and waits for a second press to buy. */
let armed: { b: HTMLButtonElement; text: string } | null = null;

/**
 * Button for a shop item inside the garage. Owned: fit it. For sale: the first press shows it on
 * the car with its price, the second buys and fits it. Rewards that must be earned stay locked.
 */
function itemButton(app: App, row: HTMLElement, it: ShopItem, selected: boolean, apply: () => void, sw?: string): HTMLButtonElement {
  const s = app.save.data;
  const owned = isOwned(s.shop, it.id);
  const price = priceToday(it, app.day);
  const forSale = !owned && it.priceCoins > 0;
  const text = sw ? (owned ? '' : '🔒') : owned ? it.name.toUpperCase() : forSale ? `${it.name.toUpperCase()}  ◆ ${price}` : `🔒 ${it.name.toUpperCase()}`;
  const b = button(row, text, () => {
    if (owned) {
      apply();
      return;
    }
    if (armed?.b !== b) {
      if (armed) {
        armed.b.textContent = armed.text;
        armed.b.classList.remove('armed');
      }
      armed = { b, text };
      tryOn(app, it);
      b.classList.add('armed');
      b.textContent = sw ? `◆${price}` : s.coins >= price ? `BUY  ◆ ${price}` : `◆ ${price - s.coins} MORE NEEDED`;
      return;
    }
    const r = buyWithCoins(s.shop, s.coins, it.id, app.day);
    if (!r.ok) return;
    s.coins = r.coins;
    track('shop_buy', { itemId: it.id, payMethod: 'coins' });
    app.audio.uiPurchase();
    app.coinsChanged();
    app.save.saveNow();
    apply();
  }, { alt: !selected, cls: sw ? 'swatch' : 'opt', disabled: !owned && !forSale, title: it.earnedBy ? `${it.name}: ${it.earnedBy}` : forSale ? `${it.name}: ${price} coins. Press once to see it, twice to buy.` : it.name });
  if (sw) {
    b.style.setProperty('--sw', sw);
    b.setAttribute('aria-label', forSale ? `${it.name}, ${price} coins` : it.name);
  }
  if (forSale) b.classList.add('sale');
  if (selected) b.classList.add('sel');
  return b;
}

/** Bolt-on parts for the selected car: one choice per slot. */
function bodyTab(app: App, body: HTMLElement): void {
  const s = app.save.data;
  const id = s.selectedCar;
  h('div', 'car-info', `${getCarDef(id).name.toUpperCase()} · press a part to see it on the car, press again to buy. Looks only: parts you own fit every car.`, body);
  const cur = app.setupFor(id).look;
  const fit = (slot: KitSlot, opt: string | null): void => {
    const look = app.setupFor(id).look;
    const kit = { ...look.kit };
    if (opt === null) delete kit[slot];
    else kit[slot] = opt;
    setLook(app, id, { ...look, kit });
    refresh(app, garage(app, 'body'));
  };
  for (const { id: slot, label } of KIT_SLOTS) {
    h('h3', '', label, body);
    const row = h('div', 'gd-row wrap', '', body);
    const now = kitOption(cur.kit, slot);
    const stock = button(row, 'STOCK', () => fit(slot, null), { alt: now !== 'stock', cls: 'opt' });
    if (now === 'stock') stock.classList.add('sel');
    for (const it of CATALOGUE) {
      if (it.category !== 'body' || !it.value.startsWith(`${slot}:`)) continue;
      const opt = it.value.slice(slot.length + 1);
      if (sameAsStock(id, slot, opt) && now !== opt) continue; // it would change nothing on this car
      itemButton(app, row, it, now === opt, () => fit(slot, opt));
    }
  }
}

function swatches(parent: HTMLElement, label: string, items: ReadonlyArray<{ hex: string; name: string; item?: ShopItem }>, current: string, pick: (hex: string) => void, app: App): void {
  h('h3', '', label, parent);
  const row = h('div', 'gd-row wrap swatches', '', parent);
  for (const it of items) {
    const on = it.hex.toLowerCase() === current.toLowerCase();
    if (it.item) {
      itemButton(app, row, it.item, on, () => pick(it.hex), it.hex);
      continue;
    }
    const b = button(row, '', () => pick(it.hex), { alt: true, cls: 'swatch', title: it.name });
    b.style.setProperty('--sw', it.hex);
    b.setAttribute('aria-label', it.name);
    if (on) b.classList.add('sel');
  }
}

function paintTab(app: App, body: HTMLElement): void {
  const s = app.save.data;
  const id = s.selectedCar;
  const look = app.setupFor(id).look;
  const redraw = (): void => refresh(app, garage(app, 'paint'));
  const set = (patch: Partial<CarLook>): void => {
    setLook(app, id, { ...app.setupFor(id).look, ...patch });
    redraw();
  };
  const paints = CATALOGUE.filter((i) => i.category === 'paint').map((i) => ({ hex: i.value, name: i.name, item: i }));
  swatches(body, 'PRIMARY COLOUR', paints, look.primary, (hex) => set({ primary: hex }), app);
  swatches(body, 'SECONDARY COLOUR', paints, look.secondary, (hex) => set({ secondary: hex }), app);
  const pick = (cat: ShopCategory, label: string, current: string | null, apply: (v: string | null) => void, allowNone = false): void => {
    h('h3', '', label, body);
    const row = h('div', 'gd-row wrap', '', body);
    if (allowNone) {
      const b = button(row, 'NONE', () => apply(null), { alt: current !== null, cls: 'opt' });
      if (current === null) b.classList.add('sel');
    }
    // Career designs that are still to be won would only fill the page: the shop's EARNED tab has them
    for (const it of CATALOGUE.filter((i) => i.category === cat && (!i.pool || isOwned(s.shop, i.id)))) {
      itemButton(app, row, it, it.value === current, () => apply(it.value));
    }
  };
  pick('finish', 'FINISH', look.finish, (v) => v && set({ finish: v as CarLook['finish'] }));
  pick('rim', 'RIMS', look.rimId, (v) => v && set({ rimId: v }));
  swatches(body, 'RIM COLOUR', RIM_COLORS.map((hex) => ({ hex, name: hex })), look.rimColor, (hex) => set({ rimColor: hex }), app);
  h('h3', '', 'RIM SIZE · WINDOW TINT', body);
  const sz = h('div', 'gd-row wrap', '', body);
  for (const r of [0.95, 1, 1.05] as const) {
    const b = button(sz, `${Math.round(r * 100)}%`, () => set({ rimScale: r }), { alt: look.rimScale !== r, cls: 'opt' });
    if (look.rimScale === r) b.classList.add('sel');
  }
  for (const t of [0, 1, 2, 3] as const) {
    const b = button(sz, `TINT ${t}`, () => set({ tint: t }), { alt: look.tint !== t, cls: 'opt' });
    if (look.tint === t) b.classList.add('sel');
  }
  h('h3', '', `DECALS (UP TO ${CONFIG.shop.maxDecals})`, body);
  const dec = h('div', 'gd-row wrap', '', body);
  for (const it of CATALOGUE.filter((i) => i.category === 'decal')) {
    const on = look.decalIds.includes(it.value);
    itemButton(app, dec, it, on, () => {
      const next = on ? look.decalIds.filter((d) => d !== it.value) : [...look.decalIds, it.value].slice(-CONFIG.shop.maxDecals);
      set({ decalIds: next });
    });
  }
  h('h3', '', 'RACE NUMBER', body);
  const num = h('div', 'gd-row', '', body);
  // Changed in place: no page rebuild while clicking or typing.
  const box = h('input', 'num num-box', '', num);
  box.type = 'text';
  box.inputMode = 'numeric';
  box.maxLength = 2;
  box.autocomplete = 'off';
  box.setAttribute('aria-label', 'Race number, 0 to 99');
  let shown = look.raceNumber;
  box.value = String(shown);
  const setNumber = (n: number): void => {
    if (n === shown) return;
    shown = n;
    setLook(app, id, { ...app.setupFor(id).look, raceNumber: n });
  };
  const step = (by: number): void => {
    setNumber((shown + by + 100) % 100);
    box.value = String(shown);
  };
  const minus = button(num, '−', () => step(-1), { alt: true, cls: 'opt', title: 'Lower number' });
  num.insertBefore(minus, box);
  button(num, '+', () => step(1), { alt: true, cls: 'opt', title: 'Higher number' });
  h('span', 'small', 'CLICK THE NUMBER TO TYPE', num);
  box.addEventListener('focus', () => box.select());
  box.addEventListener('input', () => {
    box.value = box.value.replace(/\D/g, '');
    if (box.value !== '') setNumber(Number(box.value));
  });
  box.addEventListener('blur', () => (box.value = String(shown)));
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') box.blur();
    // The menu uses W A S D, P and the arrows; keep typing keys here (up / down still move on).
    if (e.key !== 'Escape' && e.key !== 'ArrowUp' && e.key !== 'ArrowDown') e.stopPropagation();
  });
  pick('livery', 'LIVERY', look.liveryId, (v) => {
    const it = CATALOGUE.find((i) => i.category === 'livery' && i.value === v);
    if (it) setLook(app, id, lookWith(app.setupFor(id).look, it));
    if (it) redraw();
    else set({ liveryId: null });
  }, true);
  button(body, 'GET MORE IN THE SHOP', () => app.router.show(shop(app, 'catalogue')), { alt: true });
}

// ---------------------------------------------------------------- shop

/** The selected car wearing `it` (preview only, nothing saved). */
function tryOn(app: App, it: ShopItem): void {
  const s = app.save.data;
  const id = s.selectedCar;
  const look = lookWith(app.setupFor(id).look, it);
  app.showGarageView(id, { ...app.setupFor(id), look }, newPreview);
}

function itemTile(app: App, parent: HTMLElement, it: ShopItem, redraw: () => void, freeOffer: boolean): void {
  const s = app.save.data;
  const day = app.day;
  const owned = isOwned(s.shop, it.id);
  const tile = h('div', 'gd-panel item', '', parent);
  const prev = button(tile, '', () => tryOn(app, it), { alt: true, cls: 'item-preview', title: 'Preview on your car' });
  if (it.category === 'paint') prev.style.setProperty('--sw', it.value);
  h('span', 'cat', it.category.toUpperCase(), prev);
  h('b', '', it.name.toUpperCase(), prev);
  prev.addEventListener('focus', () => tryOn(app, it));
  if (owned) {
    h('div', 'small owned', 'OWNED', tile);
    return;
  }
  if (it.earnedBy) {
    h('div', 'small lock', it.earnedBy, tile);
    return;
  }
  const price = priceToday(it, day);
  if (isFeatured(it.id, day)) h('div', 'small sale', `−${Math.round(CONFIG.shop.featuredDiscount * 100)}% TODAY`, tile);
  const row = h('div', 'gd-row equal', '', tile);
  button(row, `BUY ◆ ${price}`, () => {
    const r = buyWithCoins(s.shop, s.coins, it.id, day);
    if (r.ok) {
      s.coins = r.coins;
      track('shop_buy', { itemId: it.id, payMethod: 'coins' });
      app.audio.uiPurchase();
      app.coinsChanged();
      app.save.saveNow();
      redraw();
    }
  }, { disabled: s.coins < price, cls: 'small-btn' });
  const need = adsToday(it, day);
  const have = s.shop.adProgress[it.id] ?? 0;
  if (!app.adsOn) return; // no dead ad buttons (ad blocker / ads disabled): coins only
  button(row, `▶ WATCH AD ${have}/${need}`, async () => {
    if (await app.rewarded('shop_unlock')) {
      if (addAdProgress(s.shop, it.id, day)) {
        track('shop_buy', { itemId: it.id, payMethod: 'ads' });
        app.audio.uiPurchase();
      }
      app.save.saveNow();
      redraw();
    }
  }, { alt: true, cls: 'small-btn' });
  if (freeOffer && canClaimFree(s.shop, day)) {
    button(tile, '▶ FREE TODAY (WATCH AD)', async () => {
      if (await app.rewarded('free_featured') && claimFree(s.shop, it.id, day)) {
        track('shop_buy', { itemId: it.id, payMethod: 'ads' });
        app.audio.uiPurchase();
        app.save.saveNow();
        redraw();
      }
    }, { alt: true, cls: 'small-btn' });
  }
}

export function shop(app: App, tab: ShopTab): Screen {
  return {
    id: `shop-${tab}`,
    enter(root) {
      const s = app.save.data;
      const panel = page(root, app, 'SHOP', () => this.back());
      panel.classList.add('side');
      app.banners.acquire(); // banner screens: garage, upgrades, shop (section 13.10)
      tabs(panel, [['featured', 'FEATURED'], ['catalogue', 'CATALOGUE'], ['earned', 'EARNED']], tab, (t) => app.router.show(shop(app, t)));
      const body = h('div', 'tab-body items', '', panel);
      const redraw = (): void => refresh(app, shop(app, tab));
      if (tab === 'featured') {
        h('p', 'muted small', `New picks every day (UTC). ${Math.round(CONFIG.shop.featuredDiscount * 100)}% off, and one can be yours free once a day.`, body);
        for (const it of featuredItems(app.day)) itemTile(app, body, it, redraw, true);
      } else if (tab === 'catalogue') {
        for (const it of CATALOGUE) {
          if (it.priceCoins === 0 || it.earnedBy) continue;
          itemTile(app, body, it, redraw, false);
        }
      } else {
        h('p', 'muted small', 'Won, never sold: Career lands and Hard wins, duels, the Challenge ladder.', body);
        for (const it of CATALOGUE) if (it.earnedBy && (!it.pool || (BIOMES as readonly string[]).includes(it.pool))) itemTile(app, body, it, redraw, false);
      }
      h('div', 'spin-hint', app.mobile ? 'DRAG TO TURN · PINCH TO ZOOM' : 'DRAG TO TURN · SCROLL TO ZOOM', root);
      app.showGarageView(s.selectedCar, app.setupFor(s.selectedCar), newPreview);
      body.querySelector<HTMLElement>('button:not([disabled])')?.setAttribute('data-autofocus', '');
    },
    exit() {
      app.banners.release();
    },
    back() {
      app.hideGarageView();
      app.showMain();
    },
  };
}
