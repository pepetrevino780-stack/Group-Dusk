// The two marks a race carries: a pink diamond that fills once you finished it, and the medal of your best
// run. Drawn as small SVGs; medals differ by stars or crown too, never by colour alone (section 25).
import { CONFIG } from '../config';
import type { Biome, Medal } from '../types';
import type { SaveData } from '../core/save';
import { formatTime } from '../game/medals';
import { progressView } from '../game/results';
import { raceDone } from '../game/progression';
import { careerStages } from '../stage/stages';
import { h } from './dom';

export const MEDAL_LABEL: Record<Medal, string> = { none: 'NO MEDAL YET', bronze: 'BRONZE', silver: 'SILVER', gold: 'GOLD', author: 'CROWNED GOLD' };

/** "1:10.085", or that every finish earns it (the first race's bronze). */
export const medalTime = (ms: number): string => (ms >= CONFIG.medals.guaranteedBronzeMs ? 'FOR FINISHING' : formatTime(ms));

type Tone = { face: string; light: string; rim: string; mark: string; ribbon: string; ribbonDark: string };
const TONE: Record<Exclude<Medal, 'none'>, Tone> = {
  bronze: { face: '#c8753a', light: '#e59a60', rim: '#7c401a', mark: '#5a2a0e', ribbon: '#2de2e6', ribbonDark: '#1690a0' },
  silver: { face: '#cfd5e6', light: '#f7f9ff', rim: '#7d86a3', mark: '#49516e', ribbon: '#2de2e6', ribbonDark: '#1690a0' },
  gold: { face: '#ffc62e', light: '#ffe88c', rim: '#b0730c', mark: '#7a4a00', ribbon: '#2de2e6', ribbonDark: '#1690a0' },
  author: { face: '#ffc62e', light: '#ffe88c', rim: '#b0730c', mark: '#a01650', ribbon: '#ff5a8a', ribbonDark: '#b82a5c' },
};

const pt = (x: number, y: number): string => `${x.toFixed(1)},${y.toFixed(1)}`;

/** A cut disc: `n` flat edges, like everything else in this world. */
function disc(cx: number, cy: number, r: number, n = 10): string {
  return Array.from({ length: n }, (_v, i) => pt(cx + r * Math.sin(((i + 0.5) / n) * Math.PI * 2), cy - r * Math.cos(((i + 0.5) / n) * Math.PI * 2))).join(' ');
}

function star(cx: number, cy: number, r: number): string {
  return `<polygon points="${Array.from({ length: 10 }, (_v, i) => {
    const q = i % 2 === 0 ? r : r * 0.45;
    const a = (i / 10) * Math.PI * 2;
    return pt(cx + q * Math.sin(a), cy - q * Math.cos(a));
  }).join(' ')}"/>`;
}

const MARK: Record<Exclude<Medal, 'none'>, string> = {
  bronze: star(20, 31.4, 7.4),
  silver: star(14.8, 31.4, 5.3) + star(25.2, 31.4, 5.3),
  gold: star(20, 26.2, 5) + star(14.6, 34.6, 5) + star(25.4, 34.6, 5),
  author: '<polygon points="11,25 15.5,29.5 20,22.5 24.5,29.5 29,25 27.6,37.5 12.4,37.5"/>',
};

export function medalSvg(medal: Medal): string {
  const ribbon = (a: string, b: string): string => `<polygon points="6,0 17,0 25,19 15,22" fill="${a}"/><polygon points="34,0 23,0 15,19 25,22" fill="${b}"/>`;
  if (medal === 'none') {
    return `<svg viewBox="0 0 40 46" aria-hidden="true"><g opacity="0.22">${ribbon('#fff4e0', '#fff4e0')}</g><polygon points="${disc(20, 31, 13)}" fill="#120a26" stroke="#fff4e0" stroke-opacity="0.55" stroke-width="2" stroke-dasharray="4 3"/></svg>`;
  }
  const t = TONE[medal];
  return `<svg viewBox="0 0 40 46" aria-hidden="true">${ribbon(t.ribbonDark, t.ribbon)}<polygon points="${disc(20, 31, 14.6)}" fill="${t.rim}"/><polygon points="${disc(20, 31, 12.2)}" fill="${t.face}"/><polygon points="20,18.8 12.8,21.2 8.4,27.2 8.4,34.8 27.2,21.2" fill="${t.light}"/><g fill="${t.mark}">${MARK[medal]}</g></svg>`;
}

/** Medal of a run. `small`: on cards and in lists. */
export function medalIcon(parent: HTMLElement, medal: Medal, small = true): HTMLElement {
  const m = h('span', `medal medal-${medal}${small ? ' small' : ''}`, '', parent);
  h('i', '', '', m).innerHTML = medalSvg(medal);
  m.title = MEDAL_LABEL[medal];
  m.setAttribute('aria-label', MEDAL_LABEL[medal]);
  return m;
}

const GEM =
  '<svg viewBox="0 0 28 32" aria-hidden="true"><polygon points="14,2 26,16 14,30 2,16" fill="#120a26"/>' +
  '<g class="fill"><polygon points="14,2 2,16 14,16" fill="#ff9dbb"/><polygon points="14,2 26,16 14,16" fill="#ff5a8a"/><polygon points="2,16 14,30 14,16" fill="#e23f75"/><polygon points="26,16 14,30 14,16" fill="#b82a5c"/></g>' +
  '<polygon points="14,2 26,16 14,30 2,16" fill="none" stroke="#ff5a8a" stroke-width="2.4" stroke-linejoin="round"/></svg>';

/** Pink diamond: empty until the race was finished once. `fresh`: fills while you watch. */
export function gem(parent: HTMLElement, done: boolean, fresh = false): HTMLElement {
  const g = h('span', `gem${done ? ' done' : ''}${done && fresh ? ' fresh' : ''}`, '', parent);
  g.innerHTML = GEM;
  g.title = done ? 'Finished' : 'Not finished yet';
  g.setAttribute('aria-label', g.title);
  return g;
}

/** All races of a land in a row: diamonds, and under them the medals. `just` = finished a moment ago. */
export function raceStrip(parent: HTMLElement, biome: Biome, s: SaveData, o: { just?: string; next?: string | null; medals?: boolean } = {}): HTMLElement {
  const pv = progressView(s);
  const row = h('div', 'rstrip', '', parent);
  for (const p of careerStages(biome)) {
    const id = p.def.id;
    const c = h('span', `rs${id === o.just ? ' just' : ''}${id === o.next ? ' next' : ''}`, '', row);
    gem(c, raceDone(id, pv), id === o.just);
    if (o.medals) medalIcon(c, s.medals[id] ?? 'none');
    c.title = p.name;
  }
  return row;
}
