import type { Rule } from 'eslint';
import type { ImportDeclaration } from 'estree';
import type { Chunk } from '../core/chunks.js';
import { buildChunks, groupIntoBlocks, isBlockSorted, sortBlock } from '../core/chunks.js';
import { createComparator } from '../core/compare.js';
import { detectLineEnding } from '../core/newline.js';
import { resolveSortImportsOptions, sortImportsSchema } from '../options.js';

const sortImports: Rule.RuleModule = {
  meta: {
    type: 'layout',
    docs: {
      description: 'Sort top-level imports by line length, longest first.',
      url: 'https://github.com/bravobit/eslint-plugin-import-sorter/blob/main/docs/rules/sort-imports.md',
    },
    fixable: 'code',
    schema: sortImportsSchema,
    messages: {
      unsorted: 'Imports should be sorted by line length, longest first.',
      unsortedAsc: 'Imports should be sorted by line length, shortest first.',
    },
  },

  create(context) {
    const options = resolveSortImportsOptions(context.options);
    const comparator = createComparator(options.descending);

    return {
      // One Program visitor, no Program:exit (§8.1). Reports always land on an
      // ImportDeclaration, never on Program itself (§3): in ESLint 10 the
      // Program range covers the whole source, which would defeat
      // `eslint-disable` directives.
      Program(program) {
        const body = program.body;
        if (body.length === 0) return;

        // One forward scan over the body (§8.2). ImportDeclaration can occur
        // nowhere else in a module, so only Program.body is inspected (§5.2).
        const importNodes: ImportDeclaration[] = [];
        const statementBarrier: boolean[] = [];
        let sawStatement = false;
        for (const statement of body) {
          if (statement.type === 'ImportDeclaration') {
            importNodes.push(statement);
            statementBarrier.push(sawStatement);
            sawStatement = false;
          } else {
            sawStatement = true;
          }
        }
        // A block needs at least two imports before anything can be reported.
        if (importNodes.length < 2) return;

        const sourceCode = context.sourceCode;
        const text = sourceCode.text;
        const chunks = buildChunks(sourceCode, importNodes, options);
        for (let i = 0; i < chunks.length; i++) {
          if (statementBarrier[i] === true) (chunks[i] as Chunk).barrierBefore = true;
        }

        const blocks = groupIntoBlocks(chunks, options.groupByBlankLine);
        let lineEnding: string | null = null;

        for (const block of blocks) {
          if (block.length < options.minimumImports) continue;
          if (isBlockSorted(block, comparator, options.pinSideEffectImports)) continue;

          const result = sortBlock(block, comparator, options.pinSideEffectImports);
          let mismatch = 0;
          while (block[mismatch] === result[mismatch]) mismatch++;

          lineEnding ??= detectLineEnding(text);
          const blockStart = (block[0] as Chunk).start;
          const blockEnd = (block[block.length - 1] as Chunk).end;
          const fixedText = result
            .map((chunk) => text.slice(chunk.start, chunk.end))
            .join(lineEnding);

          context.report({
            node: (block[mismatch] as Chunk).node,
            messageId: options.descending ? 'unsorted' : 'unsortedAsc',
            // One replacement per block (§5.4); per-import fixes would overlap
            // and trigger "Circular fixes detected".
            fix: (fixer) => fixer.replaceTextRange([blockStart, blockEnd], fixedText),
          });
        }
      },
    };
  },
};

export default sortImports;
