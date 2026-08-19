import type { Rule } from 'eslint';
import type { Comment, ImportSpecifier } from 'estree';
import { resolveSortNamedImportsOptions, sortNamedImportsSchema } from '../options.js';

interface SpecifierItem {
  readonly specifier: ImportSpecifier;
  readonly index: number;
  readonly length: number;
}

const sortNamedImports: Rule.RuleModule = {
  meta: {
    type: 'layout',
    docs: {
      description: 'Sort named import specifiers by length, longest first.',
      url: 'https://github.com/bravobit/eslint-plugin-import-sorter/blob/main/docs/rules/sort-named-imports.md',
    },
    fixable: 'code',
    schema: sortNamedImportsSchema,
    messages: {
      unsorted: 'Named imports should be sorted by length, longest first.',
      unsortedAsc: 'Named imports should be sorted by length, shortest first.',
    },
  },

  create(context) {
    const { descending } = resolveSortNamedImportsOptions(context.options);
    const sourceCode = context.sourceCode;

    return {
      ImportDeclaration(node) {
        // Only ImportSpecifier nodes sort; default and namespace specifiers
        // always come first and are left untouched (§7).
        const named = node.specifiers.filter(
          (specifier): specifier is ImportSpecifier => specifier.type === 'ImportSpecifier',
        );
        if (named.length < 2) return;

        // Bail-out (§7): a comment between the braces would end up attached to
        // the wrong specifier after sorting, so this import is left alone.
        const comments = sourceCode.ast.comments as Comment[];
        if (comments.length > 0) {
          const first = named[0] as ImportSpecifier;
          const last = named[named.length - 1] as ImportSpecifier;
          const openBrace = sourceCode.getTokenBefore(first as never) as unknown as {
            range: [number, number];
          };
          let closeBrace = sourceCode.getTokenAfter(last as never) as unknown as {
            value: string;
            range: [number, number];
          };
          if (closeBrace.value === ',') {
            closeBrace = sourceCode.getTokenAfter(closeBrace as never) as unknown as {
              value: string;
              range: [number, number];
            };
          }
          const regionStart = openBrace.range[1];
          const regionEnd = closeBrace.range[0];
          for (const comment of comments) {
            const [commentStart, commentEnd] = comment.range as [number, number];
            if (commentStart >= regionEnd) break;
            if (commentStart >= regionStart && commentEnd <= regionEnd) return;
          }
        }

        // Key: text length of the specifier, longest first, then original
        // index (§7). Inline `type` modifiers are part of the specifier range
        // and simply count along.
        const items: SpecifierItem[] = named.map((specifier, index) => {
          const range = specifier.range as [number, number];
          return { specifier, index, length: range[1] - range[0] };
        });

        // Cheap pre-check: skip the sort when the order is already correct.
        let unsorted = false;
        for (let i = 1; i < items.length; i++) {
          const previous = (items[i - 1] as SpecifierItem).length;
          const current = (items[i] as SpecifierItem).length;
          if (descending ? current > previous : current < previous) {
            unsorted = true;
            break;
          }
        }
        if (!unsorted) return;

        const sorted = [...items].sort((a, b) => {
          if (a.length !== b.length) {
            return descending ? b.length - a.length : a.length - b.length;
          }
          return a.index - b.index;
        });

        let mismatch = 0;
        while (items[mismatch] === sorted[mismatch]) mismatch++;

        context.report({
          node: (items[mismatch] as SpecifierItem).specifier,
          messageId: descending ? 'unsorted' : 'unsortedAsc',
          // Slot replacement: each specifier range gets the text of the
          // specifier that belongs in that slot. Separators, indentation and
          // the multiline form stay exactly as they were (§7).
          fix: (fixer) =>
            items.flatMap((item, i) => {
              const replacement = sorted[i] as SpecifierItem;
              if (replacement === item) return [];
              return [
                fixer.replaceText(
                  item.specifier as never,
                  sourceCode.getText(replacement.specifier as never),
                ),
              ];
            }),
        });
      },
    };
  },
};

export default sortNamedImports;
