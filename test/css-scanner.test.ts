import { describe, expect, it } from 'vitest';
import { parseCss, type CssBlock, type CssStatement } from '../src/core/css.js';

function types(body: CssStatement[]): string[] {
  return body.map((statement) => statement.type);
}

describe('parseCss', () => {
  it('parses a simple rule with declarations', () => {
    const { ast, comments } = parseCss('.a {\n  color: red;\n  margin: 0;\n}\n');
    expect(types(ast.body)).toEqual(['Block']);
    const block = ast.body[0] as CssBlock;
    expect(types(block.body)).toEqual(['Declaration', 'Declaration']);
    expect(block.body[0]).toMatchObject({ property: 'color' });
    expect(block.body[1]).toMatchObject({ property: 'margin' });
    expect(comments).toEqual([]);
  });

  it('handles an empty stylesheet and an empty block', () => {
    expect(parseCss('').ast.body).toEqual([]);
    expect(parseCss('   \n\t ').ast.body).toEqual([]);
    const { ast } = parseCss('.a {}');
    expect(types((ast.body[0] as CssBlock).body)).toEqual([]);
  });

  it('classifies scss variables and blockless at-rules', () => {
    const { ast } = parseCss('.a { $x: 1; @include foo; color: red; }');
    const block = ast.body[0] as CssBlock;
    expect(types(block.body)).toEqual(['Variable', 'AtStatement', 'Declaration']);
  });

  it('classifies colon-less statements and broken property names as Raw', () => {
    const { ast } = parseCss('.a { foo; } color: red;');
    expect(types((ast.body[0] as CssBlock).body)).toEqual(['Raw']);
    // A stray close brace glues onto the next statement and poisons it:
    const stray = parseCss('} color: red;');
    expect(types(stray.ast.body)).toEqual(['Raw']);
  });

  it('parses top-level declarations (tolerated, even if invalid CSS)', () => {
    const { ast } = parseCss('color: red;\n--custom: 1px;\n');
    expect(types(ast.body)).toEqual(['Declaration', 'Declaration']);
    expect(ast.body[1]).toMatchObject({ property: '--custom' });
  });

  it('records block comments, including unterminated ones', () => {
    const { comments } = parseCss('/* one */ .a { color: /* two */ red; } /* three');
    expect(comments.map((comment) => comment.value.trim())).toEqual(['one', 'two', 'three']);
  });

  it('records scss line comments and strips a trailing CR', () => {
    const lf = parseCss('// note\n.a { color: red; }');
    expect(lf.comments[0]).toMatchObject({ value: ' note' });
    const crlf = parseCss('// note\r\n.a { color: red; }');
    expect(crlf.comments[0]).toMatchObject({ value: ' note' });
    const eof = parseCss('.a { color: red; }\n// last');
    expect(eof.comments[0]).toMatchObject({ value: ' last' });
  });

  it('does not treat // inside url() as a comment', () => {
    const { ast, comments } = parseCss('.a { background: url(https://example.com/i.png); }');
    expect(comments).toEqual([]);
    const block = ast.body[0] as CssBlock;
    expect(block.body[0]).toMatchObject({ type: 'Declaration', property: 'background' });
  });

  it('keeps semicolons and braces inside strings out of the structure', () => {
    const { ast } = parseCss('.a { content: "a;b{c}d"; color: red; }');
    const block = ast.body[0] as CssBlock;
    expect(types(block.body)).toEqual(['Declaration', 'Declaration']);
  });

  it('handles escapes and unterminated strings', () => {
    const escaped = parseCss(".a { content: 'a\\'b'; }");
    expect(types((escaped.ast.body[0] as CssBlock).body)).toEqual(['Declaration']);
    // Unterminated string stops at the newline instead of eating the file:
    const unterminatedLine = parseCss('.a { content: "oops\n  color: red;\n}');
    expect(unterminatedLine.ast.body.length).toBeGreaterThan(0);
    // Unterminated string at EOF:
    const unterminatedEof = parseCss('.a { content: "oops');
    expect(unterminatedEof.ast.body.length).toBe(1);
  });

  it('handles scss interpolation in properties and values', () => {
    const { ast } = parseCss('.a { #{$side}-margin: 1px; width: #{$w}; }');
    const block = ast.body[0] as CssBlock;
    expect(types(block.body)).toEqual(['Declaration', 'Declaration']);
    expect(block.body[0]).toMatchObject({ property: '#{$side}-margin' });
  });

  it('handles nested braces and strings inside interpolation, and unterminated interpolation', () => {
    const nested = parseCss('.a { width: #{map-get((a: {b: 1}), "x{y")}; }');
    expect(types((nested.ast.body[0] as CssBlock).body)).toEqual(['Declaration']);
    const unterminated = parseCss('.a { width: #{$w');
    expect(unterminated.ast.body.length).toBe(1);
  });

  it('keeps semicolons inside parentheses and brackets within one statement', () => {
    const { ast } = parseCss('.a { grid-template-columns: [a] repeat(2; 1fr); }');
    const block = ast.body[0] as CssBlock;
    expect(types(block.body)).toEqual(['Declaration']);
  });

  it('parses nested blocks recursively and tracks contentStart', () => {
    const source = '.a { color: red; &:hover { margin: 0; } }';
    const { ast } = parseCss(source);
    const outer = ast.body[0] as CssBlock;
    expect(types(outer.body)).toEqual(['Declaration', 'Block']);
    const inner = outer.body[1] as CssBlock;
    expect(types(inner.body)).toEqual(['Declaration']);
    expect(source.charAt(inner.contentStart - 1)).toBe('{');
  });

  it('tolerates an unterminated block at EOF', () => {
    const { ast } = parseCss('@media screen {\n  .a { color: red; }\n');
    const media = ast.body[0] as CssBlock;
    expect(types(media.body)).toEqual(['Block']);
  });

  it('finalizes a trailing declaration without a semicolon', () => {
    const inBlock = parseCss('.a { color: red }');
    expect(types((inBlock.ast.body[0] as CssBlock).body)).toEqual(['Declaration']);
    const atEof = parseCss('color: red');
    expect(types(atEof.ast.body)).toEqual(['Declaration']);
  });

  it('ignores empty statements', () => {
    const { ast } = parseCss('.a { ;; color: red; }');
    expect(types((ast.body[0] as CssBlock).body)).toEqual(['Declaration']);
  });

  it('tolerates a stray closing parenthesis at depth zero', () => {
    const { ast } = parseCss('.a { a: b); c: d; }');
    const block = ast.body[0] as CssBlock;
    expect(types(block.body)).toEqual(['Declaration', 'Declaration']);
  });

  it('handles a division slash that is not a comment', () => {
    const { ast } = parseCss('.a { font: 12px/1.5 sans-serif; }');
    expect(types((ast.body[0] as CssBlock).body)).toEqual(['Declaration']);
    // A lone slash at the very end of the file:
    expect(parseCss('.a { a: b }/').ast.body.length).toBe(2);
  });

  it('produces 1-based lines and 0-based columns', () => {
    const { ast } = parseCss('.a {\n  color: red;\n}\n');
    const block = ast.body[0] as CssBlock;
    expect(block.loc.start).toEqual({ line: 1, column: 0 });
    const declaration = block.body[0] as CssStatement;
    expect(declaration.loc.start).toEqual({ line: 2, column: 2 });
    expect(declaration.loc.end).toEqual({ line: 2, column: 13 });
  });
});
