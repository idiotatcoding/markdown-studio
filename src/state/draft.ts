import { useSyncExternalStore } from 'react';

/**
 * Texto del documento abierto. Vive fuera de React para que un fallo del editor
 * o de la vista previa no lo pierda. `src/documents/session.ts` lo guarda.
 */
let text = '';
let dirty = false;
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => {
    listener();
  });
}

export function getDraftText(): string {
  return text;
}

/** ¿Hay texto que todavía no está en el dispositivo? */
export function isDraftDirty(): boolean {
  return dirty;
}

/** La persona ha cambiado el texto. */
export function setDraftText(next: string): void {
  if (next === text) return;
  text = next;
  dirty = true;
  emit();
}

/** El texto viene del dispositivo: no hay nada que guardar. */
export function loadDraft(next: string): void {
  text = next;
  dirty = false;
  emit();
}

/** `saved` ya está en el dispositivo; si se ha seguido escribiendo, quedan cambios. */
export function markDraftSaved(saved: string): void {
  dirty = text !== saved;
}

export function subscribeDraft(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useDraftText(): string {
  return useSyncExternalStore(subscribeDraft, getDraftText);
}
