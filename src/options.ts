import type { Rule } from 'eslint';
import type { SortDeclarationsOptions, SortImportsOptions } from './types.js';

type Schema = NonNullable<Rule.RuleMetaData['schema']>;

export const sortImportsSchema: Schema = [
  {
    type: 'object',
    properties: {
      pinSideEffectImports: { type: 'boolean' },
      pinnedCommentPattern: { type: 'string' },
    },
    additionalProperties: false,
  },
];

export const sortDeclarationsSchema: Schema = [
  {
    type: 'object',
    properties: {
      pinnedCommentPattern: { type: 'string' },
    },
    additionalProperties: false,
  },
];

/**
 * Comments that never attach to a statement and always break a block.
 * Compiled once at module level. ESLint/stylelint directives must appear at
 * the start of the comment; tool pragmas may appear anywhere in it.
 */
const BUILTIN_PINNED_PATTERN =
  /^\s*(?:eslint-(?:disable|enable|env)\b|stylelint-(?:disable|enable)\b|globals?\s)|@ts-|@license|@preserve|@vitest-environment|@jsx|prettier-ignore|istanbul ignore|c8 ignore|v8 ignore|webpackChunkName/;

const pinnedPatternCache = new Map<string, RegExp>();

export function resolvePinnedPattern(extra: string | undefined): RegExp {
  if (extra === undefined) return BUILTIN_PINNED_PATTERN;
  let compiled = pinnedPatternCache.get(extra);
  if (compiled === undefined) {
    compiled = new RegExp(`${BUILTIN_PINNED_PATTERN.source}|${extra}`);
    pinnedPatternCache.set(extra, compiled);
  }
  return compiled;
}

export interface ResolvedSortImportsOptions {
  pinSideEffectImports: boolean;
  pinnedCommentPattern: RegExp;
}

/**
 * Defaults are resolved by hand instead of via `meta.defaultOptions`, so the
 * peer range can stay at ESLint 9.15+.
 */
export function resolveSortImportsOptions(
  options: readonly unknown[],
): ResolvedSortImportsOptions {
  const raw = (options[0] ?? {}) as SortImportsOptions;
  return {
    pinSideEffectImports: raw.pinSideEffectImports ?? true,
    pinnedCommentPattern: resolvePinnedPattern(raw.pinnedCommentPattern),
  };
}

export function resolveSortDeclarationsOptions(options: readonly unknown[]): {
  pinnedCommentPattern: RegExp;
} {
  const raw = (options[0] ?? {}) as SortDeclarationsOptions;
  return {
    pinnedCommentPattern: resolvePinnedPattern(raw.pinnedCommentPattern),
  };
}
