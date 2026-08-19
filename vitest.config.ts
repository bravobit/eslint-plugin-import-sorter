import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: {
    __VERSION__: JSON.stringify('0.0.0-test'),
  },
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
