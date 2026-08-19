import { Linter } from 'eslint';
import * as espree from 'espree';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import plugin from '../src/index.js';

const linter = new Linter();

const languageOptions = { ecmaVersion: 'latest', sourceType: 'module' } as const;

const sortImportsConfig: Linter.Config = {
  plugins: { 'import-sorter': plugin },
  languageOptions,
  rules: { 'import-sorter/sort-imports': 'error' },
};

const bothRulesConfig: Linter.Config = {
  plugins: { 'import-sorter': plugin },
  languageOptions,
  rules: {
    'import-sorter/sort-imports': 'error',
    'import-sorter/sort-named-imports': 'error',
  },
};

interface StatementSpec {
  kind: 'side-effect' | 'named' | 'default' | 'default-named' | 'namespace';
  path: string;
  names: string[];
  multiline: boolean;
  leadingComment: string | undefined;
  trailingComment: string | undefined;
  blankBefore: boolean;
}

const statementArb: fc.Arbitrary<StatementSpec> = fc.record({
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
function render(statements: StatementSpec[], eol: string): string {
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

function parse(code: string) {
  return espree.parse(code, { ecmaVersion: 'latest', sourceType: 'module', range: true }) as {
    body: { type: string; range: [number, number] }[];
  };
}

/** Import statement texts, order-independent — the multiset invariant (§9.4). */
function importTexts(code: string): string[] {
  return parse(code)
    .body.filter((node) => node.type === 'ImportDeclaration')
    .map((node) => code.slice(node.range[0], node.range[1]))
    .sort();
}

/** Structural shape per import: module plus its local names, order-independent. */
function importShapes(code: string): string[] {
  const body = parse(code).body as unknown as {
    type: string;
    source: { value: string };
    specifiers: { local: { name: string } }[];
  }[];
  return body
    .filter((node) => node.type === 'ImportDeclaration')
    .map(
      (node) =>
        `${node.source.value}::${node.specifiers
          .map((specifier) => specifier.local.name)
          .sort()
          .join(',')}`,
    )
    .sort();
}

const moduleArb = fc.tuple(
  fc.array(statementArb, { maxLength: 10 }),
  fc.constantFrom('\n', '\r\n'),
);

describe('property invariants (§9.4)', () => {
  it('sort-imports: idempotent, preserving, converging, parseable', () => {
    fc.assert(
      fc.property(moduleArb, ([statements, eol]) => {
        const source = render(statements, eol);

        const first = linter.verifyAndFix(source, sortImportsConfig, 'gen.js');
        // No syntax errors in the output:
        expect(first.messages.filter((message) => message.fatal)).toEqual([]);
        expect(first.messages).toEqual([]);

        // Convergence: a second run changes nothing.
        const second = linter.verifyAndFix(first.output, sortImportsConfig, 'gen.js');
        expect(second.fixed).toBe(false);
        // Idempotence: fix(fix(src)) === fix(src).
        expect(second.output).toBe(first.output);

        // Preservation: the multiset of import statements is identical.
        expect(importTexts(first.output)).toEqual(importTexts(source));
      }),
      { numRuns: 500 },
    );
  });

  it('sort-imports + sort-named-imports converge together (§7)', () => {
    fc.assert(
      fc.property(moduleArb, ([statements, eol]) => {
        const source = render(statements, eol);

        const first = linter.verifyAndFix(source, bothRulesConfig, 'gen.js');
        expect(first.messages).toEqual([]);

        const second = linter.verifyAndFix(first.output, bothRulesConfig, 'gen.js');
        expect(second.fixed).toBe(false);
        expect(second.output).toBe(first.output);

        // Preservation: same modules with the same local bindings.
        expect(importShapes(first.output)).toEqual(importShapes(source));
      }),
      { numRuns: 500 },
    );
  });
});
