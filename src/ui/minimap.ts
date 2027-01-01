// Race map (HUD): the road around the car, turned so "up" is where the car points. The way ahead is
// bright and coloured by how tight it is, the next checkpoint is a bar across the road, every car
// carries its place number. Below it: distance to the next checkpoint and the whole race as a bar.
import { CONFIG } from '../config';
import type { StageData } from '../stage/stageGen';
import type { RoadLine } from '../stage/roadIndex';

const M = CONFIG.minimap;
const FONT = "'Russo One', sans-serif";

export interface MapCar {
  x: number;
  z: number;
  /** Progress along the race (m, laps included). */
  u: number;
  place: number;
  color: string;
}

export interface MapView {
  x: number;
  z: number;
  fx: number;
  fz: number;
  speed: number;
  /** Distance along the stage (this lap) and along the race. */
  s: number;
  u: number;
  place: number;
  nextGate: number;
}

function px(ctx: CanvasRenderingContext2D, size: number): void {
  ctx.font = `${size}px ${FONT}`;
}

export class Minimap {
  readonly root: HTMLDivElement;
  private readonly map: HTMLCanvasElement;
  private readonly bar: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private readonly b: CanvasRenderingContext2D;
  private readonly next: HTMLDivElement;
  private lastNext = '';
  private stage: StageData | null = null;
  private sides: readonly RoadLine[] = [];
  private cars: readonly MapCar[] = [];
  private startU = 0;
  private endU = 1;
  private acc = 1;
  /** Smoothed heading and zoom. */
  private fx = 1;
  private fz = 0;
  private zoom = 1;
  private fresh = true;
  /** Gate the word below was chosen for (the width is only measured then), and the word: small maps have no room. */
  private wordFor = -1;
  private word = 'CHECKPOINT';

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'panel map';
    const make = (w: number, h: number, cls: string): HTMLCanvasElement => {
      const c = document.createElement('canvas');
      c.width = w * 2;
      c.height = h * 2;
      c.className = cls;
      this.root.appendChild(c);
      return c;
    };
    this.map = make(M.w, M.h, 'road');
    this.next = document.createElement('div');
    this.next.className = 'next';
    this.root.appendChild(this.next);
    this.bar = make(M.w, M.barH, 'whole');
    const g = this.map.getContext('2d');
    const b = this.bar.getContext('2d');
    if (!g || !b) throw new Error('2D canvas unavailable');
    this.g = g;
    this.b = b;
    parent.appendChild(this.root);
  }

  setStage(d: StageData): void {
    this.stage = d;
    const lap = d.closed ? d.lengthM * (d.params.def.laps - 1) : 0;
    this.startU = d.dist[d.startLineIndex] ?? 0;
    this.endU = (d.dist[d.gates[d.gates.length - 1] ?? 0] ?? d.lengthM) + lap;
    if (this.endU <= this.startU) this.endU = this.startU + 1;
    this.acc = 1;
    this.fresh = true;
  }

  /** Alternative paths: drawn thinner. */
  setSides(sides: readonly RoadLine[]): void {
    this.sides = sides;
  }

  setCars(cars: readonly MapCar[]): void {
    this.cars = cars;
  }

  update(dt: number, v: MapView): void {
    const k = this.fresh ? 1 : 1 - Math.exp(-dt * 6);
    this.fx += (v.fx - this.fx) * k;
    this.fz += (v.fz - this.fz) * k;
    const want = 1 / (M.metresPerPx + Math.min(1, Math.abs(v.speed) / 60) * M.speedMetresPerPx);
    this.zoom += (want - this.zoom) * (this.fresh ? 1 : 1 - Math.exp(-dt * 2));
    this.fresh = false;
    this.acc += dt;
    if (this.acc < 1 / M.hz) return;
    this.acc = 0;
    this.drawMap(v);
    this.drawBar(v);
  }

  private drawMap(v: MapView): void {
    const g = this.g;
    const d = this.stage;
    const W = M.w;
    const H = M.h;
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.clearRect(0, 0, W, H);
    if (!d) return;
    const fl = Math.hypot(this.fx, this.fz) || 1;
    const fx = this.fx / fl;
    const fz = this.fz / fl;
    const z = this.zoom;
    const cx = W / 2;
    const cy = H * 0.72;
    const X = (x: number, zz: number): number => cx + ((x - v.x) * -fz + (zz - v.z) * fx) * z;
    const Y = (x: number, zz: number): number => cy - ((x - v.x) * fx + (zz - v.z) * fz) * z;
    const n = d.count;
    const step = 3;
    const seen = (x: number, y: number): boolean => x > -30 && x < W + 30 && y > -30 && y < H + 30;
    g.lineJoin = 'round';
    g.lineCap = 'round';

    // All road nearby, dark: where the track comes back past here.
    const road = (width: number, color: string): void => {
      g.lineWidth = width;
      g.strokeStyle = color;
      g.beginPath();
      let pen = false;
      const last = d.closed ? n + step : n;
      for (let i = 0; i < last; i += step) {
        const j = (i % n) * 3;
        const x = X(d.pos[j] ?? 0, d.pos[j + 2] ?? 0);
        const y = Y(d.pos[j] ?? 0, d.pos[j + 2] ?? 0);
        if (!seen(x, y)) {
          pen = false;
          continue;
        }
        if (pen) g.lineTo(x, y);
        else g.moveTo(x, y);
        pen = true;
      }
      g.stroke();
    };
    for (const [width, colour] of [[11, '#0d0720'], [7, '#9a7ad8']] as const) {
      g.lineWidth = width;
      g.strokeStyle = colour;
      for (const l of this.sides) {
        g.beginPath();
        let pen = false;
        for (let i = 0; i < l.count; i += step) {
          const x = X(l.pos[i * 3] ?? 0, l.pos[i * 3 + 2] ?? 0);
          const y = Y(l.pos[i * 3] ?? 0, l.pos[i * 3 + 2] ?? 0);
          if (!seen(x, y)) {
            pen = false;
            continue;
          }
          if (pen) g.lineTo(x, y);
          else g.moveTo(x, y);
          pen = true;
        }
        g.stroke();
      }
    }
    road(20, '#0d0720');
    road(15, '#4a3a72');

    // The way ahead, coloured by the corner: cream = flat out, amber = careful, red = brake.
    const i0 = Math.max(0, Math.round(v.s / CONFIG.stage.sampleM));
    const count = Math.round(M.aheadM / CONFIG.stage.sampleM);
    let color = '';
    g.lineWidth = 13;
    for (let k = 0; k < count; k += step) {
      let i = i0 + k;
      let e = i + step;
      if (d.closed) {
        i %= n;
        e %= n;
      } else if (e >= n) break;
      let c = 0;
      for (let q = -4; q <= 4; q += 2) c = Math.max(c, Math.abs(d.curvature[d.closed ? (i + q + n) % n : Math.max(0, Math.min(n - 1, i + q))] ?? 0));
      const want = c > M.tightCurv ? '#ff4f5e' : c > M.easyCurv ? '#ffc04a' : '#fff4e0';
      if (want !== color) {
        if (color) g.stroke();
        color = want;
        g.strokeStyle = color;
        g.beginPath();
        g.moveTo(X(d.pos[i * 3] ?? 0, d.pos[i * 3 + 2] ?? 0), Y(d.pos[i * 3] ?? 0, d.pos[i * 3 + 2] ?? 0));
      }
      g.lineTo(X(d.pos[e * 3] ?? 0, d.pos[e * 3 + 2] ?? 0), Y(d.pos[e * 3] ?? 0, d.pos[e * 3 + 2] ?? 0));
    }
    if (color) g.stroke();

    // Checkpoints: the next one bright, the finish chequered.
    d.gates.forEach((gi, k) => {
      if (k < v.nextGate) return;
      const wx = d.pos[gi * 3] ?? 0;
      const wz = d.pos[gi * 3 + 2] ?? 0;
      const x = X(wx, wz);
      const y = Y(wx, wz);
      if (!seen(x, y)) return;
      const rx = d.right[gi * 3] ?? 0;
      const rz = d.right[gi * 3 + 2] ?? 1;
      g.save();
      g.translate(x, y);
      g.rotate(Math.atan2(Y(wx + rx, wz + rz) - y, X(wx + rx, wz + rz) - x));
      if (k === d.gates.length - 1) {
        for (let a = -4; a < 4; a++) for (let r = 0; r < 2; r++) {
          g.fillStyle = (a + r) % 2 === 0 ? '#ffffff' : '#15101f';
          g.fillRect(a * 4, r * 4 - 4, 4, 4);
        }
      } else {
        g.globalAlpha = k === v.nextGate ? 1 : 0.45;
        g.fillStyle = '#0d0720';
        g.fillRect(-16, -4, 32, 8);
        g.fillStyle = '#2de2e6';
        g.fillRect(-15, -2.5, 30, 5);
      }
      g.restore();
    });

    // Rivals: their paint, their place.
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    px(g, 11);
    for (let q = this.cars.length - 1; q >= 0; q--) {
      const c = this.cars[q];
      if (!c) continue;
      const x = X(c.x, c.z);
      const y = Y(c.x, c.z);
      if (x < 4 || x > W - 4 || y > H - 4) continue;
      if (y < 9) {
        // Further ahead than the map shows: keep it at the top edge, pointing on.
        if (c.u > v.u) this.dot(g, x, 9, 6, c.color, String(c.place), c.place === 1);
        continue;
      }
      this.dot(g, x, y, 7.5, c.color, String(c.place), c.place === 1);
    }
    // You: always the same white-and-pink arrow.
    g.fillStyle = '#ff2f7d';
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(cx, cy - 12);
    g.lineTo(cx + 8.5, cy + 8);
    g.lineTo(cx, cy + 3.5);
    g.lineTo(cx - 8.5, cy + 8);
    g.closePath();
    g.fill();
    g.stroke();

    // Distance to the next checkpoint
    const finish = v.nextGate >= d.gates.length - 1;
    const gs = d.dist[d.gates[Math.min(v.nextGate, d.gates.length - 1)] ?? 0] ?? 0;
    let left = gs - v.s;
    if (d.closed && left < 0) left += d.lengthM;
    const lastLap = !d.closed || v.u + left > this.endU - 5;
    if (this.wordFor !== v.nextGate) {
      this.wordFor = v.nextGate;
      this.word = this.map.clientWidth < 130 ? 'CP' : 'CHECKPOINT';
    }
    const text = `${finish ? (lastLap ? 'FINISH' : 'LAP LINE') : `${this.word} ${v.nextGate + 1}`}  ${Math.max(0, Math.round(left / 10) * 10)} M`;
    if (text !== this.lastNext) {
      this.lastNext = text;
      this.next.textContent = text;
    }
  }

  private dot(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, label: string, lead: boolean): void {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = lead ? '#ffd166' : '#0d0720';
    g.stroke();
    if (!label) return;
    // Dark or light number, whichever reads on this paint.
    const c = parseInt(color.slice(1), 16);
    const lum = 0.3 * (c >> 16) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255);
    g.fillStyle = lum > 130 ? '#15101f' : '#ffffff';
    g.fillText(label, x, y + 0.5);
  }

  /** Start to finish, with everyone on it. */
  private drawBar(v: MapView): void {
    const g = this.b;
    const d = this.stage;
    const W = M.w;
    const H = M.barH;
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.clearRect(0, 0, W, H);
    if (!d) return;
    const x0 = 9;
    const x1 = W - 15;
    const y = H / 2;
    const at = (u: number): number => x0 + (x1 - x0) * Math.max(0, Math.min(1, (u - this.startU) / (this.endU - this.startU)));
    g.lineCap = 'round';
    g.lineWidth = 5;
    g.strokeStyle = '#4a3a72';
    g.beginPath();
    g.moveTo(x0, y);
    g.lineTo(x1, y);
    g.stroke();
    g.strokeStyle = '#ff2f7d';
    g.beginPath();
    g.moveTo(x0, y);
    g.lineTo(at(v.u), y);
    g.stroke();
    g.fillStyle = '#2de2e6';
    const laps = d.closed ? d.params.def.laps : 1;
    for (let l = 0; l < laps; l++) for (const gi of d.gates) {
      const u = (d.dist[gi] ?? 0) + l * d.lengthM;
      if (u < this.endU - 1) g.fillRect(at(u) - 1, y - 5, 2, 10);
    }
    for (let a = 0; a < 3; a++) for (let r = 0; r < 4; r++) {
      g.fillStyle = (a + r) % 2 === 0 ? '#ffffff' : '#15101f';
      g.fillRect(x1 + 3 + a * 3.5, y - 7 + r * 3.5, 3.5, 3.5);
    }
    for (const c of this.cars) this.dot(g, at(c.u), y, 4, c.color, '', c.place === 1);
    g.fillStyle = '#ff2f7d';
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(at(v.u), y, 5.5, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
}
