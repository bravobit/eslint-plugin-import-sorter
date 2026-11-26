import type { Linter } from 'eslint';
import { cssLanguage } from './css-language.js';
import sortDeclarations from './rules/sort-declarations.js';
import sortImports from './rules/sort-imports.js';
import templateAttributeOrder from './rules/template-attribute-order.js';
import templateFormat from './rules/template-format.js';

interface PluginConfigs extends Record<string, Linter.Config[]> {
  recommended: Linter.Config[];
}

const plugin = {
  meta: {
    name: '@bravobit/eslint-plugin-waterfall',
    version: __VERSION__,
  },
  rules: {
    'sort-imports': sortImports,
    'sort-declarations': sortDeclarations,
    'template-attribute-order': templateAttributeOrder,
    'template-format': templateFormat,
  },
  languages: {
    css: cssLanguage,
  },
  configs: {} as PluginConfigs,
};

// `warn` on purpose: this is cosmetics, not correctness.
plugin.configs.recommended = [
  {
    name: 'waterfall/recommended-imports',
    files: ['**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx}'],
    plugins: { waterfall: plugin },
    rules: { 'waterfall/sort-imports': 'warn' },
  },
  {
    name: 'waterfall/recommended-css',
    files: ['**/*.{css,scss}'],
    plugins: { waterfall: plugin },
    language: 'waterfall/css',
    rules: { 'waterfall/sort-declarations': 'warn' },
  },
];

export default plugin;
export type { SortDeclarationsOptions, SortImportsOptions } from './types.js';
