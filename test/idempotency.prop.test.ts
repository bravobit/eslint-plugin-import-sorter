import { Linter } from 'eslint';
import * as espree from 'espree';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parseCss, type CssStatement } from '../src/core/css.js';
import plugin from '../src/index.js';

const linter = new Linter();

const importsConfig: Linter.Config = {
  plugins: { waterfall: plugin },
  languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
  rules: { 'waterfall/sort-imports': 'error' },
};

const cssConfig: Linter.Config = {
  files: ['**/*.scss'],
  plugins: { waterfall: plugin },
  language: 'waterfall/css',
  rules: { 'waterfall/sort-declarations': 'error' },
} as Linter.Config;

interface ImportSpec {
  kind: 'side-effect' | 'named' | 'default' | 'default-named' | 'namespace';
  path: string;
  names: string[];
  multiline: boolean;
  leadingComment: string | undefined;
  trailingComment: string | undefined;
  blankBefore: boolean;
}

const importArb: fc.Arbitrary<ImportSpec> = fc.record({
  kind: fc.constantFrom(
    'side-effect' as const,
    'named' as const,
    'default' as const,
    'default-named' as const,
    'namespace' as const,
  ),
  path: fc.stringMatching(/^[a-z@][a-z0-9\-./]{0,20}$/),
  names: fc.array(fc.stringMatching(/^[a-z][A-Za-z0-9]{0,8}$/), { minLength: 1, maxLength: 5 }),
  multiline: fc.boolean(),
  leadingComment: fc.option(fc.stringMatching(/^[ a-zA-Z0-9]{0,15}$/), { nil: undefined }),
  trailingComment: fc.option(fc.stringMatching(/^[ a-zA-Z0-9]{0,15}$/), { nil: undefined }),
  blankBefore: fc.boolean(),
});

/** Render specs to a syntactically valid module; suffixes keep bindings unique. */
function renderModule(statements: ImportSpec[], eol: string): string {
  const lines: string[] = [];
  statements.forEach((spec, i) => {
    if (spec.blankBefore && lines.length > 0) lines.push('');
    if (spec.leadingComment !== undefined) lines.push(`// ${spec.leadingComment}`);
    const named = spec.names.map((name, j) => `${name}_${i}_${j}`);
    let statement: string;
    switch (spec.kind) {
      case 'side-effect':
        statement = `import '${spec.path}';`;
        break;
      case 'named':
        statement = spec.multiline
          ? `import {${eol}  ${named.join(`,${eol}  `)}${eol}} from '${spec.path}';`
          : `import { ${named.join(', ')} } from '${spec.path}';`;
        break;
      case 'default':
        statement = `import d${i} from '${spec.path}';`;
        break;
      case 'default-named':
        statement = `import d${i}, { ${named.join(', ')} } from '${spec.path}';`;
        break;
      case 'namespace':
        statement = `import * as ns${i} from '${spec.path}';`;
        break;
    }
    if (spec.trailingComment !== undefined) statement += ` // ${spec.trailingComment}`;
    lines.push(statement);
  });
  return lines.join(eol) + eol;
}

function parseModule(code: string) {
  return espree.parse(code, { ecmaVersion: 'latest', sourceType: 'module', range: true }) as {
    body: { type: string; range: [number, number] }[];
  };
}

/** Import statement texts, order-independent — the multiset invariant. */
function importTexts(code: string): string[] {
  return parseModule(code)
    .body.filter((node) => node.type === 'ImportDeclaration')
    .map((node) => code.slice(node.range[0], node.range[1]))
    .sort();
}

interface CssStatementSpec {
  kind: 'declaration' | 'include' | 'variable';
  property: string;
  value: string;
  leadingComment: string | undefined;
  trailingComment: string | undefined;
  blankBefore: boolean;
}

interface CssBlockSpec {
  selector: string;
  statements: CssStatementSpec[];
  nested: { selector: string; statements: CssStatementSpec[] }[];
}

const cssStatementArb: fc.Arbitrary<CssStatementSpec> = fc.record({
  kind: fc.constantFrom('declaration' as const, 'include' as const, 'variable' as const),
  property: fc.stringMatching(/^-?[a-z][a-z-]{0,12}$/),
  value: fc.oneof(
    fc.stringMatching(/^[a-z0-9 #.,%-]{1,18}$/),
    fc.constant('url(https://example.com/a.png)'),
    fc.constant("'quoted value'"),
    fc.constant('calc(100% - 2px)'),
  ),
  leadingComment: fc.option(fc.stringMatching(/^[ a-zA-Z0-9]{0,12}$/), { nil: undefined }),
  trailingComment: fc.option(fc.stringMatching(/^[ a-zA-Z0-9]{0,12}$/), { nil: undefined }),
  blankBefore: fc.boolean(),
});

const cssBlockArb: fc.Arbitrary<CssBlockSpec> = fc.record({
  selector: fc.stringMatching(/^[.#]?[a-z][a-z0-9-]{0,8}$/),
  statements: fc.array(cssStatementArb, { maxLength: 8 }),
  nested: fc.array(
    fc.record({
      selector: fc.stringMatching(/^&?[.:]?[a-z][a-z0-9-]{0,8}$/),
      statements: fc.array(cssStatementArb, { maxLength: 5 }),
    }),
    { maxLength: 2 },
  ),
});

function renderCssStatements(statements: CssStatementSpec[], indent: string): string[] {
  const lines: string[] = [];
  statements.forEach((spec, i) => {
    if (spec.blankBefore && lines.length > 0) lines.push('');
    if (spec.leadingComment !== undefined) lines.push(`${indent}/* ${spec.leadingComment} */`);
    let statement: string;
    switch (spec.kind) {
      case 'declaration':
        statement = `${indent}${spec.property}: ${spec.value};`;
        break;
      case 'include':
        statement = `${indent}@include mixin-${i}(${spec.value.replace(/[^a-z0-9]/g, '')});`;
        break;
      case 'variable':
        statement = `${indent}$var-${i}: ${spec.value};`;
        break;
    }
    if (spec.trailingComment !== undefined) statement += ` // ${spec.trailingComment}`;
    lines.push(statement);
  });
  return lines;
}

function renderStylesheet(blocks: CssBlockSpec[], eol: string): string {
  const lines: string[] = [];
  blocks.forEach((block) => {
    lines.push(`${block.selector} {`);
    lines.push(...renderCssStatements(block.statements, '  '));
    for (const nested of block.nested) {
      lines.push(`  ${nested.selector} {`);
      lines.push(...renderCssStatements(nested.statements, '    '));
      lines.push('  }');
    }
    lines.push('}');
    lines.push('');
  });
  return lines.join(eol);
}

/** All declaration texts in the sheet, order-independent, semicolons normalized. */
function declarationTexts(code: string): string[] {
  const texts: string[] = [];
  const walk = (body: CssStatement[]): void => {
    for (const statement of body) {
      if (statement.type === 'Declaration') {
        texts.push(code.slice(statement.range[0], statement.range[1]).replace(/;$/, ''));
      } else if (statement.type === 'Block') {
        walk(statement.body);
      }
    }
  };
  walk(parseCss(code).ast.body);
  return texts.sort();
}

describe('property invariants', () => {
  it('sort-imports: idempotent, preserving, converging, parseable', () => {
    fc.assert(
      fc.property(
        fc.array(importArb, { maxLength: 10 }),
        fc.constantFrom('\n', '\r\n'),
        (statements, eol) => {
          const source = renderModule(statements, eol);

          const first = linter.verifyAndFix(source, importsConfig, 'gen.js');
          // No syntax errors in the output, and everything fixable was fixed:
          expect(first.messages).toEqual([]);

          // Convergence: a second run changes nothing.
          const second = linter.verifyAndFix(first.output, importsConfig, 'gen.js');
          expect(second.fixed).toBe(false);
          // Idempotence: fix(fix(src)) === fix(src).
          expect(second.output).toBe(first.output);

          // Preservation: the multiset of import statements is identical.
          expect(importTexts(first.output)).toEqual(importTexts(source));
        },
      ),
      { numRuns: 500 },
    );
  });

  it('sort-declarations: idempotent, preserving, converging', () => {
    fc.assert(
      fc.property(
        fc.array(cssBlockArb, { maxLength: 4 }),
        fc.constantFrom('\n', '\r\n'),
        (blocks, eol) => {
          const source = renderStylesheet(blocks, eol);

          const first = linter.verifyAndFix(source, cssConfig, 'gen.scss');
          expect(first.messages).toEqual([]);

          const second = linter.verifyAndFix(first.output, cssConfig, 'gen.scss');
          expect(second.fixed).toBe(false);
          expect(second.output).toBe(first.output);

          // Preservation: the multiset of declarations is identical.
          expect(declarationTexts(first.output)).toEqual(declarationTexts(source));
        },
      ),
      { numRuns: 500 },
    );
  });
});
