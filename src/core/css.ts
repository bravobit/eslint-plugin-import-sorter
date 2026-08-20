/**
 * A tolerant, dependency-free scanner for CSS and SCSS. It only understands
 * the structure the sort-declarations rule needs — blocks, statements and
 * comments — and classifies everything it does not recognise as `Raw`, which
 * acts as a sort barrier. It never throws.
 */

export interface CssPosition {
  line: number;
  column: number;
}

export interface CssLocation {
  start: CssPosition;
  end: CssPosition;
}

interface CssNodeBase {
  range: [number, number];
  loc: CssLocation;
}

export interface CssComment extends CssNodeBase {
  type: 'Comment';
  value: string;
}

/** `property: value;` — the only statement kind that sorts. */
export interface CssDeclaration extends CssNodeBase {
  type: 'Declaration';
  /** Lowercased property name, used to detect duplicate-property fallbacks. */
  property: string;
}

/** `$name: value;` — SCSS variables are order-dependent and never move. */
export interface CssVariable extends CssNodeBase {
  type: 'Variable';
}

/** `@include foo;` and other blockless at-rules. */
export interface CssAtStatement extends CssNodeBase {
  type: 'AtStatement';
}

/** Anything unclassifiable. Acts as a barrier, is never touched. */
export interface CssRaw extends CssNodeBase {
  type: 'Raw';
}

/** A nested rule or at-rule with braces: prelude plus `{ body }`. */
export interface CssBlock extends CssNodeBase {
  type: 'Block';
  body: CssStatement[];
  /** Offset just after the opening brace — the boundary for comment attachment. */
  contentStart: number;
}

export type CssStatement = CssDeclaration | CssVariable | CssAtStatement | CssRaw | CssBlock;

export interface CssStyleSheet extends CssNodeBase {
  type: 'StyleSheet';
  body: CssStatement[];
}

export type CssNode = CssStyleSheet | CssStatement;

export interface CssParseResult {
  ast: CssStyleSheet;
  comments: CssComment[];
}

/** Valid starts for a property name: `color`, `-webkit-`, `--custom`, `#{$interp}`, `_hack`. */
const PROPERTY_START = /^(?:--|#\{|-?[a-z_])/i;

const SPACE = 32;
const TAB = 9;
const LF = 10;
const CR = 13;

function isWhitespaceCode(code: number): boolean {
  return code === SPACE || code === TAB || code === LF || code === CR;
}

export function parseCss(text: string): CssParseResult {
  const length = text.length;
  const comments: CssComment[] = [];

  // Line-start offsets for offset → location translation.
  const lineStarts = [0];
  for (let i = 0; i < length; i++) {
    if (text.charCodeAt(i) === LF) lineStarts.push(i + 1);
  }

  function positionAt(offset: number): CssPosition {
    let low = 0;
    let high = lineStarts.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if ((lineStarts[mid] as number) <= offset) {
        low = mid;
      } else {
        high = mid - 1;
      }
    }
    return { line: low + 1, column: offset - (lineStarts[low] as number) };
  }

  function locationOf(start: number, end: number): CssLocation {
    return { start: positionAt(start), end: positionAt(end) };
  }

  /** `text[i]` is a quote; returns the index after the closing quote. */
  function skipString(i: number): number {
    const quote = text.charCodeAt(i);
    let j = i + 1;
    while (j < length) {
      const code = text.charCodeAt(j);
      if (code === 92 /* backslash */) {
        j += 2;
      } else if (code === quote) {
        return j + 1;
      } else if (code === LF) {
        // CSS strings cannot span lines; stop rather than eat the file.
        return j;
      } else {
        j++;
      }
    }
    return length;
  }

  /** `text[i]` starts `/*`; records the comment, returns the index after it. */
  function skipBlockComment(i: number): number {
    const close = text.indexOf('*/', i + 2);
    const end = close === -1 ? length : close + 2;
    comments.push({
      type: 'Comment',
      range: [i, end],
      loc: locationOf(i, end),
      value: text.slice(i + 2, close === -1 ? length : close),
    });
    return end;
  }

  /** `text[i]` starts `//` (SCSS); records the comment, returns the index after it. */
  function skipLineComment(i: number): number {
    const newline = text.indexOf('\n', i);
    let end = newline === -1 ? length : newline;
    if (end > i && text.charCodeAt(end - 1) === CR) end--;
    comments.push({
      type: 'Comment',
      range: [i, end],
      loc: locationOf(i, end),
      value: text.slice(i + 2, end),
    });
    return end;
  }

  /** `text[i]` starts `#{` (SCSS interpolation); returns the index after `}`. */
  function skipInterpolation(i: number): number {
    let j = i + 2;
    let braces = 1;
    while (j < length) {
      const code = text.charCodeAt(j);
      if (code === 34 /* " */ || code === 39 /* ' */) {
        j = skipString(j);
      } else if (code === 123 /* { */) {
        braces++;
        j++;
      } else if (code === 125 /* } */) {
        braces--;
        if (braces === 0) return j + 1;
        j++;
      } else {
        j++;
      }
    }
    return length;
  }

  function classify(start: number, end: number): CssStatement {
    const range: [number, number] = [start, end];
    const loc = locationOf(start, end);
    const first = text.charCodeAt(start);
    if (first === 64 /* @ */) {
      return { type: 'AtStatement', range, loc };
    }
    if (first === 36 /* $ */) {
      return { type: 'Variable', range, loc };
    }
    const statement = text.slice(start, end);
    const colon = statement.indexOf(':');
    if (colon === -1) {
      return { type: 'Raw', range, loc };
    }
    const property = statement.slice(0, colon).trim();
    if (!PROPERTY_START.test(property)) {
      return { type: 'Raw', range, loc };
    }
    return { type: 'Declaration', range, loc, property: property.toLowerCase() };
  }

  /**
   * Parse the statements of one region. With `stopAtCloseBrace`, the region is
   * a block body and parsing ends at the matching `}`.
   */
  function parseRegion(
    start: number,
    stopAtCloseBrace: boolean,
  ): { body: CssStatement[]; end: number } {
    const body: CssStatement[] = [];
    let i = start;
    let pending = -1;
    let depth = 0;

    function finalizePending(upTo: number): void {
      let end = upTo;
      while (end > pending && isWhitespaceCode(text.charCodeAt(end - 1))) end--;
      body.push(classify(pending, end));
      pending = -1;
      depth = 0;
    }

    while (i < length) {
      const code = text.charCodeAt(i);

      if (pending === -1 && isWhitespaceCode(code)) {
        i++;
        continue;
      }
      if (code === 47 /* / */) {
        const next = text.charCodeAt(i + 1);
        if (next === 42 /* * */) {
          i = skipBlockComment(i);
          continue;
        }
        // `//` only counts as an SCSS comment outside parentheses, so that
        // unquoted urls like `url(https://…)` survive.
        if (next === 47 /* / */ && depth === 0) {
          i = skipLineComment(i);
          continue;
        }
      }
      if (code === 125 /* } */ && stopAtCloseBrace && depth === 0) {
        if (pending !== -1) finalizePending(i);
        return { body, end: i };
      }
      if (pending === -1) {
        // Empty statements (`;;`) are ignored entirely.
        if (code === 59 /* ; */) {
          i++;
          continue;
        }
        pending = i;
      }

      if (code === 34 /* " */ || code === 39 /* ' */) {
        i = skipString(i);
      } else if (code === 35 /* # */ && text.charCodeAt(i + 1) === 123 /* { */) {
        i = skipInterpolation(i);
      } else if (code === 40 /* ( */ || code === 91 /* [ */) {
        depth++;
        i++;
      } else if (code === 41 /* ) */ || code === 93 /* ] */) {
        if (depth > 0) depth--;
        i++;
      } else if (code === 123 /* { */ && depth === 0) {
        const inner = parseRegion(i + 1, true);
        const blockEnd = inner.end < length ? inner.end + 1 : length;
        body.push({
          type: 'Block',
          range: [pending, blockEnd],
          loc: locationOf(pending, blockEnd),
          body: inner.body,
          contentStart: i + 1,
        });
        i = blockEnd;
        pending = -1;
        depth = 0;
      } else if (code === 59 /* ; */ && depth === 0) {
        finalizePending(i + 1);
        i++;
      } else {
        i++;
      }
    }

    if (pending !== -1) finalizePending(length);
    return { body, end: length };
  }

  const { body } = parseRegion(0, false);
  return {
    ast: {
      type: 'StyleSheet',
      range: [0, length],
      loc: locationOf(0, length),
      body,
    },
    comments,
  };
}
