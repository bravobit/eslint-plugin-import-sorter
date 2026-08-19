# import-sorter/sort-named-imports

Sort the specifiers inside the braces of an import by length, longest first.
Fixable (`--fix`).

## Rule details

Only `ImportSpecifier` nodes sort. Default and namespace specifiers always come
first in the syntax and are left untouched. Inline `type` modifiers
(`import { type A, B }`) are part of the specifier text and count toward its
length. Renamed specifiers measure their full `a as b` text.

The fix swaps specifier texts slot by slot, so separators, indentation,
trailing commas and the multiline form all stay exactly as they were.

Examples of **incorrect** code:

```js
import { BbIcon, BbFormControl, BbButton } from '@bravobit/bb-foundation/elements';
```

Examples of **correct** code:

```js
import { BbFormControl, BbButton, BbIcon } from '@bravobit/bb-foundation/elements';
```

Rearranging specifiers never changes the line length, so this rule composes
cleanly with `import-sorter/sort-imports`; one `--fix` run converges for both.

## Options

```js
'import-sorter/sort-named-imports': ['warn', {
  order: 'desc', // 'desc' | 'asc'
}]
```

## Limitations

If a comment appears anywhere between the braces, the rule leaves that import
completely alone — moving specifiers around a comment would almost certainly
attach it to the wrong one.

## When not to use it

- You sort named imports alphabetically (IDE default) — this rule will undo
  that; disable one of the two.
- Your team relies on comments between specifiers; those imports are skipped,
  which may read as inconsistent.
