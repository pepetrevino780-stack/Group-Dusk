// Player settings (stored inside SaveData.settings). Pure: no DOM.
import type { CameraMode } from '../types';

export interface Settings {
  quality: 'low' | 'high';
  /** The game finds the quality by itself (render/autoQuality.ts)... */
  autoQuality: boolean;
  /** ...and this pixel ratio; 0 = the one of the preset. */
  pixels: number;
  /** Snow maps that have it are drawn realistically (high quality only). */
  realLook: boolean;
  /** AUTO: pixel ratio this device can take there (0: not measured yet). */
  lookPixels: number;
  units: 'kmh' | 'mph';
  reduceMotion: boolean;
  /** Rival cars on Career stages. */
  rivals: boolean;
  /** Driving help: 'easy' (more grip, no surprise spins) or 'sport' (the raw car). */
  handling: 'easy' | 'sport';
  /** Easy handling: the car follows the road while you do not steer. */
  steerHelp: boolean;
  /** Racing line on the road: 'auto' = the first stages only. */
  raceLine: 'auto' | 'on' | 'off';
  /** Opening shots of the track before a race. */
  intro: boolean;
  /** Podium after a race against rivals. */
  podium: boolean;
  /** Career results: the next race starts by itself after a few seconds. */
  autoNext: boolean;
  volume: number; // 0..1
  camera: CameraMode;
  autoAccel: boolean;
  // --- additions (sections 22, 23, 25) ---
  music: boolean;
  musicWhileDriving: boolean;
  voice: boolean; // co-driver speechSynthesis, off by default
  colorBlind: boolean;
  textSize: 100 | 125;
  buttonSize: 'S' | 'M' | 'L';
  leftHanded: boolean;
  tilt: boolean;
}

/** `lowEnd`: a desktop with little memory (4 GB Chromebook) also starts on the low preset. */
export function defaultSettings(isMobile: boolean, lowEnd = false): Settings {
  return {
    quality: isMobile || lowEnd ? 'low' : 'high',
    autoQuality: true,
    pixels: 0,
    realLook: true,
    lookPixels: 0,
    units: 'kmh',
    reduceMotion: false,
    rivals: true,
    handling: 'easy',
    steerHelp: true,
    raceLine: 'auto',
    intro: true,
    podium: true,
    autoNext: true,
    volume: 0.8,
    camera: 'chase',
    autoAccel: isMobile,
    music: true,
    musicWhileDriving: true,
    voice: false,
    colorBlind: false,
    textSize: 100,
    buttonSize: 'M',
    leftHanded: false,
    tilt: false,
  };
}
