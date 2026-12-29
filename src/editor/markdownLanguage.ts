import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import type { LanguageSupport } from '@codemirror/language';
import { setHtmlCompletionSource } from './langHtmlStub';

const HTML_TAG = /<[a-z!/]/i;

export function containsHtml(text: string): boolean {
  return HTML_TAG.test(text);
}

/** GFM sin gramática HTML: es lo que entra en el bundle inicial. */
export function gfm(): LanguageSupport {
  return markdown({ base: markdownLanguage, completeHTMLTags: false });
}

/** GFM con resaltado y autocompletado de HTML, CSS y JavaScript incrustados. */
export async function gfmWithHtml(): Promise<LanguageSupport> {
  const { html, htmlCompletionSource } = await import('@codemirror/lang-html');
  setHtmlCompletionSource(htmlCompletionSource);
  return markdown({
    base: markdownLanguage,
    htmlTagLanguage: html({ matchClosingTags: false }),
  });
}
