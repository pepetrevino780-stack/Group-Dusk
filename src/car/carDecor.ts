// Liveries, decals and the race number (section 13.9): one 1024x1024 canvas atlas per car instance,
// drawn from the CarLook, mapped onto a few thin quads (body sides, doors, hood). Door / hood
// quads are children of the door / hood nodes, so they hang and fly off with the panels.
// Patterns are drawn in chassis coordinates, so side and door quads line up. Cosmetic only.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { CarId, CarLook } from '../types';
import { getCarDef, wheelRoom } from './carDefs';
import { archTop, deckY, folds, halfAt, hoodY, shellColumns, sideZ, warpX } from './bodyShape';
import { BODY } from './bodySpec';
import { kitSilhouette } from './kit';
import { cabinShape } from './carCabin';
import { paintShade } from './parts';
import { SIL, carLayout } from './layout';
import { liveryArt, type SidePen, type TopPen } from './liveries';
import type { CarNodeName } from './carModel';

const SIZE = 1024;
const D = CONFIG.decor;

/** A canvas cell and the chassis-space rectangle it shows (x along the car, y up). */
interface Cell {
  px: number;
  py: number;
  pw: number;
  ph: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** Drawn the other way round (left side of the car). */
  flip: boolean;
}

const INK = '#1a1030';
const CREAM = '#fff4e0';

const ROWS = 4;

/** Panel on the car's right (side = 1) or left (-1), cut around the wheel arches; UVs from an atlas
 *  cell. off = distance out from the body; ox, oy, oz: where the parent node sits. */
function sidePanel(carId: CarId, x0: number, x1: number, y0: number, y1: number, off: number, side: number, c: Cell, ox = 0, oy = 0, oz = 0): THREE.BufferGeometry {
  const xs = shellColumns(carId, x0, x1);
  const room = wheelRoom(carId);
  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const ys = folds(carId);
  const n = ROWS + ys.length;
  xs.forEach((x, i) => {
    const hi = Math.min(y1, deckY(carId, x) - BODY[carId].shoulder * 0.6);
    const lo = Math.min(hi, Math.max(y0, archTop(carId, x) + D.archGapM));
    const f = (x - c.x0) / (c.x1 - c.x0);
    const u = (c.px + (c.flip ? 1 - f : f) * c.pw) / SIZE;
    const rows = [...Array.from({ length: ROWS + 1 }, (_, j) => lo + ((hi - lo) * j) / ROWS), ...ys.map((y) => Math.min(hi, Math.max(lo, y)))].sort((a, b) => a - b);
    for (const y of rows) {
      const z = side * (sideZ(carId, x, y) + off);
      pos.push(warpX(carId, x, y, z) - ox, y - oy, z - oz);
      uv.push(u, 1 - (c.py + ((c.y1 - y) / (c.y1 - c.y0)) * c.ph) / SIZE);
      const k = paintShade(x, y, room);
      col.push(k, k, k);
    }
    if (i === 0) return;
    for (let j = 0; j < n; j++) {
      const k = i * (n + 1) + j;
      const p = k - (n + 1);
      if (side > 0) idx.push(p, k, k + 1, p, k + 1, p + 1);
      else idx.push(p, k + 1, k, p, p + 1, k + 1);
    }
  });
  return finish(pos, uv, col, idx);
}

function finish(pos: number[], uv: number[], col: number[], idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Panel on a curved top surface; at(u, v) = its points (u along the cell, v down it). */
function topPanel(c: Cell, at: (u: number, v: number) => readonly [number, number, number]): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const n = 11;
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= n; j++) {
      pos.push(...at(i / n, j / n));
      uv.push((c.px + (c.pw * i) / n) / SIZE, 1 - (c.py + (c.ph * j) / n) / SIZE);
      if (i < n && j < n) {
        const k = i * (n + 1) + j;
        idx.push(k, k + 1, k + n + 2, k, k + n + 2, k + n + 1);
      }
    }
  }
  return finish(pos, uv, new Array<number>(pos.length).fill(1), idx);
}

// ---------- glyphs (drawn centred at 0,0 in a unit box of size 1) ----------
function poly(ctx: CanvasRenderingContext2D, pts: ReadonlyArray<readonly [number, number]>): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
}

function starPts(n: number, ro: number, ri: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? ro : ri;
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    out.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return out;
}

/** Draw decal `id` filling roughly [-0.5, 0.5]^2 (caller sets transform). */
function drawGlyph(ctx: CanvasRenderingContext2D, id: string, fill: string, ink: string): void {
  ctx.fillStyle = fill;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 0.05;
  ctx.lineJoin = 'round';
  switch (id) {
    case 'decal-star':
      poly(ctx, starPts(5, 0.5, 0.21));
      ctx.fill();
      ctx.stroke();
      break;
    case 'decal-bolt':
      poly(ctx, [[0.12, -0.5], [-0.28, 0.06], [-0.02, 0.06], [-0.14, 0.5], [0.3, -0.1], [0.04, -0.1], [0.18, -0.5]]);
      ctx.fill();
      ctx.stroke();
      break;
    case 'decal-sun': {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, 0.46, Math.PI, 0);
      ctx.closePath();
      ctx.clip();
      ctx.fillRect(-0.5, -0.5, 1, 0.5);
      ctx.fillStyle = ink;
      for (let k = 0; k < 4; k++) ctx.fillRect(-0.5, -0.06 - k * 0.09, 1, 0.025 + k * 0.006);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(0, 0, 0.46, Math.PI, 0);
      ctx.closePath();
      ctx.stroke();
      break;
    }
    case 'decal-chevron':
      for (let k = 0; k < 3; k++) {
        const x = -0.36 + k * 0.28;
        poly(ctx, [[x, -0.42], [x + 0.22, 0], [x, 0.42], [x - 0.1, 0.42], [x + 0.12, 0], [x - 0.1, -0.42]]);
        ctx.fill();
        ctx.stroke();
      }
      break;
    case 'decal-checker': {
      const n = 5;
      const s = 1 / n;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          ctx.fillStyle = (i + j) % 2 === 0 ? fill : ink;
          ctx.fillRect(-0.5 + i * s, -0.5 + j * s, s, s);
        }
      }
      ctx.strokeRect(-0.5, -0.5, 1, 1);
      break;
    }
    case 'decal-palm':
      ctx.fillStyle = ink;
      poly(ctx, [[-0.04, 0.5], [0.04, 0.5], [0.08, -0.15], [0.0, -0.15]]);
      ctx.fill();
      ctx.fillStyle = fill;
      for (const [a, l] of [[-2.6, 0.45], [-2.0, 0.4], [-1.1, 0.4], [-0.5, 0.45], [-1.57, 0.3]] as const) {
        ctx.save();
        ctx.translate(0.04, -0.18);
        ctx.rotate(a);
        ctx.beginPath();
        ctx.ellipse(l / 2, 0, l / 2, 0.07, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      break;
    case 'decal-wings':
      for (const s of [-1, 1]) {
        poly(ctx, [[0.06 * s, -0.05], [0.5 * s, -0.3], [0.44 * s, -0.12], [0.5 * s, -0.08], [0.4 * s, 0.06], [0.44 * s, 0.1], [0.06 * s, 0.12]]);
        ctx.fill();
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0.03, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 'decal-laurel':
      // Two branches that nearly meet at the top, a star between them
      for (const s of [-1, 1]) for (let k = 0; k < 6; k++) {
        const a = 0.35 + k * 0.42;
        ctx.save();
        ctx.translate(s * 0.4 * Math.sin(a), 0.4 * Math.cos(a));
        ctx.rotate(-s * (a + 0.5));
        ctx.beginPath();
        ctx.ellipse(0, -0.02, 0.062, 0.145, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      poly(ctx, Array.from({ length: 10 }, (_v, i) => [Math.sin((i * Math.PI) / 5) * (i % 2 ? 0.08 : 0.19), 0.02 - Math.cos((i * Math.PI) / 5) * (i % 2 ? 0.08 : 0.19)] as [number, number]));
      ctx.fill();
      ctx.stroke();
      break;
    case 'decal-crown':
      poly(ctx, [[-0.45, 0.32], [-0.45, -0.25], [-0.22, 0.02], [0, -0.38], [0.22, 0.02], [0.45, -0.25], [0.45, 0.32]]);
      ctx.fill();
      ctx.stroke();
      break;
    default:
      break;
  }
}

type Ctx = CanvasRenderingContext2D;

/** Chassis -> canvas for one cell; the left side of the car reads the other way round. */
interface Map2 { X: (x: number) => number; Y: (y: number) => number; k: number; dir: number }

function mapOf(c: Cell): Map2 {
  const sx = c.pw / (c.x1 - c.x0);
  const sy = c.ph / (c.y1 - c.y0);
  return {
    X: (x) => (c.flip ? c.px + (c.x1 - x) * sx : c.px + (x - c.x0) * sx),
    Y: (y) => c.py + (c.y1 - y) * sy,
    k: sy,
    dir: c.flip ? -1 : 1,
  };
}

function shape(ctx: Ctx, m: Map2, pts: ReadonlyArray<readonly [number, number]>, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(m.X(x), m.Y(y)) : ctx.lineTo(m.X(x), m.Y(y))));
  ctx.closePath();
  ctx.fill();
}

/** Ribbon that sweeps from low at the nose to high at the tail. */
function ribbon(ctx: Ctx, m: Map2, x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, fill: string): void {
  const top: Array<readonly [number, number]> = [];
  const low: Array<readonly [number, number]> = [];
  for (let i = 0; i <= 28; i++) {
    const t = i / 28;
    const e = t * t * (3 - 2 * t);
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * e;
    const w = (w0 + (w1 - w0) * t) / 2;
    top.push([x, y + w]);
    low.push([x, y - w]);
  }
  shape(ctx, m, [...top, ...low.reverse()], fill);
}

/** Works colours: each car wears its own graphic until another livery is bought. */
const WORKS: Record<CarId, 'ribbons' | 'slash' | 'rays' | 'steps' | 'dusk' | 'blocks' | 'wave' | 'rings' | 'dunes'> = { comet: 'steps', vagn: 'steps', lucciola: 'rays', mule: 'slash', spectra: 'rings', ferro: 'slash', titan: 'dunes', blitz: 'slash', sturm: 'blocks', zero: 'ribbons', tempest: 'wave', kaze: 'ribbons', leggenda: 'dusk' };

/** Points of an arc (rad, 0 = toward the nose, up = positive), for rings: out along r1, back along r0. */
function arc(x: number, y: number, r0: number, r1: number, a0: number, a1: number, squash = 1): Array<readonly [number, number]> {
  const out: Array<readonly [number, number]> = [];
  for (let k = 0; k <= 24; k++) out.push([x + Math.cos(a0 + ((a1 - a0) * k) / 24) * r1 * squash, y + Math.sin(a0 + ((a1 - a0) * k) / 24) * r1]);
  for (let k = 24; k >= 0; k--) out.push([x + Math.cos(a0 + ((a1 - a0) * k) / 24) * r0 * squash, y + Math.sin(a0 + ((a1 - a0) * k) / 24) * r0]);
  return out;
}

/** Three lines of evening light, from high to low: the colours of the Vesper works team. */
const DUSK_LINES = ['#ffb04a', '#e8604c', '#5a2a8a'] as const;

function mix(a: string, b: string, t: number): string {
  return `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
}

/** Pens for the designs of liveries.ts. The left side of the car reads the other way round, words do not. */
function sidePen(ctx: Ctx, c: Cell, m: Map2): SidePen {
  return {
    poly: (pts, color) => shape(ctx, m, pts, color),
    band: (y0, y1, color) => shape(ctx, m, [[-3, y0], [3, y0], [3, y1], [-3, y1]], color),
    sweep: (x0, y0, x1, y1, w0, w1, color) => ribbon(ctx, m, x0, y0, x1, y1, w0, w1, color),
    fade: (x0, x1, y0, y1, color) => {
      const g = ctx.createLinearGradient(m.X(x0), 0, m.X(x1), 0);
      g.addColorStop(0, color);
      g.addColorStop(1, `${color}00`);
      ctx.fillStyle = g;
      ctx.fillRect(c.px, m.Y(y1), c.pw, m.Y(y0) - m.Y(y1));
    },
    disc: (x, y, r, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(m.X(x), m.Y(y), Math.abs(m.X(x + r) - m.X(x)), r * m.k, 0, 0, Math.PI * 2);
      ctx.fill();
    },
    word: (text, x, y, h, color) => {
      // Metres per pixel differ along and up the car
      const sx = Math.abs(m.X(1) - m.X(0)) / m.k;
      ctx.save();
      ctx.translate(m.X(x), m.Y(y));
      ctx.scale(sx, 1);
      word(ctx, text, 0, 0, h * m.k, color);
      ctx.restore();
    },
  };
}
function topPen(ctx: Ctx, c: Cell): TopPen {
  const m: Map2 = { X: (x) => c.px + x * c.pw, Y: (y) => c.py + y * c.ph, k: c.ph, dir: 1 };
  return {
    poly: (pts, color) => shape(ctx, m, pts, color),
    band: (v0, v1, color) => shape(ctx, m, [[-0.02, v0], [1.02, v0], [1.02, v1], [-0.02, v1]], color),
    sweep: (u0, v0, u1, v1, w0, w1, color) => ribbon(ctx, m, u0, v0, u1, v1, w0, w1, color),
    disc: (u, v, r, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(m.X(u), m.Y(v), r * c.pw, r * c.pw, 0, 0, Math.PI * 2);
      ctx.fill();
    },
  };
}

/** Livery on the flanks and doors, in chassis coordinates. */
function drawSide(ctx: Ctx, c: Cell, look: CarLook, carId: CarId, L: number, yb: number, belt: number): void {
  const m = mapOf(c);
  const sec = look.secondary;
  const deep = mix(sec, look.primary, 0.45);
  ctx.save();
  ctx.beginPath();
  ctx.rect(c.px, c.py, c.pw, c.ph);
  ctx.clip();
  const mid = (yb + belt) / 2;
  const band = (y0: number, y1: number, color: string): void => shape(ctx, m, [[-3, y0], [3, y0], [3, y1], [-3, y1]], color);
  const art = liveryArt(look.liveryId);
  if (art) {
    art.side(sidePen(ctx, c, m));
    ctx.restore();
    return;
  }
  switch (look.liveryId) {
    case 'livery-stripes':
      band(mid + 0.06, mid + 0.12, sec);
      band(mid - 0.04, mid + 0.02, sec);
      break;
    case 'livery-band':
      band(mid - 0.08, mid + 0.14, sec);
      band(mid + 0.14, mid + 0.165, CREAM);
      break;
    case 'livery-split':
      band(yb - 1, mid, sec);
      band(mid, mid + 0.022, CREAM);
      break;
    case 'livery-hoops':
      for (const f of [0.2, 0.55]) shape(ctx, m, [[-L / 2 + L * f, -1], [-L / 2 + L * f + 0.22, -1], [-L / 2 + L * f + 0.22, 1], [-L / 2 + L * f, 1]], sec);
      break;
    case 'livery-sunset':
    case 'livery-dusk': {
      const dusk = look.liveryId === 'livery-dusk';
      const g = dusk ? ctx.createLinearGradient(0, m.Y(belt), 0, m.Y(yb)) : ctx.createLinearGradient(m.X(-L / 2), 0, m.X(L / 2), 0);
      g.addColorStop(0, dusk ? '#2b1055' : sec);
      g.addColorStop(0.55, '#e8604c');
      g.addColorStop(1, dusk ? '#ffb04a' : '#ffb04a00');
      ctx.fillStyle = g;
      const y = m.Y(mid + (dusk ? 0.02 : 0.1));
      ctx.fillRect(c.px, y, c.pw, c.py + c.ph - y);
      if (dusk) band(mid + 0.02, mid + 0.045, CREAM);
      break;
    }
    case 'livery-roxy':
      // Hazard teeth along the sill
      band(yb - 1, yb + 0.1, sec);
      for (let x = -3; x < 3; x += 0.36) shape(ctx, m, [[x, yb + 0.02], [x + 0.18, yb + 0.02], [x + 0.36, mid + 0.06], [x + 0.18, mid + 0.06]], sec);
      band(mid + 0.1, mid + 0.13, '#ffd166');
      break;
    case 'livery-silas':
      // Clock ticks: a clean line with even marks
      band(mid - 0.02, mid + 0.1, sec);
      band(mid - 0.055, mid - 0.035, '#5ad8ff');
      for (let x = -2.4, k = 0; x < 2.4; x += 0.2, k++) shape(ctx, m, [[x, mid + 0.1], [x + 0.035, mid + 0.1], [x + 0.035, mid + (k % 5 ? 0.15 : 0.22)], [x, mid + (k % 5 ? 0.15 : 0.22)]], sec);
      break;
    case 'livery-wren':
      // A fox tail: sweeps up to the back and ends in a white tip
      ribbon(ctx, m, 1.8, -0.36, -1.35, 0.06, 0.03, 0.3, sec);
      ribbon(ctx, m, -1.3, 0.05, -2.2, 0.16, 0.3, 0.12, CREAM);
      ribbon(ctx, m, 1.6, -0.2, -1.3, 0.2, 0.012, 0.05, CREAM);
      break;
    case 'livery-juno':
      // Arrows that grow toward the nose
      for (let k = 0; k < 7; k++) {
        const x = -2 + k * 0.52;
        const hh = 0.05 + k * 0.026;
        shape(ctx, m, [[x, mid - hh], [x + 0.16, mid - hh], [x + 0.42, mid], [x + 0.16, mid + hh], [x, mid + hh], [x + 0.26, mid]], k % 3 === 2 ? CREAM : sec);
      }
      band(yb - 1, yb + 0.07, sec);
      break;
    case 'livery-greta':
      // Old works colours: a chequered belt between two lines
      for (let x = -3, k = 0; x < 3; x += 0.12, k++) for (const row of [0, 1]) if ((k + row) % 2 === 0) shape(ctx, m, [[x, mid - 0.06 + row * 0.08], [x + 0.12, mid - 0.06 + row * 0.08], [x + 0.12, mid + 0.02 + row * 0.08], [x, mid + 0.02 + row * 0.08]], sec);
      band(mid + 0.12, mid + 0.145, sec);
      band(mid - 0.105, mid - 0.08, sec);
      break;
    case 'livery-plain':
      break;
    default:
      switch (WORKS[carId]) {
        case 'ribbons':
          ribbon(ctx, m, 1.7, -0.34, -2.1, 0.12, 0.05, 0.34, sec);
          ribbon(ctx, m, 1.3, -0.4, -2.1, -0.16, 0.02, 0.12, CREAM);
          ribbon(ctx, m, 1.9, -0.16, -0.7, 0.2, 0.015, 0.07, deep);
          break;
        case 'slash':
          for (const [x, w, col] of [[-0.18, 0.44, sec], [-0.72, 0.14, CREAM], [-0.94, 0.14, deep], [-1.16, 1.4, sec]] as const) shape(ctx, m, [[x, -0.5], [x - w, -0.5], [x - w + 0.42, 0.4], [x + 0.42, 0.4]], col);
          break;
        case 'rays':
          for (let i = 0; i < 7; i++) {
            const a0 = Math.PI - 0.52 + i * 0.13;
            shape(ctx, m, [[1.25, -0.36], [1.25 + Math.cos(a0) * 4, -0.36 + Math.sin(a0) * 2.4], [1.25 + Math.cos(a0 + 0.065) * 4, -0.36 + Math.sin(a0 + 0.065) * 2.4]], i % 3 === 1 ? CREAM : i % 3 === 2 ? deep : sec);
          }
          break;
        case 'dusk':
          // Along the waist, then up over the hip to the wing
          DUSK_LINES.forEach((col, i) => {
            const y = -0.035 - i * 0.052;
            const k = i * 0.045;
            shape(ctx, m, [[3, y], [-0.52 - k, y], [-0.86 - k, y + 0.3], [-3, y + 0.3], [-3, y + 0.256], [-0.835 - k, y + 0.256], [-0.5 - k, y - 0.044], [3, y - 0.044]], col);
          });
          break;
        case 'blocks': {
          // White from the front wheel back, edged in the second colour, a dark line above
          const navy = mix(look.primary, INK, 0.6);
          shape(ctx, m, [[-3, -1], [0.28, -1], [0.74, 0.045], [-3, 0.045]], '#fbf7ee');
          shape(ctx, m, [[0.36, -1], [0.56, -1], [1.06, 0.135], [-3, 0.135], [-3, 0.045], [0.84, 0.045]], sec);
          shape(ctx, m, [[0.62, -1], [0.7, -1], [1.23, 0.19], [-3, 0.19], [-3, 0.158], [1.13, 0.158]], navy);
          shape(ctx, m, [[-3, -0.36], [0.5, -0.36], [0.54, -0.27], [-3, -0.27]], navy);
          break;
        }
        case 'wave': {
          // A swell that rises from the front wheel to the tail, a deeper one inside it, a warm line on its crest
          const crest = (o: number): Array<readonly [number, number]> => Array.from({ length: 25 }, (_v, k) => { const x = 2.2 - k * 0.2; const t = Math.max(0, Math.min(1, (1.5 - x) / 3)); return [x, -0.33 + 0.5 * t * t * (3 - 2 * t) + o] as const; });
          shape(ctx, m, [...crest(0.045), ...crest(0.012).reverse()], '#ff8a3a');
          shape(ctx, m, [...crest(0), [-3, -1], [3, -1]], sec);
          shape(ctx, m, [...crest(-0.13), [-3, -1], [3, -1]], mix(sec, '#0b2f45', 0.55));
          break;
        }
        case 'rings': {
          // Rings of light round the rear wheel, running out along the sill
          const [x, y] = [-1.12, -0.3];
          [['#ffb04a', 0.44], [CREAM, 0.56], [sec, 0.68]].forEach(([col, r]) => {
            const w = 0.1;
            shape(ctx, m, arc(x, y, Number(r), Number(r) + w, -0.2, Math.PI + 0.2), String(col));
          });
          shape(ctx, m, [[-0.36, -0.36], [0.62, -0.36], [0.7, -0.3], [-0.36, -0.3]], '#ffb04a');
          shape(ctx, m, [[-0.36, -0.28], [0.72, -0.28], [0.8, -0.22], [-0.36, -0.22]], CREAM);
          shape(ctx, m, [[-0.36, -0.2], [0.82, -0.2], [0.9, -0.14], [-0.36, -0.14]], sec);
          break;
        }
        case 'dunes': {
          // Dunes along the flank, the sun going down behind them over the rear wheel
          shape(ctx, m, arc(-1.5, 0.12, 0, 0.2, 0, Math.PI * 2), '#e8604c');
          const dune = (h: number, p: number, a: number): Array<readonly [number, number]> => Array.from({ length: 49 }, (_v, k) => { const x = 2.4 - k * 0.1; const u = ((x * 0.62 + p) % 1 + 1) % 1; return [x, h + a * (u < 0.7 ? u / 0.7 : (1 - u) / 0.3)] as const; });
          shape(ctx, m, [...dune(0.02, 0.35, 0.17), [-3, -1], [3, -1]], mix(sec, look.primary, 0.5));
          shape(ctx, m, [...dune(-0.08, 0, 0.18), [-3, -1], [3, -1]], sec);
          break;
        }
        case 'steps':
          [sec, mix(sec, '#ffb04a', 0.55), deep].forEach((col, i) => {
            const y = -0.13 - i * 0.068;
            shape(ctx, m, [[3, y], [-0.42 - i * 0.1, y], [-0.86 - i * 0.1, y + 0.44], [-3, y + 0.44], [-3, y + 0.38], [-0.82 - i * 0.1, y + 0.38], [-0.44 - i * 0.1, y - 0.058], [3, y - 0.058]], col);
          });
          break;
      }
  }
  ctx.restore();
}

function word(ctx: Ctx, text: string, x: number, y: number, h: number, fill: string, plate?: string, rot = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.font = `italic bold ${Math.round(h)}px 'Russo One', system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (plate) {
    const w = ctx.measureText(text).width + h * 0.6;
    ctx.fillStyle = plate;
    ctx.fillRect(-w / 2, -h * 0.68, w, h * 1.3);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, 0, h * 0.04);
  ctx.restore();
}

/** Black on light paint, cream on dark. */
function inkOn(color: string): string {
  const c = new THREE.Color(color);
  return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 > 0.3 ? INK : CREAM;
}

export interface DecorParts {
  hood: THREE.Object3D;
  doorL: THREE.Object3D;
  doorR: THREE.Object3D;
  body: THREE.Object3D;
}

export class CarDecor {
  private readonly ctx: Ctx | null;
  private readonly texture: THREE.CanvasTexture | null;
  readonly material: THREE.MeshStandardMaterial;
  private readonly meshes: THREE.Mesh[] = [];
  private readonly cells: { sideR: Cell; sideL: Cell; doorR: Cell; doorL: Cell; hood: Cell; roof: Cell; banner: Cell };
  private readonly carId: CarId;
  private readonly L: number;

  constructor(carId: CarId, nodes: Record<CarNodeName, THREE.Object3D>) {
    this.carId = carId;
    const def = getCarDef(carId);
    const lay = carLayout(carId);
    const b = BODY[carId];
    const cab = cabinShape(carId);
    const front = SIL[carId].cabinFront;
    const yb = CONFIG.carModel.bodyBottom;
    const L = def.cfg.dims.hx * 2;
    this.L = L;
    const sy0 = yb + Math.max(D.sideBottomM, b.cladding + 0.01);
    const sy1 = b.belt - 0.03;
    const sx0 = -L / 2 + D.sideTailM;
    const sx1 = L / 2 - D.sideNoseM;
    const dx1 = front - 0.05;
    const dx0 = dx1 - lay.doorLen;
    const dy0 = yb + 0.14;
    const dy1 = b.belt - 0.034;
    const half = SIZE / 2;
    const side = { px: 0, pw: SIZE, ph: 150, x0: sx0, x1: sx1, y0: sy0, y1: sy1 };
    const door = { py: 304, pw: half, ph: Math.min(236, Math.round((half * (dy1 - dy0)) / (dx1 - dx0))), x0: dx0, x1: dx1, y0: dy0, y1: dy1 };
    const hoodZ = halfAt(carId, front) * b.hoodHalf * 0.95;
    const roofZ = b.zRoof * 0.94;
    this.cells = {
      sideR: { ...side, py: 0, flip: false },
      sideL: { ...side, py: 152, flip: true },
      doorR: { ...door, px: 0, flip: false },
      doorL: { ...door, px: half, flip: true },
      hood: { px: half, py: 544, pw: half, ph: 480, x0: 0.03, x1: lay.hoodLen - 0.04, y0: -hoodZ, y1: hoodZ, flip: false },
      roof: { px: 0, py: 544, pw: half, ph: 400, x0: cab.rr + 0.06, x1: cab.rf - 0.06, y0: -roofZ, y1: roofZ, flip: false },
      banner: { px: 0, py: 948, pw: half, ph: 76, x0: -1, x1: 1, y0: 0, y1: 1, flip: false },
    };
    const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (canvas) {
      canvas.width = SIZE;
      canvas.height = SIZE;
    }
    this.ctx = canvas?.getContext('2d') ?? null;
    this.texture = canvas ? new THREE.CanvasTexture(canvas) : null;
    if (this.texture) {
      this.texture.colorSpace = THREE.SRGBColorSpace;
      this.texture.anisotropy = 8;
    }
    this.material = new THREE.MeshStandardMaterial({ map: this.texture, transparent: true, depthWrite: false, alphaTest: 0.03, roughness: 0.4, metalness: 0.1, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const add = (g: THREE.BufferGeometry, parent: THREE.Object3D): void => {
      const mesh = new THREE.Mesh(g, this.material);
      mesh.name = 'decor';
      mesh.receiveShadow = true;
      parent.add(mesh);
      this.meshes.push(mesh);
    };
    const C = this.cells;
    for (const [s, cell] of [[1, C.sideR], [-1, C.sideL]] as const) {
      if (dx0 > sx0) add(sidePanel(carId, sx0, dx0, sy0, sy1, D.sideOffsetM, s, cell), nodes.body);
      if (dx1 < sx1) add(sidePanel(carId, dx1, sx1, sy0, sy1, D.sideOffsetM, s, cell), nodes.body);
    }
    for (const [name, s, cell] of [['doorR', 1, C.doorR], ['doorL', -1, C.doorL]] as const) {
      const p = lay.parts[name].pivot;
      add(sidePanel(carId, dx0, dx1, dy0, dy1, D.doorOffsetM, s, cell, p.x, p.y, p.z), nodes[name]);
    }
    const hp = lay.parts.hood.pivot;
    const h = C.hood;
    add(topPanel(h, (u, v) => {
      const x = h.x0 + (h.x1 - h.x0) * u;
      const w = Math.min(1, (sideZ(carId, x + hp.x, deckY(carId, x + hp.x)) * b.hoodHalf * 0.95) / hoodZ);
      const z = (h.y0 + (h.y1 - h.y0) * v) * w;
      return [x, hoodY(carId, x + hp.x, z) - hp.y + D.hoodLiftM, z];
    }), nodes.hood);
    const r = C.roof;
    add(topPanel(r, (u, v) => {
      const p = cab.roofAt(r.x0 + (r.x1 - r.x0) * u, (v * 2 - 1) * 0.92);
      return [p[0], p[1] + 0.006, p[2]];
    }), nodes.body);
    // Sun strip across the top of the windscreen (read from the front)
    add(topPanel(C.banner, (u, v) => {
      const p = cab.screen((u * 2 - 1) * 0.935, 0.95 - v * 0.15);
      return [p[0] + 0.007, p[1] + 0.006, -p[2]];
    }), nodes.body);
  }

  /** Redraw the atlas for a look (called on construction and on every change). */
  draw(look: CarLook): void {
    const ctx = this.ctx;
    if (!ctx || !this.texture) return;
    ctx.clearRect(0, 0, SIZE, SIZE);
    const C = this.cells;
    const b = BODY[this.carId];
    const yb = CONFIG.carModel.bodyBottom;
    const plain = look.liveryId === 'livery-plain';
    const num = String(Math.max(0, Math.min(99, Math.round(look.raceNumber))));
    const decal = (id: string | undefined, x: number, y: number, size: number, rot = 0): void => {
      if (!id) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.scale(size, size);
      drawGlyph(ctx, id, look.secondary, INK);
      ctx.restore();
    };
    for (const c of [C.sideR, C.sideL, C.doorR, C.doorL]) drawSide(ctx, c, look, this.carId, this.L, yb, b.belt);
    for (const c of [C.sideR, C.sideL]) {
      const m = mapOf(c);
      decal(look.decalIds[2], m.X(-0.75), m.Y(0.06), 0.26 * m.k);
    }
    for (const c of [C.doorR, C.doorL]) {
      // Door plate: event strip over a big number
      const m = mapOf(c);
      const w = 0.36 * m.k;
      const hgt = 0.37 * m.k;
      const cx = m.X((c.x0 + c.x1) / 2 - 0.04);
      const cy = m.Y((c.y0 + c.y1) / 2 + 0.01);
      ctx.fillStyle = INK;
      ctx.fillRect(cx - w / 2 - 4, cy - hgt / 2 - 4, w + 8, hgt + 8);
      ctx.fillStyle = CREAM;
      ctx.fillRect(cx - w / 2, cy - hgt / 2 + hgt * 0.2, w, hgt * 0.8);
      word(ctx, 'DUSK RALLY', cx, cy - hgt * 0.4, hgt * 0.13, '#ffb04a');
      ctx.fillStyle = INK;
      ctx.font = `bold ${Math.round(hgt * (num.length > 1 ? 0.68 : 0.78))}px 'Russo One', system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(num, cx, cy + hgt * 0.13, w * 0.92);
      if (!plain) {
        // Small sponsors in the corners of the door
        word(ctx, 'NOVALUBE', m.X(c.x1 - 0.17), m.Y(c.y1 - 0.055), 0.042 * m.k, CREAM, INK);
        word(ctx, 'KITE TYRES', m.X(c.x0 + 0.2), m.Y(c.y0 + 0.05), 0.042 * m.k, INK, CREAM);
      }
      decal(look.decalIds[1], m.X(c.x1 - 0.2), cy, 0.22 * m.k);
    }
    // Hood (nose to the right of the cell) and roof
    const top = (c: Cell, hood: boolean): void => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(c.px, c.py, c.pw, c.ph);
      ctx.clip();
      const cy = c.py + c.ph / 2;
      ctx.fillStyle = look.secondary;
      const l = look.liveryId;
      const art = liveryArt(l);
      if (art) art.top(topPen(ctx, c), hood);
      else if (l === 'livery-stripes' || l === 'livery-dusk') for (const s of [-1, 1]) ctx.fillRect(c.px, cy + s * c.ph * 0.13 - c.ph * 0.055, c.pw, c.ph * 0.11);
      else if (l === 'livery-hoops') ctx.fillRect(c.px + c.pw * 0.4, c.py, c.pw * 0.2, c.ph);
      else if (l === null) {
        const w = WORKS[this.carId];
        const deep = mix(look.secondary, look.primary, 0.45);
        const m: Map2 = { X: (x) => c.px + x * c.pw, Y: (y) => c.py + y * c.ph, k: c.ph, dir: 1 };
        if (w === 'ribbons') {
          ribbon(ctx, m, 1.05, 0.1, -0.05, 0.86, 0.04, 0.34, look.secondary);
          ribbon(ctx, m, 1.05, 0.2, -0.05, 1.02, 0.02, 0.1, CREAM);
          ribbon(ctx, m, 1.05, 0.0, -0.05, 0.58, 0.01, 0.07, deep);
        } else if (w === 'slash') for (const [x, d, col] of [[0.98, 0.22, look.secondary], [0.68, 0.07, CREAM], [0.56, 0.07, deep]] as const) shape(ctx, m, [[x, 0], [x - d, 0], [x - d - 0.3, 1], [x - 0.3, 1]], col);
        else if (w === 'rays') for (let i = 0; i < 9; i++) {
          const a = Math.PI * (0.62 + i * 0.095);
          shape(ctx, m, [[1.05, 0.5], [1.05 + Math.cos(a) * 2, 0.5 + Math.sin(a) * 2], [1.05 + Math.cos(a + 0.15) * 2, 0.5 + Math.sin(a + 0.15) * 2]], i % 3 === 1 ? CREAM : i % 3 === 2 ? deep : look.secondary);
        } else if (w === 'dusk') {
          // From the nose they open toward the windscreen
          for (const s of [-1, 1]) DUSK_LINES.forEach((col, i) => shape(ctx, m, [[1.05, 0.5 + s * (0.05 + i * 0.042)], [1.05, 0.5 + s * (0.085 + i * 0.042)], [-0.05, 0.5 + s * (0.165 + i * 0.085)], [-0.05, 0.5 + s * (0.095 + i * 0.085)]], col));
        } else if (w === 'blocks') {
          shape(ctx, m, [[-0.05, 0.24], [1.05, 0.32], [1.05, 0.68], [-0.05, 0.76]], look.secondary);
          shape(ctx, m, [[-0.05, 0.3], [1.05, 0.37], [1.05, 0.63], [-0.05, 0.7]], '#fbf7ee');
        } else if (w === 'wave') {
          for (const s of [-1, 1]) {
            const e = (o: number): Array<readonly [number, number]> => Array.from({ length: 13 }, (_v, k) => { const t = k / 12; return [1.05 - t * 1.1, 0.5 + s * (0.5 - (0.05 + 0.25 * t * t) + o)] as const; });
            shape(ctx, m, [...e(-0.05), ...e(-0.025).reverse()], '#ff8a3a');
            shape(ctx, m, [...e(0), [-0.05, 0.5 + s * 0.6], [1.05, 0.5 + s * 0.6]], look.secondary);
          }
        } else if (w === 'rings') {
          // The same rings, let down onto the hood from the windscreen
          [[look.secondary, 0.5], [CREAM, 0.38], ['#ffb04a', 0.26]].forEach(([col, r]) => shape(ctx, m, arc(hood ? -0.12 : 1.12, 0.5, Number(r) - 0.085, Number(r), 0, Math.PI * 2, 1.35), String(col)));
        } else if (w === 'dunes') {
          for (const s of [-1, 1]) {
            shape(ctx, m, [[-0.05, 0.5 + s * 0.24], [1.05, 0.5 + s * 0.24], [1.05, 0.5 + s * 0.3], [-0.05, 0.5 + s * 0.3]], mix(look.secondary, look.primary, 0.5));
            shape(ctx, m, [[-0.05, 0.5 + s * 0.32], [1.05, 0.5 + s * 0.32], [1.05, 0.5 + s * 0.6], [-0.05, 0.5 + s * 0.6]], look.secondary);
          }
        } else [look.secondary, mix(look.secondary, '#ffb04a', 0.55), deep].forEach((col, i) => shape(ctx, m, [[-0.1, 0.1 + i * 0.085], [1.1, 0.1 + i * 0.085], [1.1, 0.17 + i * 0.085], [-0.1, 0.17 + i * 0.085]], col));
      }
      // Reads from the front on the hood, from behind on the roof
      const rot = hood ? -Math.PI / 2 : Math.PI / 2;
      if (hood) {
        if (look.decalIds[0]) decal(look.decalIds[0], c.px + c.pw * 0.5, cy, c.ph * 0.42, -Math.PI / 2);
        else if (liveryArt(l)) word(ctx, 'OKTRA', c.px + c.pw * 0.9, cy, c.ph * 0.085, inkOn(look.primary), undefined, rot);
        else if (!plain && !kitSilhouette(this.carId, look.kit).scoop) word(ctx, 'OKTRA', c.px + c.pw * 0.8, cy, c.ph * 0.1, inkOn(CREAM), CREAM, rot);
      } else {
        ctx.translate(c.px + c.pw * 0.36, cy);
        ctx.rotate(rot);
        ctx.fillStyle = CREAM;
        const s = c.ph * 0.36;
        ctx.fillRect(-s * 0.62, -s / 2, s * 1.24, s);
        ctx.fillStyle = INK;
        ctx.font = `bold ${Math.round(s * 0.86)}px 'Russo One', system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(num, 0, s * 0.05, s * 1.1);
      }
      ctx.restore();
    };
    top(C.hood, true);
    top(C.roof, false);
    const n = C.banner;
    if (!plain) {
      ctx.fillStyle = look.secondary;
      ctx.fillRect(n.px, n.py, n.pw, n.ph);
      word(ctx, 'GROUP DUSK', n.px + n.pw / 2, n.py + n.ph / 2, n.ph * 0.66, inkOn(look.secondary));
    }
    const f = FINISH_DECOR[look.finish];
    this.material.roughness = f.roughness;
    this.material.metalness = f.metalness;
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    for (const m of this.meshes) {
      m.geometry.dispose();
      m.removeFromParent();
    }
    this.material.dispose();
    this.texture?.dispose();
  }
}

/** Decals follow the paint finish a little (clear-coat look), never fully chrome. */
const FINISH_DECOR: Record<CarLook['finish'], { metalness: number; roughness: number }> = {
  gloss: { metalness: 0.05, roughness: 0.35 },
  matte: { metalness: 0, roughness: 0.85 },
  metallic: { metalness: 0.3, roughness: 0.4 },
  pearl: { metalness: 0.25, roughness: 0.3 },
  chrome: { metalness: 0.4, roughness: 0.25 },
  flip: { metalness: 0.3, roughness: 0.3 },
};
