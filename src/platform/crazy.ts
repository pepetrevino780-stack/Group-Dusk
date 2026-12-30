// CrazyGames HTML5 SDK v3 implementation of Platform (CLAUDE.md section 11).
// Every name below was checked against docs.crazygames.com (sdk/intro, sdk/game,
// sdk/video-ads, sdk/banners, sdk/data, sdk/user) and the live crazygames-sdk-v3.js on
// 2026-12-15; differences from the spec are in NOTES.md (phase 7). The SDK script is loaded by
// index.html; when it is missing (ad blocker, offline) or its environment is not 'local' /
// 'crazygames', createPlatform() returns the LocalPlatform fallback.
import { CONFIG } from '../config';
import { BasePlatform, LocalPlatform, LocalStore, guessDeviceType, type DeviceType, type Platform } from './platform';

/** Error shape of the v3 SDK: always a code and a message. */
interface SdkError {
  code?: string;
  message?: string;
}
export interface AdCallbacks {
  adStarted: () => void;
  adFinished: () => void;
  adError: (error: SdkError) => void;
}
export interface GameSettings {
  muteAudio?: boolean;
  disableChat?: boolean;
}
/** The parts of window.CrazyGames.SDK this game uses (v3). */
export interface CrazySdk {
  init(): Promise<void>;
  readonly environment: string; // 'uninitialized' | 'local' | 'crazygames' | 'disabled'
  game: {
    loadingStart(): void;
    loadingStop(): void;
    gameplayStart(): void;
    gameplayStop(): void;
    happytime(): void;
    readonly settings?: GameSettings;
    addSettingsChangeListener(listener: (s: GameSettings) => void): void;
  };
  ad: {
    requestAd(type: 'midgame' | 'rewarded', callbacks: AdCallbacks): Promise<void> | void;
    hasAdblock(): Promise<boolean>;
  };
  banner: {
    requestBanner(opts: { id: string; width: number; height: number }): Promise<void>;
    clearBanner(id: string): void;
  };
  data: {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
  };
  user: {
    readonly systemInfo?: { device?: { type?: string } };
  };
}

function findSdk(): CrazySdk | null {
  const w = globalThis as unknown as { CrazyGames?: { SDK?: CrazySdk } };
  return w.CrazyGames?.SDK ?? null;
}

/** Ad error codes after which ads stay off for the session (no dead ad buttons, per the ad
 *  requirements). 'unfilled', 'adCooldown' and 'other' are temporary. */
const ADS_OFF_CODES = new Set(['adsDisabled', 'adblock']);

export class CrazyPlatform extends BasePlatform {
  readonly kind: 'crazygames' | 'local';
  private readonly sdk: CrazySdk;
  private readonly local = new LocalStore();
  private dataOk = true;
  private readonly device: DeviceType;
  private adPending = false;

  constructor(sdk: CrazySdk, isDev: boolean, params: URLSearchParams | null) {
    super(isDev);
    this.sdk = sdk;
    this.kind = sdk.environment === 'crazygames' ? 'crazygames' : 'local';
    const t = sdk.user.systemInfo?.device?.type;
    const forced = params?.get('device');
    this.device = forced === 'mobile' || forced === 'tablet' || forced === 'desktop'
      ? forced
      : t === 'mobile' || t === 'tablet' || t === 'desktop' ? t : guessDeviceType(null);
    this.mutedNow = sdk.game.settings?.muteAudio === true;
    this.safe(() => sdk.game.addSettingsChangeListener((s) => this.setMuted(s.muteAudio === true)));
    if (!CONFIG.ads.on) {
      this.adsOk = false;
      return;
    }
    // Adblock detection can take up to ~5 s: never block boot on it.
    this.safe(() => {
      this.sdk.ad.hasAdblock().then((b) => {
        if (b) this.adsOk = false;
      }, () => {});
    });
  }

  private safe(f: () => void): void {
    try {
      f();
    } catch (e) {
      if (this.isDev) console.warn('[platform]', e);
    }
  }

  override loadingStart(): void {
    this.safe(() => this.sdk.game.loadingStart());
  }
  override loadingStop(): void {
    this.safe(() => this.sdk.game.loadingStop());
  }
  protected override sendGameplay(start: boolean): void {
    this.safe(() => (start ? this.sdk.game.gameplayStart() : this.sdk.game.gameplayStop()));
  }
  override happytime(): void {
    this.safe(() => this.sdk.game.happytime());
  }

  protected playAd(type: 'midgame' | 'rewarded'): Promise<boolean> {
    if (this.adPending) return Promise.resolve(false); // the SDK refuses overlapping requests too
    this.adPending = true;
    return new Promise<boolean>((resolve) => {
      let started = false;
      let done = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const finish = (ok: boolean): void => {
        if (done) return; // guard against double callbacks
        done = true;
        if (timer !== null) clearTimeout(timer);
        this.adPending = false;
        if (started) this.hooks?.ended();
        resolve(ok);
      };
      // An ad that never starts (broken SDK, lost message) must not block the UI forever.
      timer = setTimeout(() => {
        if (!started) finish(false);
      }, CONFIG.ads.startTimeoutS * 1000);
      const callbacks: AdCallbacks = {
        adStarted: () => {
          if (done || started) return;
          started = true;
          this.gameplayStop(); // already stopped in menus; guarded against repeats
          this.hooks?.started();
        },
        adFinished: () => finish(true),
        // Rewarded ads must always pass adError, or the SDK reports errors as adFinished.
        adError: (err) => {
          if (err && typeof err.code === 'string' && ADS_OFF_CODES.has(err.code)) this.adsOk = false;
          finish(false);
        },
      };
      try {
        const r = this.sdk.ad.requestAd(type, callbacks);
        if (r && typeof r.then === 'function') r.then(undefined, () => finish(false));
      } catch {
        finish(false);
      }
    });
  }

  override async showBanner(containerId: string, width: number, height: number): Promise<boolean> {
    if (!CONFIG.ads.on) return false;
    try {
      await this.sdk.banner.requestBanner({ id: containerId, width, height });
      return true;
    } catch (e) {
      if (this.isDev) console.info('[platform] banner', e);
      return false;
    }
  }
  override clearBanner(containerId: string): void {
    if (!CONFIG.ads.on) return;
    this.safe(() => this.sdk.banner.clearBanner(containerId));
  }

  /** Data module (synced for logged-in users, localStorage for guests). A save that only
   *  exists in plain localStorage (played before the SDK) is copied in once. */
  getItem(key: string): string | null {
    if (this.dataOk) {
      try {
        const v = this.sdk.data.getItem(key);
        if (v !== null && v !== undefined) return v;
        const old = this.local.getItem(key);
        if (old !== null) this.sdk.data.setItem(key, old);
        return old;
      } catch {
        this.dataOk = false; // e.g. dataModuleDisabled: keep the game working locally
      }
    }
    return this.local.getItem(key);
  }
  setItem(key: string, value: string): void {
    if (this.dataOk) {
      try {
        this.sdk.data.setItem(key, value); // the SDK debounces writes itself (1 s)
        return;
      } catch {
        this.dataOk = false; // dataLimitExcedeed / dataModuleDisabled
      }
    }
    this.local.setItem(key, value);
  }
  deviceType(): DeviceType {
    return this.device;
  }
}

/** Boot step 2: never throws. Uses the SDK only in the 'local' and 'crazygames' environments. */
export async function createPlatform(isDev: boolean, params: URLSearchParams): Promise<Platform> {
  const sdk = params.has('noSdk') ? null : findSdk();
  if (sdk) {
    try {
      await sdk.init(); // must finish before any other SDK call
      if (sdk.environment === 'local' || sdk.environment === 'crazygames') return new CrazyPlatform(sdk, isDev, params);
    } catch (e) {
      if (isDev) console.warn('[platform] SDK init failed, using the local fallback', e);
    }
  }
  return new LocalPlatform(isDev, params);
}
