import { readFileSync } from 'node:fs';
import { Linter } from 'eslint';
import * as tsParser from '@typescript-eslint/parser';
import { describe, expect, it } from 'vitest';
import plugin from '../src/index.js';

// The acceptance test for this plugin. It may never be skipped.
describe('golden: angular component fixture', () => {
  it('produces the reference order from the README byte-for-byte', () => {
    const input = readFileSync(
      new URL('./fixtures/angular-component.input.ts', import.meta.url),
      'utf8',
    );
    const expected = readFileSync(
      new URL('./fixtures/angular-component.expected.ts', import.meta.url),
      'utf8',
    );

    const linter = new Linter();
    const result = linter.verifyAndFix(
      input,
      {
        files: ['**/*.ts'],
        plugins: { 'import-sorter': plugin },
        languageOptions: {
          parser: tsParser as Linter.Parser,
          ecmaVersion: 'latest',
          sourceType: 'module',
        },
        rules: { 'import-sorter/sort-imports': 'error' },
      },
      'angular-component.ts',
    );

    expect(result.messages).toEqual([]);
    expect(result.fixed).toBe(true);
    expect(result.output).toBe(expected);
  });
});
