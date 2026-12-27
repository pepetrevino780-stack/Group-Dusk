// (`ground: 'mud'` is set by hand.)
// Where the alternative paths are, in metres along the stage. Chosen with `npm run probe -- sideroads`.
import type { SideRoadDef } from './sideRoads';

export const SIDE_ROADS: Readonly<Record<string, readonly SideRoadDef[]>> = {
  'forest-01': [
    { kind: 'cut', from: 1947, to: 2427, jump: 0.48 },
  ],
  'forest-05': [
    { kind: 'cut', from: 381, to: 546 },
  ],
  'forest-02': [
    { kind: 'cut', from: 393, to: 708, jump: 0.55 },
    { kind: 'cut', from: 2301, to: 2571, jump: 0.68, ground: 'mud' },
  ],
  'forest-03': [
    { kind: 'cut', from: 1254, to: 1539 },
    { kind: 'cut', from: 2053, to: 2233, ground: 'mud' },
  ],
  'forest-06': [
    { kind: 'cut', from: 140, to: 320 },
    { kind: 'cut', from: 1437, to: 1647, jump: 0.58, ground: 'mud' },
  ],
  'forest-04': [
    { kind: 'cut', from: 390, to: 705, jump: 0.4 },
    { kind: 'cut', from: 1986, to: 2241, jump: 0.48, ground: 'mud' },
  ],
  'desert-01': [
    { kind: 'loop', from: 1300, to: 1750, bulge: 25 },
    { kind: 'loop', from: 2164, to: 2524, bulge: -25 },
  ],
  'desert-05': [
    { kind: 'loop', from: 486, to: 801, bulge: -26, jump: 0.4 },
    { kind: 'cut', from: 1011, to: 1191 },
  ],
  'desert-02': [
    { kind: 'cut', from: 420, to: 615 },
    { kind: 'cut', from: 1010, to: 1175 },
  ],
  'desert-03': [
    { kind: 'loop', from: 1330, to: 1510, bulge: -26 },
    { kind: 'cut', from: 1754, to: 1994, jump: 0.24 },
  ],
  'desert-06': [
    { kind: 'loop', from: 411, to: 681, bulge: -26, jump: 0.42 },
    { kind: 'cut', from: 1212, to: 1467, jump: 0.6 },
  ],
  'desert-04': [
    { kind: 'cut', from: 790, to: 1075, jump: 0.58 },
    { kind: 'cut', from: 1569, to: 1809, jump: 0.6 },
    { kind: 'cut', from: 2826, to: 3051, jump: 0.6 },
    { kind: 'loop', from: 3226, to: 3451, bulge: 26 },
  ],
  'snow-01': [
    { kind: 'cut', from: 399, to: 714, jump: 0.4 },
    { kind: 'cut', from: 806, to: 1106, jump: 0.4 },
    { kind: 'cut', from: 1968, to: 2298, jump: 0.66 },
  ],
  'snow-05': [
    { kind: 'loop', from: 1000, to: 1165, bulge: 26 },
  ],
  'snow-02': [
    { kind: 'loop', from: 220, to: 385, bulge: 26 },
    { kind: 'cut', from: 1455, to: 1680 },
  ],
  'snow-03': [
    { kind: 'cut', from: 140, to: 350, jump: 0.4 },
    { kind: 'cut', from: 1336, to: 1651, jump: 0.6 },
  ],
  'snow-06': [
    { kind: 'cut', from: 433, to: 643, jump: 0.6 },
    { kind: 'cut', from: 1248, to: 1518, jump: 0.58 },
  ],
  'snow-04': [
    { kind: 'cut', from: 170, to: 335 },
    { kind: 'cut', from: 1902, to: 2127 },
  ],
  'loop-quarry': [
    { kind: 'cut', from: 891, to: 1266, jump: 0.62 },
  ],
  'loop-mesa': [
    { kind: 'loop', from: 1698, to: 2148, bulge: 29 },
    { kind: 'loop', from: 2308, to: 2758, bulge: 29 },
  ],
  'loop-lake': [
    { kind: 'cut', from: 429, to: 759, jump: 0.58 },
    { kind: 'cut', from: 905, to: 1115, jump: 0.6 },
  ],
};
