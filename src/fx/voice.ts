// Optional co-driver voice (section 12.1 / 22): speechSynthesis reads each pace note once when it
// appears (2.5 s ahead). Off by default; icon notes are always shown. Music ducks -12 dB while
// the co-driver speaks.
import { CONFIG } from '../config';
import type { PaceNote } from '../types';
import type { AudioEngine } from './audio';

const SEV = ['', 'hairpin', 'two', 'three', 'four', 'five', 'six'] as const;
const EXTRA: Record<PaceNote['extras'][number], string> = {
  crest: 'over crest',
  jump: 'jump',
  narrows: 'narrows',
  dontCut: "don't cut",
  long: 'long',
  tightens: 'tightens',
  opens: 'opens',
  bridge: 'over bridge',
  tunnel: 'tunnel',
  water: 'through water',
};

/** Words for a note: "left four long", "hairpin right", "jump". Pure. */
export function noteWords(n: PaceNote): string {
  const parts: string[] = [];
  if (n.dir !== 'S') {
    const dir = n.dir === 'L' ? 'left' : 'right';
    parts.push(n.severity === 1 ? `hairpin ${dir}` : `${dir} ${SEV[n.severity]}`);
  }
  for (const x of n.extras) parts.push(EXTRA[x]);
  return parts.join(' ');
}

export class CoDriver {
  private readonly audio: AudioEngine;
  private lastSpoken = -Infinity;
  private speaking = 0;
  enabled = false;

  constructor(audio: AudioEngine) {
    this.audio = audio;
  }

  private get synth(): SpeechSynthesis | null {
    return typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
  }

  /** Called every render frame with the car's progress; speaks notes as they come into view. */
  update(notes: readonly PaceNote[], distM: number, speed: number): void {
    if (!this.enabled || this.audio.silent) return; // ads, platform mute, hidden tab, volume 0
    const synth = this.synth;
    if (!synth) return;
    const P = CONFIG.pace;
    const ahead = Math.max(P.minLeadM, Math.abs(speed) * P.leadS);
    for (const n of notes) {
      if (n.distanceM <= this.lastSpoken || n.distanceM < distM) continue;
      if (n.distanceM > distM + ahead) break;
      this.lastSpoken = n.distanceM;
      const words = noteWords(n);
      if (!words) continue;
      const u = new SpeechSynthesisUtterance(words);
      u.rate = CONFIG.voice.rate;
      u.volume = CONFIG.voice.volume * this.audio.level;
      u.onstart = () => {
        this.speaking++;
        this.audio.duckMusic(CONFIG.audio.duckVoiceDb);
      };
      const done = (): void => {
        this.speaking = Math.max(0, this.speaking - 1);
        if (this.speaking === 0) this.audio.duckMusic(CONFIG.audio.duckDrivingDb);
      };
      u.onend = done;
      u.onerror = done;
      synth.speak(u);
    }
  }

  /** Restart / pause: stop talking and start over from the given distance. */
  reset(distM = -Infinity): void {
    this.lastSpoken = distM;
    this.speaking = 0;
    try {
      this.synth?.cancel();
    } catch {
      /* ignore */
    }
  }
}
