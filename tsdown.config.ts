import { defineConfig } from 'tsdown';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  fixedExtension: false,
  dts: true,
  define: {
    __VERSION__: JSON.stringify(pkg.version),
  },
  // tsdown's cjsDefault emits `module.exports = plugin`, so
  // `require('@bravobit/eslint-plugin-waterfall')` returns the plugin directly
  // (Angular CLI generates CommonJS eslint configs). The matching `export =`
  // rewrite of dist/index.d.cts happens in scripts/fix-cjs-types.mjs, which
  // runs as part of `pnpm build`.
});
