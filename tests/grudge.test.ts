import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { cleanKit } from '../src/car/kit';
import { parseSave } from '../src/core/save';
import { MEMORIES, RIVALS, RIVAL_IDS, afterDuel, afterRace, attitude, beatsToDuel, lineAfter, lineBefore, lineRoad, lineUp, loudest, moodOf, newGrudge, newGrudges, type Encounter, type RivalId } from '../src/game/grudge';
import { portrait } from '../src/people/portraits';
import { DRIVERS, addGrudges, buildField } from '../src/game/field';
import { shopItem } from '../src/game/shop';
import { findStage } from '../src/stage/stages';

const G = CONFIG.grudge;
const e = (o: Partial<Encounter> = {}): Encounter => ({ id: 'roxy', gave: 0, took: 0, stole: false, beat: false, ...o });
const calm: Record<RivalId, number> = { roxy: 0, silas: 0, wren: 0, juno: 0, greta: 0 };

describe('rivals who remember', () => {
  it('get angry when hit or robbed, cool down after clean races', () => {
    let s = afterRace(newGrudge(), e({ gave: 5 }));
    expect(s.heat).toBe(2); // two knocks count at most
    expect(s.last).toBe('hit');
    s = afterRace(s, e({ stole: true, beat: true }));
    expect(moodOf(s.heat)).toBe('revenge');
    expect(s.last).toBe('stole');
    for (let k = 0; k < 9; k++) s = afterRace(s, e());
    expect(s.heat).toBe(G.heatMin);
    expect(moodOf(s.heat)).toBe('respect');
  });

  it('want a duel after enough defeats; winning it settles things', () => {
    let s = newGrudge();
    for (let k = 0; k < G.duelBeats; k++) {
      expect(s.duel).toBe(false);
      expect(beatsToDuel(s)).toBe(G.duelBeats - k);
      s = afterRace(s, e({ beat: true }));
    }
    expect(s.duel).toBe(true);
    expect(beatsToDuel(s)).toBe(0);
    expect(afterDuel(s, false).duel).toBe(true);
    s = afterDuel(s, true);
    expect(s).toMatchObject({ duel: false, beat: 0, duelsWon: 1, last: 'duelWon' });
  });

  it('show it on the road, each in their own way', () => {
    expect(attitude(RIVALS.roxy, 3)).toMatchObject({ hunts: true, leans: true });
    expect(attitude(RIVALS.silas, 3)).toMatchObject({ hunts: true, leans: false }); // he only gets faster
    expect(attitude(RIVALS.roxy, 0).hunts).toBe(false);
    expect(attitude(RIVALS.silas, -3).polite).toBe(true);
    expect(attitude(RIVALS.silas, 3).pace).toBeGreaterThan(attitude(RIVALS.greta, 3).pace);
    expect(new Set(RIVAL_IDS.map((id) => RIVALS[id].style)).size).toBe(RIVAL_IDS.length);
  });

  it('turn up one after another, and everybody gets a turn', () => {
    const g = newGrudges();
    expect(lineUp(g, 0, 3)).toEqual([]);
    expect(new Set(lineUp(g, 1, 3))).toEqual(new Set(['roxy', 'silas']));
    for (const id of RIVAL_IDS) expect(lineUp({ ...g, roxy: { ...g.roxy, met: true }, silas: { ...g.silas, met: true } }, RIVALS[id].joins, 3), id).toContain(id);
    for (const id of RIVAL_IDS) g[id].met = true;
    g.roxy.heat = 5; // the angriest does not push the others out for good
    for (const slots of [2, 3]) {
      const seen: Record<string, number> = {};
      for (let r = 20; r < 40; r++) {
        const l = lineUp(g, r, slots);
        expect(l).toHaveLength(slots);
        for (const id of l) seen[id] = (seen[id] ?? 0) + 1;
      }
      for (const id of RIVAL_IDS) expect(seen[id] ?? 0, `${id} of 20, ${slots} at a time`).toBeGreaterThanOrEqual(3);
      expect(seen['roxy']).toBeGreaterThan(seen['juno'] ?? 0);
    }
  });

  it('stand on every Career grid; the one out for revenge starts beside you', () => {
    const o = { key: 'forest-02', pace: [0.8, 0.9] as const, reference: 'comet' as const, tyre: 'gravel' as const };
    const f = buildField({ ...o, count: 5 });
    const ids = (l: ReturnType<typeof addGrudges>): Array<string | undefined> => l.map((x) => x.grudge?.id);
    const a = addGrudges(f, ['silas', 'roxy'], calm, o);
    expect(ids(a)).toEqual(['silas', undefined, 'roxy', undefined, undefined]);
    expect(ids(addGrudges(f, ['silas', 'roxy'], { ...calm, roxy: 4 }, o))[4]).toBe('roxy'); // last entry = beside the player
    expect(ids(addGrudges(f, ['greta', 'juno', 'wren'], calm, o))[4]).toBe('greta');
    expect(ids(addGrudges(f, ['greta', 'juno', 'wren'], { ...calm, juno: 3 }, o)).slice(3)).toEqual(['greta', 'juno']);
    expect(addGrudges(f.slice(0, 3), ['wren', 'juno'], calm, o)).toHaveLength(3);
    expect(addGrudges(f, [], calm, o)).toEqual(f);
    expect(new Set(a.map((x) => x.rival.name)).size).toBe(5);
    expect(a.find((x) => x.grudge?.id === 'roxy')?.explore).toBe(0);
    expect(addGrudges(f, ['wren'], calm, o).find((x) => x.grudge)?.explore).toBeGreaterThan(0.5);
  });

  it('always have something to say, a face, a car, a home stage and a prize', () => {
    const faces = new Set<string>();
    for (const id of RIVAL_IDS) {
      const r = RIVALS[id];
      for (const last of MEMORIES) {
        const s = { ...newGrudge(), met: true, last };
        for (let n = 0; n < 3; n++) {
          expect(lineBefore(id, s, n).length).toBeGreaterThan(3);
          expect(lineAfter(id, s, n).length).toBeGreaterThan(3);
        }
      }
      for (const what of ['hit', 'took', 'passed'] as const) expect(lineRoad(id, what, 1).length).toBeGreaterThan(3);
      faces.add(portrait(id, 'angry'));
      faces.add(portrait(id, 'respect'));
      expect(findStage(r.home)).toBeDefined();
      expect(shopItem(r.prize)?.earnedBy).toBeTruthy();
      expect(shopItem(r.look.rim)).toBeDefined();
      expect(cleanKit(r.look.kit)).toEqual(r.look.kit); // every part exists
      expect(DRIVERS).not.toContain(r.name);
    }
    expect(faces.size).toBe(RIVAL_IDS.length * 2);
    expect(new Set(RIVAL_IDS.map((id) => RIVALS[id].carId)).size).toBe(RIVAL_IDS.length);
  });

  it('take turns speaking: newcomers first, then the strongest feelings', () => {
    const g = newGrudges();
    g.silas.met = true;
    expect(loudest(g, ['silas', 'wren'])).toBe('wren');
    for (const id of RIVAL_IDS) g[id].met = true;
    g.silas.heat = 3;
    expect(loudest(g)).toBe('silas');
    expect(loudest(g, [])).toBeNull();
  });

  it('are kept in the save; saves with only the first two get the rest', () => {
    const s = parseSave(JSON.stringify({ v: 2, grudges: { roxy: { heat: 99, beat: 2, last: 'nonsense', met: true }, silas: { heat: -1, met: true } } }));
    expect(s.grudges.roxy).toMatchObject({ heat: G.heatMax, beat: 2, last: 'none', met: true, duel: false });
    expect(s.grudges.silas.heat).toBe(-1);
    for (const id of ['wren', 'juno', 'greta'] as const) expect(s.grudges[id]).toEqual(newGrudge());
  });
});
