// Medal times and results (CLAUDE.md section 13.4). Pure: no Three.js / DOM imports.
import { CONFIG } from '../config';
import type { Medal, StageDef } from '../types';

const M = CONFIG.medals;

export type MedalTimes = StageDef['medalTimesMs'];

/** Default medal times from the author time: gold x1.05, silver x1.15, bronze x1.30 (wider on the
 *  technical stages, CONFIG.medals.course). */
export function medalTimesFromAuthor(authorMs: number, guaranteedBronze = false, technical = false): MedalTimes {
  const m = technical ? M.course : M;
  const r = (x: number): number => Math.round(x);
  return {
    author: r(authorMs),
    gold: r(authorMs * m.goldMul),
    silver: r(authorMs * m.silverMul),
    bronze: guaranteedBronze ? M.guaranteedBronzeMs : r(authorMs * m.bronzeMul),
  };
}

/** Medal for a finish time (<= author -> author, etc.). Non-finite or <= 0 -> none. */
export function medalFor(timeMs: number, t: MedalTimes): Medal {
  if (!Number.isFinite(timeMs) || timeMs <= 0) return 'none';
  if (timeMs <= t.author) return 'author';
  if (timeMs <= t.gold) return 'gold';
  if (timeMs <= t.silver) return 'silver';
  if (timeMs <= t.bronze) return 'bronze';
  return 'none';
}

export const MEDAL_RANK: Record<Medal, number> = { none: 0, bronze: 1, silver: 2, gold: 3, author: 4 };

/** The next one up, null at the top. */
export function nextMedal(m: Medal): Exclude<Medal, 'none'> | null {
  return (['bronze', 'silver', 'gold', 'author', null] as const)[MEDAL_RANK[m]] ?? null;
}

export function betterMedal(a: Medal, b: Medal): Medal {
  return MEDAL_RANK[a] >= MEDAL_RANK[b] ? a : b;
}

/** Stage time from physics ticks (never wall-clock). */
export function ticksToMs(ticks: number): number {
  return Math.round(ticks * CONFIG.physics.step * 1000);
}

/** m:ss.mmm */
export function formatTime(ms: number): string {
  const t = Math.max(0, Math.round(ms));
  const m = Math.floor(t / 60000);
  const s = Math.floor((t % 60000) / 1000);
  const milli = t % 1000;
  return `${m}:${s < 10 ? '0' : ''}${s}.${milli < 10 ? '00' : milli < 100 ? '0' : ''}${milli}`;
}

/** Split delta "+0.42" / "-0.31" (sign always shown; caller adds the arrow). */
export function formatDelta(ms: number): string {
  const sign = ms > 0 ? '+' : ms < 0 ? '−' : '±';
  const a = Math.abs(Math.round(ms));
  const s = Math.floor(a / 1000);
  const cs = Math.floor((a % 1000) / 10);
  return `${sign}${s}.${cs < 10 ? '0' : ''}${cs}`;
}
