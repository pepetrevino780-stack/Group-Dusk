// The drivetrains side by side: every car through the same launch, bend entry, bend exit and slide on the same
// ground. npm run probe -- drives   [CARS=sturm,titan GROUNDS=tarmac,sand]
import { it } from 'vitest';
import { drivetrainTable } from '../helpers/driveCompare';
import type { CarId, Ground } from '../../src/types';

const cars = (process.env['CARS']?.split(',') ?? ['sturm', 'tempest', 'spectra', 'titan', 'blitz', 'kaze', 'ferro', 'zero', 'mule']) as CarId[];
const grounds = (process.env['GROUNDS']?.split(',') ?? ['tarmac', 'gravel', 'sand', 'mud', 'snow']) as Ground[];

it('drives', async () => {
  for (const g of grounds) {
    const out: string[] = [];
    for (const c of cars) {
      const t = await drivetrainTable(c, g);
      out.push(`${c.padEnd(8)} ${Object.entries(t).map(([k, v]) => `${k} ${v.toFixed(k.endsWith('S') ? 2 : 1).padStart(5)}`).join('  ')}`);
    }
    console.log(`${g}\n${out.join('\n')}`);
  }
}, 600_000);
