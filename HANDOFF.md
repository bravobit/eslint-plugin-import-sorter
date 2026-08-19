# Handoff — `@bravobit/eslint-plugin-import-sorter`

> **Voor Claude Code.** Dit document is de volledige specificatie. Bouw het pakket van
> nul op in deze repo. Wijk niet af van de normatieve secties (§3 t/m §7) zonder het
> expliciet te melden. Waar `BESLISSING` staat: stel de vraag, ga niet gokken.

---

## 1. Wat bouwen we en waarom

Een ESLint-plugin die **top-level imports sorteert op regellengte — langste bovenaan**.
Dit is een puur visuele/esthetische sortering (de "ladder" of "waterval"), geen
groepering op herkomst.

De sorteersleutel, in volgorde:

1. **Lengte van de import als één regel** — langste eerst (aflopend).
2. **Bij gelijke lengte: positie van het `from`-keyword** — het verst naar rechts eerst.
3. **Bij gelijke positie: originele volgorde** (stabiel).

Referentievoorbeeld (dit moet exact zo uitkomen, zie golden test in §9.3):

```ts
import {BbCollectionsData, BbCollectionsEmpty, BbCollectionsError, BbCollectionsInitial, BbCollectionsPager, BbCollectionsViewer, Collection, LocalCollectionProvider} from '@bravobit/bb-foundation/collections'; // 210
import {ChangeDetectionStrategy, Component, ElementRef, inject, OnInit, Renderer2, ViewEncapsulation} from '@angular/core';                                                                                      // 123
import {BbDialogActions, BbDialogConfig, BbDialogHeader, BbDialogModal, BbDialogRef} from '@bravobit/bb-foundation/dialog';                                                                                      // 123
import {BbAvatar, BbButton, BbFormControl, BbFormSubmit, BbIcon, BbInput} from '@bravobit/bb-foundation/elements';                                                                                               // 114
import {toSignal} from '@angular/core/rxjs-interop';                                                                                                                                                            //  52
import {RouterLink} from '@angular/router';                                                                                                                                                                     //  43
```

Let op regel 2 en 3: beide 123 tekens. `@angular/core` wint omdat het `from` daar
verder naar rechts staat (langere specifier-lijst, kortere module-specifier).

**Waarom eigen plugin en niet `eslint-plugin-perfectionist`?** Perfectionist kan
`type: 'line-length', order: 'desc'`, maar zijn `fallbackSort` ondersteunt alleen
alphabetical / natural / line-length / custom — niet "positie van `from`". Zet dit ook
zo in de README (§11), inclusief de aanbeveling om perfectionist's `sort-imports` uit te
zetten als iemand beide draait.

---

## 2. Pakket-identiteit

| Veld | Waarde |
| --- | --- |
| Map | `eslint-plugin-import-sorter` |
| npm-naam | `@bravobit/eslint-plugin-import-sorter` |
| Plugin-key in flat config (aanbevolen) | `import-sorter` |
| Rule-id's | `import-sorter/sort-imports`, `import-sorter/sort-named-imports` |
| Licentie | MIT |
| Repository | `github.com/bravobit/eslint-plugin-import-sorter` (pas aan indien anders) |

`BESLISSING` — publiceren als **public** op npm (met provenance) of **restricted**
binnen de `@bravobit`-org? Default in dit document: `public` + provenance. Vraag dit
voordat je `publishConfig` vastzet.

---

## 3. Tech stack — normatief

Alles op de nieuwste stabiele versie per **augustus 2026**. Verifieer met
`npm view <pkg> version` voordat je pint; onderstaande zijn de versies waarop deze
handoff is gebaseerd.

| Doel | Keuze | Versie | Toelichting |
| --- | --- | --- | --- |
| Runtime | Node.js | `^20.19.0 \|\| ^22.13.0 \|\| >=24` | Exact ESLint 10's engines-range overnemen |
| Package manager | pnpm (via corepack) | `11.22.0` | `packageManager`-veld in package.json zetten |
| Taal | TypeScript | **`6.0.3`** | ⚠️ **niet 7.x** — zie waarschuwing hieronder |
| Peer | ESLint | `^9.15.0 \|\| ^10.0.0` | ESLint 10.8.1 is latest; 9 blijven ondersteunen voor Angular-projecten die nog niet over zijn |
| Build | `tsdown` | `0.22.14` | Rolldown-based, dual ESM+CJS+dts, heeft publint/attw ingebouwd |
| Test | `vitest` | `4.1.11` | |
| Rule tests | `eslint-vitest-rule-tester` | `3.1.0` | Peer: `eslint ^9.10.0 \|\| ^10.0.0`, `vitest ^4` — past |
| Property tests | `fast-check` | `4.9.0` | Voor de idempotentie-invariant (§9.4) |
| Coverage | `@vitest/coverage-v8` | `4.1.11` | |
| Self-lint | `typescript-eslint` | `8.67.0` | |
| Package-checks | `publint` + `@arethetypeswrong/cli` | `0.3.24` / `0.18.5` | |
| Releases | `@changesets/cli` | `3.0.1` | |

### ⚠️ TypeScript 7 nog niet

TypeScript 7.0.2 is de `latest` tag, maar `typescript-eslint@8.67.0` heeft als peer
`typescript: ">=4.8.4 <6.1.0"`. Zolang we onszelf met typescript-eslint linten, pinnen
we op **TypeScript 6.0.3**. Zet in de README een TODO en een `renovate`/`dependabot`
ignore-regel voor `typescript@7` totdat typescript-eslint het ondersteunt. Ga **niet**
`--force` installeren om TS 7 erin te wringen.

### ESLint 10 — relevante breaking changes voor rule authors

Deze zijn normatief voor de implementatie:

- `context.getSourceCode()` en de andere deprecated `context`-methods zijn **verwijderd**.
  Gebruik uitsluitend `context.sourceCode`, `context.filename`, `context.options`.
- Deprecated `SourceCode`-methods (`getTokenOrCommentBefore`, `isSpaceBetweenTokens`, …)
  zijn verwijderd. Gebruik `getTokenBefore(node, { includeComments: true })` etc.
- **`Program.range` omvat nu de volledige brontekst**, inclusief leading comments,
  shebang en whitespace. Rapporteer daarom **nooit** op de `Program`-node — anders werkt
  `/* eslint-disable import-sorter/sort-imports */` niet meer. Rapporteer altijd op de
  eerste betrokken `ImportDeclaration`.
- Fixer-methods eisen een **string** als `text`-argument (geen `undefined`/number).
- `RuleTester`: `type` in error-objecten is verwijderd; `valid`-cases mogen géén
  `errors` of `output` bevatten.

---

## 4. Repo-layout

```
eslint-plugin-import-sorter/
├── src/
│   ├── index.ts                   # plugin-object + configs + meta
│   ├── rules/
│   │   ├── sort-imports.ts
│   │   └── sort-named-imports.ts
│   ├── core/
│   │   ├── chunks.ts              # comment-attachment + blok-detectie
│   │   ├── compare.ts             # de sorteersleutel (pure functies)
│   │   ├── measure.ts             # lengte + from-positie, met fast paths
│   │   └── newline.ts             # \n vs \r\n detectie
│   ├── options.ts                 # JSON-schema + TS-types + defaults
│   └── types.ts                   # publieke option-types (voor eslint-typegen)
├── test/
│   ├── sort-imports.test.ts
│   ├── sort-named-imports.test.ts
│   ├── idempotency.prop.test.ts
│   ├── integration.test.ts        # echte Linter-run, eslint 9 én 10
│   └── fixtures/
│       ├── angular-component.input.ts
│       └── angular-component.expected.ts
├── bench/
│   └── sort-imports.bench.ts
├── docs/rules/
│   ├── sort-imports.md
│   └── sort-named-imports.md
├── .github/workflows/{ci.yml,release.yml}
├── eslint.config.ts
├── tsdown.config.ts
├── vitest.config.ts
├── package.json
├── README.md
├── LICENSE
└── CHANGELOG.md                   # door changesets beheerd
```

Regel: **geen runtime dependencies**. `dependencies` blijft leeg. Alles wat we nodig
hebben zit in `eslint` (peer) of is devDependency.

### package.json — verplichte vorm

```jsonc
{
  "name": "@bravobit/eslint-plugin-import-sorter",
  "version": "0.0.0",
  "type": "module",
  "engines": { "node": "^20.19.0 || ^22.13.0 || >=24" },
  "packageManager": "pnpm@11.22.0",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js",
      "require": "./dist/index.cjs"
    },
    "./package.json": "./package.json"
  },
  "main": "./dist/index.cjs",
  "types": "./dist/index.d.ts",
  "files": ["dist", "README.md", "LICENSE"],
  "sideEffects": false,
  "peerDependencies": { "eslint": "^9.15.0 || ^10.0.0" },
  "publishConfig": { "access": "public", "provenance": true },
  "keywords": ["eslint", "eslintplugin", "eslint-plugin", "imports", "sort", "line-length"]
}
```

**Dual ESM + CJS is verplicht**, geen discussie: Angular CLI genereert nog steeds
`eslint.config.js` in CommonJS, dus `require('@bravobit/eslint-plugin-import-sorter')`
moet werken. Test dat expliciet (§9.5).

---

## 5. Algoritme — normatieve specificatie

### 5.1 Chunks

Een **chunk** is één `ImportDeclaration` plus de comments die er visueel bij horen. Een
chunk verhuist altijd als geheel.

- **Leading comments**: comments direct boven de import, zonder tussenliggende lege
  regel, die alleen op hun eigen regel staan. Loop achterwaarts en stop bij de eerste
  comment die (a) niet op `startLine - 1` eindigt, of (b) code vóór zich heeft op
  dezelfde regel, of (c) *onverplaatsbaar* is (§5.5).
- **Trailing comment**: maximaal één comment die op dezelfde regel begint als waar de
  import eindigt.

### 5.2 Blokken

Sorteren gebeurt **per blok**, nooit over blokgrenzen heen. Een blok breekt bij:

- een lege regel tussen twee chunks (`chunk.startLine - vorige.endLine > 1`);
- een niet-`ImportDeclaration` statement in `Program.body`;
- een losstaande comment die aan geen enkele import gekoppeld is (§5.5).

Alleen `Program.body` wordt gescand. Reden: `ImportDeclaration` kan syntactisch nergens
anders voorkomen in een module.

### 5.3 Meten

De lengte is de lengte van de import **alsof hij op één regel stond**, in UTF-16
code units (dus `String.prototype.length` — dat komt overeen met wat ESLint als kolom
rapporteert). Documenteer dit; emoji/astral chars in module-paden tellen als 2.

- Import staat al op één regel → lengte is `node.range[1] - node.range[0]`.
  **Geen string-operaties.** Dit is het pad dat 95%+ van de nodes neemt.
- Import is multiline → normaliseer whitespace (`/\s+/g` → `' '`, trimmen) en meet de
  lengte daarvan. De brontekst zelf wordt **niet** geherformatteerd; alleen gemeten.

De `from`-positie is `lastIndexOf(' from ')` op diezelfde ge-normaliseerde tekst.
`lastIndexOf` (niet `indexOf`) omdat `import {fromEvent} from 'rxjs'` anders misgaat.
Side-effect imports (`import 'zone.js'`) hebben geen `from` → waarde `-1`, dus onderaan
binnen hun lengte-groep.

**Verplichte optimalisatie:** de `from`-positie wordt *lazy* berekend, pas in de
comparator wanneer twee lengtes gelijk zijn. Bij een normaal bestand gebeurt dat vrijwel
nooit. Implementeer als memoized getter op het chunk-object.

### 5.4 Sorteren en fixen

```ts
function compare(a: Chunk, b: Chunk): number {
  if (a.length !== b.length) return desc ? b.length - a.length : a.length - b.length;
  const af = a.from, bf = b.from;          // lazy
  if (af !== bf) return desc ? bf - af : af - bf;
  return a.index - b.index;                 // stabiel
}
```

De fix is **één** `fixer.replaceTextRange([blokStart, blokEind], nieuweTekst)` per blok.
Nooit per-import losse fixes: dat geeft overlappende ranges en `Circular fixes detected`.

`nieuweTekst` = de chunk-teksten in de nieuwe volgorde, gejoined met de **line ending van
het bestand** (zie §6.6), niet hardcoded `'\n'`.

Rapporteren gebeurt op de eerste chunk die niet op zijn plek staat: `block[i].node` waar
`block[i] !== result[i]` voor de laagste `i`.

### 5.5 Onverplaatsbare comments

Deze comments worden **nooit** aan een import gekoppeld en fungeren als blokbreker:

- Een shebang (`#!`) — die zit sowieso niet in `comments`, maar guard erop.
- Elke comment die vóór de **eerste import van het bestand** staat wanneer die op
  regel 1 begint of voorafgegaan wordt door niets dan whitespace. Dit beschermt
  license-headers en `@ts-nocheck`.
- Comments die matchen op: `eslint-disable`, `eslint-enable`, `eslint-env`, `globals`,
  `@ts-`, `@license`, `@preserve`, `@vitest-environment`, `prettier-ignore`,
  `istanbul ignore`, `c8 ignore`, `v8 ignore`, `webpackChunkName`, `@jsx`, `@jsxImportSource`.

Maak hier één `isPinnedComment(text: string): boolean` van met een enkele
pre-gecompileerde regex, plus de optie `pinnedCommentPattern?: string` waarmee een
gebruiker extra patronen kan toevoegen.

---

## 6. Rule: `sort-imports`

### 6.1 Meta

```ts
meta: {
  type: 'layout',
  docs: {
    description: 'Sort top-level imports by line length, longest first.',
    url: 'https://github.com/bravobit/eslint-plugin-import-sorter/blob/main/docs/rules/sort-imports.md',
  },
  fixable: 'code',
  schema: [ /* zie 6.2 */ ],
  messages: {
    unsorted: 'Imports should be sorted by line length, longest first.',
    unsortedAsc: 'Imports should be sorted by line length, shortest first.',
  },
}
```

### 6.2 Opties

| Optie | Type | Default | Gedrag |
| --- | --- | --- | --- |
| `order` | `'desc' \| 'asc'` | `'desc'` | `desc` = langste bovenaan. Bij `asc` keert ook de `from`-tiebreaker om. |
| `groupByBlankLine` | `boolean` | `true` | `false` = lege regels tussen imports worden genegeerd en het hele aaneengesloten importblok wordt als één geheel gesorteerd (lege regels verdwijnen dan). |
| `pinSideEffectImports` | `boolean` | `true` | `import 'polyfill'` blijft op zijn index staan; de rest sorteert eromheen. Uitzetten kan runtime-gedrag veranderen — waarschuw hiervoor in de docs. |
| `moveComments` | `boolean` | `true` | `false` = comments blijven staan waar ze staan en fungeren als blokbreker. |
| `pinnedCommentPattern` | `string` (regex source) | `undefined` | Extra patronen bovenop de ingebouwde lijst uit §5.5. |
| `minimumImports` | `integer >= 2` | `2` | Onder dit aantal imports in een blok wordt niets gerapporteerd. |

Schema strikt: `additionalProperties: false`, `type: 'object'`, één item in de array.
Exporteer de TS-interface uit `src/types.ts` zodat `eslint-typegen` werkt.

Defaults resolven we handmatig in `resolveOptions()` — **niet** via `meta.defaultOptions`,
zodat de peer-range op ESLint 9.15+ kan blijven staan.

---

## 7. Rule: `sort-named-imports`

Sorteert de specifiers **binnen** de accolades op lengte, langste eerst.

```ts
// voor
import {BbIcon, BbFormControl, BbButton} from '…';
// na
import {BbFormControl, BbButton, BbIcon} from '…';
```

Specificatie:

- Sleutel: lengte van `sourceCode.getText(specifier)` aflopend, daarna originele index.
  (Geen `from`-tiebreaker; die bestaat hier niet.)
- Alleen `ImportSpecifier`-nodes sorteren. `ImportDefaultSpecifier` en
  `ImportNamespaceSpecifier` staan altijd vooraan en blijven onaangeroerd.
- Inline `type`-modifiers (`import {type A, B}`) horen bij de specifier-tekst en tellen
  gewoon mee in de lengte.
- **Bail-out:** staat er een comment tússen de accolades, doe dan niets voor die import.
  Comment-attachment binnen een specifier-lijst is niet de moeite waard en levert
  vrijwel gegarandeerd mangling op. Test dit expliciet.
- Multiline specifier-lijsten: sorteer wel, maar behoud de multiline-vorm (join met de
  bestaande separator inclusief indentatie van de eerste specifier-regel).
- Optie `order: 'desc' | 'asc'` (default `desc`).

**Interactie met `sort-imports`:** het herschikken van specifiers verandert niets aan de
regellengte, dus `sort-imports` blijft stabiel. Maar beide rules kunnen in dezelfde pass
overlappende ranges willen fixen; ESLint lost dat op met zijn multipass fix-loop (max 10
passes). Voeg een integratietest toe die beide rules tegelijk aanzet en verifieert dat
één `--fix`-run convergeert.

---

## 8. Performance-eisen

Dit moet snel zijn — de rule draait op elk bestand in de repo, elke keer.

Verplicht:

1. **Eén `Program`-visitor.** Geen `ImportDeclaration`-visitor, geen `Program:exit`.
2. **Vroege bail-out** bovenaan: als `program.body.length === 0` of het eerste statement
   geen `ImportDeclaration` is én er verder geen imports zijn → direct `return`.
   Loop `program.body` alleen tot en met het laatste import-statement; scan niet het
   hele bestand (in de praktijk staan imports altijd bovenaan, maar sta losse blokken
   verderop wél toe — stop pas als je zeker weet dat er geen imports meer komen; doe dat
   met één forward-scan, niet met een tweede pass).
3. **Geen dubbele string-allocaties.** Lees `sourceCode.text` één keer per file en
   `slice()` daaruit. Roep `sourceCode.getText(node)` niet aan voor de lengte van
   single-line imports (§5.3).
4. **Comment-fast-path**: als `sourceCode.ast.comments.length === 0`, sla het hele
   comment-attachment-pad over.
5. **Lazy `from`-berekening** (§5.3).
6. **Geen sortering als het al goed staat.** Check eerst met één O(n) pass of de
   volgorde al correct is (`compare(block[i], block[i+1]) <= 0` voor alle i) en sla het
   `.sort()` + de string-concat over als dat zo is. Dit is het pad dat vrijwel altijd
   genomen wordt in een gezonde codebase.
7. Geen regex-compilatie in hot paths — alle regexen op module-niveau als constante.

### Benchmark

`bench/sort-imports.bench.ts` met `vitest bench`. Genereer synthetische bestanden met
10, 50 en 200 imports, in drie varianten: al gesorteerd, omgekeerd, willekeurig.

Doelen (indicatief, op moderne hardware, per bestand, alleen de rule-tijd):

- al gesorteerd, 50 imports: **< 0,15 ms**
- willekeurig, 50 imports: **< 0,4 ms**
- willekeurig, 200 imports: **< 1,5 ms**

Rapporteer de daadwerkelijke cijfers in de PR-beschrijving. Als een doel niet gehaald
wordt: meld het met de meting, ga niet stilzwijgend door.

---

## 9. Tests — verplicht

Coverage-drempel: **100% statements/branches op `src/rules/` en `src/core/`**. Faal de
build eronder.

### 9.1 Basis (RuleTester via `eslint-vitest-rule-tester`)

Minimaal deze gevallen, elk met `valid` én `invalid` variant:

| # | Geval | Verwacht |
| --- | --- | --- |
| 1 | Twee imports, verkeerde volgorde | Gefixt, langste boven |
| 2 | Gelijke lengte, verschillende `from`-positie | `from` verst rechts boven |
| 3 | Gelijke lengte én gelijke `from`-positie | Originele volgorde behouden |
| 4 | Lege regel tussen twee groepen | Beide groepen apart gesorteerd, lege regel blijft |
| 5 | `groupByBlankLine: false` | Alles als één blok, lege regels weg |
| 6 | Side-effect import ertussen | Blijft op index staan, rest sorteert eromheen |
| 7 | `pinSideEffectImports: false` | Side-effect import sorteert mee (lengte, `from = -1`) |
| 8 | Leading comment boven import | Verhuist mee |
| 9 | Trailing `//` comment achter import | Verhuist mee |
| 10 | License-header op regel 1 boven eerste import | Blijft staan, imports eronder sorteren |
| 11 | `/* eslint-disable no-console */` boven een import | Blijft staan, breekt het blok |
| 12 | Losse comment met lege regels eromheen | Breekt het blok |
| 13 | `moveComments: false` | Comments blijven, blokken breken erop |
| 14 | Multiline import tussen single-line imports | Gemeten als één regel, vorm behouden |
| 15 | `import type {X} from 'y'` | Behandeld als gewone import |
| 16 | `import x, {y} from 'z'` (default + named) | Werkt |
| 17 | `import * as ns from 'z'` | Werkt |
| 18 | Bestand zonder imports | Geen report, geen crash |
| 19 | Eén import | Geen report |
| 20 | Imports na een `const`-statement (tweede blok verderop) | Beide blokken apart gesorteerd |
| 21 | CRLF-bestand | Blijft CRLF na fix |
| 22 | `order: 'asc'` | Omgekeerd, inclusief omgekeerde `from`-tiebreaker |
| 23 | `minimumImports: 5` met 4 imports | Geen report |
| 24 | Non-ASCII in module-pad | Geen crash, lengte in code units |
| 25 | `/* eslint-disable import-sorter/sort-imports */` bovenaan | Rule zwijgt (bewijst dat we niet op `Program` rapporteren) |

Voor `sort-named-imports`: minimaal 8 cases, inclusief de comment-bail-out, inline
`type`-modifier, default+named combinatie, en een multiline lijst.

### 9.2 Parsers

Draai de hele RuleTester-suite tegen **twee** parsers:

- de default parser (espree) voor `.js`-syntax;
- `@typescript-eslint/parser` voor `.ts`, inclusief `import type` en inline type-modifiers.

Parametriseer dat met `describe.each`, dupliceer de cases niet.

### 9.3 Golden test

`test/fixtures/angular-component.input.ts` bevat exact het blok uit §1 in een
willekeurige volgorde (bv. alfabetisch op module). `angular-component.expected.ts` bevat
de volgorde uit §1. Draai de echte `Linter` met `--fix` en vergelijk byte-voor-byte.
Deze test is de acceptatiecriterium-test; hij mag nooit geskipt worden.

### 9.4 Property test (`fast-check`)

Genereer willekeurige, syntactisch geldige import-blokken (variërend aantal specifiers,
module-paden, side-effect imports, comments). Invarianten:

- **Idempotentie:** `fix(fix(src)) === fix(src)`.
- **Behoud:** de multiset van import-statements vóór en na de fix is identiek.
- **Convergentie:** `Linter.verifyAndFix` meldt `fixed: false` bij een tweede run.
- **Geen syntaxfouten:** de output parset zonder errors.

### 9.5 Integratie / packaging

- Laad het gebouwde `dist/` via `import()` **en** via `require()` en verifieer dat
  `plugin.rules['sort-imports']` in beide gevallen bestaat.
- Draai een echte `ESLint`-instantie met een flat config uit `configs.recommended`.
- Matrix in CI: ESLint `9.x` én `10.x` (installeer de tweede via `pnpm dlx`-overlay of
  een aparte workspace-fixture), Node 20 / 22 / 24.
- `publint` en `attw --pack` moeten schoon zijn.

---

## 10. Exports uit `src/index.ts`

```ts
const plugin = {
  meta: { name: '@bravobit/eslint-plugin-import-sorter', version: __VERSION__ },
  rules: { 'sort-imports': sortImports, 'sort-named-imports': sortNamedImports },
  configs: {} as Record<string, unknown>,
};

plugin.configs.recommended = [{
  name: 'import-sorter/recommended',
  plugins: { 'import-sorter': plugin },
  rules: { 'import-sorter/sort-imports': 'warn' },
}];

plugin.configs.all = [{
  name: 'import-sorter/all',
  plugins: { 'import-sorter': plugin },
  rules: {
    'import-sorter/sort-imports': 'error',
    'import-sorter/sort-named-imports': 'error',
  },
}];

export default plugin;
export { plugin, sortImports, sortNamedImports };
export type { SortImportsOptions, SortNamedImportsOptions } from './types.js';
```

`meta.version` inlinen bij build (tsdown `define` of een gegenereerde `version.ts`) —
niet `require('../package.json')`, dat breekt in ESM en bloat de bundle.
`recommended` staat bewust op `warn`: dit is cosmetica, geen correctheid.

---

## 11. README

Verplichte secties:

1. Wat het doet, met het voorbeeld uit §1 (voor/na).
2. Installatie (pnpm/npm/yarn) + flat-config snippet voor **ESM** en **CJS**.
3. Alle opties met defaults, in tabelvorm.
4. **"Werkt dit samen met Prettier?"** — expliciete waarschuwing: bij een normale
   `printWidth` breekt Prettier lange imports naar multiline en verlies je het visuele
   effect. Aanbeveling: `printWidth` hoog zetten of imports uitsluiten van wrapping.
5. **"Waarom niet perfectionist?"** — de `fallbackSort`-beperking uit §1, plus de
   instructie om `perfectionist/sort-imports` en `import/order` uit te zetten.
6. Waarschuwing over side-effect imports en volgordesemantiek.
7. Aanbeveling om de eerste `--fix` als losse commit te doen (grote diff).

`docs/rules/*.md` per rule met opties, voorbeelden en "when not to use it".

---

## 12. CI/CD

**`ci.yml`** — op push en PR:
`pnpm install --frozen-lockfile` → `typecheck` → `lint` → `test --coverage` →
`build` → `publint` → `attw --pack` → `bench` (informatief, faalt niet).
Matrix over Node 20/22/24 en ESLint 9/10.

**`release.yml`** — changesets action op `main`, publiceert met
`npm publish --provenance` via OIDC (geen `NPM_TOKEN` in secrets als het kan). Vereist
`id-token: write` permissions.

Voeg toe: `.github/dependabot.yml` of `renovate.json` met een ignore op `typescript@^7`
zolang §3's waarschuwing geldt.

---

## 13. Non-goals

Expliciet buiten scope — bouw dit niet, en zeg dat in de README:

- Groeperen op categorie (builtin/external/internal/parent/sibling) → dat is
  `eslint-plugin-perfectionist` of `import/order`.
- Alfabetisch sorteren.
- Newlines tussen groepen forceren/verwijderen.
- Het herformatteren van imports (multiline ↔ single-line). Wij meten alleen.
- Dedupliceren van imports.
- Sorteren van `export … from`-statements (kan later, aparte rule, aparte major).

---

## 14. Werkvolgorde

Werk in deze fases, met een commit per fase en groene tests voordat je doorgaat.

1. **Scaffold** — repo, package.json, tsdown, vitest, eslint self-config, CI-skelet.
   Verifieer: `pnpm build` produceert `dist/index.js`, `dist/index.cjs`, `dist/index.d.ts`.
2. **Core** — `measure.ts`, `compare.ts`, `newline.ts` als pure functies, met unit tests.
   Nog geen ESLint-koppeling.
3. **`sort-imports` minimaal** — alleen lengte + `from`-tiebreaker, geen comments, geen
   opties. Cases 1–3 en 18–19 groen.
4. **Chunks & blokken** — comment-attachment, blokdetectie, pinned comments. Cases 4,
   8–13, 20, 25 groen.
5. **Opties** — schema, defaults, alle opties uit §6.2. Cases 5–7, 22–23 groen.
6. **Randgevallen** — CRLF, multiline, non-ASCII, alle parsers. Cases 14–17, 21, 24 groen.
7. **Golden + property tests** — §9.3 en §9.4.
8. **`sort-named-imports`** — §7, inclusief de gecombineerde integratietest.
9. **Performance** — fast paths uit §8, benchmark, meet en rapporteer.
10. **Docs & release** — README, docs/rules, changeset, packaging-checks.

---

## 15. Definition of Done

- [ ] `pnpm build && pnpm test && pnpm lint && pnpm typecheck` groen.
- [ ] Coverage 100% op `src/rules/` en `src/core/`.
- [ ] Golden test (§9.3) produceert byte-identiek de volgorde uit §1.
- [ ] Property tests (§9.4) draaien met minimaal 500 runs, geen counterexamples.
- [ ] `publint` en `attw --pack` schoon.
- [ ] Werkt via `import` én `require`, tegen ESLint 9 en 10, op Node 20/22/24.
- [ ] `/* eslint-disable import-sorter/sort-imports */` onderdrukt de rule aantoonbaar.
- [ ] Benchmarkcijfers gerapporteerd, doelen uit §8 gehaald of afwijking gemeld.
- [ ] README bevat de Prettier-waarschuwing en de perfectionist-vergelijking.
- [ ] Geen runtime `dependencies` in package.json.

---

## 16. Referenties

- ESLint 10 migratiegids (rule authors): https://eslint.org/docs/latest/use/migrate-to-10.0.0
- Custom rules: https://eslint.org/docs/latest/extend/custom-rules
- Plugins & configs: https://eslint.org/docs/latest/extend/plugins
- `eslint-vitest-rule-tester`: https://www.npmjs.com/package/eslint-vitest-rule-tester
- tsdown: https://tsdown.dev
- Perfectionist `sort-imports` (vergelijking): https://perfectionist.dev/rules/sort-imports
