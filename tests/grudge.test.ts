import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { parseSave } from '../src/core/save';
import { MEMORIES, RIVALS, RIVAL_IDS, afterDuel, afterRace, attitude, lineAfter, lineBefore, loudest, moodOf, newGrudge, newGrudges, portrait, type Encounter } from '../src/game/grudge';
import { addGrudges, buildField } from '../src/game/field';
import { shopItem } from '../src/game/shop';
import { findStage } from '../src/stage/stages';

const G = CONFIG.grudge;
const e = (o: Partial<Encounter> = {}): Encounter => ({ id: 'roxy', gave: 0, took: 0, stole: false, beat: false, ...o });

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
      s = afterRace(s, e({ beat: true }));
    }
    expect(s.duel).toBe(true);
    expect(afterDuel(s, false).duel).toBe(true);
    s = afterDuel(s, true);
    expect(s).toMatchObject({ duel: false, beat: 0, duelsWon: 1, last: 'duelWon' });
  });

  it('show it on the road', () => {
    expect(attitude(RIVALS.roxy, 3).hunts).toBe(true);
    expect(attitude(RIVALS.roxy, 0).hunts).toBe(false);
    expect(attitude(RIVALS.silas, -3).polite).toBe(true);
    expect(attitude(RIVALS.silas, 3).pace).toBeGreaterThan(0);
  });

  it('stand on every Career grid; the one out for revenge starts beside you', () => {
    const o = { key: 'forest-02', pace: [0.8, 0.9] as const, reference: 'comet' as const, tyre: 'gravel' as const };
    const f = buildField({ ...o, count: 5 });
    const calm = addGrudges(f, { roxy: 0, silas: 0 }, o);
    expect(calm).toHaveLength(5);
    expect(calm[0]?.grudge?.id).toBe('silas');
    expect(calm[2]?.grudge?.id).toBe('roxy');
    const angry = addGrudges(f, { roxy: 4, silas: 0 }, o);
    expect(angry[4]?.grudge?.id).toBe('roxy'); // last entry = the slot beside the player
    expect(addGrudges(f.slice(0, 3), { roxy: 0, silas: 0 }, o)).toHaveLength(3);
    expect(new Set(calm.map((x) => x.rival.name)).size).toBe(5);
  });

  it('always have something to say, a face, a home stage and a prize', () => {
    for (const id of RIVAL_IDS) {
      for (const last of MEMORIES) {
        const s = { ...newGrudge(), met: true, last };
        for (let n = 0; n < 3; n++) {
          expect(lineBefore(id, s, n).length).toBeGreaterThan(3);
          expect(lineAfter(id, s, n).length).toBeGreaterThan(3);
        }
      }
      expect(portrait(id, 'angry')).not.toBe(portrait(id, 'respect'));
      expect(findStage(RIVALS[id].home)).toBeDefined();
      expect(shopItem(RIVALS[id].prize)?.earnedBy).toBeTruthy();
    }
    const g = newGrudges();
    g.silas.heat = 3;
    expect(loudest(g)).toBe('silas');
  });

  it('are kept in the save, and rubbish is cleaned up', () => {
    const s = parseSave(JSON.stringify({ v: 2, grudges: { roxy: { heat: 99, beat: 2, last: 'nonsense', met: true } } }));
    expect(s.grudges.roxy).toMatchObject({ heat: G.heatMax, beat: 2, last: 'none', met: true, duel: false });
    expect(s.grudges.silas).toEqual(newGrudge());
  });
});
