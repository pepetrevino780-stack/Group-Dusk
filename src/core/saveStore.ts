// SaveData persistence through the platform (section 11): debounced to max 1 write per 2 s,
// immediate on stage finish and pagehide. Corrupt data never crashes (parseSave -> migrate).
import { CONFIG } from '../config';
import { isLowEndDevice, type Platform } from '../platform/platform';
import { parseSave, serializeSave, type SaveData } from './save';

export class SaveStore {
  readonly data: SaveData;
  private readonly platform: Platform;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastWrite = Number.NEGATIVE_INFINITY;

  constructor(platform: Platform) {
    this.platform = platform;
    this.data = parseSave(platform.getItem(CONFIG.save.key), platform.isMobile(), isLowEndDevice());
  }

  /** Was there a save before this session (returning player)? */
  static exists(platform: Platform): boolean {
    return platform.getItem(CONFIG.save.key) !== null;
  }

  /** Debounced save. */
  save(): void {
    if (this.timer !== null) return;
    const wait = Math.max(0, this.lastWrite + CONFIG.save.debounceS * 1000 - Date.now());
    this.timer = setTimeout(() => {
      this.timer = null;
      this.saveNow();
    }, wait);
  }

  saveNow(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.lastWrite = Date.now();
    this.platform.setItem(CONFIG.save.key, serializeSave(this.data));
  }
}
