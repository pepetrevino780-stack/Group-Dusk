// All sounds go through one AudioEngine (one AudioContext, created only after the first user
// gesture — iOS/Chrome autoplay rules). Buses: master, music, sfx, ui (CLAUDE.md section 22).
// Cars and the world play recordings (samples.ts, made by tools/sound); menu blips and chimes are
// synthesised. If a file cannot load, impacts fall back to synthesised ones.
import { CONFIG } from '../config';
import { mulberry32 } from '../core/rng';
import type { Vehicle } from '../car/vehicle';
import type { CarId } from '../types';
import { EngineVoice } from './engineVoice';
import { Samples } from './samples';
import { WORLD, type WorldSound } from './soundMap';

type Ctx = AudioContext;
const A = CONFIG.audio;

function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

export class AudioEngine {
  ctx: Ctx | null = null;
  master: GainNode | null = null;
  music: GainNode | null = null;
  sfx: GainNode | null = null;
  ui: GainNode | null = null;
  noise: AudioBuffer | null = null;
  samples: Samples | null = null;
  /** Short outdoor echo; cars and impacts send a little into it. */
  echo: GainNode | null = null;
  private volume: number = A.defaultVolume;
  private muteReasons = new Set<string>();
  private lastCrash = 0;
  private readonly unlockHandler = (): void => this.unlock();

  /** Install first-gesture listeners. The AudioContext is NOT created here. */
  installUnlock(target: Window): void {
    target.addEventListener('pointerdown', this.unlockHandler, { capture: true });
    target.addEventListener('keydown', this.unlockHandler, { capture: true });
    target.addEventListener('touchend', this.unlockHandler, { capture: true });
  }

  unlock(): void {
    if (!this.ctx) {
      const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
      const Ctor = w.AudioContext ?? w.webkitAudioContext;
      if (!Ctor) return;
      try {
        this.ctx = new Ctor();
      } catch {
        return;
      }
      const ctx = this.ctx;
      this.master = ctx.createGain();
      this.master.connect(ctx.destination);
      this.music = ctx.createGain();
      this.sfx = ctx.createGain();
      this.ui = ctx.createGain();
      this.music.connect(this.master);
      // Glue and safety: a crash on top of a full throttle must not clip.
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = A.limiter.thresholdDb;
      comp.ratio.value = A.limiter.ratio;
      comp.attack.value = 0.004;
      comp.release.value = 0.16;
      this.sfx.connect(comp).connect(this.master);
      this.ui.connect(this.master);
      // 2 s of white noise, shared by every noise-based sound (pooled buffer).
      const len = ctx.sampleRate * 2;
      this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      const r = mulberry32(0xa0d10);
      for (let i = 0; i < len; i++) data[i] = r() * 2 - 1;
      this.echo = ctx.createGain();
      this.echo.gain.value = A.echo.gain;
      const conv = ctx.createConvolver();
      conv.buffer = this.makeEcho(ctx);
      this.echo.connect(conv).connect(this.sfx);
      this.samples = new Samples(ctx);
      void this.samples.load('world');
      this.applyMasterGain();
    }
    // iOS calls it 'interrupted' after a phone call or a switch to another app
    if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') void this.ctx.resume().catch(() => {});
  }

  /** Stereo echo off trees and rock: a few early slaps, then a soft tail. */
  private makeEcho(ctx: Ctx): AudioBuffer {
    const n = Math.round(ctx.sampleRate * A.echo.seconds);
    const b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      const r = mulberry32(0xec40 + c);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        lp += (0.55 - 0.42 * t) * (r() * 2 - 1 - lp);
        d[i] = t < 0.03 ? 0 : lp * Math.exp(-5.5 * t) * 0.5;
      }
      for (let k = 0; k < 6; k++) {
        const i = Math.floor((0.04 + r() * 0.3) * n);
        d[i] = (d[i] ?? 0) + (r() - 0.5) * 1.6;
      }
    }
    return b;
  }

  /** One recorded sound; false if the recordings are not there (yet). */
  shot(name: WorldSound, gain: number, rate = 1, pan = 0, delay = 0): boolean {
    if (!this.samples || !this.sfx || !this.echo) return false;
    if (!this.samples.shot(this.sfx, name, gain, rate, delay, pan)) return false;
    this.samples.shot(this.echo, name, gain, rate, delay, 0);
    return true;
  }

  get ready(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    this.applyMasterGain();
  }

  /** True while any mute reason is active or the volume is 0 (also silences speechSynthesis). */
  get silent(): boolean {
    return this.muteReasons.size > 0 || this.volume <= 0;
  }

  /** Master volume 0..1 (for sounds outside the Web Audio graph, e.g. the co-driver voice). */
  get level(): number {
    return this.volume;
  }

  /** Mute for a reason ('ad', 'hidden', 'platform', ...); unmuted when every reason is cleared. */
  setMuted(reason: string, muted: boolean): void {
    if (muted) this.muteReasons.add(reason);
    else this.muteReasons.delete(reason);
    this.applyMasterGain();
  }

  private applyMasterGain(): void {
    if (!this.ctx || !this.master) return;
    const g = this.muteReasons.size > 0 ? 0 : this.volume;
    this.master.gain.setTargetAtTime(g, this.ctx.currentTime, 0.02);
  }

  /** Music ducking in dB (0 = none). */
  duckMusic(db: number): void {
    if (!this.ctx || !this.music) return;
    this.music.gain.setTargetAtTime(dbToGain(db), this.ctx.currentTime, 0.15);
  }

  private noiseSource(loop: boolean): AudioBufferSourceNode | null {
    if (!this.ctx || !this.noise) return null;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.loop = loop;
    return s;
  }

  /** Short pitched blip (beeps, chimes, UI). */
  tone(freq: number, dur: number, gain: number, type: OscillatorType = 'square', bus: 'sfx' | 'ui' = 'sfx', glideTo?: number, delay = 0): void {
    const ctx = this.ctx;
    const out = bus === 'ui' ? this.ui : this.sfx;
    if (!ctx || !out) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /** Filtered noise burst (thumps, crashes, pops, clatter). */
  burst(freq: number, q: number, dur: number, gain: number, type: BiquadFilterType = 'lowpass', delay = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfx) return;
    const src = this.noiseSource(false);
    if (!src) return;
    const t = ctx.currentTime + delay;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.02);
  }

  // ---- One-shots used by gameplay (section 22) ----
  landing(impact: number): void {
    const k = Math.min(1, impact / A.landing.impactForFull);
    if (k < 0.05) return;
    if (this.shot('land', A.landing.gain * (0.25 + 0.75 * k), 1.12 - 0.2 * k)) return;
    this.tone(70, 0.25, A.landing.gain * k, 'sine', 'sfx', 38);
    this.burst(260, 0.8, 0.18, A.landing.gain * 0.6 * k);
  }

  crash(force: number, pan = 0): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastCrash < A.crash.minIntervalS) return;
    this.lastCrash = now;
    const size = force > A.crash.heavyN ? 2 : force > A.crash.mediumN ? 1 : 0;
    const v = Math.random() < 0.5 ? 0 : 1;
    const names = [`hitS${v}`, `hitM${v}`, `hitL${v}`] as const;
    if (this.shot(names[size] ?? names[0], [0.5, 0.75, 0.95][size] ?? 0.6, 0.92 + Math.random() * 0.16, pan)) return;
    const gain = [0.35, 0.55, 0.8][size] ?? 0.5;
    this.burst([2200, 1400, 900][size] ?? 1200, 1.2, [0.18, 0.3, 0.45][size] ?? 0.3, gain, 'bandpass');
    this.tone([420, 300, 190][size] ?? 300, 0.2, gain * 0.4, 'square', 'sfx', 120);
  }

  /** A car or gate rushing past. side: -1 left .. 1 right. */
  whoosh(strength: number, pan = 0): void {
    if (this.shot('pass', 0.7 * strength, 0.9 + Math.random() * 0.25, pan)) return;
    this.burst(700, 0.8, 0.34, 0.3 * strength, 'bandpass');
    this.burst(260, 0.8, 0.28, 0.32 * strength);
  }

  /** Catch-up boost: a rush of air that rises, not the bark of the nitro. */
  catchUp(): void {
    const k = CONFIG.draftFx.sound.kick;
    this.tone(196, 0.34, 0.09 * k, 'sine', 'sfx', 588);
    this.tone(294, 0.3, 0.06 * k, 'triangle', 'sfx', 784, 0.05);
    if (this.shot('pass', 0.9 * k, 1.3) && this.shot('jetOn', 0.4 * k, 1.5)) return;
    this.burst(900, 0.7, 0.4, 0.3 * k, 'bandpass');
  }

  /** Roadside marker knocked over. */
  knock(): void {
    if (this.shot('knock', 0.55, 0.9 + Math.random() * 0.25)) return;
    this.burst(1500, 3, 0.07, 0.3, 'bandpass');
    this.tone(210, 0.07, 0.16, 'square', 'sfx', 120);
  }

  /** Took a position / lost one. */
  overtake(gained: boolean): void {
    this.tone(gained ? 784 : 440, 0.09, 0.13, 'square', 'sfx');
    this.tone(gained ? 1175 : 330, 0.14, 0.12, 'square', 'sfx', undefined, 0.08);
  }

  clatter(): void {
    if (this.shot('clatter', 0.6, 0.9 + Math.random() * 0.2)) return;
    for (let i = 0; i < 4; i++) this.burst(2600 + i * 500, 4, 0.08, 0.25, 'bandpass', i * 0.07);
  }

  checkpoint(ahead: boolean | null): void {
    const f = ahead === null ? 880 : ahead ? 1175 : 660;
    this.tone(f, 0.16, 0.22, 'triangle');
    this.tone(f * 1.5, 0.2, 0.14, 'triangle', 'sfx', undefined, 0.07);
  }

  countdownBeep(go: boolean): void {
    this.tone(go ? 1320 : 660, go ? 0.45 : 0.18, 0.28, 'square', 'sfx');
  }

  finishStinger(medalRank: number): void {
    // medalRank 0 none .. 4 author: more notes for better medals
    const notes = [523, 659, 784, 1047, 1319];
    const n = 2 + medalRank;
    for (let i = 0; i < n; i++) this.tone(notes[Math.min(i, notes.length - 1)] ?? 523, 0.22, 0.2, 'square', 'sfx', undefined, i * 0.11);
  }

  uiHover(): void {
    this.tone(1400, 0.04, 0.05, 'triangle', 'ui');
  }
  uiClick(): void {
    this.tone(900, 0.07, 0.12, 'square', 'ui', 1300);
  }
  uiBack(): void {
    this.tone(700, 0.08, 0.1, 'square', 'ui', 420);
  }
  uiPurchase(): void {
    this.tone(988, 0.08, 0.14, 'square', 'ui');
    this.tone(1319, 0.16, 0.14, 'square', 'ui', undefined, 0.08);
  }
}

type LoopName = 'gravel' | 'tarmac' | 'snow' | 'slide' | 'squeal' | 'wind' | 'turbo' | 'gears' | 'jet' | 'crowd' | 'air';

interface LoopLayer {
  src: AudioBufferSourceNode;
  gain: GainNode;
}

export interface NearRival {
  carId: CarId;
  distance: number;
  /** 0 idle .. 1 red line. */
  rev: number;
  throttle: number;
  /** -1 left .. 1 right of the camera. */
  pan: number;
}

/** Everything the car makes while driving: engine, gears, turbo, tyres, wind, plus the nearest rival. */
export class CarSound {
  private readonly engine: AudioEngine;
  private readonly ctx: Ctx;
  private readonly bus: GainNode;
  private voice: EngineVoice | null = null;
  private readonly loops = new Map<LoopName, LoopLayer>();
  private readonly rivals = new Map<CarId, EngineVoice | null>();
  private readonly rivalPan: StereoPannerNode | null;
  private readonly rivalBus: GainNode;
  private readonly turbo: boolean;
  private readonly engineLevel: number;
  private readonly rand = mulberry32(0xbacf1e);
  private lastThrottle = 0;
  private load = 0;
  private rev = 0;
  private cutUntil = 0;
  private wasBoosting = false;
  private dead = false;

  constructor(engine: AudioEngine, carId: CarId, engineUpgradeLevel: number) {
    this.engine = engine;
    const ctx = engine.ctx;
    const out = engine.sfx;
    const samples = engine.samples;
    if (!ctx || !out || !samples) throw new Error('CarSound requires an unlocked AudioEngine');
    this.ctx = ctx;
    this.turbo = CONFIG.cars[carId].turbo;
    this.engineLevel = engineUpgradeLevel;
    this.bus = ctx.createGain();
    this.bus.connect(out);
    if (engine.echo) this.bus.connect(engine.echo);
    this.rivalBus = ctx.createGain();
    this.rivalPan = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (this.rivalPan) this.rivalBus.connect(this.rivalPan).connect(out);
    else this.rivalBus.connect(out);

    void samples.load(`engine-${carId}`).then((b) => {
      if (!b || this.dead) return;
      this.voice = new EngineVoice(ctx, samples, b, carId);
      this.voice.out.connect(this.bus);
    });
    void samples.load('world').then((b) => {
      if (!b || this.dead) return;
      const names: LoopName[] = ['gravel', 'tarmac', 'snow', 'slide', 'squeal', 'wind', 'gears', 'jet', 'crowd', 'air'];
      if (this.turbo) names.push('turbo');
      for (const name of names) {
        const span = WORLD[name === 'air' ? 'wind' : name];
        const src = samples.loop(b, span);
        const gain = ctx.createGain();
        gain.gain.value = 0;
        src.connect(gain).connect(this.bus);
        src.start(ctx.currentTime, span[0] + Math.random() * span[1]);
        this.loops.set(name, { src, gain });
      }
    });
  }

  private set(name: LoopName, gain: number, rate = 1, lag = 0.05): void {
    const l = this.loops.get(name);
    if (!l) return;
    const t = this.ctx.currentTime;
    l.gain.gain.setTargetAtTime(gain, t, lag);
    if (rate !== 1) l.src.playbackRate.setTargetAtTime(rate, t, lag);
  }

  /** Called from the session's fixed tick on a gear change. */
  onShift(): void {
    this.cutUntil = this.ctx.currentTime + A.engine.shiftCutS;
    this.engine.shot('shift', A.engine.shiftGain, 0.94 + this.rand() * 0.12);
    if (this.turbo && this.load > 0.6) this.engine.shot('dump', A.turbo.dumpGain * 0.6, 1.05 + this.rand() * 0.15);
  }

  /** World around the car: crowd 0..1 and the nearest rival. */
  ambience(crowd: number, near: NearRival | null, active: boolean): void {
    this.set('crowd', active ? crowd * crowd * A.crowd.gain : 0, 1, 0.12);
    const samples = this.engine.samples;
    const reach = near ? Math.max(0, 1 - near.distance / A.rival.hearM) : 0;
    if (near && reach > 0 && samples && !this.rivals.has(near.carId)) {
      const id = near.carId;
      this.rivals.set(id, null);
      void samples.load(`engine-${id}`).then((b) => {
        if (!b || this.dead) return;
        const v = new EngineVoice(this.ctx, samples, b, id, 2);
        v.out.connect(this.rivalBus);
        this.rivals.set(id, v);
      });
    }
    for (const [id, v] of this.rivals) if (v) v.update(near?.rev ?? 0.3, near?.throttle ?? 0, active && near?.carId === id ? reach * reach * A.rival.gain : 0);
    if (near) this.rivalPan?.pan.setTargetAtTime(Math.max(-0.8, Math.min(0.8, near.pan)), this.ctx.currentTime, 0.08);
  }

  /** Per render frame. */
  update(v: Vehicle, active: boolean, tow = 0, kick = 0): void {
    const t = this.ctx.currentTime;
    const idle = CONFIG.drivetrain.idleRpmNorm;
    const thr = active ? v.throttle : 0;
    // Wheels spinning up are heard in the engine before the car gains speed.
    let slip = 0;
    let grounded = 0;
    const on = { gravel: 0, tarmac: 0, snow: 0 };
    let soft = 0; // wheels in mud or sand: a lower, wetter sound
    for (let i = 0; i < 4; i++) {
      if (!v.wheelContact[i]) continue;
      grounded++;
      slip = Math.max(slip, v.wheelSlip[i] ?? 0);
      on[v.wheelSurface[i] ?? 'gravel']++;
      const g = v.wheelGround[i];
      if (g === 'mud') soft += 1;
      else if (g === 'loose') soft += 0.3;
      else if (g === 'sand') soft += 0.5;
    }
    const spin = Math.min(0.16, Math.max(0, slip - 2) * 0.02) * thr;
    this.rev = Math.max(0, (v.rpmNorm - idle) / (1 - idle)) + spin;
    const cut = t < this.cutUntil;
    this.load += ((cut ? 0 : thr) - this.load) * 0.45;
    const boost = active && v.boosting;
    this.voice?.update(this.rev, Math.min(1, this.load), active ? A.engine.gain * (boost ? 1.12 : 1) : 0);

    const speed = Math.abs(v.speed);
    const sp = Math.min(1, speed / A.surface.speedForFull);
    // Straight-cut gears sing with road speed, louder under power.
    this.set('gears', active ? A.gears.gain * Math.min(1, speed / 12) * (0.35 + 0.65 * this.load) : 0, Math.max(0.3, Math.min(2.4, 0.35 + speed / 26)));

    if (this.turbo) {
      const lagMin = v.def.cfg.lagMin;
      const spool = Math.max(0, (v.turboLag - lagMin) / Math.max(0.01, 1 - lagMin));
      this.set('turbo', active ? A.turbo.gain * spool * (0.25 + 0.75 * this.rev) * thr : 0, 0.55 + 0.75 * spool * (0.4 + 0.6 * this.rev), 0.09);
    }
    // Lift-off: the dump valve flutters, unburnt fuel bangs in the exhaust.
    if (active && this.lastThrottle > 0.8 && thr < 0.2) {
      if (this.turbo) this.engine.shot('dump', A.turbo.dumpGain, 0.92 + this.rand() * 0.16);
      const chance = A.backfire.chance + A.backfire.chancePerEngineLevel * this.engineLevel;
      if (this.rev > A.backfire.rpmMin && this.rand() < chance) {
        const k = Math.floor(this.rand() * 3);
        this.engine.shot((['pop0', 'pop1', 'pop2'] as const)[k] ?? 'pop0', A.backfire.gain * (0.7 + 0.3 * this.rand()), 0.88 + this.rand() * 0.3, 0, 0.06 + this.rand() * 0.1);
      }
    }
    this.lastThrottle = thr;

    // Tyres: rolling by surface, then sliding (a scrape on loose ground, a squeal on tarmac).
    const roll = grounded > 0 && active ? sp / grounded : 0;
    const rate = 0.75 + 0.5 * sp;
    this.set('gravel', on.gravel * roll * A.surface.gravel, rate * (1 - 0.32 * (grounded > 0 ? soft / grounded : 0)));
    this.set('tarmac', on.tarmac * roll * A.surface.tarmac, rate);
    this.set('snow', on.snow * roll * A.surface.snow, rate);
    const sk = active && grounded > 0 ? Math.max(0, Math.min(1, (slip - A.skid.minSlip) / A.skid.slipForFull)) / grounded : 0;
    this.set('slide', (on.gravel + on.snow * 0.75) * sk * A.skid.loose, 0.8 + 0.4 * sp, 0.06);
    this.set('squeal', on.tarmac * sk * A.skid.squeal, 0.9 + 0.22 * sp, 0.05);

    this.set('jet', boost ? A.nitro.gain : 0, 0.9 + 0.25 * this.rev, boost ? 0.04 : 0.14);
    if (boost && !this.wasBoosting) this.engine.shot('jetOn', A.nitro.startGain);
    this.wasBoosting = boost;
    const wv = v.vel.length();
    const wk = active ? Math.max(0, Math.min(1, (wv - A.wind.fromMs) / (A.wind.fullMs - A.wind.fromMs))) : 0;
    this.set('wind', wk * wk * A.wind.gain * (1 - 0.45 * v.mods.draft), 0.75 + 0.6 * wk + 0.25 * kick, 0.1);
    // In a slipstream the wind goes quiet and a deeper, fluttering air takes over; a boost lets it roar once
    const S = CONFIG.draftFx.sound;
    const flutter = 0.86 + 0.14 * Math.sin(t * 9) * Math.sin(t * 2.3);
    this.set('air', active ? S.gain * (tow * tow * flutter * Math.min(1, wv / 30) + 0.9 * kick) : 0, S.rate[0] + (S.rate[1] - S.rate[0]) * tow + 0.45 * kick, 0.12);
  }

  silence(): void {
    for (const name of this.loops.keys()) this.set(name, 0);
    this.voice?.update(this.rev, 0, 0);
    for (const v of this.rivals.values()) v?.update(0.3, 0, 0);
  }

  dispose(): void {
    this.dead = true;
    for (const l of this.loops.values()) {
      l.src.stop();
      l.src.disconnect();
      l.gain.disconnect();
    }
    this.loops.clear();
    this.voice?.dispose();
    for (const v of this.rivals.values()) v?.dispose();
    this.rivals.clear();
    this.bus.disconnect();
    this.rivalBus.disconnect();
    this.rivalPan?.disconnect();
  }
}
