import type { CompletionSource } from '@codemirror/autocomplete';
import { defineLanguageFacet, Language, LanguageSupport } from '@codemirror/language';
import { NodeType, Parser, Tree } from '@lezer/common';

/**
 * Sustituto de `@codemirror/lang-html` dentro de `@codemirror/lang-markdown` (ver vite.config.ts).
 *
 * lang-markdown importa de forma estática las gramáticas de HTML, CSS y JavaScript, unos 70 KB
 * gzip. El módulo real se descarga cuando el documento contiene HTML (ver htmlLanguage.ts).
 */
const rootType = NodeType.define({ id: 0, name: 'Document', top: true });

class PlainParser extends Parser {
  override createParse(...[input, , ranges]: Parameters<Parser['createParse']>) {
    const from = ranges[0]?.from ?? 0;
    const to = ranges.at(-1)?.to ?? input.length;
    return {
      parsedPos: to,
      stoppedAt: null,
      stopAt: () => undefined,
      advance: () => new Tree(rootType, [], [], to - from),
    };
  }
}

const plain = new LanguageSupport(
  new Language(defineLanguageFacet(), new PlainParser(), [], 'html'),
);

export function html(): LanguageSupport {
  return plain;
}

let realSource: CompletionSource | null = null;

export function setHtmlCompletionSource(source: CompletionSource): void {
  realSource = source;
}

export const htmlCompletionSource: CompletionSource = (context) => realSource?.(context) ?? null;
