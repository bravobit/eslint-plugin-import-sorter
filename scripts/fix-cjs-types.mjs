// The CJS bundle ends in `module.exports = plugin` (tsdown cjsDefault), but
// tsdown declares its types as `export { plugin as default }`. Under node16
// module resolution TypeScript would then expect a `.default` property that
// does not exist at runtime (attw: FalseExportDefault). The correct shape for
// a CJS module whose entire export *is* the object, is `export =` — with the
// option types merged in through a namespace.
import { readFileSync, writeFileSync } from 'node:fs';

const path = new URL('../dist/index.d.cts', import.meta.url);
const source = readFileSync(path, 'utf8');

const exportLine =
  'export { type SortDeclarationsOptions, type SortImportsOptions, plugin as default };';
if (!source.includes(exportLine)) {
  throw new Error(
    `scripts/fix-cjs-types.mjs: expected export line not found in dist/index.d.cts — ` +
      `tsdown output changed; update this script.`,
  );
}

const replacement = [
  'declare namespace plugin {',
  '  export { SortDeclarationsOptions, SortImportsOptions };',
  '}',
  'export = plugin;',
].join('\n');

writeFileSync(path, source.replace(exportLine, replacement));
console.log('fix-cjs-types: dist/index.d.cts now uses `export =`');
