// Menu screens (section 19): main menu, first run, career (biomes + medal grid), time attack
// (+ ghost picker), daily (record + rally), challenge (ladder + race card), settings.
// Garage and shop live in garage.ts (re-exported here).
import { WEATHER_LABEL } from '../stage/weather';
import { EGG_COUNT } from '../stage/eggs';
import { RIVAL_IDS } from '../game/grudge';
import { rivals } from './rivalCards';
import './screens.css';
import { CONFIG } from '../config';
import { CAR_IDS, type Biome } from '../types';
import type { App } from '../game/app';
import type { Screen } from './router';
import { button, h } from './dom';
import { MEDAL_LABEL, gem, medalIcon, medalTime, raceStrip } from './medals';
import { formatTime, nextMedal } from '../game/medals';
import { BIOMES, CAREER_IDS, LOOP_IDS, careerStages, findStage, getStage } from '../stage/stages';
import { careerDone, carPrice, nextCar, medalPoints, nextRace, raceDone, stageUnlocked, unlockText } from '../game/progression';
import { applyChallenge, progressView } from '../game/results';
import { TIERS, challengeRace, offerHelp, raceId, raceUnlocked, ladderComplete } from '../game/challenge';
import { dailyCar, dailyParamsFor, dailyRallyBestKey, dailyRecordId, dailyTyre, rallyFinished } from '../game/daily';
import { lapGhostKey } from '../game/session';
import { track } from '../game/analytics';
import { service } from './raceScreens';
import { requestTiltPermission } from './touch';
import { todayPanel } from './mystery';
import { ACHIEVEMENTS, unlockedCount } from '../game/achievements';

/** Garage and shop (with the turntable preview) live in their own chunk, loaded on first use. */
export async function openGarage(app: App, tab: 'cars' | 'upgrades' | 'paint'): Promise<void> {
  const m = await loadChunk(app, () => import('./garage'));
  if (m) app.router.show(m.garage(app, tab));
}
export async function openShop(app: App, tab: 'featured' | 'catalogue' | 'earned'): Promise<void> {
  const m = await loadChunk(app, () => import('./garage'));
  if (m) app.router.show(m.shop(app, tab));
}
/** The forced stop where nitro is bought. If the chunk cannot load, nitro is fitted anyway. */
export async function openNitro(app: App): Promise<void> {
  const m = await loadChunk(app, () => import('./garage'));
  if (m) app.router.show(m.nitroShop(app));
  else {
    app.save.data.nitro = true;
    app.save.save();
    app.showMain();
  }
}
async function loadChunk<T>(app: App, load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch {
    app.toast('Could not load this screen. Check your connection and try again.');
    return null;
  }
}

const BIOME_NAME: Record<Biome, string> = { forest: 'FOREST', desert: 'DESERT', snow: 'SNOW' };
/** Standard page: top bar (back, title, coins) + a scrolling content panel. */
export function page(root: HTMLElement, app: App, title: string, onBack: () => void, wide = false): HTMLElement {
  const bar = h('div', 'gd-topbar', '', root);
  button(bar, '◀ BACK', onBack, { alt: true, cls: 'back' });
  h('h1', '', title, bar);
  const wallet = h('div', 'wallet', '', bar);
  app.wallet(wallet);
  return h('div', `gd-panel gd-page${wide ? ' wide' : ''}`, '', root);
}

// ---------------------------------------------------------------- main / first run

export function firstRun(app: App, onDrive: () => void): Screen {
  return {
    id: 'firstrun',
    enter(root) {
      const card = h('div', 'gd-panel start-card', '', root);
      h('h1', '', 'GROUP DUSK', card);
      h('p', '', `Stage 1: ${getStage('forest-01').name}`, card);
      const b = button(card, 'DRIVE', onDrive);
      b.dataset['autofocus'] = '';
      void app;
    },
    exit() {},
    back() {},
  };
}

export function mainMenu(app: App): Screen {
  return {
    id: 'main',
    enter(root) {
      const s = app.save.data;
      const top = h('div', 'gd-topbar', '', root);
      const got = unlockedCount(s);
      const ab = button(top, '', () => app.router.show(achievements(app)), { alt: true, cls: 'back ach-bar', title: 'Achievements' });
      ab.setAttribute('aria-label', `Achievements: ${got} of ${ACHIEVEMENTS.length}`);
      h('span', '', `★ ACHIEVEMENTS  ${got}/${ACHIEVEMENTS.length}`, ab);
      h('i', '', '', h('div', 'bar', '', ab)).style.width = `${(100 * got) / ACHIEVEMENTS.length}%`;
      const nextUp = ACHIEVEMENTS.find((a) => !a.hidden && !s.achievements.includes(a.id));
      if (nextUp) h('small', '', `NEXT: ${nextUp.desc}  ◆ ${nextUp.reward}`, ab);
      h('div', 'spacer', '', top);
      const wallet = h('div', 'wallet', '', top);
      app.wallet(wallet);
      const col = h('div', 'main-menu', '', root);
      const logo = h('div', 'logo', '', col);
      h('div', 'sun', '', logo);
      h('h1', '', 'GROUP DUSK', logo);
      const cont = app.continuePlan();
      if (cont) {
        const on = cont.mode === 'career' && careerDone(progressView(s)) > 0;
        const b = button(col, `${on ? 'NEXT RACE' : 'CONTINUE'}: ${cont.params.name.toUpperCase()}`, () => void app.drive(cont.mode === 'career' ? app.direct(cont) : cont), { cls: 'big' });
        b.dataset['autofocus'] = '';
      }
      const career = button(col, 'CAREER', () => app.router.show(careerBiomes(app)), { alt: cont !== null });
      if (!cont) career.dataset['autofocus'] = '';
      const duels = RIVAL_IDS.filter((id) => s.grudges[id].duel).length;
      if (s.races > 0) button(col, duels > 0 ? `RIVALS · ${duels} DUEL${duels === 1 ? '' : 'S'} READY` : 'RIVALS', () => app.router.show(rivals(app)), { alt: duels === 0 });
      button(col, 'DAILY', () => app.router.show(daily(app)), { alt: true });
      button(col, 'CHALLENGE', () => app.router.show(challengeLadder(app)), { alt: true });
      button(col, 'TIME ATTACK', () => app.router.show(timeAttack(app)), { alt: true });
      const goal = nextCar(s.ownedCars);
      button(col, goal && s.coins >= carPrice(goal) ? 'GARAGE · NEW CAR' : 'GARAGE', () => void openGarage(app, 'cars'), { alt: true });
      button(col, 'SHOP', () => void openShop(app, 'featured'), { alt: true });
      button(col, 'SETTINGS', () => app.router.show(settings(app, () => app.showMain(), false)), { alt: true });
      h('div', 'muted small', `${medalPoints(s.medals)} medals · ${s.ownedCars.length}/${CAR_IDS.length} cars · ${s.eggs.length}/${EGG_COUNT} secrets`, col);
      todayPanel(app, root);
    },
    exit() {},
    back() {},
  };
}

// ---------------------------------------------------------------- achievements

export function achievements(app: App): Screen {
  return {
    id: 'achievements',
    enter(root) {
      const s = app.save.data;
      const panel = page(root, app, 'ACHIEVEMENTS', () => this.back(), true);
      const got = new Set(s.achievements);
      const sum = h('div', 'ach-summary', '', panel);
      h('b', '', `${unlockedCount(s)} / ${ACHIEVEMENTS.length} unlocked`, sum);
      h('i', '', '', h('div', 'bar', '', sum)).style.width = `${(100 * unlockedCount(s)) / ACHIEVEMENTS.length}%`;
      h('span', 'muted small', 'Hidden ones show as ??? until you find them.', sum);
      const list = h('div', 'ach-list', '', panel);
      // Unlocked first, then the rest in list order.
      const order = [...ACHIEVEMENTS].sort((a, b) => Number(got.has(b.id)) - Number(got.has(a.id)));
      for (const a of order) {
        const on = got.has(a.id);
        const secret = a.hidden && !on;
        const row = h('div', `ach ${on ? 'got' : 'locked'}${a.rare ? ' rare' : ''}`, '', list);
        row.tabIndex = 0;
        row.dataset['nav'] = '';
        h('span', '', on ? '★' : secret ? '?' : '☆', h('div', 'icon', '', row));
        h('b', '', secret ? '???' : a.name, row);
        h('span', 'rw', on ? 'DONE' : `◆ ${a.reward}`, row);
        h('span', 'desc', secret ? 'Hidden achievement' : a.desc, row);
        row.setAttribute('aria-label', `${secret ? 'Hidden achievement' : `${a.name}: ${a.desc}`}${on ? ', unlocked' : ''}`);
      }
      list.querySelector<HTMLElement>('.ach')?.setAttribute('data-autofocus', '');
    },
    exit() {},
    back() {
      app.showMain();
    },
  };
}

// ---------------------------------------------------------------- career

export function careerBiomes(app: App): Screen {
  return {
    id: 'career',
    enter(root) {
      const panel = page(root, app, 'CAREER', () => this.back());
      const pv = progressView(app.save.data);
      const next = nextRace(pv, app.save.data.lastStage);
      const key = h('div', 'medal-key', '', panel);
      gem(h('span', '', '', key), true).after('FINISHED');
      for (const m of ['bronze', 'silver', 'gold', 'author'] as const) medalIcon(h('span', '', '', key), m).after(`${MEDAL_LABEL[m]} ${CONFIG.unlocks.medalPoints[m]}`);
      h('b', '', `YOU HAVE ${medalPoints(pv.medals)}`, key);
      const row = h('div', 'cards', '', panel);
      let first = !CAREER_IDS.includes(next);
      for (const b of BIOMES) {
        const list = careerStages(b);
        const head = list[0];
        if (!head) continue;
        const open = stageUnlocked(head, pv);
        const card = button(row, '', () => open && app.router.show(stageGrid(app, b)), { alt: true, cls: `card biome biome-${b}`, disabled: !open });
        h('b', '', BIOME_NAME[b], card);
        const got = list.filter((p) => raceDone(p.def.id, pv)).length;
        h('span', '', open ? `${got}/${list.length} RACES FINISHED` : `${unlockText(head, pv)} ${head.name}`, card);
        if (open) raceStrip(card, b, app.save.data, { next, medals: true });
        const here = list.find((p) => p.def.id === next);
        if (open && here) h('span', 'arrow', `▶ NEXT: ${here.name.toUpperCase()}`, card);
        if (open && (here || first)) {
          card.dataset['autofocus'] = '';
          first = false;
        }
      }
    },
    exit() {},
    back() {
      app.showMain();
    },
  };
}

export function stageGrid(app: App, biome: Biome): Screen {
  return {
    id: 'stagegrid',
    enter(root) {
      const s = app.save.data;
      const panel = page(root, app, `CAREER — ${BIOME_NAME[biome]}`, () => this.back());
      const pv = progressView(s);
      const grid = h('div', 'cards grid', '', panel);
      const next = nextRace(pv, s.lastStage);
      for (const p of careerStages(biome)) {
        const open = stageUnlocked(p, pv);
        const medal = s.medals[p.def.id] ?? 'none';
        const card = button(grid, '', () => open && app.preStage(app.careerPlan(p.def.id)), { alt: true, cls: 'card stage', disabled: !open });
        const top = h('div', 'row', '', card);
        gem(top, raceDone(p.def.id, pv));
        h('b', '', p.name.toUpperCase(), top);
        medalIcon(top, medal);
        const line = h('div', 'row', '', card);
        h('span', 'stars', '★'.repeat(p.stars), line);
        h('span', 'small', `${WEATHER_LABEL[p.weather ?? 'clear']} · ${p.surfaceLabel} · ${p.character}`, card);
        const best = s.bestMs[p.def.id];
        h('span', 'small', open ? (best !== undefined ? `BEST ${formatTime(best)}` : 'NOT FINISHED YET') : `${unlockText(p, pv)} ${p.name}`, card);
        const goal = nextMedal(medal);
        if (open && goal) h('span', 'small goal-time', `${MEDAL_LABEL[goal]} ${medalTime(p.def.medalTimesMs[goal])}`, card);
        if (open && p.def.id === next) {
          card.classList.add('hint');
          h('span', 'arrow', '▶ NEXT', line);
          card.dataset['autofocus'] = '';
          requestAnimationFrame(() => card.scrollIntoView({ block: 'nearest' }));
        }
      }
    },
    exit() {},
    back() {
      app.router.show(careerBiomes(app));
    },
  };
}

// ---------------------------------------------------------------- time attack

export function timeAttack(app: App): Screen {
  return {
    id: 'timeattack',
    enter(root) {
      const s = app.save.data;
      const panel = page(root, app, 'TIME ATTACK', () => this.back());
      const pv = progressView(s);
      h('h3', '', 'LOOP CIRCUITS', panel);
      const loops = h('div', 'cards grid', '', panel);
      for (const id of LOOP_IDS) {
        const p = getStage(id);
        const open = stageUnlocked(p, pv);
        const card = button(loops, '', () => open && app.router.show(ghostPicker(app, id)), { alt: true, cls: 'card stage', disabled: !open });
        h('b', '', p.name.toUpperCase(), card);
        h('span', 'stars', '★'.repeat(p.stars), card);
        h('span', 'small', `${p.def.laps} laps · ${p.surfaceLabel} · ${WEATHER_LABEL[p.weather ?? 'clear']}`, card);
        const lap = s.lapBestMs[id];
        h('span', 'small', open ? (lap !== undefined ? `BEST LAP ${formatTime(lap)}` : 'NO LAP SET') : unlockText(p, pv), card);
      }
      h('h3', '', 'STAGES', panel);
      const stages = h('div', 'cards grid', '', panel);
      for (const id of CAREER_IDS) {
        const p = getStage(id);
        if (!stageUnlocked(p, pv)) continue;
        const card = button(stages, '', () => app.router.show(ghostPicker(app, id)), { alt: true, cls: 'card stage' });
        const top = h('div', 'row', '', card);
        h('b', '', p.name.toUpperCase(), top);
        medalIcon(top, s.medals[id] ?? 'none');
        const best = s.bestMs[id];
        h('span', 'small', best !== undefined ? `BEST ${formatTime(best)}` : 'NO TIME SET', card);
      }
    },
    exit() {},
    back() {
      app.showMain();
    },
  };
}

export function ghostPicker(app: App, stageId: string): Screen {
  return {
    id: 'ghostpicker',
    enter(root) {
      const s = app.save.data;
      const p = getStage(stageId);
      const panel = page(root, app, `${p.name.toUpperCase()} — GHOST`, () => this.back());
      const col = h('div', 'gd-col', '', panel);
      const go = (g: 'pb' | 'lap' | 'none'): void => app.preStage(app.timeAttackPlan(stageId, g));
      const hasPb = s.ghosts[stageId] !== undefined;
      const hasLap = s.ghosts[lapGhostKey(stageId)] !== undefined;
      let first: HTMLButtonElement | null = null;
      if (p.def.kind === 'loop') first = button(col, hasLap ? `BEST LAP GHOST (${formatTime(s.lapBestMs[stageId] ?? 0)})` : 'BEST LAP GHOST (none yet)', () => go('lap'), { disabled: !hasLap });
      const pb = button(col, hasPb ? `PERSONAL BEST GHOST (${formatTime(s.bestMs[stageId] ?? 0)})` : 'PERSONAL BEST GHOST (none yet)', () => go('pb'), { alt: true, disabled: !hasPb });
      const none = button(col, 'NO GHOST', () => go('none'), { alt: true });
      const f = (hasLap ? first : null) ?? (hasPb ? pb : none);
      f.dataset['autofocus'] = '';
    },
    exit() {},
    back() {
      app.router.show(timeAttack(app));
    },
  };
}

// ---------------------------------------------------------------- daily

export function daily(app: App): Screen {
  return {
    id: 'daily',
    enter(root) {
      const s = app.save.data;
      const day = app.day;
      const panel = page(root, app, `DAILY — ${day}`, () => this.back());
      const cards = h('div', 'cards', '', panel);
      // Daily Record
      const rec = h('div', 'gd-panel sub', '', cards);
      h('h3', '', 'DAILY RECORD', rec);
      const recId = dailyRecordId(day);
      const rp = dailyParamsFor(recId);
      h('p', 'muted', `One stage, same car and tyres for everyone. Unlimited retries.`, rec);
      h('div', '', `${rp?.name ?? ''} · ${app.carName(dailyCar(day))} · ${dailyTyre(day).toUpperCase()} TYRES`, rec);
      const best = s.daily.bestMs[recId];
      h('div', 'small', best !== undefined ? `TODAY'S BEST ${formatTime(best)}` : 'NO TIME TODAY', rec);
      h('div', 'small', `STREAK ${s.daily.streak} DAY${s.daily.streak === 1 ? '' : 'S'}`, rec);
      const play = button(rec, 'PLAY', () => {
        const plan = app.dailyRecordPlan();
        if (plan) app.preStage(plan);
      });
      play.dataset['autofocus'] = '';
      // Daily Rally
      const ral = h('div', 'gd-panel sub', '', cards);
      h('h3', '', 'DAILY RALLY', ral);
      h('p', 'muted', `${CONFIG.daily.rallyStages} stages, damage carries over. ${CONFIG.daily.freeRepairs} free repair, a 2nd with an ad.`, ral);
      const r = s.dailyRally && s.dailyRally.day === day ? s.dailyRally : null;
      const rbest = s.daily.bestMs[dailyRallyBestKey(day)];
      if (r && rallyFinished(r)) {
        h('div', '', `COMPLETE · ${formatTime(r.totalMs)}`, ral);
        if (rbest !== undefined) h('div', 'small', `TODAY'S BEST ${formatTime(rbest)}`, ral);
        h('div', 'small', 'Come back tomorrow for a new rally.', ral);
      } else if (r && r.stage > 0) {
        h('div', '', `STAGE ${r.stage + 1}/${CONFIG.daily.rallyStages} · ${app.carName(r.carId)} · ${formatTime(r.totalMs)}`, ral);
        button(ral, 'SERVICE PARK', () => app.router.show(service(app)));
      } else {
        button(ral, 'START RALLY', () => {
          const plan = app.dailyRallyPlan();
          if (plan) app.preStage(plan);
        }, { alt: true });
      }
    },
    exit() {},
    back() {
      app.showMain();
    },
  };
}

// ---------------------------------------------------------------- challenge

export function challengeLadder(app: App): Screen {
  return {
    id: 'challenge',
    enter(root) {
      const c = app.save.data.challenge;
      const panel = page(root, app, 'CHALLENGE', () => this.back(), true);
      if (ladderComplete(c)) h('p', 'fnew', 'LADDER COMPLETE — race any event again for fun.', panel);
      let focus = false;
      for (const t of TIERS) {
        const row = h('div', 'tier', '', panel);
        const head = h('div', 'tier-head', '', row);
        h('b', '', `TIER ${t.tier} · ${t.name.toUpperCase()}`, head);
        h('span', 'small', `${CONFIG.field.challengeCars[t.tier - 1] ?? 4}-car race · Rival: ${t.rivals.map((r) => r.name).join(' & ')}`, head);
        const races = h('div', 'gd-row', '', row);
        t.stages.forEach((sid, k) => {
          const race = k + 1;
          const open = raceUnlocked(c, t.tier, race);
          const won = c.won.includes(raceId(t.tier, race));
          const name = findStage(sid)?.name ?? sid;
          const b = button(races, `${won ? '✓' : open ? '▶' : '🔒'} ${race}. ${name}`, () => open && app.router.show(raceCard(app, t.tier, race)), { alt: !(!won && open), cls: 'card race', disabled: !open });
          if (open && !won && !focus) {
            b.dataset['autofocus'] = '';
            focus = true;
          }
        });
      }
    },
    exit() {},
    back() {
      app.showMain();
    },
  };
}

export function raceCard(app: App, tier: number, race: number): Screen {
  return {
    id: 'racecard',
    enter(root) {
      const cr = challengeRace(tier, race);
      const t = TIERS[tier - 1];
      const panel = page(root, app, `TIER ${tier} · RACE ${race}`, () => this.back());
      if (!cr || !t) return;
      const c = app.save.data.challenge;
      const p = getStage(cr.stageId);
      h('h2', '', p.name.toUpperCase(), panel);
      h('p', 'muted', `${cr.gridCars}-car race · ${p.surfaceLabel} · ${p.def.laps > 1 ? `${p.def.laps} laps` : 'point to point'}`, panel);
      for (const r of cr.rivals) {
        const rv = h('div', 'vs', '', panel);
        h('b', '', r.name.toUpperCase(), rv);
        h('span', '', ` · ${app.carName(r.carId)}`, rv);
      }
      const losses = c.losses[raceId(tier, race)] ?? 0;
      if (losses > 0) h('p', 'small', `Attempts lost: ${losses}`, panel);
      if (c.won.includes(raceId(tier, race))) h('p', 'small', 'Already won (no coins for a rematch).', panel);
      const btns = h('div', 'gd-row equal', '', panel);
      const go = button(btns, 'RACE', () => {
        const plan = app.challengePlan(tier, race, false);
        if (plan) app.preStage(plan);
      });
      go.dataset['autofocus'] = '';
      if (offerHelp(c, tier, race)) {
        h('p', 'muted', app.adsOn ? 'Tough one? Try an easier attempt, or skip this race by watching an ad.' : 'Tough one? Try an easier attempt.', panel);
        const help = h('div', 'gd-row equal', '', panel);
        button(help, 'EASIER ATTEMPT', () => {
          const plan = app.challengePlan(tier, race, true);
          if (plan) app.preStage(plan);
        }, { alt: true });
        if (app.adsOn) button(help, '▶ SKIP RACE (WATCH AD)', async () => {
          if (await app.rewarded('skip_race')) {
            applyChallenge(app.save.data, tier, race, true);
            track('challenge_result', { tier, race, won: true });
            app.save.saveNow();
            app.coinsChanged();
            app.router.show(challengeLadder(app));
          }
        }, { alt: true });
      }
    },
    exit() {},
    back() {
      app.router.show(challengeLadder(app));
    },
  };
}

// ---------------------------------------------------------------- settings

type Toggle = { label: string; get: () => boolean; set: (v: boolean) => void };

export function settings(app: App, onBack: () => void, modal: boolean): Screen {
  return {
    id: 'settings',
    enter(root) {
      const st = app.settings;
      const panel = modal ? h('div', 'gd-panel dialog wide', '', root) : page(root, app, 'SETTINGS', () => this.back());
      if (modal) h('h2', '', 'SETTINGS', panel);
      const apply = (): void => {
        app.applySettings();
        app.save.save();
      };
      const section = (title: string): HTMLElement => {
        h('h3', '', title, panel);
        return h('div', 'gd-row wrap', '', panel);
      };
      const toggle = (row: HTMLElement, t: Toggle): void => {
        const b = button(row, '', () => {
          t.set(!t.get());
          apply();
          draw();
        }, { alt: true, cls: 'toggle' });
        const draw = (): void => {
          b.textContent = `${t.label}: ${t.get() ? 'ON' : 'OFF'}`;
          b.classList.toggle('on', t.get());
        };
        draw();
      };
      const choice = <T extends string | number>(row: HTMLElement, label: string, opts: readonly T[], get: () => T, set: (v: T) => void, names?: Record<string, string>): void => {
        h('span', 'lbl', label, row);
        const btns: HTMLButtonElement[] = [];
        const draw = (): void => btns.forEach((b, i) => b.classList.toggle('sel', opts[i] === get()));
        for (const o of opts) {
          btns.push(button(row, names?.[String(o)] ?? String(o).toUpperCase(), () => {
            set(o);
            apply();
            draw();
          }, { alt: true, cls: 'opt' }));
        }
        draw();
      };
      // Controls
      const ctl = section('CONTROLS');
      const keys = h('p', 'small keys', app.mobile
        ? '◀ ▶ steer · GAS · BRAKE (hold to reverse) · NITRO · HANDBRAKE to drift · CAM camera · II pause. Retry is in the pause menu.'
        : 'W/▲ gas · S/▼ brake/reverse · A D/◀ ▶ steer · E or SHIFT nitro · SPACE handbrake (drift) · R restart · C camera · ESC or P pause. Gamepad: RT gas, LT brake, A handbrake, B nitro, Y restart, X camera, START pause.', panel);
      toggle(ctl, { label: 'AUTO-ACCELERATE', get: () => st.autoAccel, set: (v) => (st.autoAccel = v) });
      if (app.mobile) {
        // Tilt: iOS shows its motion permission prompt, which needs this tap (a user gesture).
        const tilt = button(ctl, '', () => {
          if (st.tilt) {
            st.tilt = false;
            apply();
            drawTilt();
            return;
          }
          void requestTiltPermission().then((ok) => {
            if (!ok) {
              app.toast('Tilt steering needs motion sensor access.');
              return;
            }
            st.tilt = true;
            apply();
            drawTilt();
          });
        }, { alt: true, cls: 'toggle' });
        const drawTilt = (): void => {
          tilt.textContent = `TILT STEERING: ${st.tilt ? 'ON' : 'OFF'}`;
          tilt.classList.toggle('on', st.tilt);
        };
        drawTilt();
        const touchRow = h('div', 'gd-row wrap', '', panel);
        keys.before(touchRow);
        choice(touchRow, 'BUTTON SIZE', ['S', 'M', 'L'] as const, () => st.buttonSize, (v) => (st.buttonSize = v));
        toggle(touchRow, { label: 'LEFT-HANDED', get: () => st.leftHanded, set: (v) => (st.leftHanded = v) });
      }
      choice(ctl, 'CAMERA', ['chase', 'incar', 'bumper'] as const, () => st.camera, (v) => (st.camera = v));
      // Graphics
      const gfx = section('GRAPHICS');
      choice(gfx, 'QUALITY', ['low', 'high'] as const, () => st.quality, (v) => (st.quality = v));
      h('span', 'small', 'Anti-aliasing and tree density change on the next stage load / reload.', gfx);
      // Audio
      const aud = section('AUDIO');
      h('span', 'lbl', 'VOLUME', aud);
      const vol = h('input', 'slider', '', aud);
      vol.type = 'range';
      vol.min = '0';
      vol.max = '100';
      vol.value = String(Math.round(st.volume * 100));
      vol.setAttribute('aria-label', 'Volume');
      vol.addEventListener('input', () => {
        st.volume = Number(vol.value) / 100;
        apply();
      });
      toggle(aud, { label: 'MUSIC', get: () => st.music, set: (v) => (st.music = v) });
      toggle(aud, { label: 'MUSIC WHILE DRIVING', get: () => st.musicWhileDriving, set: (v) => (st.musicWhileDriving = v) });
      toggle(aud, { label: 'CO-DRIVER VOICE', get: () => st.voice, set: (v) => (st.voice = v) });
      // Accessibility
      const acc = section('ACCESSIBILITY');
      toggle(acc, { label: 'COLOUR-BLIND PALETTE', get: () => st.colorBlind, set: (v) => (st.colorBlind = v) });
      choice(acc, 'TEXT SIZE', [100, 125] as const, () => st.textSize, (v) => (st.textSize = v), { '100': '100%', '125': '125%' });
      toggle(acc, { label: 'REDUCE MOTION', get: () => st.reduceMotion, set: (v) => (st.reduceMotion = v) });
      // Racing
      const rac = section('RACING');
      toggle(rac, { label: 'RIVALS IN CAREER', get: () => st.rivals, set: (v) => (st.rivals = v) });
      choice(rac, 'STEERING HELP', ['on', 'off'] as const, () => (st.steerHelp ? 'on' : 'off'), (v) => (st.steerHelp = v === 'on'), { on: 'ON', off: 'OFF' });
      choice(rac, 'HANDLING', ['easy', 'sport'] as const, () => st.handling, (v) => (st.handling = v), { easy: 'EASY', sport: 'SPORT' });
      choice(rac, 'RACING LINE', ['auto', 'on', 'off'] as const, () => st.raceLine, (v) => (st.raceLine = v), { auto: 'FIRST STAGES', on: 'ALWAYS', off: 'OFF' });
      toggle(rac, { label: 'OPENING SHOTS', get: () => st.intro, set: (v) => (st.intro = v) });
      toggle(rac, { label: 'PODIUM', get: () => st.podium, set: (v) => (st.podium = v) });
      toggle(rac, { label: 'NEXT RACE STARTS BY ITSELF', get: () => st.autoNext, set: (v) => (st.autoNext = v) });
      // Units
      const un = section('UNITS');
      choice(un, 'SPEED', ['kmh', 'mph'] as const, () => st.units, (v) => (st.units = v), { kmh: 'KM/H', mph: 'MPH' });
      if (!modal) {
        const tut = section('TUTORIAL');
        button(tut, 'REPLAY TUTORIAL', () => {
          const plan = app.careerPlan('forest-01');
          plan.tutorial = true;
          plan.back = () => app.showMain();
          void app.drive(plan);
        }, { alt: true });
      }
      const done = h('div', 'gd-row', '', panel);
      const b = button(done, 'DONE', () => this.back());
      b.dataset['autofocus'] = '';
    },
    exit() {},
    back() {
      onBack();
    },
  };
}
