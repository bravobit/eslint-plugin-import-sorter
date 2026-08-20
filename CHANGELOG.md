# @bravobit/eslint-plugin-waterfall

## 2.0.2

### Patch Changes

- `sort-declarations` breaks length ties on the position of the first `:` —
  furthest left first, so the shortest property name wins. Full ties keep
  their original order.

## 2.0.1

### Patch Changes

- `sort-declarations` now sorts shortest first (the block widens toward its
  base) instead of longest first. Imports keep sorting longest first.

## 2.0.0

### Major Changes

- Renamed from `@bravobit/eslint-plugin-import-sorter` to
  `@bravobit/eslint-plugin-waterfall` (plugin key `waterfall`).
- Removed `sort-named-imports` — for alphabetical specifiers use ESLint core's
  `sort-imports` with `ignoreDeclarationSort: true`.
- Removed the `sort-imports` options `order`, `groupByBlankLine`,
  `moveComments` and `minimumImports`; behaviour is fixed to longest-first,
  blank-line groups, comments moving along and a minimum of two imports.
  `pinSideEffectImports` and `pinnedCommentPattern` remain.
- Removed `configs.all`; `configs.recommended` now covers js/ts and css/scss.

### Minor Changes

- New `waterfall/css` language: a dependency-free, tolerant CSS/SCSS scanner.
- New `waterfall/sort-declarations` rule: sorts declarations inside blocks by
  line length — with comment attachment, blank-line groups,
  barriers for at-rules/SCSS variables/unknown syntax, and a
  duplicate-property bail-out for cascade fallbacks.

## 1.0.0

### Major Changes

- f0a326a: Initial release: `sort-imports` sorts top-level imports by line length (longest
  first, `from`-position tiebreaker), `sort-named-imports` sorts specifiers inside
  the braces by length. Both rules are fixable, dual ESM/CJS, ESLint 9.15+ and 10.
