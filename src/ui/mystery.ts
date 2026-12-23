// Daily goals panel (main menu) and the mystery box screen.
import { CONFIG } from '../config';
import type { App } from '../game/app';
import { track } from '../game/analytics';
import { adBoxReady, boxReady, goalState, goalsFor, hoursToNewDay, openBox, type BoxKind, type Prize } from '../game/rewards';
import { button, h } from './dom';
import { page } from './menus';
import type { Screen } from './router';

const PART: Record<string, string> = { engine: 'ENGINE', turbo: 'TURBO', suspension: 'SUSPENSION', tyres: 'TYRES', brakes: 'BRAKES', chassis: 'CHASSIS' };
const KIND: Record<string, string> = { paint: 'PAINT', finish: 'FINISH', rim: 'RIMS', decal: 'DECAL', livery: 'LIVERY', body: 'BODY PART' };

export function goalRows(app: App, parent: HTMLElement): void {
  const st = goalState(app.save.data, app.day);
  goalsFor(app.day).forEach((g, i) => {
    const p = Math.min(g.target, st.progress[i] ?? 0);
    const done = p >= g.target;
    const row = h('div', `goal${done ? ' done' : ''}`, '', parent);
    h('span', 'txt', `${done ? '✓ ' : ''}${g.text}`, row);
    h('span', 'rw', done ? 'PAID' : `◆ ${g.coins}`, row);
    h('i', '', '', h('div', 'bar', '', row)).style.width = `${Math.round((100 * p) / g.target)}%`;
    if (!done && g.target > 1) h('small', '', `${Math.floor(p)}/${g.target}`, row);
  });
}

/** Right side of the main menu: today's goals and the box button. */
export function todayPanel(app: App, root: HTMLElement): void {
  const box = h('div', 'gd-panel today', '', root);
  h('h3', '', 'TODAY', box);
  goalRows(app, box);
  const ready = boxReady(app.save.data, app.day);
  const b = button(box, ready ? 'OPEN YOUR MYSTERY BOX' : app.adsOn && adBoxReady(app.save.data, app.day) ? 'ONE MORE BOX' : 'MYSTERY BOX', () => app.router.show(mysteryBox(app)), { alt: !ready, cls: 'box-btn' });
  if (ready) b.classList.add('ready');
  h('small', 'muted', `All 3 goals = an extra box · new ones in ${hoursToNewDay()} h`, box);
}

function prizeText(app: App, p: Prize): { big: string; small: string } {
  if (p.kind === 'coins') return { big: `◆ ${p.coins.toLocaleString('en-US')}`, small: p.jackpot ? 'JACKPOT!' : 'COINS' };
  if (p.kind === 'item') return { big: p.item.name.toUpperCase(), small: `NEW ${KIND[p.item.category] ?? 'ITEM'} · FIT IT IN THE GARAGE` };
  return { big: `${PART[p.part] ?? p.part} LEVEL ${p.level}`, small: `FREE UPGRADE FOR YOUR ${app.carName(app.save.data.selectedCar).toUpperCase()}` };
}

const BOX_SVG = `<svg viewBox="0 0 200 190" aria-hidden="true">
  <g class="glow"><path d="M100 95L20 10H60ZM100 95L90 0H130ZM100 95L180 20L195 60ZM100 95L5 60V95Z"/></g>
  <g class="base"><path d="M30 84H170V176H30Z" fill="#5a2a8a"/><path d="M100 84H170V176H100Z" fill="#4a2076"/><path d="M88 84H112V176H88Z" fill="#ffb04a"/>
  <path d="M30 118H170V126H30Z" fill="#2de2e6" opacity=".55"/></g>
  <g class="lid"><path d="M22 58H178V88H22Z" fill="#7a3ab8"/><path d="M100 58H178V88H100Z" fill="#6830a0"/><path d="M86 58H114V88H86Z" fill="#ffd166"/>
  <path d="M100 58C70 58 58 30 78 28C92 27 100 48 100 58C100 48 108 27 122 28C142 30 130 58 100 58Z" fill="#ffd166"/></g>
  <text x="100" y="160" text-anchor="middle" font-size="44" fill="#1a1030" class="q">?</text>
</svg>`;

export function mysteryBox(app: App): Screen {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return {
    id: 'mystery',
    enter(root) {
      const s = app.save.data;
      const panel = page(root, app, 'MYSTERY BOX', () => this.back());
      panel.classList.add('mystery');
      const stage = h('div', 'box-stage', '', panel);
      const art = h('div', 'box-art', '', stage);
      art.innerHTML = BOX_SVG;
      const out = h('div', 'prize', '', stage);
      const row = h('div', 'gd-row btns', '', panel);
      const odds = CONFIG.rewards.odds;
      const total = odds.reduce((a, o) => a + o.weight, 0);
      const side = h('div', 'box-info', '', panel);
      h('h3', '', "WHAT'S INSIDE", side);
      for (const o of odds) h('div', 'odd', `${o.label}  ·  ${Math.round((100 * o.weight) / total)}%`, side);
      h('h3', '', "TODAY'S GOALS", side);
      goalRows(app, side);

      let busy = false;
      const open = (kind: BoxKind): void => {
        const prize = openBox(s, kind, app.day);
        if (!prize) return;
        busy = true;
        app.save.saveNow();
        track('mystery_box', { kind, prize: prize.kind });
        row.replaceChildren();
        out.replaceChildren();
        out.classList.remove('on');
        art.className = 'box-art shake';
        for (let k = 0; k < 6; k++) app.audio.tone(220 + k * 55, 0.07, 0.08, 'triangle', 'ui', undefined, k * 0.13);
        timer = setTimeout(() => {
          timer = null;
          art.className = 'box-art open';
          const t = prizeText(app, prize);
          h('b', '', t.big, out);
          h('span', '', t.small, out);
          out.classList.add('on');
          app.audio.finishStinger(prize.kind === 'coins' && !prize.jackpot ? 1 : 3);
          app.coinsChanged();
          busy = false;
          draw();
        }, CONFIG.rewards.shakeS * 1000);
      };
      const draw = (): void => {
        row.replaceChildren();
        const ready = boxReady(s, app.day);
        if (ready) {
          const b = button(row, ready === 'free' ? "OPEN TODAY'S BOX" : 'OPEN YOUR GOALS BOX', () => !busy && open(ready), { cls: 'big' });
          b.dataset['autofocus'] = '';
          b.focus({ preventScroll: true });
        } else if (app.adsOn && adBoxReady(s, app.day)) {
          button(row, '▶ ONE MORE BOX (WATCH AD)', async () => {
            if (!busy && (await app.rewarded('mystery_box'))) open('ad');
          }, { alt: true });
        } else h('p', 'muted', `Next free box in ${hoursToNewDay()} h.`, row);
      };
      draw();
    },
    exit() {
      if (timer !== null) clearTimeout(timer);
    },
    back() {
      app.showMain();
    },
  };
}
