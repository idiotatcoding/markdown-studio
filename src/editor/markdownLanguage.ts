import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import type { LanguageSupport } from '@codemirror/language';
import { setHtmlCompletionSource } from './langHtmlStub';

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

// El pegado de URL propio también respeta los bloques de código (ver smartPaste.ts).
const base = { base: markdownLanguage, pasteURLAsLink: false };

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
