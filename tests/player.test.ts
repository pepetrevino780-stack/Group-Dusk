// The player's driver: names, saves from before there was one, and every look in 3D and on paper.
import { describe, expect, it } from 'vitest';
import { defaultSave, parseSave, serializeSave } from '../src/core/save';
import { Figure } from '../src/people/figure';
import { BUILDS, CUTS, EXTRAS, HAIRS, HEADS, NAMES, NAME_MAX, SKINS, SUITS, cleanDriver, cleanName, driverName, newDriver, playerLook, randomDriver, randomName, type Driver } from '../src/people/player';
import { driverPortrait } from '../src/people/portraits';
import { lookOf } from '../src/podium/cast';

const car = { primary: '#f4ead2', secondary: '#e8604c', number: 7 };
const seeded = (s: number): (() => number) => () => (s = (s * 16807) % 2147483647) / 2147483647;

describe('names', () => {
  it('keeps letters of every alphabet, digits and a few signs', () => {
    expect(cleanName('Pepe')).toBe('Pepe');
    expect(cleanName('  José   Luis ')).toBe('José Luis');
    expect(cleanName("O'Neil-7_x.")).toBe("O'Neil-7_x.");
    expect(cleanName('Жук 東京')).toBe('Жук 東京');
    expect(cleanName('<b>🔥Max</b>')).toBe('bMaxb');
    expect(cleanName('🔥')).toBe('');
    expect(cleanName(12)).toBe('');
  });
  it('is never longer than the box, and lets you type a space', () => {
    expect([...cleanName('abcdefghijklmnopqrstuvwxyz')]).toHaveLength(NAME_MAX);
    expect(cleanName('Ana ', true)).toBe('Ana ');
    expect(cleanName('Ana ')).toBe('Ana');
    expect(cleanName('abcdefghijk lm')).toBe('abcdefghijk');
  });
  it('says YOU without a name', () => {
    expect(driverName(newDriver())).toBe('YOU');
    expect(driverName({ ...newDriver(), name: 'Pepe' })).toBe('PEPE');
  });
  it('finds another random name each time, all of them fit', () => {
    const r = seeded(5);
    let now = '';
    for (let i = 0; i < 200; i++) {
      const next = randomName(now, r);
      expect(next).not.toBe(now);
      now = next;
    }
    for (const n of NAMES) expect(cleanName(n)).toBe(n);
  });
});

describe('the save', () => {
  it('gives saves from before the driver page the driver they always had', () => {
    const old = JSON.parse(serializeSave(defaultSave())) as Record<string, unknown>;
    delete old['driver'];
    old['coins'] = 4321;
    old['bestMs'] = { 'forest-01': 61_000 };
    const s = parseSave(JSON.stringify(old));
    expect(s.driver).toEqual(newDriver());
    expect(s.coins).toBe(4321);
    expect(s.bestMs['forest-01']).toBe(61_000);
  });
  it('keeps what was chosen', () => {
    const s = defaultSave();
    s.driver = { name: 'Pepe', head: 'curls', extra: 'shades', build: 'strong', cut: 'split', skin: 3, hair: 6, eyes: 2, main: 4, second: 10 };
    expect(parseSave(serializeSave(s)).driver).toEqual(s.driver);
  });
  it('survives rubbish', () => {
    for (const x of [null, 5, 'x', [], { name: {}, head: 'roxy', extra: 1, skin: 99, hair: -4, eyes: 1.5, main: 'red', second: -7, cut: 'vest' }]) expect(cleanDriver(x)).toEqual(newDriver());
  });
});

describe('looks', () => {
  it('starts as the driver from before: helmet, colours of the car', () => {
    const l = lookOf({ name: 'YOU', you: true, carId: 'comet', ...car, timeMs: 0, u: 0 });
    expect(l).toMatchObject({ head: 'helmet', skin: 0xf2cba8, number: 7, suit: { cut: 'arrow', main: 0xf4ead2, second: 0xe8604c } });
    expect(l.extra).toBeUndefined();
  });
  it('wears chosen colours whatever the car looks like, and no extras under a helmet', () => {
    const d: Driver = { ...newDriver(), main: 0, second: 3, extra: 'shades' };
    expect(playerLook(d, car).suit).toMatchObject({ main: SUITS[0], second: SUITS[3] });
    expect(playerLook(d, car).extra).toBeUndefined();
    expect(playerLook({ ...d, head: 'cap' }, car).extra).toBe('shades');
    const same = playerLook({ ...d, second: 0 }, car).suit;
    expect(same.second).not.toBe(same.main);
  });
  it('builds every head with every extra, sound and light enough', () => {
    for (const head of HEADS) for (const extra of EXTRAS) {
      const f = new Figure(playerLook({ ...newDriver(), head, extra }, car));
      const p = f.mesh.geometry.getAttribute('position');
      let sum = 0;
      for (let i = 0; i < p.count * 3; i++) sum += p.array[i] ?? NaN;
      expect(Number.isFinite(sum), `${head} ${extra}`).toBe(true);
      expect(f.triangles, `${head} ${extra}`).toBeLessThan(6500);
      f.dispose();
    }
    for (const build of BUILDS) for (const cut of CUTS) new Figure(playerLook({ ...newDriver(), build, cut }, car)).dispose();
  });
  it('draws a clean portrait of each, no two heads alike', () => {
    const seen = new Set<string>();
    for (const head of HEADS) for (const extra of EXTRAS) {
      const svg = driverPortrait(playerLook({ ...newDriver(), head, extra }, car));
      expect(svg).not.toMatch(/NaN|undefined|null/);
      seen.add(svg);
    }
    expect(seen.size).toBe((HEADS.length - 1) * EXTRAS.length + 1);
  });
  it('surprises with somebody else and keeps the name', () => {
    const r = seeded(9);
    let d: Driver = { ...newDriver(), name: 'Pepe' };
    const heads = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const next = randomDriver(d, r);
      expect(next.name).toBe('Pepe');
      expect(next.head).not.toBe(d.head);
      expect(cleanDriver(next)).toEqual(next);
      if (next.main >= 0) expect(next.second).not.toBe(next.main);
      heads.add(next.head);
      d = next;
    }
    expect(heads.size).toBe(HEADS.length - 1);
    expect(SKINS.length).toBeGreaterThan(5);
    expect(HAIRS.length).toBeGreaterThan(8);
  });
});
