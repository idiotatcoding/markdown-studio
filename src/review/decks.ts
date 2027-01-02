import { getDocument } from '../documents/repository';
import { questionsOf } from '../renderer/analysis';
import type { DocumentId, DocumentSummary, Sha256, Timestamp } from '../types';
import { cardKeys, loadProgress } from './progress';
import { nextDue, pickCards } from './schedule';

export interface TodayDeck {
  doc: DocumentSummary;
  total: number;
  /** Las que ya se han repasado alguna vez y vuelven a tocar. */
  due: number;
  /** Las que no se han repasado nunca. */
  fresh: number;
  /** Cuándo vuelve la primera, si hoy no toca ninguna. Infinity: no hay ninguna empezada. */
  next: Timestamp;
}

/** Se analizan por partes: el worker tiene un tiempo máximo para cada una. */
const BATCH = 50;

/** Las tarjetas de cada documento, según la versión de su texto. */
const known = new Map<DocumentId, { hash: Sha256; keys: string[] }>();

async function readKeys(docs: readonly DocumentSummary[]): Promise<void> {
  const changed = docs.filter(({ id, contentHash }) => known.get(id)?.hash !== contentHash);
  for (let start = 0; start < changed.length; start += BATCH) {
    const batch = changed.slice(start, start + BATCH);
    const found = (await Promise.all(batch.map(({ id }) => getDocument(id)))).filter(
      (doc) => doc !== undefined,
    );
    const questions = await questionsOf(found.map(({ contenido }) => contenido));
    for (const [index, { id, contentHash }] of found.entries()) {
      known.set(id, { hash: contentHash, keys: await cardKeys(questions[index] ?? []) });
    }
  }
}

/** Los documentos con tarjetas y lo que toca hoy en cada uno, sin contar la papelera. */
export async function findDecks(
  docs: readonly DocumentSummary[],
  now: Timestamp,
): Promise<TodayDeck[]> {
  const current = docs.filter(({ enPapelera }) => !enPapelera);
  await readKeys(current);
  const decks = await Promise.all(
    current.map(async (doc) => {
      const keys = known.get(doc.id)?.keys ?? [];
      if (keys.length === 0) return [];
      const progress = await loadProgress(doc.id);
      return [
        {
          doc,
          total: keys.length,
          due: pickCards(keys, progress, now, 'due').length,
          fresh: pickCards(keys, progress, now, 'new').length,
          next: nextDue(keys, progress),
        },
      ];
    }),
  );
  return decks.flat();
}
