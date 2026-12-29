import { createStore } from '../state/store';
import type { DocumentId } from '../types';

/** Documentos elegidos en la lista, o null si no se están eligiendo. */
export const selection = createStore<ReadonlySet<DocumentId> | null>(null);

/** Si ya estaban todos, los quita. */
export function toggleSelected(ids: readonly DocumentId[]): void {
  const current = selection.get() ?? new Set();
  const all = ids.every((id) => current.has(id));
  const next = new Set(current);
  for (const id of ids) {
    if (all) next.delete(id);
    else next.add(id);
  }
  selection.set(next);
}
