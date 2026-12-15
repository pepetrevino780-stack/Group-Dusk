// Screen router (CLAUDE.md section 19): one current screen, at most one modal on top. Every
// screen has enter() / exit() / back(). Esc, gamepad B and on-screen back buttons call back().
// Menus work with mouse, keyboard (arrows + Enter + Esc), gamepad (D-pad / stick, A, B) and touch.
// While a "passive" screen (driving) is on top, arrows belong to the car, not to the menus.
import { CONFIG } from '../config';

export interface Screen {
  readonly id: string;
  /** Build the screen's DOM inside root (a fresh .gd-screen element). */
  enter(root: HTMLElement): void;
  exit(): void;
  back(): void;
  /** Driving: no spatial navigation, keys go to the game. */
  readonly passive?: boolean;
}

interface Layer {
  screen: Screen;
  root: HTMLElement;
}

const FOCUSABLE = 'button:not([disabled]), [data-nav]:not([disabled]), input:not([disabled]), select:not([disabled])';
const NAV_KEYS: Record<string, [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

export class Router {
  private readonly host: HTMLElement;
  private current: Layer | null = null;
  private modal: Layer | null = null;
  private readonly padPrev: boolean[] = [];
  private padAxisPrev = 0;
  private padRepeatAt = 0;
  /** While true (an ad is requested or playing) keys and pad input are ignored; the ad
   *  overlay blocks the pointer. */
  get blocked(): boolean {
    return this.isBlocked;
  }
  set blocked(on: boolean) {
    if (this.isBlocked && !on) this.syncPad(); // buttons held through the ad are not new presses
    this.isBlocked = on;
  }
  private isBlocked = false;
  /** UI sounds (set by the app once audio exists). */
  onMove: () => void = () => {};
  onBackSound: () => void = () => {};

  constructor(host: HTMLElement) {
    this.host = host;
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  get top(): Screen | null {
    return (this.modal ?? this.current)?.screen ?? null;
  }

  get screen(): Screen | null {
    return this.current?.screen ?? null;
  }

  get modalScreen(): Screen | null {
    return this.modal?.screen ?? null;
  }

  private mount(s: Screen, modal: boolean): Layer {
    const root = document.createElement('div');
    root.className = `gd-screen${modal ? ' modal' : ''}${s.passive ? ' passive' : ''}`;
    root.dataset['screen'] = s.id;
    this.host.appendChild(root);
    s.enter(root);
    return { screen: s, root };
  }

  private unmount(l: Layer | null): void {
    if (!l) return;
    l.screen.exit();
    l.root.remove();
  }

  /** Replace the current screen (closes any modal). */
  show(s: Screen): void {
    this.unmount(this.modal);
    this.modal = null;
    this.unmount(this.current);
    this.current = this.mount(s, false);
    this.syncPad();
    this.autofocus();
  }

  /** Open a modal over the current screen (never more than one). */
  openModal(s: Screen): void {
    this.unmount(this.modal);
    this.modal = this.mount(s, true);
    this.syncPad();
    this.autofocus();
  }

  closeModal(): void {
    this.unmount(this.modal);
    this.modal = null;
    this.syncPad();
    if (this.current && !this.current.screen.passive) this.autofocus();
  }

  back(): void {
    this.onBackSound();
    this.top?.back();
  }

  /** Focus the element marked data-autofocus, else the first focusable one. */
  autofocus(): void {
    const l = this.modal ?? this.current;
    if (!l || l.screen.passive) {
      (document.activeElement as HTMLElement | null)?.blur?.();
      return;
    }
    const pref = l.root.querySelector<HTMLElement>('[data-autofocus]:not([disabled])');
    (pref ?? l.root.querySelector<HTMLElement>(FOCUSABLE))?.focus({ preventScroll: true });
  }

  private onKey(e: KeyboardEvent): void {
    if (this.blocked) {
      e.preventDefault();
      return;
    }
    const l = this.modal ?? this.current;
    if (!l) return;
    if (e.code === 'Escape') {
      // Driving: InputManager.onPause handles Esc and marks the event handled when it opened
      // the pause menu, so the same press must not close that menu again here.
      if (l.screen.passive || e.defaultPrevented) return;
      e.preventDefault();
      if (!e.repeat) this.back();
      return;
    }
    if (l.screen.passive) return;
    if (e.code === 'KeyP' && l.screen.id === 'pause' && !e.defaultPrevented) {
      e.preventDefault(); // P toggles the pause menu (the press that opened it is defaultPrevented)
      if (!e.repeat) this.back();
      return;
    }
    const dir = NAV_KEYS[e.code];
    if (dir) {
      const t = e.target;
      if (t instanceof HTMLInputElement && t.type === 'range' && dir[1] === 0) return; // slider keys
      e.preventDefault();
      this.move(dir[0], dir[1]);
    } else if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      const f = document.activeElement;
      if (!(f instanceof HTMLElement) || !l.root.contains(f)) {
        e.preventDefault();
        this.autofocus();
      }
    }
  }

  /** Spatial navigation: nearest focusable in the direction (dx, dy). */
  move(dx: number, dy: number): void {
    const l = this.modal ?? this.current;
    if (!l) return;
    const items = Array.from(l.root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((e) => e.offsetParent !== null);
    if (items.length === 0) return;
    const cur = document.activeElement instanceof HTMLElement && l.root.contains(document.activeElement) ? document.activeElement : null;
    if (!cur) {
      this.autofocus();
      return;
    }
    const a = cur.getBoundingClientRect();
    const ax = a.left + a.width / 2;
    const ay = a.top + a.height / 2;
    let best: HTMLElement | null = null;
    let bestScore = Infinity;
    for (const it of items) {
      if (it === cur) continue;
      const b = it.getBoundingClientRect();
      const bx = b.left + b.width / 2;
      const by = b.top + b.height / 2;
      const along = (bx - ax) * dx + (by - ay) * dy;
      if (along <= 4) continue;
      const across = Math.abs((bx - ax) * dy) + Math.abs((by - ay) * dx);
      const score = along + across * 2.5;
      if (score < bestScore) {
        bestScore = score;
        best = it;
      }
    }
    if (best) {
      best.focus({ preventScroll: false });
      best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      this.onMove();
    }
  }

  private padState(): { pad: Gamepad | null } {
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : null;
    if (pads) for (const p of pads) if (p && p.connected) return { pad: p };
    return { pad: null };
  }

  /** Remember which buttons are already held, so a press that opened a screen does not act on it. */
  private syncPad(): void {
    const { pad } = this.padState();
    if (!pad) return;
    for (let i = 0; i < 16; i++) this.padPrev[i] = pad.buttons[i]?.pressed ?? false;
  }

  /** Called every render frame: gamepad menu navigation (edge-triggered, with repeat). */
  pollGamepad(nowS: number): void {
    const { pad } = this.padState();
    if (!pad || this.blocked) return;
    const l = this.modal ?? this.current;
    const pressed = (i: number): boolean => {
      const p = pad.buttons[i]?.pressed ?? false;
      const edge = p && !this.padPrev[i];
      this.padPrev[i] = p;
      return edge;
    };
    const a = pressed(0);
    const b = pressed(1);
    const start = pressed(9);
    const up = pressed(12);
    const down = pressed(13);
    const left = pressed(14);
    const right = pressed(15);
    if (!l || l.screen.passive) return; // driving: InputManager owns the pad
    if (b || start) {
      this.back();
      return;
    }
    if (a) {
      const f = document.activeElement;
      if (f instanceof HTMLElement && l.root.contains(f)) f.click();
      else this.autofocus();
      return;
    }
    if (up) this.move(0, -1);
    else if (down) this.move(0, 1);
    else if (left) this.move(-1, 0);
    else if (right) this.move(1, 0);
    // Left stick with repeat.
    const dz = CONFIG.input.deadzone * 3;
    const ax = pad.axes[0] ?? 0;
    const ay = pad.axes[1] ?? 0;
    const dir = Math.abs(ax) > Math.abs(ay) ? (Math.abs(ax) > dz ? (ax > 0 ? 2 : -2) : 0) : Math.abs(ay) > dz ? (ay > 0 ? 1 : -1) : 0;
    if (dir !== 0 && (dir !== this.padAxisPrev || nowS >= this.padRepeatAt)) {
      this.padRepeatAt = nowS + (dir !== this.padAxisPrev ? 0.4 : 0.15);
      if (dir === 1) this.move(0, 1);
      else if (dir === -1) this.move(0, -1);
      else if (dir === 2) this.move(1, 0);
      else this.move(-1, 0);
    }
    this.padAxisPrev = dir;
  }
}
