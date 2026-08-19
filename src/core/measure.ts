// Compiled once at module level, never in a hot path.
const WHITESPACE_RUN = /\s+/g;

/**
 * Collapse a (possibly multiline) import statement to the text it would be on a
 * single line: every whitespace run becomes one space. The source itself is
 * never reformatted; this text is only used for measuring.
 */
export function toSingleLine(text: string): string {
  return text.replace(WHITESPACE_RUN, ' ').trim();
}

/**
 * Position of the `from` keyword in the single-line text, measured as the
 * offset of the last ` from ` occurrence. `lastIndexOf` (not `indexOf`)
 * because specifiers like `{fromEvent}` would otherwise mislead the search.
 * Returns -1 for side-effect imports (`import 'zone.js'`), which sorts them to
 * the bottom of their length group.
 */
export function findFromPosition(singleLineText: string): number {
  return singleLineText.lastIndexOf(' from ');
}
