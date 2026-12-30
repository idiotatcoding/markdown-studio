import createMarkdownIt, { type StateCore, type Token } from 'markdown-it';
import footnote from 'markdown-it-footnote';
import type { CalloutKind, Heading, RenderedBlock, RenderLabels, WikiLink } from '../types';
import { findFrontmatter } from '../frontmatter/block';
import { cards, questionsIn } from './cards';
import { math } from './math';
import { wikiLinks, type WikiToken } from './wikiLinks';

interface RenderEnv {
  labels: RenderLabels;
}

const md = createMarkdownIt({ html: true, linkify: true }).use(footnote).use(math).use(wikiLinks).use(cards);
const { escapeHtml } = md.utils;

// GFM enlaza `www.` y direcciones completas, pero no `README.md` ni otros nombres con punto.
md.linkify.set({ fuzzyLink: true });
const matchLinks = md.linkify.match.bind(md.linkify);
md.linkify.match = (text) =>
  matchLinks(text)?.filter((link) => link.schema !== '' || /^www\./i.test(link.raw)) ?? null;

/* Reglas sobre los tokens */

function eachInline(state: StateCore, visit: (inline: Token, index: number) => void): void {
  state.tokens.forEach((token, index) => {
    if (token.type === 'inline') visit(token, index);
  });
}

const plainText = (inline: Token): string =>
  (inline.children ?? [])
    .map((child) => (child.type === 'softbreak' ? ' ' : child.type.startsWith('html') ? '' : child.content))
    .join('')
    .trim();

/** Frontmatter al principio del documento: no se muestra. Se edita en su panel. */
md.block.ruler.before('hr', 'frontmatter', (state, startLine, _endLine, silent) => {
  if (startLine !== 0 || state.blkIndent !== 0) return false;
  const block = findFrontmatter(state.src);
  if (!block) return false;
  // Hasta la línea de cierre, incluida.
  if (!silent) state.line = state.src.slice(0, block.end).trimEnd().split('\n').length;
  return true;
});

/** La alineación pasa de `style` a clases: el saneado elimina todos los `style`. */
md.core.ruler.push('table_align', (state) => {
  for (const token of state.tokens) {
    if (token.type !== 'th_open' && token.type !== 'td_open') continue;
    const align = /^text-align:(left|center|right)$/.exec(String(token.attrGet('style')))?.[1];
    token.attrs = (token.attrs ?? []).filter(([name]) => name !== 'style');
    if (align) token.attrJoin('class', `md-align-${align}`);
  }
});

md.core.ruler.push('heading_ids', (state) => {
  const used = new Set<string>();
  eachInline(state, (inline, index) => {
    const heading = state.tokens[index - 1];
    if (heading?.type !== 'heading_open') return;
    const base =
      plainText(inline)
        .toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '')
        .replace(/\s/g, '-') || 'seccion';
    let slug = base;
    for (let n = 1; used.has(slug); n++) slug = `${base}-${n}`;
    used.add(slug);
    heading.attrSet('id', slug);
  });
});

md.core.ruler.push('tasks', (state) => {
  eachInline(state, (inline, index) => {
    const item = state.tokens[index - 2];
    const text = inline.children?.[0];
    if (item?.type !== 'list_item_open' || text?.type !== 'text' || !inline.map) return;
    const mark = /^\[([ xX])\]\s+/.exec(text.content);
    if (!mark) return;
    text.content = text.content.slice(mark[0].length);
    const box = new state.Token('task_checkbox', 'input', 0);
    box.attrs = [
      ['type', 'checkbox'],
      ['class', 'md-task'],
      ['aria-label', plainText(inline)],
    ];
    if (mark[1] !== ' ') box.attrs.push(['checked', '']);
    box.map = inline.map;
    inline.children?.unshift(box);
    item.attrJoin('class', 'md-task-item');
  });
});

md.core.ruler.push('callouts', (state) => {
  const { tokens } = state;
  for (let i = tokens.length - 1; i >= 0; i--) {
    const open = tokens[i];
    const inline = tokens[i + 2];
    if (open?.type !== 'blockquote_open' || inline?.type !== 'inline') continue;
    const children = inline.children ?? [];
    const kind = /^\[!(note|tip|important|warning|caution)\]\s*$/i.exec(children[0]?.content ?? '');
    if (!kind?.[1] || (children[1] && !/^(soft|hard)break$/.test(children[1].type))) continue;

    const name = kind[1].toLowerCase() as CalloutKind;
    const close = tokens.find(
      (token, at) => at > i && token.type === 'blockquote_close' && token.level === open.level,
    );
    open.tag = 'div';
    if (close) close.tag = 'div';
    open.attrJoin('class', `md-callout md-callout-${name}`);
    children.splice(0, 2);
    const title = new state.Token('callout_title', 'p', 0);
    title.info = name;
    // Un aviso que solo tiene la marca no deja un párrafo vacío.
    tokens.splice(i + 1, children.length === 0 ? 3 : 0, title);
  }
});

/* Salida */

const env = (value: unknown) => value as RenderEnv;

md.renderer.rules.task_checkbox = (tokens, index, _options, _env, self) =>
  `<input${self.renderAttrs(tokens[index] as Token)}> `;

md.renderer.rules.callout_title = (tokens, index, _options, context) => {
  const kind = tokens[index]?.info as CalloutKind;
  return `<p class="md-callout-title">${escapeHtml(env(context).labels.callouts[kind])}</p>\n`;
};

md.renderer.rules.table_open = (tokens, index, _options, _env, self) =>
  `<div class="md-table"><table${self.renderAttrs(tokens[index] as Token)}>\n`;
md.renderer.rules.table_close = () => '</table></div>\n';

const formula = (tag: string, className: string, attrs: string, content: string) =>
  `<${tag} class="md-math ${className}"${attrs}>${escapeHtml(content)}</${tag}>`;
md.renderer.rules.math_inline = (tokens, index) =>
  formula('span', '', '', tokens[index]?.content ?? '');
md.renderer.rules.math_display = (tokens, index) =>
  formula('span', 'md-math-display', '', tokens[index]?.content ?? '');
md.renderer.rules.math_block = (tokens, index, _options, _env, self) =>
  formula(
    'div',
    'md-math-display',
    self.renderAttrs(tokens[index] as Token),
    tokens[index]?.content ?? '',
  );

md.renderer.rules.fence = (tokens, index, _options, _env, self) => {
  const token = tokens[index] as Token;
  const attrs = self.renderAttrs(token);
  const language = /^[\w+#.-]+/.exec(token.info.trim())?.[0].toLowerCase();
  if (language === 'math') return formula('div', 'md-math-display', attrs, token.content);
  const className = language ? ` class="language-${escapeHtml(language)}"` : '';
  return `<pre${attrs}><code${className}>${escapeHtml(token.content)}</code></pre>\n`;
};

md.renderer.rules.footnote_block_open = (_tokens, _index, _options, context) =>
  `<section class="md-footnotes" aria-label="${escapeHtml(env(context).labels.footnotes)}"><ol>\n`;
md.renderer.rules.footnote_anchor = (tokens, index, _options, context) => {
  const { id, subId } = tokens[index]?.meta as { id: number; subId: number };
  const name = `${id + 1}${subId > 0 ? `:${subId}` : ''}`;
  const label = escapeHtml(`${env(context).labels.footnoteBack} ${name}`);
  return ` <a href="#fnref${name}" class="md-footnote-back" aria-label="${label}">\u2191</a>`;
};

/* Bloques */

const VOID_TAGS = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i;

/**
 * Para cada bloque HTML que abre una etiqueta, el bloque que la cierra. Una sin cerrar no cuenta: si
 * no, el resto del documento sería un solo bloque y habría que rehacerlo entero en cada tecla.
 */
function htmlRanges(tokens: Token[]): Map<number, number> {
  const ranges = new Map<number, number>();
  const open: { name: string; index: number }[] = [];
  tokens.forEach((token, index) => {
    if (token.type !== 'html_block') return;
    const tags = token.content
      .replace(/<!--[\s\S]*?(?:-->|$)/g, '')
      .matchAll(/<(\/?)([a-z][\w-]*)[^>]*?(\/?)>/gi);
    for (const [, closing, tag = '', selfClosing] of tags) {
      const name = tag.toLowerCase();
      if (!closing) {
        if (!selfClosing && !VOID_TAGS.test(name)) open.push({ name, index });
        continue;
      }
      const at = open.findLastIndex((other) => other.name === name);
      const start = open[at]?.index;
      if (start === undefined) continue;
      open.length = at;
      if (start < index) ranges.set(start, index);
    }
  });
  return ranges;
}

function setLines(tokens: Token[], start: number): void {
  for (const token of tokens) {
    if (token.map && token.nesting >= 0 && token.type !== 'inline') {
      token.attrSet('data-line', String(token.map[0] - start));
    }
    if (token.children) setLines(token.children, start);
  }
}

/** Divide el documento en bloques independientes. `<details>` y similares no se parten. */
export function renderMarkdown(markdown: string, labels: RenderLabels): RenderedBlock[] {
  const context = { labels };
  const tokens = md.parse(markdown, context);
  const blocks: RenderedBlock[] = [];
  let start = 0;
  let depth = 0;
  const ranges = htmlRanges(tokens);
  let htmlEnd = 0;
  tokens.forEach((token, index) => {
    depth += token.nesting;
    htmlEnd = Math.max(htmlEnd, ranges.get(index) ?? 0);
    if ((depth > 0 || index < htmlEnd) && index < tokens.length - 1) return;
    const group = tokens.slice(start, index + 1);
    start = index + 1;
    const line = group[0]?.map?.[0] ?? 0;
    setLines(group, line);
    const questions = questionsIn(group);
    blocks.push({
      unsafeHtml: md.renderer.render(group, md.options, context),
      line,
      ...(questions.length > 0 && { questions }),
    });
  });
  return blocks;
}

/* Consultas */

/** Encabezados del documento. Lo que está en código, comentarios o frontmatter no cuenta. */
export function findHeadings(markdown: string): Heading[] {
  const tokens = md.parse(markdown, {});
  return tokens.flatMap((token, index) => {
    if (token.type !== 'heading_open' || !token.map) return [];
    const inline = tokens[index + 1];
    return [
      {
        level: Number(token.tag.slice(1)),
        text: inline ? plainText(inline) : '',
        line: token.map[0],
        slug: String(token.attrGet('id') ?? ''),
      },
    ];
  });
}

/** Las preguntas de las tarjetas, en su orden. */
export const findQuestions = (markdown: string): string[] =>
  markdown.includes(' :: ') ? questionsIn(md.parse(markdown, {})) : [];

/** Enlaces a otros documentos, con su posición. Lo que está en código no cuenta. */
export function findWikiLinks(markdown: string): WikiLink[] {
  if (!markdown.includes('[[')) return [];
  const starts = [0];
  for (let at = markdown.indexOf('\n'); at !== -1; at = markdown.indexOf('\n', at + 1)) {
    starts.push(at + 1);
  }
  const links = md
    .parse(markdown, {})
    .flatMap(({ children }) => children ?? [])
    .filter(({ type }) => type === 'wikilink')
    .flatMap(({ meta }) => {
      const { target, source, before, block } = meta as WikiToken;
      let from = starts[block.line] ?? 0;
      for (const cell of block.cells.slice(0, block.cell)) {
        const text = cell.replaceAll('|', '\\|');
        from = Math.max(from, markdown.indexOf(text, from)) + text.length;
      }
      from--;
      for (let n = 0; n <= before; n++) {
        from = markdown.indexOf(`[[${source}`, from + 1);
        if (from === -1) return [];
      }
      const end = markdown.indexOf('\n', from);
      const context = markdown.slice(
        markdown.lastIndexOf('\n', from) + 1,
        end === -1 ? undefined : end,
      );
      return [{ target, from, to: markdown.indexOf(']]', from) + 2, context: context.trim() }];
    });
  return links.sort((a, b) => a.from - b.from);
}
