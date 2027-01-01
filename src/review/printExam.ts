import { buildSheets } from './examSheets';
import { baseName } from '../export/exportDocument';
import { printContent } from '../export/print';
import { printCss } from '../export/styles';
import { reviewDictionaries } from '../i18n/review';
import { studioDictionaries } from '../i18n/studio';
import type { DocumentId, DocumentTheme, Locale } from '../types';
import examCss from './examSheets.css?inline';
import { type Card, loadDeck, readSources } from './loadDeck';

interface ExamOptions {
  docIds: readonly DocumentId[];
  title: string;
  count: number;
  solutions: boolean;
  locale: Locale;
  theme: DocumentTheme;
  signal: AbortSignal;
}

/** `count` tarjetas al azar y en otro orden. */
export function pickRandom(cards: readonly Card[], count: number, random = Math.random): Card[] {
  const rest = [...cards];
  const picked: Card[] = [];
  while (picked.length < count && rest.length > 0) {
    picked.push(...rest.splice(Math.floor(random() * rest.length), 1));
  }
  return picked;
}

/** Abre la impresión con el examen. Devuelve los documentos que no se han podido preparar. */
export async function printExam({
  docIds,
  title,
  count,
  solutions,
  locale,
  theme,
  signal,
}: ExamOptions): Promise<string[]> {
  const sources = await readSources(docIds);
  const { cards, skipped } = await loadDeck(sources, { locale, theme, signal, screen: false });
  if (cards.length === 0) throw new Error('No queda ninguna tarjeta');
  const main = buildSheets(pickRandom(cards, count), { title, solutions }, reviewDictionaries[locale]);
  const { page } = studioDictionaries[locale];
  await printContent([main], {
    title: baseName(title),
    css: printCss(theme, { title, page }, { numbers: true, cover: null }) + examCss,
    signal,
  });
  return skipped;
}
