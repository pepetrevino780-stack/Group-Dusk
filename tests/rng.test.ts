import { describe, expect, it } from 'vitest';
import { hashString, mulberry32, Rng, utcDayIndex } from '../src/core/rng';

describe('rng', () => {
  it('mulberry32 is deterministic and in [0,1)', () => {
    const a = mulberry32(1234);
    const b = mulberry32(1234);
    for (let i = 0; i < 1000; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it('different seeds diverge', () => {
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });

  it('hashString is FNV-1a 32-bit', () => {
    expect(hashString('')).toBe(2166136261);
    expect(hashString('a')).toBe(0xe40c292c);
    expect(hashString('daily-2026-12-13')).toBe(hashString('daily-2026-12-13'));
  });

  it('Rng helpers stay in range', () => {
    const r = new Rng(99);
    for (let i = 0; i < 500; i++) {
      const n = r.int(3, 7);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(7);
    }
    expect(r.shuffle([1, 2, 3, 4]).sort()).toEqual([1, 2, 3, 4]);
  });

  it('utcDayIndex counts days', () => {
    expect(utcDayIndex('1970-01-02')).toBe(1);
    expect(utcDayIndex('2026-12-14') - utcDayIndex('2026-12-13')).toBe(1);
  });
});
