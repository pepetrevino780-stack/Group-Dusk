// Touch controls (CLAUDE.md sections 13.2 and 23), shown only on phones/tablets (platform device
// info, never touch detection) while a stage is being driven.
// - Pointer Events, tracked by pointerId, with pointer capture so a finger that slides from ◀ to
//   ▶ (or from BRAKE to GAS) switches control; pointercancel / lostpointercapture release it.
// - Bottom-left: ◀ ▶ (88 px). Bottom-right: GAS 104, BRAKE left of it 88, HANDBRAKE above GAS 72.
//   Top-right: CAMERA next to the HUD's PAUSE (56 px drawn, 64 px touch target).
// - Left-handed swaps the two sides; button size S/M/L scales the driving buttons.
// - Tilt steering (DeviceOrientationEvent; iOS asks permission from a tap in Settings) replaces
//   the ◀ ▶ buttons.
import { CONFIG } from '../config';
import type { TouchControls } from '../core/input';
import './touch.css';

const T = CONFIG.touch;

type Ctl = 'left' | 'right' | 'gas' | 'brake' | 'handbrake' | 'nitro';
const CTLS: readonly Ctl[] = ['left', 'right', 'gas', 'brake', 'handbrake', 'nitro'];

export interface TouchLayout {
  size: 'S' | 'M' | 'L';
  leftHanded: boolean;
  tilt: boolean;
}

function isCtl(v: string | undefined): v is Ctl {
  return v === 'left' || v === 'right' || v === 'gas' || v === 'brake' || v === 'handbrake' || v === 'nitro';
}

export class TouchPad {
  readonly root: HTMLDivElement;
  private readonly t: TouchControls;
  /** pointerId -> control under that finger (null: finger slid off every button). */
  private readonly owners = new Map<number, Ctl | null>();
  private readonly buttons = new Map<Ctl, HTMLButtonElement>();
  private readonly steerGroup: HTMLDivElement;
  private shown = false;
  private readonly tilt: TiltSteer;

  constructor(parent: HTMLElement, touch: TouchControls) {
    this.t = touch;
    this.tilt = new TiltSteer(touch);
    this.root = document.createElement('div');
    this.root.className = 'gd-touch';
    this.root.style.display = 'none';
    this.steerGroup = this.group('steer');
    this.add(this.steerGroup, 'left', '◀', 'Steer left');
    this.add(this.steerGroup, 'right', '▶', 'Steer right');
    const pedals = this.group('pedals');
    this.add(pedals, 'brake', 'BRAKE', 'Brake / reverse');
    this.add(pedals, 'gas', 'GAS', 'Accelerate');
    this.add(pedals, 'handbrake', 'HAND\nBRAKE', 'Handbrake');
    this.add(pedals, 'nitro', 'NITRO', 'Nitro boost');
    const cam = document.createElement('button');
    cam.type = 'button';
    cam.className = 'gd-btn alt tb-cam';
    cam.textContent = 'CAM';
    cam.tabIndex = -1;
    cam.setAttribute('aria-label', 'Change camera');
    cam.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.t.cameraTap = true;
    });
    this.root.appendChild(cam);
    this.root.addEventListener('pointerdown', this.onDown);
    this.root.addEventListener('pointermove', this.onMove);
    this.root.addEventListener('pointerup', this.onUp);
    this.root.addEventListener('pointercancel', this.onUp);
    this.root.addEventListener('lostpointercapture', this.onUp);
    parent.appendChild(this.root);
  }

  private group(cls: string): HTMLDivElement {
    const g = document.createElement('div');
    g.className = `tg ${cls}`;
    this.root.appendChild(g);
    return g;
  }

  private add(parent: HTMLElement, ctl: Ctl, label: string, aria: string): void {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `tb tb-${ctl}`;
    b.dataset['ctl'] = ctl;
    b.textContent = label;
    b.tabIndex = -1;
    b.setAttribute('aria-label', aria);
    parent.appendChild(b);
    this.buttons.set(ctl, b);
  }

  /** Button sizes, sides and tilt from Settings. */
  setLayout(l: TouchLayout): void {
    const k = T.sizeScale[l.size];
    const st = this.root.style;
    const px = (v: number): string => `${Math.max(T.minHitPx, Math.round(v * k))}px`;
    st.setProperty('--tb-steer', px(T.steerPx));
    st.setProperty('--tb-gas', px(T.gasPx));
    st.setProperty('--tb-brake', px(T.brakePx));
    st.setProperty('--tb-nitro', px(T.nitroPx));
    st.setProperty('--tb-hand', px(T.handbrakePx));
    st.setProperty('--tb-small', `${T.smallPx}px`);
    st.setProperty('--tb-hit', `${T.minHitPx}px`);
    st.setProperty('--tb-gap', `${T.gapPx}px`);
    st.setProperty('--tb-edge', `${T.edgePx}px`);
    this.root.classList.toggle('lefty', l.leftHanded);
    this.steerGroup.style.display = l.tilt ? 'none' : '';
    if (l.tilt) this.tilt.enable();
    else this.tilt.disable();
  }

  /** Shown only while driving (not paused, not on the finish screen). Hiding releases every
   *  finger so nothing stays pressed. */
  setVisible(on: boolean): void {
    if (on === this.shown) return;
    this.shown = on;
    this.root.style.display = on ? '' : 'none';
    if (!on) {
      this.owners.clear();
      this.sync();
    }
  }

  private ctlAt(x: number, y: number): Ctl | null {
    const el = document.elementFromPoint(x, y);
    const b = el instanceof HTMLElement ? el.closest<HTMLElement>('[data-ctl]') : null;
    if (!b || !this.root.contains(b)) return null;
    const c = b.dataset['ctl'];
    return isCtl(c) ? c : null;
  }

  private readonly onDown = (e: PointerEvent): void => {
    const b = e.target instanceof HTMLElement ? e.target.closest<HTMLElement>('[data-ctl]') : null;
    const c = b?.dataset['ctl'];
    if (!b || !isCtl(c)) return;
    e.preventDefault();
    try {
      b.setPointerCapture(e.pointerId); // mouse too (touch has implicit capture)
    } catch {
      /* pointer already gone */
    }
    this.owners.set(e.pointerId, c);
    this.sync();
  };

  private readonly onMove = (e: PointerEvent): void => {
    if (!this.owners.has(e.pointerId)) return;
    const c = this.ctlAt(e.clientX, e.clientY);
    if (this.owners.get(e.pointerId) === c) return;
    this.owners.set(e.pointerId, c);
    this.sync();
  };

  private readonly onUp = (e: PointerEvent): void => {
    if (!this.owners.delete(e.pointerId)) return;
    this.sync();
  };

  private sync(): void {
    const t = this.t;
    t.left = t.right = t.gas = t.brake = t.handbrake = t.nitro = false;
    for (const c of this.owners.values()) if (c) t[c] = true;
    for (const c of CTLS) this.buttons.get(c)?.classList.toggle('on', t[c]);
  }

  dispose(): void {
    this.tilt.disable();
    this.root.remove();
  }
}

/** iOS 13+ needs a permission prompt from a user gesture before orientation events arrive.
 *  Resolves true where no permission is needed. */
export async function requestTiltPermission(): Promise<boolean> {
  if (typeof DeviceOrientationEvent === 'undefined') return false;
  const ctor = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
  if (typeof ctor.requestPermission !== 'function') return true;
  try {
    return (await ctor.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}

/** Device tilt -> touch.tilt (-1..1). Landscape: the device's beta axis runs along the screen
 *  width, so turning the phone like a steering wheel changes beta; the sign flips between the two
 *  landscape orientations. */
export class TiltSteer {
  private readonly t: TouchControls;
  private on = false;

  constructor(t: TouchControls) {
    this.t = t;
  }

  private readonly onOrient = (e: DeviceOrientationEvent): void => {
    const beta = e.beta ?? 0;
    const gamma = e.gamma ?? 0;
    const angle = screenAngle();
    const deg = angle === 90 ? beta : angle === 270 ? -beta : angle === 180 ? -gamma : gamma;
    const a = Math.abs(deg);
    const n = a <= T.tiltDeadDeg ? 0 : Math.min(1, (a - T.tiltDeadDeg) / (T.tiltMaxDeg - T.tiltDeadDeg));
    this.t.tilt = Math.sign(deg) * n;
  };

  enable(): void {
    if (this.on || typeof window === 'undefined') return;
    this.on = true;
    this.t.tilt = 0;
    window.addEventListener('deviceorientation', this.onOrient);
  }

  disable(): void {
    if (!this.on) return;
    this.on = false;
    window.removeEventListener('deviceorientation', this.onOrient);
    this.t.tilt = null;
  }
}

function screenAngle(): number {
  const so = typeof screen !== 'undefined' ? screen.orientation : undefined;
  let a = typeof so?.angle === 'number' ? so.angle : 0;
  if (!so) {
    const legacy = (window as unknown as { orientation?: number }).orientation; // older iOS Safari
    if (typeof legacy === 'number') a = legacy;
  }
  return ((a % 360) + 360) % 360;
}
