import type { Linter } from 'eslint';
import sortImports from './rules/sort-imports.js';
import sortNamedImports from './rules/sort-named-imports.js';

interface PluginConfigs extends Record<string, Linter.Config[]> {
  recommended: Linter.Config[];
  all: Linter.Config[];
}

const plugin = {
  meta: {
    name: '@bravobit/eslint-plugin-import-sorter',
    version: __VERSION__,
  },
  rules: {
    'sort-imports': sortImports,
    'sort-named-imports': sortNamedImports,
  },
  configs: {} as PluginConfigs,
};

// `recommended` is deliberately `warn`: this is cosmetics, not correctness (§10).
plugin.configs.recommended = [
  {
    name: 'import-sorter/recommended',
    plugins: { 'import-sorter': plugin },
    rules: { 'import-sorter/sort-imports': 'warn' },
  },
];

plugin.configs.all = [
  {
    name: 'import-sorter/all',
    plugins: { 'import-sorter': plugin },
    rules: {
      'import-sorter/sort-imports': 'error',
      'import-sorter/sort-named-imports': 'error',
    },
  },
];

export default plugin;
export { plugin, sortImports, sortNamedImports };
export type { SortImportsOptions, SortNamedImportsOptions } from './types.js';
