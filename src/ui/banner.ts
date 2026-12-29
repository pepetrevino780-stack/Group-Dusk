// In-game banner (section 13.10: garage, upgrades and shop only; CrazyGames banner rules).
// One fixed container in the bottom-right corner, outside the router's screens, so tab changes
// (which rebuild the screen) keep the same banner instead of re-requesting it (20 s cooldown).
// The largest static size that fits beside the side panel without covering any UI is used;
// if none fits (small or mobile screens), no banner is shown.
import { CONFIG } from '../config';
import type { Platform } from '../platform/platform';

const ID = 'gd-banner';

export class BannerManager {
  private readonly platform: Platform;
  private readonly preview: boolean;
  private holds = 0;
  private el: HTMLDivElement | null = null;
  private releaseTimer: ReturnType<typeof setTimeout> | null = null;
  private pending = false;

  /** `preview`: dev aid (?banners) that draws the slot when the platform has no banners. */
  constructor(platform: Platform, preview: boolean) {
    this.platform = platform;
    this.preview = preview;
    window.addEventListener('resize', () => {
      if (this.el && !this.fits(this.el.offsetWidth, this.el.offsetHeight)) this.hide();
    });
  }

  /** A banner screen was entered. */
  acquire(): void {
    this.holds++;
    if (this.releaseTimer !== null) {
      clearTimeout(this.releaseTimer);
      this.releaseTimer = null;
    }
    if (!this.el && !this.pending) {
      this.pending = true;
      // Wait one frame so the side panel is laid out before measuring the free area.
      requestAnimationFrame(() => {
        this.pending = false;
        if (this.holds > 0 && !this.el) void this.show();
      });
    }
  }

  /** A banner screen was left; the banner goes unless another banner screen follows at once. */
  release(): void {
    this.holds = Math.max(0, this.holds - 1);
    if (this.holds > 0 || this.releaseTimer !== null) return;
    this.releaseTimer = setTimeout(() => {
      this.releaseTimer = null;
      if (this.holds === 0) this.hide();
    }, 0);
  }

  /** The bottom right corner belongs to the buy button: nobody should open an ad with a press meant for it. */
  private high(): boolean {
    return document.querySelector('.buybar') !== null;
  }

  /** Free rectangle right of the side panel and below the top bar. */
  private fits(w: number, h: number): boolean {
    const B = CONFIG.banner;
    const panel = document.querySelector('.gd-page.side');
    const bar = document.querySelector('.gd-topbar');
    const left = panel ? panel.getBoundingClientRect().right + B.gapPx : 0;
    const top = bar ? bar.getBoundingClientRect().bottom + B.gapPx : 0;
    // Keep the car preview visible; over a buy bar the banner is a flat strip at the top
    if (h > window.innerHeight * (this.high() ? B.stripHeightFrac : B.maxHeightFrac)) return false;
    return window.innerWidth - B.marginPx - left >= w && window.innerHeight - B.marginPx - top >= h;
  }

  private async show(): Promise<void> {
    const size = CONFIG.banner.sizes.find(([w, h]) => this.fits(w, h));
    if (!size) return;
    const [w, h] = size;
    const el = document.createElement('div');
    el.id = ID;
    el.className = 'gd-banner';
    el.style.width = `${w}px`;
    el.style.height = `${h}px`;
    if (this.high()) {
      el.style.bottom = 'auto';
      el.style.top = `${Math.round(document.querySelector('.gd-topbar')?.getBoundingClientRect().bottom ?? 60) + 6}px`;
    }
    document.body.appendChild(el);
    this.el = el;
    const ok = await this.platform.showBanner(ID, w, h);
    if (this.el !== el) return; // hidden while the request was in flight
    if (!ok) {
      if (this.preview) {
        el.classList.add('preview');
        el.textContent = `BANNER ${w}×${h}`;
      } else {
        this.hide();
      }
    }
  }

  private hide(): void {
    if (!this.el) return;
    this.platform.clearBanner(ID);
    this.el.remove();
    this.el = null;
  }
}
