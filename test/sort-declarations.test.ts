import { Linter } from 'eslint';
import { describe, expect, it } from 'vitest';
import plugin from '../src/index.js';

const linter = new Linter();

function config(options: unknown[] = []): Linter.Config {
  return {
    files: ['**/*.scss'],
    plugins: { waterfall: plugin },
    language: 'waterfall/css',
    rules: { 'waterfall/sort-declarations': ['error', ...options] },
  } as Linter.Config;
}

function messages(code: string, options: unknown[] = []) {
  return linter.verify(code, config(options), 'test.scss');
}

function fix(code: string, options: unknown[] = []): string {
  const result = linter.verifyAndFix(code, config(options), 'test.scss');
  expect(result.messages).toEqual([]);
  return result.output;
}

describe('sort-declarations', () => {
  it('sorts declarations by line length, longest first, keeping indentation', () => {
    expect(fix('.a {\n  color: red;\n  background-color: pink;\n}\n')).toBe(
      '.a {\n  background-color: pink;\n  color: red;\n}\n',
    );
  });

  it('reports with the unsorted messageId on the first misplaced declaration', () => {
    const reported = messages('.a {\n  color: red;\n  background-color: pink;\n}\n');
    expect(reported).toHaveLength(1);
    expect(reported[0]?.messageId).toBe('unsorted');
    expect(reported[0]?.line).toBe(2);
  });

  it('leaves an already sorted block alone', () => {
    expect(messages('.a {\n  background-color: pink;\n  color: red;\n}\n')).toEqual([]);
  });

  it('keeps the original order on a length tie (stable)', () => {
    expect(messages('.a {\n  aa: 1;\n  bb: 2;\n}\n')).toEqual([]);
    expect(messages('.a {\n  bb: 2;\n  aa: 1;\n}\n')).toEqual([]);
  });

  it('needs at least two declarations', () => {
    expect(messages('.a {\n  color: red;\n}\n')).toEqual([]);
    expect(messages('.a {}\n')).toEqual([]);
    expect(messages('')).toEqual([]);
  });

  it('sorts nested blocks independently of their parents', () => {
    expect(
      fix('.a {\n  z: 1;\n  margin: 0;\n  &:hover {\n    y: 2;\n    padding: 0;\n  }\n}\n'),
    ).toBe('.a {\n  margin: 0;\n  z: 1;\n  &:hover {\n    padding: 0;\n    y: 2;\n  }\n}\n');
  });

  it('sorts top-level declarations too', () => {
    expect(fix('a: 1;\nbbbb: 2;\n')).toBe('bbbb: 2;\na: 1;\n');
  });

  it('treats a blank line as a group boundary', () => {
    expect(fix('.a {\n  a: 1;\n  bbbb: 2;\n\n  c: 3;\n  dddd: 4;\n}\n')).toBe(
      '.a {\n  bbbb: 2;\n  a: 1;\n\n  dddd: 4;\n  c: 3;\n}\n',
    );
  });

  it('treats @include and scss variables as barriers that stay put', () => {
    expect(messages('.a {\n  a: 1;\n  @include foo;\n  bbbb: 2;\n}\n')).toEqual([]);
    expect(messages('.a {\n  a: 1;\n  $x: 1;\n  bbbb: 2;\n}\n')).toEqual([]);
    expect(fix('.a {\n  a: 1;\n  cc: 2;\n  @include foo;\n  d: 3;\n  eeee: 4;\n}\n')).toBe(
      '.a {\n  cc: 2;\n  a: 1;\n  @include foo;\n  eeee: 4;\n  d: 3;\n}\n',
    );
  });

  it('treats Raw statements as barriers', () => {
    expect(messages('.a {\n  a: 1;\n  oops!!;\n  bbbb: 2;\n}\n')).toEqual([]);
  });

  it('never reorders duplicate properties (cascade fallbacks)', () => {
    expect(
      messages('.a {\n  display: -webkit-box;\n  display: flex;\n  z-index: 1000000000;\n}\n'),
    ).toEqual([]);
  });

  it('moves leading comments along with their declaration', () => {
    expect(fix('.a {\n  a: 1;\n  /* note */\n  bbbb: 2;\n}\n')).toBe(
      '.a {\n  /* note */\n  bbbb: 2;\n  a: 1;\n}\n',
    );
  });

  it('moves a whole stack of leading comments along', () => {
    expect(fix('.a {\n  a: 1;\n  // one\n  // two\n  bbbb: 2;\n}\n')).toBe(
      '.a {\n  // one\n  // two\n  bbbb: 2;\n  a: 1;\n}\n',
    );
  });

  it('moves a trailing comment along with its declaration', () => {
    expect(fix('.a {\n  a: 1; // keep\n  bbbb: 2;\n}\n')).toBe(
      '.a {\n  bbbb: 2;\n  a: 1; // keep\n}\n',
    );
  });

  it('does not attach a comment that has code before it on its line', () => {
    // The comment trails the first declaration, so the second declaration
    // starts a chunk of its own and both still sort.
    expect(fix('.a {\n  a: 1; /* of a */\n  bbbb: 2;\n}\n')).toBe(
      '.a {\n  bbbb: 2;\n  a: 1; /* of a */\n}\n',
    );
  });

  it('a second same-line comment belongs to no chunk and breaks the run', () => {
    expect(messages('.a {\n  a: 1; /* one */ /* two */\n  bbbb: 2;\n}\n')).toEqual([]);
  });

  it('pinned comments stay put and break the run', () => {
    expect(
      messages('.a {\n  a: 1;\n  /* stylelint-disable-next-line foo */\n  bbbb: 2;\n}\n'),
    ).toEqual([]);
    expect(
      messages('.a {\n  a: 1;\n  /* prettier-ignore */\n  bbbb: 2;\n}\n'),
    ).toEqual([]);
  });

  it('supports a custom pinnedCommentPattern', () => {
    const code = '.a {\n  a: 1;\n  /* KEEP-HERE */\n  bbbb: 2;\n}\n';
    expect(messages(code, [{ pinnedCommentPattern: 'KEEP-HERE' }])).toEqual([]);
    // Without the option the comment simply moves along:
    expect(fix(code)).toBe('.a {\n  /* KEEP-HERE */\n  bbbb: 2;\n  a: 1;\n}\n');
  });

  it('a comment directly above a declaration but preceded by a blank line breaks the run', () => {
    expect(messages('.a {\n  a: 1;\n\n  /* loose */\n  bbbb: 2;\n}\n')).toEqual([]);
  });

  it('measures multiline declarations as one line and preserves their form', () => {
    expect(
      fix('.a {\n  z: 1;\n  grid-template-columns:\n    1fr\n    2fr;\n}\n'),
    ).toBe('.a {\n  grid-template-columns:\n    1fr\n    2fr;\n  z: 1;\n}\n');
  });

  it('adds a semicolon when a semicolon-less declaration moves up', () => {
    expect(fix('.a {\n  a: 1;\n  background-color: pink\n}\n')).toBe(
      '.a {\n  background-color: pink;\n  a: 1;\n}\n',
    );
  });

  it('keeps CRLF files CRLF', () => {
    expect(fix('.a {\r\n  a: 1;\r\n  bbbb: 2;\r\n}\r\n')).toBe(
      '.a {\r\n  bbbb: 2;\r\n  a: 1;\r\n}\r\n',
    );
  });

  it('sorts custom properties along with normal declarations', () => {
    expect(fix('.a {\n  a: 1;\n  --long-custom-property: 2;\n}\n')).toBe(
      '.a {\n  --long-custom-property: 2;\n  a: 1;\n}\n',
    );
  });

  it('leaves urls with double slashes intact', () => {
    expect(fix('.a {\n  a: 1;\n  background: url(https://example.com/i.png);\n}\n')).toBe(
      '.a {\n  background: url(https://example.com/i.png);\n  a: 1;\n}\n',
    );
  });

  it('sorts interpolated scss properties', () => {
    expect(fix('.a {\n  a: 1;\n  #{$side}-margin: 10px;\n}\n')).toBe(
      '.a {\n  #{$side}-margin: 10px;\n  a: 1;\n}\n',
    );
  });
});
