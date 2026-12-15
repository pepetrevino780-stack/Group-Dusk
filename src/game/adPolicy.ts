// Midgame ad placement rules (CLAUDE.md section 13.10). Pure: no DOM.
// Midgame ads only when leaving the finish screen to the menu, never in the first 2 minutes of a
// session, and at least 3 minutes apart (the SDK enforces spacing too; tracked locally as well).
import { CONFIG } from '../config';

export interface AdClock {
  sessionStartS: number;
  lastMidgameS: number | null;
}

export function newAdClock(nowS: number): AdClock {
  return { sessionStartS: nowS, lastMidgameS: null };
}

export function canShowMidgame(c: AdClock, nowS: number): boolean {
  if (nowS - c.sessionStartS < CONFIG.ads.firstAdAfterS) return false;
  return c.lastMidgameS === null || nowS - c.lastMidgameS >= CONFIG.ads.midgameSpacingS;
}

export function noteMidgame(c: AdClock, nowS: number): void {
  c.lastMidgameS = nowS;
}
