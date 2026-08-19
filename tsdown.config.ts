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
  // §4 demands that `require('@bravobit/eslint-plugin-import-sorter')` returns
  // the plugin directly (Angular CLI generates CommonJS eslint configs). The
  // bundle only assigns `exports.default`, so re-point module.exports at the
  // plugin and keep the named/default properties for interop consumers.
  outputOptions(options, format, context) {
    if (format === 'cjs' && !context.cjsDts) {
      options.footer =
        'module.exports = exports.default;\nObject.assign(module.exports, exports);';
    }
    return options;
  },
});
