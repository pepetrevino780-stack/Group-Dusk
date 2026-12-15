// Platform wrapper (CLAUDE.md section 11). `createPlatform()` (platform/crazy.ts) picks the
// CrazyGames SDK implementation when the SDK script loaded and is usable, else this local
// fallback (dev, ad blockers, other hosts). Shared rules live in BasePlatform:
// - gameplayStart / gameplayStop are never sent twice in a row;
// - an ad is never requested while gameplay is running (throws in dev: section 14, phase 7);
// - ad lifecycle hooks (mute + pause only once an ad really starts, per the CrazyGames docs).

import { CONFIG } from '../config';

export type DeviceType = 'desktop' | 'tablet' | 'mobile';

/** Called by the platform around a video ad. `started` fires only when an ad really plays. */
export interface AdHooks {
  started(): void;
  ended(): void;
}

export interface Platform {
  /** 'crazygames' / 'local' = SDK environment; 'fallback' = no usable SDK. */
  readonly kind: 'crazygames' | 'local' | 'fallback';
  init(): Promise<void>; // never throws
  loadingStart(): void;
  loadingStop(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  /** Between gameplayStart and gameplayStop. */
  readonly isPlaying: boolean;
  happytime(): void;
  midgameAd(): Promise<void>; // resolves when done or failed; never rejects
  rewardedAd(): Promise<boolean>; // true only if fully watched
  /** False once ads are known to be unavailable this session (ad blocker, ads disabled). */
  readonly adsAvailable: boolean;
  setAdHooks(hooks: AdHooks): void;
  /** Platform-forced mute (SDK `game.settings.muteAudio`); wins over in-game audio settings. */
  readonly muted: boolean;
  onMutedChange(cb: (muted: boolean) => void): void;
  /** Fill a visible container of exactly width x height CSS px. Resolves false on any error. */
  showBanner(containerId: string, width: number, height: number): Promise<boolean>;
  clearBanner(containerId: string): void;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  deviceType(): DeviceType;
  /** Phones and tablets get touch controls and the mobile layout. */
  isMobile(): boolean;
}

/** Best-effort device type without the SDK (never touch detection: laptops have touchscreens).
 *  `?device=mobile|tablet|desktop` forces it (testing). */
export function guessDeviceType(params: URLSearchParams | null): DeviceType {
  const forced = params?.get('device');
  if (forced === 'mobile' || forced === 'tablet' || forced === 'desktop') return forced;
  if (typeof navigator === 'undefined') return 'desktop';
  const nav = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
  if (nav.userAgentData?.mobile === true) return 'mobile';
  const ua = nav.userAgent ?? '';
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return 'tablet';
  if (/Mobi|iPhone|iPod|Android/i.test(ua)) return 'mobile';
  return 'desktop';
}

/** Little memory (navigator.deviceMemory, Chromium only, rounded: a 4 GB Chromebook reports 4):
 *  the first-run default is the low quality preset. The player can change it in Settings. */
export function isLowEndDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return typeof mem === 'number' && mem > 0 && mem <= CONFIG.device.lowEndMemoryGB;
}

/** localStorage in try/catch (private mode / iframes can throw), memory map as last resort. */
export class LocalStore {
  private readonly memory = new Map<string, string>();
  getItem(key: string): string | null {
    try {
      const v = globalThis.localStorage?.getItem(key);
      if (v !== undefined && v !== null) return v;
    } catch {
      /* fall through to memory */
    }
    return this.memory.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.memory.set(key, value);
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      /* quota / private mode: the memory copy keeps this session working */
    }
  }
}

export abstract class BasePlatform implements Platform {
  abstract readonly kind: Platform['kind'];
  protected readonly isDev: boolean;
  protected hooks: AdHooks | null = null;
  protected adsOk = true;
  protected mutedNow = false;
  private playing = false;
  private readonly mutedListeners: Array<(m: boolean) => void> = [];

  constructor(isDev: boolean) {
    this.isDev = isDev;
  }

  async init(): Promise<void> {
    /* nothing by default */
  }
  loadingStart(): void {}
  loadingStop(): void {}
  happytime(): void {}
  protected sendGameplay(_start: boolean): void {}

  gameplayStart(): void {
    if (this.playing) return; // never twice in a row
    this.playing = true;
    this.sendGameplay(true);
  }
  gameplayStop(): void {
    if (!this.playing) return;
    this.playing = false;
    this.sendGameplay(false);
  }
  get isPlaying(): boolean {
    return this.playing;
  }
  get adsAvailable(): boolean {
    return this.adsOk;
  }
  get muted(): boolean {
    return this.mutedNow;
  }
  setAdHooks(hooks: AdHooks): void {
    this.hooks = hooks;
  }
  onMutedChange(cb: (muted: boolean) => void): void {
    this.mutedListeners.push(cb);
  }
  protected setMuted(m: boolean): void {
    if (m === this.mutedNow) return;
    this.mutedNow = m;
    for (const cb of this.mutedListeners) cb(m);
  }

  /** Section 14 phase 7: no ad while a stage is running. Dev throws; prod refuses quietly. */
  protected assertNotDriving(): boolean {
    if (!this.playing) return true;
    if (this.isDev) throw new Error('Ad requested while gameplay is running');
    return false;
  }

  async midgameAd(): Promise<void> {
    if (!this.assertNotDriving()) return;
    await this.playAd('midgame');
  }
  async rewardedAd(): Promise<boolean> {
    if (!this.assertNotDriving()) return false;
    return this.playAd('rewarded');
  }
  /** Resolves true only when the ad finished. Must never reject. */
  protected abstract playAd(type: 'midgame' | 'rewarded'): Promise<boolean>;

  async showBanner(_containerId: string, _width: number, _height: number): Promise<boolean> {
    return false;
  }
  clearBanner(_containerId: string): void {}

  abstract getItem(key: string): string | null;
  abstract setItem(key: string, value: string): void;
  abstract deviceType(): DeviceType;
  isMobile(): boolean {
    return this.deviceType() !== 'desktop';
  }
}

/** No SDK: ads resolve at once (rewarded = watched in dev only, so prod shows no ad buttons). */
export class LocalPlatform extends BasePlatform {
  readonly kind = 'fallback' as const;
  private readonly store = new LocalStore();
  private readonly device: DeviceType;

  constructor(isDev: boolean, params: URLSearchParams | null = null) {
    super(isDev);
    this.adsOk = isDev;
    this.device = guessDeviceType(params);
  }

  protected async playAd(type: 'midgame' | 'rewarded'): Promise<boolean> {
    return type === 'rewarded' ? this.isDev : true;
  }
  getItem(key: string): string | null {
    return this.store.getItem(key);
  }
  setItem(key: string, value: string): void {
    this.store.setItem(key, value);
  }
  deviceType(): DeviceType {
    return this.device;
  }
}
