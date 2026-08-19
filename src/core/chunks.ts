import type { SourceCode } from 'eslint';
import type { Comment, ImportDeclaration, SourceLocation } from 'estree';
import type { Comparator, Sortable } from './compare.js';
import { findFromPosition, toSingleLine } from './measure.js';

/**
 * A chunk is one `ImportDeclaration` plus the comments that visually belong to
 * it (§5.1). A chunk always moves as a whole.
 */
export interface Chunk extends Sortable {
  readonly node: ImportDeclaration;
  /** Range start, including attached leading comments. */
  start: number;
  /** Range end, including the attached trailing comment. */
  end: number;
  /** First line of the chunk (leading comments included). */
  startLine: number;
  /** Last line of the chunk (trailing comment included). */
  endLine: number;
  readonly isSideEffect: boolean;
  /** The block must break between the previous chunk and this one (§5.2). */
  barrierBefore: boolean;
  /** The chunk may not move at all and forms a block of its own. */
  frozen: boolean;
}

export interface ChunkOptions {
  moveComments: boolean;
  pinnedCommentPattern: RegExp;
}

interface TokenLike {
  type: string;
  value: string;
  range: [number, number];
  loc: SourceLocation;
}

function createChunk(node: ImportDeclaration, index: number, text: string): Chunk {
  const range = node.range as [number, number];
  const loc = node.loc as SourceLocation;
  let singleLine: string | null = null;
  let length: number;
  if (loc.start.line === loc.end.line) {
    // Fast path (§5.3): a single-line import is measured straight from its
    // range, without any string allocation.
    length = range[1] - range[0];
  } else {
    singleLine = toSingleLine(text.slice(range[0], range[1]));
    length = singleLine.length;
  }
  let fromPosition: number | undefined;
  return {
    node,
    index,
    length,
    isSideEffect: node.specifiers.length === 0,
    start: range[0],
    end: range[1],
    startLine: loc.start.line,
    endLine: loc.end.line,
    barrierBefore: false,
    frozen: false,
    // Lazy and memoized: only computed when two lengths tie (§5.3).
    get fromPosition(): number {
      if (fromPosition === undefined) {
        singleLine ??= text.slice(range[0], range[1]);
        fromPosition = findFromPosition(singleLine);
      }
      return fromPosition;
    },
  };
}

/** True when only whitespace precedes `position` — the comment is a file header (§5.5). */
function isFileTop(text: string, position: number): boolean {
  for (let i = position - 1; i >= 0; i--) {
    const code = text.charCodeAt(i);
    if (code !== 32 && code !== 9 && code !== 10 && code !== 13) {
      return false;
    }
  }
  return true;
}

function isCommentToken(token: TokenLike | null): token is TokenLike {
  return token !== null && (token.type === 'Line' || token.type === 'Block');
}

/**
 * Walk backwards from the import and pull in comments that sit directly above
 * it on their own line (§5.1), stopping at blank lines, trailing code, pinned
 * comments (§5.5) and file headers.
 */
function attachLeadingComments(
  sourceCode: SourceCode,
  chunk: Chunk,
  pinnedCommentPattern: RegExp,
  text: string,
): void {
  let current: TokenLike = chunk.node as unknown as TokenLike;
  for (;;) {
    const token = sourceCode.getTokenBefore(current as never, {
      includeComments: true,
    }) as TokenLike | null;
    if (!isCommentToken(token)) return;
    // Directly above the chunk, without a blank line in between:
    if (token.loc.end.line !== chunk.startLine - 1) return;
    // Alone on its line — no code in front of it:
    const before = sourceCode.getTokenBefore(token as never, {
      includeComments: true,
    }) as TokenLike | null;
    if (before !== null && before.loc.end.line === token.loc.start.line) return;
    // Pinned comments never attach (§5.5):
    if (pinnedCommentPattern.test(token.value)) return;
    // Comments at the very top of the file (license headers, @ts-nocheck,
    // shebang leftovers) never attach either (§5.5):
    if (isFileTop(text, token.range[0])) return;
    chunk.start = token.range[0];
    chunk.startLine = token.loc.start.line;
    current = token;
  }
}

/** At most one comment that starts on the line where the import ends (§5.1). */
function findTrailingComment(sourceCode: SourceCode, chunk: Chunk): TokenLike | null {
  const token = sourceCode.getTokenAfter(chunk.node as never, {
    includeComments: true,
  }) as TokenLike | null;
  if (isCommentToken(token) && token.loc.start.line === chunk.endLine) {
    return token;
  }
  return null;
}

/**
 * Build chunks for all import nodes: measure them and, when `moveComments` is
 * on, attach their comments. Unattached comments become block barriers.
 */
export function buildChunks(
  sourceCode: SourceCode,
  importNodes: ImportDeclaration[],
  options: ChunkOptions,
): Chunk[] {
  const text = sourceCode.text;
  const chunks = importNodes.map((node, index) => createChunk(node, index, text));
  const comments = sourceCode.ast.comments as Comment[];
  if (comments.length === 0) {
    // Fast path (§8.4): no comments, no attachment work at all.
    return chunks;
  }
  for (const chunk of chunks) {
    if (options.moveComments) {
      attachLeadingComments(sourceCode, chunk, options.pinnedCommentPattern, text);
      const trailing = findTrailingComment(sourceCode, chunk);
      if (trailing !== null) {
        chunk.end = trailing.range[1];
        chunk.endLine = trailing.loc.end.line;
      }
    } else if (findTrailingComment(sourceCode, chunk) !== null) {
      // moveComments: false — the import cannot move away from a comment that
      // shares its line, so the import is pinned in place.
      chunk.frozen = true;
    }
  }
  markCommentBarriers(chunks, comments);
  return chunks;
}

/**
 * Any comment that belongs to no chunk breaks the block between its two
 * neighbouring chunks (§5.2, §5.5). Chunks and comments are both ordered by
 * position, so one merge scan suffices.
 */
function markCommentBarriers(chunks: Chunk[], comments: Comment[]): void {
  let index = 0;
  for (const comment of comments) {
    const [commentStart, commentEnd] = comment.range as [number, number];
    while (index < chunks.length && (chunks[index] as Chunk).end <= commentStart) {
      index++;
    }
    if (index === chunks.length) return;
    const chunk = chunks[index] as Chunk;
    if (commentEnd <= chunk.start) {
      // The comment sits in the gap before `chunk` and belongs to no chunk.
      if (index > 0) chunk.barrierBefore = true;
    }
    // Otherwise the comment lies inside the chunk (attached, or part of the
    // import statement itself) and simply moves along with it.
  }
}

/**
 * Split chunks into blocks (§5.2). Sorting never crosses a block boundary.
 * `chunks` is never empty: the rule bails out earlier on fewer than two imports.
 */
export function groupIntoBlocks(chunks: Chunk[], groupByBlankLine: boolean): Chunk[][] {
  const blocks: Chunk[][] = [];
  let current: Chunk[] = [chunks[0] as Chunk];
  for (let i = 1; i < chunks.length; i++) {
    const chunk = chunks[i] as Chunk;
    const previous = chunks[i - 1] as Chunk;
    const breaks =
      chunk.barrierBefore ||
      previous.frozen ||
      chunk.frozen ||
      (groupByBlankLine && chunk.startLine - previous.endLine > 1);
    if (breaks) {
      blocks.push(current);
      current = [chunk];
    } else {
      current.push(chunk);
    }
  }
  blocks.push(current);
  return blocks;
}

/**
 * O(n) pre-check (§8.6): in a healthy codebase almost every block is already
 * sorted, so the sort and the fix-text concatenation are skipped entirely.
 */
export function isBlockSorted(
  block: Chunk[],
  comparator: Comparator,
  pinSideEffectImports: boolean,
): boolean {
  let previous: Chunk | null = null;
  for (const chunk of block) {
    if (pinSideEffectImports && chunk.isSideEffect) continue;
    if (previous !== null && comparator(previous, chunk) > 0) return false;
    previous = chunk;
  }
  return true;
}

/**
 * Sort a block. With `pinSideEffectImports` on, side-effect imports keep their
 * slot and the rest sorts around them (§6.2).
 */
export function sortBlock(
  block: Chunk[],
  comparator: Comparator,
  pinSideEffectImports: boolean,
): Chunk[] {
  if (!pinSideEffectImports) {
    return [...block].sort(comparator);
  }
  const movable = block.filter((chunk) => !chunk.isSideEffect).sort(comparator);
  let next = 0;
  return block.map((chunk) => (chunk.isSideEffect ? chunk : (movable[next++] as Chunk)));
}
