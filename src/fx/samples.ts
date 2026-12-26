// Loads and plays the recorded sound files (tools/sound/make_sounds.py). Each file holds many
// sounds; soundMap.ts says where. Files are fetched once, when first needed.
import type { CarId } from '../types';
import { WORLD, type Span, type WorldSound } from './soundMap';

const FILES = import.meta.glob<string>('../assets/sound/*.mp3', { eager: true, query: '?url', import: 'default' });

export type SoundFile = 'world' | `engine-${CarId}`;

export class Samples {
  private readonly ctx: AudioContext;
  private readonly buffers = new Map<SoundFile, Promise<AudioBuffer | null>>();
  private readonly ready = new Map<SoundFile, AudioBuffer>();

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
  }

  /** The decoded file, or null if it could not be loaded (the game goes on without that sound). */
  load(file: SoundFile): Promise<AudioBuffer | null> {
    let p = this.buffers.get(file);
    if (!p) {
      p = this.fetch(file);
      this.buffers.set(file, p);
    }
    return p;
  }

  private async fetch(file: SoundFile): Promise<AudioBuffer | null> {
    const url = FILES[`../assets/sound/${file}.mp3`];
    if (!url) return null;
    for (let tries = 0; tries < 2; tries++) {
      try {
        const r = await fetch(url);
        if (!r.ok) throw new Error(String(r.status));
        const b = await this.ctx.decodeAudioData(await r.arrayBuffer());
        this.ready.set(file, b);
        return b;
      } catch {
        // one more try, then silence for this file
      }
    }
    this.buffers.delete(file); // a later race may have better luck
    return null;
  }

  get(file: SoundFile): AudioBuffer | null {
    return this.ready.get(file) ?? null;
  }

  /** Endless loop of one sound (not started). */
  loop(buffer: AudioBuffer, span: Span): AudioBufferSourceNode {
    const s = this.ctx.createBufferSource();
    s.buffer = buffer;
    s.loop = true;
    s.loopStart = span[0];
    s.loopEnd = span[0] + span[1];
    return s;
  }

  /** Play a world sound once. pan: -1 left .. 1 right. False if it is not loaded yet. */
  shot(out: AudioNode, name: WorldSound, gain: number, rate = 1, delay = 0, pan = 0): boolean {
    const b = this.ready.get('world');
    if (!b) return false;
    const [start, len] = WORLD[name];
    const s = this.ctx.createBufferSource();
    s.buffer = b;
    s.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    s.connect(g);
    if (pan !== 0 && typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p).connect(out);
    } else g.connect(out);
    s.start(this.ctx.currentTime + delay, start, len);
    return true;
  }
}
