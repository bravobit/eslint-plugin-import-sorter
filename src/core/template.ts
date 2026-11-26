import * as ng from '@angular-eslint/bundled-angular-compiler';
import { htmlElementAttributes } from 'html-element-attributes';
import { svgElementAttributes } from 'svg-element-attributes';

/**
 * Angular template formatting, on the raw HTML tree of the Angular compiler: attributes as written
 * (`[x]`, `(y)`, `*z`, `#ref`), control flow blocks as blocks, exact source spans.
 *
 * What changes is only whitespace, attribute order and the way an empty element closes. Text, attribute
 * values, block parameters, comments and the content of `pre`/`textarea` keep their characters; they only
 * move as a whole. Angular drops whitespace-only text between elements and collapses the rest, so
 * whitespace is only added where it does not show: between elements, and at the edges of the content of
 * block-level elements.
 */

export type TemplateNode = ng.Element | ng.Text | ng.Comment | ng.Block | ng.LetDeclaration | ng.Expansion;

const INDENT = 4;

/** Blocks that continue the block before them: `} @else {`. */
const CONNECTED_BLOCKS = new Set(['else', 'else if', 'empty', 'placeholder', 'loading', 'error']);

/** Phrasing elements: a line break inside them shows as a space, so their text never moves. */
const INLINE_ELEMENTS = new Set([
  'a', 'abbr', 'b', 'bdi', 'bdo', 'br', 'cite', 'code', 'data', 'dfn', 'em', 'i', 'img', 'input', 'kbd',
  'label', 'mark', 'q', 's', 'samp', 'select', 'small', 'span', 'strong', 'sub', 'sup', 'textarea', 'time',
  'u', 'var', 'wbr',
]);

/** Elements whose content is used exactly as written. */
const RAW_CONTENT_ELEMENTS = new Set(['pre', 'textarea', 'script', 'style']);

export interface ParsedTemplate {
  readonly text: string;
  readonly nodes: TemplateNode[];
}

/** Parses a template; `null` when it has errors (nothing is formatted then). */
export function parseTemplate(text: string): ParsedTemplate | null {
  const result = new ng.HtmlParser().parse(text, 'template.html', {
    tokenizeExpansionForms: true,
    tokenizeBlocks: true,
    tokenizeLet: true,
  });
  if (result.errors.length > 0) return null;
  return { text, nodes: result.rootNodes as TemplateNode[] };
}

/** A whole HTML document (index.html) rather than a component template. */
export function isDocument(template: ParsedTemplate): boolean {
  return /^\s*<!doctype/i.test(template.text)
    || template.nodes.some(node => node instanceof ng.Element && node.name.toLowerCase() === 'html');
}

// ---------------------------------------------------------------------------------------------------------
// Attribute order
// ---------------------------------------------------------------------------------------------------------

const GLOBAL_HTML_ATTRIBUTES = new Set(htmlElementAttributes['*']);
const GLOBAL_SVG_ATTRIBUTES = new Set((svgElementAttributes['*'] ?? []).map(name => name.toLowerCase()));

function localName(element: ng.Element): string {
  // Foreign elements come as ":svg:path".
  return element.name.replace(/^:[^:]+:/, '');
}

function isForeign(element: ng.Element): boolean {
  return element.name.startsWith(':');
}

function isHtmlAttribute(element: ng.Element, name: string): boolean {
  const lower = name.toLowerCase();
  if (lower === 'role' || lower.startsWith('aria-') || lower.startsWith('data-') || lower.startsWith('xmlns') || lower.startsWith('xlink:')) {
    return true;
  }
  const local = localName(element);
  if (isForeign(element)) {
    return GLOBAL_SVG_ATTRIBUTES.has(lower)
      || (svgElementAttributes[local] ?? []).some(attribute => attribute.toLowerCase() === lower);
  }
  return GLOBAL_HTML_ATTRIBUTES.has(lower) || (htmlElementAttributes[local.toLowerCase()] ?? []).includes(lower);
}

/**
 * 0 `*structural`, 1 `[(two-way)]`, 2 `[input]`, 3 `(output)`, 4 Angular attributes (anything that is not
 * an HTML attribute of the element: directives, static inputs, `let-x`, `i18n`), 5 HTML attributes, 6 `#ref`.
 */
export function attributeGroup(element: ng.Element, name: string): number {
  if (name.startsWith('*')) return 0;
  if (name.startsWith('[(') || name.startsWith('bindon-')) return 1;
  if (name.startsWith('[') || name.startsWith('bind-')) return 2;
  if (name.startsWith('(') || name.startsWith('on-')) return 3;
  if (name.startsWith('#') || name.startsWith('ref-')) return 6;
  if (name.startsWith('let-') || name.startsWith('@') || name === 'i18n' || name.startsWith('i18n-')) return 4;
  return isHtmlAttribute(element, name) ? 5 : 4;
}

/** The attributes of an element in the order they belong in; within a group the order of the author stays. */
export function sortAttributes(element: ng.Element): ng.Attribute[] {
  return element.attrs
    .map((attribute, index) => ({ attribute, index, group: attributeGroup(element, attribute.name) }))
    .sort((a, b) => a.group - b.group || a.index - b.index)
    .map(entry => entry.attribute);
}

/** Every element in the tree, depth first. */
export function collectElements(nodes: TemplateNode[], into: ng.Element[] = []): ng.Element[] {
  for (const node of nodes) {
    if (node instanceof ng.Element) into.push(node);
    if (node instanceof ng.Element || node instanceof ng.Block) collectElements(node.children as TemplateNode[], into);
  }
  return into;
}

// ---------------------------------------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------------------------------------

function start(node: { sourceSpan: ng.ParseSourceSpan }): number {
  return node.sourceSpan.start.offset;
}

function end(node: { sourceSpan: ng.ParseSourceSpan }): number {
  return node.sourceSpan.end.offset;
}

function newlines(value: string): number {
  let count = 0;
  for (const char of value) if (char === '\n') count++;
  return count;
}

/** Column of the last line of `value`, when it starts at column `column`. */
function columnAfter(value: string, column: number): number {
  const lastBreak = value.lastIndexOf('\n');
  return lastBreak === -1 ? column + value.length : value.length - lastBreak - 1;
}

/** Moves the lines after the first by `delta` columns, never past the start of the line. */
function shift(value: string, delta: number): string {
  if (delta === 0 || !value.includes('\n')) return value;
  // Lines with only whitespace stay as they are.
  return value.replace(/\n([ \t]*)(?=\S)/g, (_, indentation: string) => {
    const width = Math.max(0, indentation.length + delta);
    return '\n' + ' '.repeat(width);
  });
}

/** `{{x}}` → `{{ x }}`; interpolations with braces inside are left alone. */
function spaceInterpolations(value: string): string {
  return value.replace(/\{\{([^{}]*?)\}\}/g, (match, inner: string) => {
    const trimmed = inner.trim();
    return trimmed === '' ? match : `{{ ${trimmed} }}`;
  });
}

export function formatTemplate(template: ParsedTemplate): string {
  const { text } = template;

  const columnOf = (offset: number): number => offset - (text.lastIndexOf('\n', offset - 1) + 1);
  const lineIndentation = (offset: number): number =>
    (/^[ \t]*/.exec(text.slice(text.lastIndexOf('\n', offset - 1) + 1)) as RegExpExecArray)[0].length;
  const raw = (node: { sourceSpan: ng.ParseSourceSpan }): string => text.slice(start(node), end(node));
  const isWhitespace = (node: TemplateNode): node is ng.Text => node instanceof ng.Text && raw(node).trim() === '';

  const tagName = (element: ng.Element): string =>
    /^<([^\s/>]+)/.exec(text.slice(element.startSourceSpan.start.offset))?.[1] ?? localName(element);

  const isInlineNode = (node: TemplateNode): boolean => {
    if (node instanceof ng.Text) return true;
    if (node instanceof ng.Element) return isForeign(node) || INLINE_ELEMENTS.has(localName(node).toLowerCase());
    return false;
  };

  /** Elements where text may not move: inline elements, components and ng-container / ng-template. */
  const keepsTextInPlace = (element: ng.Element): boolean => {
    const name = localName(element).toLowerCase();
    return isForeign(element) || INLINE_ELEMENTS.has(name) || name.includes('-');
  };

  const isEmpty = (element: ng.Element): boolean => (element.children as TemplateNode[]).every(isWhitespace);

  /** The opening tag, its first attribute on the line of the tag and the others aligned under it. */
  const printOpeningTag = (element: ng.Element, column: number, close: '>' | '/>'): string => {
    const name = tagName(element);
    let out = '<' + name;
    const attributeColumn = column + name.length + 2;
    element.attrs.forEach((attribute, index) => {
      out += index === 0 ? ' ' : '\n' + ' '.repeat(attributeColumn);
      out += shift(raw(attribute), attributeColumn - columnOf(start(attribute)));
    });
    return out + close;
  };

  const printElement = (element: ng.Element, column: number, indent: number): string => {
    const name = tagName(element);
    const local = localName(element).toLowerCase();

    if (isEmpty(element) && !RAW_CONTENT_ELEMENTS.has(local)) {
      if (!isForeign(element) && ng.getHtmlTagDefinition(local).isVoid) {
        return printOpeningTag(element, column, '>');
      }
      const selfClosing = local === 'ng-content'
        ? element.isSelfClosing
        : isForeign(element) || (local.includes('-') && !local.startsWith('ng-'));
      return selfClosing
        ? printOpeningTag(element, column, '/>')
        : printOpeningTag(element, column, '>') + `</${name}>`;
    }

    const opening = printOpeningTag(element, column, '>');
    const closing = `</${name}>`;

    if (RAW_CONTENT_ELEMENTS.has(local)) {
      const contentStart = element.startSourceSpan.end.offset;
      const contentEnd = element.endSourceSpan?.start.offset ?? end(element);
      return opening + text.slice(contentStart, contentEnd) + closing;
    }

    const children = element.children as TemplateNode[];
    const content = children.filter(child => !isWhitespace(child));
    const hasText = content.some(child => child instanceof ng.Text);
    // Written as a block when a line break comes before the first character of the content.
    const authorBlock = (/^\s*/.exec(text.slice(element.startSourceSpan.end.offset)) as RegExpExecArray)[0].includes('\n');
    const canSplit = !hasText || !keepsTextInPlace(element);

    let block = authorBlock;
    let inline: string | null = null;
    if (!block && canSplit) {
      if (content.some(child => !isInlineNode(child)) || (!keepsTextInPlace(element) && opening.includes('\n'))) {
        block = true;
      } else {
        inline = printRun(children, columnAfter(opening, column), indent, lineIndentation(element.startSourceSpan.start.offset));
        block = inline.includes('\n');
      }
    }

    if (!block) {
      return opening + (inline ?? printRun(children, columnAfter(opening, column), indent, lineIndentation(element.startSourceSpan.start.offset))) + closing;
    }
    const body = printChildren(children, indent + INDENT);
    return opening + (body === '' ? '' : '\n' + body) + '\n' + ' '.repeat(indent) + closing;
  };

  const printBlockHeader = (block: ng.Block, column: number): string => {
    const header = text.slice(block.startSourceSpan.start.offset, block.startSourceSpan.end.offset);
    return shift(header.replace(/\s*\{$/, ' {'), column - columnOf(block.startSourceSpan.start.offset));
  };

  /** A block and the blocks connected to it: `@if (...) {` … `} @else {` … `}`. */
  const printBlockChain = (blocks: ng.Block[], indent: number): string => {
    let out = '';
    for (const block of blocks) {
      out += out === '' ? printBlockHeader(block, indent) : ' ' + printBlockHeader(block, columnAfter(out, indent) + 1);
      const body = printChildren(block.children as TemplateNode[], indent + INDENT);
      out += (body === '' ? '' : '\n' + body) + '\n' + ' '.repeat(indent) + '}';
    }
    return out;
  };

  /**
   * Nodes on one line, as written; only elements inside are formatted. `sourceIndent` is the indentation
   * of the source line the run started on, which lands on `indent`.
   */
  const printRun = (nodes: TemplateNode[], column: number, indent: number, sourceIndent: number): string => {
    let out = '';
    for (const node of nodes) {
      const at = columnAfter(out, column);
      if (node instanceof ng.Text) {
        // Text moves as a whole: its lines keep their indentation relative to its first line, which
        // lands on the indentation of the line the run is on (a multi-line interpolation stays readable).
        const value = spaceInterpolations(raw(node));
        const leading = (/^\s*/.exec(value) as RegExpExecArray)[0];
        const baseline = leading.includes('\n')
          ? leading.length - leading.lastIndexOf('\n') - 1
          : sourceIndent;
        out += shift(value, indent - baseline).replace(/[ \t]+(?=\n)/g, '');
      } else if (node instanceof ng.Element) {
        out += printElement(node, at, indent);
      } else if (node instanceof ng.Block) {
        out += printBlockChain([node], indent);
      } else {
        out += shift(raw(node), at - columnOf(start(node)));
      }
    }
    return out;
  };

  interface Group {
    nodes: TemplateNode[];
    blankLineBefore: boolean;
  }

  /**
   * Splits content into lines: at whitespace with a line break, around block-level elements, components,
   * blocks, comments and `@let`. Text and inline elements that touch each other stay on one line.
   */
  const groupChildren = (children: TemplateNode[]): Group[] => {
    const groups: Group[] = [];
    let current: TemplateNode[] | null = null;
    let blankLine = false;

    const push = (nodes: TemplateNode[]): void => {
      groups.push({ nodes, blankLineBefore: blankLine && groups.length > 0 });
      blankLine = false;
    };
    const flush = (): void => {
      if (current === null) return;
      while (current.length > 0 && isWhitespace(current[current.length - 1] as TemplateNode)) current.pop();
      if (current.length > 0) push(current);
      current = null;
    };

    for (const child of children) {
      if (isWhitespace(child)) {
        const breaks = newlines(raw(child));
        if (breaks > 0) {
          flush();
          if (breaks > 1) blankLine = true;
        } else if (current !== null) {
          current.push(child);
        }
        continue;
      }
      if (child instanceof ng.Block && CONNECTED_BLOCKS.has(child.name) && current === null) {
        const previous = groups[groups.length - 1];
        if (previous && previous.nodes[previous.nodes.length - 1] instanceof ng.Block) {
          previous.nodes.push(child);
          blankLine = false;
          continue;
        }
      }
      if (!isInlineNode(child)) {
        flush();
        push([child]);
        continue;
      }
      if (current === null) current = [];
      current.push(child);
    }
    flush();
    return groups;
  };

  const printGroup = (group: Group, indent: number): string => {
    const nodes = group.nodes;
    const first = nodes[0] as TemplateNode;
    if (first instanceof ng.Block) return ' '.repeat(indent) + printBlockChain(nodes as ng.Block[], indent);

    // The source indentation of the line the group's first character is on.
    const contentStart = start(first) + (first instanceof ng.Text ? (/^\s*/.exec(raw(first)) as RegExpExecArray)[0].length : 0);
    let line = printRun(nodes, indent, indent, lineIndentation(contentStart));
    if (first instanceof ng.Text) line = line.replace(/^\s+/, '');
    if (nodes[nodes.length - 1] instanceof ng.Text) line = line.replace(/\s+$/, '');
    return ' '.repeat(indent) + line;
  };

  const printChildren = (children: TemplateNode[], indent: number): string =>
    groupChildren(children)
      .map(group => (group.blankLineBefore ? '\n' : '') + printGroup(group, indent))
      .join('\n');

  const body = printChildren(template.nodes, 0);
  return body === '' ? '' : body + '\n';
}
