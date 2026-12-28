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

/** Tower with lit windows. */
function block(r: Rng, x: number, y: number, h: number, lit: string, dark: string): string {
  const w = h * r.range(0.3, 0.46);
  let out = `<path d="M${x - w} ${y}V${y - h}H${x + w * 0.4}V${y}Z" fill="${lit}"/><path d="M${x + w * 0.4} ${y}V${y - h}L${x + w} ${y - h * 0.94}V${y}Z" fill="${dark}"/>`;
  for (let a = 0; a < 3; a++) for (let b = 0; b < Math.floor(h / 30); b++) if (r.chance(0.55)) out += `<rect x="${(x - w * 0.84 + a * w * 0.4).toFixed(0)}" y="${(y - h + 14 + b * 30).toFixed(0)}" width="${(w * 0.24).toFixed(0)}" height="13" fill="${r.chance(0.8) ? '#ffd890' : '#8ae8ff'}"/>`;
  return out;
}

function palm(x: number, y: number, h: number, lit: string, dark: string): string {
  const l = h * 0.14;
  const [tx, ty] = [x + l, y - h];
  let out = `<path d="M${x - h * 0.03} ${y}Q${x} ${y - h * 0.6} ${tx - 3} ${ty}h7Q${x + h * 0.06} ${y - h * 0.55} ${x + h * 0.04} ${y}Z" fill="${dark}"/>`;
  for (let k = 0; k < 7; k++) {
    const a = -Math.PI * (0.02 + (k / 6) * 0.96);
    const [ex, ey] = [tx + Math.cos(a) * h * 0.36, ty + Math.sin(a) * h * 0.13 + h * 0.13];
    out += `<path d="M${tx} ${ty}Q${tx + Math.cos(a) * h * 0.24} ${ty + Math.sin(a) * h * 0.22} ${ex} ${ey}Q${tx + Math.cos(a) * h * 0.18} ${ty + Math.sin(a) * h * 0.08} ${tx} ${ty}Z" fill="${k % 2 ? lit : dark}"/>`;
  }
  return out;
}

function acacia(x: number, y: number, h: number, lit: string, dark: string): string {
  const w = h * 0.5;
  const t = y - h * 0.72;
  let out = `<path d="M${x - h * 0.035} ${y}L${x - h * 0.02} ${y - h * 0.4}L${x - w * 0.5} ${t}h5L${x + 2} ${y - h * 0.46}L${x + w * 0.46} ${t}h6L${x + h * 0.03} ${y - h * 0.38}L${x + h * 0.035} ${y}Z" fill="${dark}"/>`;
  out += `<path d="M${x - w} ${t + 6}L${x - w * 0.62} ${t - h * 0.12}L${x + w * 0.1} ${t - h * 0.19}L${x + w * 0.1} ${t + 8}Z" fill="${lit}"/><path d="M${x + w * 0.1} ${t - h * 0.19}L${x + w * 0.7} ${t - h * 0.11}L${x + w} ${t + 5}L${x + w * 0.1} ${t + 8}Z" fill="${dark}"/>`;
  return out;
}

/** Pointed stone standing on the floor, or hanging when `h` is negative. */
function spike(x: number, y: number, h: number, w: number, lit: string, dark: string): string {
  return `<path d="M${x - w} ${y}L${x} ${y - h}L${x + w * 0.2} ${y}Z" fill="${lit}"/><path d="M${x} ${y - h}L${x + w} ${y}H${x + w * 0.2}Z" fill="${dark}"/>`;
}

function charred(x: number, y: number, h: number, dark: string, ember: string): string {
  const b = (at: number, s: number, l: number): string => `<path d="M${x} ${y - h * at}L${x + s * h * l} ${y - h * (at + l * 0.8)}l${-s * 3} -5L${x} ${y - h * (at + 0.05)}Z" fill="${dark}"/>`;
  return `<path d="M${x - h * 0.04} ${y}L${x - 3} ${y - h}h5L${x + h * 0.045} ${y}Z" fill="${dark}"/>${b(0.42, 1, 0.24)}${b(0.55, -1, 0.2)}${b(0.7, 1, 0.14)}<rect x="${x - 3}" y="${y - h * 0.24}" width="6" height="${h * 0.09}" fill="${ember}"/>`;
}

/** The great mountain with fire in it. */
function fireMountain(x: number, y: number, w: number, h: number, lit: string, dark: string): string {
  let out = `<path d="M${x - w} ${y}L${x - w * 0.36} ${y - h * 0.52}L${x - w * 0.12} ${y - h}H${x + w * 0.02}V${y}Z" fill="${lit}"/><path d="M${x + w * 0.02} ${y - h}H${x + w * 0.12}L${x + w * 0.34} ${y - h * 0.5}L${x + w} ${y}H${x + w * 0.02}Z" fill="${dark}"/>`;
  for (const [a, b, c] of [[-0.06, -0.2, -0.34], [0.02, 0.06, -0.02], [0.08, 0.2, 0.38]] as const) out += `<path d="M${x + a * w - 5} ${y - h}h10L${x + b * w + 5} ${y - h * 0.62}L${x + c * w} ${y - h * 0.24}L${x + b * w - 6} ${y - h * 0.6}Z" fill="#ff9430"/>`;
  return out;
}

const svg = (body: string): string => `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${body}</svg>`;

/** The colours of a map for its loading screen. A cave has no sky: its haze takes the place. */
export function screenSky(land: Biome, own?: Partial<SkyColors>): SkyColors {
  const p: SkyColors = { ...CONFIG.sky[land], ...own };
  if (land !== 'tunnel') return p;
  const c = (v: string): number => Number.parseInt(v.slice(1), 16);
  return { ...p, top: c(mix(p.fog, 0x08060e, 0.62)), mid: c(mix(p.fog, p.horizon, 0.4)), horizon: c(mix(p.horizon, p.hemiSky, 0.45)), ground: c(mix(p.fog, 0x08060e, 0.5)) };
}

/** `own`: a map's own sky colours. */
export function strips(land: Biome, seed: number, own?: Partial<SkyColors>): Strip[] {
  const biome = baseOf(land);
  const r = new Rng(seed >>> 0);
  const p = screenSky(land, own);
  const ink = 0x15101f;
  const far = ridge(r, 260, biome === 'snow' ? 190 : 110, biome === 'snow' ? 150 : 210, mix(p.horizon, p.mid, 0.55), mix(p.horizon, p.mid, 0.72));
  let mid = ridge(r, 290, 90, 260, mix(p.mid, p.top, 0.35), mix(p.mid, p.top, 0.6));
  if (biome === 'desert') for (let i = 0; i < 3; i++) mid += mesa(260 + i * 520 + r.range(-60, 60), 330, r.range(120, 190), r.range(110, 190), mix(p.mid, p.top, 0.3), mix(p.mid, p.top, 0.62));
  if (land === 'volcano') mid = fireMountain(1040, 340, 520, 290, mix(p.mid, 0x2a2028, 0.62), mix(p.mid, 0x1a1218, 0.78)) + ridge(r, 330, 46, 230, mix(p.mid, 0x2a2028, 0.7), mix(p.mid, 0x1a1218, 0.8));
  if (land === 'savanna') mid = ridge(r, 320, 26, 420, mix(p.horizon, p.mid, 0.6), mix(p.mid, p.top, 0.3)) + mesa(420, 330, 210, 90, mix(p.mid, p.top, 0.25), mix(p.mid, p.top, 0.5));
  if (land === 'coast') {
    // Open water to the horizon, with sails on it
    mid = `<rect y="236" width="${W}" height="164" fill="${mix(p.mid, 0x1579a8, 0.6)}"/>`;
    for (let i = 0; i < 26; i++) mid += `<rect x="${r.range(0, W - 120).toFixed(0)}" y="${r.range(244, 380).toFixed(0)}" width="${r.range(30, 120).toFixed(0)}" height="4" fill="#ffffff38"/>`;
    for (const x of [280, 760, 1290]) mid += `<path d="M${x} 262V196L${x + 34} 258Z" fill="#fcf8f0"/><path d="M${x - 6} 260V206L${x - 30} 258Z" fill="#ff9a5a"/><path d="M${x - 30} 264h68l-12 12h-46Z" fill="#7a4a3a"/>`;
  }
  if (land === 'tunnel') {
    mid = ridge(r, 330, 120, 150, mix(p.mid, p.top, 0.35), mix(p.mid, p.top, 0.6));
    for (let i = 0; i < 22; i++) mid += spike(((i + r.range(0.2, 0.8)) / 22) * W, 0, -r.range(40, 150), r.range(16, 34), mix(p.mid, p.top, 0.4), mix(p.mid, p.top, 0.7));
  }
  const special = land === 'city' || land === 'tunnel' || land === 'coast' || land === 'volcano' || land === 'savanna';
  const plant = (x: number, y: number, h: number, a: string, b: string): string => (land === 'city' ? block(r, x, y, h, a, b) : land === 'tunnel' ? spike(x, y, h * r.range(0.4, 0.9), h * 0.12, a, b) : land === 'coast' ? palm(x, y, h, a, b) : land === 'volcano' ? charred(x, y, h * 0.8, b, '#ff8a2a') : land === 'savanna' ? acacia(x, y, h * 0.8, a, b) : biome === 'desert' ? cactus(x, y, h * 0.62, a, b) : pine(x, y, h, a, b, biome === 'snow' ? mix(p.hemiSky, p.mid, 0.25) : null));
  let trees = '';
  const T = land === 'savanna' ? 8 : land === 'coast' || land === 'volcano' ? 12 : land === 'city' ? 20 : biome === 'desert' ? 11 : 26;
  const tl = special ? mix(p.top, p.horizon, 0.26) : biome === 'forest' ? mix(0x3f5a34, p.mid, 0.35) : mix(p.top, p.horizon, 0.22);
  const td = special ? mix(p.top, ink, 0.45) : biome === 'forest' ? mix(0x1f3326, p.top, 0.45) : mix(p.top, ink, 0.25);
  for (let i = 0; i < T; i++) trees += plant(((i + r.range(0.2, 0.8)) / T) * (W - 80) + 40, 385 + r.range(-8, 6), r.range(120, 230), tl, td);
  trees += `<rect y="372" width="${W}" height="28" fill="${mix(p.ground, p.mid, 0.18)}"/>`;
  let near = '';
  const N = biome === 'desert' || special ? 2 : 3;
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
