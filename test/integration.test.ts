import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { ESLint, Linter } from 'eslint';
import { beforeAll, describe, expect, it } from 'vitest';
import pkg from '../package.json' with { type: 'json' };
import type sourcePlugin from '../src/index.js';

type Plugin = typeof sourcePlugin;

const require = createRequire(import.meta.url);
const rootDir = fileURLToPath(new URL('..', import.meta.url));

describe('integration & packaging', () => {
  let esmPlugin: Plugin;

  beforeAll(async () => {
    // CI runs tests before `pnpm build`, so the packaging checks build here.
    execFileSync(fileURLToPath(new URL('../node_modules/.bin/tsdown', import.meta.url)), {
      cwd: rootDir,
      stdio: 'pipe',
    });
    esmPlugin = ((await import(new URL('../dist/index.js', import.meta.url).href)) as {
      default: Plugin;
    }).default;
  }, 120_000);

  it('loads via import() with both rules present', () => {
    expect(esmPlugin.rules['sort-imports']).toBeDefined();
    expect(esmPlugin.rules['sort-named-imports']).toBeDefined();
    expect(esmPlugin.meta.name).toBe('@bravobit/eslint-plugin-import-sorter');
    expect(esmPlugin.meta.version).toBe(pkg.version);
  });

  it('loads via require() with both rules present, no .default needed', () => {
    const cjsPlugin = require('../dist/index.cjs') as Plugin & { default: Plugin };
    // Angular CLI generates CommonJS configs: `require(...)` must be the
    // plugin itself, with `.default` kept for interop consumers.
    expect(cjsPlugin.rules['sort-imports']).toBeDefined();
    expect(cjsPlugin.rules['sort-named-imports']).toBeDefined();
    expect(cjsPlugin.configs.recommended).toHaveLength(1);
    expect(cjsPlugin.default).toBe(cjsPlugin);
  });

  it('fixes through a real ESLint instance with configs.recommended', async () => {
    const eslint = new ESLint({
      overrideConfigFile: true,
      baseConfig: esmPlugin.configs.recommended,
      fix: true,
    });
    const [result] = await eslint.lintText(
      "import { a } from 'x';\nimport { bbbb } from 'yyyy';\n",
      { filePath: 'component.js' },
    );
    expect(result?.output).toBe("import { bbbb } from 'yyyy';\nimport { a } from 'x';\n");
  });

  it('honours a file-wide eslint-disable for the real rule id', async () => {
    const eslint = new ESLint({
      overrideConfigFile: true,
      baseConfig: esmPlugin.configs.all,
    });
    const [result] = await eslint.lintText(
      [
        '/* eslint-disable import-sorter/sort-imports */',
        "import { a } from 'x';",
        "import { bbbb } from 'yyyy';",
        '',
      ].join('\n'),
      { filePath: 'component.js' },
    );
    const ruleMessages = result?.messages.filter(
      (message) => message.ruleId === 'import-sorter/sort-imports',
    );
    expect(ruleMessages).toEqual([]);
  });

  it('converges in a single verifyAndFix run with both rules enabled', () => {
    const linter = new Linter();
    const config: Linter.Config = {
      plugins: { 'import-sorter': esmPlugin as never },
      languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
      rules: {
        'import-sorter/sort-imports': 'error',
        'import-sorter/sort-named-imports': 'error',
      },
    };
    const code = "import { z, aab } from 'x';\nimport { bbbb } from 'yyyy';\n";
    const first = linter.verifyAndFix(code, config, 'file.js');
    expect(first.messages).toEqual([]);
    expect(first.output).toBe("import { bbbb } from 'yyyy';\nimport { aab, z } from 'x';\n");

    const second = linter.verifyAndFix(first.output, config, 'file.js');
    expect(second.fixed).toBe(false);
  });
});
