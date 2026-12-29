// Finds places for extra jumps (straight bits) and alternative paths on every Career stage and
// circuit that has none yet (or STAGES=a,b). Writes them to OUT too. Prints rows for MORE_JUMPS (stages.ts) and SIDE_ROADS (sideRoadTable.ts).
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { SIDE_ROADS } from '../../src/stage/sideRoadTable';
import { STAGES } from '../../src/stage/stages';
import { generateStage, type StageData } from '../../src/stage/stageGen';
import { RoadIndex } from '../../src/stage/roadIndex';
import { sideLine, sideRoadProblem, type SideRoadDef } from '../../src/stage/sideRoads';

const maxCurv = (d: StageData, a: number, b: number): number => {
  let m = 0;
  for (let i = 0; i < d.count; i++) if ((d.dist[i] ?? 0) >= a && (d.dist[i] ?? 0) <= b) m = Math.max(m, Math.abs(d.curvature[i] ?? 0));
  return m;
};

it('side roads', () => {
  const jumpsOut: string[] = [];
  const sidesOut: string[] = [];
  const only = process.env['STAGES']?.split(',');
  for (const q0 of STAGES.filter((q) => (only ? only.includes(q.def.id) : !SIDE_ROADS[q.def.id]))) {
    const C = !!q0.course;
    const keep = C || !!process.env['SKIPJUMPS'];
    const p = keep ? q0 : { ...q0, jumps: [] };
    let d = generateStage({ ...p });
    const gateS = d.gates.map((g) => d.dist[g] ?? 0);
    // Jumps
    const want = keep || p.def.id === 'loop-stadium' ? 0 : q0.tutorial ? 1 : Math.max(1, Math.round(d.lengthM / 1300)) - p.jumps.length;
    const spots: Array<{ s: number; c: number }> = [];
    if (!keep) {
      for (let s = 330; s < d.lengthM - 330; s += 5) {
        if (p.barriers.some((b) => s > b.from - 120 && s < b.to + 90)) continue;
        if (gateS.some((g) => g > s - 35 && g < s + 110)) continue;
        const c = maxCurv(d, s - 40, s + 130);
        if (c < 0.0022) spots.push({ s, c });
      }
    }
    spots.sort((a, b) => a.c - b.c);
    const jumps: number[] = [];
    for (const q of spots) if (jumps.length < want && [...jumps, ...p.jumps].every((j) => Math.abs(j - q.s) > 560)) jumps.push(q.s);
    if (!keep) jumpsOut.push(`  '${p.def.id}': [${jumps.sort((a, b) => a - b).join(', ')}],`);
    const allJ = [...p.jumps, ...jumps];
    d = generateStage({ ...p, jumps: allJ.sort((a, b) => a - b) });
    const idx = new RoadIndex(d);
    // Paths between two checkpoints
    const cand: Array<{ def: SideRoadDef; score: number; gap: number; len: number }> = [];
    const why: Record<string, number> = {};
    const gates = d.gates.map((g) => d.dist[g] ?? 0);
    for (let g = 0; g < gates.length; g++) {
      const lo = g === 0 ? (C ? 130 : 190) : (gates[g - 1] ?? 0) + (C ? 12 : 20);
      const hi = (gates[g] ?? 0) - 24;
      for (let from = lo; from < hi - (C ? 90 : 230); from += C ? 10 : 25) {
        for (let len = C ? 165 : 240; from + len <= hi; len += C ? 15 : 30) {
          const to = from + len;
          if (allJ.some((j) => j > from - (C ? 95 : 150) && j < to + (C ? 35 : 50))) continue;
          if (p.barriers.some((b) => b.to > from - 14 && b.from < to + 14)) continue;
          const tries: SideRoadDef[] = [{ kind: 'cut', from, to }];
          for (const bulge of C ? [22, 26, 31, 37] : [25, 29, 34, 40, 46]) tries.push({ kind: 'loop', from, to, bulge }, { kind: 'loop', from, to, bulge: -bulge });
          for (const def of tries) {
            const bad = sideRoadProblem(d, idx, def);
            if (bad) {
              why[def.kind + ' ' + bad] = (why[def.kind + ' ' + bad] ?? 0) + 1;
              continue;
            }
            const l = sideLine(d, def);
            const save = len - l.lengthM;
            const score = (C ? Math.min(0, l.minRadius - 55) * 0.4 : Math.min(0, l.minRadius - 230) * 0.9) + (def.kind === 'cut' ? 30 + Math.min(C ? 18 : 45, save) - Math.max(0, save - (C ? 20 : 45)) * (C ? 3 : 2) : len > (C ? 120 : 260) ? 26 - Math.abs(len - (C ? 220 : 500)) * 0.03 - Math.max(0, -save) * 0.5 + Math.min(12, save) : 4);
            // A jump where the path is straight enough
            let jump: number | undefined;
            let best = C ? 0.006 : 0.0028;
            for (let f = 0.4; f <= 0.62; f += 0.02) {
              let c = 0;
              for (let i = 1; i < l.count - 1; i++) {
                const s = (l.dist[i] ?? 0) - f * l.lengthM;
                if (s < -30 || s > (C ? 70 : 110)) continue;
                const h = (k: number): number => Math.atan2(-(l.tan[k * 3 + 2] ?? 0), l.tan[k * 3] ?? 1);
                const dh = h(i + 1) - h(i - 1);
                c = Math.max(c, Math.abs(Math.atan2(Math.sin(dh), Math.cos(dh))) / 3);
              }
              if (c < best) {
                best = c;
                jump = Math.round(f * 100) / 100;
              }
            }
            if (C && len < 210) jump = undefined;
            const full: SideRoadDef = jump === undefined ? def : { ...def, jump };
            cand.push({ def: full, score: score + (jump === undefined ? 0 : 12), gap: save, len });
          }
        }
      }
    }
    cand.sort((a, b) => b.score - a.score);
    const picked: typeof cand = [];
    const max = p.def.id === 'loop-stadium' ? 1 : Math.max(1, Math.round(d.lengthM / (C ? 950 : 1100)));
    for (const c of cand) {
      if (picked.length >= max || (p.tutorial && picked.length >= 1)) break;
      if (picked.some((q) => c.def.from < q.def.to + 90 && c.def.to > q.def.from - 90)) continue;
      picked.push(c);
    }
    picked.sort((a, b) => a.def.from - b.def.from);
    console.log('SIDE', p.def.id, 'len', d.lengthM.toFixed(0), 'gates', gates.map((x) => x.toFixed(0)).join(','), 'jumps', allJ.join(','), '|', picked.map((c) => `${c.def.kind} ${c.len}m saves ${c.gap.toFixed(0)}${c.def.jump ? ' jump' : ''}`).join(' / ') || JSON.stringify(why));
    if (picked.length) sidesOut.push(`  '${p.def.id}': [\n${picked.map((c) => `    { kind: '${c.def.kind}', from: ${Math.round(c.def.from)}, to: ${Math.round(c.def.to)}${c.def.bulge ? `, bulge: ${c.def.bulge}` : ''}${c.def.jump ? `, jump: ${c.def.jump}` : ''} },`).join('\n')}\n  ],`);
  }
  console.log('JUMPS>>\n' + jumpsOut.join('\n') + '\n<<');
  if (process.env['OUT']) writeFileSync(process.env['OUT'], sidesOut.join('\n') + '\n');
  console.log('SIDES>>\n' + sidesOut.join('\n') + '\n<<');
}, 600000);
