// The mark of a Career win: a cup in bronze, silver or gold with the difficulty's letter on it, so it reads without
// colour too. Medals (ui/medals.ts) are for times; cups are for winning.
import { winCount, hasWon, type CareerState } from '../game/career';
import { DIFFICULTY_LABEL } from '../game/difficulty';
import { CONFIG } from '../config';
import { DIFFICULTIES, type Difficulty } from '../types';
import { h } from './dom';

export function cupSvg(d: Difficulty, won: boolean): string {
  const L = CONFIG.podium.levels[d];
  const letter = DIFFICULTY_LABEL[d].charAt(0);
  const body = '<path d="M9 4H31V16C31 24 26 29 20 29S9 24 9 16Z"/>';
  const ears = '<path d="M9 7H3V11C3 16 6 19 10 20M31 7H37V11C37 16 34 19 30 20" fill="none" stroke-width="3"/>';
  const foot = '<path d="M17 28H23V34H28V39H12V34H17Z"/>';
  const text = (fill: string): string => `<text x="20" y="22" text-anchor="middle" font-family="'Russo One',sans-serif" font-size="17.5" fill="${fill}">${letter}</text>`;
  if (!won) return `<svg viewBox="0 0 40 42" aria-hidden="true"><g fill="#120a26" stroke="#fff4e0" stroke-opacity="0.4" stroke-width="1.6" stroke-dasharray="3 2.4">${ears}${body}${foot}</g>${text('#fff4e066')}</svg>`;
  const crown = d === 'hard' ? `<path d="M11 0L14.5 3.4L20 -2.4L25.5 3.4L29 0V5H11Z" fill="${L.light}" stroke="${L.dark}" stroke-width="1"/>` : '';
  return `<svg viewBox="0 -3 40 45" aria-hidden="true"><g fill="${L.metal}" stroke="${L.dark}" stroke-width="1.6" stroke-linejoin="round">${ears.replace('stroke-width="3"', `stroke="${L.metal}" stroke-width="3.4"`)}${body}${foot}</g><path d="M11 6H16L13 24C11.5 22 11 19 11 16Z" fill="${L.light}" opacity="0.85"/>${crown}${text(L.dark === '#5d6784' ? '#2b3350' : '#2a1204')}</svg>`;
}

/** `big`: on the podium and in the unlock screens. */
export function cup(parent: HTMLElement, d: Difficulty, won: boolean, cls = ''): HTMLElement {
  const c = h('span', `cup cup-${d}${won ? ' won' : ''}${cls ? ` ${cls}` : ''}`, '', parent);
  c.innerHTML = cupSvg(d, won);
  c.title = `${DIFFICULTY_LABEL[d]}: ${won ? 'won' : 'not won yet'}`;
  c.setAttribute('aria-label', c.title);
  return c;
}

/** The three cups of one race. `just`: won a moment ago. */
export function cups(parent: HTMLElement, c: CareerState, stageId: string, just: Difficulty | null = null): HTMLElement {
  const row = h('span', 'cups', '', parent);
  for (const d of DIFFICULTIES) cup(row, d, hasWon(c, stageId, d), d === just ? 'fresh' : '');
  return row;
}

/** How many races are won on each difficulty. */
export function cupCounts(parent: HTMLElement, c: CareerState): HTMLElement {
  const row = h('span', 'cups counts', '', parent);
  for (const d of DIFFICULTIES) {
    const n = winCount(c, d);
    const e = h('span', '', '', row);
    cup(e, d, n > 0);
    h('b', '', String(n), e);
  }
  return row;
}
