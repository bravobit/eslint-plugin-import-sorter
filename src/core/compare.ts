export interface Sortable {
  /** Length of the import as if it were written on one line, in UTF-16 code units. */
  readonly length: number;
  /** Offset of the last ` from ` in the single-line text; -1 for side-effect imports. */
  readonly fromPosition: number;
  /** Original position, for stable ordering. */
  readonly index: number;
}

export type Comparator = (a: Sortable, b: Sortable) => number;

/**
 * The sort key (§5.4): line length first, then the position of the `from`
 * keyword (further right wins in descending order), then the original order.
 * `fromPosition` is only read on a length tie, keeping it lazy (§5.3).
 */
export function createComparator(descending: boolean): Comparator {
  return (a, b) => {
    if (a.length !== b.length) {
      return descending ? b.length - a.length : a.length - b.length;
    }
    const aFrom = a.fromPosition;
    const bFrom = b.fromPosition;
    if (aFrom !== bFrom) {
      return descending ? bFrom - aFrom : aFrom - bFrom;
    }
    return a.index - b.index;
  };
}
