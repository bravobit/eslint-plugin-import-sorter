# waterfall/template-attribute-order

Order the attributes of elements in Angular templates. Fixable (`--fix`).
Same setup as [`template-format`](template-format.md), which lines the
attributes up afterwards.

## Rule details

Attributes sort by kind:

1. `*structural` directives
2. `[(two-way)]` bindings
3. `[input]` bindings, including `[class.x]`, `[attr.x]` and `[style.x]`
4. `(output)` bindings
5. Angular attributes: everything that is not an HTML attribute of the
   element — directives (`bb-button`), static inputs (`formControlName`,
   `routerLink`), `let-x`, `i18n`
6. HTML attributes of the element: its own and the global ones (`class`, `id`,
   `type`, `href`, `aria-*`, `data-*`, `role`); on SVG elements the SVG ones
7. `#references`

Within a kind the order of the author stays. On a component only the global
HTML attributes count as HTML, so in `<bb-icon src="x" size="1.5" class="y"/>`
`src` and `size` are Angular attributes and come before `class`.

```html
<!-- before -->
<button type="button" class="primary" (click)="save()" [disabled]="busy" bb-button #saveButton>

<!-- after -->
<button [disabled]="busy" (click)="save()" bb-button type="button" class="primary" #saveButton>
```
