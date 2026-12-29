// Steps of loading a race, for the loading screen. Pure.

/** What the loading does, in the order it does it, and how much of it is done when each step begins. */
export const STEPS = {
  track: [0.04, 'PREPARING THE TRACK'],
  land: [0.3, 'LOADING THE ENVIRONMENT'],
  rivals: [0.66, 'SETTING UP COMPETITORS'],
  cars: [0.76, 'PREPARING VEHICLES'],
  lights: [0.92, 'SWITCHING ON THE LIGHTS'],
} as const satisfies Record<string, readonly [number, string]>;
export type Step = keyof typeof STEPS;
