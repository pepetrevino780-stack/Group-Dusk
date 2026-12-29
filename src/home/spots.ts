// Where the player's car stands in the picture behind the main menu, for every Career map: a place on the road with the
// map's best sight behind it. Found by `npm run probe -- homeSpots`, then looked at one by one.
export interface Spot {
  /** Distance along the road (m) and to its right (m). */
  s: number;
  u: number;
  /** The camera looks along the road, turned this far to the right (deg; - = left). */
  turn: number;
  /** The sun in the sky, right of the middle of the view (deg). */
  sun: number;
}

export const SPOTS: Readonly<Record<string, readonly [s: number, u: number, turn: number, sun?: number]>> = {
  // Forest
  'forest-01': [2567, -0.2, -7], 'forest-05': [643, 0.8, 14], 'forest-02': [2208, 0.8, 14], 'forest-07': [300, 0.8, 7], 'forest-03': [2236, 0.8, 7],
  'loop-quarry': [337, 0.8, 14], 'forest-06': [1520, -0.2, 0], 'forest-08': [206, -0.2, -14], 'forest-04': [836, -0.2, -7], 'forest-09': [1802, 0.8, 14],
  // Desert
  'desert-01': [3135, -0.2, -7], 'loop-mesa': [2047, -0.2, -7], 'desert-05': [678, 0.8, 7], 'desert-07': [138, -0.2, 0], 'desert-02': [1875, 0.8, 7],
  'desert-03': [1541, -0.2, 0], 'desert-08': [1425, 0.8, 14], 'desert-06': [1322, -0.2, 0], 'desert-04': [575, -0.2, -14], 'desert-09': [206, -0.2, -7],
  // Snow
  'snow-01': [934, -0.2, 0], 'snow-07': [120, -0.2, 0], 'loop-lake': [588, 0.8, 14], 'snow-05': [526, -0.2, -7], 'snow-02': [1218, -0.2, 0],
  'snow-03': [1610, 0.8, 14], 'snow-08': [107, -0.2, 0], 'snow-06': [575, 0.8, 7], 'snow-09': [1385, 0.8, 14], 'snow-04': [1029, -0.2, 0],
  // City
  'city-01': [1358, -0.2, -7], 'city-02': [543, 0.8, 14], 'city-03': [1461, 0.8, 7], 'city-04': [1438, 0.8, 7], 'city-05': [2316, -0.2, 0],
  'city-06': [1061, -0.2, 0], 'city-07': [724, 0.8, 7], 'loop-stadium': [522, -0.2, -7], 'city-08': [2069, -0.2, -7], 'city-09': [84, -0.2, 0],
  // Tunnel
  'tunnel-01': [548, -0.2, -14], 'tunnel-02': [1695, 0.8, 7], 'tunnel-03': [1164, -0.2, 0], 'tunnel-04': [1435, 0.8, 7], 'tunnel-05': [754, -0.2, -7],
  'tunnel-06': [566, -0.2, 0], 'tunnel-07': [385, -0.2, 0], 'tunnel-08': [1020, 0.8, 7], 'tunnel-09': [106, 0.8, 14], 'tunnel-10': [1340, -0.2, 0],
  // Coast
  'coast-01': [1488, -0.2, -7], 'coast-02': [1564, 0.8, 7], 'coast-03': [1506, -0.2, -7], 'coast-04': [516, 0.8, 14], 'coast-05': [1204, -0.2, -14],
  'coast-06': [1260, -0.2, 0], 'coast-07': [1150, 0.8, 14], 'coast-08': [70, 0.8, 7], 'coast-09': [864, 0.8, 7], 'coast-10': [160, 0.8, 14],
  // Volcano
  'volcano-01': [327, -0.2, -7], 'volcano-02': [1434, -0.2, -7], 'volcano-03': [1587, 0.8, 14], 'volcano-04': [116, -0.2, -7], 'volcano-05': [885, -0.2, 0],
  'volcano-06': [611, -0.2, -7], 'volcano-07': [1610, 0.8, 14], 'volcano-08': [246, 0.8, 14], 'volcano-09': [1695, -0.2, 0], 'volcano-10': [1933, 0.8, 14],
  // Savanna
  'savanna-01': [1529, -0.2, -14], 'savanna-02': [133, 0.8, 7], 'savanna-03': [332, 0.8, 7], 'savanna-04': [1303, 0.8, 14], 'savanna-05': [165, -0.2, -14],
  'savanna-06': [440, -0.2, 0], 'savanna-07': [377, -0.2, 0], 'savanna-08': [1277, 0.8, 7], 'savanna-09': [512, 0.8, 14], 'savanna-10': [1204, 0.8, 7],
};

export function spotOf(id: string): Spot {
  const [s, u, turn, sun] = SPOTS[id] ?? [60, 0.6, 6];
  return { s, u, turn, sun: sun ?? -6 };
}
