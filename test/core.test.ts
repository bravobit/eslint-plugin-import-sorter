import { describe, expect, it } from 'vitest';
import { createComparator, type Sortable } from '../src/core/compare.js';
import { findFromPosition, toSingleLine } from '../src/core/measure.js';
import { detectLineEnding } from '../src/core/newline.js';

describe('detectLineEnding', () => {
  it('detects LF', () => {
    expect(detectLineEnding("import 'a';\nimport 'b';\n")).toBe('\n');
  });

  it('detects CRLF', () => {
    expect(detectLineEnding("import 'a';\r\nimport 'b';\r\n")).toBe('\r\n');
  });

  it('defaults to LF without any newline', () => {
    expect(detectLineEnding("import 'a';")).toBe('\n');
  });

  it('defaults to LF when the file starts with a newline', () => {
    expect(detectLineEnding("\nimport 'a';")).toBe('\n');
  });
});

describe('toSingleLine', () => {
  it('collapses a multiline import to one line', () => {
    expect(toSingleLine("import {\n  a,\n  b\n} from 'x';")).toBe("import { a, b } from 'x';");
  });

  it('collapses runs of spaces and tabs', () => {
    expect(toSingleLine("import   {\ta }  from 'x';")).toBe("import { a } from 'x';");
  });

  it('trims surrounding whitespace', () => {
    expect(toSingleLine("  import { a } from 'x';  ")).toBe("import { a } from 'x';");
  });
});

describe('findFromPosition', () => {
  it('finds the from keyword', () => {
    expect(findFromPosition("import { a } from 'x';")).toBe(12);
  });

  it('uses the last occurrence so {fromEvent} does not mislead it', () => {
    const text = "import { fromEvent } from 'rxjs';";
    expect(findFromPosition(text)).toBe(text.lastIndexOf(' from '));
    expect(findFromPosition(text)).toBe(20);
  });

  it('returns -1 for side-effect imports', () => {
    expect(findFromPosition("import 'zone.js';")).toBe(-1);
  });
});

describe('createComparator', () => {
  const item = (length: number, fromPosition: number, index: number): Sortable => ({
    length,
    fromPosition,
    index,
  });

  it('sorts longest first when descending', () => {
    const compare = createComparator(true);
    expect(compare(item(10, 0, 0), item(20, 0, 1))).toBeGreaterThan(0);
    expect(compare(item(20, 0, 0), item(10, 0, 1))).toBeLessThan(0);
  });

  it('sorts shortest first when ascending', () => {
    const compare = createComparator(false);
    expect(compare(item(10, 0, 0), item(20, 0, 1))).toBeLessThan(0);
    expect(compare(item(20, 0, 0), item(10, 0, 1))).toBeGreaterThan(0);
  });

  it('breaks length ties on the from position, furthest right first when descending', () => {
    const compare = createComparator(true);
    expect(compare(item(10, 17, 0), item(10, 14, 1))).toBeLessThan(0);
    expect(compare(item(10, 14, 0), item(10, 17, 1))).toBeGreaterThan(0);
  });

  it('flips the from tiebreaker when ascending', () => {
    const compare = createComparator(false);
    expect(compare(item(10, 14, 0), item(10, 17, 1))).toBeLessThan(0);
  });

  it('keeps the original order on a full tie (stable)', () => {
    const compare = createComparator(true);
    expect(compare(item(10, 14, 0), item(10, 14, 1))).toBeLessThan(0);
    expect(compare(item(10, 14, 1), item(10, 14, 0))).toBeGreaterThan(0);
  });
});
