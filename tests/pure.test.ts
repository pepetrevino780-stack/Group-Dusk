// Phase 5 pure modules: pace notes, medals, ghost codec, save migration, base64, noise.
import { describe, expect, it } from 'vitest';
import { buildPaceNotes, severityForRadius, visibleNotes, type PaceInput } from '../src/stage/paceNotes';
import { formatDelta, formatTime, medalFor, medalTimesFromAuthor, ticksToMs } from '../src/game/medals';
import { GhostRecorder, decodeGhost, encodeGhost, makeGhostPose, sampleGhost, type GhostHeader } from '../src/game/ghost';
import { SAVE_VERSION, defaultSave, ghostTotal, migrate, parseSave, putGhost, serializeSave } from '../src/core/save';
import { base64ToBytes, bytesToBase64 } from '../src/core/base64';
import { fbm2, valueNoise2 } from '../src/core/noise';
import { defaultSetup } from '../src/car/setup';
import { CONFIG } from '../src/config';
import type { PaceNote } from '../src/types';

/**
 * Hand-made centerline as pace-note input: a list of pieces (straight or arc with signed radius,
 * + = left), sampled every 1.5 m. Curvature = 1/r on arcs, 0 on straights.
 */
function track(pieces: Array<{ len: number; r?: number; width?: number; vcurv?: number }>): PaceInput {
  const dist: number[] = [];
  const curvature: number[] = [];
  const vcurv: number[] = [];
  const width: number[] = [];
  let s = 0;
  for (const p of pieces) {
    const n = Math.round(p.len / 1.5);
    for (let i = 0; i < n; i++) {
      dist.push(s);
      curvature.push(p.r ? 1 / p.r : 0);
      vcurv.push(p.vcurv ?? 0);
      width.push(p.width ?? 7);
      s += 1.5;
    }
  }
  return { count: dist.length, dist, curvature, vcurv, width };
}

describe('pace notes', () => {
  it('severity by radius', () => {
    expect([22, 35, 50, 90, 140, 230].map(severityForRadius)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('hand-made curve: corners, directions, severities, extras', () => {
    const inp = track([
      { len: 100 },
      { len: 60, r: 35 }, // LEFT, r 35 -> L2
      { len: 80 },
      { len: 270, r: -140 }, // RIGHT, r 140 -> R5, long
      { len: 100 },
      { len: 60, vcurv: -0.08 }, // a sharp crest on a straight -> S jump
      { len: 100 },
      { len: 10, width: 5 }, // width drops on approach
      { len: 30, r: -22, width: 5 }, // hairpin right, narrows
      { len: 50 },
    ]);
    const notes = buildPaceNotes(inp);
    const brief = notes.map((n) => `${n.dir}${n.severity}${n.extras.length ? ':' + n.extras.join(',') : ''}`);
    expect(brief).toEqual(['L2', 'R5:long', 'S6:jump', 'R1:narrows']);
    // Called where the bend starts
    expect(notes[0]?.distanceM).toBeCloseTo(100.5, 0);
    expect(notes[1]?.distanceM).toBeCloseTo(240, 0);
  });

  it('ignores curvature noise and splits S-bends into two notes', () => {
    const inp = track([{ len: 50 }, { len: 6, r: 200 }, { len: 80 }, { len: 60, r: 50 }, { len: 60, r: -50 }, { len: 30 }]);
    const notes = buildPaceNotes(inp);
    expect(notes.map((n) => n.dir + n.severity)).toEqual(['L3', 'R3']);
  });

  it('visible notes: 2.5 s ahead, max 2', () => {
    const notes: PaceNote[] = [100, 150, 160, 400].map((d) => ({ distanceM: d, dir: 'L', severity: 3, extras: [] }));
    const out: PaceNote[] = [];
    expect(visibleNotes(notes, 0, 20, out)).toBe(0); // 50 m lead
    expect(visibleNotes(notes, 60, 20, out)).toBe(1);
    expect(visibleNotes(notes, 110, 20, out)).toBe(2); // 150 + 160 (100 passed), capped at 2
    expect(out.map((n) => n.distanceM)).toEqual([150, 160]);
  });
});

describe('medals', () => {
  it('times and thresholds', () => {
    const t = medalTimesFromAuthor(60000);
    expect(t).toEqual({ author: 60000, gold: 63000, silver: 69000, bronze: 78000 });
    expect(medalFor(59000, t)).toBe('author');
    expect(medalFor(60000, t)).toBe('author');
    expect(medalFor(62000, t)).toBe('gold');
    expect(medalFor(70000, t)).toBe('bronze');
    expect(medalFor(90000, t)).toBe('none');
    expect(medalFor(Number.NaN, t)).toBe('none');
    expect(medalFor(500_000, medalTimesFromAuthor(45000, true))).toBe('bronze');
  });

  it('formats', () => {
    expect(ticksToMs(60)).toBe(1000);
    expect(ticksToMs(2701)).toBe(45017);
    expect(formatTime(45017)).toBe('0:45.017');
    expect(formatTime(125005)).toBe('2:05.005');
    expect(formatDelta(420)).toBe('+0.42');
    expect(formatDelta(-310)).toBe('−0.31');
  });
});

describe('ghost', () => {
  const header = (): GhostHeader => ({
    v: 1,
    physicsVersion: CONFIG.physics.version,
    stageId: 'forest-01',
    totalMs: 45123,
    splitsMs: [12000, 30000],
    setup: defaultSetup('comet'),
    name: 'PB',
    sampleHz: 20,
  });

  it('encode -> decode round trip, max error < 1 mm', () => {
    const rec = new GhostRecorder(2000);
    const truth: number[] = [];
    for (let i = 0; i < 900; i++) {
      const t = i / 20;
      const yaw = t * 0.3;
      const p = [Math.cos(t * 0.2) * 300.123, 12.5 + Math.sin(t) * 3, -820.456 + t * 25];
      const q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
      truth.push(...p, ...q);
      rec.push(p[0] ?? 0, p[1] ?? 0, p[2] ?? 0, q[0] ?? 0, q[1] ?? 0, q[2] ?? 0, q[3] ?? 1, Math.sin(t));
    }
    const b64 = encodeGhost(header(), rec);
    const g = decodeGhost(b64);
    expect(g).not.toBeNull();
    if (!g) return;
    expect(g.header).toEqual(header());
    expect(g.count).toBe(900);
    expect(g.legacy).toBe(false);
    let maxErr = 0;
    for (let i = 0; i < 900; i++) {
      for (let k = 0; k < 3; k++) maxErr = Math.max(maxErr, Math.abs((g.data[i * 7 + k] ?? 0) - (truth[i * 7 + k] ?? 0)));
    }
    expect(maxErr).toBeLessThan(0.001);
    // Sampling between samples: lerped position, unit quaternion.
    const pose = sampleGhost(g, 10.025, makeGhostPose());
    const a = 200;
    expect(pose.z).toBeCloseTo(((truth[a * 7 + 2] ?? 0) + (truth[(a + 1) * 7 + 2] ?? 0)) / 2, 3);
    expect(Math.hypot(pose.qx, pose.qy, pose.qz, pose.qw)).toBeCloseTo(1, 6);
    // Past the end: clamps to the last sample.
    expect(sampleGhost(g, 999, makeGhostPose()).z).toBeCloseTo(truth[899 * 7 + 2] ?? 0, 3);
  });

  it('other physics version still decodes, marked legacy; garbage -> null', () => {
    const rec = new GhostRecorder(10);
    rec.push(1, 2, 3, 0, 0, 0, 1, 0);
    const h = { ...header(), physicsVersion: CONFIG.physics.version + 1 };
    expect(decodeGhost(encodeGhost(h, rec))?.legacy).toBe(true);
    for (const bad of ['', 'abc', '!!!!', bytesToBase64(new Uint8Array([1, 0, 123, 0, 0, 0, 0])), 'AAAA'.repeat(10)]) {
      expect(decodeGhost(bad)).toBeNull();
    }
  });

  it('recorder never exceeds capacity', () => {
    const rec = new GhostRecorder(3);
    for (let i = 0; i < 5; i++) rec.push(i, 0, 0, 0, 0, 0, 1, 0);
    expect(rec.count).toBe(3);
  });
});

describe('save', () => {
  it('garbage never crashes and gives defaults', () => {
    const d = defaultSave();
    for (const g of [null, undefined, 42, 'x', [], [1, 2], { v: 99 }, { coins: -5, ownedCars: 'all', medals: [1] }, { settings: { volume: 9, quality: 'ultra' } }]) {
      const s = migrate(g);
      expect(s.v).toBe(SAVE_VERSION);
      expect(s.coins).toBeGreaterThanOrEqual(0);
      expect(s.ownedCars).toContain('comet');
      expect(s.settings.volume).toBeLessThanOrEqual(1);
      expect(['low', 'high']).toContain(s.settings.quality);
    }
    expect(parseSave('{not json')).toEqual(d);
    expect(parseSave(null)).toEqual(d);
  });

  it('round trip keeps valid data and drops invalid entries', () => {
    const s = defaultSave();
    s.coins = 1234;
    s.ownedCars.push('kaze');
    s.medals['forest-01'] = 'gold';
    s.bestMs['forest-01'] = 45123;
    s.setups.comet.upgrades.engine = 3;
    s.setups.comet.look.primary = '#123456';
    s.tutorialDone = true;
    const raw = JSON.parse(serializeSave(s)) as Record<string, unknown>;
    expect(migrate(raw)).toEqual(s);
    const bad = { ...raw, medals: { a: 'gold', b: 'platinum' }, bestMs: { a: 100, b: -3, c: 'x' }, ownedCars: ['comet', 'kaze', 'tank'] };
    const m = migrate(bad);
    expect(m.medals).toEqual({ a: 'gold' });
    expect(m.bestMs).toEqual({ a: 100 });
    expect(m.ownedCars).toEqual(['comet', 'kaze']);
    const badSetup = JSON.parse(serializeSave(s)) as { setups: { comet: { upgrades: { engine: number }; look: { primary: string } } } };
    badSetup.setups.comet.upgrades.engine = 99;
    badSetup.setups.comet.look.primary = 'red';
    const m2 = migrate(badSetup);
    expect(m2.setups.comet.upgrades.engine).toBe(5);
    expect(m2.setups.comet.look.primary).toBe(defaultSave().setups.comet.look.primary);
  });

  it('ghost budget evicts the least recently raced ghost', () => {
    const s = defaultSave();
    const g = 'A'.repeat(300);
    putGhost(s, 'a', g, 1000);
    putGhost(s, 'b', g, 1000);
    putGhost(s, 'c', g, 1000);
    putGhost(s, 'a', g, 1000); // a raced again
    putGhost(s, 'd', g, 1000); // over budget: evict b (oldest)
    expect(Object.keys(s.ghosts).sort()).toEqual(['a', 'c', 'd']);
    expect(ghostTotal(s)).toBeLessThanOrEqual(1000);
  });
});

describe('base64 + noise', () => {
  it('base64 round trip for all lengths', () => {
    for (let n = 0; n < 40; n++) {
      const b = new Uint8Array(n).map((_, i) => (i * 37 + n) & 255);
      expect(base64ToBytes(bytesToBase64(b))).toEqual(b);
    }
    expect(bytesToBase64(new TextEncoder().encode('Group Dusk'))).toBe('R3JvdXAgRHVzaw==');
  });

  it('noise is deterministic and bounded', () => {
    expect(valueNoise2(3.3, 7.7, 5)).toBe(valueNoise2(3.3, 7.7, 5));
    expect(valueNoise2(3.3, 7.7, 5)).not.toBe(valueNoise2(3.3, 7.7, 6));
    for (let i = 0; i < 200; i++) {
      const v = fbm2(i * 0.37, i * 0.11, 9, 4);
      expect(Math.abs(v)).toBeLessThanOrEqual(1);
    }
  });
});
