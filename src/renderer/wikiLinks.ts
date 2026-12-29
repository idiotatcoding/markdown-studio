import type { MarkdownIt } from 'markdown-it';

// Un `type`, no una `interface`: así encaja en `meta`, que es un objeto cualquiera.
export type WikiToken = {
  /** Documento al que apunta. */
  target: string;
  /** Lo mismo, tal como está escrito. */
  source: string;
};

/** Destino interno de un enlace a otro documento. La vista previa lo abre sin salir de la aplicación. */
export const WIKI_PREFIX = '#wiki/';

/**
 * `[[Documento]]`, `[[carpeta/Documento]]` y `[[Documento|texto]]`. `[[1]](url)` sigue siendo un
 * enlace normal de Markdown.
 */
export function wikiLinks(md: MarkdownIt): void {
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
      token.meta = { target, source } satisfies WikiToken;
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
