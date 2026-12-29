import { useSyncExternalStore } from 'react';

/**
 * Texto del documento abierto. Vive fuera de React para que un fallo del editor
 * o de la vista previa no lo pierda. La Fase 3 lo conecta a IndexedDB.
 */
let text = '';
let dirty = false;
const listeners = new Set<() => void>();

function warnBeforeUnload(event: BeforeUnloadEvent): void {
  event.preventDefault();
}

export function getDraftText(): string {
  return text;
}

export function setDraftText(next: string): void {
  if (next === text) return;
  text = next;
  const nextDirty = next !== '';
  if (nextDirty !== dirty) {
    dirty = nextDirty;
    if (dirty) window.addEventListener('beforeunload', warnBeforeUnload);
    else window.removeEventListener('beforeunload', warnBeforeUnload);
  }
  listeners.forEach((listener) => {
    listener();
  });
}

export function subscribeDraft(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useDraftText(): string {
  return useSyncExternalStore(subscribeDraft, getDraftText);
}
