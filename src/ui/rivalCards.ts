// Cards of the rivals who remember you, and the screen that shows all five.
import type { App } from '../game/app';
import { CONFIG } from '../config';
import { MOOD_TEXT, RIVALS, RIVAL_IDS, beatsToDuel, hasJoined, moodOf, type RivalId } from '../game/grudge';
import { portrait } from '../people/portraits';
import { TIERS, ladderComplete, raceId, raceUnlocked } from '../game/challenge';
import { isOwned, shopItem } from '../game/shop';
import { VOICES } from '../game/voices';
import { button, h } from './dom';
import * as menus from './menus';
import type { Screen } from './router';

/** Face, mood and a line. Returns the text column, for a button. */
export function rivalCard(app: App, parent: HTMLElement, id: RivalId, text: string): HTMLElement {
  const r = RIVALS[id];
  const g = app.save.data.grudges[id];
  const c = h('div', 'rcard', '', parent);
  c.style.setProperty('--c', r.color);
  h('div', 'face', '', c).innerHTML = portrait(id, moodOf(g.heat));
  const t = h('div', 'txt', '', c);
  h('b', '', r.name.toUpperCase(), t);
  h('span', 'mood', g.met ? MOOD_TEXT[moodOf(g.heat)] : `NEW RIVAL · ${r.nick}`, t);
  h('q', '', text, t);
  return t;
}

/** All five: who they are, how they feel, what beating them wins. */
export function rivals(app: App): Screen {
  return {
    id: 'rivals',
    enter(root) {
      const s = app.save.data;
      const panel = menus.page(root, app, 'RIVALS', () => this.back(), true);
      const lad = s.challenge;
      const at = TIERS.find((t) => t.stages.some((_v, k) => raceUnlocked(lad, t.tier, k + 1) && !lad.won.includes(raceId(t.tier, k + 1))));
      const ladder = button(panel, '', () => app.router.show(menus.challengeLadder(app)), { alt: true, cls: 'card wide ladder' });
      h('b', '', 'CHALLENGE LADDER', ladder);
      h('span', 'small', `${at ? `TIER ${at.tier} · ${at.name.toUpperCase()}` : ladderComplete(lad) ? 'LADDER COMPLETE' : 'OPEN'} · ${lad.won.length}/${TIERS.length * (TIERS[0]?.stages.length ?? 0)} RACES WON · Win a tier to open the next one.`, ladder);
      h('p', 'muted small', 'They remember what you do. Hit them or steal a win and they come after you. Race clean and they give you room.', panel);
      const list = h('div', 'rivals2 all', '', panel);
      for (const id of RIVAL_IDS) {
        const r = RIVALS[id];
        const g = s.grudges[id];
        const joined = hasJoined(id, s.races);
        const c = h('div', `rcard${joined ? '' : ' locked'}`, '', list);
        c.style.setProperty('--c', r.color);
        h('div', 'face', '', c).innerHTML = portrait(id, moodOf(g.heat));
        const t = h('div', 'txt', '', c);
        if (!joined) {
          const left = r.joins - s.races;
          h('b', '', '???', t);
          h('span', '', `Turns up after ${left} more race${left === 1 ? '' : 's'}.`, t);
          continue;
        }
        h('b', '', `${r.name.toUpperCase()} · ${r.nick}`, t);
        h('span', 'mood', `${g.met ? MOOD_TEXT[moodOf(g.heat)] : 'NOT MET YET'} · ${app.carName(r.carId).toUpperCase()}`, t);
        h('span', 'about', r.about, t);
        const bio = VOICES[id].bio;
        h('p', 'story', bio.story, t);
        for (const [k, text] of [['LIKES', bio.likes], ['HATES', bio.hates], ['SECRET', g.duelsWon > 0 ? bio.secret : `Beat ${r.name.split(' ')[0] ?? ''} in a duel to find out.`]] as const) {
          const p = h('p', `trait${k === 'SECRET' && g.duelsWon === 0 ? ' shut' : ''}`, '', t);
          h('em', '', k, p);
          p.append(text);
        }
        const won = isOwned(s.shop, r.prize);
        h('span', 'dprize', won ? `✓ YOU WON THE ${(shopItem(r.prize)?.name ?? '').toUpperCase()} DESIGN` : `DUEL PRIZE: ${(shopItem(r.prize)?.name ?? '').toUpperCase()} CAR DESIGN + ◆ ${CONFIG.grudge.duelCoins}`, t);
        if (g.duel) button(t, 'DUEL', () => app.preStage(app.duelPlan(id)));
        else {
          const n = beatsToDuel(g);
          h('span', 'mood', `FINISH AHEAD ${n} MORE TIME${n === 1 ? '' : 'S'} FOR A DUEL`, t);
        }
      }
    },
    exit() {},
    back() {
      app.showMain();
    },
  };
}
