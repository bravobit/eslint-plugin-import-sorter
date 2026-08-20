# @bravobit/eslint-plugin-import-sorter

## 2.0.0

### Major Changes

- 67f552b: Waterfall 2.0. The package is renamed from `@bravobit/eslint-plugin-import-sorter`
  to `@bravobit/eslint-plugin-waterfall` (plugin key `waterfall`).
  
  Breaking:
  
  - `sort-named-imports` is removed — for alphabetical specifiers use ESLint
    core's `sort-imports` with `ignoreDeclarationSort: true`.
  - `sort-imports` options `order`, `groupByBlankLine`, `moveComments` and
    `minimumImports` are removed; behaviour is fixed to longest-first,
    blank-line groups, comments moving along, minimum of two imports.
    `pinSideEffectImports` and `pinnedCommentPattern` remain.
  - `configs.all` is gone; `configs.recommended` now covers js/ts and css/scss.
  
  New: the `waterfall/css` language (dependency-free tolerant CSS/SCSS scanner)
  and the `waterfall/sort-declarations` rule, which sorts declarations inside
  blocks by line length — with comment attachment, blank-line groups, barriers
  for at-rules/SCSS variables/unknown syntax, and a duplicate-property bail-out
  for cascade fallbacks.

## 1.0.0

### Major Changes

- f0a326a: Initial release: `sort-imports` sorts top-level imports by line length (longest
  first, `from`-position tiebreaker), `sort-named-imports` sorts specifiers inside
  the braces by length. Both rules are fixable, dual ESM/CJS, ESLint 9.15+ and 10.
