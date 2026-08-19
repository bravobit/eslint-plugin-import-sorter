# @bravobit/eslint-plugin-import-sorter

ESLint plugin that sorts top-level imports by **line length, longest first** —
the visual "waterfall" — with an autofix. No grouping by origin, no
alphabetizing; just the ladder.

```ts
// Before
import {toSignal} from '@angular/core/rxjs-interop';
import {RouterLink} from '@angular/router';
import {ChangeDetectionStrategy, Component, ElementRef, inject, OnInit, Renderer2, ViewEncapsulation} from '@angular/core';
import {BbAvatar, BbButton, BbFormControl, BbFormSubmit, BbIcon, BbInput} from '@bravobit/bb-foundation/elements';

// After
import {ChangeDetectionStrategy, Component, ElementRef, inject, OnInit, Renderer2, ViewEncapsulation} from '@angular/core';
import {BbAvatar, BbButton, BbFormControl, BbFormSubmit, BbIcon, BbInput} from '@bravobit/bb-foundation/elements';
import {toSignal} from '@angular/core/rxjs-interop';
import {RouterLink} from '@angular/router';
```

The sort key, in order:

1. **Length of the import as one line** — longest first. Multiline imports are
   *measured* as if they were a single line, but never reformatted. Length is
   counted in UTF-16 code units (`String.prototype.length`), so an emoji in a
   module path counts as 2.
2. **On equal length: the position of the `from` keyword** — furthest right
   first. A longer specifier list with a shorter module path wins.
3. **On a full tie: the original order** (stable).

Comments travel with their import, license headers and directive comments
(`eslint-disable`, `@ts-*`, `prettier-ignore`, …) stay exactly where they are,
and blank lines split imports into independently sorted blocks.

## Install

```bash
pnpm add -D @bravobit/eslint-plugin-import-sorter
npm install -D @bravobit/eslint-plugin-import-sorter
yarn add -D @bravobit/eslint-plugin-import-sorter
```

Requires ESLint `^9.15.0 || ^10.0.0` (flat config) and Node 20.19+, 22.13+ or 24+.

## Usage (flat config, ESM)

```js
// eslint.config.js
import importSorter from '@bravobit/eslint-plugin-import-sorter';

export default [
  ...importSorter.configs.recommended, // sort-imports as "warn"
  // or: ...importSorter.configs.all   // both rules as "error"
];
```

## Usage (flat config, CommonJS)

Angular CLI still generates a CommonJS `eslint.config.js`; that works too:

```js
// eslint.config.js
const importSorter = require('@bravobit/eslint-plugin-import-sorter');

module.exports = [...importSorter.configs.recommended];
```

Or configure the rules by hand:

```js
export default [
  {
    plugins: { 'import-sorter': importSorter },
    rules: {
      'import-sorter/sort-imports': ['warn', { order: 'desc' }],
      'import-sorter/sort-named-imports': 'warn',
    },
  },
];
```

## Rules

| Rule | Description |
| --- | --- |
| [`import-sorter/sort-imports`](docs/rules/sort-imports.md) | Sort top-level imports by line length, longest first. |
| [`import-sorter/sort-named-imports`](docs/rules/sort-named-imports.md) | Sort the specifiers inside the braces by length, longest first. |

## Options — `sort-imports`

| Option | Type | Default | Behaviour |
| --- | --- | --- | --- |
| `order` | `'desc' \| 'asc'` | `'desc'` | `desc` puts the longest on top. `asc` also flips the `from` tiebreaker. |
| `groupByBlankLine` | `boolean` | `true` | `false` ignores blank lines between imports and sorts the whole contiguous import block as one (the blank lines disappear). |
| `pinSideEffectImports` | `boolean` | `true` | `import 'polyfill'` keeps its position; the rest sorts around it. See the warning below before turning this off. |
| `moveComments` | `boolean` | `true` | `false` leaves every comment where it is; comments then act as block breakers. |
| `pinnedCommentPattern` | `string` (regex source) | – | Extra patterns for comments that must never move, on top of the built-in list (`eslint-disable`, `@ts-*`, `@license`, `prettier-ignore`, `istanbul ignore`, `webpackChunkName`, …). |
| `minimumImports` | `integer >= 2` | `2` | Blocks with fewer imports than this are never reported. |

## Options — `sort-named-imports`

| Option | Type | Default | Behaviour |
| --- | --- | --- | --- |
| `order` | `'desc' \| 'asc'` | `'desc'` | Longest specifier first, or shortest first. |

## Does this work with Prettier?

**Watch out.** At a normal `printWidth` (80–120) Prettier wraps long imports
onto multiple lines, and a wrapped import no longer *looks* long — the visual
waterfall is gone. The rule still measures multiline imports correctly (as if
they were one line), but the aesthetic effect only survives if imports stay on
one line. Recommendations:

- set `printWidth` high enough that imports do not wrap, or
- exclude imports from wrapping (keep them out of Prettier's reach), or
- accept that only the not-yet-wrapped imports show the ladder.

## Why not eslint-plugin-perfectionist?

Perfectionist's `sort-imports` supports `type: 'line-length', order: 'desc'`,
but its `fallbackSort` only supports *alphabetical / natural / line-length /
custom* — not "position of the `from` keyword". Two imports of equal length
then tie-break alphabetically instead of by where `from` sits, which breaks the
waterfall on exactly the lines where it is most visible.

If you run both plugins, disable the overlapping rules — they will fight over
the same lines otherwise:

```js
rules: {
  'perfectionist/sort-imports': 'off',
  'import/order': 'off',
  'sort-imports': 'off', // ESLint core
}
```

## Side-effect imports and execution order

Side-effect imports (`import 'zone.js';`) run code when they load, and the
order in which they run can matter. That is why `pinSideEffectImports`
defaults to `true`: those imports stay exactly where they are and everything
else sorts around them. If you set it to `false`, side-effect imports sort by
length like the rest — **this can change your program's runtime behaviour.**
Only do that when you know the order is irrelevant.

## Adopting in an existing codebase

The first `--fix` over a large repo touches a lot of lines. Do that run as a
separate, mechanical commit so reviews and `git blame` stay usable:

```bash
npx eslint --fix .
git commit -am "style: sort imports by line length"
```

## Non-goals

This plugin deliberately does **not**:

- group imports by category (builtin/external/internal/…) — use
  `eslint-plugin-perfectionist` or `import/order` for that;
- sort alphabetically;
- add or remove blank lines between groups;
- reformat imports (multiline ↔ single line) — it only measures;
- deduplicate imports;
- sort `export … from` statements.

## TypeScript note

Tooling in this repo pins TypeScript to 6.x: `typescript-eslint` declares
`typescript >=4.8.4 <6.1.0` as its peer range, so TypeScript 7 is blocked in
`renovate.json` until typescript-eslint supports it. This only affects
developing the plugin itself, not consuming it.

## License

MIT © Bravobit
