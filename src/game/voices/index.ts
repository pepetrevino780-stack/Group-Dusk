import type { RivalId } from '../grudge';
import { GRETA } from './greta';
import { JUNO } from './juno';
import { ROXY } from './roxy';
import { SILAS } from './silas';
import type { Voice } from './voice';
import { WREN } from './wren';

export const VOICES: Readonly<Record<RivalId, Voice>> = { roxy: ROXY, silas: SILAS, wren: WREN, juno: JUNO, greta: GRETA };
