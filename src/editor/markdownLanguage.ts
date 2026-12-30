import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import type { LanguageSupport } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { setHtmlCompletionSource } from './langHtmlStub';

const FENCE = /^---\s*$/;
const HTML_TAG = /<[a-z!/]/i;
const CODE_FENCE = /^[ \t>]*(?:```|~~~)[ \t]*\w/m;

/** Gramáticas que se descargan solo si el documento las usa. */
export interface Extras {
  html: boolean;
  code: boolean;
}

export const extrasFor = (text: string): Extras => ({
  html: HTML_TAG.test(text),
  code: CODE_FENCE.test(text),
});

/**
 * Las propiedades del principio, que si no se leerían como un encabezado subrayado por sus guiones.
 * Mientras no tienen cierre, terminan en la primera línea en blanco.
 */
const frontMatter: NonNullable<Parameters<typeof markdown>[0]>['extensions'] = {
  defineNodes: [{ name: 'FrontMatter', block: true, style: tags.meta }],
  parseBlock: [
    {
      name: 'FrontMatter',
      before: 'HorizontalRule',
      parse: (context, line) => {
        const first = context.peekLine();
        if (context.lineStart !== 0 || !FENCE.test(line.text) || !/^(?:#|---|["'\p{L}_-][^:]*:)/u.test(first)) {
          return false;
        }
        while (context.nextLine() && !FENCE.test(line.text) && line.text.trim() !== '');
        const closed = FENCE.test(line.text);
        const end = closed ? context.lineStart + line.text.length : context.prevLineEnd();
        if (closed) context.nextLine();
        context.addElement(context.elt('FrontMatter', 0, end));
        return true;
      },
    },
  ],
};

// El pegado de URL propio también respeta los bloques de código (ver smartPaste.ts).
const base = { base: markdownLanguage, pasteURLAsLink: false, extensions: frontMatter };

/** GFM sin gramáticas incrustadas: es lo que entra en el bundle inicial. */
export function gfm(): LanguageSupport {
  return markdown({ ...base, completeHTMLTags: false });
}

/**
 * GFM con HTML (resaltado y autocompletado) o con el índice de lenguajes para los bloques de
 * código. Cada lenguaje se descarga cuando aparece.
 */
export async function gfmWith(extras: Extras): Promise<LanguageSupport> {
  const [html, data] = await Promise.all([
    extras.html ? import('@codemirror/lang-html') : null,
    extras.code ? import('@codemirror/language-data') : null,
  ]);
  if (html) setHtmlCompletionSource(html.htmlCompletionSource);
  return markdown({
    ...base,
    completeHTMLTags: html !== null,
    ...(html ? { htmlTagLanguage: html.html({ matchClosingTags: false }) } : {}),
    ...(data ? { codeLanguages: data.languages } : {}),
  });
}
