// The podium after a race, in its own small scene: three steps, a sponsor wall, flags, a crowd and confetti.
// Third, second and first are introduced one after another; then the wide shot runs on behind the results.
import * as THREE from 'three';
import { CONFIG } from '../config';
import { Rng } from '../core/rng';
import type { Biome, Difficulty } from '../types';
import { Figure } from '../people/figure';
import { marshalLook } from '../people/identity';
import { actTime, channel, CLAP_ACT, sampleAct } from './acts';
import type { CastMember } from './cast';
import { bottleGeometry, cupGeometry } from './props';

const C = CONFIG.podium;

export interface CeremonyInfo {
  top: readonly CastMember[];
  beside: CastMember | null;
  title: string;
  biome: Biome;
  low: boolean;
  calm: boolean;
  /** Career race: the difficulty it was driven on, shown in its metal. */
  level: Difficulty | null;
}

interface Actor {
  fig: Figure;
  m: CastMember | null;
  /** When it steps up. */
  at: number;
  x: number;
  y: number;
  z: number;
  prop: THREE.Object3D | null;
  left: THREE.Object3D | null;
}

const smooth = (t: number): number => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _up = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const FONT = "'Russo One', system-ui, sans-serif";

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (g) draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Text that shrinks to fit. */
function fit(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, max: number): void {
  let s = size;
  do g.font = `${s}px ${FONT}`;
  while (g.measureText(text).width > max && (s -= 2) > 8);
  g.fillText(text, x, y);
}

const SPONSORS = [['OKTRA', '#c8344a', '#fff4e0'], ['NOVALUBE', '#1f3a6b', '#ffd166'], ['KITE TYRES', '#ffb04a', '#15101f'], ['GROUP DUSK', '#2b1055', '#ff8a3d']] as const;

export class Ceremony {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(36, 1, 0.1, 80);
  t = 0;
  /** Shift of the picture while the results stand on one side (share of the width). */
  shift = 0;
  private shiftNow = 0;
  private readonly info: CeremonyInfo;
  private readonly actors: Actor[] = [];
  private readonly own: Array<{ dispose(): void }> = [];
  private readonly confetti: THREE.InstancedMesh;
  private readonly bits: Float32Array;
  private readonly drops: THREE.InstancedMesh;
  private readonly dropState: Float32Array;
  private nextDrop = 0;
  private dropDebt = 0;
  private readonly crowd: THREE.InstancedMesh;
  private readonly people: Array<{ x: number; y: number; z: number; ph: number; hz: number; s: number }> = [];
  private readonly flashes: THREE.Mesh[] = [];
  private readonly beams: THREE.Mesh[] = [];
  private readonly flags: THREE.Mesh[] = [];
  private sunburst: THREE.Mesh | null = null;
  private sparks: THREE.InstancedMesh | null = null;
  private readonly sparkSeed: number[] = [];
  private readonly r = new Rng(77);
  private aspect = 0;

  constructor(o: CeremonyInfo) {
    this.info = o;
    const sky = CONFIG.sky[o.biome];
    const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
    const keep = <T extends { dispose(): void }>(x: T): T => {
      this.own.push(x);
      return x;
    };
    const std = (color: number, p: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial => keep(new THREE.MeshStandardMaterial({ color, roughness: 0.75, flatShading: true, ...p }));
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, shadow = true): THREE.Mesh => {
      const k = new THREE.Mesh(keep(g), m);
      k.position.set(x, y, z);
      k.castShadow = shadow;
      k.receiveShadow = true;
      this.scene.add(k);
      return k;
    };
    this.scene.background = keep(canvas(4, 256, (g) => {
      const l = g.createLinearGradient(0, 0, 0, 256);
      l.addColorStop(0, hex(sky.top));
      l.addColorStop(0.5, hex(sky.mid));
      l.addColorStop(0.82, hex(sky.horizon));
      l.addColorStop(1, hex(sky.ground));
      g.fillStyle = l;
      g.fillRect(0, 0, 4, 256);
    }));

    // Light: warm key from the front left, dusk behind.
    this.scene.add(new THREE.HemisphereLight(0xffe0cc, 0x5a3a80, 1.55));
    const key = new THREE.DirectionalLight(0xffe2bc, 2.7);
    key.position.set(-3.5, 6.5, 6);
    key.castShadow = !o.low;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.normalBias = 0.03;
    key.shadow.bias = -0.0005;
    Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -3, near: 1, far: 20 });
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(sky.horizon, 2.1);
    rim.position.set(4, 4.5, -5);
    this.scene.add(rim);

    // Sun and hills far behind the wall
    const flat = (color: number): THREE.MeshBasicMaterial => keep(new THREE.MeshBasicMaterial({ color }));
    const sun = mesh(new THREE.CircleGeometry(5, 40), flat(sky.sun), 8.5, 4.6, -26, false);
    sun.receiveShadow = false;
    const hr = new Rng(5);
    for (let i = 0; i < 9; i++) {
      const w = hr.range(5, 9);
      const m = mesh(new THREE.ConeGeometry(w, hr.range(3.5, 7), 4), flat(i % 2 ? sky.mid : sky.top), -24 + i * 6 + hr.range(-1.5, 1.5), 0.2, -20 + hr.range(-2, 2), false);
      m.rotation.y = 0.6;
    }

    // Platform, steps, wall
    const L = o.level ? C.levels[o.level] : null;
    const hard = o.level === 'hard';
    const deck = std(hard ? 0x17111f : 0x2a2140);
    mesh(new THREE.BoxGeometry(10.4, 0.5, 4.6), deck, 0, -0.25, 0.2);
    mesh(new THREE.BoxGeometry(10.5, 0.09, 0.07), flat(L ? new THREE.Color(L.metal).getHex() : 0xffb04a), 0, -0.06, 2.52, false);
    const metal = ['#ffd166', '#dfe6f2', '#e0935a'];
    for (const m of o.top) {
      const s = C.steps[m.place - 1];
      if (!s) continue;
      const side = std(hard ? 0x1d1526 : m.place === 1 ? 0x8a2442 : 0x3b2a5c);
      const front = keep(canvas(320, 200, (g) => {
        g.fillStyle = hard ? '#221830' : m.place === 1 ? '#a82c4c' : '#46316e';
        g.fillRect(0, 0, 320, 200);
        if (L) {
          // Framed in the metal of the difficulty; Hard is all black and gold
          g.strokeStyle = L.metal;
          g.lineWidth = 5;
          g.strokeRect(9, 21, 302, 170);
        }
        g.fillStyle = '#00000026';
        g.beginPath();
        g.moveTo(0, 200);
        g.lineTo(320, 60);
        g.lineTo(320, 200);
        g.fill();
        g.fillStyle = metal[m.place - 1] ?? '#fff';
        g.fillRect(0, 0, 320, 12);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        const show = Math.min(150, s.h * 190);
        g.font = `${show}px ${FONT}`;
        g.fillStyle = '#15101f';
        g.fillText(String(m.place), 166, 114);
        g.fillStyle = metal[m.place - 1] ?? '#fff';
        g.fillText(String(m.place), 160, 108);
      }));
      const fm = keep(new THREE.MeshStandardMaterial({ map: front, roughness: 0.7 }));
      const g = keep(new THREE.BoxGeometry(C.stepW, s.h, C.stepD));
      const b = new THREE.Mesh(g, [side, side, side, side, fm, side]);
      b.position.set(s.x, s.h / 2, 0);
      b.castShadow = b.receiveShadow = true;
      this.scene.add(b);
      // A carpet in the metal's colour on top
      mesh(new THREE.BoxGeometry(C.stepW - 0.16, 0.02, C.stepD - 0.16), std(new THREE.Color(metal[m.place - 1]).getHex(), { roughness: 0.95 }), s.x, s.h + 0.01, 0, false);
    }
    const wall = keep(canvas(1536, 560, (g) => {
      g.fillStyle = '#1a1030';
      g.fillRect(0, 0, 1536, 560);
      const w = 192;
      const h = 80;
      for (let y = 0; y < 7; y++) {
        for (let x = -1; x < 9; x++) {
          const [name, bg, ink] = SPONSORS[(x + y * 3 + 9) % 4] ?? SPONSORS[0];
          const X = x * w + (y % 2) * (w / 2);
          g.fillStyle = bg;
          g.fillRect(X + 3, y * h + 3, w - 6, h - 6);
          g.fillStyle = ink;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          fit(g, name, X + w / 2, y * h + h / 2 + 2, 30, w - 34);
        }
      }
      // Darker toward the floor and the sides: the drivers are the bright thing here
      g.fillStyle = '#1a103080';
      g.fillRect(0, 0, 1536, 560);
      const v = g.createRadialGradient(768, 200, 160, 768, 260, 900);
      v.addColorStop(0, '#1a103000');
      v.addColorStop(1, '#1a1030e6');
      g.fillStyle = v;
      g.fillRect(0, 0, 1536, 560);
      // The event in the middle
      g.fillStyle = '#1a1030';
      g.fillRect(448, 0, 640, 196);
      g.fillStyle = L?.metal ?? '#ff8a3d';
      g.fillRect(448, 188, 640, 8);
      g.fillStyle = L?.metal ?? '#ffd166';
      fit(g, 'GROUP DUSK RALLY', 768, 56, 44, 580);
      g.fillStyle = '#fff4e0';
      fit(g, o.title.toUpperCase(), 768, 128, 78, 590);
    }));
    const wm = keep(new THREE.MeshStandardMaterial({ map: wall, roughness: 0.92, color: 0xb0a4bc }));
    mesh(new THREE.PlaneGeometry(9.2, 3.35), wm, 0, 1.78, C.wallZ, false);
    const pipe = L ? std(new THREE.Color(L.metal).getHex(), { metalness: 0.45, roughness: 0.35 }) : std(0x3a3450, { metalness: 0.3, roughness: 0.5 });
    for (const x of [-4.75, 4.75]) mesh(new THREE.BoxGeometry(0.16, 5, 0.16), pipe, x, 2.3, C.wallZ + 0.05);
    mesh(new THREE.BoxGeometry(9.7, 0.16, 0.16), pipe, 0, 4.62, C.wallZ + 0.05);
    // Flags in the drivers' colours
    for (const m of o.top) {
      const s = C.steps[m.place - 1];
      if (!s) continue;
      const t = keep(canvas(128, 168, (g) => {
        g.fillStyle = m.racer.primary;
        g.fillRect(0, 0, 128, 168);
        g.fillStyle = m.racer.secondary;
        g.beginPath();
        g.moveTo(0, 112);
        g.lineTo(128, 64);
        g.lineTo(128, 108);
        g.lineTo(0, 156);
        g.fill();
        g.fillStyle = '#fff4e0';
        g.strokeStyle = '#15101f';
        g.lineWidth = 7;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = `52px ${FONT}`;
        g.strokeText(String(m.racer.number), 64, 44);
        g.fillText(String(m.racer.number), 64, 44);
      }));
      const f = mesh(new THREE.PlaneGeometry(0.86, 1.1, 8, 1).translate(0, -0.55, 0), keep(new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.9 })), s.x * 1.02, 4.56, C.wallZ + 0.24, false);
      this.flags.push(f);
    }
    if (o.level) this.crest(o.level, o.low, keep, mesh);
    // Lamps with soft beams
    if (!o.low) {
      const beam = keep(new THREE.MeshBasicMaterial({ color: L ? new THREE.Color(L.light).lerp(new THREE.Color(L.metal), 0.4) : 0xffe2b0, transparent: true, opacity: L?.beam ?? 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      for (const x of (L?.beams ?? 1) > 1 ? [-3.9, 3.9, -2.7, 2.7] : [-3.4, 3.4]) {
        const b = mesh(new THREE.ConeGeometry(0.95, 5.2, 18, 1, true).translate(0, -2.6, 0), beam, x, 4.55, C.wallZ + 0.5, false);
        b.receiveShadow = false;
        this.beams.push(b);
      }
    }

    // Drivers
    const cups = [0, 1, 2].map((k) => keep(cupGeometry(k as 0 | 1 | 2)));
    const bottle = keep(bottleGeometry());
    const pm = keep(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.32, metalness: 0.35 }));
    const place = (g: THREE.BufferGeometry | undefined): THREE.Mesh => {
      const k = new THREE.Mesh(g, pm);
      k.castShadow = true;
      return k;
    };
    const order = [...o.top].sort((a, b) => b.place - a.place);
    let at = 0;
    for (const m of order) {
      const s = C.steps[m.place - 1];
      if (!s) continue;
      const fig = new Figure(m.look, m.place * 3 + 1);
      fig.toWinner = m.place === 1 ? 0 : Math.sign(-s.x);
      let prop: THREE.Object3D | null = null;
      if (m.act.prop) {
        prop = place(m.act.prop === 'cup' ? cups[0] : bottle);
        fig.hand.add(prop);
      }
      const left = m.act.left ? place(bottle) : null;
      if (left) fig.handL.add(left);
      if (m.act.prop !== 'cup') {
        const c = place(cups[m.place - 1]);
        c.position.set(s.x + 0.56, s.h + 0.02, 0.32);
        this.scene.add(c);
      }
      if (m.act.prop !== 'bottle' && !left) {
        const c = place(bottle);
        c.position.set(s.x - 0.6, s.h + 0.02, 0.36);
        this.scene.add(c);
      }
      this.scene.add(fig.root);
      this.actors.push({ fig, m, at, x: s.x, y: s.h + 0.02, z: 0, prop, left });
      at += m.place === 1 ? C.winnerS : C.introS;
    }
    this.introS = at;
    // Beside the podium: you, if you missed it, and two marshals clapping
    if (o.beside) {
      const fig = new Figure(o.beside.look, 13);
      fig.toWinner = 1;
      this.scene.add(fig.root);
      this.actors.push({ fig, m: o.beside, at: -1, x: -3.55, y: 0, z: 0.55, prop: null, left: null });
    }
    const staff = [
      { x: o.beside ? -4.35 : -3.7, z: 0.1, look: marshalLook(0) },
      { x: 3.75, z: 0.35, look: marshalLook(1) },
    ] as const;
    staff.forEach((k, i) => {
      const fig = new Figure(k.look, 21 + i * 4);
      fig.toWinner = k.x < 0 ? 1 : -1;
      this.scene.add(fig.root);
      this.actors.push({ fig, m: null, at: -1 - i * 0.37, x: k.x, y: 0, z: k.z, prop: null, left: null });
    });

    // Crowd in front: dark shapes with raised arms
    const N = o.low ? 14 : 26;
    const cg = keep(crowdGeometry());
    this.crowd = new THREE.InstancedMesh(cg, flat(0x140c22), N);
    this.crowd.frustumCulled = false;
    this.scene.add(this.crowd);
    for (let i = 0; i < N; i++) {
      const row = i % 2;
      this.people.push({ x: -4.6 + (9.2 * (i + this.r.range(0.1, 0.9))) / N, y: -1.02 - row * 0.12 + this.r.range(-0.08, 0.1), z: 3.9 + row * 0.55, ph: this.r.range(0, 6), hz: this.r.range(1.1, 1.8), s: this.r.range(0.92, 1.1) });
    }
    for (let i = 0; i < 4; i++) {
      const f = mesh(new THREE.CircleGeometry(0.16, 12), keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })), 0, 0.2, 3.7, false);
      f.receiveShadow = false;
      this.flashes.push(f);
    }

    // Confetti and spray
    const K = Math.round((o.low ? 90 : 240) * (L?.confetti ?? 1));
    this.confetti = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(0.075, 0.045)), keep(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), K);
    this.confetti.frustumCulled = false;
    this.confetti.visible = false;
    this.bits = new Float32Array(K * 6);
    const win = o.top[0];
    const cols = (L ? [L.metal, win?.racer.primary ?? '#ff8a3d', L.light, L.metal, hard ? '#ffe27a' : '#fff4e0', hard ? L.dark : '#2de2e6'] : [win?.color ?? '#ffd166', win?.racer.primary ?? '#ff8a3d', '#ffd166', '#fff4e0', '#2de2e6', '#ff5a8a']).map((c) => new THREE.Color(c));
    for (let i = 0; i < K; i++) {
      this.confetti.setColorAt(i, cols[i % cols.length] ?? new THREE.Color());
      this.bits.set([this.r.range(-4.4, 4.4), this.r.range(4.4, 10.5), this.r.range(-1.2, 3.2), this.r.range(0, 6), this.r.range(0.75, 1.5), this.r.range(2, 6)], i * 6);
    }
    this.scene.add(this.confetti);
    const Dn = o.low ? 40 : 110;
    this.drops = new THREE.InstancedMesh(keep(new THREE.TetrahedronGeometry(0.032)), keep(new THREE.MeshBasicMaterial({ color: 0xeffcff })), Dn);
    this.drops.frustumCulled = false;
    this.dropState = new Float32Array(Dn * 7);
    this.scene.add(this.drops);
    if (L?.sparks && !o.calm) {
      // Two fountains of gold beside the steps, from the moment the winner steps up
      const S = o.low ? 60 : 170;
      this.sparks = new THREE.InstancedMesh(keep(new THREE.OctahedronGeometry(0.026)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })), S);
      this.sparks.frustumCulled = false;
      this.sparks.visible = false;
      const hot = [new THREE.Color('#fff3b8'), new THREE.Color('#ffc62e'), new THREE.Color('#ff9a2e')];
      for (let i = 0; i < S; i++) {
        this.sparks.setColorAt(i, hot[i % 3] ?? new THREE.Color());
        this.sparkSeed.push(this.r.range(0, 1), this.r.range(-0.5, 0.5), this.r.range(3.6, 5.2), this.r.range(-0.4, 0.4));
      }
      this.scene.add(this.sparks);
    }
    _m.makeScale(0, 0, 0);
    for (let i = 0; i < Dn; i++) this.drops.setMatrixAt(i, _m);
    this.update(0, 16 / 9);
  }

  /** The difficulty in its metal, over the winner's flag. Hard: with laurels in front of a turning sunburst. */
  private crest(level: Difficulty, low: boolean, keep: <T extends { dispose(): void }>(x: T) => T, mesh: (g: THREE.BufferGeometry, m: THREE.Material, x?: number, y?: number, z?: number, shadow?: boolean) => THREE.Mesh): void {
    const L = C.levels[level];
    const hard = level === 'hard';
    const z = C.wallZ + 0.34;
    const y = 4.14;
    const tex = keep(canvas(512, 224, (g) => {
      const plate = (inset: number, fill: string | CanvasGradient): void => {
        g.fillStyle = fill;
        g.beginPath();
        for (const [k, [x, v]] of ([[46, 0], [466, 0], [512, 112], [466, 224], [46, 224], [0, 112]] as const).entries()) {
          const X = 256 + (x - 256) * (1 - inset / 256);
          const Y = 112 + (v - 112) * (1 - inset / 112);
          if (k === 0) g.moveTo(X, Y);
          else g.lineTo(X, Y);
        }
        g.closePath();
        g.fill();
      };
      plate(0, L.dark);
      const m = g.createLinearGradient(0, 0, 160, 224);
      m.addColorStop(0, L.light);
      m.addColorStop(0.38, L.metal);
      m.addColorStop(0.6, L.light);
      m.addColorStop(1, L.metal);
      plate(9, m);
      plate(26, hard ? '#17111f' : '#1a1030');
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = m;
      fit(g, level.toUpperCase(), 256, 120, 122, 356);
    }));
    const size = hard ? 1.22 : 1;
    const p = mesh(new THREE.PlaneGeometry(1.75 * size, 0.766 * size), keep(new THREE.MeshBasicMaterial({ map: tex, transparent: true })), 0, y, z, false);
    p.receiveShadow = false;
    if (!hard) return;
    // Laurels: leaves along two arcs that hold the plate
    const leaf = new THREE.Shape();
    leaf.moveTo(0, -0.17);
    for (const [x, v] of [[0.066, -0.04], [0.05, 0.08], [0, 0.18], [-0.05, 0.08], [-0.066, -0.04]] as const) leaf.lineTo(x, v);
    const leaves = new THREE.InstancedMesh(keep(new THREE.ShapeGeometry(leaf)), keep(new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })), 28);
    const light = new THREE.Color(L.light);
    const metal = new THREE.Color(L.metal);
    for (let i = 0; i < 28; i++) {
      const s = i < 14 ? -1 : 1;
      const k = i % 14;
      const a = -1.12 + Math.floor(k / 2) * 0.33;
      const out = k % 2 ? 0.62 : -0.5;
      _q.setFromEuler(_e.set(0, 0, s * -(Math.PI / 2 - a) + s * out + (s < 0 ? 0 : 0)));
      _m.compose(_v.set(s * 1.28 * Math.cos(a) * 1.02, y + 0.74 * Math.sin(a), z - 0.02), _q, _s.setScalar(1.05));
      leaves.setMatrixAt(i, _m);
      leaves.setColorAt(i, k % 2 ? metal : light);
    }
    this.scene.add(leaves);
    this.own.push(leaves);
    if (low) return;
    const g = new THREE.BufferGeometry();
    const at: number[] = [];
    for (let i = 0; i < L.rays; i++) {
      const a = (i / L.rays) * Math.PI * 2;
      const w = 0.115;
      const R = i % 2 ? 2.5 : 3.1;
      at.push(0, 0, 0, Math.cos(a - w) * R, Math.sin(a - w) * R, 0, Math.cos(a + w) * R, Math.sin(a + w) * R, 0);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(at.flatMap((_v0, i) => (i % 3 ? [] : i % 9 === 0 ? [0.85, 0.6, 0.18] : [0, 0, 0])), 3));
    this.sunburst = mesh(g, keep(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })), 0, y, C.wallZ + 0.12, false);
    this.sunburst.receiveShadow = false;
  }

  /** Seconds until all three are introduced. */
  readonly introS: number;

  /** The place being introduced (3, 2, 1), or 0 in the wide shot. */
  get spot(): number {
    if (this.t >= this.introS) return 0;
    let p = 0;
    for (const a of this.actors) if (a.m && a.at >= 0 && this.t >= a.at) p = a.m.place;
    return p;
  }

  get done(): boolean {
    return this.t >= this.introS + C.wideS;
  }

  /** Straight to the wide shot. */
  skip(): void {
    if (this.t < this.introS + 0.4) this.t = this.introS + 0.4;
  }

  update(dt: number, aspect: number): void {
    this.t += dt;
    const t = this.t;
    for (const a of this.actors) {
      const local = t - Math.max(0, a.at);
      const on = a.at < 0 ? 1 : Math.max(0, Math.min(1, local / C.hopS));
      a.fig.root.visible = a.at < 0 || local >= 0;
      if (!a.fig.root.visible) continue;
      const act = a.m?.act ?? CLAP_ACT;
      const at = a.at < 0 ? t - a.at : Math.max(0, local - C.hopS);
      a.fig.setMood(sampleAct(act, at, a.fig.pose));
      a.fig.live(at, dt);
      // Up from behind the step in one jump
      const k = smooth(on);
      a.fig.root.position.set(a.x, a.y - (1 - k) * 0.45, a.z - (1 - k) * 0.75);
      a.fig.root.rotation.y = a.m && a.at >= 0 ? -a.x * 0.09 : a.x < 0 ? 0.62 : -0.62;
      a.fig.apply(Math.sin(on * Math.PI) * 0.42);
      if (a.prop ?? a.left) this.carry(a, act.spray, at, dt);
    }
    this.moveCrowd(t);
    this.moveBits(dt, t);
    this.moveDrops(dt);
    this.flags.forEach((f, i) => {
      const p = f.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getX(k) * 4.2 + t * 2.1 + i) * 0.05 * -p.getY(k));
      p.needsUpdate = true;
    });
    if (this.sunburst) this.sunburst.rotation.z = this.info.calm ? 0.1 : t * 0.16;
    if (this.sparks) {
      const from = this.introS - C.winnerS + 0.35;
      this.sparks.visible = t > from;
      for (let i = 0; i < this.sparks.count; i++) {
        const [ph = 0, vx = 0, vy = 0, vz = 0] = this.sparkSeed.slice(i * 4, i * 4 + 4);
        const k = (t - from) * 0.95 + ph;
        const life = (k % 1) * 1.05;
        const born = k >= 1 ? 1 : 0; // nothing before its first launch
        const sx = i % 2 ? 1 : -1;
        const s = born * (1 - life / 1.05) * (1 + (i % 3) * 0.3);
        _m.makeScale(s, s * 2.1, s).setPosition(sx * 3.02 + vx * life, 0.05 + vy * life - 4.4 * life * life, 0.9 + vz * life);
        this.sparks.setMatrixAt(i, _m);
      }
      this.sparks.instanceMatrix.needsUpdate = true;
    }
    this.beams.forEach((b, i) => b.rotation.set(0.3 + 0.12 * Math.sin(t * 0.7 + i), 0, (i % 2 ? 1 : -1) * (-0.42 + 0.3 * Math.sin(t * 0.9 + i * 2))));
    this.film(dt, aspect);
  }

  /** What the hands hold stands upright in the fist; a bottle tips forward while it sprays. The left hand comes to
   *  the cup's handle when the act asks for both. */
  private carry(a: Actor, spray: readonly [number, number] | undefined, at: number, dt: number): void {
    if (!a.m) return;
    let tip = 0;
    if (spray) {
      const l = actTime(a.m.act, at);
      if (l > spray[0] && l < spray[1]) tip = smooth(Math.min(1, (l - spray[0]) * 4, (spray[1] - l) * 4)) * 0.95;
    }
    const turn = a.fig.root.rotation.y;
    for (const [prop, s] of [[a.prop, -1], [a.left, 1]] as const) {
      if (!prop) continue;
      const cup = s < 0 && a.m.act.prop === 'cup';
      const lean = cup ? 0 : tip;
      _up.set(0, Math.cos(lean), Math.sin(lean));
      a.fig.root.updateMatrixWorld(true);
      a.fig.grasp(_up, 1, s);
      a.fig.root.updateMatrixWorld(true);
      (s > 0 ? a.fig.handL : a.fig.hand).getWorldQuaternion(_q).invert();
      _q2.setFromEuler(_e.set(lean, turn, 0));
      prop.quaternion.copy(_q.multiply(_q2));
      // By the stem of a cup, by the neck of a bottle
      prop.position.set(0, cup ? -0.1 : -0.15, 0).applyQuaternion(prop.quaternion);
      if (!cup && lean > 0.4) this.spray(prop, dt);
    }
    const both = a.fig.pose[channel('both')] ?? 0;
    if (a.prop && both > 0.01) {
      a.prop.updateWorldMatrix(true, false);
      _up.set(0, 1, 0);
      // Low down by the handle, overhead under the bowl: that is as far as an arm goes
      const high = Math.max(0, Math.min(1, (a.prop.getWorldPosition(_v).y - a.y - 1.25) * 3));
      a.fig.reach(1, _v.set(0.128 - 0.05 * high, 0.262 - 0.115 * high, 0).applyMatrix4(a.prop.matrixWorld), both, _up);
    }
  }

  private spray(prop: THREE.Object3D, dt: number): void {
    prop.updateWorldMatrix(true, false);
    const tip = _v.set(0, 0.36, 0).applyMatrix4(prop.matrixWorld);
    const [x, y, z] = [tip.x, tip.y, tip.z];
    const dir = _v.set(0, 1, 0).transformDirection(prop.matrixWorld);
    const n = this.dropState.length / 7;
    this.dropDebt += dt * 60;
    while (this.dropDebt >= 1) {
      this.dropDebt--;
      const v = this.r.range(3.2, 4.8);
      this.dropState.set([x, y, z, dir.x * v + this.r.range(-0.6, 0.6), dir.y * v + this.r.range(0, 0.9), dir.z * v + this.r.range(-0.5, 0.5), 1], this.nextDrop * 7);
      this.nextDrop = (this.nextDrop + 1) % n;
    }
  }

  private moveDrops(dt: number): void {
    const d = this.dropState;
    for (let i = 0; i < d.length / 7; i++) {
      const o = i * 7;
      const life = d[o + 6] ?? 0;
      if (life <= 0) continue;
      d[o + 4] = (d[o + 4] ?? 0) - 9.8 * dt;
      for (let k = 0; k < 3; k++) d[o + k] = (d[o + k] ?? 0) + (d[o + 3 + k] ?? 0) * dt;
      d[o + 6] = life - dt * 0.85;
      const s = Math.max(0, Math.min(1, (d[o + 6] ?? 0) * 3)) * (1 + (i % 4) * 0.28);
      _m.makeScale(s, s, s).setPosition(d[o] ?? 0, d[o + 1] ?? 0, d[o + 2] ?? 0);
      this.drops.setMatrixAt(i, _m);
    }
    this.drops.instanceMatrix.needsUpdate = true;
  }

  private moveBits(dt: number, t: number): void {
    const from = this.introS - C.winnerS + 0.5;
    if (t < from) return;
    this.confetti.visible = true;
    const b = this.bits;
    for (let i = 0; i < b.length / 6; i++) {
      const o = i * 6;
      const ph = b[o + 3] ?? 0;
      let y = (b[o + 1] ?? 0) - (b[o + 4] ?? 1) * dt * (this.info.calm ? 0.5 : 1);
      if (y < -0.3) y = 5 + (i % 7) * 0.4;
      b[o + 1] = y;
      const w = (b[o + 5] ?? 3) * t + ph;
      _q.setFromEuler(_e.set(w, w * 0.6, ph));
      _v.set((b[o] ?? 0) + Math.sin(t * 1.3 + ph) * 0.25, y, b[o + 2] ?? 0);
      _m.compose(_v, _q, _s.setScalar(y > 4.9 ? 0.001 : 1));
      this.confetti.setMatrixAt(i, _m);
    }
    this.confetti.instanceMatrix.needsUpdate = true;
  }

  private moveCrowd(t: number): void {
    this.crowd.visible = this.spot === 0; // the close shots are taken from where they stand
    if (!this.crowd.visible) {
      for (const f of this.flashes) (f.material as THREE.MeshBasicMaterial).opacity = 0;
      return;
    }
    const wild = t > this.introS - C.winnerS ? 1 : 0.55;
    this.people.forEach((p, i) => {
      _q.setFromEuler(_e.set(0, 0, Math.sin(t * p.hz * 3 + p.ph) * 0.06));
      _m.compose(_v.set(p.x, p.y + Math.abs(Math.sin(t * p.hz * 3.4 + p.ph)) * 0.13 * wild, p.z), _q, _s.set(i % 3 ? p.s : -p.s, p.s, p.s));
      this.crowd.setMatrixAt(i, _m);
    });
    this.crowd.instanceMatrix.needsUpdate = true;
    if (this.info.calm) return; // no flashing lights
    this.flashes.forEach((f, i) => {
      const m = f.material as THREE.MeshBasicMaterial;
      const cyc = (t * 0.45 + i * 0.27) % 1;
      if (cyc < 0.02 && m.opacity === 0) f.position.set(this.r.range(-3.4, 3.4), this.r.range(0.35, 0.75), 3.8);
      m.opacity = t > 0.4 && cyc < 0.05 ? 1 - cyc / 0.05 : 0;
      f.scale.setScalar(1 + cyc * 8);
    });
  }

  private film(dt: number, aspect: number): void {
    const cam = this.camera;
    const t = this.t;
    const spot = this.spot;
    // Wider on narrow screens, so all three stay in the picture.
    const wide = Math.max(1, 1.62 / aspect);
    let fov = 36;
    if (spot === 0) {
      const u = t - this.introS;
      const k = smooth(u / 3.4);
      const sway = this.info.calm ? 0 : Math.sin(u * 0.22) * 0.75;
      cam.position.set((this.info.calm ? 0 : -2.6 * (1 - k)) + sway, 1.6 + 0.4 * k, (7 + 0.7 * k) * wide);
      cam.lookAt(this.info.top.length < 3 ? -0.5 : 0, 1.6, 0);
      fov = 38;
    } else {
      const a = this.actors.find((x) => x.m?.place === spot && x.at >= 0);
      const s = C.steps[spot - 1];
      if (a && s) {
        const u = this.info.calm ? 0.5 : (t - a.at) / (spot === 1 ? C.winnerS : C.introS);
        const dir = spot === 2 ? -1 : 1;
        if (spot === 1) cam.position.set(1.25 - 0.7 * u, s.h + 0.5 + 0.35 * u, 4.1 - 0.35 * u);
        else cam.position.set(s.x + dir * (0.95 - 0.5 * u), s.h + 1.05, 3.75 - 0.4 * u);
        cam.lookAt(s.x, s.h + (spot === 1 ? 1.08 : 0.98), 0);
      }
    }
    this.shiftNow += (this.shift - this.shiftNow) * Math.min(1, dt * 4);
    if (this.aspect !== aspect || cam.fov !== fov || Math.abs(this.shiftNow) > 1e-4) {
      this.aspect = aspect;
      cam.fov = fov;
      cam.aspect = aspect;
      cam.setViewOffset(1000 * aspect, 1000, this.shiftNow * 1000 * aspect, 0, 1000 * aspect, 1000);
    }
  }

  render(r: THREE.WebGLRenderer): void {
    const e = r.toneMappingExposure;
    r.toneMappingExposure = 1.02;
    r.render(this.scene, this.camera);
    r.toneMappingExposure = e;
  }

  dispose(): void {
    for (const a of this.actors) a.fig.dispose();
    this.confetti.dispose();
    this.drops.dispose();
    this.crowd.dispose();
    this.sparks?.dispose();
    for (const x of this.own) x.dispose();
  }
}

/** Head, shoulders and one raised arm. */
function crowdGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.3, 0);
  for (const [x, y] of [[-0.3, 1.05], [-0.24, 1.2], [-0.1, 1.27], [-0.09, 1.34], [-0.15, 1.42], [-0.14, 1.56], [-0.05, 1.64], [0.05, 1.64], [0.14, 1.56], [0.15, 1.42], [0.09, 1.34], [0.1, 1.27], [0.2, 1.24], [0.27, 1.6], [0.25, 1.84], [0.3, 1.96], [0.38, 1.94], [0.39, 1.82], [0.37, 1.58], [0.33, 1.14], [0.3, 0]] as const) s.lineTo(x, y);
  return new THREE.ShapeGeometry(s);
}
