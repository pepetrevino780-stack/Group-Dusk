// Race screens (section 19): Pre-stage, Driving (passive), Pause, Finish, Crash dialog (Challenge)
// and Service (Daily Rally).
import { WEATHER_LABEL } from '../stage/weather';
import './screens.css';
import { CONFIG } from '../config';
import { ALL_CARS, DAMAGE_PARTS, DIFFICULTIES, SURFACES, type CarId, type DamagePart, type TyreType } from '../types';
import type { App, DrivePlan } from '../game/app';
import type { RaceResult } from '../game/session';
import type { AppliedResult } from '../game/results';
import { doubleCoins } from '../game/results';
import { MEDAL_RANK, formatDelta, formatTime, nextMedal } from '../game/medals';
import { challengeRace, TIERS } from '../game/challenge';
import { dailyRallyBestKey, isDamaged, repair, repairAvailable } from '../game/daily';
import { BIOME_INFO } from '../stage/biomes';
import { CAREER_IDS, careerStages, getStage } from '../stage/stages';
import { carPrice, nextCar, raceDone } from '../game/progression';
import { progressView } from '../game/results';
import { performanceClass, performanceRating } from '../game/economy';
import { upgradeMultipliers } from '../car/upgrades';
import { isOwned, shopItem } from '../game/shop';
import type { Screen } from './router';
import { driverName } from '../people/player';
import { button, h } from './dom';
import { MEDAL_LABEL, medalIcon, medalTime, raceStrip } from './medals';
import * as menus from './menus';
import { hasWon, hardWinId, coinsOf, winCount, type CareerReward } from '../game/career';
import { DIFFICULTY_LABEL } from '../game/difficulty';
import { liveryArt } from '../car/liveries';
import { difficultyPicker } from './career';
import { cup, cups } from './cups';
import { boxReady, type Goal } from '../game/rewards';
import { contractText } from '../game/contracts';
import type { ReplayCam } from '../game/replay';
import { RIVALS } from '../game/grudge';
import { rivalCard } from './rivalCards';
import { EGGS, EGG_COUNT } from '../stage/eggs';

const ORDINAL = ['1ST', '2ND', '3RD'];
const TYRE_LABEL: Record<TyreType, string> = { gravel: 'GRAVEL', tarmac: 'TARMAC', snow: 'SNOW' };
const PART_LABEL: Record<DamagePart, string> = { hood: 'Hood', doorL: 'Left door', doorR: 'Right door', bumperF: 'Front bumper', bumperR: 'Rear bumper' };
const MODE_LABEL: Record<DrivePlan['mode'], string> = { career: 'CAREER', timeAttack: 'TIME ATTACK', dailyRecord: 'DAILY RECORD', dailyRally: 'DAILY RALLY', challenge: 'CHALLENGE' };

export function carClass(app: App, id: CarId): string {
  const st = app.setupFor(id);
  const r = performanceRating(upgradeMultipliers(st.upgrades, st.chassisChoice));
  return `${performanceClass(r)} ${r}`;
}

/** Share of the stage length per surface (from StageParams.surfaces). */
function surfaceShares(plan: DrivePlan): Record<TyreType, number> {
  const out: Record<TyreType, number> = { gravel: 0, tarmac: 0, snow: 0 };
  const list = plan.params.surfaces;
  list.forEach((s, i) => {
    const to = list[i + 1]?.from ?? 1;
    out[s.surface] += Math.max(0, to - s.from);
  });
  return out;
}

// ---------------------------------------------------------------- Pre-stage

export function preStage(app: App, plan: DrivePlan): Screen {
  return {
    id: 'prestage',
    enter(root) {
      const p = plan.params;
      const s = app.save.data;
      const daily = plan.mode === 'dailyRally' || plan.mode === 'dailyRecord';
      const panel = menus.page(root, app, daily ? p.name.toUpperCase() : `${plan.duel ? 'DUEL' : MODE_LABEL[plan.mode]} — ${p.name.toUpperCase()}`, () => this.back());
      const info = h('div', 'gd-row info', '', panel);
      h('span', 'chip', BIOME_INFO[p.def.biome].name, info);
      h('span', 'chip', p.surfaceLabel.toUpperCase(), info);
      h('span', 'chip', WEATHER_LABEL[p.weather ?? 'clear'].toUpperCase(), info);
      h('span', 'chip', `${(p.def.lengthM / 1000).toFixed(1)} KM${p.def.laps > 1 ? ` × ${p.def.laps} LAPS` : ''}`, info);
      h('span', 'chip', '★'.repeat(p.stars), info);
      if (p.character) h('p', 'muted', p.character, panel);
      if (plan.mode === 'career' && !plan.tutorial && !plan.duel && !plan.testDrive) {
        const c = s.career;
        const row = h('div', 'gd-row wrap', '', panel);
        cups(row, c, p.def.id);
        const got = c.claimed.includes(hardWinId(p.def.id));
        h('span', `small hreward${got ? ' got' : ''}`, `${got ? '✓ ' : ''}HARD REWARD ◆ ${coinsOf(hardWinId(p.def.id))}`, row);
        difficultyPicker(app, panel, () => {
          // The same card again, with the same contracts
          const again = app.careerPlan(p.def.id);
          app.router.show(preStage(app, { ...again, setup: plan.setup, contracts: plan.contracts, contractsRerolled: plan.contractsRerolled }));
        }, p.def.id);
      }
      if (plan.challenge) {
        const cr = challengeRace(plan.challenge.tier, plan.challenge.race);
        if (cr) {
          const vs = h('div', 'vs', '', panel);
          h('b', '', 'VS ', vs);
          h('span', '', `${cr.rivals.map((r) => `${r.name} (${app.carName(r.carId)})`).join(' + ')}${cr.gridCars > cr.rivals.length + 1 ? ` + ${cr.gridCars - 1 - cr.rivals.length} more` : ''}`, vs);
          if (plan.challenge.easier) h('div', 'muted', 'Easier attempt: your rivals drive a little slower.', panel);
        }
      } else if (plan.mode === 'career' || plan.mode === 'timeAttack' || plan.mode === 'dailyRecord') {
        const m = p.def.medalTimesMs;
        const times = h('div', 'medal-times', '', panel);
        for (const k of ['author', 'gold', 'silver', 'bronze'] as const) {
          const t = h('span', '', '', times);
          medalIcon(t, k);
          h('span', '', medalTime(m[k]), t);
        }
        const best = plan.mode === 'dailyRecord' ? s.daily.bestMs[p.def.id] : s.bestMs[p.def.id];
        if (best !== undefined) h('div', 'muted', `YOUR BEST ${formatTime(best)}`, panel);
      }
      if (plan.duel) {
        const r = RIVALS[plan.duel];
        h('h3', '', `DUEL: ${driverName(s.driver)} AGAINST ${r.name.toUpperCase()}`, panel);
        const row = h('div', 'rivals2', '', panel);
        rivalCard(app, row, plan.duel, app.talk.before(plan.duel, 'card', s.grudges[plan.duel], app.talkScene(plan)));
        h('p', 'muted small', `${r.about} Finish first and win ${isOwned(s.shop, r.prize) ? '' : `the ${shopItem(r.prize)?.name ?? ''} livery and `}◆ ${CONFIG.grudge.duelCoins}.`, panel);
      } else if (plan.mode === 'career' && !plan.tutorial) {
        const row = h('div', 'rivals2', '', panel);
        for (const id of app.rivalsHere()) {
          const t = rivalCard(app, row, id, app.talk.before(id, 'card', s.grudges[id], app.talkScene(plan)));
          if (s.grudges[id].duel) button(t, 'DUEL NOW', () => app.preStage(app.duelPlan(id)));
        }
      }
      if (plan.mode === 'career' && EGGS[p.def.id]) h('div', 'muted small', s.eggs.includes(p.def.id) ? `SECRET FOUND: ${EGGS[p.def.id]?.name ?? ''}` : `Something odd is hidden near this stage. (${s.eggs.length}/${EGG_COUNT} secrets)`, panel);
      // Sponsor contracts (section 13.8)
      if (plan.contracts.length > 0) {
        h('h3', '', 'SPONSOR CONTRACTS', panel);
        const list = h('div', 'contracts', '', panel);
        const row = h('div', 'gd-row', '', panel);
        const drawContracts = (): void => {
          list.replaceChildren();
          for (const c of plan.contracts) {
            const el = h('div', 'contract', '', list);
            h('b', '', c.sponsor.toUpperCase(), el);
            h('span', '', contractText(c), el);
            h('span', 'pay', `+${Math.round(CONFIG.contracts.bonusFrac * 100)}% COINS`, el);
          }
          row.replaceChildren();
          if (app.adsOn && !plan.contractsRerolled) {
            button(row, '▶ NEW CONTRACTS (WATCH AD)', async () => {
              if (await app.rerollContracts(plan)) drawContracts();
            }, { alt: true });
          }
        };
        drawContracts();
      }
      // Car
      h('h3', '', 'CAR', panel);
      const cars = h('div', 'gd-row wrap', '', panel);
      const choose = (id: CarId): void => {
        const tyre = plan.setup.tyre;
        plan.setup = { ...app.setupFor(id), tyre: plan.tyreLocked ? tyre : app.setupFor(id).tyre };
        render();
      };
      // Tyres
      h('h3', '', 'TYRES', panel);
      const tyres = h('div', 'gd-row', '', panel);
      const hint = h('div', 'muted small', '', panel);
      const shares = surfaceShares(plan);
      const best = SURFACES.reduce((a, b) => (shares[b] > shares[a] ? b : a), 'gravel' as TyreType);
      const btns = h('div', 'gd-row btns stick', '', panel);
      const drive = button(btns, 'DRIVE', () => {
        if (!plan.tyreLocked && !plan.testDrive && plan.mode !== 'dailyRecord') {
          const st = s.setups[plan.setup.carId];
          if (st) st.tyre = plan.setup.tyre;
        }
        void app.drive(plan);
      }, { cls: 'big' });
      drive.dataset['autofocus'] = '';
      button(btns, 'BACK', () => this.back(), { alt: true });
      const render = (): void => {
        cars.replaceChildren();
        if (plan.carLocked) {
          h('div', 'card sel', `${app.carName(plan.setup.carId).toUpperCase()}`, cars);
        } else {
          for (const id of ALL_CARS) {
            if (!s.ownedCars.includes(id)) continue;
            const b = button(cars, `${app.carName(id).toUpperCase()}  ·  ${carClass(app, id)}`, () => choose(id), { alt: id !== plan.setup.carId, cls: 'card' });
            if (id === plan.setup.carId) b.classList.add('sel');
          }
        }
        tyres.replaceChildren();
        for (const t of SURFACES) {
          const b = button(tyres, TYRE_LABEL[t], () => {
            plan.setup = { ...plan.setup, tyre: t };
            render();
          }, { alt: t !== plan.setup.tyre, disabled: plan.tyreLocked && t !== plan.setup.tyre });
          if (t === plan.setup.tyre) b.classList.add('sel');
        }
        hint.textContent = plan.tyreLocked ? "Fixed tyres today: everyone drives the same setup." : `Best match for this stage: ${TYRE_LABEL[best]}. Grip: ${SURFACES.map((sf) => `${sf} ${Math.round(CONFIG.tyreGrip[plan.setup.tyre][sf] * 100)}%`).join(' · ')}`;
      };
      render();
    },
    exit() {},
    back() {
      plan.back();
    },
  };
}

// ---------------------------------------------------------------- Driving / pause

export function driving(app: App): Screen {
  return {
    id: 'driving',
    passive: true,
    enter() {},
    exit() {},
    back() {
      app.pause();
    },
  };
}

export function pauseMenu(app: App): Screen {
  return {
    id: 'pause',
    enter(root) {
      const p = h('div', 'gd-panel dialog', '', root);
      h('h2', '', 'PAUSED', p);
      const col = h('div', 'gd-col', '', p);
      const resume = button(col, 'RESUME', () => app.resume());
      resume.dataset['autofocus'] = '';
      button(col, app.mobile ? 'RESTART' : 'RESTART  [R]', () => app.restart(), { alt: true });
      const cam = button(col, `CAMERA: ${app.rig.mode.toUpperCase()}`, () => {
        const m = app.rig.cycleMode();
        app.settings.camera = m;
        app.save.save();
        cam.textContent = `CAMERA: ${m.toUpperCase()}`;
      }, { alt: true });
      button(col, 'PHOTO MODE', () => app.openPhoto('pause'), { alt: true });
      button(col, 'SETTINGS', () => app.router.openModal(menus.settings(app, () => app.router.openModal(pauseMenu(app)), true)), { alt: true });
      button(col, 'QUIT TO MENU', () => app.leaveRace(false), { alt: true });
    },
    exit() {},
    back() {
      app.resume();
    },
  };
}

export function crashDialog(app: App): Screen {
  return {
    id: 'crash',
    enter(root) {
      const p = h('div', 'gd-panel dialog', '', root);
      h('h2', '', 'WRECKED!', p);
      h('p', '', `Revive: no time penalty and the car is repaired. Continuing without it costs +${CONFIG.challenge.autoRightPenaltyS} s.`, p);
      const row = h('div', 'gd-row equal', '', p);
      const rv = button(row, '▶ REVIVE (WATCH AD)', () => void app.revive());
      rv.dataset['autofocus'] = '';
      // The no-ad choices are the same size (ad requirements): carry on with the penalty, or restart.
      button(row, `CONTINUE (+${CONFIG.challenge.autoRightPenaltyS} S)`, () => this.back(), { alt: true });
      button(row, 'RESTART', () => app.restart(), { alt: true });
    },
    exit() {},
    back() {
      // Declined: the normal penalty applies and the race goes on.
      app.session?.applyPenalty();
      app.resume();
    },
  };
}

// ---------------------------------------------------------------- Finish

export function finishScreen(app: App, plan: DrivePlan, r: RaceResult, a: AppliedResult | null, goals: readonly Goal[] = [], rewards: readonly CareerReward[] = []): Screen {
  let doubled = false;
  /** Opened before (back from the replay): nothing fills or counts down again. */
  let seen = false;
  let stopAuto = (): void => {};
  return {
    id: 'finish',
    enter(root) {
      const s = app.save.data;
      const p = h('div', 'gd-panel finish', '', root);
      let title = `${plan.params.name.toUpperCase()} — FINISH`;
      if (plan.mode === 'challenge') title = r.won ? 'RACE WON' : 'RACE LOST';
      if (plan.mode === 'dailyRally' && s.dailyRally) title = `RALLY STAGE ${s.dailyRally.stage}/${CONFIG.daily.rallyStages}`;
      if (plan.duel) title = r.won ? 'DUEL WON' : 'DUEL LOST';
      if (plan.testDrive) title = `TEST DRIVE — ${app.carName(plan.setup.carId).toUpperCase()}`;
      h('h2', plan.mode === 'challenge' ? (r.won ? 'won' : 'lost') : '', title, p);
      h('div', 'ftime', formatTime(r.timeMs), p);
      if (r.penaltyMs > 0) h('div', 'fnote', `INCLUDES +${(r.penaltyMs / 1000).toFixed(0)} S PENALTY`, p);
      if (a && plan.mode !== 'challenge' && plan.mode !== 'dailyRally') {
        if (a.improved) h('div', 'fpb new', a.prevBestMs === null ? 'FIRST TIME SET' : `NEW BEST  ${formatDelta(r.timeMs - a.prevBestMs)}`, p);
        else if (a.prevBestMs !== null) h('div', 'fpb', `BEST ${formatTime(a.prevBestMs)}  ${formatDelta(r.timeMs - a.prevBestMs)}`, p);
        progress(app, plan, r, a, p, !seen);
      }
      if (a?.career) careerResult(app, plan, a, p, !seen);
      for (const w of rewards) for (const t of rewardText(w)) h('div', 'fgold', t, p);
      // The ones who remember: how they took it
      if (a && r.grudges.length > 0) {
        const row = h('div', 'rivals2', '', p);
        for (const e of r.grudges) {
          const g = s.grudges[e.id];
          const t = rivalCard(app, row, e.id, app.talk.after(e.id, g, app.talkScene(plan)));
          if (g.duel) button(t, plan.duel ? 'DUEL AGAIN' : 'ACCEPT DUEL', () => {
            app.leaveRace(false);
            app.preStage(app.duelPlan(e.id));
          });
        }
      }
      // Laps (loops) or splits, and next to them the order at the finish
      const tabs = h('div', 'ftabs', '', p);
      if (r.lapMs.length > 0) {
        const t = h('table', '', '', tabs);
        const bestLap = Math.min(...r.lapMs);
        const bestK = r.lapMs.indexOf(bestLap); // ties: only the first lap to set the time
        r.lapMs.forEach((ms, k) => {
          const tr = h('tr', k === bestK ? 'best' : '', '', t);
          h('td', '', `LAP ${k + 1}`, tr);
          h('td', '', formatTime(ms), tr);
          h('td', 'tag', k === bestK ? (a?.lapImproved ? 'LAP RECORD' : 'BEST') : '', tr);
        });
      } else if (r.splitsMs.length > 0 && plan.mode !== 'challenge') {
        const t = h('table', '', '', tabs);
        r.splitsMs.forEach((ms, k) => {
          const tr = h('tr', '', '', t);
          h('td', '', k === r.splitsMs.length - 1 ? 'FINISH' : `CP ${k + 1}`, tr);
          h('td', '', formatTime(ms), tr);
          const pb = r.pbSplitsMs?.[k];
          if (pb !== undefined) {
            const d = ms - pb;
            h('td', d <= 0 ? 'ahead' : 'behind', `${d <= 0 ? '▼' : '▲'} ${formatDelta(d)}`, tr);
          }
        });
      }
      // Rivals: the full classification, fastest first
      if (r.rivals.length > 0) {
        const place = 1 + r.rivals.filter((v) => v.finishMs >= 0 && v.finishMs < r.timeMs).length;
        const side = h('div', '', '', tabs);
        if (plan.mode === 'career') h('div', 'fnote', `${ORDINAL[place - 1] ?? `${place}TH`} OF ${r.rivals.length + 1} ON THE ROAD`, side);
        const t = h('table', 'rivals', '', side);
        const order = [...r.rivals].sort((a2, b2) => (a2.finishMs < 0 ? Infinity : a2.finishMs) - (b2.finishMs < 0 ? Infinity : b2.finishMs));
        const you = (): void => {
          const tr0 = h('tr', 'you', '', t);
          h('td', '', `${place}. ${driverName(s.driver)}`, tr0);
          h('td', '', formatTime(r.timeMs), tr0);
        };
        order.forEach((rv, i) => {
          if (i === place - 1) you();
          const tr = h('tr', '', '', t);
          h('td', '', `${i >= place - 1 ? i + 2 : i + 1}. ${rv.name.toUpperCase()} · ${app.carName(rv.carId)}`, tr);
          h('td', '', rv.finishMs >= 0 ? formatTime(rv.finishMs) : 'BEHIND', tr);
        });
        if (place > order.length) you();
      }
      // Daily rally
      if (plan.mode === 'dailyRally' && a) {
        if (a.rallyDone) {
          h('div', 'fpb new', `RALLY COMPLETE  ${formatTime(a.rallyTotalMs ?? 0)}`, p);
          const best = s.daily.bestMs[dailyRallyBestKey(app.day)];
          if (best !== undefined) h('div', 'fpb', `TODAY'S BEST ${formatTime(best)}`, p);
        } else if (a.rallyTotalMs !== null) h('div', 'fpb', `RALLY TOTAL ${formatTime(a.rallyTotalMs)}`, p);
      }
      // Sponsor contracts: tick or cross plus text (never colour alone, section 25)
      if (a && a.contracts.length > 0) {
        const t = h('table', 'contracts', '', p);
        for (const cr of a.contracts) {
          const tr = h('tr', cr.met ? 'met' : 'miss', '', t);
          h('td', 'mark', cr.met ? '✓' : '✗', tr);
          h('td', '', `${cr.contract.sponsor.toUpperCase()} · ${contractText(cr.contract)}`, tr);
          h('td', 'pay', cr.met ? `+${cr.coins}` : 'MISSED', tr);
        }
      }
      // Rewards
      if (a) {
        for (const g of goals) h('div', 'fnew goal-done', `✓ GOAL: ${g.text.toUpperCase()}  +◆ ${g.coins}`, p);
        if (goals.length > 0 && boxReady(s, app.day) === 'goals') h('div', 'fnew goal-done', 'ALL 3 GOALS DONE: A MYSTERY BOX IS WAITING IN THE MENU', p);
        for (const c of a.newCars) h('div', 'fnew', `YOU CAN NOW BUY: ${app.carName(c).toUpperCase()}`, p);
        if (a.egg) h('div', 'fnew secret', `SECRET FOUND: ${EGGS[plan.params.def.id]?.name ?? ''} (${s.eggs.length}/${EGG_COUNT})`, p);
        if (a.rewardItem) h('div', 'fnew', `REWARD: ${(shopItem(a.rewardItem)?.name ?? a.rewardItem).toUpperCase()}`, p);
        if (a.tierCompleted !== null) h('div', 'fnew', `TIER ${a.tierCompleted} COMPLETE: ${TIERS[a.tierCompleted - 1]?.name.toUpperCase() ?? ''}`, p);
      }
      const coinsEl = a && a.coins > 0 ? h('div', 'fcoins', '', p) : null;
      const showCoins = (): void => {
        if (!coinsEl || !a) return;
        coinsEl.textContent = `${a.coinLines.map((l) => `${l.label} +${l.coins}`).join('  ·  ')}  =  ◆ ${a.coins * (doubled ? CONFIG.economy.rewardedCoinMul : 1)}`;
      };
      showCoins();
      // What the coins are for: how close the next car is.
      const goal = nextCar(s.ownedCars);
      const goalEl = a && goal && !plan.testDrive ? h('div', 'fgoal', '', p) : null;
      const showGoal = (): void => {
        if (!goalEl || !goal) return;
        const price = carPrice(goal);
        const left = price - s.coins;
        goalEl.classList.toggle('ready', left <= 0);
        goalEl.replaceChildren();
        h('span', '', left <= 0 ? `${app.carName(goal).toUpperCase()} IS READY TO BUY` : `NEXT CAR: ${app.carName(goal).toUpperCase()} · ◆ ${left.toLocaleString('en-US')} TO GO`, goalEl);
        h('i', '', '', h('div', 'bar', '', goalEl)).style.width = `${Math.round(Math.min(1, s.coins / price) * 100)}%`;
      };
      showGoal();
      app.onWallet = showGoal; // achievement coins arrive just after this screen opens
      if (plan.params.tutorial && plan.tutorial) h('div', 'ftip', 'Press R / ↻ to retry instantly and beat your time', p);
      const btns = h('div', 'fbtns', '', p);
      let primary: HTMLButtonElement | null = null;
      const canRetry = plan.mode !== 'dailyRally' && !app.nitroDue;
      const next = nextAction(app, plan, r, a);
      if (next) {
        primary = button(btns, next.label, next.go, { cls: 'next' });
        if (next.auto && !seen && app.settings.autoNext) stopAuto = startAuto(app, primary, next.go);
      }
      if (canRetry) {
        const b = button(btns, app.mobile ? 'RETRY' : 'RETRY  [R]', () => app.restart(), { alt: primary !== null });
        primary ??= b;
      }
      if (next?.card) button(btns, 'CHANGE CAR', next.card, { alt: true });
      seen = true;
      button(btns, 'WATCH REPLAY', () => app.watchReplay(), { alt: true });
      if (a && a.coins > 0 && (app.adsOn || doubled)) {
        const dbl = button(btns, `▶ ${CONFIG.economy.rewardedCoinMul}× COINS (WATCH AD)`, async () => {
          if (doubled) return;
          const ok = await app.rewarded('double_coins');
          if (ok && !doubled) {
            doubled = true;
            doubleCoins(s, a);
            app.save.saveNow();
            app.coinsChanged();
            dbl.disabled = true;
            dbl.textContent = 'COINS DOUBLED';
            showCoins();
            showGoal();
          }
        }, { alt: true });
        if (doubled) {
          // Re-opened after the replay: the reward was already taken.
          dbl.disabled = true;
          dbl.textContent = 'COINS DOUBLED';
        }
      }
      if (!app.nitroDue) button(btns, 'MENU', () => app.leaveRace(true), { alt: true });
      if (primary) primary.dataset['autofocus'] = '';
    },
    exit() {
      stopAuto();
      app.onWallet = null;
    },
    back() {
      app.leaveRace(true);
    },
  };
}

/** What this run was worth: the medal, what the next one takes, and the land's races with their diamonds. */
function progress(app: App, plan: DrivePlan, r: RaceResult, a: AppliedResult, p: HTMLElement, fresh: boolean): void {
  const s = app.save.data;
  const id = plan.params.def.id;
  const daily = plan.mode === 'dailyRecord';
  const best = daily ? a.medal : (s.medals[id] ?? 'none');
  const row = h('div', `fprog${app.settings.reduceMotion ? ' calm' : ''}`, '', p);
  const m = medalIcon(row, a.medal, false);
  if (fresh && MEDAL_RANK[a.medal] > MEDAL_RANK[a.prevMedal]) m.classList.add('fresh');
  const t = h('div', 'mt', '', m);
  h('b', '', MEDAL_LABEL[a.medal], t);
  if (MEDAL_RANK[best] > MEDAL_RANK[a.medal]) h('small', '', `BEST RUN: ${MEDAL_LABEL[best]}`, t);
  const goal = nextMedal(best);
  const time = (daily ? s.daily.bestMs[id] : s.bestMs[id]) ?? r.timeMs;
  if (goal) h('small', '', `${MEDAL_LABEL[goal]}: ${Math.max(0.01, (time - plan.params.def.medalTimesMs[goal]) / 1000).toFixed(2)} S FASTER`, t);
  if (plan.mode !== 'career' || plan.duel) return;
  const pv = progressView(s);
  const first = a.prevBestMs === null && a.prevMedal === 'none';
  const land = plan.params.def.biome;
  const side = h('div', 'fland', '', row);
  const list = careerStages(land);
  const got = list.filter((x) => raceDone(x.def.id, pv)).length;
  h('small', '', got === list.length ? `EVERY ${BIOME_INFO[land].name} RACE FINISHED` : `${BIOME_INFO[land].name}: ${got}/${list.length} FINISHED`, side);
  raceStrip(side, land, s, { ...(fresh && first ? { just: id } : {}), next: app.nextCareer(id), medals: true });
}

/** A Career race against rivals: what winning it (or not) means, and the way to the next difficulty. */
function careerResult(app: App, plan: DrivePlan, a: AppliedResult, p: HTMLElement, fresh: boolean): void {
  const o = a.career;
  if (!o) return;
  const c = app.save.data.career;
  const id = plan.params.def.id;
  const box = h('div', `fcareer lv-${o.difficulty}${app.settings.reduceMotion ? ' calm' : ''}`, '', p);
  cup(box, o.difficulty, o.won || hasWon(c, id, o.difficulty), o.first && fresh ? 'fresh' : '');
  const label = DIFFICULTY_LABEL[o.difficulty];
  if (o.won) h('b', '', `${o.first ? 'WON' : 'WON AGAIN'} ON ${label}`, box);
  else h('b', '', `${label}: ${o.marginS.toFixed(1)} S BEHIND THE WINNER`, box);
  h('span', '', o.won ? `${winCount(c, o.difficulty)}/${CAREER_IDS.length} ${label} WINS` : 'ONLY 1ST PLACE COUNTS', box);
  const up = DIFFICULTIES[DIFFICULTIES.indexOf(o.difficulty) + 1];
  const down = DIFFICULTIES[DIFFICULTIES.indexOf(o.difficulty) - 1];
  const again = (d: typeof o.difficulty): void => {
    c.difficulty = d;
    app.save.save();
    app.goTo(id);
  };
  if (app.nitroDue) return;
  // Won easily: the next one up. Far behind: the next one down.
  if (o.won && up && !hasWon(c, id, up)) button(box, `${o.marginS >= CONFIG.career.tryHarderS ? 'TOO EASY? ' : ''}SAME RACE ON ${DIFFICULTY_LABEL[up]}`, () => again(up), { alt: true });
  else if (!o.won && down && !hasWon(c, id, down) && o.marginS >= CONFIG.career.tryEasierS) button(box, `TRY IT ON ${DIFFICULTY_LABEL[down]}`, () => again(down), { alt: true });
}

/** One-time Career rewards, in words. */
function rewardText(w: CareerReward): string[] {
  const coins = `+◆ ${w.coins.toLocaleString('en-US')}`;
  const name = (w.item ? (liveryArt(w.item)?.name ?? shopItem(w.item)?.name ?? '') : '').toUpperCase();
  const land = w.land ? BIOME_INFO[w.land].name : '';
  switch (w.kind) {
    case 'hardWin':
      return [`★ FIRST WIN ON HARD HERE  ${coins}`];
    case 'milestone':
      return [`★ ${w.wins ?? ''} HARD WINS: ${name || coins}`];
    case 'livery':
      return [name ? `★ ${land} COMPLETE: ${name} LIVERY` : `★ ${land} COMPLETE  ${coins}`];
    case 'landHard':
      return [`★ ALL OF ${land} WON ON HARD  ${coins}${name ? ` AND THE ${name} LIVERY` : ''}`];
    case 'legend':
      return ['★ LEGEND OF THE RALLY: THE SECRET CAR IS YOURS'];
  }
}

/** The next race starts by itself unless the player touches anything. Returns the way to call it off. */
function startAuto(app: App, b: HTMLButtonElement, go: () => void): () => void {
  let left: number = CONFIG.autoNextS;
  let moved = 0;
  const count = h('em', '', String(left), b);
  const bar = h('i', 'drain', '', b);
  const move = (e: PointerEvent): void => {
    moved += Math.abs(e.movementX) + Math.abs(e.movementY);
    if (moved > 60) stop();
  };
  let was = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    const dt = Math.min(0.5, (now - was) / 1000); // a hidden tab does not count
    was = now;
    if (document.hidden || app.router.blocked) return;
    if (typeof navigator.getGamepads === 'function' && [...navigator.getGamepads()].some((g) => g && (g.buttons.some((x) => x.pressed) || g.axes.some((x) => Math.abs(x) > 0.6)))) {
      stop();
      return;
    }
    left -= dt;
    count.textContent = String(Math.max(1, Math.ceil(left)));
    bar.style.transform = `scaleX(${Math.max(0, left / CONFIG.autoNextS).toFixed(3)})`;
    if (left > 0) return;
    stop();
    go();
  }, 100);
  const stop = (): void => {
    clearInterval(timer);
    // Hidden, not removed: a button must not move away under the finger that pressed it
    count.style.visibility = 'hidden';
    bar.remove();
    for (const k of ['pointerdown', 'keydown', 'wheel'] as const) window.removeEventListener(k, stop, true);
    window.removeEventListener('pointermove', move, true);
  };
  for (const k of ['pointerdown', 'keydown', 'wheel'] as const) window.addEventListener(k, stop, { capture: true, passive: true });
  window.addEventListener('pointermove', move, { capture: true, passive: true });
  return stop;
}

// ---------------------------------------------------------------- Replay / photo

const CAM_LABEL: Record<ReplayCam, string> = { chase: 'CHASE', trackside: 'TRACKSIDE', free: 'FREE' };

/** Replay controls (modal over the 3D view, no dimming). Esc / BACK returns to the finish. */
export function replayControls(app: App): Screen {
  let timer: ReturnType<typeof setInterval> | null = null;
  return {
    id: 'replay',
    enter(root) {
      const r = app.replay;
      if (!r) return;
      root.classList.add('clear');
      r.orbit.attach(root);
      h('div', 'replay-tag', '● REPLAY', root);
      const bar = h('div', 'gd-panel replay-bar', '', root);
      const line = h('div', 'replay-line', '', bar);
      const time = h('span', 'replay-time', '', line);
      const scrub = h('input', 'replay-scrub', '', line);
      scrub.type = 'range';
      scrub.min = '0';
      scrub.max = String(Math.round(r.durationS * 10));
      scrub.step = '1';
      scrub.setAttribute('aria-label', 'Replay position');
      scrub.addEventListener('input', () => r.seek(Number(scrub.value) / 10));
      const total = formatTime(r.durationS * 1000);
      const row = h('div', 'gd-row wrap replay-btns', '', bar);
      const hint = h('div', 'muted small replay-hint', 'Drag or W A S D to orbit · wheel or Q / E to zoom', bar);
      const play = button(row, '', () => {
        r.playing = !r.playing;
        sync();
      });
      button(row, '⟲ START', () => {
        r.seek(0);
        r.playing = true;
        sync();
      }, { alt: true });
      const speed = button(row, '', () => {
        r.cycleSpeed();
        sync();
      }, { alt: true });
      const cam = button(row, '', () => {
        r.cycleCam();
        sync();
      }, { alt: true });
      button(row, 'PHOTO', () => app.openPhoto('replay'), { alt: true });
      button(row, '◀ BACK', () => this.back(), { alt: true });
      let lastT = -1;
      const tick = (): void => {
        const t = Math.min(r.t, r.durationS);
        const d = Math.round(t * 10);
        if (d === lastT) return;
        lastT = d;
        time.textContent = `${formatTime(t * 1000)} / ${total}`;
        if (document.activeElement !== scrub) scrub.value = String(d);
      };
      const sync = (): void => {
        play.textContent = r.playing ? '❚❚ PAUSE' : '▶ PLAY';
        speed.textContent = `SPEED ${r.speed}×`;
        cam.textContent = `CAMERA: ${CAM_LABEL[r.cam]}`;
        hint.style.visibility = r.cam === 'free' ? 'visible' : 'hidden';
        tick();
      };
      sync();
      play.dataset['autofocus'] = '';
      timer = setInterval(tick, 1000 / CONFIG.replay.uiHz);
    },
    exit() {
      if (timer !== null) clearInterval(timer);
      timer = null;
      app.replay?.orbit.detach();
    },
    back() {
      app.exitReplay();
    },
  };
}

/** Photo mode: HUD hidden (body.gd-photo), free orbit camera, one SAVE button. */
export function photoMode(app: App): Screen {
  return {
    id: 'photo',
    enter(root) {
      root.classList.add('clear');
      app.photoOrbitCam?.attach(root);
      const bar = h('div', 'gd-panel photo-bar', '', root);
      h('div', 'muted small', 'Drag or W A S D to orbit · wheel or Q / E to zoom', bar);
      const row = h('div', 'gd-row', '', bar);
      const save = button(row, 'SAVE PHOTO', () => void app.savePhoto());
      save.dataset['autofocus'] = '';
      button(row, '◀ BACK', () => this.back(), { alt: true });
    },
    exit() {
      app.photoOrbitCam?.detach();
    },
    back() {
      app.closePhoto();
    },
  };
}

interface NextStep {
  label: string;
  go: () => void;
  /** Starts by itself after a few seconds. */
  auto?: boolean;
  /** The same race by way of its race card, to change car or tyres. */
  card?: () => void;
}

function nextAction(app: App, plan: DrivePlan, r: RaceResult, a: AppliedResult | null): NextStep | null {
  const s = app.save.data;
  if (app.nitroDue) return { label: 'NITRO UNLOCKED! GO GET IT', go: () => app.leaveRace(false) };
  if (plan.testDrive) return null;
  switch (plan.mode) {
    case 'career': {
      const id = app.nextCareer(plan.params.def.id);
      // Something to decide first (a new car, a duel): wait for the player
      const choice = !a || plan.tutorial || plan.duel !== undefined || a.newCars.length > 0 || r.grudges.some((e) => s.grudges[e.id].duel) || (a.career !== null && !a.career.won && a.career.difficulty === 'hard');
      return { label: `NEXT RACE: ${getStage(id).name.toUpperCase()}`, auto: !choice, go: () => app.goTo(id), card: () => app.goTo(id, true) };
    }
    case 'challenge': {
      const c = plan.challenge;
      if (!c || !r.won) return null;
      const nr = c.race < CONFIG.challenge.racesPerTier ? { tier: c.tier, race: c.race + 1 } : { tier: c.tier + 1, race: 1 };
      if (!challengeRace(nr.tier, nr.race)) return null;
      return {
        label: 'NEXT RACE',
        go: () => {
          app.leaveRace(false);
          app.router.show(menus.raceCard(app, nr.tier, nr.race));
        },
      };
    }
    case 'dailyRally': {
      if (!a || a.rallyDone) return null;
      return {
        label: 'SERVICE PARK',
        go: () => {
          app.leaveRace(false);
          app.router.show(service(app));
        },
      };
    }
    default:
      return null;
  }
}

// ---------------------------------------------------------------- Service (Daily Rally)

export function service(app: App): Screen {
  return {
    id: 'service',
    enter(root) {
      const panel = menus.page(root, app, 'SERVICE PARK', () => this.back());
      const s = app.save.data;
      const r = s.dailyRally;
      if (!r || r.day !== app.day) {
        h('p', '', 'No rally running today.', panel);
        return;
      }
      h('p', 'muted', `Stage ${r.stage} of ${CONFIG.daily.rallyStages} done · rally time ${formatTime(r.totalMs)} · ${app.carName(r.carId)}`, panel);
      const list = h('div', 'damage-list', '', panel);
      const btns = h('div', 'gd-row equal', '', panel);
      const draw = (): void => {
        list.replaceChildren();
        const parts: Array<[string, number, string]> = DAMAGE_PARTS.map((id) => {
          const ps = r.damage.parts[id];
          return [PART_LABEL[id], ps.state === 'detached' ? 0 : ps.health, ps.state.toUpperCase()];
        });
        parts.push(['Engine', r.damage.engine, r.damage.engine >= 100 ? 'OK' : 'WORN']);
        for (const [name, hp, state] of parts) {
          const row = h('div', 'dmg', '', list);
          h('span', '', name, row);
          const bar = h('span', 'bar', '', row);
          const fill = h('i', hp < 50 ? 'low' : '', '', bar);
          fill.style.width = `${Math.max(0, Math.min(100, hp))}%`;
          h('span', 'state', `${Math.round(Math.max(0, hp))}% ${state}`, row);
        }
        btns.replaceChildren();
        const dmg = isDamaged(r.damage);
        const free = button(btns, `REPAIR (FREE ${CONFIG.daily.freeRepairs - r.freeRepairsUsed}/${CONFIG.daily.freeRepairs})`, () => {
          if (repair(r, 'free')) {
            app.save.saveNow();
            draw();
          }
        }, { disabled: !dmg || !repairAvailable(r, 'free') });
        if (app.adsOn) button(btns, '▶ REPAIR (WATCH AD)', async () => {
          if (!repairAvailable(r, 'ad')) return;
          if (await app.rewarded('repair')) {
            repair(r, 'ad');
            app.save.saveNow();
            draw();
          }
        }, { alt: true, disabled: !dmg || !repairAvailable(r, 'ad') });
        const cont = button(btns, `CONTINUE TO STAGE ${r.stage + 1}`, () => {
          const plan = app.dailyRallyPlan();
          if (plan) app.preStage(plan);
        });
        if (!dmg || (!repairAvailable(r, 'free') && !repairAvailable(r, 'ad'))) cont.dataset['autofocus'] = '';
        else free.dataset['autofocus'] = '';
        app.router.autofocus();
      };
      draw();
    },
    exit() {},
    back() {
      app.router.show(menus.daily(app));
    },
  };
}
