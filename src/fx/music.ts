// Procedural synthwave (section 22 music): no downloaded audio, so nothing to licence or lazy-load
// (0 bytes). A look-ahead step sequencer schedules notes on the AudioContext clock; three
// tracks — menu (calm), drive (upbeat), finish (short loop) — crossfade over 1 s on the music bus.
// Runs on a timer, not in the render / physics hot path.
import { CONFIG } from '../config';
import type { AudioEngine } from './audio';

export type MusicTrack = 'menu' | 'drive' | 'finish';

const M = CONFIG.music;

interface TrackDef {
  bpm: number;
  /** Chord roots (MIDI) per bar and chord quality. */
  bars: ReadonlyArray<{ root: number; minor: boolean }>;
  drums: 'none' | 'soft' | 'full';
  arp: boolean;
  bass: '8ths' | 'whole' | 'pulse';
  padGain: number;
}

const TRACKS: Record<MusicTrack, TrackDef> = {
  // A minor: i - VI - III - VII (Am F C G)
  menu: { bpm: 84, bars: [{ root: 57, minor: true }, { root: 53, minor: false }, { root: 48, minor: false }, { root: 55, minor: false }], drums: 'soft', arp: false, bass: 'pulse', padGain: 1 },
  drive: { bpm: 116, bars: [{ root: 57, minor: true }, { root: 53, minor: false }, { root: 48, minor: false }, { root: 55, minor: false }], drums: 'full', arp: true, bass: '8ths', padGain: 0.7 },
  // C major: I - V (C G), bright
  finish: { bpm: 100, bars: [{ root: 48, minor: false }, { root: 55, minor: false }], drums: 'soft', arp: true, bass: 'whole', padGain: 0.9 },
};

function hz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

interface Voice {
  def: TrackDef;
  gain: GainNode;
  delay: DelayNode;
  step: number;
  nextT: number;
  stopAt: number;
}

export class Music {
  private readonly audio: AudioEngine;
  private voices: Voice[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private wanted: MusicTrack | null = null;
  private playing: MusicTrack | null = null;
  enabled = true;

  constructor(audio: AudioEngine) {
    this.audio = audio;
  }

  get track(): MusicTrack | null {
    return this.playing;
  }

  /** Ask for a track (null = silence). Starts once the AudioContext exists (first gesture). */
  play(track: MusicTrack | null): void {
    this.wanted = track;
    this.sync();
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    this.sync();
  }

  /** Call regularly (e.g. once per frame): starts the wanted track when audio becomes ready. */
  sync(): void {
    const target = this.enabled ? this.wanted : null;
    if (target === this.playing) return;
    const ctx = this.audio.ctx;
    const bus = this.audio.music;
    if (!ctx || !bus || !this.audio.ready) {
      if (target === null) this.playing = null;
      return;
    }
    const now = ctx.currentTime;
    for (const v of this.voices) {
      if (v.stopAt > now + M.crossfadeS) {
        v.gain.gain.cancelScheduledValues(now);
        v.gain.gain.setValueAtTime(v.gain.gain.value, now);
        v.gain.gain.linearRampToValueAtTime(0, now + M.crossfadeS);
        v.stopAt = now + M.crossfadeS;
      }
    }
    this.playing = target;
    if (target) {
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(M.trackGain, now + M.crossfadeS);
      const delay = ctx.createDelay(1);
      delay.delayTime.value = (60 / TRACKS[target].bpm) * 0.75; // dotted 8th
      const fb = ctx.createGain();
      fb.gain.value = M.delayFeedback;
      delay.connect(fb).connect(delay);
      const wet = ctx.createGain();
      wet.gain.value = M.delayWet;
      delay.connect(wet).connect(gain);
      gain.connect(bus);
      this.voices.push({ def: TRACKS[target], gain, delay, step: 0, nextT: now + 0.05, stopAt: Infinity });
    }
    if (!this.timer) this.timer = setInterval(() => this.schedule(), M.tickMs);
  }

  private schedule(): void {
    const ctx = this.audio.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const horizon = now + M.lookAheadS;
    const keep: Voice[] = [];
    for (const v of this.voices) {
      if (now > v.stopAt + 0.1) {
        v.gain.disconnect();
        v.delay.disconnect();
        continue;
      }
      keep.push(v);
      const stepS = 60 / v.def.bpm / 4; // 16th notes
      if (v.nextT < now) {
        // Fell behind (throttled background tab, long main-thread task): skip the missed
        // steps instead of firing them all at once, staying on the beat grid.
        const missed = Math.ceil((now - v.nextT) / stepS);
        v.step += missed;
        v.nextT += missed * stepS;
      }
      while (v.nextT < horizon && v.nextT < v.stopAt) {
        this.stepNotes(v, v.step, v.nextT, stepS);
        v.step++;
        v.nextT += stepS;
      }
    }
    this.voices = keep;
    if (this.voices.length === 0 && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private stepNotes(v: Voice, step: number, t: number, stepS: number): void {
    const d = v.def;
    const bar = Math.floor(step / 16) % d.bars.length;
    const s = step % 16;
    const chord = d.bars[bar] ?? { root: 57, minor: true };
    const third = chord.minor ? 3 : 4;
    const tones = [0, third, 7, 12];
    // Pad on the bar.
    if (s === 0) for (const k of [0, third, 7]) this.pad(v, hz(chord.root + 12 + k), t, stepS * 16, d.padGain);
    // Bass
    if (d.bass === '8ths' && s % 2 === 0) this.bass(v, hz(chord.root - 12 + (s % 4 === 2 ? 12 : 0)), t, stepS * 1.6);
    else if (d.bass === 'pulse' && s % 4 === 0) this.bass(v, hz(chord.root - 12), t, stepS * 3.5);
    else if (d.bass === 'whole' && s % 8 === 0) this.bass(v, hz(chord.root - 12), t, stepS * 7);
    // Arpeggio (up-down over chord tones)
    if (d.arp && s % 2 === 0) {
      const seq = [0, 1, 2, 3, 2, 1, 2, 3];
      const k = tones[seq[(s / 2) % seq.length] ?? 0] ?? 0;
      this.lead(v, hz(chord.root + 24 + k), t, stepS * 1.5);
    }
    // Drums
    if (d.drums === 'full') {
      if (s % 4 === 0) this.kick(v, t);
      if (s === 4 || s === 12) this.snare(v, t);
      if (s % 4 === 2) this.hat(v, t);
    } else if (d.drums === 'soft') {
      if (s === 0 || s === 8) this.kick(v, t, 0.5);
      if (s % 4 === 2) this.hat(v, t, 0.4);
    }
  }

  private osc(type: OscillatorType, f: number, t: number, dur: number, peak: number, attack: number, out: AudioNode, cutoff?: number, detune = 0): void {
    const ctx = this.audio.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.detune.value = detune;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node: AudioNode = o;
    if (cutoff) {
      const f2 = ctx.createBiquadFilter();
      f2.type = 'lowpass';
      f2.frequency.value = cutoff;
      node = node.connect(f2);
    }
    node.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private pad(v: Voice, f: number, t: number, dur: number, gain: number): void {
    for (const det of [-9, 9]) this.osc('sawtooth', f, t, dur, M.padGain * gain, dur * 0.3, v.gain, M.padCutoff, det);
  }

  private bass(v: Voice, f: number, t: number, dur: number): void {
    this.osc('sawtooth', f, t, dur, M.bassGain, 0.01, v.gain, M.bassCutoff);
  }

  private lead(v: Voice, f: number, t: number, dur: number): void {
    this.osc('square', f, t, dur, M.arpGain, 0.005, v.delay, M.arpCutoff);
    this.osc('square', f, t, dur, M.arpGain * 0.6, 0.005, v.gain, M.arpCutoff);
  }

  private kick(v: Voice, t: number, k = 1): void {
    const ctx = this.audio.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(M.kickGain * k, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g).connect(v.gain);
    o.start(t);
    o.stop(t + 0.32);
  }

  private noiseHit(v: Voice, t: number, type: BiquadFilterType, freq: number, dur: number, gain: number, offset: number): void {
    const ctx = this.audio.ctx;
    const buf = this.audio.noise;
    if (!ctx || !buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(v.gain);
    src.start(t, offset);
    src.stop(t + dur + 0.02);
  }

  private snare(v: Voice, t: number): void {
    this.noiseHit(v, t, 'bandpass', 1800, 0.28, M.snareGain, (v.step * 0.13) % 1.5);
  }

  private hat(v: Voice, t: number, k = 1): void {
    this.noiseHit(v, t, 'highpass', 7500, 0.05, M.hatGain * k, (v.step * 0.07) % 1.5);
  }

  dispose(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const v of this.voices) {
      v.gain.disconnect();
      v.delay.disconnect();
    }
    this.voices = [];
    this.playing = null;
  }
}
