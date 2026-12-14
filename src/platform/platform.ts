// Platform wrapper interface (CLAUDE.md section 11) + the local fallback used when the
// CrazyGames SDK is missing (dev, ad blockers). The SDK-backed implementation is added in phase 7.

export interface Platform {
  init(): Promise<void>; // never throws
  loadingStart(): void;
  loadingStop(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  happytime(): void;
  midgameAd(): Promise<void>; // resolves when done or failed; never rejects
  rewardedAd(): Promise<boolean>; // true only if fully watched
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  isMobile(): boolean;
}

/** localStorage in try/catch (private mode / iframes can throw), memory map as last resort. */
export class LocalPlatform implements Platform {
  private readonly isDev: boolean;
  private readonly memory = new Map<string, string>();
  private playing = false;

  constructor(isDev: boolean) {
    this.isDev = isDev;
  }

  async init(): Promise<void> {
    /* nothing to load */
  }
  loadingStart(): void {}
  loadingStop(): void {}
  gameplayStart(): void {
    if (this.playing) return; // never twice in a row
    this.playing = true;
  }
  gameplayStop(): void {
    if (!this.playing) return;
    this.playing = false;
  }
  get isPlaying(): boolean {
    return this.playing;
  }
  happytime(): void {}
  async midgameAd(): Promise<void> {}
  async rewardedAd(): Promise<boolean> {
    return this.isDev; // dev: pretend it was watched; prod without SDK: no reward
  }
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
      /* quota / private mode: memory copy keeps this session working */
    }
  }
  isMobile(): boolean {
    return false;
  }
}
