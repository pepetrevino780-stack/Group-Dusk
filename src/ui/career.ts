// Career screens: the difficulty, the lands with what is done and won in each, the whole overview, and the secret car.
// The race card (raceScreens.ts) uses the same difficulty picker.
import './career.css';
import { CONFIG } from '../config';
import { liveryArt, poolOf } from '../car/liveries';
import { defaultSetup } from '../car/setup';
import type { App } from '../game/app';
import { careerTotals, coinsOf, hardWinId, hasWon, highestWin, landHardId, landStatus, nextMilestone } from '../game/career';
import { DIFFICULTY_LABEL } from '../game/difficulty';
import { formatTime, nextMedal } from '../game/medals';
import { raceDone, stageUnlocked, unlockText } from '../game/progression';
import { progressView } from '../game/results';
import { lookWith, shopItem } from '../game/shop';
import { carShot } from '../render/carShot';
import { BIOMES, CAREER_IDS, careerStages } from '../stage/stages';
import { WEATHER_LABEL } from '../stage/weather';
import { BIOME_INFO } from '../stage/biomes';
import { EGG_COUNT } from '../stage/eggs';
import { ALL_CARS, CAR_IDS, DIFFICULTIES, SECRET_CAR, type Biome, type CarLook, type Difficulty } from '../types';
import { cup, cupCounts, cups } from './cups';
import { button, h } from './dom';
import { mapImage, mapPic } from './mapPics';
import { MEDAL_LABEL, gem, medalIcon, medalTime } from './medals';
import { page } from './menus';
import type { Screen } from './router';

/** What each difficulty means, from the numbers the grids are really built with. */
export function difficultyText(d: Difficulty): string {
  const [lo, hi] = CONFIG.difficulty[d].level;
  const pc = (v: number): number => Math.round(Math.abs(v - 1) * 100);
  if (d === 'easy') return `Rivals in cars ${pc(hi)}–${pc(lo)}% weaker than yours, driven calmly.`;
  if (d === 'normal') return 'Rivals in cars like yours: each a little better at one thing and worse at another.';
  return `Rivals in cars ${pc(lo)}–${pc(hi)}% stronger than yours, driven hard. First wins pay extra.`;
}

const percent = (v: number): string => `${Math.floor(v * 100 + 1e-6)}%`;

function bar(parent: HTMLElement, label: string, v: number, text: string, cls = ''): void {
  const row = h('div', `cbar ${cls}`, '', parent);
  h('span', '', label, row);
  h('i', '', '', h('div', 'bar', '', row)).style.width = percent(v);
  h('b', '', text, row);
}

/** Three buttons and what the chosen one means. `stageId`: the cups of this race are on them. */
export function difficultyPicker(app: App, parent: HTMLElement, onPick: (d: Difficulty) => void, stageId?: string): void {
  const c = app.save.data.career;
  const box = h('div', 'diffs', '', parent);
  if (!app.settings.rivals) {
    h('p', 'muted small', 'Rivals are switched off in Settings, so there is nobody to win against.', box);
    button(box, 'TURN RIVALS ON', () => {
      app.settings.rivals = true;
      app.save.save();
      onPick(c.difficulty);
    }, { alt: true, cls: 'small-btn' });
    return;
  }
  const row = h('div', 'gd-row', '', box);
  for (const d of DIFFICULTIES) {
    const on = c.difficulty === d;
    const b = button(row, '', () => {
      c.difficulty = d;
      app.save.save();
      onPick(d);
    }, { alt: true, cls: `diff lv-${d}${on ? ' on' : ''}`, title: difficultyText(d) });
    b.setAttribute('aria-pressed', String(on));
    cup(b, d, stageId ? hasWon(c, stageId, d) : true);
    h('b', '', DIFFICULTY_LABEL[d], b);
  }
  h('p', 'dtext', difficultyText(c.difficulty), box);
}

// ---------------------------------------------------------------- pictures of cars

const shots = new Map<string, HTMLCanvasElement>();

/** The player's car in these clothes, side on. Drawn once. */
function shot(app: App, look: CarLook, carId = app.save.data.selectedCar, biome: Biome = 'forest'): HTMLElement {
  const key = `${carId} ${JSON.stringify(look)} ${biome}`;
  const box = h('span', 'cshot');
  const have = shots.get(key) ?? carShot(app.rc.renderer, carId, look, biome, 400, 160);
  if (!have) return box;
  if (shots.size > 12) shots.clear();
  shots.set(key, have);
  // A copy: the same picture may stand in two places
  const c = h('canvas', '', '', box);
  c.width = have.width;
  c.height = have.height;
  c.getContext('2d')?.drawImage(have, 0, 0);
  return box;
}

// ---------------------------------------------------------------- the career

/** The secret car: a silhouette with its condition, or itself once it is yours. */
function legendCard(app: App, parent: HTMLElement): void {
  const s = app.save.data;
  const t = careerTotals(s, progressView(s));
  const box = h('div', `legend${t.legend ? ' got' : ''}`, '', parent);
  box.appendChild(shot(app, t.legend ? app.setupFor(SECRET_CAR).look : defaultSetup(SECRET_CAR).look, SECRET_CAR));
  const tx = h('div', 'txt', '', box);
  h('small', '', 'SECRET CAR', tx);
  h('b', '', t.legend ? app.carName(SECRET_CAR).toUpperCase() : '? ? ?', tx);
  if (t.legend) {
    h('span', '', 'You conquered the entire career on Hard. It waits in your garage.', tx);
    return;
  }
  const left = CAREER_IDS.length - t.byDifficulty.hard;
  h('span', '', `Win every Career race on Hard. ${left} to go.`, tx);
  bar(tx, 'HARD', t.hard, `${t.byDifficulty.hard}/${CAREER_IDS.length}`, 'lv-hard');
}

function overview(app: App, parent: HTMLElement): void {
  const s = app.save.data;
  const t = careerTotals(s, progressView(s));
  const box = h('div', 'overview', '', parent);
  h('h3', '', 'YOUR CAREER', box);
  bar(box, 'CAREER', t.overall, percent(t.overall));
  bar(box, 'HARD', t.hard, percent(t.hard), 'lv-hard');
  const list = h('dl', '', '', box);
  const line = (k: string, v: string): void => {
    h('dt', '', k, list);
    h('dd', '', v, list);
  };
  line('Races finished', `${t.finished}/${t.races}`);
  line('Races won', `${t.victories}/${t.races}`);
  h('dt', '', 'Wins by difficulty', list);
  cupCounts(h('dd', '', '', list), s.career);
  line('Lands complete', `${t.landsDone}/${t.lands}`);
  line('Liveries unlocked', `${t.liveries}/${t.liveriesAll}`);
  line('Hard rewards', `${t.hardRewards} · ◆ ${t.hardCoins.toLocaleString('en-US')}`);
  line('Cars', `${s.ownedCars.length}/${s.ownedCars.length > CAR_IDS.length ? ALL_CARS.length : CAR_IDS.length}`);
  line('Secrets found', `${s.eggs.length}/${EGG_COUNT}`);
  line('Secret car', t.legend ? 'UNLOCKED' : 'LOCKED');
  const m = nextMilestone(s.career);
  if (m) h('p', 'mile', `${m.left} MORE HARD WIN${m.left === 1 ? '' : 'S'}: ${m.item ? (shopItem(m.item)?.name ?? '').toUpperCase() + ' ' + ({ decal: 'DECAL', rim: 'RIMS', finish: 'PAINT FINISH' }[shopItem(m.item)?.category as string] ?? '') : `◆ ${m.coins.toLocaleString('en-US')}`}`, box);
}

export function careerHome(app: App): Screen {
  return {
    id: 'career',
    enter(root) {
      const s = app.save.data;
      const panel = page(root, app, 'CAREER', () => this.back(), true);
      panel.classList.add('career');
      const pv = progressView(s);
      const next = app.nextCareer(s.lastStage);
      difficultyPicker(app, panel, () => app.router.show(careerHome(app)));
      const cols = h('div', 'ccols', '', panel);
      const lands = h('div', 'lands', '', cols);
      let first = true;
      for (const b of BIOMES) {
        const list = careerStages(b);
        const head = list[0];
        if (!head) continue;
        const open = stageUnlocked(head, pv);
        const st = landStatus(b, s.career, pv);
        const card = button(lands, '', () => open && app.router.show(careerLand(app, b)), { alt: true, cls: `card land${st.complete ? ' done' : ''}`, disabled: !open });
        landColors(card, b);
        mapImage(card, mapPic(BIOME_INFO[b].face) ? BIOME_INFO[b].face : head.def.id, '');
        const top = h('div', 'row', '', card);
        h('b', '', BIOME_INFO[b].name, top);
        h('em', '', open ? percent(st.done / st.total) : '🔒', top);
        h('span', 'small line', `${BIOME_INFO[b].line} · ${st.total} ${st.total === 1 ? 'MAP' : 'MAPS'}`, card);
        if (!open) {
          h('span', 'small locked', unlockText(head, pv), card);
          continue;
        }
        h('i', '', '', h('div', 'bar', '', card)).style.width = percent(st.done / st.total);
        h('span', 'small', `${st.done}/${st.total} FINISHED · ${st.won} WON · ${st.hard} ON HARD`, card);
        h('span', 'small lv', st.livery ? `✓ ${(liveryArt(st.livery)?.name ?? '').toUpperCase()} LIVERY` : st.complete ? '✓ COMPLETE' : 'FINISH IT FOR A RANDOM LIVERY', card);
        const here = list.find((p) => p.def.id === next);
        if (here) h('span', 'arrow', `▶ NEXT: ${here.name.toUpperCase()}`, card);
        if (here || first) {
          lands.querySelector('[data-autofocus]')?.removeAttribute('data-autofocus');
          card.dataset['autofocus'] = '';
        }
        first = false;
      }
      const side = h('div', 'cside', '', cols);
      overview(app, side);
      legendCard(app, side);
    },
    exit() {},
    back() {
      app.showMain();
    },
  };
}

/** A land's own colours, for its cards. */
function landColors(e: HTMLElement, b: Biome): void {
  BIOME_INFO[b].card.forEach((c, i) => e.style.setProperty(`--l${i}`, c));
}

// ---------------------------------------------------------------- one land

/** What finishing this land brings, and winning it all on Hard. */
function landRewards(app: App, parent: HTMLElement, land: Biome): void {
  const s = app.save.data;
  const st = landStatus(land, s.career, progressView(s));
  const box = h('div', 'lrewards', '', parent);
  const bars = h('div', 'lbars', '', box);
  bar(bars, 'FINISHED', st.done / st.total, `${st.done}/${st.total}`);
  bar(bars, 'HARD', st.hard / st.total, `${st.hard}/${st.total}`, 'lv-hard');
  h('small', '', st.hard === st.total ? `✓ ALL WON ON HARD: ◆ ${coinsOf(landHardId(land)).toLocaleString('en-US')} AND A SECOND DESIGN` : `WIN ALL ${st.total} ON HARD: ◆ ${CONFIG.career.landHardCoins.toLocaleString('en-US')} AND A SECOND DESIGN`, bars);
  const prize = h('div', `lprize${st.livery ? ' got' : ''}`, '', box);
  const item = st.livery ? shopItem(st.livery) : undefined;
  if (item) {
    prize.appendChild(shot(app, lookWith(app.setupFor(s.selectedCar).look, item), s.selectedCar, land));
    const t = h('div', 'txt', '', prize);
    h('small', '', `${BIOME_INFO[land].name} LIVERY UNLOCKED`, t);
    h('b', '', item.name.toUpperCase(), t);
    return;
  }
  // Which of the six it will be is luck: only their colours show
  const chips = h('div', 'chips', '', prize);
  for (const l of poolOf(land)) {
    const c = h('i', '', '?', chips);
    c.style.setProperty('--a', l.base);
    c.style.setProperty('--b', l.second);
  }
  const t = h('div', 'txt', '', prize);
  h('small', '', `${BIOME_INFO[land].name} LIVERY · LOCKED`, t);
  h('b', '', st.complete ? 'YOU HAVE THEM ALL' : `FINISH ${st.total - st.done} MORE RACE${st.total - st.done === 1 ? '' : 'S'}`, t);
  h('span', '', `One of these ${poolOf(land).length}, by luck. They are not for sale.`, t);
}

export function careerLand(app: App, land: Biome): Screen {
  return {
    id: 'stagegrid',
    enter(root) {
      const s = app.save.data;
      const c = s.career;
      const panel = page(root, app, `CAREER — ${BIOME_INFO[land].name}`, () => this.back(), true);
      panel.classList.add('career');
      const pv = progressView(s);
      difficultyPicker(app, panel, () => app.router.show(careerLand(app, land)));
      landRewards(app, panel, land);
      const grid = h('div', 'cards grid', '', panel);
      const next = app.nextCareer(s.lastStage);
      for (const p of careerStages(land)) {
        const id = p.def.id;
        const open = stageUnlocked(p, pv);
        const medal = s.medals[id] ?? 'none';
        const card = button(grid, '', () => open && app.preStage(app.careerPlan(id)), { alt: true, cls: 'card stage map', disabled: !open });
        landColors(card, land);
        const pic = mapImage(card, id, '');
        const top = h('div', 'row', '', pic);
        gem(top, raceDone(id, pv));
        h('b', '', p.name.toUpperCase(), top);
        medalIcon(top, medal);
        if (!open) h('span', 'lock', '🔒', pic);
        const line = h('div', 'row', '', card);
        cups(line, c, id);
        h('span', 'stars', '★'.repeat(p.stars), line);
        h('span', 'small', `${(p.def.lengthM / 1000).toFixed(1)} KM${p.def.laps > 1 ? ` × ${p.def.laps}` : ''} · ${p.surfaceLabel} · ${WEATHER_LABEL[p.weather ?? 'clear']}`, card);
        h('span', 'small', p.character, card);
        if (!open) {
          h('span', 'small locked', unlockText(p, pv), card);
          continue;
        }
        const best = s.bestMs[id];
        h('span', 'small', `${best !== undefined ? `BEST ${formatTime(best)}` : 'NOT FINISHED YET'}${best !== undefined && !highestWin(c, id) ? ' · NOT WON YET' : ''}`, card);
        const goal = nextMedal(medal);
        if (goal) h('span', 'small goal-time', `${MEDAL_LABEL[goal]} ${medalTime(p.def.medalTimesMs[goal])}`, card);
        const got = c.claimed.includes(hardWinId(id));
        h('span', `small hreward${got ? ' got' : ''}`, got ? `✓ HARD REWARD ◆ ${coinsOf(hardWinId(id))}` : `HARD REWARD ◆ ${coinsOf(hardWinId(id))}`, card);
        if (app.settings.rivals && !hasWon(c, id, c.difficulty)) card.classList.add('open', `lv-${c.difficulty}`);
        if (id === next) {
          card.classList.add('hint');
          h('span', 'arrow', '▶ NEXT', line);
          card.dataset['autofocus'] = '';
          requestAnimationFrame(() => card.scrollIntoView({ block: 'nearest' }));
        }
      }
      if (!grid.querySelector('[data-autofocus]')) grid.querySelector('button:not([disabled])')?.setAttribute('data-autofocus', '');
    },
    exit() {},
    back() {
      app.router.show(careerHome(app));
    },
  };
}
