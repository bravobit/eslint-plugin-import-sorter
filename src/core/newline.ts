export type LineEnding = '\n' | '\r\n';

/**
 * Detect the line ending of a file from its first line break. Fixes join chunk
 * texts with this instead of a hardcoded `'\n'` so CRLF files stay CRLF (§5.4).
 */
export function detectLineEnding(text: string): LineEnding {
  const index = text.indexOf('\n');
  return index > 0 && text.charCodeAt(index - 1) === 13 ? '\r\n' : '\n';
}
