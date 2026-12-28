// Made by tests/probe/balance.probe.test.ts: do not edit. How much quicker the drivers of a race are than their
// difficulty's usual pace (easy, normal, hard), so that every race is as hard as the others.
export const PACE_TABLE: Readonly<Record<string, readonly [number, number, number]>> = {
  'forest-01': [-0.15, -0.15, -0.12],
  'forest-05': [0.028, 0, -0.013],
  'forest-02': [0.064, 0.035, 0.059],
  'forest-03': [0.025, 0.016, 0.025],
  'forest-06': [0.025, 0.022, 0.01],
  'forest-04': [0.103, 0.056, 0.054],
  'desert-01': [-0.15, -0.15, -0.12],
  'desert-05': [0, 0, 0],
  'desert-02': [0.028, -0.016, -0.032],
  'desert-03': [0.013, -0.013, -0.012],
  'desert-06': [0.061, 0.071, 0.032],
  'desert-04': [0.02, -0.002, 0.002],
  'snow-01': [0.01, -0.018, 0],
  'snow-05': [-0.035, -0.08, -0.151],
  'snow-02': [-0.023, -0.135, -0.174],
  'snow-03': [-0.121, -0.18, -0.184],
  'snow-06': [-0.025, -0.08, -0.07],
  'snow-04': [-0.02, -0.058, -0.054],
};
