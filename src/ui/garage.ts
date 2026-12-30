// Garage (car select, upgrades, customization) and Shop (featured, catalogue, earned) — sections
// 13.4, 13.9, 19. The car turns on a turntable in the right part of the screen. Cosmetics never
// change performance. Banner ads are only allowed on these screens (slot filled in phase 7).
import './screens.css';
import { CONFIG } from '../config';
import { CAR_IDS, PART_IDS, SECRET_CAR, type CarId, type KitSlot, type CarLook, type CarSetup, type PartId } from '../types';
import type { App } from '../game/app';
import type { Screen } from './router';
import { BuyBar, unpick } from './buyBar';
import { button, h, onWalk } from './dom';
import { KIT_SLOTS, kitOption, sameAsStock } from '../car/kit';
import { carPrice } from '../game/progression';
import { nextUpgradeCost, performanceClass, performanceRating, trySpend, nitroPrice } from '../game/economy';
import { upgradeMultipliers, clampLevel } from '../car/upgrades';
import { getCarDef, type Drive } from '../car/carDefs';
import { carStats } from '../car/carStats';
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

/** Prices in the lists: what is out of reach is paler. */
function priceTag(app: App, parent: HTMLElement, price: number, was = price): void {
  const p = h('span', `price${price > app.save.data.coins ? ' dear' : ''}`, '', parent);
  if (was > price) h('s', '', was.toLocaleString('en-US'), p);
  p.append(`◆ ${price.toLocaleString('en-US')}`);
}

const PICK: Readonly<Record<GarageTab, string>> = {
  cars: 'Pick a car to look at it. This button buys it.',
  upgrades: 'Pick an upgrade. This button buys it.',
  body: 'Pick a part to see it on your car. This button buys it.',
  paint: 'Pick a look to see it on your car. This button buys it.',
};

export function garage(app: App, tab: GarageTab): Screen {
  let bar: BuyBar | null = null;
  return {
    id: `garage-${tab}`,
    enter(root) {
      const s = app.save.data;
      const panel = page(root, app, 'GARAGE', () => this.back());
      panel.classList.add('side');
      app.banners.acquire(); // banner screens: garage, upgrades, shop (section 13.10)
      tabs(panel, [['cars', 'CARS'], ['upgrades', 'UPGRADES'], ['body', 'BODY'], ['paint', 'PAINT']], tab, (t) => app.router.show(garage(app, t)));
      const body = h('div', 'tab-body', '', panel);
      bar = new BuyBar(app, root, this.id, PICK[tab]);
      if (tab === 'cars') carsTab(app, body, bar);
      else if (tab === 'upgrades') upgradesTab(app, body, bar);
      else if (tab === 'body') bodyTab(app, body, bar);
      else paintTab(app, body, bar);
      h('div', 'spin-hint', app.mobile ? 'DRAG TO TURN · PINCH TO ZOOM' : 'DRAG TO TURN · SCROLL TO ZOOM', root);
      app.showGarageView(s.selectedCar, app.setupFor(s.selectedCar), newPreview);
      bar.ready();
      // Focus the first control of the tab body rather than the tabs.
      (body.querySelector<HTMLElement>('button.current') ?? body.querySelector<HTMLElement>('button:not([disabled])'))?.setAttribute('data-autofocus', '');
    },
    exit() {
      bar?.close();
      app.banners.release();
    },
    back() {
      app.hideGarageView();
      app.showMain();
    },
  };
}

/** What the driven wheels mean at the wheel, in a line. */
const DRIVE_LINE: Readonly<Record<Drive, string>> = {
  FWD: 'Front wheels pull. Steady and forgiving.',
  RWD: 'Rear wheels push. Gas swings the tail out.',
  AWD: 'All wheels pull. Strong out of every bend.',
  '4WD': 'Locked for rough ground. Heavy to turn, hard to stop.',
};

function carsTab(app: App, body: HTMLElement, bar: BuyBar): void {
  const s = app.save.data;
  const info = h('div', 'car-info follow', '', body);
  const showInfo = (id: CarId): void => {
    const c = getCarDef(id).cfg;
    const owned = s.ownedCars.includes(id);
    info.replaceChildren();
    h('b', '', c.name.toUpperCase(), info);
    const drv = h('div', 'drv-line', '', info);
    h('span', `drv d-${c.drive.toLowerCase()}`, c.drive, drv);
    h('span', '', DRIVE_LINE[c.drive], drv);
    h('div', 'small', `${c.turbo ? 'TURBO · ' : c.supercharged ? 'SUPERCHARGED · ' : ''}${c.massKg.toLocaleString('en-US')} KG · ${Math.round(c.vmax * 3.6 * CONFIG.hud.speedShown)} KM/H`, info);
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
      if (owned) bar.clear();
      if (owned && s.selectedCar !== id) {
        s.selectedCar = id;
        app.save.save();
        refresh(app, garage(app, 'cars'), false);
      }
    }, { alt: id !== s.selectedCar, cls: id === s.selectedCar ? 'card wide current' : 'card wide' });
    h('span', `drv d-${getCarDef(id).cfg.drive.toLowerCase()}`, getCarDef(id).cfg.drive, b);
    onWalk(b, () => showInfo(id));
    if (owned) continue;
    const price = carPrice(id);
    priceTag(app, b, price);
    bar.offer(b, {
      key: id,
      kind: `NEW CAR · ${getCarDef(id).cfg.drive}`,
      name: getCarDef(id).name.toUpperCase(),
      price,
      look: () => showInfo(id),
      buy: () => {
        const left = trySpend(s.coins, price);
        if (left === null || s.ownedCars.includes(id)) return false;
        s.coins = left;
        s.ownedCars.push(id);
        s.selectedCar = id;
        track('car_buy', { carId: id, price });
        app.audio.uiPurchase();
        app.coinsChanged();
        app.save.saveNow();
        refresh(app, garage(app, 'cars'), false);
        return true;
      },
      more: [{
        text: app.adsOn ? '▶ TEST DRIVE (AD)' : 'TEST DRIVE',
        run: () => void (async () => {
          if (!app.adsOn || (await app.rewarded('test_drive'))) void app.drive(app.testDrivePlan(id));
        })(),
      }],
    });
  }
  secretRow(app, list, showInfo, bar);
  h('p', 'muted small', 'Win coins in races: every finish pays, medals and podium places pay more.', body);
  showInfo(s.selectedCar);
}

/** The reward for winning the whole Career on Hard: an outline until it is yours. */
function secretRow(app: App, list: HTMLElement, showInfo: (id: CarId) => void, bar: BuyBar): void {
  const s = app.save.data;
  const row = h('div', 'gd-row car-row', '', list);
  if (s.ownedCars.includes(SECRET_CAR)) {
    const on = s.selectedCar === SECRET_CAR;
    const b = button(row, `★ ${getCarDef(SECRET_CAR).name.toUpperCase()}${on ? '  ✓' : ''}`, () => {
      showInfo(SECRET_CAR);
      bar.clear();
      if (on) return;
      s.selectedCar = SECRET_CAR;
      app.save.save();
      refresh(app, garage(app, 'cars'), false);
    }, { alt: !on, cls: on ? 'card wide current secret' : 'card wide secret' });
    onWalk(b, () => showInfo(SECRET_CAR));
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
  onWalk(b, show);
  b.addEventListener('click', () => bar.clear());
  if ((globalThis as { groupDuskAllOpen?: boolean }).groupDuskAllOpen !== true) return;
  // The private test page: see it arrive and drive it, without getting it
  button(row, 'TEST: UNLOCK SCENE', () => void previewLegend(app, () => app.router.show(garage(app, 'cars'))), { alt: true, cls: 'small-btn' });
  button(row, 'TEST: DRIVE IT', () => void app.drive(app.testDrivePlan(SECRET_CAR)), { alt: true, cls: 'small-btn' });
}

function upgradesTab(app: App, body: HTMLElement, bar: BuyBar): void {
  const s = app.save.data;
  const id = s.selectedCar;
  const st = s.setups[id];
  if (!st) return;
  h('div', 'car-info', `${getCarDef(id).name.toUpperCase()} · ${rating(st)}`, body);
  const list = h('div', 'gd-col', '', body);
  const still = (): void => {}; // nothing of it shows on the car
  // Nitro: one bottle for every car
  const need = CONFIG.nitro.unlockRaces;
  const open = s.races >= need;
  const np = open ? nitroPrice(s.coins) : CONFIG.nitro.price;
  const nr = button(list, '', () => {}, { alt: true, disabled: s.nitro || !open, cls: `upg nitro-row${s.nitro ? ' got' : ''}` });
  h('span', 'lbl', 'NITRO', nr);
  h('span', 'small', s.nitro ? app.mobile ? 'ON ALL YOUR CARS' : 'ON ALL YOUR CARS · HOLD E / SHIFT' : open ? 'A HARD KICK OF SPEED' : `FINISH ${need} RACES TO UNLOCK (${s.races}/${need})`, nr);
  if (s.nitro) h('span', 'max', '✓ FITTED', nr);
  else priceTag(app, nr, np);
  if (open && !s.nitro) {
    bar.offer(nr, {
      key: 'nitro', kind: 'FOR ALL YOUR CARS', name: 'NITRO', price: np, look: still,
      buy: () => {
        if (!buyNitro(app)) return false;
        refresh(app, garage(app, 'upgrades'));
        return true;
      },
    });
  }
  for (const part of PART_IDS) {
    const lvl = clampLevel(st.upgrades[part]);
    const cost = nextUpgradeCost(part, lvl, id);
    const row = button(list, '', () => {}, { alt: true, disabled: cost === null, cls: 'upg' });
    h('span', 'lbl', PART_LABEL[part], row);
    const pips = h('span', 'pips', '', row);
    for (let i = 1; i <= CONFIG.upgrades.maxLevel; i++) h('i', i <= lvl ? 'on' : '', '', pips);
    row.setAttribute('aria-label', `${PART_LABEL[part]}, level ${lvl} of ${CONFIG.upgrades.maxLevel}${cost === null ? '' : `, next level ${cost} coins`}`);
    if (cost === null) {
      h('span', 'max', 'MAX', row);
      continue;
    }
    priceTag(app, row, cost);
    bar.offer(row, {
      key: part, kind: PART_LABEL[part], name: `LEVEL ${lvl} → ${lvl + 1}`, price: cost, look: still,
      buy: () => {
        const left = trySpend(s.coins, cost);
        if (left === null) return false;
        s.coins = left;
        st.upgrades[part] = lvl + 1;
        track('upgrade_buy', { carId: id, part, level: lvl + 1 });
        app.audio.uiPurchase();
        app.coinsChanged();
        app.save.saveNow();
        refresh(app, garage(app, 'upgrades'));
        return true;
      },
    });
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

/**
 * Button for a shop item inside the garage. Owned: fit it. For sale: shown on the car, and the bar in the corner
 * offers it; bought there, it is fitted. Rewards that must be earned stay locked. `place`: which of two equal lists.
 */
function itemButton(app: App, row: HTMLElement, bar: BuyBar, it: ShopItem, selected: boolean, apply: () => void, sw?: { hex: string; place: string; look: () => void }): HTMLButtonElement {
  const s = app.save.data;
  const owned = isOwned(s.shop, it.id);
  const price = priceToday(it, app.day);
  const forSale = !owned && it.priceCoins > 0;
  const text = sw ? (owned ? '' : '🔒') : owned || forSale ? it.name.toUpperCase() : `🔒 ${it.name.toUpperCase()}`;
  const b = button(row, text, () => owned && apply(), { alt: !selected, cls: sw ? 'swatch' : 'opt', disabled: !owned && !forSale, title: it.earnedBy ? `${it.name}: ${it.earnedBy}` : forSale ? `${it.name}: ${price} coins` : it.name });
  if (sw) {
    b.style.setProperty('--sw', sw.hex);
    b.setAttribute('aria-label', forSale ? `${it.name}, ${price} coins` : it.name);
  } else if (forSale) priceTag(app, b, price);
  if (forSale) {
    b.classList.add('sale');
    bar.offer(b, {
      key: `${sw?.place ?? ''}${it.id}`,
      kind: sw ? sw.place : it.category.toUpperCase(),
      name: it.name.toUpperCase(),
      price,
      ...(sw ? { color: sw.hex } : {}),
      look: sw?.look ?? ((): void => tryOn(app, it)),
      buy: () => {
        if (!buyItem(app, it)) return false;
        apply();
        return true;
      },
    });
  }
  if (selected) b.classList.add('sel');
  return b;
}

function buyItem(app: App, it: ShopItem): boolean {
  const s = app.save.data;
  const r = buyWithCoins(s.shop, s.coins, it.id, app.day);
  if (!r.ok) return false;
  s.coins = r.coins;
  track('shop_buy', { itemId: it.id, payMethod: 'coins' });
  app.audio.uiPurchase();
  app.coinsChanged();
  app.save.saveNow();
  return true;
}

/** Bolt-on parts for the selected car: one choice per slot. */
function bodyTab(app: App, body: HTMLElement, bar: BuyBar): void {
  const s = app.save.data;
  const id = s.selectedCar;
  h('div', 'car-info', `${getCarDef(id).name.toUpperCase()} · looks only. Parts you own fit every car.`, body);
  const cur = app.setupFor(id).look;
  const fit = (slot: KitSlot, opt: string | null): void => {
    const look = app.setupFor(id).look;
    const kit = { ...look.kit };
    if (opt === null) delete kit[slot];
    else kit[slot] = opt;
    setLook(app, id, { ...look, kit });
    unpick();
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
      itemButton(app, row, bar, it, now === opt, () => fit(slot, opt));
    }
  }
}

function swatches(parent: HTMLElement, label: string, items: ReadonlyArray<{ hex: string; name: string; item?: ShopItem }>, current: string, pick: (hex: string) => void, app: App, sale?: { bar: BuyBar; look: (hex: string) => void }): void {
  h('h3', '', label, parent);
  const row = h('div', 'gd-row wrap swatches', '', parent);
  for (const it of items) {
    const on = it.hex.toLowerCase() === current.toLowerCase();
    if (it.item && sale) {
      itemButton(app, row, sale.bar, it.item, on, () => pick(it.hex), { hex: it.hex, place: label, look: () => sale.look(it.hex) });
      continue;
    }
    const b = button(row, '', () => pick(it.hex), { alt: true, cls: 'swatch', title: it.name });
    b.style.setProperty('--sw', it.hex);
    b.setAttribute('aria-label', it.name);
    if (on) b.classList.add('sel');
  }
}

function paintTab(app: App, body: HTMLElement, bar: BuyBar): void {
  const s = app.save.data;
  const id = s.selectedCar;
  const look = app.setupFor(id).look;
  const redraw = (): void => {
    unpick();
    refresh(app, garage(app, 'paint'));
  };
  const set = (patch: Partial<CarLook>): void => {
    setLook(app, id, { ...app.setupFor(id).look, ...patch });
    redraw();
  };
  const paints = CATALOGUE.filter((i) => i.category === 'paint').map((i) => ({ hex: i.value, name: i.name, item: i }));
  const wear = (patch: Partial<CarLook>): void => app.showGarageView(id, { ...app.setupFor(id), look: { ...app.setupFor(id).look, ...patch } }, newPreview);
  swatches(body, 'PRIMARY COLOUR', paints, look.primary, (hex) => set({ primary: hex }), app, { bar, look: (hex) => wear({ primary: hex }) });
  swatches(body, 'SECONDARY COLOUR', paints, look.secondary, (hex) => set({ secondary: hex }), app, { bar, look: (hex) => wear({ secondary: hex }) });
  const pick = (cat: ShopCategory, label: string, current: string | null, apply: (v: string | null) => void, allowNone = false): void => {
    h('h3', '', label, body);
    const row = h('div', 'gd-row wrap', '', body);
    if (allowNone) {
      const b = button(row, 'NONE', () => apply(null), { alt: current !== null, cls: 'opt' });
      if (current === null) b.classList.add('sel');
    }
    // Career designs that are still to be won would only fill the page: the shop's EARNED tab has them
    for (const it of CATALOGUE.filter((i) => i.category === cat && (!i.pool || isOwned(s.shop, i.id)))) {
      itemButton(app, row, bar, it, it.value === current, () => apply(it.value));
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
    itemButton(app, dec, bar, it, on, () => {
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
    bar.clear();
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

/** One thing in the shop: pressing it shows it on the car and hands it to the bar in the corner. */
function itemTile(app: App, parent: HTMLElement, bar: BuyBar, it: ShopItem, redraw: () => void, freeOffer: boolean): void {
  const s = app.save.data;
  const day = app.day;
  const owned = isOwned(s.shop, it.id);
  const price = priceToday(it, day);
  const tile = button(parent, '', () => {}, { alt: true, cls: `item${owned ? ' got' : ''}` });
  if (it.category === 'paint') tile.style.setProperty('--sw', it.value);
  h('span', 'cat', it.category.toUpperCase(), tile);
  h('b', '', it.name.toUpperCase(), tile);
  const foot = h('span', 'foot', '', tile);
  if (owned) h('span', 'owned', '✓ OWNED', foot);
  else if (it.earnedBy) h('span', 'lock', `🔒 ${it.earnedBy}`, foot);
  else {
    priceTag(app, foot, price, it.priceCoins);
    if (isFeatured(it.id, day)) h('span', 'sale', `−${Math.round(CONFIG.shop.featuredDiscount * 100)}%`, foot);
  }
  const look = (): void => tryOn(app, it);
  onWalk(tile, look);
  const o = { key: it.id, kind: it.category.toUpperCase(), name: it.name.toUpperCase(), look, ...(it.category === 'paint' ? { color: it.value } : {}) };
  if (owned) {
    const now = app.setupFor(s.selectedCar).look;
    const then = lookWith(now, it);
    const on = JSON.stringify(now) === JSON.stringify(then);
    bar.offer(tile, { ...o, price: null, line: `For your ${app.carName(s.selectedCar)}`, own: on ? { text: '✓ ON YOUR CAR' } : { text: 'PUT IT ON', run: () => {
      setLook(app, s.selectedCar, then);
      redraw();
    } } });
    return;
  }
  if (it.earnedBy) {
    bar.offer(tile, { ...o, price: null, line: it.earnedBy, own: { text: '🔒 NOT FOR SALE' } });
    return;
  }
  // No dead ad buttons (ad blocker / ads disabled): coins only
  const byAd = (): void => {
    track('shop_buy', { itemId: it.id, payMethod: 'ads' });
    app.audio.uiPurchase();
  };
  const ads = app.adsOn ? [{
    text: `▶ WATCH AD ${s.shop.adProgress[it.id] ?? 0}/${adsToday(it, day)}`,
    run: () => void (async () => {
      if (!(await app.rewarded('shop_unlock'))) return;
      if (addAdProgress(s.shop, it.id, day)) byAd();
      app.save.saveNow();
      redraw();
    })(),
  }] : [];
  const free = app.adsOn && freeOffer && canClaimFree(s.shop, day) ? [{
    text: '▶ FREE TODAY (AD)',
    run: () => void (async () => {
      if (!(await app.rewarded('free_featured')) || !claimFree(s.shop, it.id, day)) return;
      byAd();
      app.save.saveNow();
      redraw();
    })(),
  }] : [];
  bar.offer(tile, { ...o, price, more: [...ads, ...free], buy: () => {
    if (!buyItem(app, it)) return false;
    redraw();
    return true;
  } });
}

export function shop(app: App, tab: ShopTab): Screen {
  let bar: BuyBar | null = null;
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
      const b = new BuyBar(app, root, this.id, tab === 'earned' ? 'These are won, not sold. Pick one to see it on your car.' : 'Pick something to see it on your car. This button buys it.');
      bar = b;
      if (tab === 'featured') {
        h('p', 'muted small', `New picks every day (UTC). ${Math.round(CONFIG.shop.featuredDiscount * 100)}% off, and one can be yours free once a day.`, body);
        for (const it of featuredItems(app.day)) itemTile(app, body, b, it, redraw, true);
      } else if (tab === 'catalogue') {
        for (const it of CATALOGUE) {
          if (it.priceCoins === 0 || it.earnedBy) continue;
          itemTile(app, body, b, it, redraw, false);
        }
      } else {
        h('p', 'muted small', 'Won, never sold: Career lands and Hard wins, duels, the Challenge ladder.', body);
        for (const it of CATALOGUE) if (it.earnedBy && (!it.pool || (BIOMES as readonly string[]).includes(it.pool))) itemTile(app, body, b, it, redraw, false);
      }
      h('div', 'spin-hint', app.mobile ? 'DRAG TO TURN · PINCH TO ZOOM' : 'DRAG TO TURN · SCROLL TO ZOOM', root);
      app.showGarageView(s.selectedCar, app.setupFor(s.selectedCar), newPreview);
      b.ready();
      body.querySelector<HTMLElement>('button:not([disabled])')?.setAttribute('data-autofocus', '');
    },
    exit() {
      bar?.close();
      app.banners.release();
    },
    back() {
      app.hideGarageView();
      app.showMain();
    },
  };
}
