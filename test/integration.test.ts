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

  it('loads via import() with both rules and the css language present', () => {
    expect(esmPlugin.rules['sort-imports']).toBeDefined();
    expect(esmPlugin.rules['sort-declarations']).toBeDefined();
    expect(esmPlugin.languages.css).toBeDefined();
    expect(esmPlugin.meta.name).toBe('@bravobit/eslint-plugin-waterfall');
    expect(esmPlugin.meta.version).toBe(pkg.version);
  });

  it('loads via require() with the same shape, no .default needed', () => {
    const cjsPlugin = require('../dist/index.cjs') as Plugin;
    expect(cjsPlugin.rules['sort-imports']).toBeDefined();
    expect(cjsPlugin.rules['sort-declarations']).toBeDefined();
    expect(cjsPlugin.languages.css).toBeDefined();
    expect(cjsPlugin.configs.recommended).toHaveLength(2);
  });

  it('fixes a JS file through a real ESLint instance with configs.recommended', async () => {
    const eslint = new ESLint({
      overrideConfigFile: true,
      baseConfig: esmPlugin.configs.recommended,
      fix: true,
    });
    const [result] = await eslint.lintText(
      "import { a } from 'x';\nimport { bbbb } from 'yyyy';\n",
      { filePath: 'component.ts' },
    );
    expect(result?.output).toBe("import { bbbb } from 'yyyy';\nimport { a } from 'x';\n");
  });

  it('fixes an SCSS file through a real ESLint instance with configs.recommended', async () => {
    const eslint = new ESLint({
      overrideConfigFile: true,
      baseConfig: esmPlugin.configs.recommended,
      fix: true,
    });
    const [result] = await eslint.lintText(
      '.button {\n  background-color: hotpink;\n  color: red;\n}\n',
      { filePath: 'component.scss' },
    );
    expect(result?.output).toBe(
      '.button {\n  color: red;\n  background-color: hotpink;\n}\n',
    );
  });

  it('honours a file-wide eslint-disable for the import rule id', async () => {
    const eslint = new ESLint({
      overrideConfigFile: true,
      baseConfig: esmPlugin.configs.recommended,
    });
    const [result] = await eslint.lintText(
      [
        '/* eslint-disable waterfall/sort-imports */',
        "import { a } from 'x';",
        "import { bbbb } from 'yyyy';",
        '',
      ].join('\n'),
      { filePath: 'component.ts' },
    );
    const ruleMessages = result?.messages.filter(
      (message) => message.ruleId === 'waterfall/sort-imports',
    );
    expect(ruleMessages).toEqual([]);
  });

  it('honours eslint-disable comments inside CSS files', async () => {
    const eslint = new ESLint({
      overrideConfigFile: true,
      baseConfig: esmPlugin.configs.recommended,
    });
    const [result] = await eslint.lintText(
      [
        '/* eslint-disable waterfall/sort-declarations */',
        '.button {',
        '  background-color: hotpink;',
        '  color: red;',
        '}',
        '',
      ].join('\n'),
      { filePath: 'component.scss' },
    );
    const ruleMessages = result?.messages.filter(
      (message) => message.ruleId === 'waterfall/sort-declarations',
    );
    expect(ruleMessages).toEqual([]);
  });

  it('converges in a single verifyAndFix run', () => {
    const linter = new Linter();
    const config: Linter.Config = {
      plugins: { waterfall: esmPlugin as never },
      languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
      rules: { 'waterfall/sort-imports': 'error' },
    };
    const code = "import { z } from 'x';\nimport { bbbb } from 'yyyy';\n";
    const first = linter.verifyAndFix(code, config, 'file.js');
    expect(first.messages).toEqual([]);
    expect(first.output).toBe("import { bbbb } from 'yyyy';\nimport { z } from 'x';\n");

    const second = linter.verifyAndFix(first.output, config, 'file.js');
    expect(second.fixed).toBe(false);
  });
});
