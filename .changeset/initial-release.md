---
"@bravobit/eslint-plugin-import-sorter": minor
---

Initial release: `sort-imports` sorts top-level imports by line length (longest
first, `from`-position tiebreaker), `sort-named-imports` sorts specifiers inside
the braces by length. Both rules are fixable, dual ESM/CJS, ESLint 9.15+ and 10.
