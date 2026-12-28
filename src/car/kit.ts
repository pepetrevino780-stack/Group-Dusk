// Body kit: bolt-on parts per slot (pure data). Looks only: never performance or colliders.
// "stock" keeps what the car came with; "none" takes it off.
import type { CarId, CarKit, KitSlot } from '../types';
import { SIL, type Silhouette, type Trait } from './layout';

export const KIT_SLOTS: ReadonlyArray<{ id: KitSlot; label: string }> = [
  { id: 'flares', label: 'FENDER FLARES' },
  { id: 'front', label: 'FRONT BUMPER' },
  { id: 'skirts', label: 'SIDE SKIRTS' },
  { id: 'rear', label: 'REAR END' },
  { id: 'wing', label: 'WING' },
  { id: 'hood', label: 'HOOD' },
  { id: 'lights', label: 'LIGHTS' },
  { id: 'roof', label: 'ROOF' },
];

/** Every part: slot, option, name, price (0 = free). "stock" is always there. */
export const KIT_PARTS: ReadonlyArray<{ slot: KitSlot; opt: string; name: string; price: number }> = [
  { slot: 'flares', opt: 'round', name: 'Fat rolled arches', price: 150 },
  { slot: 'flares', opt: 'box', name: 'Box blisters', price: 250 },
  { slot: 'flares', opt: 'wide', name: 'Bolt-on wide', price: 450 },
  { slot: 'front', opt: 'none', name: 'Clean', price: 0 },
  { slot: 'front', opt: 'splitter', name: 'Splitter', price: 200 },
  { slot: 'front', opt: 'aero', name: 'Aero lip', price: 400 },
  { slot: 'front', opt: 'bullbar', name: 'Bull bar', price: 300 },
  { slot: 'skirts', opt: 'colour', name: 'Painted skirts', price: 200 },
  { slot: 'skirts', opt: 'blade', name: 'Side blades', price: 350 },
  { slot: 'rear', opt: 'diffuser', name: 'Diffuser', price: 350 },
  { slot: 'rear', opt: 'flaps', name: 'Rally mud flaps', price: 150 },
  { slot: 'wing', opt: 'none', name: 'No wing', price: 0 },
  { slot: 'wing', opt: 'lip', name: 'Lip spoiler', price: 150 },
  { slot: 'wing', opt: 'big', name: 'Rally wing', price: 400 },
  { slot: 'wing', opt: 'double', name: 'Double wing', price: 700 },
  { slot: 'hood', opt: 'none', name: 'Smooth', price: 0 },
  { slot: 'hood', opt: 'scoop', name: 'Air scoop', price: 200 },
  { slot: 'hood', opt: 'ducts', name: 'Twin ducts', price: 350 },
  { slot: 'lights', opt: 'none', name: 'No extra lights', price: 0 },
  { slot: 'lights', opt: 'pod2', name: 'Two spots', price: 150 },
  { slot: 'lights', opt: 'pod4', name: 'Four spots', price: 300 },
  { slot: 'lights', opt: 'bar', name: 'Roof light bar', price: 450 },
  { slot: 'roof', opt: 'none', name: 'Bare roof', price: 0 },
  { slot: 'roof', opt: 'rack', name: 'Roof rack', price: 250 },
  { slot: 'roof', opt: 'spare', name: 'Rack + spare wheel', price: 400 },
  { slot: 'roof', opt: 'scoop', name: 'Roof scoop', price: 300 },
];

export function kitOption(kit: CarKit | undefined, slot: KitSlot): string {
  return kit?.[slot] ?? 'stock';
}

/** Keep only slots and options that exist (saves, ghosts from other versions). */
export function cleanKit(x: unknown): CarKit {
  const out: CarKit = {};
  if (typeof x !== 'object' || x === null) return out;
  for (const { id } of KIT_SLOTS) {
    const v = (x as Record<string, unknown>)[id];
    if (typeof v === 'string' && KIT_PARTS.some((p) => p.slot === id && p.opt === v)) out[id] = v;
  }
  return out;
}

/** Would this part look the same as what the car came with? (Not offered then.) */
export function sameAsStock(carId: CarId, slot: KitSlot, opt: string): boolean {
  const norm = (s: Silhouette): string => JSON.stringify({ ...s, traits: [...s.traits].sort() });
  return norm(kitSilhouette(carId, { [slot]: opt })) === norm(SIL[carId]);
}

export const kitKey = (kit: CarKit | undefined): string => KIT_SLOTS.map((s) => kitOption(kit, s.id)).join(',');

/** The car's silhouette wearing the kit. */
export function kitSilhouette(carId: CarId, kit: CarKit | undefined): Silhouette {
  const base = SIL[carId];
  if (!kit) return base;
  const traits = new Set<Trait>(base.traits);
  const swap = (all: readonly Trait[], on: readonly Trait[]): void => {
    for (const t of all) traits.delete(t);
    for (const t of on) traits.add(t);
  };
  const s: Silhouette = { ...base };
  const o = (slot: KitSlot): string => kitOption(kit, slot);
  if (o('flares') !== 'stock') s.flares = ({ round: 'rolled', box: 'blister', wide: 'wide' } as const)[o('flares') as 'wide'];
  if (o('front') !== 'stock') swap(['splitter', 'bullbar', 'aero'], o('front') === 'none' ? [] : [o('front') as Trait]);
  if (o('skirts') !== 'stock') traits.add(o('skirts') === 'blade' ? 'skirtBlade' : 'skirtColour');
  if (o('rear') !== 'stock') traits.add(o('rear') === 'diffuser' ? 'diffuser' : 'flaps');
  if (o('wing') !== 'stock') delete s.ownWing;
  if (o('wing') !== 'stock') s.wing = ({ none: 0, lip: 1, big: 2, double: 3 } as const)[o('wing') as 'none'];
  if (o('hood') !== 'stock') {
    s.scoop = o('hood') === 'scoop';
    traits.delete('ducts');
    traits.delete('gills');
    if (o('hood') === 'ducts') traits.add('ducts');
  }
  if (o('lights') !== 'stock') {
    s.lightPod = o('lights') === 'pod2' ? 2 : o('lights') === 'pod4' ? 4 : 0;
    traits.delete('lightBar');
    traits.delete('roofPod');
    delete s.pod;
    if (o('lights') === 'bar') traits.add('lightBar');
  }
  if (o('roof') !== 'stock') {
    // A pickup's spare lives in the bed and stays there.
    const spare = base.traits.includes('bed') && base.traits.includes('spare');
    swap(['rack', 'spare', 'roofScoop', 'snorkel'], o('roof') === 'rack' ? ['rack'] : o('roof') === 'spare' ? ['rack', 'spare'] : o('roof') === 'scoop' ? ['roofScoop'] : []);
    if (spare) traits.add('spare');
  }
  s.traits = [...traits];
  return s;
}
