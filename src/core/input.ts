// Keyboard, gamepad and touch -> InputState (CLAUDE.md section 13.2).
// poll() is called ONLY from the fixed tick. Key taps between ticks are latched so they are
// never missed (edge flags are true for exactly one tick).
import { CONFIG } from '../config';
import type { InputState } from '../types';

const GAME_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyC', 'KeyE', 'KeyN', 'ShiftLeft', 'ShiftRight',
]);
const PREVENT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

export interface TouchControls {
  left: boolean;
  right: boolean;
  gas: boolean;
  brake: boolean;
  handbrake: boolean;
  nitro: boolean;
  /** Tilt steering -1..1, or null when tilt is off. */
  tilt: number | null;
  resetTap: boolean;
  cameraTap: boolean;
}

export function emptyInput(): InputState {
  return { steer: 0, throttle: 0, brake: 0, handbrake: false, resetPressed: false, cameraPressed: false, boost: false };
}

export function shapeAxis(x: number, deadzone: number): number {
  const a = Math.abs(x);
  if (a < deadzone) return 0;
  const n = (a - deadzone) / (1 - deadzone);
  return Math.sign(x) * n * n; // curve sign(x)*x*x
}

/** `quick`: x how fast a key turns the wheel (Sport). */
export function smoothDigital(cur: number, target: number, dt: number, quick = 1): number {
  const c = CONFIG.input;
  const returning = target === 0 || target * cur < 0;
  const rate = returning ? c.steerReturn : c.steerRampUp;
  const d = target - cur;
  const step = rate * quick * dt;
  return Math.abs(d) <= step ? target : cur + Math.sign(d) * step;
}

export class InputManager {
  readonly state: InputState = emptyInput();
  readonly touch: TouchControls = {
    left: false, right: false, gas: false, brake: false, handbrake: false, nitro: false, tilt: null, resetTap: false, cameraTap: false,
  };
  autoAccel = false;
  /** x how fast a key turns the wheel (CONFIG.easy.keys / CONFIG.sport.keys). */
  quick = 1;
  /** Escape / P / gamepad Start. Called from the DOM event (works while the loop is paused).
   *  P is there because Esc also leaves fullscreen on CrazyGames (their technical requirements
   *  suggest an extra pause key). Returns true when it opened the pause menu; the event is then
   *  marked handled
   *  (defaultPrevented) so the menu router does not treat the same key press as "back". */
  onPause: (() => boolean) | null = null;
  private readonly keys = new Set<string>();
  private readonly latched = new Set<string>();
  private digitalSteer = 0;
  private padPrev: boolean[] = [];
  private target: Window | null = null;

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (PREVENT.has(e.code)) e.preventDefault();
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (!e.repeat && this.onPause?.()) e.preventDefault();
      return;
    }
    if (!GAME_KEYS.has(e.code)) return;
    if (!e.repeat) this.latched.add(e.code);
    this.keys.add(e.code);
  };
  private readonly onKeyUp = (e: KeyboardEvent): void => {
    if (PREVENT.has(e.code)) e.preventDefault();
    this.keys.delete(e.code);
  };
  private readonly onBlur = (): void => this.clear();

  attach(target: Window): void {
    this.target = target;
    target.addEventListener('keydown', this.onKeyDown);
    target.addEventListener('keyup', this.onKeyUp);
    target.addEventListener('blur', this.onBlur);
  }

  detach(): void {
    if (!this.target) return;
    this.target.removeEventListener('keydown', this.onKeyDown);
    this.target.removeEventListener('keyup', this.onKeyUp);
    this.target.removeEventListener('blur', this.onBlur);
    this.target = null;
  }

  /** Clear all held keys (blur / alt-tab, pause, restart). */
  clear(): void {
    this.keys.clear();
    this.latched.clear();
    this.digitalSteer = 0;
    const t = this.touch;
    t.left = t.right = t.gas = t.brake = t.handbrake = t.nitro = t.resetTap = t.cameraTap = false;
    const s = this.state;
    s.steer = s.throttle = s.brake = 0;
    s.handbrake = s.resetPressed = s.cameraPressed = s.boost = false;
    // Buttons held right now (e.g. the Start press that closed the pause menu) are not new presses.
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : null;
    if (pads) {
      for (const p of pads) {
        if (!p || !p.connected) continue;
        for (let i = 0; i < 16; i++) this.padPrev[i] = p.buttons[i]?.pressed ?? false;
        break;
      }
    }
  }

  private down(code: string): boolean {
    return this.keys.has(code) || this.latched.has(code);
  }

  /** Called once per fixed tick. */
  poll(dt: number): InputState {
    const s = this.state;
    const t = this.touch;
    let padSteer = 0;
    let padThrottle = 0;
    let padBrake = 0;
    let padHandbrake = false;
    let padNitro = false;
    let padReset = false;
    let padCamera = false;
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : null;
    if (pads) {
      for (const p of pads) {
        if (!p || !p.connected) continue;
        const dz = CONFIG.input.deadzone;
        const ax = shapeAxis(p.axes[0] ?? 0, dz);
        if (Math.abs(ax) > Math.abs(padSteer)) padSteer = ax;
        padThrottle = Math.max(padThrottle, p.buttons[7]?.value ?? 0);
        padBrake = Math.max(padBrake, p.buttons[6]?.value ?? 0);
        padHandbrake = padHandbrake || (p.buttons[0]?.pressed ?? false);
        padNitro = padNitro || (p.buttons[1]?.pressed ?? false) || (p.buttons[5]?.pressed ?? false);
        const restart = p.buttons[3]?.pressed ?? false;
        const cam = p.buttons[2]?.pressed ?? false;
        const start = p.buttons[9]?.pressed ?? false;
        if (restart && !this.padPrev[3]) padReset = true;
        if (cam && !this.padPrev[2]) padCamera = true;
        if (start && !this.padPrev[9]) this.onPause?.();
        this.padPrev[3] = restart;
        this.padPrev[2] = cam;
        this.padPrev[9] = start;
        break; // first connected pad only
      }
    }

    const left = this.down('KeyA') || this.down('ArrowLeft') || t.left;
    const right = this.down('KeyD') || this.down('ArrowRight') || t.right;
    const digitalTarget = (right ? 1 : 0) - (left ? 1 : 0);
    this.digitalSteer = smoothDigital(this.digitalSteer, digitalTarget, dt, this.quick);
    let steer = this.digitalSteer;
    if (Math.abs(padSteer) > Math.abs(steer)) steer = padSteer;
    if (t.tilt !== null && Math.abs(t.tilt) > Math.abs(steer)) steer = t.tilt;
    s.steer = Math.max(-1, Math.min(1, steer));

    const keyBrake = this.down('KeyS') || this.down('ArrowDown') || t.brake;
    s.brake = Math.max(keyBrake ? 1 : 0, padBrake);
    const keyGas = this.down('KeyW') || this.down('ArrowUp') || t.gas;
    const auto = this.autoAccel && s.brake === 0 ? 1 : 0;
    s.throttle = Math.max(keyGas ? 1 : 0, padThrottle, auto);
    s.handbrake = this.down('Space') || padHandbrake || t.handbrake;
    s.boost = this.down('KeyE') || this.down('KeyN') || this.down('ShiftLeft') || this.down('ShiftRight') || padNitro || t.nitro;
    s.resetPressed = this.latched.has('KeyR') || padReset || t.resetTap;
    s.cameraPressed = this.latched.has('KeyC') || padCamera || t.cameraTap;
    this.latched.clear();
    t.resetTap = false;
    t.cameraTap = false;
    return s;
  }
}

/** Scripted input for tests / AI: same InputState shape, no DOM. */
export class ScriptedInput {
  readonly state: InputState = emptyInput();
  set(steer: number, throttle: number, brake = 0, handbrake = false, boost = false): InputState {
    const s = this.state;
    s.steer = steer;
    s.throttle = throttle;
    s.brake = brake;
    s.handbrake = handbrake;
    s.boost = boost;
    s.resetPressed = false;
    s.cameraPressed = false;
    return s;
  }
}
