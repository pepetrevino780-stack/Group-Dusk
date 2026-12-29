// The rivals' voices: enough lines for every moment, in their own words, and no repeats while there is something new.
import { describe, expect, it } from 'vitest';
import { defaultSave, parseSave, serializeSave } from '../src/core/save';
import { MEMORIES, RIVALS, RIVAL_IDS, newGrudge, newGrudges, type GrudgeState, type RivalId } from '../src/game/grudge';
import { ROAD_MAX, SAID_MAX, Talk, cleanSaid, newSaid, readS, skyFor, type RoadEvent, type Scene } from '../src/game/talk';
import { VOICES } from '../src/game/voices';
import { EXCHANGES, FILLER_LINES } from '../src/game/voices/extras';
import type { Lines, Voice } from '../src/game/voices/voice';
import { BIOMES } from '../src/stage/stages';

const seeded = (s: number): (() => number) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const scene = (o: Partial<Scene> = {}): Scene => ({ key: '1|forest-05|', biome: 'forest', sky: null, stageId: 'forest-05', carId: 'comet', car: 'Comet', name: 'Pepe', duel: false, here: ['roxy', 'silas', 'wren'], ...o });
const ROAD: readonly RoadEvent[] = ['hit', 'took', 'passed', 'overtaken', 'chase', 'end', 'style', 'crash', 'banter'];
/** Every pool of a voice with its name. */
function pools(v: Voice): Array<[string, Lines]> {
  const out: Array<[string, Lines]> = [];
  for (const [k, x] of Object.entries(v)) {
    if (k === 'bio') continue;
    if (Array.isArray(x)) out.push([k, x as Lines]);
    else for (const [q, l] of Object.entries(x as Record<string, Lines>)) out.push([`${k}.${q}`, l]);
  }
  return out;
}

describe('voices', () => {
  it('have a lot to say, each line once and only theirs', () => {
    const everybody = new Set<string>();
    let total = 0;
    for (const id of RIVAL_IDS) {
      const lines = pools(VOICES[id]).flatMap(([, l]) => l);
      expect(new Set(lines).size, id).toBe(lines.length);
      expect(lines.length, id).toBeGreaterThan(200);
      for (const t of lines) everybody.add(t);
      total += lines.length;
    }
    expect(everybody.size).toBe(total);
    expect(total).toBeGreaterThan(1000);
  });
  it('know every land, every memory, every other rival and every step of the podium', () => {
    for (const id of RIVAL_IDS) {
      const v = VOICES[id];
      for (const b of BIOMES) expect(v.land[b].length, `${id} ${b}`).toBeGreaterThanOrEqual(3);
      for (const m of MEMORIES) {
        expect(v.before[m].length, `${id} before ${m}`).toBeGreaterThanOrEqual(3);
        expect(v.after[m].length, `${id} after ${m}`).toBeGreaterThanOrEqual(2);
      }
      expect(Object.keys(v.about).sort()).toEqual(RIVAL_IDS.filter((o) => o !== id).sort());
      for (const p of [1, 2, 3] as const) expect(v.podium[p].length).toBeGreaterThanOrEqual(5);
      for (const w of ROAD) if (w !== 'banter') expect(v[w].length, `${id} ${w}`).toBeGreaterThanOrEqual(4);
      for (const s of ['rain', 'storm', 'fog', 'snow', 'sand', 'night', 'ash'] as const) expect(v.sky[s]?.length ?? 0, `${id} ${s}`).toBeGreaterThan(0);
      for (const t of Object.values(v.bio)) expect(t.length).toBeGreaterThan(10);
    }
  });
  it('are short enough to read, plain, and only use words the game can fill in', () => {
    const all: Array<[string, string]> = [];
    for (const id of RIVAL_IDS) for (const [k, l] of pools(VOICES[id])) for (const t of l) all.push([`${id} ${k}`, t]);
    for (const x of EXCHANGES) all.push([`${x.a} grid`, x.says], [`${x.b} grid`, x.answers]);
    for (const f of FILLER_LINES) for (const p of [1, 2, 3] as const) for (const t of f[p]) all.push(['filler podium', t]);
    for (const [k, t] of all) {
      expect(t.length, `${k}: ${t}`).toBeLessThanOrEqual(/ (hit|took|passed|overtaken|chase|end|style|crash|grid)$/.test(k) ? 46 : 76);
      expect(t, k).toMatch(/^[A-Z0-9{].*[.!?]$/);
      expect(t, k).not.toMatch(/['’]| {2}/);
      for (const w of t.match(/\{\w+\}/g) ?? []) {
        expect(['{name}', '{car}', '{n}', '{gap}'], t).toContain(w);
        if (w === '{n}') expect(k).toMatch(/streak/);
        if (w === '{gap}') expect(k).toMatch(/chase|style/);
      }
    }
  });
  it('talk to each other in every pair', () => {
    for (const a of RIVAL_IDS) for (const b of RIVAL_IDS) if (a < b) expect(EXCHANGES.filter((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a)).length, `${a} ${b}`).toBeGreaterThanOrEqual(3);
  });
});

describe('who says what', () => {
  it('never leaves a gap in a line, with or without a name', () => {
    for (const name of ['', 'Pepe']) for (const id of RIVAL_IDS) for (const biome of BIOMES) for (const last of MEMORIES) {
      const t = new Talk(() => said, seeded(7));
      const said = newSaid();
      const s: GrudgeState = { ...newGrudge(), met: true, last, beat: 3, lost: 4, heat: 2, duel: true };
      const c = scene({ name, biome, sky: 'rain', stageId: RIVALS[id].home, carId: RIVALS[id].carId, difficulty: 'hard', here: RIVAL_IDS });
      const lines = [t.before(id, 'card', s, c), t.before(id, 'load', s, c), t.after(id, s, c), ...ROAD.map((w) => t.road(id, w, c, 1.26)), t.podium(id, 1, 2, name), t.podium(id, 3, 1, name)];
      for (const l of lines) {
        expect(l.length).toBeGreaterThan(3);
        expect(l).not.toMatch(/[{}]|undefined|NaN/);
        if (!name) expect(l).not.toContain('Pepe');
      }
    }
  });
  it('says the same thing while the same page is open, and something else on the next one', () => {
    const said = newSaid();
    const t = new Talk(() => said, seeded(3));
    const s = { ...newGrudge(), met: true, last: 'beat' as const, beat: 1 };
    const a = t.before('roxy', 'card', s, scene());
    expect(t.before('roxy', 'card', s, scene())).toBe(a);
    expect(t.before('roxy', 'load', s, scene())).not.toBe(a);
    expect(t.before('roxy', 'card', s, scene({ key: '2|forest-06|' }))).not.toBe(a);
  });
  it('does not repeat a line in fifty races against the same rival', () => {
    const said = newSaid();
    const t = new Talk(() => said, seeded(11));
    const mem = MEMORIES.filter((m) => m !== 'none');
    for (const id of RIVAL_IDS) {
      const heard: string[] = [];
      let again = 0;
      for (let n = 0; n < 50; n++) {
        const s: GrudgeState = { ...newGrudge(), met: true, last: mem[(n * 5) % mem.length] ?? 'beat', beat: n % 4, lost: n % 3, heat: (n % 9) - 3 };
        const c = scene({ key: `${n}`, biome: BIOMES[n % BIOMES.length] ?? 'forest', here: RIVAL_IDS });
        for (const line of [t.before(id, 'card', s, c), t.before(id, 'load', s, c)]) {
          if (heard.slice(-60).includes(line)) again++;
          heard.push(line);
        }
      }
      expect(again, id).toBe(0);
      expect(new Set(heard).size, id).toBeGreaterThan(75);
    }
  });
  it('goes through all shouts of a kind before one comes back', () => {
    for (const id of RIVAL_IDS) for (const what of ['hit', 'passed', 'overtaken', 'crash', 'end'] as const) {
      const said = newSaid();
      const t = new Talk(() => said, seeded(5));
      const n = VOICES[id][what].length;
      const l = Array.from({ length: n * 3 }, () => t.road(id, what, scene()));
      expect(new Set(l.slice(0, n)).size, `${id} ${what}`).toBe(n);
      for (let i = 1; i < l.length; i++) expect(l[i]).not.toBe(l[i - 1]);
    }
  });
  it('lets newcomers say hello, others talk to each other, and everybody get a turn', () => {
    const said = newSaid();
    const t = new Talk(() => said, seeded(21));
    const g = newGrudges();
    g.silas.met = true;
    expect(t.speaker(['silas', 'wren'], g)).toBe('wren');
    expect(t.grid(['silas', 'wren'], g, scene())[0]?.id).toBe('wren');
    expect(t.grid([], g, scene())).toEqual([]);
    for (const id of RIVAL_IDS) g[id].met = true;
    g.silas.heat = 3;
    const count: Partial<Record<RivalId, number>> = {};
    let pairs = 0;
    for (let i = 0; i < 300; i++) {
      const id = t.speaker(RIVAL_IDS, g);
      if (id) count[id] = (count[id] ?? 0) + 1;
      if (i < 40) {
        const l = t.grid(['roxy', 'greta', 'juno'], g, scene());
        for (const x of l) expect(x.text.length).toBeGreaterThan(2);
        for (const x of l) expect(x.text.length).toBeLessThanOrEqual(ROAD_MAX);
        if (l.length === 2) pairs++;
      }
    }
    for (const id of RIVAL_IDS) expect(count[id] ?? 0, id).toBeGreaterThan(10);
    expect(count.silas).toBeGreaterThan(count.roxy ?? 0);
    expect(pairs).toBeGreaterThan(4);
  });
  it('gives the drivers without a story a word on the podium', () => {
    const t = new Talk(newSaid, seeded(2));
    for (const n of ['Tove Lund', 'Gus Marlow', 'Yuna Sato', 'Milo Crane']) for (const p of [1, 2, 3] as const) expect(t.filler(n, p)).toMatch(/[.!?]$/);
  });
  it('knows what the sky does and how long a line takes to read', () => {
    expect(skyFor('blizzard', false)).toBe('snow');
    expect(skyFor('aurora', false)).toBe('night');
    expect(skyFor('clear', true)).toBe('night');
    expect(skyFor('clear', false)).toBeNull();
    expect(readS('Hi!')).toBe(2);
    expect(readS('x'.repeat(62))).toBeGreaterThan(4);
  });
});

describe('the save', () => {
  it('keeps what was said, a limited number of it, and survives rubbish', () => {
    const s = defaultSave();
    const t = new Talk(() => s.said, seeded(4));
    for (let i = 0; i < 400; i++) t.road('juno', ROAD[i % ROAD.length] ?? 'hit', scene());
    expect(s.said.juno).toHaveLength(SAID_MAX);
    expect(parseSave(serializeSave(s)).said).toEqual(s.said);
    for (const x of [null, 4, 'x', [], { roxy: 'no', silas: [1.5, -2, 9e9, 'a', 7] }]) expect(cleanSaid(x).roxy).toEqual([]);
    expect(cleanSaid({ silas: [1.5, -2, 9e9, 'a', 7] }).silas).toEqual([7]);
    expect(serializeSave(s).length - serializeSave(defaultSave()).length).toBeLessThan(1000);
  });
});
