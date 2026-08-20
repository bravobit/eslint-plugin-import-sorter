import type { File, Language, OkParseResult, ParseResult } from '@eslint/core';
import type { CssComment, CssLocation, CssNode, CssStyleSheet } from './core/css.js';
import { parseCss } from './core/css.js';

interface RangedNode {
  range: [number, number];
  loc: CssLocation;
}

interface VisitStep {
  kind: 1;
  target: CssNode;
  phase: 1 | 2;
  /** ESLint spreads `args` into the visitor call, so the node goes in here. */
  args: [CssNode];
}

interface CssDirective {
  type: 'disable' | 'enable' | 'disable-line' | 'disable-next-line';
  node: CssComment;
  value: string;
  justification: string;
}

const VISITOR_KEYS: Record<string, string[]> = {
  StyleSheet: ['body'],
  Block: ['body'],
  Declaration: [],
  Variable: [],
  AtStatement: [],
  Raw: [],
};

const DIRECTIVE_PATTERN = /^\s*(eslint-(?:disable-next-line|disable-line|disable|enable))(?:\s+|$)/;

/**
 * The SourceCode object ESLint hands to rules for `waterfall/css` files.
 * Implements the TextSourceCode contract from `@eslint/core`.
 */
export class CssSourceCode {
  readonly text: string;
  readonly ast: CssStyleSheet;
  readonly comments: CssComment[];
  readonly visitorKeys = VISITOR_KEYS;
  #steps: VisitStep[] | null = null;

  constructor(text: string, ast: CssStyleSheet, comments: CssComment[]) {
    this.text = text;
    this.ast = ast;
    this.comments = comments;
  }

  getRange(node: RangedNode): [number, number] {
    return node.range;
  }

  getLoc(node: RangedNode): CssLocation {
    return node.loc;
  }

  traverse(): Iterable<VisitStep> {
    if (this.#steps !== null) return this.#steps;
    const steps: VisitStep[] = [];
    const visit = (node: CssNode): void => {
      steps.push({ kind: 1, target: node, phase: 1, args: [node] });
      if (node.type === 'StyleSheet' || node.type === 'Block') {
        for (const child of node.body) visit(child);
      }
      steps.push({ kind: 1, target: node, phase: 2, args: [node] });
    };
    visit(this.ast);
    this.#steps = steps;
    return steps;
  }

  getInlineConfigNodes(): CssComment[] {
    return [];
  }

  /** Makes `eslint-disable`-style comments work inside CSS files. */
  getDisableDirectives(): { directives: CssDirective[]; problems: never[] } {
    const directives: CssDirective[] = [];
    for (const comment of this.comments) {
      const match = DIRECTIVE_PATTERN.exec(comment.value);
      if (match === null) continue;
      const type = (match[1] as string).slice('eslint-'.length) as CssDirective['type'];
      const rest = comment.value.slice((match[0] as string).length);
      const separator = rest.indexOf('--');
      const value = (separator === -1 ? rest : rest.slice(0, separator)).trim();
      const justification = separator === -1 ? '' : rest.slice(separator + 2).trim();
      directives.push({ type, node: comment, value, justification });
    }
    return { directives, problems: [] };
  }
}

/**
 * The `waterfall/css` language: a tolerant scanner for CSS and SCSS files.
 * Configure it with `language: 'waterfall/css'` on css and scss file globs.
 */
export const cssLanguage: Language = {
  fileType: 'text',
  lineStart: 1,
  columnStart: 0,
  nodeTypeKey: 'type',
  visitorKeys: VISITOR_KEYS,

  validateLanguageOptions(): void {
    // The language has no options.
  },

  parse(file: File): ParseResult<CssStyleSheet> {
    // The scanner is tolerant and never fails: unrecognised text becomes Raw
    // statements that the rule treats as barriers.
    const { ast, comments } = parseCss(file.body as string);
    return { ok: true, ast, comments };
  },

  createSourceCode(file: File, input: OkParseResult): CssSourceCode {
    return new CssSourceCode(
      file.body as string,
      input.ast as CssStyleSheet,
      (input as { comments?: CssComment[] }).comments ?? [],
    );
  },
};
