import type { Rule } from 'eslint';
import { collectElements, isDocument, parseTemplate, sortAttributes } from '../core/template.js';

const templateAttributeOrder: Rule.RuleModule = {
  meta: {
    type: 'layout',
    docs: {
      description: 'Order the attributes of Angular template elements: *structural, [(two-way)], [input], (output), Angular attributes, HTML attributes, #ref; within each group the order of the author stays.',
      url: 'https://github.com/bravobit/eslint-plugin-waterfall/blob/main/docs/rules/template-attribute-order.md',
    },
    fixable: 'code',
    schema: [],
    messages: {
      unordered: 'Attributes of <{{name}}> should be ordered: {{order}}.',
    },
  },

  create(context) {
    return {
      Program() {
        const text = context.sourceCode.text;
        const template = parseTemplate(text);
        if (template === null || isDocument(template)) return;

        for (const element of collectElements(template.nodes)) {
          const attributes = element.attrs;
          if (attributes.length < 2) continue;
          const sorted = sortAttributes(element);
          if (sorted.every((attribute, index) => attribute === attributes[index])) continue;

          const first = attributes[0] as (typeof attributes)[number];
          const last = attributes[attributes.length - 1] as (typeof attributes)[number];
          const rangeStart = first.sourceSpan.start.offset;
          const rangeEnd = last.sourceSpan.end.offset;
          // The sorted attributes go into the slots of the old ones; the whitespace between stays.
          let replacement = '';
          sorted.forEach((attribute, index) => {
            replacement += text.slice(attribute.sourceSpan.start.offset, attribute.sourceSpan.end.offset);
            const next = attributes[index + 1];
            if (next) replacement += text.slice((attributes[index] as typeof next).sourceSpan.end.offset, next.sourceSpan.start.offset);
          });

          context.report({
            messageId: 'unordered',
            data: {
              name: element.name.replace(/^:[^:]+:/, ''),
              order: sorted.map(attribute => attribute.name).join(', '),
            },
            loc: {
              start: context.sourceCode.getLocFromIndex(rangeStart),
              end: context.sourceCode.getLocFromIndex(rangeEnd),
            },
            fix: fixer => fixer.replaceTextRange([rangeStart, rangeEnd], replacement),
          });
        }
      },
    };
  },
};

export default templateAttributeOrder;
