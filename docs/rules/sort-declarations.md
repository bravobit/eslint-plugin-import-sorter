# waterfall/sort-declarations

Sort the declarations inside CSS/SCSS blocks by line length, shortest first —
the block widens toward its base.
Fixable (`--fix`). Requires the bundled `waterfall/css` language:

```js
{
  files: ['**/*.{css,scss}'],
  plugins: { waterfall },
  language: 'waterfall/css',
  rules: { 'waterfall/sort-declarations': 'warn' },
}
```

## Rule details

Within each block, consecutive declarations form a **group**. A group ends at
a blank line, at a nested rule, at an at-rule (`@include`, `@media`, …), at an
SCSS variable (`$x: …` — order-dependent, never moved), at anything the
tolerant scanner does not recognise, and at comments that belong to no
declaration (including directive comments such as `stylelint-disable`). Each
group sorts independently by:

1. length of the declaration as one line (UTF-16 code units), shortest first;
2. on equal length: the offset of the first `:` — furthest left first, so the
   shortest property name wins (the mirror image of the imports `from`
   tiebreaker);
3. on a full tie: original order (stable).

Comments directly above a declaration (own line) and at most one trailing
comment on its last line move together with it. Indentation per line is
preserved; a declaration without a trailing semicolon gets one when it is no
longer the last of its group. Nested blocks sort their own declarations
independently.

Groups that contain the **same property twice** are never touched: duplicate
properties are cascade fallbacks (`display: -webkit-box; display: flex;`) and
their order carries meaning.

Examples of **incorrect** code:

```scss
.button {
  background-color: $color-primary;
  color: white;
}
```

Examples of **correct** code:

```scss
.button {
  color: white;
  background-color: $color-primary;
}
```

## Options

```js
'waterfall/sort-declarations': ['warn', {
  pinnedCommentPattern: undefined, // extra regex for comments that must not move
}]
```

## The `waterfall/css` language

The plugin ships its own dependency-free, tolerant scanner for CSS and SCSS.
It understands blocks, declarations, strings, `url(…)`, comments (`/* */` and
SCSS `//`) and `#{…}` interpolation. Anything else becomes an opaque boundary
— unknown syntax is never rewritten. `eslint-disable` comments work inside
CSS files:

```css
/* eslint-disable-next-line waterfall/sort-declarations */
```

## When not to use it

- You order properties by convention (alphabetical, concentric, SMACSS) with
  stylelint — disable one of the two; they will fight over the same lines.
- Your SCSS leans heavily on syntax the scanner treats as boundaries (maps,
  `@if`/`@else` chains between declarations); the rule will simply sort less,
  but the visual effect may be limited.
