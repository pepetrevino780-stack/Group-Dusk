// (`ground: 'mud'` is set by hand.)
// Where the alternative paths are, in metres along the stage. Chosen with `npm run probe -- sideroads`.
import type { SideRoadDef } from './sideRoads';

export const SIDE_ROADS: Readonly<Record<string, readonly SideRoadDef[]>> = {
  'forest-01': [
    { kind: 'cut', from: 1947, to: 2427, jump: 0.5 },
  ],
  'forest-05': [
    { kind: 'loop', from: 629, to: 1079, bulge: 25 },
    { kind: 'loop', from: 1189, to: 1639, bulge: 25 },
    { kind: 'loop', from: 2308, to: 2758, bulge: 25 },
  ],
  'forest-02': [
    { kind: 'cut', from: 622, to: 1162, jump: 0.4 },
    { kind: 'cut', from: 1324, to: 1744, jump: 0.6, ground: 'mud' },
    { kind: 'cut', from: 1927, to: 2377, jump: 0.6 },
    { kind: 'cut', from: 3635, to: 4175, jump: 0.4 },
  ],
  'forest-03': [
    { kind: 'loop', from: 190, to: 550, bulge: 25, jump: 0.4, ground: 'mud' },
    { kind: 'cut', from: 1899, to: 2469, jump: 0.4 },
    { kind: 'loop', from: 3153, to: 3693, bulge: -25 },
    { kind: 'loop', from: 3905, to: 4355, bulge: -25 },
  ],
  'forest-06': [
    { kind: 'loop', from: 190, to: 550, bulge: 25, ground: 'mud' },
    { kind: 'loop', from: 1793, to: 2333, bulge: -25 },
  ],
  'forest-04': [
    { kind: 'cut', from: 728, to: 1178, jump: 0.54 },
    { kind: 'loop', from: 1411, to: 1861, bulge: -25, ground: 'mud' },
    { kind: 'cut', from: 3285, to: 3765, jump: 0.6 },
    { kind: 'loop', from: 3943, to: 4393, bulge: -25 },
  ],
  'desert-01': [
    { kind: 'loop', from: 1300, to: 1750, bulge: 25 },
    { kind: 'loop', from: 2164, to: 2524, bulge: -25 },
  ],
  'desert-05': [
    { kind: 'loop', from: 190, to: 550, bulge: 25 },
    { kind: 'loop', from: 674, to: 1124, bulge: 25 },
    { kind: 'loop', from: 1759, to: 2209, bulge: 25 },
  ],
  'desert-02': [
    { kind: 'loop', from: 646, to: 1096, bulge: 25, jump: 0.4 },
    { kind: 'loop', from: 2478, to: 2838, bulge: 25 },
    { kind: 'loop', from: 3708, to: 4158, bulge: 25, jump: 0.6 },
  ],
  'desert-03': [
    { kind: 'cut', from: 1869, to: 2409, jump: 0.6 },
    { kind: 'cut', from: 3745, to: 4285, jump: 0.4 },
  ],
  'desert-06': [
    { kind: 'loop', from: 662, to: 1112, bulge: -25, jump: 0.6 },
    { kind: 'loop', from: 1305, to: 1665, bulge: 25 },
    { kind: 'loop', from: 1974, to: 2514, bulge: 25, jump: 0.4 },
    { kind: 'loop', from: 3234, to: 3774, bulge: -25 },
  ],
  'desert-04': [
    { kind: 'loop', from: 190, to: 550, bulge: -25 },
    { kind: 'loop', from: 1254, to: 1704, bulge: 25 },
    { kind: 'cut', from: 2514, to: 2994, jump: 0.4 },
    { kind: 'cut', from: 4366, to: 4906, jump: 0.4 },
  ],
  'snow-01': [
    { kind: 'loop', from: 643, to: 1003, bulge: -25, jump: 0.4 },
    { kind: 'loop', from: 1217, to: 1667, bulge: -34, jump: 0.6 },
    { kind: 'cut', from: 1815, to: 2355, jump: 0.6 },
  ],
  'snow-05': [
    { kind: 'loop', from: 629, to: 1079, bulge: 25 },
    { kind: 'loop', from: 1748, to: 2198, bulge: 25 },
    { kind: 'loop', from: 2308, to: 2758, bulge: 25 },
  ],
  'snow-02': [
    { kind: 'loop', from: 215, to: 575, bulge: 25 },
    { kind: 'loop', from: 3868, to: 4228, bulge: -25 },
  ],
  'snow-03': [
    { kind: 'cut', from: 736, to: 1186, jump: 0.4 },
    { kind: 'loop', from: 1351, to: 1891, bulge: -25, jump: 0.52 },
    { kind: 'cut', from: 2607, to: 3147, jump: 0.4 },
    { kind: 'loop', from: 3297, to: 3747, bulge: 25 },
  ],
  'snow-06': [
    { kind: 'loop', from: 190, to: 550, bulge: 25 },
    { kind: 'loop', from: 1221, to: 1761, bulge: -25 },
    { kind: 'loop', from: 2523, to: 2973, bulge: -25 },
  ],
  'snow-04': [
    { kind: 'loop', from: 784, to: 1234, bulge: -25 },
    { kind: 'loop', from: 1964, to: 2504, bulge: 25 },
    { kind: 'cut', from: 2604, to: 3174, jump: 0.4 },
    { kind: 'cut', from: 3909, to: 4449, jump: 0.4 },
  ],
  'loop-quarry': [
    { kind: 'loop', from: 719, to: 1259, bulge: 25 },
    { kind: 'loop', from: 2118, to: 2568, bulge: 25 },
  ],
  'loop-mesa': [
    { kind: 'loop', from: 1698, to: 2148, bulge: 29 },
    { kind: 'loop', from: 2308, to: 2758, bulge: 29 },
  ],
  'loop-lake': [
    { kind: 'loop', from: 669, to: 1209, bulge: 29 },
    { kind: 'loop', from: 1918, to: 2458, bulge: 29 },
  ],
  'loop-stadium': [
    { kind: 'loop', from: 719, to: 1169, bulge: 25 },
  ],
};
