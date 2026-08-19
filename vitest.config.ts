import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/rules/**', 'src/core/**'],
      thresholds: {
        statements: 100,
        branches: 100,
      },
    },
    benchmark: {
      include: ['bench/**/*.bench.ts'],
    },
  },
});
