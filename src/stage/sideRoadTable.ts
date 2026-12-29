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
  'forest-07': [
    { kind: 'loop', from: 309, to: 489, bulge: 26 },
    { kind: 'cut', from: 1298, to: 1508, jump: 0.46 },
    { kind: 'loop', from: 2070, to: 2250, bulge: 26 },
  ],
  'forest-08': [
    { kind: 'loop', from: 776, to: 956, bulge: 26 },
    { kind: 'loop', from: 1561, to: 1756, bulge: -26 },
  ],
  'forest-09': [
    { kind: 'cut', from: 1159, to: 1324 },
    { kind: 'loop', from: 1959, to: 2184, bulge: -26 },
  ],
  'desert-07': [
    { kind: 'cut', from: 1106, to: 1316, jump: 0.58 },
    { kind: 'loop', from: 1938, to: 2163, bulge: 31 },
  ],
  'desert-08': [
    { kind: 'cut', from: 1106, to: 1271 },
    { kind: 'cut', from: 1598, to: 1793 },
  ],
  'desert-09': [
    { kind: 'cut', from: 1134, to: 1374, jump: 0.52 },
    { kind: 'cut', from: 1988, to: 2198, jump: 0.4 },
  ],
  'snow-07': [
    { kind: 'cut', from: 827, to: 1007 },
  ],
  'snow-08': [
    { kind: 'loop', from: 278, to: 503, bulge: 26 },
    { kind: 'loop', from: 1077, to: 1302, bulge: 26 },
    { kind: 'cut', from: 2144, to: 2369 },
  ],
  'snow-09': [
    { kind: 'loop', from: 1821, to: 2031, bulge: 26 },
  ],
  'city-01': [
    { kind: 'cut', from: 563, to: 803, jump: 0.4 },
    { kind: 'loop', from: 1695, to: 1905, bulge: 26 },
  ],
  'city-02': [
    { kind: 'cut', from: 845, to: 1055, jump: 0.6 },
  ],
  'city-03': [
    { kind: 'loop', from: 1614, to: 1809, bulge: 26 },
  ],
  'city-04': [
    { kind: 'cut', from: 1643, to: 1853 },
  ],
  'city-05': [
    { kind: 'loop', from: 268, to: 478, bulge: 26 },
    { kind: 'loop', from: 1039, to: 1234, bulge: 26 },
    { kind: 'loop', from: 1820, to: 2030, bulge: -26 },
  ],
  'city-06': [
    { kind: 'cut', from: 1104, to: 1284 },
    { kind: 'loop', from: 1662, to: 1887, bulge: -31 },
  ],
  'city-07': [
    { kind: 'cut', from: 1107, to: 1272 },
  ],
  'city-08': [
    { kind: 'loop', from: 533, to: 743, bulge: 26 },
    { kind: 'cut', from: 1323, to: 1518 },
  ],
  'city-09': [
    { kind: 'cut', from: 1141, to: 1351, jump: 0.4 },
    { kind: 'loop', from: 1756, to: 1951, bulge: -26 },
  ],
  'tunnel-01': [
    { kind: 'cut', from: 622, to: 787 },
    { kind: 'cut', from: 1201, to: 1366 },
  ],
  'tunnel-02': [
    { kind: 'cut', from: 1453, to: 1663, jump: 0.48 },
    { kind: 'cut', from: 1770, to: 1980 },
  ],
  'tunnel-03': [
    { kind: 'loop', from: 1078, to: 1303, bulge: 26 },
    { kind: 'loop', from: 1879, to: 2104, bulge: -26 },
  ],
  'tunnel-04': [
    { kind: 'cut', from: 1119, to: 1314 },
  ],
  'tunnel-07': [
    { kind: 'loop', from: 313, to: 478, bulge: -26 },
    { kind: 'loop', from: 1409, to: 1604, bulge: -26 },
  ],
  'tunnel-09': [
    { kind: 'cut', from: 825, to: 1050 },
    { kind: 'cut', from: 1408, to: 1603 },
  ],
  'tunnel-10': [
    { kind: 'cut', from: 1405, to: 1615, jump: 0.58 },
  ],
  'coast-01': [
    { kind: 'loop', from: 861, to: 1086, bulge: -26, jump: 0.5 },
    { kind: 'loop', from: 1992, to: 2232, bulge: -26, jump: 0.42 },
  ],
  'coast-02': [
    { kind: 'loop', from: 582, to: 747, bulge: -26 },
  ],
  'coast-03': [
    { kind: 'cut', from: 798, to: 978 },
    { kind: 'loop', from: 1322, to: 1487, bulge: -26 },
  ],
  'coast-04': [
    { kind: 'loop', from: 1225, to: 1450, bulge: 26 },
  ],
  'coast-05': [
    { kind: 'loop', from: 1327, to: 1537, bulge: -22 },
  ],
  'coast-06': [
    { kind: 'cut', from: 288, to: 528, jump: 0.46 },
  ],
  'coast-07': [
    { kind: 'cut', from: 629, to: 839, jump: 0.4 },
    { kind: 'cut', from: 1466, to: 1706, jump: 0.4 },
  ],
  'coast-08': [
    { kind: 'loop', from: 546, to: 726, bulge: -26 },
    { kind: 'loop', from: 1291, to: 1486, bulge: 26 },
  ],
  'coast-09': [
    { kind: 'loop', from: 945, to: 1125, bulge: 26 },
  ],
  'coast-10': [
    { kind: 'cut', from: 305, to: 485 },
    { kind: 'loop', from: 2025, to: 2250, bulge: 26 },
  ],
  'volcano-01': [
    { kind: 'loop', from: 542, to: 767, bulge: -26 },
    { kind: 'loop', from: 1337, to: 1562, bulge: -31 },
  ],
  'volcano-02': [
    { kind: 'cut', from: 1211, to: 1406 },
  ],
  'volcano-03': [
    { kind: 'cut', from: 351, to: 516 },
    { kind: 'cut', from: 830, to: 1055 },
  ],
  'volcano-04': [
    { kind: 'cut', from: 622, to: 787 },
    { kind: 'loop', from: 1202, to: 1397, bulge: -26 },
  ],
  'volcano-06': [
    { kind: 'cut', from: 298, to: 523 },
  ],
  'volcano-07': [
    { kind: 'cut', from: 312, to: 552, jump: 0.4 },
    { kind: 'loop', from: 1482, to: 1707, bulge: -31 },
  ],
  'volcano-08': [
    { kind: 'loop', from: 1370, to: 1580, bulge: 26 },
  ],
  'volcano-09': [
    { kind: 'loop', from: 953, to: 1133, bulge: -26 },
    { kind: 'loop', from: 1484, to: 1709, bulge: 26 },
  ],
  'volcano-10': [
    { kind: 'cut', from: 1198, to: 1363 },
    { kind: 'cut', from: 1742, to: 1982 },
  ],
  'savanna-01': [
    { kind: 'loop', from: 1277, to: 1487, bulge: 26 },
    { kind: 'loop', from: 1783, to: 1993, bulge: -26 },
  ],
  'savanna-02': [
    { kind: 'cut', from: 341, to: 551, jump: 0.46 },
    { kind: 'cut', from: 1213, to: 1423 },
  ],
  'savanna-03': [
    { kind: 'cut', from: 293, to: 518 },
    { kind: 'cut', from: 1166, to: 1376 },
  ],
  'savanna-04': [
    { kind: 'cut', from: 327, to: 507 },
  ],
  'savanna-05': [
    { kind: 'loop', from: 1254, to: 1449, bulge: -26 },
  ],
  'savanna-06': [
    { kind: 'cut', from: 656, to: 866, jump: 0.6 },
  ],
  'savanna-08': [
    { kind: 'cut', from: 680, to: 845 },
    { kind: 'loop', from: 1249, to: 1444, bulge: -26 },
  ],
  'savanna-09': [
    { kind: 'loop', from: 281, to: 506, bulge: 26 },
    { kind: 'loop', from: 1627, to: 1852, bulge: 26 },
  ],
  'savanna-10': [
    { kind: 'loop', from: 596, to: 776, bulge: 26 },
    { kind: 'loop', from: 1616, to: 1841, bulge: -31 },
  ],
};
