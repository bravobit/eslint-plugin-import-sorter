# import-sorter/sort-imports

Sort top-level imports by line length, longest first. Fixable (`--fix`).

## Rule details

Imports are sorted per **block**. A block ends at a blank line, at any
non-import statement, or at a comment that belongs to no import (license
headers, `eslint-disable`, `@ts-*`, `prettier-ignore` and friends — see the
built-in pinned list). Each block sorts independently; the fix rewrites the
block in one replacement.

The sort key:

1. length of the import as one line (UTF-16 code units), longest first;
2. on equal length: the offset of the last ` from ` — furthest right first;
3. on a full tie: original order (stable sort).

Multiline imports are measured as if written on one line but keep their form.
Comments directly above an import (own line, no blank line in between) and at
most one trailing comment on the import's last line move together with it.

Examples of **incorrect** code:

```js
import { a } from 'x';
import { bbbb } from 'yyyy';
```

Examples of **correct** code:

```js
import { bbbb } from 'yyyy';
import { a } from 'x';
```

## Options

```js
'import-sorter/sort-imports': ['warn', {
  order: 'desc',              // 'desc' | 'asc'
  groupByBlankLine: true,     // false: blank lines don't split blocks (and disappear)
  pinSideEffectImports: true, // false: `import 'x'` sorts along (careful: runtime order!)
  moveComments: true,         // false: comments stay put and break blocks
  pinnedCommentPattern: undefined, // extra regex for comments that must not move
  minimumImports: 2,          // blocks smaller than this are ignored
}]
```

### `pinSideEffectImports`

With the default `true`, `import 'zone.js';` keeps its exact position and the
other imports sort around it. Setting this to `false` lets side-effect imports
sort by length (their `from` position counts as `-1`, so on a length tie they
sink below regular imports). **Turning this off can change execution order and
therefore runtime behaviour.**

### `pinnedCommentPattern`

The built-in pinned list already covers `eslint-disable|enable|env`, `globals`,
`@ts-*`, `@license`, `@preserve`, `@vitest-environment`, `prettier-ignore`,
`istanbul ignore`, `c8 ignore`, `v8 ignore`, `webpackChunkName` and `@jsx*`.
Anything matching your extra pattern is treated the same way: it never moves
and it splits the surrounding imports into separate blocks.

## When not to use it

- You want imports grouped by origin (builtin/external/internal) — use
  `eslint-plugin-perfectionist` or `import/order` instead, and turn this rule
  off; running both on the same lines makes them fight.
- Prettier wraps your imports at `printWidth`; the waterfall only shows when
  imports stay on one line (see the README).
- A comment's meaning depends on the exact import order below it in ways the
  pinned list doesn't cover — e.g. `// eslint-disable-next-line` above an
  import splits the block but does not pin the import below it, so that import
  can still sort away from the directive. Add such patterns to
  `pinnedCommentPattern` and keep a blank line under them, or use
  `moveComments: false`.
