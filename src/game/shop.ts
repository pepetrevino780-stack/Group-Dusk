// Shop catalogue + purchase rules (CLAUDE.md section 13.9). Pure: no Three.js / DOM.
// Everything sold here is cosmetic: it only ever changes CarLook, never performance.
import { KIT_PARTS } from '../car/kit';
import { LIVERY_ART, type LiveryPool } from '../car/liveries';
import { CONFIG } from '../config';
import { Rng, hashString } from '../core/rng';
import type { CarLook, KitSlot } from '../types';
import { trySpend } from './economy';

const S = CONFIG.shop;

export type ShopCategory = 'paint' | 'finish' | 'rim' | 'decal' | 'livery' | 'body';

export interface ShopItem {
  id: string;
  name: string;
  category: ShopCategory;
  /** 0 = free, owned by everyone. */
  priceCoins: number;
  /** Rewarded ads that unlock it instead of coins (1 <= 400, 2 <= 800, 3 <= 1500). */
  adsRequired: number;
  /** paint: '#rrggbb'; finish: CarLook finish; rim/decal/livery: the look id; body: 'slot:option'. */
  value: string;
  /** Earned items cannot be bought: they are rewards (shown in the "Earned" tab). */
  earnedBy?: string;
  /** Career design: its land, and the paint and second colour it comes with. */
  pool?: LiveryPool;
  colors?: readonly [string, string];
}

/** Rewarded ads needed for a coin price. */
export function adsRequiredFor(price: number): number {
  for (const t of S.adTiers) if (price <= t.upTo) return t.ads;
  return S.maxAds;
}

function item(id: string, name: string, category: ShopCategory, priceCoins: number, value: string, earnedBy?: string): ShopItem {
  const it: ShopItem = { id, name, category, priceCoins, adsRequired: priceCoins > 0 ? adsRequiredFor(priceCoins) : 0, value };
  if (earnedBy) it.earnedBy = earnedBy;
  return it;
}

/** Free paint palette (dusk poster colours). */
export const FREE_PAINTS: ReadonlyArray<{ id: string; name: string; hex: string }> = [
  { id: 'paint-cream', name: 'Cream', hex: '#f2e6c9' },
  { id: 'paint-coral', name: 'Coral', hex: '#e8604c' },
  { id: 'paint-amber', name: 'Amber', hex: '#ffb04a' },
  { id: 'paint-plum', name: 'Plum', hex: '#2b1055' },
  { id: 'paint-crimson', name: 'Crimson', hex: '#c8344a' },
  { id: 'paint-navy', name: 'Navy', hex: '#1f3a6b' },
  { id: 'paint-sand', name: 'Sand', hex: '#ffd27a' },
  { id: 'paint-white', name: 'Chalk', hex: '#f7f3ea' },
  { id: 'paint-teal', name: 'Teal', hex: '#3aa7a3' },
  { id: 'paint-ink', name: 'Ink', hex: '#2a2438' },
  { id: 'paint-rose', name: 'Rose', hex: '#ff6f91' },
  { id: 'paint-forest', name: 'Pine', hex: '#2c5a3f' },
];

export const CATALOGUE: readonly ShopItem[] = [
  ...FREE_PAINTS.map((p) => item(p.id, p.name, 'paint', 0, p.hex)),
  item('paint-neon-pink', 'Neon Pink', 'paint', 250, '#ff2d95'),
  item('paint-laser-cyan', 'Laser Cyan', 'paint', 250, '#2de2e6'),
  item('paint-sunburst', 'Sunburst', 'paint', 300, '#ff9e00'),
  item('paint-ultra', 'Ultraviolet', 'paint', 300, '#7a2cff'),
  item('paint-mint', 'Mint Wave', 'paint', 350, '#7cf2b4'),
  item('paint-gold', 'Trophy Gold', 'paint', 0, '#d4a937', 'Win Challenge tier 3'),
  item('finish-gloss', 'Gloss', 'finish', 0, 'gloss'),
  item('finish-matte', 'Matte', 'finish', 300, 'matte'),
  item('finish-metallic', 'Metallic', 'finish', 500, 'metallic'),
  item('finish-pearl', 'Pearl', 'finish', 800, 'pearl'),
  item('finish-chrome', 'Chrome', 'finish', 1500, 'chrome'),
  item('rim-classic', 'Classic 6', 'rim', 0, 'rim-classic'),
  item('rim-star', 'Star 5', 'rim', 350, 'rim-star'),
  item('rim-dish', 'Dish', 'rim', 450, 'rim-dish'),
  item('rim-twin', 'Twin 8', 'rim', 600, 'rim-twin'),
  item('rim-mesh', 'Mesh 10', 'rim', 700, 'rim-mesh'),
  item('rim-fan', 'Turbofan', 'rim', 0, 'rim-fan', 'Win Challenge tier 1'),
  item('rim-tri', 'Tri Blade', 'rim', 400, 'rim-tri'),
  item('rim-wire', 'Wire 20', 'rim', 550, 'rim-wire'),
  item('decal-star', 'Star', 'decal', 200, 'decal-star'),
  item('decal-bolt', 'Bolt', 'decal', 250, 'decal-bolt'),
  item('decal-sun', 'Dusk Sun', 'decal', 300, 'decal-sun'),
  item('decal-chevron', 'Chevrons', 'decal', 300, 'decal-chevron'),
  item('decal-checker', 'Checker', 'decal', 350, 'decal-checker'),
  item('decal-palm', 'Palm', 'decal', 400, 'decal-palm'),
  item('decal-wings', 'Wings', 'decal', 600, 'decal-wings'),
  item('decal-crown', 'Crown', 'decal', 0, 'decal-crown', 'Win Challenge tier 5'),
  item('livery-plain', 'Plain Paint', 'livery', 0, 'livery-plain'),
  item('livery-stripes', 'Twin Stripes', 'livery', 800, 'livery-stripes'),
  item('livery-band', 'Side Band', 'livery', 600, 'livery-band'),
  item('livery-split', 'Split Tone', 'livery', 1000, 'livery-split'),
  item('livery-hoops', 'Hoops', 'livery', 1200, 'livery-hoops'),
  item('livery-sunset', 'Sunset Fade', 'livery', 1500, 'livery-sunset'),
  item('livery-roxy', 'Bulldozer', 'livery', 0, 'livery-roxy', 'Win a duel against Roxy'),
  item('livery-silas', 'The Clock', 'livery', 0, 'livery-silas', 'Win a duel against Silas'),
  item('livery-wren', 'Fox Tail', 'livery', 0, 'livery-wren', 'Win a duel against Wren'),
  item('livery-juno', 'Slingshot', 'livery', 0, 'livery-juno', 'Win a duel against Juno'),
  item('livery-greta', 'The Legend', 'livery', 0, 'livery-greta', 'Win a duel against Greta'),
  item('livery-dusk', 'Group Dusk', 'livery', 0, 'livery-dusk', 'Win Challenge tier 4'),
  item('decal-laurel', 'Laurels', 'decal', 0, 'decal-laurel', 'Win 3 Career races on Hard'),
  item('rim-turbine', 'Turbine', 'rim', 0, 'rim-turbine', 'Win 9 Career races on Hard'),
  item('finish-flip', 'Colour Shift', 'finish', 0, 'flip', 'Win 15 Career races on Hard'),
  item('rim-legend', 'Legend', 'rim', 0, 'rim-legend', 'Win the whole Career on Hard'),
  ...LIVERY_ART.map((l): ShopItem => ({ ...item(l.id, l.name, 'livery', 0, l.id, `Finish every ${l.pool} race`), pool: l.pool, colors: [l.base, l.second] })),
  ...KIT_PARTS.map((p) => item(`body-${p.slot}-${p.opt}`, p.name, 'body', p.price, `${p.slot}:${p.opt}`)),
];

const BY_ID = new Map(CATALOGUE.map((i) => [i.id, i]));

export function shopItem(id: string): ShopItem | undefined {
  return BY_ID.get(id);
}

/** Look value -> item (to check ownership of a CarLook field). */
export function itemFor(category: ShopCategory, value: string): ShopItem | undefined {
  return CATALOGUE.find((i) => i.category === category && i.value === value);
}

export interface ShopState {
  owned: string[];
  adProgress: Record<string, number>;
  lastFreeDay: string;
}

export function isOwned(shop: ShopState, id: string): boolean {
  const it = BY_ID.get(id);
  if (!it) return false;
  return (it.priceCoins === 0 && !it.earnedBy) || shop.owned.includes(id);
}

/** 4 featured items for a UTC day ('YYYY-MM-DD'), seeded by the date: same for everyone. */
export function featuredItems(day: string): ShopItem[] {
  const pool = CATALOGUE.filter((i) => i.priceCoins > 0 && !i.earnedBy);
  return new Rng(hashString('shop-' + day)).shuffle(pool).slice(0, S.featuredCount);
}

export function isFeatured(id: string, day: string): boolean {
  return featuredItems(day).some((i) => i.id === id);
}

/** Price today: featured items are 20% off. */
export function priceToday(it: ShopItem, day: string): number {
  return isFeatured(it.id, day) ? Math.round(it.priceCoins * (1 - S.featuredDiscount)) : it.priceCoins;
}

export function adsToday(it: ShopItem, day: string): number {
  return it.priceCoins > 0 ? adsRequiredFor(priceToday(it, day)) : 0;
}

export type BuyResult = { ok: true; coins: number } | { ok: false; reason: 'owned' | 'unknown' | 'earned' | 'coins' };

/** Buy with coins. Mutates `shop` only on success; returns the new coin balance. */
export function buyWithCoins(shop: ShopState, coins: number, id: string, day: string): BuyResult {
  const it = BY_ID.get(id);
  if (!it) return { ok: false, reason: 'unknown' };
  if (isOwned(shop, id)) return { ok: false, reason: 'owned' };
  if (it.earnedBy) return { ok: false, reason: 'earned' };
  const left = trySpend(coins, priceToday(it, day));
  if (left === null) return { ok: false, reason: 'coins' };
  shop.owned.push(id);
  delete shop.adProgress[id];
  return { ok: true, coins: left };
}

/** One fully watched rewarded ad toward an item. True when the item is now owned. */
export function addAdProgress(shop: ShopState, id: string, day: string): boolean {
  const it = BY_ID.get(id);
  if (!it || it.earnedBy || isOwned(shop, id)) return false;
  const n = (shop.adProgress[id] ?? 0) + 1;
  if (n >= adsToday(it, day)) {
    shop.owned.push(id);
    delete shop.adProgress[id];
    return true;
  }
  shop.adProgress[id] = n;
  return false;
}

/** Free featured item (one rewarded ad, once per UTC day). */
export function canClaimFree(shop: ShopState, day: string): boolean {
  return shop.lastFreeDay !== day;
}

export function claimFree(shop: ShopState, id: string, day: string): boolean {
  if (!canClaimFree(shop, day) || !isFeatured(id, day) || isOwned(shop, id)) return false;
  shop.owned.push(id);
  delete shop.adProgress[id];
  shop.lastFreeDay = day;
  return true;
}

/** Grant an earned reward (Challenge tiers). */
export function grantEarned(shop: ShopState, id: string): boolean {
  const it = BY_ID.get(id);
  if (!it || shop.owned.includes(id)) return false;
  shop.owned.push(id);
  return true;
}

/** The same car wearing `it` (a preview: ownership is not checked). */
export function lookWith(from: CarLook, it: ShopItem): CarLook {
  const look = { ...from };
  switch (it.category) {
    case 'paint':
      look.primary = it.value;
      break;
    case 'finish':
      look.finish = it.value as CarLook['finish'];
      break;
    case 'rim':
      look.rimId = it.value;
      break;
    case 'decal':
      look.decalIds = [it.value];
      break;
    case 'livery':
      look.liveryId = it.value;
      if (it.colors) [look.primary, look.secondary] = it.colors;
      break;
    case 'body': {
      const [slot, opt] = it.value.split(':');
      look.kit = { ...look.kit, [slot as KitSlot]: opt ?? 'stock' };
      break;
    }
  }
  return look;
}

/** A look that only uses owned items (unowned fields fall back to the free defaults). */
export function sanitizeLook(look: CarLook, shop: ShopState, fallback: CarLook): CarLook {
  const ownedValue = (cat: ShopCategory, v: string): boolean => {
    const it = itemFor(cat, v);
    return it !== undefined && isOwned(shop, it.id);
  };
  const paint = (hex: string, def: string): string => {
    const it = itemFor('paint', hex);
    return it === undefined || isOwned(shop, it.id) ? hex : def; // custom (non-catalogue) hex: allowed
  };
  return {
    ...look,
    primary: paint(look.primary, fallback.primary),
    secondary: paint(look.secondary, fallback.secondary),
    finish: ownedValue('finish', look.finish) ? look.finish : 'gloss',
    rimId: ownedValue('rim', look.rimId) ? look.rimId : 'rim-classic',
    decalIds: look.decalIds.filter((d) => ownedValue('decal', d)),
    liveryId: look.liveryId !== null && ownedValue('livery', look.liveryId) ? look.liveryId : null,
  };
}
