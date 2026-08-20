import type { Rule } from 'eslint';
import type { CssBlock, CssComment, CssDeclaration, CssStatement, CssStyleSheet } from '../core/css.js';
import type { CssSourceCode } from '../css-language.js';
import { toSingleLine } from '../core/measure.js';
import { detectLineEnding } from '../core/newline.js';
import { resolveSortDeclarationsOptions, sortDeclarationsSchema } from '../options.js';

interface DeclarationChunk {
  readonly node: CssDeclaration;
  readonly index: number;
  /** Length of the declaration as if it were written on one line. */
  readonly length: number;
  /** Offset of the first `:` in the single-line text — lazy, only read on ties. */
  readonly colonPosition: number;
  /** Range start, including attached leading comments. */
  start: number;
  /** Range end, including the attached trailing comment. */
  end: number;
  startLine: number;
  endLine: number;
  /** Column of `start`, to recover the indentation before the chunk. */
  startColumn: number;
  /** Whether the declaration itself ends in a semicolon. */
  readonly hasSemicolon: boolean;
}

/**
 * Unlike imports, declarations cascade from short to long: shortest first.
 * Length ties break on the position of the `:` — furthest left first, so the
 * shortest property name wins (the mirror image of the imports `from`
 * tiebreaker) — and full ties keep their original order.
 */
function compareChunks(a: DeclarationChunk, b: DeclarationChunk): number {
  if (a.length !== b.length) {
    return a.length - b.length;
  }
  const aColon = a.colonPosition;
  const bColon = b.colonPosition;
  if (aColon !== bColon) {
    return aColon - bColon;
  }
  return a.index - b.index;
}

const sortDeclarations: Rule.RuleModule = {
  meta: {
    type: 'layout',
    docs: {
      description: 'Sort CSS/SCSS declarations by line length, shortest first.',
      url: 'https://github.com/bravobit/eslint-plugin-waterfall/blob/main/docs/rules/sort-declarations.md',
    },
    fixable: 'code',
    schema: sortDeclarationsSchema,
    messages: {
      unsorted: 'Declarations should be sorted by line length, shortest first.',
    },
  },

  create(context) {
    const { pinnedCommentPattern } = resolveSortDeclarationsOptions(context.options);
    const sourceCode = context.sourceCode as unknown as CssSourceCode;
    const text = sourceCode.text;
    const comments = sourceCode.comments;
    let lineEnding: string | null = null;

    /** Rightmost comment that ends at or before `position` and starts at or after `lowerBound`. */
    function lastCommentBefore(position: number, lowerBound: number): CssComment | null {
      let low = 0;
      let high = comments.length - 1;
      let found = -1;
      while (low <= high) {
        const mid = (low + high) >> 1;
        if ((comments[mid] as CssComment).range[1] <= position) {
          found = mid;
          low = mid + 1;
        } else {
          high = mid - 1;
        }
      }
      if (found === -1) return null;
      const comment = comments[found] as CssComment;
      return comment.range[0] >= lowerBound ? comment : null;
    }

    /** Leftmost comment that starts at or after `position`. */
    function firstCommentAfter(position: number): CssComment | null {
      let low = 0;
      let high = comments.length - 1;
      let found = -1;
      while (low <= high) {
        const mid = (low + high) >> 1;
        if ((comments[mid] as CssComment).range[0] >= position) {
          found = mid;
          high = mid - 1;
        } else {
          low = mid + 1;
        }
      }
      return found === -1 ? null : (comments[found] as CssComment);
    }

    function isBlankBetween(from: number, to: number): boolean {
      for (let i = from; i < to; i++) {
        const code = text.charCodeAt(i);
        if (code !== 32 && code !== 9) return false;
      }
      return true;
    }

    function createChunk(node: CssDeclaration, index: number): DeclarationChunk {
      const [start, end] = node.range;
      let singleLine: string | null = null;
      let length: number;
      if (node.loc.start.line === node.loc.end.line) {
        length = end - start;
      } else {
        singleLine = toSingleLine(text.slice(start, end));
        length = singleLine.length;
      }
      let colonPosition: number | undefined;
      return {
        node,
        index,
        length,
        start,
        end,
        startLine: node.loc.start.line,
        endLine: node.loc.end.line,
        startColumn: node.loc.start.column,
        hasSemicolon: text.charCodeAt(end - 1) === 59 /* ; */,
        // Lazy and memoized: only computed when two lengths tie.
        get colonPosition(): number {
          if (colonPosition === undefined) {
            singleLine ??= text.slice(start, end);
            colonPosition = singleLine.indexOf(':');
          }
          return colonPosition;
        },
      };
    }

    /** Pull in comments directly above the chunk, on their own line, not pinned. */
    function attachLeadingComments(chunk: DeclarationChunk, lowerBound: number): void {
      for (;;) {
        const comment = lastCommentBefore(chunk.start, lowerBound);
        if (comment === null) return;
        if (comment.loc.end.line !== chunk.startLine - 1) return;
        const lineStart = comment.range[0] - comment.loc.start.column;
        if (!isBlankBetween(lineStart, comment.range[0])) return;
        if (pinnedCommentPattern.test(comment.value)) return;
        chunk.start = comment.range[0];
        chunk.startLine = comment.loc.start.line;
        chunk.startColumn = comment.loc.start.column;
      }
    }

    /** At most one comment that starts on the declaration's last line. */
    function attachTrailingComment(chunk: DeclarationChunk, upperBound: number): void {
      const comment = firstCommentAfter(chunk.end);
      if (
        comment !== null &&
        comment.range[0] < upperBound &&
        comment.loc.start.line === chunk.endLine
      ) {
        chunk.end = comment.range[1];
        chunk.endLine = comment.loc.end.line;
      }
    }

    /** The text of a chunk in its new slot; non-final slots need a semicolon. */
    function chunkText(chunk: DeclarationChunk, isLastSlot: boolean): string {
      const slice = text.slice(chunk.start, chunk.end);
      if (chunk.hasSemicolon || isLastSlot) return slice;
      const at = chunk.node.range[1] - chunk.start;
      return `${slice.slice(0, at)};${slice.slice(at)}`;
    }

    function reportRun(run: DeclarationChunk[]): void {
      // Duplicate properties are cascade fallbacks
      // (`display: -webkit-box; display: flex;`) — their order is meaningful,
      // so the whole run is left alone.
      const properties = new Set<string>();
      for (const chunk of run) {
        if (properties.has(chunk.node.property)) return;
        properties.add(chunk.node.property);
      }

      let sorted = true;
      for (let i = 1; i < run.length; i++) {
        if (compareChunks(run[i - 1] as DeclarationChunk, run[i] as DeclarationChunk) > 0) {
          sorted = false;
          break;
        }
      }
      if (sorted) return;

      const result = [...run].sort(compareChunks);
      let mismatch = 0;
      while (run[mismatch] === result[mismatch]) mismatch++;

      lineEnding ??= detectLineEnding(text);
      const last = run.length - 1;
      let fixedText = chunkText(result[0] as DeclarationChunk, last === 0);
      for (let slot = 1; slot <= last; slot++) {
        const original = run[slot] as DeclarationChunk;
        const indent = text.slice(original.start - original.startColumn, original.start);
        fixedText += lineEnding + indent + chunkText(result[slot] as DeclarationChunk, slot === last);
      }

      const runStart = (run[0] as DeclarationChunk).start;
      const runEnd = (run[last] as DeclarationChunk).end;
      context.report({
        node: (run[mismatch] as DeclarationChunk).node as never,
        messageId: 'unsorted',
        fix: (fixer) => fixer.replaceTextRange([runStart, runEnd], fixedText),
      });
    }

    /**
     * Walk one block body: consecutive declarations form runs, and every
     * other statement, blank line or unattached comment ends the current run.
     */
    function processBody(body: CssStatement[], contentStart: number): void {
      let run: DeclarationChunk[] = [];
      let previous: DeclarationChunk | null = null;
      let boundary = contentStart;

      const flush = (): void => {
        if (run.length > 1) reportRun(run);
        run = [];
      };

      for (let i = 0; i < body.length; i++) {
        const statement = body[i] as CssStatement;
        if (statement.type !== 'Declaration') {
          flush();
          previous = null;
          boundary = statement.range[1];
          continue;
        }

        const chunk = createChunk(statement, i);
        attachLeadingComments(chunk, boundary);
        const next = body[i + 1];
        attachTrailingComment(chunk, next === undefined ? text.length : next.range[0]);

        if (previous !== null) {
          const gapComment = firstCommentAfter(previous.end);
          const unattachedComment =
            gapComment !== null && gapComment.range[1] <= chunk.start;
          if (unattachedComment || chunk.startLine - previous.endLine > 1) {
            flush();
          }
        }
        run.push(chunk);
        previous = chunk;
        boundary = chunk.end;
      }
      flush();
    }

    return {
      StyleSheet(node: unknown) {
        processBody((node as CssStyleSheet).body, 0);
      },
      Block(node: unknown) {
        const block = node as CssBlock;
        processBody(block.body, block.contentStart);
      },
    } as unknown as Rule.RuleListener;
  },
};

export default sortDeclarations;
