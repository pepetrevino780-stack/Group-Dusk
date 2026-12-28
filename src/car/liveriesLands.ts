// Racing colours of the lands under the ground, by the sea, round the volcano and on the plains (see liveries.ts).
import type { Livery } from './liveries';

const INK = '#17120f';
const S = Math.sin;
const C = Math.cos;
/** Scatter that is the same on every car. */
const at = (n: number): number => {
  const v = S(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

export const LAND_ART: readonly Livery[] = [
  // ------------------------------------------------------------ TUNNELS
  {
    id: 'livery-tunnel-headlamp', pool: 'tunnel', name: 'Headlamp', base: '#17151c', second: '#ffd23a',
    side(p) {
      for (const [w, c] of [[0.34, '#4a3c14'], [0.23, '#8a6a18'], [0.12, '#ffd23a']] as const) p.poly([[2.1, -0.06], [2.1, -0.02], [-2.2, 0.06 + w], [-2.2, -0.12 - w]], c);
      p.poly([[2.1, -0.045], [2.1, -0.035], [-2.2, 0.02], [-2.2, -0.08]], '#fff6cc');
      p.word('DEEP MINE', -1.15, -0.03, 0.09, INK);
    },
    top(p) {
      p.poly([[1.02, 0.47], [1.02, 0.53], [0, 0.92], [0, 0.08]], '#4a3c14');
      p.poly([[1.02, 0.48], [1.02, 0.52], [0, 0.7], [0, 0.3]], '#ffd23a');
      p.poly([[1.02, 0.495], [1.02, 0.505], [0, 0.56], [0, 0.44]], '#fff6cc');
    },
  },
  {
    id: 'livery-tunnel-crystalvein', pool: 'tunnel', name: 'Crystal Vein', base: '#241a44', second: '#5ae0ff',
    side(p) {
      for (let k = 0; k < 15; k++) {
        const x = -1.95 + k * 0.27 + at(k) * 0.12;
        const h = 0.16 + at(k + 40) * 0.4;
        const lean = (at(k + 9) - 0.5) * 0.3;
        const c = (['#5ae0ff', '#a88aff', '#ff8ad8'] as const)[k % 3] ?? '#5ae0ff';
        p.poly([[x - 0.07, -0.44], [x - 0.05 + lean, -0.44 + h * 0.8], [x + lean, -0.44 + h], [x + lean, -0.44]], c);
        p.poly([[x + lean, -0.44], [x + lean, -0.44 + h], [x + 0.06 + lean, -0.44 + h * 0.8], [x + 0.08, -0.44]], '#fdf6ff');
      }
    },
    top(p) {
      for (let k = 0; k < 9; k++) {
        const v = 0.06 + k * 0.11;
        const h = 0.24 + at(k + 3) * 0.5;
        p.poly([[0, v - 0.05], [h * 0.8, v - 0.03], [h, v], [0, v]], (['#5ae0ff', '#a88aff', '#ff8ad8'] as const)[k % 3] ?? '#5ae0ff');
        p.poly([[0, v], [h, v], [h * 0.8, v + 0.035], [0, v + 0.05]], '#fdf6ff');
      }
    },
  },
  {
    id: 'livery-tunnel-tilework', pool: 'tunnel', name: 'Tile Work', base: '#f2ece0', second: '#1f6a5a',
    side(p) {
      p.band(-0.44, -0.08, '#1f6a5a');
      for (let r = 0; r < 4; r++) for (let k = 0; k < 15; k++) {
        const x = -2.1 + k * 0.3 + (r % 2) * 0.15;
        p.poly([[x, -0.42 + r * 0.082], [x + 0.28, -0.42 + r * 0.082], [x + 0.28, -0.352 + r * 0.082], [x, -0.352 + r * 0.082]], (k * 7 + r * 3) % 11 === 0 ? '#e8a83a' : (k + r) % 3 ? '#2f8a76' : '#3fa08a');
      }
      p.band(-0.075, -0.045, '#e8a83a');
      p.word('LINE 7', 1.1, 0.08, 0.11, '#1f6a5a');
    },
    top(p) {
      for (let r = 0; r < 3; r++) for (let k = 0; k < 7; k++) p.poly([[k * 0.15 + (r % 2) * 0.07, 0.34 + r * 0.11], [k * 0.15 + 0.135 + (r % 2) * 0.07, 0.34 + r * 0.11], [k * 0.15 + 0.135 + (r % 2) * 0.07, 0.435 + r * 0.11], [k * 0.15 + (r % 2) * 0.07, 0.435 + r * 0.11]], (k + r) % 4 === 0 ? '#e8a83a' : '#2f8a76');
    },
  },
  {
    id: 'livery-tunnel-orecart', pool: 'tunnel', name: 'Ore Cart', base: '#a8562e', second: '#2a201c',
    side(p) {
      p.poly([[2.2, -0.44], [-2.2, -0.44], [-2.2, -0.2], [-0.6, -0.2], [-0.3, -0.32], [2.2, -0.32]], '#2a201c');
      for (let k = 0; k < 12; k++) p.poly([[-2.1 + k * 0.13, -0.2], [-2.0 + k * 0.13, -0.2 + 0.08 + at(k) * 0.12], [-1.9 + k * 0.13, -0.2]], k % 3 === 0 ? '#ffc83a' : '#4a3a34');
      for (let k = 0; k < 14; k++) p.disc(-2 + k * 0.3, -0.38, 0.018, '#d08a5a');
      p.sweep(2.1, 0.02, -2.1, 0.2, 0.02, 0.05, '#ffc83a');
      p.word('NOVALUBE', 0.9, -0.16, 0.085, '#f8e4c8');
    },
    top(p) {
      for (const v of [0.24, 0.76]) p.band(v - 0.035, v + 0.035, '#2a201c');
      for (let k = 0; k < 9; k++) p.poly([[k * 0.12 + 0.02, 0.18], [k * 0.12 + 0.07, 0.18], [k * 0.12 + 0.07, 0.82], [k * 0.12 + 0.02, 0.82]], '#5a3a2a');
      for (const v of [0.24, 0.76]) p.band(v - 0.012, v + 0.012, '#d8c8b8');
    },
  },
  {
    id: 'livery-tunnel-glowdrip', pool: 'tunnel', name: 'Glow Drip', base: '#26301c', second: '#b8ff3a',
    side(p) {
      p.band(0.1, 0.26, '#b8ff3a');
      for (let k = 0; k < 17; k++) {
        const x = -2.05 + k * 0.255;
        const l = 0.06 + at(k + 21) * 0.36;
        const w = 0.045 + at(k + 5) * 0.045;
        p.poly([[x - w * 1.7, 0.12], [x - w, 0.1 - l], [x + w, 0.1 - l], [x + w * 1.7, 0.12]], '#b8ff3a');
        p.disc(x, 0.1 - l, w, '#b8ff3a');
        p.disc(x - w * 0.3, 0.12 - l, w * 0.35, '#f0ffc8');
      }
      p.band(0.21, 0.225, '#f0ffc8');
    },
    top(p) {
      p.poly([[1.02, 0], [1.02, 1], [0.8, 1], [0.8, 0]], '#b8ff3a');
      for (let k = 0; k < 8; k++) {
        const v = 0.07 + k * 0.124;
        const u = 0.75 - at(k + 7) * 0.6;
        p.poly([[0.84, v - 0.05], [u, v - 0.028], [u, v + 0.028], [0.84, v + 0.05]], '#b8ff3a');
        p.disc(u, v, 0.03, '#b8ff3a');
      }
    },
  },
  {
    id: 'livery-tunnel-echo', pool: 'tunnel', name: 'Echo', base: '#e8e4f0', second: '#5a3a9a',
    side(p) {
      for (let k = 11; k > 0; k--) p.disc(-0.9, -0.08, k * 0.135, k % 2 ? '#e8e4f0' : (['#5a3a9a', '#7a5ac0', '#9a80d8'] as const)[(k >> 1) % 3] ?? '#5a3a9a');
      p.disc(-0.9, -0.08, 0.09, '#ff7a3a');
    },
    top(p, hood) {
      for (let k = 7; k > 0; k--) p.disc(hood ? 0.3 : 0.5, 0.5, k * 0.075, k % 2 ? '#e8e4f0' : '#5a3a9a');
      p.disc(hood ? 0.3 : 0.5, 0.5, 0.045, '#ff7a3a');
    },
  },
  // ------------------------------------------------------------ COAST
  {
    id: 'livery-coast-wavebreak', pool: 'coast', name: 'Wave Break', base: '#f8f4ea', second: '#1579a8',
    side(p) {
      const w = (x: number, a: number, h: number, f: number): number => a + h * S(x * f) + h * 0.4 * S(x * f * 2.3 + 1);
      for (const [a, h, f, c] of [[0.02, 0.1, 1.9, '#7ad4e0'], [-0.1, 0.09, 2.3, '#1f9ab8'], [-0.22, 0.07, 2.7, '#0f5a8a']] as const) for (let x = -2.2; x < 2.2; x += 0.1) p.poly([[x, -0.45], [x, w(x, a, h, f)], [x + 0.102, w(x + 0.102, a, h, f)], [x + 0.102, -0.45]], c);
      for (let k = 0; k < 30; k++) p.disc(-2 + k * 0.137, w(-2 + k * 0.137, 0.02, 0.1, 1.9) + 0.012, 0.016 + at(k) * 0.016, '#ffffff');
    },
    top(p) {
      const v = (u: number, a: number): number => a + 0.07 * S(u * 7) + 0.03 * S(u * 15);
      for (const [a, c] of [[0.52, '#7ad4e0'], [0.66, '#1f9ab8'], [0.8, '#0f5a8a']] as const) for (let u = 0; u < 1; u += 0.04) p.poly([[u, 1], [u, v(u, a)], [u + 0.042, v(u + 0.042, a)], [u + 0.042, 1]], c);
    },
  },
  {
    id: 'livery-coast-lightkeeper', pool: 'coast', name: 'Light Keeper', base: '#fbf6ec', second: '#d8382a',
    side(p) {
      for (let k = 0; k < 4; k++) p.poly([[-2.2 + k * 0.62, -0.45], [-1.9 + k * 0.62, -0.45], [-1.62 + k * 0.62, 0.26], [-1.92 + k * 0.62, 0.26]], '#d8382a');
      p.poly([[0.42, 0.02], [2.2, 0.24], [2.2, -0.2]], '#ffd860');
      p.poly([[0.42, 0.02], [2.2, 0.1], [2.2, -0.06]], '#fff6d0');
      p.disc(0.42, 0.02, 0.075, '#24304a');
      p.disc(0.42, 0.02, 0.045, '#ffe88a');
    },
    top(p) {
      for (let k = 0; k < 4; k++) p.poly([[k * 0.26, 0], [k * 0.26 + 0.13, 0], [k * 0.26 + 0.13, 1], [k * 0.26, 1]], '#d8382a');
      p.band(0.4, 0.6, '#fbf6ec');
      p.band(0.47, 0.53, '#24304a');
    },
  },
  {
    id: 'livery-coast-coralreef', pool: 'coast', name: 'Coral Reef', base: '#0e8a94', second: '#ff7a6a',
    side(p) {
      const branch = (x: number, y: number, a: number, l: number, w: number, c: string, n: number): void => {
        const [x2, y2] = [x + C(a) * l, y + S(a) * l];
        p.sweep(x, y, x2, y2, w, w * 0.7, c);
        p.disc(x2, y2, w * 0.36, c);
        if (n > 0) for (const d of [-0.5, 0.42]) branch(x2, y2, a + d, l * 0.72, w * 0.72, c, n - 1);
      };
      for (let k = 0; k < 8; k++) branch(-1.95 + k * 0.54, -0.46, 1.35 + at(k) * 0.4, 0.2, 0.06, (['#ff7a6a', '#ffb09a', '#ffd060'] as const)[k % 3] ?? '#ff7a6a', 3);
      for (let k = 0; k < 9; k++) p.disc(-1.8 + at(k + 60) * 3.7, 0.02 + at(k + 80) * 0.18, 0.014, '#c8fff4');
    },
    top(p) {
      for (let k = 0; k < 7; k++) {
        const v = 0.08 + k * 0.14;
        p.sweep(0, v, 0.34, v + 0.03, 0.05, 0.035, '#ff7a6a');
        for (const d of [-0.05, 0.06]) p.sweep(0.32, v + 0.03, 0.56 + at(k) * 0.2, v + 0.03 + d, 0.035, 0.02, k % 2 ? '#ffb09a' : '#ff7a6a');
      }
    },
  },
  {
    id: 'livery-coast-regatta', pool: 'coast', name: 'Regatta', base: '#16305c', second: '#ffffff',
    side(p) {
      p.band(-0.44, -0.3, '#2fa0b8');
      for (let k = 0; k < 6; k++) {
        const x = -1.75 + k * 0.68;
        const h = 0.36 + (k % 2) * 0.12;
        p.poly([[x, -0.28], [x, -0.28 + h], [x - 0.24, -0.28]], k % 3 === 0 ? '#ff8a3a' : '#ffffff');
        p.poly([[x + 0.025, -0.28], [x + 0.025, -0.28 + h * 0.86], [x + 0.2, -0.28]], k % 3 === 1 ? '#ffc84a' : '#d8ecf8');
        p.poly([[x - 0.25, -0.3], [x + 0.23, -0.3], [x + 0.14, -0.36], [x - 0.18, -0.36]], '#f0e4d0');
      }
    },
    top(p) {
      p.poly([[0, 0.5], [0.96, 0.5], [0, 0.06]], '#ffffff');
      p.poly([[0, 0.54], [0.8, 0.54], [0, 0.88]], '#ff8a3a');
    },
  },
  {
    id: 'livery-coast-deckchair', pool: 'coast', name: 'Deck Chair', base: '#fff2dc', second: '#e8604a',
    side(p) {
      const c = ['#e8604a', '#fff2dc', '#2f9a9a', '#fff2dc', '#f0b84a', '#fff2dc'] as const;
      for (let k = 0; k < 26; k++) p.poly([[-2.4 + k * 0.19, -0.45], [-2.21 + k * 0.19, -0.45], [-2.02 + k * 0.19, 0.27], [-2.21 + k * 0.19, 0.27]], c[k % 6] ?? '#fff2dc');
      p.poly([[2.2, -0.16], [-2.2, -0.16], [-2.2, 0.03], [2.2, 0.03]], '#fff2dc');
      p.word('SEASIDE', 0.1, -0.07, 0.12, '#2f9a9a');
    },
    top(p) {
      const c = ['#e8604a', '#fff2dc', '#2f9a9a', '#fff2dc', '#f0b84a', '#fff2dc'] as const;
      for (let k = 0; k < 13; k++) p.band(k / 13, (k + 1) / 13, c[k % 6] ?? '#fff2dc');
    },
  },
  {
    id: 'livery-coast-stormbird', pool: 'coast', name: 'Storm Bird', base: '#4a5a6a', second: '#f4f8fa',
    side(p) {
      p.poly([[2.2, -0.45], [-2.2, -0.45], [-2.2, -0.08], [0.8, -0.3]], '#2a3440');
      for (let k = 0; k < 6; k++) {
        const [x, y, s] = [1.3 - k * 0.56, -0.02 + 0.09 * S(k * 1.9), 0.3 - k * 0.022];
        p.poly([[x, y], [x - s * 0.5, y + s * 0.42], [x - s * 1.15, y + s * 0.5], [x - s * 0.42, y + s * 0.12]], '#f4f8fa');
        p.poly([[x, y], [x - s * 0.36, y - s * 0.3], [x - s * 0.9, y - s * 0.34], [x - s * 0.42, y + s * 0.08]], '#c8d4dc');
        p.poly([[x + s * 0.13, y - 0.006], [x, y + 0.016], [x, y - 0.016]], '#ffb83a');
      }
    },
    top(p) {
      p.poly([[0.94, 0.5], [0.5, 0.08], [0.06, 0.02], [0.42, 0.42]], '#f4f8fa');
      p.poly([[0.94, 0.5], [0.5, 0.92], [0.06, 0.98], [0.42, 0.58]], '#c8d4dc');
      p.poly([[1.02, 0.5], [0.9, 0.46], [0.9, 0.54]], '#ffb83a');
    },
  },
  // ------------------------------------------------------------ VOLCANO
  {
    id: 'livery-volcano-lavacrust', pool: 'volcano', name: 'Lava Crust', base: '#ff7a1e', second: '#1a1216',
    side(p) {
      for (let r = 0; r < 4; r++) for (let k = 0; k < 16; k++) {
        const [cx, cy] = [-2.05 + k * 0.28 + (r % 2) * 0.14 + (at(k + r * 31) - 0.5) * 0.1, -0.38 + r * 0.19 + (at(k + r * 17 + 5) - 0.5) * 0.05];
        const n = 6;
        p.poly(Array.from({ length: n }, (_, q) => [cx + C((q / n) * 6.283 + 0.3) * (0.118 + at(k * 7 + q + r) * 0.026), cy + S((q / n) * 6.283 + 0.3) * (0.082 + at(k * 5 + q + r * 3) * 0.018)] as const), (k * 3 + r) % 7 === 0 ? '#4a1e16' : '#1a1216');
      }
    },
    top(p) {
      for (let r = 0; r < 6; r++) for (let k = 0; k < 7; k++) {
        const [cu, cv] = [0.05 + k * 0.155 + (r % 2) * 0.077, 0.08 + r * 0.17];
        p.poly(Array.from({ length: 6 }, (_, q) => [cu + C(q * 1.047 + 0.3) * (0.066 + at(k + q + r) * 0.014), cv + S(q * 1.047 + 0.3) * (0.074 + at(k * 3 + q) * 0.014)] as const), '#1a1216');
      }
    },
  },
  {
    id: 'livery-volcano-embers', pool: 'volcano', name: 'Embers', base: '#1c1418', second: '#ff8a2a',
    side(p) {
      p.fade(-2.2, 0.4, -0.45, 0.26, '#d8380e');
      for (let k = 0; k < 90; k++) {
        const f = at(k);
        const x = -2.15 + f * f * 4.1;
        const y = -0.42 + at(k + 200) * 0.66;
        const s = 0.012 + (1 - f) * 0.036 * at(k + 90);
        p.poly([[x - s, y], [x, y + s * 1.3], [x + s, y], [x, y - s * 1.3]], (['#ffd860', '#ff8a2a', '#ff5a1a'] as const)[k % 3] ?? '#ff8a2a');
      }
    },
    top(p) {
      for (let k = 0; k < 46; k++) {
        const [u, v, s] = [at(k + 7) ** 1.6, 0.04 + at(k + 77) * 0.92, 0.01 + 0.026 * at(k + 41)];
        p.poly([[u - s, v], [u, v + s], [u + s, v], [u, v - s]], (['#ffd860', '#ff8a2a', '#ff5a1a'] as const)[k % 3] ?? '#ff8a2a');
      }
    },
  },
  {
    id: 'livery-volcano-basalt', pool: 'volcano', name: 'Basalt', base: '#4e464e', second: '#ff6a2a',
    side(p) {
      for (let k = 0; k < 24; k++) {
        const x = -2.15 + k * 0.18;
        const h = 0.14 + 0.44 * Math.abs(S(k * 0.42 + 0.4)) + at(k) * 0.09;
        p.poly([[x, -0.46], [x + 0.17, -0.46], [x + 0.17, -0.46 + h - 0.03], [x + 0.13, -0.46 + h], [x + 0.04, -0.46 + h], [x, -0.46 + h - 0.03]], k % 2 ? '#2c262c' : '#3a333a');
        p.poly([[x + 0.04, -0.46 + h], [x + 0.13, -0.46 + h], [x + 0.17, -0.49 + h], [x, -0.49 + h]], '#8a7e88');
        if (k % 5 === 2) p.sweep(x + 0.175, -0.45, x + 0.175, -0.5 + h, 0.016, 0.01, '#ff6a2a');
      }
    },
    top(p) {
      for (let r = 0; r < 7; r++) for (let k = 0; k < 8; k++) p.poly(Array.from({ length: 6 }, (_, q) => [0.06 + k * 0.135 + (r % 2) * 0.067 + C(q * 1.047) * 0.062, 0.05 + r * 0.15 + S(q * 1.047) * 0.078] as const), (k * 5 + r * 3) % 13 === 0 ? '#ff6a2a' : (k + r) % 2 ? '#2c262c' : '#3a333a');
    },
  },
  {
    id: 'livery-volcano-firecone', pool: 'volcano', name: 'Fire Cone', base: '#ffb45a', second: '#2a161c',
    side(p) {
      p.band(-0.45, -0.24, '#e85a2a');
      p.poly([[-2.2, -0.45], [-1.6, -0.3], [-0.9, 0.12], [-0.66, 0.2], [-0.36, 0.2], [-0.1, 0.1], [0.7, -0.28], [1.5, -0.45]], '#2a161c');
      for (const [x, y] of [[-1.0, -0.42], [-0.56, -0.3], [-0.2, -0.44], [0.2, -0.36]] as const) p.sweep(-0.51 + (x + 0.5) * 0.14, 0.195, x, y, 0.045, 0.014, '#ff7a1e');
      p.poly([[-0.68, 0.2], [-0.34, 0.2], [-0.42, 0.24], [-0.6, 0.24]], '#ffe070');
      for (let k = 0; k < 7; k++) p.disc(0.02 + k * 0.29, 0.2 + 0.03 * S(k), 0.09 - k * 0.005, '#c8784a');
    },
    top(p) {
      p.poly([[0, 0.08], [0.6, 0.4], [0.6, 0.6], [0, 0.92]], '#2a161c');
      for (const v of [0.24, 0.46, 0.7]) p.sweep(0.6, 0.5 + (v - 0.5) * 0.3, 0.02, v, 0.05, 0.02, '#ff7a1e');
      p.disc(0.62, 0.5, 0.09, '#ffe070');
    },
  },
  {
    id: 'livery-volcano-obsidian', pool: 'volcano', name: 'Obsidian', base: '#171222', second: '#9a6aff',
    side(p) {
      for (let k = 0; k < 12; k++) {
        const x = -2.2 + k * 0.37;
        const d = at(k) * 0.2;
        p.poly([[x, -0.45], [x + 0.37, -0.45], [x + 0.2 + d, 0.02 + d]], '#2c2244');
        p.poly([[x + 0.37, -0.45], [x + 0.2 + d, 0.02 + d], [x + 0.57, 0.26]], '#3c2e60');
        p.poly([[x + 0.2 + d, 0.02 + d], [x + 0.57, 0.26], [x + 0.1, 0.26]], '#1f1832');
        p.sweep(x + 0.37, -0.45, x + 0.2 + d, 0.02 + d, 0.008, 0.008, '#9a6aff');
      }
    },
    top(p) {
      for (let k = 0; k < 6; k++) {
        const u = k * 0.18;
        p.poly([[u, 0], [u + 0.18, 0], [u + 0.06, 0.5]], '#3c2e60');
        p.poly([[u, 1], [u + 0.18, 1], [u + 0.12, 0.5]], '#2c2244');
        p.sweep(u + 0.18, 0, u + 0.06, 0.5, 0.008, 0.008, '#9a6aff');
      }
    },
  },
  {
    id: 'livery-volcano-ashline', pool: 'volcano', name: 'Ash Line', base: '#d4ccca', second: '#c8241a',
    side(p) {
      p.poly([[2.2, -0.45], [2.2, -0.34], [-0.4, -0.12], [-2.2, 0.27], [-2.2, -0.45]], '#3a3238');
      p.sweep(2.1, -0.3, -0.42, -0.085, 0.024, 0.036, '#c8241a');
      p.sweep(-0.4, -0.085, -2.2, 0.31, 0.036, 0.05, '#c8241a');
      p.word('OKTRA', -1.1, -0.22, 0.13, '#d4ccca');
    },
    top(p) {
      p.poly([[0, 0], [1.02, 0], [1.02, 0.16], [0, 0.44]], '#3a3238');
      p.sweep(1.02, 0.2, 0, 0.48, 0.035, 0.05, '#c8241a');
    },
  },
  // ------------------------------------------------------------ SAVANNA
  {
    id: 'livery-savanna-zebrarun', pool: 'savanna', name: 'Zebra Run', base: '#fbf6ea', second: '#1c1818',
    side(p) {
      for (let k = 0; k < 19; k++) {
        const x = -2.1 + k * 0.235;
        const b = 0.1 * S(k * 0.9);
        const w = 0.06 + 0.045 * at(k);
        p.poly([[x - w, 0.27], [x + w, 0.27], [x + b + w * 0.8, -0.06], [x - b * 0.4 + 0.02, -0.46], [x + b - w * 0.8, -0.06]], '#1c1818');
        if (k % 3 === 1) p.poly([[x + b, -0.02], [x + b + 0.16, 0.1], [x + b + 0.05, -0.12]], '#1c1818');
      }
    },
    top(p) {
      for (let k = 0; k < 8; k++) {
        const u = 0.06 + k * 0.13;
        p.poly([[u - 0.03, 0], [u + 0.035, 0], [u + 0.07, 0.46]], '#1c1818');
        p.poly([[u - 0.03, 1], [u + 0.035, 1], [u + 0.07, 0.54]], '#1c1818');
      }
      p.band(0.485, 0.515, '#1c1818');
    },
  },
  {
    id: 'livery-savanna-longneck', pool: 'savanna', name: 'Long Neck', base: '#f4d494', second: '#a0562a',
    side(p) {
      for (let r = 0; r < 4; r++) for (let k = 0; k < 15; k++) {
        const [cx, cy] = [-2.08 + k * 0.3 + (r % 2) * 0.15, -0.37 + r * 0.185];
        p.poly(Array.from({ length: 5 }, (_, q) => [cx + C(q * 1.257 + at(k + r) * 3) * (0.1 + at(k * 3 + q) * 0.035), cy + S(q * 1.257 + at(k + r) * 3) * (0.066 + at(k + q * 5) * 0.02)] as const), (k + r) % 4 ? '#a0562a' : '#8a4420');
      }
    },
    top(p) {
      for (let r = 0; r < 6; r++) for (let k = 0; k < 6; k++) p.poly(Array.from({ length: 5 }, (_, q) => [0.08 + k * 0.18 + (r % 2) * 0.09 + C(q * 1.257 + k) * 0.07, 0.08 + r * 0.17 + S(q * 1.257 + k) * 0.07] as const), (k + r) % 3 ? '#a0562a' : '#8a4420');
    },
  },
  {
    id: 'livery-savanna-acaciadusk', pool: 'savanna', name: 'Acacia Dusk', base: '#ffb83a', second: '#6a1e2a',
    side(p) {
      p.band(0.1, 0.27, '#e8482a');
      p.band(-0.04, 0.1, '#f47a2e');
      p.disc(0.5, -0.1, 0.2, '#fff0a8');
      p.poly([[-2.2, -0.45], [-2.2, -0.26], [-0.6, -0.31], [0.8, -0.28], [2.2, -0.33], [2.2, -0.45]], '#3a141c');
      for (const [x, s] of [[-1.5, 1.15], [-0.5, 0.75], [1.35, 1]] as const) {
        p.sweep(x, -0.3, x + 0.05 * s, 0.02 * s, 0.035 * s, 0.022 * s, '#3a141c');
        for (const d of [-0.2, 0.22]) p.sweep(x + 0.03 * s, -0.08 * s, x + d * s, 0.07 * s, 0.018, 0.012, '#3a141c');
        p.poly([[x - 0.42 * s, 0.05 * s], [x - 0.26 * s, 0.12 * s], [x + 0.24 * s, 0.14 * s], [x + 0.46 * s, 0.07 * s], [x + 0.2 * s, 0.045 * s]], '#3a141c');
      }
    },
    top(p) {
      p.poly([[0, 0], [0.34, 0], [0.34, 1], [0, 1]], '#e8482a');
      p.poly([[0.34, 0], [0.62, 0], [0.62, 1], [0.34, 1]], '#f47a2e');
      p.disc(0.62, 0.5, 0.17, '#fff0a8');
    },
  },
  {
    id: 'livery-savanna-weaver', pool: 'savanna', name: 'Weaver', base: '#f0a83a', second: '#1a5a5a',
    side(p) {
      p.band(-0.34, 0.1, '#1c1a20');
      for (let k = 0; k < 16; k++) {
        const x = -2.1 + k * 0.28;
        p.poly([[x, -0.32], [x + 0.28, -0.32], [x + 0.14, -0.14]], (['#e8482a', '#f8e8c8', '#1f8a8a', '#f0a83a'] as const)[k % 4] ?? '#e8482a');
        p.poly([[x + 0.14, 0.08], [x + 0.42, 0.08], [x + 0.28, -0.1]], (['#f8e8c8', '#1f8a8a', '#f0a83a', '#e8482a'] as const)[k % 4] ?? '#f8e8c8');
        p.poly([[x + 0.14, -0.13], [x + 0.17, -0.115], [x + 0.14, -0.1], [x + 0.11, -0.115]], '#f8e8c8');
      }
      p.band(0.1, 0.125, '#f8e8c8');
      p.band(-0.365, -0.34, '#f8e8c8');
    },
    top(p) {
      p.band(0.3, 0.7, '#1c1a20');
      for (let k = 0; k < 8; k++) {
        p.poly([[k * 0.13, 0.32], [k * 0.13 + 0.13, 0.32], [k * 0.13 + 0.065, 0.49]], (['#e8482a', '#f8e8c8', '#1f8a8a'] as const)[k % 3] ?? '#e8482a');
        p.poly([[k * 0.13, 0.68], [k * 0.13 + 0.13, 0.68], [k * 0.13 + 0.065, 0.51]], (['#1f8a8a', '#e8482a', '#f8e8c8'] as const)[k % 3] ?? '#1f8a8a');
      }
    },
  },
  {
    id: 'livery-savanna-reddust', pool: 'savanna', name: 'Red Dust', base: '#f6ecdc', second: '#b0401e',
    side(p) {
      p.fade(-2.2, 1.1, -0.45, -0.02, '#b0401e');
      p.sweep(2.1, 0.02, -2.1, 0.1, 0.02, 0.09, '#b0401e');
      p.sweep(2.1, -0.03, -2.1, 0.0, 0.01, 0.03, '#2a5a4a');
      for (let k = 0; k < 40; k++) p.disc(-2.1 + at(k) ** 1.5 * 3.4, -0.42 + at(k + 50) * 0.36, 0.007 + at(k + 11) * 0.013, '#8a2e14');
      p.word('LONG WAY', 1.15, -0.2, 0.1, '#b0401e');
    },
    top(p) {
      p.band(0.36, 0.5, '#b0401e');
      p.band(0.52, 0.56, '#2a5a4a');
    },
  },
  {
    id: 'livery-savanna-lioness', pool: 'savanna', name: 'Lioness', base: '#d89a3a', second: '#3a2418',
    side(p) {
      p.poly([[2.2, -0.45], [-2.2, -0.45], [-2.2, -0.3], [2.2, -0.2]], '#f4dca8');
      for (let k = 0; k < 4; k++) p.poly([[0.62 - k * 0.24, 0.22 - k * 0.012], [0.7 - k * 0.24, 0.2 - k * 0.012], [-0.3 - k * 0.24, -0.4], [-0.36 - k * 0.24, -0.36]], '#3a2418');
      p.word('PRIDE', 1.35, 0.04, 0.13, '#3a2418');
    },
    top(p) {
      for (let k = 0; k < 4; k++) p.poly([[0.94, 0.24 + k * 0.16], [0.98, 0.29 + k * 0.16], [0.06, 0.13 + k * 0.16], [0.08, 0.1 + k * 0.16]], '#3a2418');
    },
  },
];
