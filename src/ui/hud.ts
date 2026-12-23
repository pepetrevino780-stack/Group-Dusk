// Driving HUD (section 13.3): timer + CP counter top centre, road-ahead strip with pace-note icons
// (10 Hz canvas), pace-note cards, split delta (sign + arrow + colour, section 25), tacho arc with
// gear and speed bottom right, countdown. DOM text is only written when the value changes.
import './hud.css';
import { CONFIG } from '../config';
import type { PaceNote } from '../types';
import { formatDelta, formatTime } from '../game/medals';
import type { StageData } from '../stage/stageGen';

const HUD = CONFIG.hud;
const GLYPH: Record<PaceNote['dir'], string> = { L: '↰', R: '↱', S: '↑' };
const STRIP_STROKES = [
  [9, '#2b1055'],
  [5, '#fff4e0'],
] as const;
const EXTRA: Record<PaceNote['extras'][number], string> = { crest: 'CREST', jump: 'JUMP', narrows: 'NARROWS', dontCut: "DON'T CUT", long: 'LONG' };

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
  private rivalMarks: ReadonlyArray<{ x: number; z: number }> = [];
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
  private readonly strip: HTMLCanvasElement;
  private readonly sctx: CanvasRenderingContext2D;
  private stripAcc = 1;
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
  private stage: StageData | null = null;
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
    this.strip = el('canvas', 'panel strip', top);
    this.strip.width = 420;
    this.strip.height = 56;
    const sctx = this.strip.getContext('2d');
    if (!sctx) throw new Error('2D canvas unavailable');
    this.sctx = sctx;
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
    this.draftMsg = el('div', 'draft', this.root, 'SLIPSTREAM');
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

  /** Close to the track limits. */
  setLimitWarning(on: boolean): void {
    if (on === this.limitOn) return;
    this.limitOn = on;
    this.limitMsg.classList.toggle('on', on);
  }

  setDraft(on: boolean): void {
    if (on === this.draftOn) return;
    this.draftOn = on;
    this.draftMsg.classList.toggle('on', on);
  }

  /** Rival positions drawn on the road-ahead strip (array is read at 10 Hz, not copied). */
  setRivalMarks(pts: ReadonlyArray<{ x: number; z: number }>): void {
    this.rivalMarks = pts;
  }

  setStage(d: StageData): void {
    this.stage = d;
    this.notes = d.notes;
    this.stripAcc = 1;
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
    const kmh = Math.abs(car.speed) * 3.6;
    const shown = Math.round(this.units === 'mph' ? kmh * 0.621371 : kmh);
    if (shown !== this.lastSpeed) {
      this.lastSpeed = shown;
      this.speed.set(String(shown));
    }
    this.unit.set(this.units === 'mph' ? 'MPH' : 'KM/H');
    const gear = car.speed < -0.5 ? -1 : car.gear;
    if (gear !== this.lastGear) {
      this.lastGear = gear;
      this.gear.set(gear < 0 ? 'R' : String(gear));
    }
    if (!this.compact) this.drawTacho(car.rpmNorm);
    this.updateNotes(distM, car.speed);
    this.stripAcc += dt;
    if (this.stripAcc >= 1 / HUD.stripHz) {
      this.stripAcc = 0;
      this.drawStrip(car, distM);
    }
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

  private drawStrip(car: HudCar, distM: number): void {
    const g = this.sctx;
    const W = this.strip.width;
    const H = this.strip.height;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#1a1030d9';
    g.fillRect(0, 0, W, H);
    const d = this.stage;
    if (!d) return;
    const pad = 14;
    const ahead = HUD.stripAheadM;
    const sx = (W - pad * 2) / ahead;
    const sy = (H / 2 - 6) / CONFIG.hud.stripLateralM;
    this.sCar = car;
    this.sx = sx;
    this.sy = sy;
    this.sPad = pad;
    this.sH = H;
    // Find the first sample at distM (samples are ~1.5 m apart).
    let i0 = Math.max(0, Math.min(d.count - 1, Math.round(distM / CONFIG.stage.sampleM)));
    while (i0 > 0 && (d.dist[i0] ?? 0) > distM) i0--;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    for (const [w, c] of STRIP_STROKES) {
      g.lineWidth = w;
      g.strokeStyle = c;
      g.beginPath();
      let first = true;
      for (let i = i0; i < d.count; i += 2) {
        if ((d.dist[i] ?? 0) > distM + ahead) break;
        const x = this.px(d, i);
        const y = Math.max(4, Math.min(H - 4, this.py(d, i)));
        if (first) g.moveTo(x, y);
        else g.lineTo(x, y);
        first = false;
      }
      g.stroke();
    }
    // Gates (ticks) and pace-note icons on the strip.
    g.font = "12px 'Russo One', sans-serif";
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const gi of d.gates) {
      const s = d.dist[gi] ?? 0;
      if (s < distM || s > distM + ahead) continue;
      g.fillStyle = '#ffb04a';
      g.fillRect(this.px(d, gi) - 2, 4, 4, H - 8);
    }
    for (const n of this.notes) {
      if (n.distanceM < distM) continue;
      if (n.distanceM > distM + ahead) break;
      let i = Math.round(n.distanceM / CONFIG.stage.sampleM);
      i = Math.max(0, Math.min(d.count - 1, i));
      const x = this.px(d, i);
      const y = Math.max(12, Math.min(H - 12, this.py(d, i)));
      g.fillStyle = n.severity <= 2 ? '#ff5a8a' : n.severity <= 4 ? '#ffb04a' : '#fff4e0';
      g.fillRect(x - 13, y - 9, 26, 18);
      g.fillStyle = '#1a1030';
      g.fillText(`${GLYPH[n.dir]}${n.severity}`, x, y + 1);
    }
    // Rivals.
    for (const r of this.rivalMarks) {
      const c = this.sCar;
      const fwd = (r.x - c.x) * c.fx + (r.z - c.z) * c.fz;
      if (fwd < -4 || fwd > ahead) continue;
      const x = pad + fwd * sx;
      const y = Math.max(8, Math.min(H - 8, H / 2 + ((r.x - c.x) * -c.fz + (r.z - c.z) * c.fx) * sy));
      g.fillStyle = '#2de2e6';
      g.strokeStyle = '#1a1030';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x, y - 7);
      g.lineTo(x + 7, y);
      g.lineTo(x, y + 7);
      g.lineTo(x - 7, y);
      g.closePath();
      g.fill();
      g.stroke();
    }
    // Car marker.
    g.fillStyle = '#ff5a8a';
    g.beginPath();
    g.moveTo(pad + 7, H / 2);
    g.lineTo(pad - 5, H / 2 - 6);
    g.lineTo(pad - 5, H / 2 + 6);
    g.closePath();
    g.fill();
  }

  private sCar: HudCar = { x: 0, z: 0, fx: 1, fz: 0, speed: 0, gear: 1, rpmNorm: 0 };
  private sx = 1;
  private sy = 1;
  private sPad = 0;
  private sH = 0;

  /** Strip x of sample i: forward distance from the car. */
  private px(d: StageData, i: number): number {
    const c = this.sCar;
    return this.sPad + (((d.pos[i * 3] ?? 0) - c.x) * c.fx + ((d.pos[i * 3 + 2] ?? 0) - c.z) * c.fz) * this.sx;
  }

  /** Strip y of sample i: lateral offset (car's horizontal right = down). */
  private py(d: StageData, i: number): number {
    const c = this.sCar;
    return this.sH / 2 + (((d.pos[i * 3] ?? 0) - c.x) * -c.fz + ((d.pos[i * 3 + 2] ?? 0) - c.z) * c.fx) * this.sy;
  }

  dispose(): void {
    this.root.remove();
  }
}
