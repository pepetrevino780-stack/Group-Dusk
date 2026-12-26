// Podium: who stands where, and that every act is a clean loop.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CH, channel, CLAP_ACT, FILLER_ACTS, NEAR_ACT, N_CH, PLAYER_ACTS, RIVAL_ACTS, sampleAct, type Act } from '../src/podium/acts';
import { castOf, classify, lookOf, type Racer } from '../src/podium/cast';
import { Figure } from '../src/podium/figure';
import { RIVAL_IDS } from '../src/game/grudge';

const all: Array<[string, Act]> = [['clap', CLAP_ACT], ['near', NEAR_ACT]];
for (const p of [1, 2, 3] as const) {
  for (const id of RIVAL_IDS) all.push([`${id} ${p}`, RIVAL_ACTS[id][p]]);
  FILLER_ACTS.forEach((f, i) => all.push([`filler ${i} ${p}`, f[p]]));
  all.push([`player ${p}`, PLAYER_ACTS[p]]);
}
const racer = (name: string, timeMs: number, o: Partial<Racer> = {}): Racer => ({ name, you: false, carId: 'comet', primary: '#ff8a3d', secondary: '#2b1055', number: 7, timeMs, u: 0, ...o });

describe('acts', () => {
  it('are in order, loop inside themselves and never jump', () => {
    for (const [name, a] of all) {
      expect(a.loop, name).toBeLessThan(a.end);
      for (let i = 1; i < a.keys.length; i++) expect(a.keys[i]?.t ?? 0, name).toBeGreaterThan(a.keys[i - 1]?.t ?? 0);
      expect(a.keys[a.keys.length - 1]?.t ?? 0, name).toBeLessThan(a.end);
      expect(a.keys.some((k) => Math.abs(k.t - a.loop) < 1e-6), `${name}: loops to a key`).toBe(true);
      const p = new Float32Array(N_CH);
      const q = new Float32Array(N_CH);
      sampleAct(a, 0, q);
      for (let t = 1 / 60; t < a.end * 3; t += 1 / 60) {
        sampleAct(a, t, p);
        for (let c = 0; c < N_CH; c++) {
          let d = Math.abs((p[c] ?? 0) - (q[c] ?? 0));
          if (c === channel('turn')) d = Math.min(d, Math.abs(d - 360));
          expect(d, `${name} ${CH[c] ?? ''} at ${t.toFixed(2)}`).toBeLessThan(c < 2 ? 0.09 : 28);
        }
        q.set(p);
      }
    }
  });

  it('give every rival their own way to win and to lose', () => {
    const at = (a: Act): string => {
      const p = new Float32Array(N_CH);
      sampleAct(a, 2.2, p);
      return [...p].map((x) => x.toFixed(0)).join();
    };
    for (const p of [1, 2, 3] as const) expect(new Set(RIVAL_IDS.map((id) => at(RIVAL_ACTS[id][p]))).size).toBe(RIVAL_IDS.length);
    for (const id of RIVAL_IDS) {
      expect(new Set([1, 2, 3].map((p) => at(RIVAL_ACTS[id][p as 1 | 2 | 3]))).size).toBe(3);
      for (const p of [1, 2, 3] as const) expect((RIVAL_ACTS[id][p].line ?? '').length).toBeGreaterThan(5);
    }
  });

  it('keep the feet on the step when nobody jumps', () => {
    for (const id of RIVAL_IDS) {
      const f = new Figure(lookOf(racer(id, 0, { id })));
      const box = new THREE.Box3();
      for (const c of [0, 0.15, 0.4]) {
        f.pose.fill(0);
        f.pose[channel('crouch')] = c;
        f.apply();
        f.root.updateMatrixWorld(true);
        box.setFromObject(f.root);
        expect(Math.abs(box.min.y), `${id} crouch ${c}`).toBeLessThan(0.05);
      }
      f.dispose();
    }
  });
});

describe('cast', () => {
  const field = [racer('A', 60_000), racer('B', -1, { u: 900 }), racer('C', -1, { u: 1500 }), racer('You', 61_000, { you: true, u: Infinity }), racer('D', 59_000)];

  it('puts finishers by time first, then the others by how far they got', () => {
    expect(classify(field).map((r) => r.name)).toEqual(['D', 'A', 'You', 'C', 'B']);
  });

  it('shows you on the step you earned, or beside it', () => {
    const c = castOf(field, () => '#fff');
    expect(c.place).toBe(3);
    expect(c.top[2]?.racer.you).toBe(true);
    expect(c.beside).toBeNull();
    const late = castOf(field.map((r) => (r.you ? { ...r, timeMs: 99_000 } : { ...r, timeMs: 60_000 + r.u })), () => '#fff');
    expect(late.place).toBe(5);
    expect(late.top.some((m) => m.racer.you)).toBe(false);
    expect(late.beside?.racer.you).toBe(true);
    const duel = castOf([racer('You', 1000, { you: true }), racer('Roxy', 1100, { id: 'roxy' })], () => '#f00');
    expect(duel.top.map((m) => m.place)).toEqual([1, 2]);
  });

  it('wins a dead heat for the player', () => {
    expect(classify([racer('A', 1000), racer('You', 1000, { you: true })])[0]?.you).toBe(true);
  });
});
