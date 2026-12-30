import { cardsKey } from '../documents/repository';
import { read, write } from '../storage/database';
import { sha256 } from '../storage/hash';
import type { CardProgress, DeckProgress, DocumentId } from '../types';

/** Una clave por tarjeta. Dos con la misma pregunta se cuentan por separado. */
export async function cardKeys(questions: readonly string[]): Promise<string[]> {
  const seen = new Map<string, number>();
  return Promise.all(
    questions.map((question) => {
      const count = seen.get(question) ?? 0;
      seen.set(question, count + 1);
      return sha256(count === 0 ? question : `${question}\n${count}`);
    }),
  );
}

export const loadProgress = (docId: DocumentId): Promise<DeckProgress> =>
  read(
    async (tx) => ((await tx.objectStore('meta').get(cardsKey(docId)))?.value ?? {}) as DeckProgress,
  );

/** Solo cambia esa tarjeta: puede haber otra pestaña repasando el mismo documento. */
export const saveProgress = (docId: DocumentId, key: string, card: CardProgress): Promise<void> =>
  write(async (tx) => {
    // Se ha podido borrar en otra pestaña: su progreso no se queda atrás.
    if (!(await tx.objectStore('docs').getKey(docId))) return;
    const meta = tx.objectStore('meta');
    const saved = (await meta.get(cardsKey(docId)))?.value as DeckProgress | undefined;
    await meta.put({ key: cardsKey(docId), value: { ...saved, [key]: card } });
  });
