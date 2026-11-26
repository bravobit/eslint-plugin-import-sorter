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

function fix(input: string): string {
  const result = new Linter().verifyAndFix(input, config, 'template.html');
  expect(result.messages).toEqual([]);
  return result.output;
}

describe('template-format', () => {
  it('indents text in a component written as a block', () => {
    expect(fix('@if (x) {\n<bb-checkbox [formControl]="c"\n class="a">\n{{ y }}\n</bb-checkbox>\n}\n'))
      .toBe('@if (x) {\n    <bb-checkbox [formControl]="c"\n                 class="a">\n        {{ y }}\n    </bb-checkbox>\n}\n');
  });

  it('never moves text inside an inline element', () => {
    const input = '<p class="x">\n    Read the <a href="/t" class="b-link">terms</a>.\n</p>\n';
    expect(fix(input)).toBe('<p class="x">\n    Read the <a href="/t"\n                class="b-link">terms</a>.\n</p>\n');
  });

  it('keeps pre and textarea content as it is', () => {
    const input = '<div>\n    <pre>a\n  b   </pre>\n    <textarea rows="2">x\n   y</textarea>\n</div>\n';
    expect(fix(input)).toBe(input);
  });

  it('leaves interpolations with braces inside alone', () => {
    expect(fix('<span>{{x}} {{ {a: 1} | json }}</span>\n')).toBe('<span>{{ x }} {{ {a: 1} | json }}</span>\n');
  });

  it('keeps how ng-content closes', () => {
    expect(fix('<div>\n    <ng-content select="x"/>\n    <ng-content></ng-content>\n</div>\n'))
      .toBe('<div>\n    <ng-content select="x"/>\n    <ng-content></ng-content>\n</div>\n');
  });

  it('joins connected blocks to the closing brace, also across blank lines', () => {
    expect(fix('@if (a) {\n<b>x</b>\n}\n\n@else {\n<i>y</i>\n}\n'))
      .toBe('@if (a) {\n    <b>x</b>\n} @else {\n    <i>y</i>\n}\n');
  });

  it('keeps one blank line of several', () => {
    expect(fix('<div></div>\n\n\n\n<div></div>\n')).toBe('<div></div>\n\n<div></div>\n');
  });

  it('keeps CRLF line endings', () => {
    expect(fix('<div>\r\n<span>x</span>\r\n</div>\r\n')).toBe('<div>\r\n    <span>x</span>\r\n</div>\r\n');
  });

  it('changes dependent lines together while attributes are reordered in the same pass', () => {
    expect(fix('<div>\n    <bb-note type="info"\n             [text]="t">\n    </bb-note>\n    <span class="b" id="a">x</span>\n</div>\n'))
      .toBe('<div>\n    <bb-note [text]="t"\n             type="info"/>\n    <span class="b"\n          id="a">x</span>\n</div>\n');
  });

  it('keeps the indentation inside a multi-line interpolation', () => {
    expect(fix('@if (x) {\n<strong class="t">\n{{\n    \'a\' | b:({\n        c: 1\n    })\n}}\n</strong>\n}\n'))
      .toBe('@if (x) {\n    <strong class="t">\n        {{\n            \'a\' | b:({\n                c: 1\n            })\n        }}\n    </strong>\n}\n');
  });

  it('keeps running text over several lines in place', () => {
    const input = '<div>\n    <p>\n        Opens the editor from\n        <code>x</code>. Saving stores the\n        document below.\n    </p>\n</div>\n';
    expect(fix(input)).toBe(input);
  });

  it('leaves a whole document alone', () => {
    const input = '<!doctype html>\n<html>\n<body><app-root></app-root></body>\n</html>\n';
    expect(new Linter().verify(input, config, 'index.html')).toEqual([]);
  });

  it('leaves a template with parse errors alone', () => {
    const messages = new Linter().verify('<div>\n</span>\n', config, 'broken.html')
      .filter(message => message.ruleId?.startsWith('waterfall/'));
    expect(messages).toEqual([]);
  });
});

describe('template-attribute-order', () => {
  it('orders by kind, keeping the order within a kind and the whitespace between', () => {
    const linter = new Linter();
    const output = linter.verifyAndFix('<button type="button" class="a" (click)="go()" [disabled]="d" bb-button #b *ngIf="x"></button>\n', {
      ...config,
      rules: { 'waterfall/template-attribute-order': 'error' },
    }, 'template.html').output;
    expect(output).toBe('<button *ngIf="x" [disabled]="d" (click)="go()" bb-button type="button" class="a" #b></button>\n');
  });

  it('treats non-global attributes on components as Angular attributes', () => {
    const output = new Linter().verifyAndFix('<bb-icon class="x" src="a" size="1"/>\n', {
      ...config,
      rules: { 'waterfall/template-attribute-order': 'error' },
    }, 'template.html').output;
    expect(output).toBe('<bb-icon src="a" size="1" class="x"/>\n');
  });
});
