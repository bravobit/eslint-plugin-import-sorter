import type { Linter } from 'eslint';
import { run } from 'eslint-vitest-rule-tester';
import { describe } from 'vitest';
import * as tsParser from '@typescript-eslint/parser';
import rule from '../src/rules/sort-named-imports.js';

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

describe.each(parsers)('sort-named-imports ($parserName)', ({ parserName, languageOptions }) => {
  void run({
    name: 'sort-named-imports',
    rule,
    languageOptions,

    valid: [
      // already sorted, longest first
      "import { BbFormControl, BbButton, BbIcon } from 'x';",
      // fewer than two named specifiers never report
      "import { a } from 'x';",
      'import d from "x";',
      "import * as ns from 'x';",
      "import 'side-effect';",
      // equal lengths keep their original order
      "import { aa, bb } from 'x';",
      // bail-out: a comment between the braces leaves the import alone (§7)
      "import { b, /* keep */ aaa } from 'x';",
      "import { b, aaa /* keep */ } from 'x';",
      // ascending order
      {
        code: "import { a, ccc } from 'x';",
        options: [{ order: 'asc' }],
      },
      // renamed specifier counts its full `a as b` text
      "import { a as veryLongLocal, bbbb } from 'x';",
    ],

    invalid: [
      // basic reorder, longest first
      {
        code: "import { BbIcon, BbFormControl, BbButton } from 'x';",
        output: "import { BbFormControl, BbButton, BbIcon } from 'x';",
        errors: [{ messageId: 'unsorted' }],
      },
      // ties keep original order among themselves
      {
        code: "import { a, ccc, bb, dd } from 'x';",
        output: "import { ccc, bb, dd, a } from 'x';",
        errors: [{ messageId: 'unsorted' }],
      },
      // specifiers already in the right slot stay untouched
      {
        code: "import { ccc, a, bb } from 'x';",
        output: "import { ccc, bb, a } from 'x';",
        errors: [{ messageId: 'unsorted' }],
      },
      // a comment outside the braces does not trigger the bail-out
      {
        code: ['// heading', "import { b, aaa } from 'x';"].join('\n'),
        output: ['// heading', "import { aaa, b } from 'x';"].join('\n'),
        errors: [{ messageId: 'unsorted' }],
      },
      // default + named: only the named part sorts (§7)
      {
        code: "import def, { a, bbb } from 'x';",
        output: "import def, { bbb, a } from 'x';",
        errors: [{ messageId: 'unsorted' }],
      },
      // multiline lists keep their form; only the slots swap
      {
        code: "import {\n  a,\n  ccc,\n  bb\n} from 'x';",
        output: "import {\n  ccc,\n  bb,\n  a\n} from 'x';",
        errors: [{ messageId: 'unsorted' }],
      },
      // trailing comma survives
      {
        code: "import { a, bbb, } from 'x';",
        output: "import { bbb, a, } from 'x';",
        errors: [{ messageId: 'unsorted' }],
      },
      // trailing comma with a comment elsewhere in the file: the brace-region
      // scan must step over the comma to find the closing brace
      {
        code: ['// heading', "import { a, bbb, } from 'x';"].join('\n'),
        output: ['// heading', "import { bbb, a, } from 'x';"].join('\n'),
        errors: [{ messageId: 'unsorted' }],
      },
      // renamed specifiers measure their full text
      {
        code: "import { bbbb, a as veryLongLocal } from 'x';",
        output: "import { a as veryLongLocal, bbbb } from 'x';",
        errors: [{ messageId: 'unsorted' }],
      },
      // ascending order flips the direction
      {
        code: "import { ccc, a } from 'x';",
        output: "import { a, ccc } from 'x';",
        options: [{ order: 'asc' }],
        errors: [{ messageId: 'unsortedAsc' }],
      },
    ],
  });

  if (parserName === 'typescript-eslint') {
    void run({
      name: 'sort-named-imports (typescript syntax)',
      rule,
      languageOptions,
      valid: [
        // inline type modifier counts along in the length (6 > 2)
        "import { type A, Bb } from 'x';",
      ],
      invalid: [
        {
          code: "import { Bb, type Aaaa } from 'x';",
          output: "import { type Aaaa, Bb } from 'x';",
          errors: [{ messageId: 'unsorted' }],
        },
      ],
    });
  }
});
