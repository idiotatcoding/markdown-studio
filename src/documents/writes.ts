import { dictionaries } from '../i18n';
import { notify } from '../state/notice';
import { getPreferences } from '../state/preferences';
import { isQuotaError } from '../storage/database';
import type { DocumentId, MarkdownDocument, SnapshotReason } from '../types';
import { announceDocuments } from './changes';
import { library } from './library';
import { namesIn, uniqueName } from './model';
import { addDocuments, type ContentChange, replaceContents } from './repository';
import { reportWriteError } from './session';

/** Ejecuta un cambio y explica el fallo. Devuelve null si no se ha hecho. */
export async function attempt<T>(work: () => Promise<T>): Promise<T | null> {
  const t = dictionaries[getPreferences().locale];
  try {
    return await work();
  } catch (error) {
    if (isQuotaError(error)) reportWriteError(error);
    notify(isQuotaError(error) ? t.quotaExceeded : t.actionFailed);
    return null;
  }
}

/** Añade documentos con nombres que no se repitan dentro de su carpeta. */
export async function addWithUniqueNames(docs: MarkdownDocument[]): Promise<MarkdownDocument[]> {
  const known = [...library.get().docs];
  const named = docs.map((doc) => {
    const next = { ...doc, nombre: uniqueName(doc.nombre, namesIn(known, doc.carpeta)) };
    known.push(next);
    return next;
  });
  await addDocuments(named);
  await announceDocuments(named.map(({ id }) => id));
  return named;
}

/** Devuelve los documentos cambiados, o null si no se ha podido. */
export const applyContents = (
  changes: ContentChange[],
  reason: SnapshotReason,
): Promise<DocumentId[] | null> =>
  attempt(async () => {
    const changed = await replaceContents(changes, reason);
    await announceDocuments(changed);
    return changed;
  });
