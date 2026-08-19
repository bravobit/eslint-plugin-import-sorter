/** Options for `import-sorter/sort-imports` (§6.2). */
export interface SortImportsOptions {
  /** `'desc'` (default) puts the longest import on top; `'asc'` also flips the `from` tiebreaker. */
  order?: 'desc' | 'asc';
  /** `false` merges import groups separated by blank lines into one sorted block (blank lines disappear). Default `true`. */
  groupByBlankLine?: boolean;
  /** `true` (default) keeps `import 'polyfill'` at its index; the rest sorts around it. */
  pinSideEffectImports?: boolean;
  /** `false` leaves comments where they are; they then act as block breakers. Default `true`. */
  moveComments?: boolean;
  /** Extra regex source for comments that must never move, on top of the built-in list (§5.5). */
  pinnedCommentPattern?: string;
  /** Blocks with fewer imports than this are never reported. Default `2`. */
  minimumImports?: number;
}

/** Options for `import-sorter/sort-named-imports` (§7). */
export interface SortNamedImportsOptions {
  /** `'desc'` (default) puts the longest specifier first. */
  order?: 'desc' | 'asc';
}
