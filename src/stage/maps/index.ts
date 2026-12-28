// The maps of all lands, in Career order. Pure data: a stage is only built when it is driven.
import type { Biome } from '../../types';
import { CITY } from './city';
import { COAST } from './coast';
import { DESERT } from './desert';
import { FOREST } from './forest';
import { SAVANNA } from './savanna';
import { SNOW } from './snow';
import { TUNNEL } from './tunnel';
import { VOLCANO } from './volcano';
import type { LandMaps, MapDef } from './types';

export type { LandMaps, MapDef } from './types';

export const LANDS: readonly LandMaps[] = [FOREST, DESERT, SNOW, CITY, TUNNEL, COAST, VOLCANO, SAVANNA];

const BY_ID = new Map<string, MapDef & { biome: Biome }>();
for (const l of LANDS) for (const m of l.maps) BY_ID.set(m.id, { ...m, biome: l.biome });

export const ALL_MAPS: ReadonlyArray<MapDef & { biome: Biome }> = [...BY_ID.values()];
export const findMap = (id: string): (MapDef & { biome: Biome }) | undefined => BY_ID.get(id);
