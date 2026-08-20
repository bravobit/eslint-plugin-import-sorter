/** Options for `waterfall/sort-imports`. */
export interface SortImportsOptions {
  /** `true` (default) keeps `import 'polyfill'` at its index; the rest sorts around it. */
  pinSideEffectImports?: boolean;
  /** Extra regex source for comments that must never move, on top of the built-in list. */
  pinnedCommentPattern?: string;
}

/** Options for `waterfall/sort-declarations`. */
export interface SortDeclarationsOptions {
  /** Extra regex source for comments that must never move, on top of the built-in list. */
  pinnedCommentPattern?: string;
}
