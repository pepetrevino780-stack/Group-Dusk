import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { FIRST_NINE, OLD_GROUNDS, drivePrint, shapePrint } from '../helpers/oldCars';
it('oldcars', async () => {
  const out: Record<string, unknown> = {};
  for (const id of FIRST_NINE) {
    const d: Record<string, string> = {};
    for (const g of OLD_GROUNDS) for (const easy of [true, false]) d[`${g}${easy ? '' : ' sport'}`] = await drivePrint(id, g, easy);
    out[id] = { drive: d, shape: shapePrint(id) };
  }
  writeFileSync(process.env['OUT'] ?? '/tmp/oldcars.json', JSON.stringify(out, null, 1));
}, 600_000);
