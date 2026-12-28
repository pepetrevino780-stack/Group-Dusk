// The drawn part of the loading screen: dusk hills, trees and a road sliding past, one strip per layer.
// Strips are plain SVG moved by CSS transforms only, so they keep gliding while the track is being built.
import { CONFIG } from '../config';
import { Rng } from '../core/rng';
import { baseOf } from '../stage/biomes';
import type { SkyColors } from '../stage/scenery';
import type { Biome } from '../types';

const W = 1600;
const H = 400;

const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
/** Mix of two colours, t = share of b. */
function mix(a: number, b: number, t: number): string {
  const c = (s: number): number => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return hex((c(16) << 16) | (c(8) << 8) | c(0));
}

interface Strip {
  svg: string;
  /** Seconds for one strip width. */
  s: number;
  cls: string;
}

/** A ridge of faceted hills: each peak has a lit and a shaded side. Starts and ends at the same height. */
function ridge(r: Rng, base: number, amp: number, step: number, lit: string, dark: string): string {
  const n = Math.max(3, Math.round(W / step));
  const y: number[] = [];
  for (let i = 0; i < n; i++) y.push(base - amp * (i % 2 === 0 ? r.range(0.55, 1) : r.range(0, 0.35)));
  y.push(y[0] ?? base);
  let out = '';
  for (let i = 0; i < n; i++) {
    const x0 = (i / n) * W;
    const x1 = ((i + 1) / n) * W;
    const [a, b] = [y[i] ?? base, y[i + 1] ?? base];
    out += `<path d="M${x0.toFixed(0)} ${a.toFixed(0)}L${(x1 + 1).toFixed(0)} ${b.toFixed(0)}V${H}H${x0.toFixed(0)}Z" fill="${a < b ? dark : lit}"/>`;
  }
  return out;
}

function pine(x: number, y: number, h: number, lit: string, dark: string, snow: string | null): string {
  let out = `<path d="M${x - h * 0.03} ${y}h${h * 0.06}v${-h * 0.2}h${-h * 0.06}Z" fill="${dark}"/>`;
  for (let k = 0; k < 3; k++) {
    const top = y - h * (0.55 + k * 0.225);
    const bot = y - h * (0.12 + k * 0.25);
    const w = h * (0.27 - k * 0.065);
    out += `<path d="M${x} ${top}L${x + w} ${bot}H${x}Z" fill="${lit}"/><path d="M${x} ${top}L${x - w} ${bot}H${x}Z" fill="${dark}"/>`;
    if (snow) out += `<path d="M${x} ${top}L${x + w * 0.45} ${top + (bot - top) * 0.45}L${x} ${top + (bot - top) * 0.34}L${x - w * 0.4} ${top + (bot - top) * 0.42}Z" fill="${snow}"/>`;
  }
  return out;
}

function cactus(x: number, y: number, h: number, lit: string, dark: string): string {
  const w = h * 0.13;
  const arm = (s: number, at: number, up: number): string => `<path d="M${x} ${y - h * at}h${s * h * 0.26}v${-h * up}h${s * w * 0.8}v${h * (up + 0.11)}h${-s * (h * 0.26 + w * 0.8)}Z" fill="${s > 0 ? lit : dark}"/>`;
  return `${arm(-1, 0.36, 0.2)}${arm(1, 0.5, 0.24)}<path d="M${x - w} ${y}V${y - h + w}L${x} ${y - h}V${y}Z" fill="${dark}"/><path d="M${x + w} ${y}V${y - h + w}L${x} ${y - h}V${y}Z" fill="${lit}"/>`;
}

function mesa(x: number, y: number, w: number, h: number, lit: string, dark: string): string {
  return `<path d="M${x - w} ${y}L${x - w * 0.62} ${y - h}H${x + w * 0.15}L${x + w * 0.3} ${y}Z" fill="${dark}"/><path d="M${x + w * 0.15} ${y - h}H${x + w * 0.6}L${x + w} ${y}H${x + w * 0.3}Z" fill="${lit}"/>`;
}

const svg = (body: string): string => `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${body}</svg>`;

/** `own`: a map's own sky colours. */
export function strips(land: Biome, seed: number, own?: Partial<SkyColors>): Strip[] {
  const biome = baseOf(land);
  const r = new Rng(seed >>> 0);
  const p: SkyColors = { ...CONFIG.sky[land], ...own };
  const ink = 0x15101f;
  const far = ridge(r, 260, biome === 'snow' ? 190 : 110, biome === 'snow' ? 150 : 210, mix(p.horizon, p.mid, 0.55), mix(p.horizon, p.mid, 0.72));
  let mid = ridge(r, 290, 90, 260, mix(p.mid, p.top, 0.35), mix(p.mid, p.top, 0.6));
  if (biome === 'desert') for (let i = 0; i < 3; i++) mid += mesa(260 + i * 520 + r.range(-60, 60), 330, r.range(120, 190), r.range(110, 190), mix(p.mid, p.top, 0.3), mix(p.mid, p.top, 0.62));
  const plant = (x: number, y: number, h: number, a: string, b: string): string => (biome === 'desert' ? cactus(x, y, h * 0.62, a, b) : pine(x, y, h, a, b, biome === 'snow' ? mix(p.hemiSky, p.mid, 0.25) : null));
  let trees = '';
  const T = biome === 'desert' ? 11 : 26;
  const tl = biome === 'forest' ? mix(0x3f5a34, p.mid, 0.35) : mix(p.top, p.horizon, 0.22);
  const td = biome === 'forest' ? mix(0x1f3326, p.top, 0.45) : mix(p.top, ink, 0.25);
  for (let i = 0; i < T; i++) trees += plant(((i + r.range(0.2, 0.8)) / T) * (W - 80) + 40, 385 + r.range(-8, 6), r.range(120, 230), tl, td);
  trees += `<rect y="372" width="${W}" height="28" fill="${mix(p.ground, p.mid, 0.18)}"/>`;
  let near = '';
  const N = biome === 'desert' ? 2 : 3;
  for (let i = 0; i < N; i++) near += plant(((i + r.range(0.25, 0.75)) / N) * (W - 260) + 130, H + 4, r.range(300, 395), mix(ink, p.mid, 0.16), hex(ink));
  // Road: flat strip with stones and wheel ruts
  let road = '';
  for (let i = 0; i < 46; i++) {
    const w = r.range(14, 90);
    road += `<rect x="${r.range(0, W - w).toFixed(0)}" y="${r.range(30, 372).toFixed(0)}" width="${w.toFixed(0)}" height="${r.range(5, 13).toFixed(0)}" fill="${r.chance(0.5) ? '#ffffff16' : '#00000026'}"/>`;
  }
  // Tape and posts in front
  let tape = '';
  for (let i = 0; i < 4; i++) {
    const x = i * 400 + 60;
    tape += `<rect x="${x}" y="120" width="16" height="280" fill="#efe6dc"/><rect x="${x}" y="120" width="16" height="46" fill="#ff5a4a"/>`;
    for (let k = 0; k < 8; k++) tape += `<path d="M${x + 16 + k * 48} ${176 + Math.sin((k / 8) * Math.PI) * 26}l48 ${(Math.sin(((k + 1) / 8) * Math.PI) - Math.sin((k / 8) * Math.PI)) * 26}v22l-48 ${-(Math.sin(((k + 1) / 8) * Math.PI) - Math.sin((k / 8) * Math.PI)) * 26}Z" fill="${k % 2 ? '#efe6dc' : '#ff5a4a'}"/>`;
  }
  return [
    { svg: svg(far), s: 95, cls: 'far' },
    { svg: svg(mid), s: 46, cls: 'mid' },
    { svg: svg(trees), s: 13, cls: 'trees' },
    { svg: svg(road), s: 1.5, cls: 'road' },
    { svg: svg(near), s: 3, cls: 'near' },
    { svg: svg(tape), s: 1.9, cls: 'tape' },
  ];
}
