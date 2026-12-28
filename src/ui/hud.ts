// Driving HUD (section 13.3): timer + CP counter top centre, race map (minimap.ts), pace-note
// cards, split delta (sign + arrow + colour, section 25), tacho arc with
// gear and speed bottom right, countdown. DOM text is only written when the value changes.
import './hud.css';
import { DriftHud } from './driftHud';
import { Minimap } from './minimap';
import { CONFIG } from '../config';
import type { PaceNote } from '../types';
import { formatDelta, formatTime } from '../game/medals';
import type { StageData } from '../stage/stageGen';

const HUD = CONFIG.hud;
const GLYPH: Record<PaceNote['dir'], string> = { L: '↰', R: '↱', S: '↑' };
const EXTRA: Record<PaceNote['extras'][number], string> = { crest: 'CREST', jump: 'JUMP', narrows: 'NARROWS', dontCut: "DON'T CUT", long: 'LONG', tightens: 'TIGHTENS', opens: 'OPENS', bridge: 'BRIDGE', tunnel: 'TUNNEL', water: 'WATER' };

export interface HudCar {
  x: number;
  z: number;
  /** Horizontal forward unit vector. */
  fx: number;
  fz: number;
  speed: number;
  gear: number;
  rpmNorm: number;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (text) e.textContent = text;
  parent.appendChild(e);
  return e;
}

class Text {
  private readonly e: HTMLElement;
  private last = '';
  constructor(e: HTMLElement) {
    this.e = e;
  }
  set(v: string): void {
    if (v !== this.last) {
      this.e.textContent = v;
      this.last = v;
    }
  }
}

export class Hud {
  readonly root: HTMLDivElement;
  private readonly timer: Text;
  private readonly posPanel: HTMLDivElement;
  private readonly posText: Text;
  private readonly posTotal: Text;
  private readonly gap: HTMLDivElement;
  private readonly gapText: Text;
  private posShown = false;
  /** Pause button (top right). */
  onPause: (() => void) | null = null;
  private readonly cpLabel: Text;
  private readonly cpValue: Text;
  private readonly split: HTMLDivElement;
  private readonly top: HTMLDivElement;
  private readonly head: HTMLDivElement;
  private compact = false;
  private readonly splitArrow: Text;
  private readonly splitValue: Text;
  private splitUntil = 0;
  readonly map: Minimap;
  readonly drift: DriftHud;
  private readonly bonus: HTMLDivElement;
  private readonly bonusLead: Text;
  private readonly bonusCleanEl: HTMLSpanElement;
  private readonly bonusClean: Text;
  private readonly noteEls: Array<{ box: HTMLDivElement; glyph: Text; sev: Text; extra: Text; note: PaceNote | null }> = [];
  private readonly tachoCanvas: HTMLCanvasElement;
  private readonly tctx: CanvasRenderingContext2D;
  private tachoStep = -1;
  private readonly gear: Text;
  private readonly speed: Text;
  private readonly unit: Text;
  private readonly countdown: HTMLDivElement;
  private readonly legacy: HTMLDivElement;
  private readonly respawnMsg: HTMLDivElement;
  private readonly call: HTMLDivElement;
  private readonly draftMsg: HTMLDivElement;
  private readonly draftFill: HTMLElement;
  private draftPct = -1;
  private readonly limitMsg: HTMLDivElement;
  private limitOn = false;
  private draftOn = false;
  private readonly catchMsg: HTMLDivElement;
  private catchOn = false;
  private readonly dmgBox: HTMLDivElement;
  private readonly dmgFx: HTMLDivElement;
  private readonly nitroBox: HTMLDivElement;
  private readonly nitroFill: HTMLElement;
  private nitroStep = -1;
  private readonly hintEl: HTMLDivElement;
  private hintUntil = 0;
  private respawnUntil = 0;
  private notes: readonly PaceNote[] = [];
  units: 'kmh' | 'mph' = 'kmh';
  private clock = 0;
  private lastSpeed = -1;
  private lastGear = 0;
  private lastTimeMs = -1;

  constructor(parent: HTMLElement) {
    this.root = el('div', 'hud', parent);
    const top = el('div', 'top', this.root);
    this.top = top;
    this.head = el('div', 'head', top);
    const board = el('div', 'board', this.head);
    this.posPanel = el('div', 'panel pos', board);
    this.posText = new Text(el('b', '', this.posPanel, 'P1'));
    this.posTotal = new Text(el('span', '', this.posPanel, '/2'));
    this.posPanel.style.display = 'none';
    this.timer = new Text(el('div', 'panel timer', board, '0:00.000'));
    const cp = el('div', 'panel cp', board);
    this.cpLabel = new Text(el('span', '', cp, 'CP'));
    this.cpValue = new Text(el('b', '', cp, '0/0'));
    this.map = new Minimap(this.root);
    this.drift = new DriftHud(this.root);
    this.bonus = el('div', 'panel bonus', top);
    this.bonusLead = new Text(el('span', 'lead', this.bonus));
    this.bonusCleanEl = el('span', 'clean', this.bonus);
    this.bonusClean = new Text(this.bonusCleanEl);
    this.gap = el('div', 'panel gap', board);
    this.gapText = new Text(this.gap);
    this.gap.style.display = 'none';
    this.split = el('div', 'panel split', top);
    this.splitArrow = new Text(el('span', 'arrow', this.split));
    this.splitValue = new Text(el('span', '', this.split));
    const notes = el('div', 'notes', this.root);
    for (let i = 0; i < CONFIG.pace.maxVisible; i++) {
      const box = el('div', `panel note${i === 0 ? ' first' : ''}`, notes);
      const line = el('div', '', box);
      const glyph = new Text(el('span', 'glyph', line));
      const sev = new Text(el('span', 'sev', line));
      const extra = new Text(el('div', 'extra', box));
      this.noteEls.push({ box, glyph, sev, extra, note: null });
    }
    const tacho = el('div', 'tacho', this.root);
    this.tachoCanvas = el('canvas', '', tacho);
    this.tachoCanvas.width = 190;
    this.tachoCanvas.height = 170;
    const tctx = this.tachoCanvas.getContext('2d');
    if (!tctx) throw new Error('2D canvas unavailable');
    this.tctx = tctx;
    this.gear = new Text(el('div', 'gear', tacho, '1'));
    const sp = el('div', 'speed', tacho);
    this.speed = new Text(el('b', '', sp, '0'));
    this.unit = new Text(el('small', '', sp, 'KM/H'));
    this.countdown = el('div', 'countdown', this.root);
    this.legacy = el('div', 'legacy', this.root);
    this.nitroBox = el('div', 'panel nitro', this.root);
    el('span', '', this.nitroBox, 'NITRO');
    const bar = el('div', 'bar', this.nitroBox);
    this.nitroFill = el('i', '', bar);
    this.hintEl = el('div', 'panel hint', this.root);
    this.call = el('div', 'call', this.root);
    this.draftMsg = el('div', 'draft', this.root);
    el('span', '', this.draftMsg, 'SLIPSTREAM');
    this.draftFill = el('i', '', el('div', 'bar', this.draftMsg));
    this.catchMsg = el('div', 'catch', this.root, '▲ CATCH-UP BOOST');
    this.dmgBox = el('div', 'panel dmg', this.root);
    // Top view, nose up: our own simple outline.
    this.dmgBox.insertAdjacentHTML(
      'afterbegin',
      `<svg viewBox="0 0 64 112" aria-hidden="true">
        <rect x="7" y="22" width="7" height="18" rx="2" class="tyre"/><rect x="50" y="22" width="7" height="18" rx="2" class="tyre"/>
        <rect x="7" y="76" width="7" height="18" rx="2" class="tyre"/><rect x="50" y="76" width="7" height="18" rx="2" class="tyre"/>
        <path d="M14 12H50V101H14Z" class="body"/>
        <path data-p="bumperF" d="M14 3Q32 -1 50 3L51 10H13Z"/>
        <path data-p="hood" d="M16 13H48L46 40H18Z"/>
        <path d="M18 43H46L43 53H21Z" class="glass"/><rect x="21" y="55" width="22" height="24" class="roof"/><path d="M21 81H43L46 90H18Z" class="glass"/>
        <path data-p="doorL" d="M12 44L18 46V78L12 80Z"/><path data-p="doorR" d="M52 44L46 46V78L52 80Z"/>
        <path data-p="bumperR" d="M13 102H51L50 109Q32 112 14 109Z"/>
        <path data-p="engine" d="M26 19H38V23H42V31H38V34H26V31H22V23H26Z"/>
      </svg>`,
    );
    this.dmgFx = el('div', 'fx', this.dmgBox, 'NO DAMAGE');
    this.limitMsg = el('div', 'limit', this.root, 'TURN BACK TO THE ROAD');
    this.respawnMsg = el('div', 'panel respawn', this.root, 'RESPAWNED AT LAST CHECKPOINT');
    const pause = el('button', 'gd-btn alt hud-pause', this.root, 'II');
    pause.type = 'button';
    pause.title = 'Pause (Esc / P)';
    pause.setAttribute('aria-label', 'Pause');
    pause.tabIndex = -1;
    pause.addEventListener('click', () => this.onPause?.());
  }

  /** Race position (Challenge duels / heats). total 0 hides the panel. gap: text such as "+1.2". */
  setPosition(pos: number, total: number, gapLabel: string): void {
    const show = total > 0;
    if (show !== this.posShown) {
      this.posShown = show;
      this.posPanel.style.display = show ? '' : 'none';
      this.gap.style.display = show ? '' : 'none';
    }
    if (!show) return;
    this.posText.set(`P${pos}`);
    this.posTotal.set(`/${total}`);
    this.gapText.set(gapLabel);
  }

  /** Big short message: a place gained or lost. */
  callOut(text: string, good: boolean): void {
    const c = this.call;
    c.textContent = text;
    c.classList.toggle('bad', !good);
    c.classList.remove('on');
    void c.offsetWidth; // restart the CSS animation
    c.classList.add('on');
  }

  /** Nitro tank 0..1 (redrawn only when it changes visibly). */
  setNitro(level: number, burning: boolean, usable: boolean): void {
    const step = Math.round(level * 50) * 4 + (burning ? 2 : 0) + (usable ? 1 : 0);
    if (step === this.nitroStep) return;
    this.nitroStep = step;
    this.nitroFill.style.width = `${Math.round(level * 50) * 2}%`;
    this.nitroBox.classList.toggle('burn', burning);
    this.nitroBox.classList.toggle('low', !usable);
  }

  /** One helpful line at the bottom for a few seconds. */
  hint(text: string, seconds: number): void {
    this.hintEl.textContent = text;
    this.hintEl.classList.toggle('on', text !== '');
    this.hintUntil = this.clock + seconds;
  }

  /** Part levels 0 (fine) .. 4 (nearly gone), 5 = torn off; engine damage 0..1; effect lines. */
  setDamage(parts: Readonly<Record<string, number>>, engine: number, effects: readonly string[]): void {
    for (const p of Array.from(this.dmgBox.querySelectorAll<SVGElement>('[data-p]'))) {
      const id = p.dataset['p'] ?? '';
      p.setAttribute('class', `d${id === 'engine' ? Math.min(4, Math.ceil(engine * 5 - 0.25)) : (parts[id] ?? 0)}`);
    }
    this.dmgFx.replaceChildren();
    for (const t of effects) el('div', '', this.dmgFx, t);
    this.dmgBox.classList.toggle('hurt', engine > 0.05 || Object.values(parts).some((v) => v > 0));
  }

  setCatchUp(on: boolean): void {
    if (on === this.catchOn) return;
    this.catchOn = on;
    this.catchMsg.classList.toggle('on', on);
  }

  /** A boost has just come on: one beat of the words. */
  pulseCatchUp(): void {
    this.catchMsg.classList.remove('go');
    void this.catchMsg.offsetWidth; // starts the animation over
    this.catchMsg.classList.add('go');
  }

  /** Close to the track limits. */
  setLimitWarning(on: boolean): void {
    if (on === this.limitOn) return;
    this.limitOn = on;
    this.limitMsg.classList.toggle('on', on);
  }

  /** Slipstream: shown while it pulls, with how much of it there is (0..1). */
  setDraft(on: boolean, level: number): void {
    const pct = Math.round(level * 20) * 5;
    if (pct !== this.draftPct) {
      this.draftPct = pct;
      this.draftFill.style.transform = `scaleX(${pct / 100})`;
      this.draftMsg.classList.toggle('full', pct >= 100);
      this.draftMsg.style.setProperty('--in', String(0.4 + (0.6 * pct) / 100)); // comes in with the tow
    }
    if (on === this.draftOn) return;
    this.draftOn = on;
    this.draftMsg.classList.toggle('on', on);
  }

  /** Coins being earned right now: seconds in front and the clean run. null hides the panel. */
  setBonus(lead: number | null, clean: number, stillClean: boolean): void {
    this.bonus.style.display = lead === null ? 'none' : '';
    if (lead === null) return;
    this.bonusLead.set(`LEADING +◆${lead}`);
    this.bonusClean.set(stillClean ? `NO CRASH +◆${clean}` : 'NO CRASH: LOST');
    this.bonusCleanEl.classList.toggle('lost', !stillClean);
  }

  setStage(d: StageData): void {
    this.notes = d.notes;
    this.map.setStage(d);
  }

  setColorBlind(on: boolean): void {
    this.root.classList.toggle('cb', on);
  }

  setTextScale(pct: 100 | 125): void {
    this.root.style.setProperty('--hud-scale', String(pct / 100));
  }

  /** Mobile layout (section 23): smaller timer, split under the timer, speed number top right
   *  next to pause, tacho hidden (not drawn). */
  setCompact(on: boolean): void {
    if (on === this.compact) return;
    this.compact = on;
    this.root.classList.toggle('compact', on);
    if (on) this.head.appendChild(this.split);
    else this.top.appendChild(this.split);
    this.tachoStep = -1;
  }

  setVisible(on: boolean): void {
    this.root.style.display = on ? '' : 'none';
  }

  setLegacyGhost(on: boolean): void {
    this.legacy.textContent = on ? 'GHOST: LEGACY' : '';
  }

  setTime(ms: number): void {
    if (ms === this.lastTimeMs) return;
    this.lastTimeMs = ms;
    this.timer.set(formatTime(ms));
  }

  setCheckpoint(passed: number, total: number, lap = 0, laps = 1): void {
    if (laps > 1) {
      this.cpLabel.set('LAP');
      this.cpValue.set(`${Math.min(lap + 1, laps)}/${laps}`);
    } else {
      this.cpLabel.set('CP');
      this.cpValue.set(`${passed}/${total}`);
    }
  }

  /** Split delta vs PB (ms): negative = ahead. Shown for splitShowS. */
  showSplit(deltaMs: number): void {
    const ahead = deltaMs <= 0;
    this.split.classList.toggle('ahead', ahead);
    this.split.classList.toggle('behind', !ahead);
    this.splitArrow.set(ahead ? '▼' : '▲');
    this.splitValue.set(formatDelta(deltaMs));
    this.split.classList.add('on');
    this.splitUntil = this.clock + CONFIG.race.splitShowS;
  }

  showCountdown(n: number): void {
    const c = this.countdown;
    c.textContent = n > 0 ? String(n) : 'GO';
    c.classList.toggle('go', n === 0);
    c.classList.remove('on');
    void c.offsetWidth; // restart the CSS animation
    c.classList.add('on');
  }

  showRespawn(outOfBounds = false): void {
    this.respawnMsg.textContent = outOfBounds ? 'OUT OF BOUNDS · BACK TO LAST CHECKPOINT' : 'RESPAWNED AT LAST CHECKPOINT';
    this.respawnMsg.classList.add('on');
    this.respawnUntil = this.clock + 1.5;
  }

  /** Called every render frame with real dt. */
  update(dt: number, car: HudCar, distM: number): void {
    this.clock += dt;
    if (this.hintUntil > 0 && this.clock > this.hintUntil) {
      this.hintEl.classList.remove('on');
      this.hintUntil = 0;
    }
    if (this.splitUntil > 0 && this.clock > this.splitUntil) {
      this.split.classList.remove('on');
      this.splitUntil = 0;
    }
    if (this.respawnUntil > 0 && this.clock > this.respawnUntil) {
      this.respawnMsg.classList.remove('on');
      this.respawnUntil = 0;
    }
    const kmh = Math.abs(car.speed) * 3.6 * CONFIG.hud.speedShown;
    const shown = Math.round(this.units === 'mph' ? kmh * 0.621371 : kmh);
    if (shown !== this.lastSpeed) {
      this.lastSpeed = shown;
      this.speed.set(String(shown));
    }
    this.unit.set(this.units === 'mph' ? 'MPH' : 'KM/H');
    const gear = car.gear;
    if (gear !== this.lastGear) {
      this.lastGear = gear;
      this.gear.set(gear < 0 ? 'R' : String(gear));
    }
    if (!this.compact) this.drawTacho(car.rpmNorm);
    this.updateNotes(distM, car.speed);
  }

  private updateNotes(distM: number, speed: number): void {
    const P = CONFIG.pace;
    const ahead = Math.max(P.minLeadM, Math.abs(speed) * P.leadS);
    let c = 0;
    for (const note of this.notes) {
      if (note.distanceM < distM - P.keepAfterM) continue;
      if (note.distanceM > distM + ahead || c >= this.noteEls.length) break;
      const slot = this.noteEls[c];
      c++;
      if (!slot || slot.note === note) continue;
      slot.note = note;
      slot.glyph.set(GLYPH[note.dir]);
      slot.sev.set(String(note.severity));
      slot.extra.set(note.extras.map((x) => EXTRA[x]).join(' '));
      // Red: brake hard. Orange: brake. Yellow: lift. Green: flat out
      slot.box.dataset['go'] = note.severity <= 1 ? 'stop' : note.severity <= 3 ? 'brake' : note.severity === 4 ? 'lift' : 'flat';
      slot.box.classList.add('on');
    }
    for (let i = c; i < this.noteEls.length; i++) {
      const slot = this.noteEls[i];
      if (slot && slot.note) {
        slot.note = null;
        slot.box.classList.remove('on');
      }
    }
  }

  /** Tutorial step 3: highlight the first visible note card. */
  pulseNote(): void {
    const b = this.noteEls[0]?.box;
    if (!b) return;
    b.classList.remove('pulse');
    void b.offsetWidth;
    b.classList.add('pulse');
  }

  private drawTacho(rpm: number): void {
    const step = Math.round(Math.max(0, Math.min(1, rpm)) * HUD.tachoSteps);
    if (step === this.tachoStep) return;
    this.tachoStep = step;
    const g = this.tctx;
    const cx = 95;
    const cy = 90;
    const r = 70;
    const a0 = Math.PI * 0.8;
    const a1 = Math.PI * 2.2;
    g.clearRect(0, 0, 190, 170);
    g.lineWidth = 14;
    g.lineCap = 'butt';
    g.strokeStyle = '#1a1030d9';
    g.beginPath();
    g.arc(cx, cy, r, a0, a1);
    g.stroke();
    const f = step / HUD.tachoSteps;
    const segs = 16;
    for (let i = 0; i < segs; i++) {
      const s = i / segs;
      if (s >= f) break;
      g.strokeStyle = s > 0.82 ? '#ff5a8a' : s > 0.6 ? '#ffb04a' : '#fff4e0';
      g.beginPath();
      g.arc(cx, cy, r, a0 + (a1 - a0) * s, a0 + (a1 - a0) * (s + 1 / segs) - 0.03);
      g.stroke();
    }
    g.lineWidth = 3;
    g.strokeStyle = '#ffb04a';
    g.beginPath();
    g.arc(cx, cy, r + 10, a0, a1);
    g.stroke();
  }

  dispose(): void {
    this.root.remove();
  }
}
