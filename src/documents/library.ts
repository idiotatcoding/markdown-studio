import { createStore } from '../state/store';
import type { DocumentId, DocumentSummary, MarkdownDocument } from '../types';
import { summarize } from './model';
import { getAllDocuments, getTombstonedIds } from './repository';

export interface Library {
  status: 'loading' | 'ready' | 'unavailable';
  /** Primero, los modificados más tarde. */
  docs: readonly DocumentSummary[];
  /** Con conflicto de borrado sin resolver. */
  conflicts: ReadonlySet<DocumentId>;
}

export const library = createStore<Library>({ status: 'loading', docs: [], conflicts: new Set() });

const latestFirst = (a: DocumentSummary, b: DocumentSummary) => b.modificado - a.modificado;

let loading: Promise<void> | null = null;

export function loadLibrary(): Promise<void> {
  loading = load();
  return loading;
}

/** Termina cuando la lista se ha leído, o cuando se sabe que no se puede leer. */
export const libraryLoaded = (): Promise<void> => loading ?? Promise.resolve();

async function load(): Promise<void> {
  try {
    const [docs, tombstoned] = await Promise.all([getAllDocuments(), getTombstonedIds()]);
    library.set({
      status: 'ready',
      docs: docs.map(summarize).sort(latestFirst),
      conflicts: new Set(docs.map(({ id }) => id).filter((id) => tombstoned.has(id))),
    });
  } catch {
    library.set({ ...library.get(), status: 'unavailable' });
  }
}

/** Refleja el estado guardado de estos documentos. Los que no estén en `found` ya no existen. */
export async function updateLibrary(
  ids: readonly DocumentId[],
  found: readonly MarkdownDocument[],
): Promise<void> {
  const tombstoned = await getTombstonedIds();
  // La carga inicial pudo leer antes de estos cambios: se aplican después de ella.
  await loading;
  const current = library.get();
  if (current.status !== 'ready') return;
  const docs = [...current.docs.filter(({ id }) => !ids.includes(id)), ...found.map(summarize)];
  library.set({
    ...current,
    docs: docs.sort(latestFirst),
    conflicts: new Set(docs.map(({ id }) => id).filter((id) => tombstoned.has(id))),
  });
}
