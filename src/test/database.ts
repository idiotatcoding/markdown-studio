import { write } from '../storage/database';
import type { DocumentSummary, MarkdownDocument } from '../types';
import { buildDocument } from '../documents/model';
import { getDocument } from '../documents/repository';

export const DAY = 24 * 60 * 60 * 1000;

export const clearDatabase = (): Promise<void> =>
  write(async (tx) => {
    for (const name of tx.objectStoreNames) await tx.objectStore(name).clear();
  });

/** Guarda un documento tal cual, sin pasar por la aplicación. */
export async function seed(fields: Partial<MarkdownDocument> = {}): Promise<MarkdownDocument> {
  const doc = await buildDocument({ nombre: 'Uno', contenido: 'texto', ...fields });
  await write(async (tx) => {
    await tx.objectStore('docs').put(doc);
    await tx.objectStore('meta').put({ key: 'initialized', value: true });
  });
  return doc;
}

export async function contentOf({ id }: Pick<DocumentSummary, 'id'>): Promise<string | undefined> {
  return (await getDocument(id))?.contenido;
}
