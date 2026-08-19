import { Linter, SourceCode } from 'eslint';
import * as espree from 'espree';
import { bench, describe } from 'vitest';
import plugin from '../src/index.js';

const linter = new Linter();

const config: Linter.Config = {
  plugins: { 'import-sorter': plugin },
  languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
  rules: { 'import-sorter/sort-imports': 'error' },
};

/** Deterministic PRNG so every run benchmarks identical input. */
function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Unique lengths by construction, so "sorted" files take the early-exit path. */
function makeImportLines(count: number): string[] {
  const lines: string[] = [];
  for (let i = 0; i < count; i++) {
    const name = `${'a'.repeat((i % 13) + 1)}${i}`;
    const path = `pkg/${'x'.repeat(i % 29)}/m${i}`;
    lines.push(`import { ${name} } from '${path}';`);
  }
  return lines;
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j] as T, result[i] as T];
  }
  return result;
}

/** Pre-parse so the benchmark measures rule time, not espree time. */
function toSourceCode(lines: string[]): SourceCode {
  const text = `${lines.join('\n')}\n`;
  const ast = espree.parse(text, {
    ecmaVersion: 'latest',
    sourceType: 'module',
    range: true,
    loc: true,
    comment: true,
    tokens: true,
  });
  return new SourceCode({ text, ast: ast as never });
}

const byLengthDesc = (a: string, b: string) => b.length - a.length;

/**
 * The performance targets concern rule time only. `Linter.verify` re-runs scope
 * analysis and traversal on every call, which drowns out the rule itself, so
 * this invokes the rule's Program visitor directly — including building the
 * fix text — through a minimal context.
 */
function makeRuleRunner(sourceCode: SourceCode): () => void {
  const rule = plugin.rules['sort-imports'];
  const fixer = {
    replaceTextRange: (range: [number, number], text: string) => ({ range, text }),
  };
  const context = {
    sourceCode,
    options: [],
    report(descriptor: { fix?: (f: typeof fixer) => unknown }) {
      descriptor.fix?.(fixer);
    },
  };
  const listeners = rule.create(context as never) as {
    Program: (node: unknown) => void;
  };
  return () => listeners.Program(sourceCode.ast);
}

for (const count of [10, 50, 200]) {
  const lines = makeImportLines(count);
  const sorted = toSourceCode([...lines].sort(byLengthDesc));
  const reversed = toSourceCode([...lines].sort(byLengthDesc).reverse());
  const random = toSourceCode(shuffle(lines, mulberry32(count)));

  describe(`${count} imports, rule only`, () => {
    bench('already sorted', makeRuleRunner(sorted));
    bench('reversed', makeRuleRunner(reversed));
    bench('random', makeRuleRunner(random));
  });

  describe(`${count} imports, full linter.verify`, () => {
    bench('already sorted', () => {
      linter.verify(sorted, config, 'bench.js');
    });
    bench('reversed', () => {
      linter.verify(reversed, config, 'bench.js');
    });
    bench('random', () => {
      linter.verify(random, config, 'bench.js');
    });
  });
}
