// Platform wrapper (CLAUDE.md section 11, phase 7): gameplay start/stop guard, no ads while
// driving, ad callbacks resolved once, ads switched off after adsDisabled/adblock, data module
// fallback, mute hooks only when an ad really starts. The SDK is a hand-made mock of the v3
// surface the game uses (no network).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CrazyPlatform, createPlatform, type AdCallbacks, type CrazySdk, type GameSettings } from '../src/platform/crazy';
import { LocalPlatform, guessDeviceType } from '../src/platform/platform';
import { CONFIG } from '../src/config';
import { parseSave } from '../src/core/save';

interface Mock {
  sdk: CrazySdk;
  calls: string[];
  lastAd: AdCallbacks | null;
  store: Map<string, string>;
  settingsListener: ((s: GameSettings) => void) | null;
  dataThrows: boolean;
  adblock: boolean;
}

function mockSdk(env = 'crazygames', device = 'desktop'): Mock {
  const m: Mock = {
    calls: [],
    lastAd: null,
    store: new Map(),
    settingsListener: null,
    dataThrows: false,
    adblock: false,
    sdk: null as unknown as CrazySdk,
  };
  m.sdk = {
    init: async () => {},
    environment: env,
    game: {
      loadingStart: () => m.calls.push('loadingStart'),
      loadingStop: () => m.calls.push('loadingStop'),
      gameplayStart: () => m.calls.push('gameplayStart'),
      gameplayStop: () => m.calls.push('gameplayStop'),
      happytime: () => m.calls.push('happytime'),
      settings: { muteAudio: false },
      addSettingsChangeListener: (l) => {
        m.settingsListener = l;
      },
    },
    ad: {
      requestAd: (type, cb) => {
        m.calls.push(`requestAd:${type}`);
        m.lastAd = cb;
      },
      hasAdblock: () => Promise.resolve(m.adblock),
    },
    banner: {
      requestBanner: async () => {},
      clearBanner: () => {},
    },
    data: {
      getItem: (k) => {
        if (m.dataThrows) throw new Error('dataModuleDisabled');
        return m.store.get(k) ?? null;
      },
      setItem: (k, v) => {
        if (m.dataThrows) throw new Error('dataModuleDisabled');
        m.store.set(k, v);
      },
    },
    user: { systemInfo: { device: { type: device } } },
  };
  return m;
}

function hooksSpy() {
  const log: string[] = [];
  return { log, hooks: { started: () => log.push('started'), ended: () => log.push('ended') } };
}

describe('BasePlatform guards', () => {
  it('never sends gameplayStart / gameplayStop twice in a row', () => {
    const m = mockSdk();
    const p = new CrazyPlatform(m.sdk, false, null);
    p.gameplayStart();
    p.gameplayStart();
    p.gameplayStop();
    p.gameplayStop();
    p.gameplayStart();
    expect(m.calls).toEqual(['gameplayStart', 'gameplayStop', 'gameplayStart']);
    expect(p.isPlaying).toBe(true);
  });

  it('throws in dev when an ad is requested while driving, refuses quietly in production', async () => {
    const dev = new CrazyPlatform(mockSdk().sdk, true, null);
    dev.gameplayStart();
    await expect(dev.rewardedAd()).rejects.toThrow(/gameplay is running/);
    await expect(dev.midgameAd()).rejects.toThrow(/gameplay is running/);

    const m = mockSdk();
    const prod = new CrazyPlatform(m.sdk, false, null);
    prod.gameplayStart();
    await expect(prod.rewardedAd()).resolves.toBe(false);
    expect(m.calls.some((c) => c.startsWith('requestAd'))).toBe(false);
  });
});

describe('CrazyPlatform ads', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('resolves a rewarded ad once, true only when finished; hooks only after adStarted', async () => {
    const m = mockSdk();
    const p = new CrazyPlatform(m.sdk, false, null);
    const h = hooksSpy();
    p.setAdHooks(h.hooks);
    const r = p.rewardedAd();
    expect(h.log).toEqual([]); // no mute on request, only when the ad really starts
    m.lastAd?.adStarted();
    m.lastAd?.adStarted();
    expect(h.log).toEqual(['started']);
    m.lastAd?.adFinished();
    m.lastAd?.adFinished(); // double callback
    m.lastAd?.adError({ code: 'other', message: 'late' });
    await expect(r).resolves.toBe(true);
    expect(h.log).toEqual(['started', 'ended']);
    expect(p.adsAvailable).toBe(true);
  });

  it('an error before the ad starts resolves false without touching the hooks', async () => {
    const m = mockSdk();
    const p = new CrazyPlatform(m.sdk, false, null);
    const h = hooksSpy();
    p.setAdHooks(h.hooks);
    const r = p.rewardedAd();
    m.lastAd?.adError({ code: 'unfilled', message: 'no fill' });
    await expect(r).resolves.toBe(false);
    expect(h.log).toEqual([]);
    expect(p.adsAvailable).toBe(true); // temporary: try again later
  });

  it('adsDisabled and adblock switch ads off for the session', async () => {
    for (const code of ['adsDisabled', 'adblock']) {
      const m = mockSdk();
      const p = new CrazyPlatform(m.sdk, false, null);
      const r = p.rewardedAd();
      m.lastAd?.adError({ code, message: code });
      await expect(r).resolves.toBe(false);
      expect(p.adsAvailable).toBe(false);
    }
  });

  it('hasAdblock() true switches ads off without blocking construction', async () => {
    const m = mockSdk();
    m.adblock = true;
    const p = new CrazyPlatform(m.sdk, false, null);
    expect(p.adsAvailable).toBe(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(p.adsAvailable).toBe(false);
  });

  it('refuses an overlapping request and times out an ad that never starts', async () => {
    const m = mockSdk();
    const p = new CrazyPlatform(m.sdk, false, null);
    const first = p.midgameAd();
    await expect(p.rewardedAd()).resolves.toBe(false);
    expect(m.calls.filter((c) => c.startsWith('requestAd'))).toEqual(['requestAd:midgame']);
    vi.advanceTimersByTime(CONFIG.ads.startTimeoutS * 1000 + 1);
    await expect(first).resolves.toBeUndefined();
    // Free again after the timeout.
    const again = p.rewardedAd();
    m.lastAd?.adStarted();
    vi.advanceTimersByTime(CONFIG.ads.startTimeoutS * 1000 + 1); // a started ad is never cut off
    m.lastAd?.adFinished();
    await expect(again).resolves.toBe(true);
  });

  it('stops gameplay when an ad starts (guarded, never twice)', async () => {
    const m = mockSdk();
    const p = new CrazyPlatform(m.sdk, false, null);
    p.gameplayStart();
    p.gameplayStop();
    const r = p.midgameAd();
    m.lastAd?.adStarted();
    m.lastAd?.adFinished();
    await r;
    expect(m.calls.filter((c) => c === 'gameplayStop')).toHaveLength(1);
  });

  it('a requestAd that throws or rejects resolves false', async () => {
    const m = mockSdk();
    m.sdk.ad.requestAd = () => {
      throw new Error('boom');
    };
    const p = new CrazyPlatform(m.sdk, false, null);
    await expect(p.rewardedAd()).resolves.toBe(false);
    m.sdk.ad.requestAd = () => Promise.reject(new Error('boom'));
    await expect(p.rewardedAd()).resolves.toBe(false);
  });
});

describe('CrazyPlatform data, mute and device', () => {
  it('uses the data module and copies an old localStorage-only save in once', () => {
    const m = mockSdk();
    const p = new CrazyPlatform(m.sdk, false, null);
    // No localStorage in Node: LocalStore keeps a memory copy, which stands in for it here.
    const local = (p as unknown as { local: { setItem(k: string, v: string): void } }).local;
    local.setItem('k', 'old');
    expect(p.getItem('k')).toBe('old');
    expect(m.store.get('k')).toBe('old');
    p.setItem('k', 'new');
    expect(m.store.get('k')).toBe('new');
    expect(p.getItem('k')).toBe('new');
  });

  it('falls back to local storage when the data module throws', () => {
    const m = mockSdk();
    const p = new CrazyPlatform(m.sdk, false, null);
    m.dataThrows = true;
    p.setItem('save', 'x');
    expect(p.getItem('save')).toBe('x');
    m.dataThrows = false;
    expect(p.getItem('save')).toBe('x'); // stays local for the rest of the session
  });

  it('follows the SDK mute setting', () => {
    const m = mockSdk();
    if (m.sdk.game.settings) m.sdk.game.settings.muteAudio = true;
    const p = new CrazyPlatform(m.sdk, false, null);
    expect(p.muted).toBe(true);
    const seen: boolean[] = [];
    p.onMutedChange((v) => seen.push(v));
    m.settingsListener?.({ muteAudio: false });
    m.settingsListener?.({ muteAudio: false });
    m.settingsListener?.({ muteAudio: true });
    expect(seen).toEqual([false, true]);
  });

  it('reads the device type from SDK system info, ?device overrides it', () => {
    expect(new CrazyPlatform(mockSdk('crazygames', 'mobile').sdk, false, null).isMobile()).toBe(true);
    expect(new CrazyPlatform(mockSdk('crazygames', 'tablet').sdk, false, null).deviceType()).toBe('tablet');
    expect(new CrazyPlatform(mockSdk('crazygames', 'desktop').sdk, false, null).isMobile()).toBe(false);
    const forced = new CrazyPlatform(mockSdk('crazygames', 'desktop').sdk, false, new URLSearchParams('device=mobile'));
    expect(forced.deviceType()).toBe('mobile');
    expect(guessDeviceType(new URLSearchParams('device=tablet'))).toBe('tablet');
  });
});

describe('createPlatform', () => {
  const g = globalThis as unknown as { CrazyGames?: { SDK?: CrazySdk } };
  afterEach(() => {
    delete g.CrazyGames;
  });

  it('falls back when the SDK script is missing, disabled, or init throws', async () => {
    expect((await createPlatform(false, new URLSearchParams())).kind).toBe('fallback');
    g.CrazyGames = { SDK: mockSdk('disabled').sdk };
    expect((await createPlatform(false, new URLSearchParams())).kind).toBe('fallback');
    const broken = mockSdk('crazygames');
    broken.sdk.init = () => Promise.reject(new Error('init failed'));
    g.CrazyGames = { SDK: broken.sdk };
    expect((await createPlatform(false, new URLSearchParams())).kind).toBe('fallback');
    g.CrazyGames = { SDK: mockSdk('crazygames').sdk };
    expect((await createPlatform(false, new URLSearchParams('noSdk'))).kind).toBe('fallback');
  });

  it('uses the SDK in the local and crazygames environments', async () => {
    g.CrazyGames = { SDK: mockSdk('local').sdk };
    expect((await createPlatform(false, new URLSearchParams())).kind).toBe('local');
    g.CrazyGames = { SDK: mockSdk('crazygames').sdk };
    expect((await createPlatform(false, new URLSearchParams())).kind).toBe('crazygames');
  });

  it('fallback: no ads in production (no dead buttons), dev rewards for testing', async () => {
    const prod = new LocalPlatform(false);
    expect(prod.adsAvailable).toBe(false);
    await expect(prod.rewardedAd()).resolves.toBe(false);
    const dev = new LocalPlatform(true);
    expect(dev.adsAvailable).toBe(true);
    await expect(dev.rewardedAd()).resolves.toBe(true);
    dev.setItem('a', '1');
    expect(dev.getItem('a')).toBe('1');
  });
});

describe('device defaults', () => {
  it('first run: low quality on phones and low-memory desktops; auto-accelerate only on phones', () => {
    const desk = parseSave(null, false, false).settings;
    expect([desk.quality, desk.autoAccel]).toEqual(['high', false]);
    const chromebook = parseSave(null, false, true).settings;
    expect([chromebook.quality, chromebook.autoAccel]).toEqual(['low', false]);
    const phone = parseSave(null, true, false).settings;
    expect([phone.quality, phone.autoAccel]).toEqual(['low', true]);
    // A stored choice wins over the device default.
    const stored = JSON.stringify({ settings: { quality: 'high', autoAccel: false } });
    expect(parseSave(stored, true, true).settings.quality).toBe('high');
  });
});
