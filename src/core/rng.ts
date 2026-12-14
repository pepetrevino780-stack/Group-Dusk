// Seeded RNG and string hash (CLAUDE.md section 10). Pure: no Three.js / DOM imports.
// Never use Math.random() in stage generation, AI or ghosts — use these.

export function mulberry32(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Mix two uint32 values into a new uint32 (used to derive sub-seeds). */
export function hashCombine(a: number, b: number): number {
  let h = (a ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (b >>> 0), 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/** Small convenience wrapper around mulberry32. */
export class Rng {
  private readonly next: () => number;
  constructor(seed: number) {
    this.next = mulberry32(seed >>> 0);
  }
  /** [0, 1) */
  float(): number {
    return this.next();
  }
  /** [min, max) */
  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }
  /** Integer in [min, max] inclusive. */
  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }
  /** -1..1 */
  signed(): number {
    return this.next() * 2 - 1;
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
  pick<T>(arr: readonly T[]): T {
    const v = arr[Math.floor(this.next() * arr.length)];
    if (v === undefined) throw new Error('Rng.pick on empty array');
    return v;
  }
  /** Deterministic Fisher-Yates shuffle (returns a new array). */
  shuffle<T>(arr: readonly T[]): T[] {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      const a = out[i] as T;
      out[i] = out[j] as T;
      out[j] = a;
    }
    return out;
  }
}

/** UTC date helpers for daily content (CLAUDE.md section 10). */
export function utcDateString(d: Date = new Date()): string {
  return d.toISOString().slice(0, 10);
}
export function utcDayIndex(dateStr: string): number {
  return Math.floor(Date.parse(dateStr + 'T00:00:00Z') / 86_400_000);
}

/** FNV-style hash over the raw bytes of typed arrays (determinism tests: "same seed -> same stage"). */
export function hashArrays(...arrays: Array<Float32Array | Uint32Array | Uint16Array>): number {
  let h = 2166136261 >>> 0;
  for (const a of arrays) {
    const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    for (let i = 0; i < u.length; i++) {
      h ^= u[i] ?? 0;
      h = Math.imul(h, 16777619);
    }
  }
  return h >>> 0;
}
