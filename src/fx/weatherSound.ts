// The sound of the weather, made from filtered noise: rain on the roof, wind that swells, thunder, the
// splash of a water crossing. Quiet inside tunnels.
import { CONFIG } from '../config';
import type { WeatherId } from '../stage/weather';
import type { AudioEngine } from './audio';

interface Layer {
  src: AudioBufferSourceNode;
  gain: GainNode;
  filter: BiquadFilterNode;
}

export class WeatherSound {
  private readonly audio: AudioEngine;
  private rain: Layer | null = null;
  private wind: Layer | null = null;
  private readonly rainGain: number;
  private readonly windGain: number;
  private t = 0;
  private wasIn = false;

  constructor(audio: AudioEngine, weather: WeatherId) {
    this.audio = audio;
    const S = CONFIG.weatherSound;
    this.rainGain = weather === 'storm' ? S.storm : weather === 'rain' ? S.rain : 0;
    this.windGain = weather === 'blizzard' || weather === 'sandstorm' ? S.gale : weather === 'storm' ? S.gale * 0.5 : weather === 'fog' || weather === 'snowfall' || weather === 'ashfall' ? S.breeze : 0;
    if (this.rainGain > 0) this.rain = this.layer('highpass', 1500, 0.4);
    if (this.windGain > 0) this.wind = this.layer('bandpass', 420, 0.8);
  }

  private layer(type: BiquadFilterType, freq: number, q: number): Layer | null {
    const { ctx, sfx, noise } = this.audio;
    if (!ctx || !sfx || !noise) return null;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(sfx);
    src.start(0, Math.random() * 1.5);
    return { src, gain, filter };
  }

  /** tunnel 0..1; speed (m/s) makes the rain drum harder. */
  update(dt: number, active: boolean, tunnel: number, speed: number, water: number): void {
    const ctx = this.audio.ctx;
    if (!ctx) return;
    this.t += dt;
    const now = ctx.currentTime;
    const open = active ? 1 - 0.88 * tunnel : 0;
    if (this.rain) {
      this.rain.gain.gain.setTargetAtTime(this.rainGain * open * (0.7 + Math.min(0.6, speed / 90)), now, 0.12);
      this.rain.filter.frequency.setTargetAtTime(1500 - 900 * tunnel, now, 0.2);
    }
    if (this.wind) {
      const gust = 0.6 + 0.25 * Math.sin(this.t * 0.7) + 0.15 * Math.sin(this.t * 1.9 + 1);
      this.wind.gain.gain.setTargetAtTime(this.windGain * open * gust, now, 0.25);
      this.wind.filter.frequency.setTargetAtTime(300 + 320 * gust, now, 0.3);
    }
    if (water > 0 && !this.wasIn && active && speed > 6) this.splash(Math.min(1, speed / 35));
    this.wasIn = water > 0;
  }

  splash(k: number): void {
    this.audio.burst(900, 0.5, 0.75, 0.34 * k, 'bandpass');
    this.audio.burst(3200, 0.4, 0.5, 0.2 * k, 'highpass', 0.04);
    this.audio.burst(160, 0.7, 0.35, 0.4 * k, 'lowpass');
  }

  thunder(): void {
    const g = CONFIG.weatherSound.thunder;
    this.audio.burst(420, 0.4, 0.5, g * 0.7, 'lowpass');
    this.audio.burst(120, 0.5, 2.8, g, 'lowpass', 0.08);
    this.audio.burst(75, 0.6, 3.6, g * 0.9, 'lowpass', 0.5);
  }

  dispose(): void {
    for (const l of [this.rain, this.wind]) {
      l?.src.stop();
      l?.src.disconnect();
      l?.filter.disconnect();
      l?.gain.disconnect();
    }
    this.rain = this.wind = null;
  }
}
