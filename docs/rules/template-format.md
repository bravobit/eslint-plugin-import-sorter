# waterfall/template-format

Format Angular templates. Fixable (`--fix`). Runs on `.html` templates with
`@angular-eslint/template-parser` as the parser:

```js
{
  files: ['**/*.html'],
  ignores: ['**/index.html'],
  plugins: { waterfall },
  languageOptions: { parser: templateParser },
  rules: { 'waterfall/template-format': 'warn' },
}
```

Whole documents (a doctype or an `<html>` element, like `index.html`) and
templates with parse errors are left alone. Pair it with
[`template-attribute-order`](template-attribute-order.md): this rule keeps the
attributes in the order they are in.

## Rule details

- **Indentation**: 4 spaces per level, for elements and for `@if`, `@for`,
  `@switch`, `@defer` blocks. `} @else {`, `} @else if (…) {`, `} @empty {`,
  `} @placeholder {`, `} @loading {` and `} @error {` stay on the line of the
  closing brace; `@case` and `@default` each start on a line of their own. A
  block always spans several lines.
- **Attributes**: the first stays on the line of the tag, every other one goes
  on a line of its own, aligned under the first:

  ```html
  <button [disabled]="saving$ | async"
          (click)="save()"
          bb-button
          type="button">
  ```

- **Empty elements**: void elements without `/` (`<input>`, `<img>`, `<br>`);
  components and SVG elements close themselves (`<bb-icon src="x"/>`,
  `<path d="…"/>`); other native elements and `ng-container`/`ng-template` keep
  their closing tag (`<div class="spacer"></div>`). Whitespace-only content is
  removed.
- **Line breaks**: content goes on lines of its own when the element has
  block-level children (block elements, components, blocks, comments), when
  its opening tag spans several lines, when its content would, or when the
  author wrote it that way. Otherwise short content stays on the line of the
  tag, as written.
- **Text**: never wrapped, there is no maximum line length. Interpolations get
  one space inside the braces (`{{ value }}`); ones with braces inside are left
  as they are. Blank lines between siblings stay, several in a row become one.

## What it will not touch

Angular removes whitespace-only text between elements and collapses the rest,
so the rule only adds or removes whitespace where that does not show:

- text inside inline elements (`a`, `span`, `strong`, `label`, `small`, …),
  components and `ng-container`/`ng-template` does not move to another line —
  there a line break would show as a space;
- the content of `pre`, `textarea`, `script` and `style`;
- the characters of attribute values, block parameters, `@let`, comments and
  ICU expressions — they move as a whole, by whole columns.
