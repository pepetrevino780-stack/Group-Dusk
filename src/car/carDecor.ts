// Liveries, decals and the race number (section 13.9): one 512x512 canvas atlas per car instance,
// drawn from the CarLook, mapped onto a few thin quads (body sides, doors, hood). Door / hood
// quads are children of the door / hood nodes, so they hang and fly off with the panels.
// Patterns are drawn in chassis coordinates, so side and door quads line up. Cosmetic only.
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { CarId, CarLook } from '../types';
import { getCarDef } from './carDefs';
import { archTop, columns, deckY } from './bodyShape';
import { SIL, carLayout } from './layout';
import type { CarNodeName } from './carModel';

const SIZE = 512;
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
}

const INK = '#1a1030';
const CREAM = '#fff4e0';

/** Panel facing +Z (side = 1) or -Z (side = -1), cut around the wheel openings; UVs from an atlas
 *  cell. x, y are chassis coordinates; ox, oy move the result into the parent's space. */
function sidePanel(carId: CarId, x0: number, x1: number, y0: number, y1: number, z: number, side: number, c: Cell, mirror: boolean, ox = 0, oy = 0): THREE.BufferGeometry {
  const xs = columns(carId, x0, x1);
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  xs.forEach((x, i) => {
    const lo = Math.min(y1, Math.max(y0, archTop(carId, x) + D.archGapM));
    const f = (x - c.x0) / (c.x1 - c.x0);
    const u = (c.px + (mirror ? 1 - f : f) * c.pw) / SIZE;
    for (const y of [lo, y1]) {
      pos.push(x - ox, y - oy, z);
      uv.push(u, 1 - (c.py + ((c.y1 - y) / (c.y1 - c.y0)) * c.ph) / SIZE);
    }
    if (i === 0) return;
    const k = i * 2;
    if (side > 0) idx.push(k - 2, k, k + 1, k - 2, k + 1, k - 1);
    else idx.push(k - 2, k + 1, k, k - 2, k - 1, k + 1);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Quad facing up on the sloped hood (y0 at x0, y1 at x1): x along the car, z across. */
function topQuad(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, c: Cell): THREE.BufferGeometry {
  const u0 = c.px / SIZE;
  const u1 = (c.px + c.pw) / SIZE;
  const vt = 1 - c.py / SIZE;
  const vb = 1 - (c.py + c.ph) / SIZE;
  // u along +x (towards the nose), v along -z (left side of the car at the top of the cell).
  const pos = [x0, y0, z1, x1, y1, z1, x1, y1, z0, x0, y0, z0];
  const uv = [u0, vb, u1, vb, u1, vt, u0, vt];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  return g;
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
    case 'decal-crown':
      poly(ctx, [[-0.45, 0.32], [-0.45, -0.25], [-0.22, 0.02], [0, -0.38], [0.22, 0.02], [0.45, -0.25], [0.45, 0.32]]);
      ctx.fill();
      ctx.stroke();
      break;
    default:
      break;
  }
}

/** Livery pattern in chassis coordinates, painted into a cell. */
function drawLivery(ctx: CanvasRenderingContext2D, c: Cell, liveryId: string | null, look: CarLook, L: number, yb: number, yBelt: number, top: boolean): void {
  if (!liveryId) return;
  const sx = c.pw / (c.x1 - c.x0);
  const sy = c.ph / (c.y1 - c.y0);
  // chassis -> canvas: x grows to the right, y up (canvas y down).
  const X = (x: number): number => c.px + (x - c.x0) * sx;
  const Y = (y: number): number => c.py + (c.y1 - y) * sy;
  const band = (ya: number, yb2: number, color: string): void => {
    ctx.fillStyle = color;
    ctx.fillRect(c.px, Y(yb2), c.pw, Y(ya) - Y(yb2));
  };
  ctx.save();
  ctx.beginPath();
  ctx.rect(c.px, c.py, c.pw, c.ph);
  ctx.clip();
  const mid = (yb + yBelt) / 2;
  if (top) {
    // Hood (y here = across the car): stripes run along the car.
    if (liveryId === 'livery-stripes' || liveryId === 'livery-dusk') {
      band(-0.22, -0.1, look.secondary);
      band(0.1, 0.22, look.secondary);
    }
    if (liveryId === 'livery-hoops') {
      ctx.fillStyle = look.secondary;
      ctx.fillRect(X(c.x0 + (c.x1 - c.x0) * 0.4), c.py, (c.x1 - c.x0) * 0.2 * sx, c.ph);
    }
    ctx.restore();
    return;
  }
  switch (liveryId) {
    case 'livery-stripes':
      band(mid + 0.06, mid + 0.12, look.secondary);
      band(mid - 0.04, mid + 0.02, look.secondary);
      break;
    case 'livery-band':
      band(mid - 0.08, mid + 0.14, look.secondary);
      band(mid + 0.14, mid + 0.17, CREAM);
      break;
    case 'livery-split':
      band(yb - 1, mid, look.secondary);
      band(mid, mid + 0.025, CREAM);
      break;
    case 'livery-hoops':
      ctx.fillStyle = look.secondary;
      for (const f of [0.2, 0.55]) ctx.fillRect(X(-L / 2 + L * f), c.py, 0.22 * sx, c.ph);
      break;
    case 'livery-sunset': {
      const g = ctx.createLinearGradient(X(-L / 2), 0, X(L / 2), 0);
      g.addColorStop(0, look.secondary);
      g.addColorStop(0.55, '#e8604c');
      g.addColorStop(1, '#ffb04a00');
      ctx.fillStyle = g;
      ctx.fillRect(c.px, Y(mid + 0.1), c.pw, Y(yb - 1) - Y(mid + 0.1));
      break;
    }
    case 'livery-dusk': {
      const g = ctx.createLinearGradient(0, Y(yBelt), 0, Y(yb));
      g.addColorStop(0, '#2b1055');
      g.addColorStop(0.5, '#e8604c');
      g.addColorStop(1, '#ffb04a');
      ctx.fillStyle = g;
      ctx.fillRect(c.px, Y(mid + 0.02), c.pw, Y(yb - 1) - Y(mid + 0.02));
      band(mid + 0.02, mid + 0.05, CREAM);
      break;
    }
    default:
      break;
  }
  ctx.restore();
}

export interface DecorParts {
  hood: THREE.Object3D;
  doorL: THREE.Object3D;
  doorR: THREE.Object3D;
  body: THREE.Object3D;
}

export class CarDecor {
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly texture: THREE.CanvasTexture | null;
  readonly material: THREE.MeshStandardMaterial;
  private readonly meshes: THREE.Mesh[] = [];
  private readonly cells: { side: Cell; door: Cell; hood: Cell };
  private readonly L: number;
  private readonly yb: number;
  private readonly yBelt: number;

  constructor(carId: CarId, nodes: Record<CarNodeName, THREE.Object3D>) {
    const def = getCarDef(carId);
    const lay = carLayout(carId);
    const sil = SIL[carId];
    const m = CONFIG.carModel;
    const L = def.cfg.dims.hx * 2;
    const W = def.cfg.dims.hz * 2;
    const yb = m.bodyBottom;
    const yBelt = m.beltline;
    this.L = L;
    this.yb = yb;
    this.yBelt = yBelt;
    const xr = -L / 2;
    const xf = L / 2;
    // Side quads skip the sloped nose / tail and the door opening.
    const sy0 = yb + D.sideBottomM;
    const sy1 = yBelt - D.sideTopGapM - sil.noseDrop;
    const sx0 = xr + D.sideTailM;
    const sx1 = xf - D.sideNoseM;
    const doorPivotX = sil.cabinFront - 0.05;
    const dx0 = doorPivotX - lay.doorLen;
    const dx1 = doorPivotX;
    const dy0 = yb + 0.12 + 0.02;
    const dy1 = yBelt - m.shoulderM - 0.01;
    this.cells = {
      side: { px: 0, py: 0, pw: SIZE, ph: 128, x0: sx0, x1: sx1, y0: sy0, y1: sy1 },
      door: { px: 0, py: 160, pw: 256, ph: Math.round((256 * (dy1 - dy0)) / (dx1 - dx0)), x0: dx0, x1: dx1, y0: dy0, y1: dy1 },
      hood: { px: 256, py: 160, pw: 256, ph: 256, x0: 0.04, x1: lay.hoodLen - 0.06, y0: -W * D.hoodHalfFrac, y1: W * D.hoodHalfFrac },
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
      this.texture.anisotropy = 4;
    }
    this.material = new THREE.MeshStandardMaterial({
      map: this.texture,
      alphaTest: 0.5,
      flatShading: false,
      roughness: 0.4,
      metalness: 0.1,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const add = (g: THREE.BufferGeometry, parent: THREE.Object3D): void => {
      const mesh = new THREE.Mesh(g, this.material);
      mesh.name = 'decor';
      mesh.receiveShadow = true;
      parent.add(mesh);
      this.meshes.push(mesh);
    };
    const zs = W / 2 + D.sideOffsetM;
    const { side, door, hood } = this.cells;
    // Body sides, in two pieces around the door (the door carries its own quad).
    for (const s of [-1, 1]) {
      const mirror = s < 0;
      const front = { ...side };
      const rear = { ...side };
      const split = (x: number): number => Math.round(((x - side.x0) / (side.x1 - side.x0)) * SIZE);
      rear.pw = Math.max(1, split(dx0));
      rear.x1 = dx0;
      front.px = split(dx1);
      front.pw = Math.max(1, SIZE - front.px);
      front.x0 = dx1;
      if (dx0 > sx0) add(sidePanel(carId, sx0, dx0, sy0, sy1, s * zs, s, rear, mirror), nodes.body);
      if (dx1 < sx1) add(sidePanel(carId, dx1, sx1, sy0, sy1, s * zs, s, front, mirror), nodes.body);
    }
    // Doors: local frame of the door node (pivot at the front edge).
    for (const [name, s] of [['doorR', 1], ['doorL', -1]] as const) {
      const dz = s * D.doorOffsetM;
      add(sidePanel(carId, dx0, dx1, dy0, dy1, dz, s, door, s < 0, doorPivotX, yb + 0.12), nodes[name]);
    }
    // Hood top.
    const slope = (deckY(carId, sil.cabinFront + lay.hoodLen) - yBelt) / lay.hoodLen;
    const hy = (x: number): number => slope * x + 0.018 + D.hoodLiftM;
    add(topQuad(hood.x0, hood.x1, hood.y0, hood.y1, hy(hood.x0), hy(hood.x1), hood), nodes.hood);
  }

  /** Redraw the atlas for a look (called on construction and on every change). */
  draw(look: CarLook): void {
    const ctx = this.ctx;
    if (!ctx || !this.texture) return;
    ctx.clearRect(0, 0, SIZE, SIZE);
    const { side, door, hood } = this.cells;
    drawLivery(ctx, side, look.liveryId, look, this.L, this.yb, this.yBelt, false);
    drawLivery(ctx, door, look.liveryId, look, this.L, this.yb, this.yBelt, false);
    drawLivery(ctx, hood, look.liveryId, look, this.L, this.yb, this.yBelt, true);
    const decal = (id: string | undefined, c: Cell, fx: number, fy: number, size: number, rot = 0): void => {
      if (!id) return;
      ctx.save();
      ctx.translate(c.px + c.pw * fx, c.py + c.ph * fy);
      ctx.rotate(rot);
      ctx.scale(size, size);
      drawGlyph(ctx, id, look.secondary, INK);
      ctx.restore();
    };
    // Hood: decal 0, rotated so it reads from the driver's seat (nose at the top).
    decal(look.decalIds[0], hood, 0.5, 0.5, hood.ph * 0.55, -Math.PI / 2);
    // Doors: race number roundel + decal 1 in front of it.
    const r = door.ph * 0.36;
    const cx = door.px + door.pw * 0.55;
    const cy = door.py + door.ph * 0.5;
    ctx.fillStyle = CREAM;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = `bold ${Math.round(r * 1.25)}px 'Russo One', system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(Math.max(0, Math.min(99, Math.round(look.raceNumber)))), cx, cy + r * 0.06);
    decal(look.decalIds[1], door, 0.17, 0.5, door.ph * 0.5);
    // Side rear quarter: decal 2.
    decal(look.decalIds[2], side, 0.14, 0.5, side.ph * 0.6);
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
};
