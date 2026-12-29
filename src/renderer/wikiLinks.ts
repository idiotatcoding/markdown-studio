import type { MarkdownIt } from 'markdown-it';

// Un `type`, no una `interface`: así encaja en `meta`, que es un objeto cualquiera.
export type WikiToken = {
  /** Documento al que apunta. */
  target: string;
  /** Lo mismo, tal como está escrito. */
  source: string;
  /** Cuántas veces aparece antes lo mismo en el bloque, por ejemplo como código. */
  before: number;
  block: Block;
};

/** Texto en el que está. Una nota al pie en línea acaba lejos del suyo. */
interface Block {
  line: number;
  /** Texto de las celdas de la misma fila, si es una tabla, y cuántas van antes. */
  cells: string[];
  cell: number;
}

interface BlockEnv {
  block?: Block;
}

/** Destino interno de un enlace a otro documento. La vista previa lo abre sin salir de la aplicación. */
export const WIKI_PREFIX = '#wiki/';

/**
 * `[[Documento]]`, `[[carpeta/Documento]]` y `[[Documento|texto]]`. `[[1]](url)` sigue siendo un
 * enlace normal de Markdown.
 */
export function wikiLinks(md: MarkdownIt): void {
  // La regla de siempre, que además anota qué bloque se está leyendo.
  md.core.ruler.at('inline', (state) => {
    const env = state.env as BlockEnv;
    let line = 0;
    let cells: string[] = [];
    for (const token of state.tokens) {
      if (token.map && token.nesting >= 0) {
        [line] = token.map;
        cells = [];
      }
      if (token.type !== 'inline') continue;
      env.block = { line, cells, cell: cells.length };
      cells.push(token.content);
      token.children ??= [];
      state.md.inline.parse(token.content, state.md, state.env, token.children);
    }
  });

  md.inline.ruler.before('link', 'wikilink', (state, silent) => {
    const { src, pos, posMax } = state;
    if (!src.startsWith('[[', pos)) return false;
    const end = src.indexOf(']]', pos + 2);
    if (end === -1 || end + 2 > posMax || /[([]/.test(src[end + 2] ?? '')) return false;
    const inner = src.slice(pos + 2, end);
    const [source = '', ...alias] = inner.split('|');
    const target = source.trim();
    if (!target || /[[\]\n]/.test(inner)) return false;
    if (!silent) {
      const token = state.push('wikilink', 'a', 0);
      token.content = alias.join('|').trim() || target;
      const { block = { line: 0, cells: [], cell: 0 } } = state.env as BlockEnv;
      const before = src.slice(0, pos).split(`[[${source}`).length - 1;
      token.meta = { target, source, before, block } satisfies WikiToken;
    }
    state.pos = end + 2;
    return true;
  });

  md.renderer.rules.wikilink = (tokens, index) => {
    const token = tokens[index];
    const { target } = token?.meta as WikiToken;
    const href = WIKI_PREFIX + encodeURIComponent(target.replace(/\p{Cs}/gu, ''));
    return `<a class="md-wikilink" href="${href}">${md.utils.escapeHtml(token?.content ?? '')}</a>`;
  };
}
