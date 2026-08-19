import type { Rule } from 'eslint';
import type { SortImportsOptions, SortNamedImportsOptions } from './types.js';

type Schema = NonNullable<Rule.RuleMetaData['schema']>;

export const sortImportsSchema: Schema = [
  {
    type: 'object',
    properties: {
      order: { enum: ['desc', 'asc'] },
      groupByBlankLine: { type: 'boolean' },
      pinSideEffectImports: { type: 'boolean' },
      moveComments: { type: 'boolean' },
      pinnedCommentPattern: { type: 'string' },
      minimumImports: { type: 'integer', minimum: 2 },
    },
    additionalProperties: false,
  },
];

export const sortNamedImportsSchema: Schema = [
  {
    type: 'object',
    properties: {
      order: { enum: ['desc', 'asc'] },
    },
    additionalProperties: false,
  },
];

/**
 * Comments that never attach to an import and always break a block (§5.5).
 * Compiled once at module level (§8.7). ESLint directives must appear at the
 * start of the comment; tool pragmas may appear anywhere in it.
 */
const BUILTIN_PINNED_PATTERN =
  /^\s*(?:eslint-(?:disable|enable|env)\b|globals?\s)|@ts-|@license|@preserve|@vitest-environment|@jsx|prettier-ignore|istanbul ignore|c8 ignore|v8 ignore|webpackChunkName/;

const pinnedPatternCache = new Map<string, RegExp>();

function resolvePinnedPattern(extra: string | undefined): RegExp {
  if (extra === undefined) return BUILTIN_PINNED_PATTERN;
  let compiled = pinnedPatternCache.get(extra);
  if (compiled === undefined) {
    compiled = new RegExp(`${BUILTIN_PINNED_PATTERN.source}|${extra}`);
    pinnedPatternCache.set(extra, compiled);
  }
  return compiled;
}

export interface ResolvedSortImportsOptions {
  descending: boolean;
  groupByBlankLine: boolean;
  pinSideEffectImports: boolean;
  moveComments: boolean;
  pinnedCommentPattern: RegExp;
  minimumImports: number;
}

/**
 * Defaults are resolved by hand instead of via `meta.defaultOptions`, so the
 * peer range can stay at ESLint 9.15+ (§6.2).
 */
export function resolveSortImportsOptions(
  options: readonly unknown[],
): ResolvedSortImportsOptions {
  const raw = (options[0] ?? {}) as SortImportsOptions;
  return {
    descending: (raw.order ?? 'desc') === 'desc',
    groupByBlankLine: raw.groupByBlankLine ?? true,
    pinSideEffectImports: raw.pinSideEffectImports ?? true,
    moveComments: raw.moveComments ?? true,
    pinnedCommentPattern: resolvePinnedPattern(raw.pinnedCommentPattern),
    minimumImports: raw.minimumImports ?? 2,
  };
}

export function resolveSortNamedImportsOptions(options: readonly unknown[]): {
  descending: boolean;
} {
  const raw = (options[0] ?? {}) as SortNamedImportsOptions;
  return { descending: (raw.order ?? 'desc') === 'desc' };
}
