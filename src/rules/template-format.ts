import type { Rule } from 'eslint';
import { formatTemplate, isDocument, parseTemplate } from '../core/template.js';

/** Lines with their line break, so that joined slices are exactly the source. */
function splitLines(value: string): string[] {
  return value.match(/[^\n]*\n|[^\n]+$/g) ?? [];
}

interface Hunk {
  /** Lines `[from, to)` of the source become lines `[replaceFrom, replaceTo)` of the formatted text. */
  from: number;
  to: number;
  replaceFrom: number;
  replaceTo: number;
}

/** Changed line ranges, by longest common subsequence; one hunk for very large inputs. */
function diffLines(before: string[], after: string[]): Hunk[] {
  let head = 0;
  while (head < before.length && head < after.length && before[head] === after[head]) head++;
  let tail = 0;
  while (
    tail < before.length - head && tail < after.length - head
    && before[before.length - 1 - tail] === after[after.length - 1 - tail]
  ) tail++;
  const a = before.slice(head, before.length - tail);
  const b = after.slice(head, after.length - tail);
  if (a.length === 0 && b.length === 0) return [];
  if (a.length * b.length > 4_000_000) {
    return [{ from: head, to: head + a.length, replaceFrom: head, replaceTo: head + b.length }];
  }

  const width = b.length + 1;
  const lengths = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lengths[i * width + j] = a[i] === b[j]
        ? (lengths[(i + 1) * width + j + 1] as number) + 1
        : Math.max(lengths[(i + 1) * width + j] as number, lengths[i * width + j + 1] as number);
    }
  }

  const hunks: Hunk[] = [];
  let i = 0;
  let j = 0;
  let open: Hunk | null = null;
  const close = (): void => {
    if (open) hunks.push(open);
    open = null;
  };
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      close();
      i++;
      j++;
      continue;
    }
    open ??= { from: head + i, to: head + i, replaceFrom: head + j, replaceTo: head + j };
    if (j < b.length && (i === a.length || (lengths[i * width + j + 1] as number) >= (lengths[(i + 1) * width + j] as number))) {
      j++;
      open.replaceTo = head + j;
    } else {
      i++;
      open.to = head + i;
    }
  }
  close();
  return hunks;
}

const templateFormat: Rule.RuleModule = {
  meta: {
    type: 'layout',
    docs: {
      description: 'Format Angular templates: indentation, one attribute per line, line breaks and empty elements.',
      url: 'https://github.com/bravobit/eslint-plugin-waterfall/blob/main/docs/rules/template-format.md',
    },
    fixable: 'whitespace',
    schema: [],
    messages: {
      unformatted: 'Template formatting differs here.',
    },
  },

  create(context) {
    return {
      Program() {
        const source = context.sourceCode.text;
        const crlf = source.includes('\r\n');
        const text = crlf ? source.replace(/\r\n/g, '\n') : source;
        const template = parseTemplate(text);
        // A whole document (index.html) is no Angular template: components can't close themselves there.
        if (template === null || isDocument(template)) return;

        let formatted = formatTemplate(template);
        if (!text.endsWith('\n')) formatted = formatted.replace(/\n$/, '');
        if (formatted === text) return;

        const eol = crlf ? '\r\n' : '\n';
        const before = splitLines(text);
        const after = splitLines(formatted);
        // Offsets in the source as it is, with its own line breaks.
        const offsets = [0];
        for (const line of before) offsets.push((offsets[offsets.length - 1] as number) + line.length + (crlf && line.endsWith('\n') ? 1 : 0));

        const hunks = diffLines(before, after);
        if (hunks.length === 0) return;
        const first = hunks[0] as Hunk;
        const last = hunks[hunks.length - 1] as Hunk;
        // The hunks depend on each other (a tag that closes itself on one line, its closing tag gone on
        // another), so every report carries the one fix for everything between the first and the last.
        const rangeStart = offsets[first.from] as number;
        const rangeEnd = offsets[last.to] as number;
        const replacement = after.slice(first.replaceFrom, last.replaceTo).join('').replace(/\n/g, eol);

        for (const hunk of hunks) {
          const lastLine = Math.max(hunk.from, hunk.to - 1);
          context.report({
            messageId: 'unformatted',
            loc: {
              start: { line: hunk.from + 1, column: 0 },
              end: { line: lastLine + 1, column: (before[lastLine] ?? '').replace(/\n$/, '').length },
            },
            fix: fixer => fixer.replaceTextRange([rangeStart, rangeEnd], replacement),
          });
        }
      },
    };
  },
};

export default templateFormat;
