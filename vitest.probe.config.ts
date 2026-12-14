// Handling / balance probes: `npm run probe`. They print metrics instead of asserting.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/probe/**/*.probe.test.ts'],
    testTimeout: 600_000,
  },
});
