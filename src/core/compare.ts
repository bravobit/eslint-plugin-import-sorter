export interface Sortable {
  /** Length of the statement as if it were written on one line, in UTF-16 code units. */
  readonly length: number;
  /** Offset of the last ` from ` in the single-line text; -1 when there is none. */
  readonly fromPosition: number;
  /** Original position, for stable ordering. */
  readonly index: number;
}

/**
 * The waterfall sort key: line length first (longest on top), then the
 * position of the `from` keyword (further right wins), then the original
 * order. `fromPosition` is only read on a length tie, keeping it lazy.
 */
export function compare(a: Sortable, b: Sortable): number {
  if (a.length !== b.length) {
    return b.length - a.length;
  }
  const aFrom = a.fromPosition;
  const bFrom = b.fromPosition;
  if (aFrom !== bFrom) {
    return bFrom - aFrom;
  }
  return a.index - b.index;
}
