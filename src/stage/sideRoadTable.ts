// (`ground: 'mud'` is set by hand.)
// Where the alternative paths are, in metres along the stage. Chosen with `npm run probe -- sideroads`.
import type { SideRoadDef } from './sideRoads';

export const SIDE_ROADS: Readonly<Record<string, readonly SideRoadDef[]>> = {
  'forest-01': [
    { kind: 'loop', from: 296, to: 481, bulge: 25 },
  ],
  'forest-05': [
    { kind: 'cut', from: 388, to: 573, jump: 0.56 },
    { kind: 'cut', from: 668, to: 958, jump: 0.4 },
  ],
  'forest-02': [
    { kind: 'cut', from: 316, to: 531, jump: 0.4 },
    { kind: 'loop', from: 920, to: 1180, bulge: 18, jump: 0.42, ground: 'mud' },
    { kind: 'cut', from: 1526, to: 1786, jump: 0.4 },
  ],
  'forest-03': [
    { kind: 'loop', from: 395, to: 565, bulge: -18, ground: 'mud' },
    { kind: 'cut', from: 610, to: 855, jump: 0.5 },
    { kind: 'cut', from: 919, to: 1134, jump: 0.4 },
    { kind: 'loop', from: 1563, to: 1763, bulge: 25 },
  ],
  'forest-06': [
    { kind: 'cut', from: 359, to: 589, jump: 0.52 },
    { kind: 'cut', from: 646, to: 891, jump: 0.4 },
    { kind: 'loop', from: 1265, to: 1450, bulge: 18, ground: 'mud' },
  ],
  'forest-04': [
    { kind: 'loop', from: 85, to: 255, bulge: 18 },
    { kind: 'cut', from: 318, to: 563, jump: 0.4 },
    { kind: 'loop', from: 1244, to: 1474, bulge: 18, jump: 0.4, ground: 'mud' },
    { kind: 'loop', from: 2147, to: 2347, bulge: 18 },
  ],
  'desert-01': [
    { kind: 'loop', from: 85, to: 255, bulge: 18 },
    { kind: 'loop', from: 302, to: 502, bulge: -18 },
    { kind: 'loop', from: 1183, to: 1428, bulge: 21, jump: 0.44 },
  ],
  'desert-05': [
    { kind: 'loop', from: 287, to: 472, bulge: -21 },
    { kind: 'cut', from: 869, to: 1039, jump: 0.6 },
  ],
  'desert-02': [
    { kind: 'cut', from: 636, to: 881, jump: 0.58 },
    { kind: 'loop', from: 1044, to: 1229, bulge: 18 },
    { kind: 'loop', from: 1572, to: 1802, bulge: 18, jump: 0.46 },
  ],
  'desert-03': [
    { kind: 'loop', from: 302, to: 472, bulge: 18 },
    { kind: 'cut', from: 893, to: 1078, jump: 0.58 },
    { kind: 'loop', from: 1171, to: 1371, bulge: 21 },
    { kind: 'cut', from: 2051, to: 2296, jump: 0.4 },
  ],
  'desert-06': [
    { kind: 'loop', from: 1235, to: 1420, bulge: -18 },
    { kind: 'cut', from: 1466, to: 1711, jump: 0.6 },
    { kind: 'loop', from: 1757, to: 1987, bulge: -18 },
    { kind: 'cut', from: 2046, to: 2291 },
  ],
  'desert-04': [
    { kind: 'cut', from: 300, to: 545, jump: 0.4 },
    { kind: 'loop', from: 587, to: 832, bulge: -25 },
    { kind: 'loop', from: 935, to: 1120, bulge: 18 },
    { kind: 'loop', from: 2610, to: 2810, bulge: -18 },
  ],
  'snow-01': [
    { kind: 'loop', from: 664, to: 849, bulge: -18 },
    { kind: 'loop', from: 892, to: 1092, bulge: 18 },
    { kind: 'loop', from: 1241, to: 1426, bulge: 18 },
  ],
  'snow-05': [
    { kind: 'cut', from: 133, to: 258 },
    { kind: 'cut', from: 964, to: 1119 },
  ],
  'snow-02': [
    { kind: 'loop', from: 97, to: 267, bulge: -18 },
    { kind: 'loop', from: 1463, to: 1633, bulge: 18 },
    { kind: 'loop', from: 1736, to: 1936, bulge: -21 },
  ],
  'snow-03': [
    { kind: 'cut', from: 320, to: 595, jump: 0.44 },
    { kind: 'cut', from: 639, to: 839, jump: 0.4 },
    { kind: 'loop', from: 1550, to: 1825, bulge: -18, jump: 0.4 },
  ],
  'snow-06': [
    { kind: 'loop', from: 449, to: 634, bulge: 18 },
    { kind: 'loop', from: 1068, to: 1253, bulge: 18 },
    { kind: 'loop', from: 1431, to: 1616, bulge: -18 },
  ],
  'snow-04': [
    { kind: 'loop', from: 320, to: 535, bulge: 25 },
    { kind: 'loop', from: 932, to: 1207, bulge: -18, jump: 0.58 },
    { kind: 'loop', from: 1250, to: 1510, bulge: -18, jump: 0.46 },
    { kind: 'cut', from: 2156, to: 2431, jump: 0.4 },
  ],
  'loop-quarry': [
    { kind: 'loop', from: 310, to: 570, bulge: -25 },
    { kind: 'loop', from: 961, to: 1161, bulge: -21 },
  ],
  'loop-mesa': [
    { kind: 'loop', from: 323, to: 508, bulge: -21 },
    { kind: 'loop', from: 1014, to: 1199, bulge: -21 },
  ],
  'loop-lake': [
    { kind: 'loop', from: 294, to: 539, bulge: -25 },
    { kind: 'loop', from: 857, to: 1057, bulge: -21 },
  ],
  'loop-stadium': [
    { kind: 'loop', from: 539, to: 724, bulge: -21 },
  ],
};
