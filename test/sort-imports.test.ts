import type { Linter } from 'eslint';
import { run } from 'eslint-vitest-rule-tester';
import { describe } from 'vitest';
import * as tsParser from '@typescript-eslint/parser';
import rule from '../src/rules/sort-imports.js';

// Reference lines with known lengths, used throughout the cases:
const A22 = "import { a } from 'x';"; // length 22, from at 12
const C22 = "import { c } from 'z';"; // length 22, from at 12
const E22 = "import { e } from 'v';"; // length 22, from at 12
const B28 = "import { bbbb } from 'yyyy';"; // length 28, from at 15
const D28 = "import { dddd } from 'wwww';"; // length 28, from at 15
// Equal length (27), different from positions:
const FROM_LEFT = "import { abc } from 'ffff';"; // from at 14
const FROM_RIGHT = "import { abcdef } from 'f';"; // from at 17
// Equal length (24) and equal from position (13):
const TIE_ONE = "import { aa } from 'x1';";
const TIE_TWO = "import { bb } from 'x2';";

const parsers: { parserName: string; languageOptions: Linter.Config['languageOptions'] }[] = [
  {
    parserName: 'espree',
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
  },
  {
    parserName: 'typescript-eslint',
    languageOptions: {
      parser: tsParser as Linter.Parser,
      ecmaVersion: 'latest',
      sourceType: 'module',
    },
  },
];

describe.each(parsers)('sort-imports ($parserName)', ({ parserName, languageOptions }) => {
  void run({
    name: 'sort-imports',
    rule,
    languageOptions,
    // ESLint 10 flags the unused `no-console` disable below by default;
    // that linter message is not part of what these cases assert.
    configs: { linterOptions: { reportUnusedDisableDirectives: false } },

    valid: [
      // file without imports, and an empty file
      'const x = 1;',
      '',
      // a single import
      A22,
      // already sorted, longest on top
      [B28, A22].join('\n'),
      // equal length and equal from position keeps original order
      [TIE_ONE, TIE_TWO].join('\n'),
      [TIE_TWO, TIE_ONE].join('\n'),
      // equal length, from furthest right on top
      [FROM_RIGHT, FROM_LEFT].join('\n'),
      // separately sorted groups around a blank line
      [B28, A22, '', D28, C22].join('\n'),
      // pinned side-effect import between sorted imports
      [B28, "import 'polyfill';", A22].join('\n'),
      // a loose comment breaks the block even when blank lines do not
      {
        code: [A22, '', '// loose note', '', B28].join('\n'),
        options: [{ groupByBlankLine: false }],
      },
      // moveComments false — a comment between imports breaks the block
      {
        code: [A22, '// note', B28].join('\n'),
        options: [{ moveComments: false }],
      },
      // moveComments false — a trailing comment pins its import in place
      {
        code: [`${A22} // stay`, B28].join('\n'),
        options: [{ moveComments: false }],
      },
      // ascending order
      {
        code: [A22, B28].join('\n'),
        options: [{ order: 'asc' }],
      },
      // fewer imports than minimumImports stays silent
      {
        code: [A22, C22, E22, B28].join('\n'),
        options: [{ minimumImports: 5 }],
      },
      // custom pinnedCommentPattern pins the comment and breaks the block
      {
        code: [A22, '// KEEP-HERE', B28].join('\n'),
        options: [{ pinnedCommentPattern: 'KEEP-HERE' }],
      },
      // same pattern again (exercises the compiled-pattern cache)
      {
        code: [C22, '// KEEP-HERE', D28].join('\n'),
        options: [{ pinnedCommentPattern: 'KEEP-HERE' }],
      },
      // file-level disable silences the rule — proves the report never
      // lands on Program; the tester registers the rule under this id
      ['/* eslint-disable rule-to-test/sort-imports */', A22, B28].join('\n'),
    ],

    invalid: [
      // two imports, wrong order
      {
        code: [A22, B28].join('\n'),
        output: [B28, A22].join('\n'),
        errors: [{ messageId: 'unsorted' }],
      },
      // equal length — from furthest right wins
      {
        code: [FROM_LEFT, FROM_RIGHT].join('\n'),
        output: [FROM_RIGHT, FROM_LEFT].join('\n'),
        errors: [{ messageId: 'unsorted' }],
      },
      // full ties keep their original order while others move
      {
        code: [TIE_ONE, TIE_TWO, B28].join('\n'),
        output: [B28, TIE_ONE, TIE_TWO].join('\n'),
        errors: [{ messageId: 'unsorted' }],
      },
      // blank line splits into two blocks, both sorted, blank line stays
      {
        code: [A22, B28, '', C22, D28].join('\n'),
        output: [B28, A22, '', D28, C22].join('\n'),
        errors: [{ messageId: 'unsorted' }, { messageId: 'unsorted' }],
      },
      // groupByBlankLine false merges everything and drops the blank line
      {
        code: [A22, B28, '', C22, D28].join('\n'),
        output: [B28, D28, A22, C22].join('\n'),
        options: [{ groupByBlankLine: false }],
        errors: [{ messageId: 'unsorted' }],
      },
      // side-effect import keeps its slot, the rest sorts around it
      {
        code: [A22, "import 'polyfill';", B28].join('\n'),
        output: [B28, "import 'polyfill';", A22].join('\n'),
        errors: [{ messageId: 'unsorted' }],
      },
      // pinSideEffectImports false sorts side-effect imports by length
      {
        code: ["import 'polyfill';", A22].join('\n'),
        output: [A22, "import 'polyfill';"].join('\n'),
        options: [{ pinSideEffectImports: false }],
        errors: [{ messageId: 'unsorted' }],
      },
      // on a length tie the side-effect import (from = -1) sinks below
      {
        code: ["import 'aaaaaaaaaaaaaa';", TIE_ONE].join('\n'),
        output: [TIE_ONE, "import 'aaaaaaaaaaaaaa';"].join('\n'),
        options: [{ pinSideEffectImports: false }],
        errors: [{ messageId: 'unsorted' }],
      },
      // leading comments move with their import
      {
        code: [A22, '// note about b', B28].join('\n'),
        output: ['// note about b', B28, A22].join('\n'),
        errors: [{ messageId: 'unsorted' }],
      },
      // a whole stack of leading comments moves along
      {
        code: [A22, '// one', '// two', B28].join('\n'),
        output: ['// one', '// two', B28, A22].join('\n'),
        errors: [{ messageId: 'unsorted' }],
      },
      // trailing comment moves with its import
      {
        code: [`${A22} // keep me`, B28].join('\n'),
        output: [B28, `${A22} // keep me`].join('\n'),
        errors: [{ messageId: 'unsorted' }],
      },
      // license header on line 1 stays; imports below sort
      {
        code: ['/* @license MIT */', A22, B28].join('\n'),
        output: ['/* @license MIT */', B28, A22].join('\n'),
        errors: [{ messageId: 'unsorted' }],
      },
      // any file-top comment stays, pinned pattern or not
      {
        code: ['// my module', A22, B28].join('\n'),
        output: ['// my module', B28, A22].join('\n'),
        errors: [{ messageId: 'unsorted' }],
      },
      // eslint-disable comment stays put and breaks the block
      {
        code: [A22, B28, '/* eslint-disable no-console */', C22, D28].join('\n'),
        output: [B28, A22, '/* eslint-disable no-console */', D28, C22].join('\n'),
        errors: [{ messageId: 'unsorted' }, { messageId: 'unsorted' }],
      },
      // a standalone comment after the last import stays where it is
      {
        code: [A22, B28, '// done'].join('\n'),
        output: [B28, A22, '// done'].join('\n'),
        errors: [{ messageId: 'unsorted' }],
      },
      // without the loose comment, groupByBlankLine false does sort across
      {
        code: [A22, '', B28].join('\n'),
        output: [B28, A22].join('\n'),
        options: [{ groupByBlankLine: false }],
        errors: [{ messageId: 'unsorted' }],
      },
      // moveComments false — comment stays at its absolute position
      {
        code: ['// note', A22, B28].join('\n'),
        output: ['// note', B28, A22].join('\n'),
        options: [{ moveComments: false }],
        errors: [{ messageId: 'unsorted' }],
      },
      // moveComments false — frozen import splits the surrounding blocks
      {
        code: [A22, "import { cc } from 'zzzzz';", `${TIE_ONE} // stay`, E22, D28].join('\n'),
        output: ["import { cc } from 'zzzzz';", A22, `${TIE_ONE} // stay`, D28, E22].join('\n'),
        options: [{ moveComments: false }],
        errors: [{ messageId: 'unsorted' }, { messageId: 'unsorted' }],
      },
      // multiline import is measured as one line, form preserved
      {
        code: ["import {\n  a,\n  bbbb\n} from 'x';", "import { c } from 'zzzzzzzzzzzzzzzzzzzz';"].join('\n'),
        output: ["import { c } from 'zzzzzzzzzzzzzzzzzzzz';", "import {\n  a,\n  bbbb\n} from 'x';"].join('\n'),
        errors: [{ messageId: 'unsorted' }],
      },
      // multiline import ties with a single-line one on normalized length (24)
      {
        code: ["import {\n  aa\n} from 'x1';", TIE_TWO, B28].join('\n'),
        output: [B28, "import {\n  aa\n} from 'x1';", TIE_TWO].join('\n'),
        errors: [{ messageId: 'unsorted' }],
      },
      // default + named import
      {
        code: ["import x, { y } from 'z';", B28].join('\n'),
        output: [B28, "import x, { y } from 'z';"].join('\n'),
        errors: [{ messageId: 'unsorted' }],
      },
      // namespace import
      {
        code: ["import * as ns from 'z';", B28].join('\n'),
        output: [B28, "import * as ns from 'z';"].join('\n'),
        errors: [{ messageId: 'unsorted' }],
      },
      // a statement splits the imports into two separately sorted blocks
      {
        code: [A22, B28, 'const between = 1;', C22, D28].join('\n'),
        output: [B28, A22, 'const between = 1;', D28, C22].join('\n'),
        errors: [{ messageId: 'unsorted' }, { messageId: 'unsorted' }],
      },
      // CRLF files stay CRLF after the fix
      {
        code: `${A22}\r\n${B28}\r\n`,
        output: `${B28}\r\n${A22}\r\n`,
        errors: [{ messageId: 'unsorted' }],
      },
      // ascending order, including the flipped from tiebreaker
      {
        code: [B28, A22].join('\n'),
        output: [A22, B28].join('\n'),
        options: [{ order: 'asc' }],
        errors: [{ messageId: 'unsortedAsc' }],
      },
      {
        code: [FROM_RIGHT, FROM_LEFT].join('\n'),
        output: [FROM_LEFT, FROM_RIGHT].join('\n'),
        options: [{ order: 'asc' }],
        errors: [{ messageId: 'unsortedAsc' }],
      },
      // at minimumImports the rule speaks up again
      {
        code: [A22, C22, E22, TIE_ONE, B28].join('\n'),
        output: [B28, TIE_ONE, A22, C22, E22].join('\n'),
        options: [{ minimumImports: 5 }],
        errors: [{ messageId: 'unsorted' }],
      },
      // non-ASCII module path counts in UTF-16 code units (27 < 28)
      {
        code: ["import { a } from './🚀🚀';", B28].join('\n'),
        output: [B28, "import { a } from './🚀🚀';"].join('\n'),
        errors: [{ messageId: 'unsorted' }],
      },
      // without the custom pinned pattern the same comment simply moves along
      {
        code: [A22, '// KEEP-HERE', B28].join('\n'),
        output: ['// KEEP-HERE', B28, A22].join('\n'),
        errors: [{ messageId: 'unsorted' }],
      },
      // two imports on one line get split onto their own lines when sorting
      {
        code: `${A22}${B28}`,
        output: [B28, A22].join('\n'),
        errors: [{ messageId: 'unsorted' }],
      },
    ],
  });

  if (parserName === 'typescript-eslint') {
    void run({
      name: 'sort-imports (typescript syntax)',
      rule,
      languageOptions,
      valid: [
        // already sorted type imports
        ["import type { X } from 'yyyy';", B28].join('\n'),
      ],
      invalid: [
        // `import type` is treated like any other import (length 30)
        {
          code: [B28, "import type { X } from 'yyyy';"].join('\n'),
          output: ["import type { X } from 'yyyy';", B28].join('\n'),
          errors: [{ messageId: 'unsorted' }],
        },
        // inline type modifiers count along in the length
        {
          code: [A22, "import { type Bbbb } from 'yy';"].join('\n'),
          output: ["import { type Bbbb } from 'yy';", A22].join('\n'),
          errors: [{ messageId: 'unsorted' }],
        },
      ],
    });
  }
});
