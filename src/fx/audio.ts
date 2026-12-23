// All sounds go through one AudioEngine (one AudioContext, created only after the first user
// gesture — iOS/Chrome autoplay rules). Buses: master, music, sfx, ui (CLAUDE.md section 22).
// Every sound is synthesised with Web Audio (no downloaded audio, so no licences, ~0 bytes).
import { CONFIG } from '../config';
import { mulberry32 } from '../core/rng';
import type { Vehicle } from '../car/vehicle';
import type { CarId } from '../types';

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
      this.sfx.connect(this.master);
      this.ui.connect(this.master);
      // 2 s of white noise, shared by every noise-based sound (pooled buffer).
      const len = ctx.sampleRate * 2;
      this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      const r = mulberry32(0xa0d10);
      for (let i = 0; i < len; i++) data[i] = r() * 2 - 1;
      this.applyMasterGain();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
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
    this.tone(70, 0.25, A.landing.gain * k, 'sine', 'sfx', 38);
    this.burst(260, 0.8, 0.18, A.landing.gain * 0.6 * k);
  }

  crash(force: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastCrash < A.crash.minIntervalS) return;
    this.lastCrash = now;
    const size = force > A.crash.heavyN ? 2 : force > A.crash.mediumN ? 1 : 0;
    const gain = [0.35, 0.55, 0.8][size] ?? 0.5;
    this.burst([2200, 1400, 900][size] ?? 1200, 1.2, [0.18, 0.3, 0.45][size] ?? 0.3, gain, 'bandpass');
    this.tone([420, 300, 190][size] ?? 300, 0.2, gain * 0.4, 'square', 'sfx', 120);
  }

  /** A car or gate rushing past. side: -1 left .. 1 right. */
  whoosh(strength: number): void {
    this.burst(700, 0.8, 0.34, 0.3 * strength, 'bandpass');
    this.burst(260, 0.8, 0.28, 0.32 * strength);
  }

  /** Roadside marker knocked over. */
  knock(): void {
    this.burst(1500, 3, 0.07, 0.3, 'bandpass');
    this.tone(210, 0.07, 0.16, 'square', 'sfx', 120);
  }

  /** Took a position / lost one. */
  overtake(gained: boolean): void {
    this.tone(gained ? 784 : 440, 0.09, 0.13, 'square', 'sfx');
    this.tone(gained ? 1175 : 330, 0.14, 0.12, 'square', 'sfx', undefined, 0.08);
  }

  clatter(): void {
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

/** Continuous per-car layers: engine, turbo/supercharger, surface rolling, skid. */
export class CarSound {
  private readonly engine: AudioEngine;
  private readonly nodes: AudioScheduledSourceNode[] = [];
  private readonly osc1: OscillatorNode;
  private readonly osc2: OscillatorNode;
  private readonly lp: BiquadFilterNode;
  private readonly engGain: GainNode;
  private readonly whistle: OscillatorNode | null = null;
  private readonly whistleGain: GainNode | null = null;
  private readonly whine: OscillatorNode | null = null;
  private readonly surfGains: Record<'gravel' | 'tarmac' | 'snow', GainNode>;
  private readonly skidFilter: BiquadFilterNode;
  private readonly skidGain: GainNode;
  private readonly windFilter: BiquadFilterNode;
  private readonly windGain: GainNode;
  private readonly crowdGain: GainNode;
  private readonly nitroGain: GainNode;
  private wasBoosting = false;
  private readonly rivalOsc: OscillatorNode;
  private readonly rivalGain: GainNode;
  private readonly baseHz: number;
  private readonly turbo: boolean;
  private readonly rand = mulberry32(0xbacf1e);
  private lastThrottle = 0;
  private readonly engineLevel: number;

  constructor(engine: AudioEngine, carId: CarId, engineUpgradeLevel: number) {
    this.engine = engine;
    const ctx = engine.ctx;
    const out = engine.sfx;
    if (!ctx || !out || !engine.noise) throw new Error('CarSound requires an unlocked AudioEngine');
    const cfg = CONFIG.cars[carId];
    this.baseHz = A.engine.baseHz[carId];
    this.turbo = cfg.turbo;
    this.engineLevel = engineUpgradeLevel;

    this.engGain = ctx.createGain();
    this.engGain.gain.value = 0;
    this.lp = ctx.createBiquadFilter();
    this.lp.type = 'lowpass';
    this.lp.frequency.value = A.engine.lpOff;
    this.lp.connect(this.engGain).connect(out);
    this.osc1 = ctx.createOscillator();
    this.osc1.type = 'sawtooth';
    this.osc2 = ctx.createOscillator();
    this.osc2.type = 'square';
    const g1 = ctx.createGain();
    g1.gain.value = 1 - A.engine.subMix;
    const g2 = ctx.createGain();
    g2.gain.value = A.engine.subMix;
    this.osc1.connect(g1).connect(this.lp);
    this.osc2.connect(g2).connect(this.lp);
    this.nodes.push(this.osc1, this.osc2);

    if (cfg.turbo) {
      this.whistle = ctx.createOscillator();
      this.whistle.type = 'sine';
      this.whistleGain = ctx.createGain();
      this.whistleGain.gain.value = 0;
      this.whistle.connect(this.whistleGain).connect(out);
      this.nodes.push(this.whistle);
    }
    if (cfg.supercharged) {
      this.whine = ctx.createOscillator();
      this.whine.type = 'triangle';
      const wg = ctx.createGain();
      wg.gain.value = A.supercharger.gain;
      this.whine.connect(wg).connect(this.engGain);
      this.nodes.push(this.whine);
    }

    // Surface rolling: one noise loop split into three filtered layers, crossfaded.
    const surfSrc = ctx.createBufferSource();
    surfSrc.buffer = engine.noise;
    surfSrc.loop = true;
    const mk = (key: 'gravel' | 'tarmac' | 'snow'): GainNode => {
      const s = A.surface[key];
      const f = ctx.createBiquadFilter();
      f.type = s.type as BiquadFilterType;
      f.frequency.value = s.freq;
      f.Q.value = s.q;
      const g = ctx.createGain();
      g.gain.value = 0;
      surfSrc.connect(f).connect(g).connect(out);
      return g;
    };
    this.surfGains = { gravel: mk('gravel'), tarmac: mk('tarmac'), snow: mk('snow') };
    this.nodes.push(surfSrc);

    const skidSrc = ctx.createBufferSource();
    skidSrc.buffer = engine.noise;
    skidSrc.loop = true;
    this.skidFilter = ctx.createBiquadFilter();
    this.skidFilter.type = 'bandpass';
    this.skidFilter.Q.value = A.skid.q;
    this.skidGain = ctx.createGain();
    this.skidGain.gain.value = 0;
    skidSrc.connect(this.skidFilter).connect(this.skidGain).connect(out);
    this.nodes.push(skidSrc);

    // Wind (grows with speed), cheering near crowds and the nearest rival's engine.
    const loop = (f: BiquadFilterNode, g: GainNode): void => {
      const src = ctx.createBufferSource();
      src.buffer = engine.noise;
      src.loop = true;
      g.gain.value = 0;
      src.connect(f).connect(g).connect(out);
      this.nodes.push(src);
    };
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.Q.value = A.wind.q;
    this.windGain = ctx.createGain();
    loop(this.windFilter, this.windGain);
    const nf = ctx.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.value = A.nitro.freq;
    nf.Q.value = A.nitro.q;
    this.nitroGain = ctx.createGain();
    loop(nf, this.nitroGain);
    const cf = ctx.createBiquadFilter();
    cf.type = 'bandpass';
    cf.frequency.value = A.crowd.freq;
    cf.Q.value = A.crowd.q;
    this.crowdGain = ctx.createGain();
    loop(cf, this.crowdGain);
    this.rivalOsc = ctx.createOscillator();
    this.rivalOsc.type = 'sawtooth';
    const rf = ctx.createBiquadFilter();
    rf.type = 'lowpass';
    rf.frequency.value = 1100;
    this.rivalGain = ctx.createGain();
    this.rivalGain.gain.value = 0;
    this.rivalOsc.connect(rf).connect(this.rivalGain).connect(out);
    this.nodes.push(this.rivalOsc);

    const t = ctx.currentTime;
    for (const n of this.nodes) n.start(t);
  }

  /** Called from the session's fixed tick on a gear change. */
  onShift(): void {
    const ctx = this.engine.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const g = this.engGain.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(A.engine.shiftDipGain * A.engine.gainThrottle, t, 0.01);
    g.setTargetAtTime(A.engine.gainIdle + A.engine.gainThrottle, t + A.engine.shiftDipS, 0.02);
  }

  /** World around the car: crowd 0..1; nearest rival's distance (m) and speed (m/s). */
  ambience(crowd: number, rivalDist: number, rivalSpeed: number, active: boolean): void {
    const ctx = this.engine.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.crowdGain.gain.setTargetAtTime(active ? crowd * crowd * A.crowd.gain : 0, t, 0.12);
    const near = Math.max(0, 1 - rivalDist / A.rival.hearM);
    this.rivalGain.gain.setTargetAtTime(active ? near * near * A.rival.gain : 0, t, 0.08);
    // Fake gears: the note climbs and drops back as the speed rises.
    this.rivalOsc.frequency.setTargetAtTime(62 + ((Math.abs(rivalSpeed) * 7) % 78), t, 0.05);
  }

  /** Per render frame. */
  update(v: Vehicle, active: boolean): void {
    const ctx = this.engine.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const k = A.rampS;
    const rpm = v.rpmNorm;
    const rate = A.engine.rateMin + A.engine.rateRange * rpm;
    const f = this.baseHz * rate;
    this.osc1.frequency.setTargetAtTime(f, t, k);
    this.osc2.frequency.setTargetAtTime(f * 0.5, t, k);
    if (this.whine) this.whine.frequency.setTargetAtTime(f * A.supercharger.harmonic, t, k);
    const thr = active ? v.throttle : 0;
    this.lp.frequency.setTargetAtTime(A.engine.lpOff + (A.engine.lpOn - A.engine.lpOff) * thr, t, k);
    this.engGain.gain.setTargetAtTime(active ? A.engine.gainIdle + A.engine.gainThrottle * thr : 0, t, k);

    if (this.whistle && this.whistleGain) {
      const lagMin = v.def.cfg.lagMin;
      const boost = Math.max(0, (v.turboLag - lagMin) / Math.max(0.01, 1 - lagMin));
      this.whistle.frequency.setTargetAtTime(A.turbo.whistleHz + A.turbo.whistleRange * boost * rpm, t, k);
      this.whistleGain.gain.setTargetAtTime(active ? A.turbo.gain * boost * thr : 0, t, k);
    }
    // Lift-off events: turbo blow-off and seeded backfires (upgraded engines pop more).
    if (active && this.lastThrottle > 0.8 && thr < 0.2) {
      if (this.turbo) this.engine.burst(3200, 0.6, 0.25, A.turbo.blowOffGain, 'highpass');
      const chance = A.backfire.chance + A.backfire.chancePerEngineLevel * this.engineLevel;
      if (rpm > A.backfire.rpmMin && this.rand() < chance) {
        this.engine.burst(500, 1.5, 0.09, A.backfire.gain, 'lowpass');
        if (this.rand() < 0.5) this.engine.burst(700, 1.5, 0.07, A.backfire.gain * 0.7, 'lowpass', 0.09);
      }
    }
    this.lastThrottle = thr;

    // Surface crossfade by fraction of grounded wheels on each surface; gain by speed.
    let g = 0;
    let tm = 0;
    let sn = 0;
    let n = 0;
    for (let i = 0; i < 4; i++) {
      if (!v.wheelContact[i]) continue;
      n++;
      const s = v.wheelSurface[i];
      if (s === 'gravel') g++;
      else if (s === 'tarmac') tm++;
      else sn++;
    }
    const sp = Math.min(1, Math.abs(v.speed) / A.surface.speedForFull);
    const inv = n > 0 && active ? sp / n : 0;
    this.surfGains.gravel.gain.setTargetAtTime(g * inv * A.surface.gravel.gain, t, k);
    this.surfGains.tarmac.gain.setTargetAtTime(tm * inv * A.surface.tarmac.gain, t, k);
    this.surfGains.snow.gain.setTargetAtTime(sn * inv * A.surface.snow.gain, t, k);

    const boost = active && v.boosting;
    this.nitroGain.gain.setTargetAtTime(boost ? A.nitro.gain : 0, t, boost ? 0.03 : 0.12);
    if (boost && !this.wasBoosting) {
      this.engine.burst(420, 0.7, 0.3, 0.5, 'lowpass');
      this.engine.tone(180, 0.35, 0.12, 'sawtooth', 'sfx', 620);
    }
    this.wasBoosting = boost;
    const wv = v.vel.length();
    const wk = active ? Math.max(0, Math.min(1, (wv - A.wind.fromMs) / (A.wind.fullMs - A.wind.fromMs))) : 0;
    this.windGain.gain.setTargetAtTime(wk * wk * A.wind.gain * (1 - 0.45 * v.mods.draft), t, 0.1);
    this.windFilter.frequency.setTargetAtTime(A.wind.freq + A.wind.freqPerMs * wv, t, 0.1);

    let slip = 0;
    for (let i = 0; i < 4; i++) slip = Math.max(slip, v.wheelContact[i] ? (v.wheelSlip[i] ?? 0) : 0);
    const sk = active ? Math.max(0, Math.min(1, (slip - A.skid.minSlip) / A.skid.slipForFull)) : 0;
    this.skidGain.gain.setTargetAtTime(sk * A.skid.gain, t, k);
    this.skidFilter.frequency.setTargetAtTime(A.skid.freqBase + A.skid.freqPerMs * Math.abs(v.speed), t, k);
  }

  silence(): void {
    const ctx = this.engine.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.engGain.gain.setTargetAtTime(0, t, 0.05);
    this.skidGain.gain.setTargetAtTime(0, t, 0.05);
    for (const g of [this.windGain, this.crowdGain, this.rivalGain, this.nitroGain]) g.gain.setTargetAtTime(0, t, 0.05);
    this.whistleGain?.gain.setTargetAtTime(0, t, 0.05);
    for (const gg of Object.values(this.surfGains)) gg.gain.setTargetAtTime(0, t, 0.05);
  }

  dispose(): void {
    for (const n of this.nodes) {
      try {
        n.stop();
        n.disconnect();
      } catch {
        // already stopped
      }
    }
    this.engGain.disconnect();
    for (const g of [this.windGain, this.crowdGain, this.rivalGain, this.nitroGain]) g.disconnect();
  }
}
