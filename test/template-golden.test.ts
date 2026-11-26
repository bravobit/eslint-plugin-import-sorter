import { readFileSync } from 'node:fs';
import * as templateParser from '@angular-eslint/template-parser';
import { Linter } from 'eslint';
import { describe, expect, it } from 'vitest';
import plugin from '../src/index.js';

const config: Linter.Config = {
  files: ['**/*.html'],
  plugins: { waterfall: plugin },
  languageOptions: { parser: templateParser as Linter.Parser },
  rules: {
    'waterfall/template-attribute-order': 'error',
    'waterfall/template-format': 'error',
  },
};

const fixture = (name: string): string => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

describe('golden: angular template fixture', () => {
  it('formats the samples into the reference output byte-for-byte', () => {
    const result = new Linter().verifyAndFix(fixture('template.input.html'), config, 'template.html');
    expect(result.messages).toEqual([]);
    expect(result.output).toBe(fixture('template.expected.html'));
  });

  it('leaves the reference output as it is', () => {
    const messages = new Linter().verify(fixture('template.expected.html'), config, 'template.html');
    expect(messages).toEqual([]);
  });
});
