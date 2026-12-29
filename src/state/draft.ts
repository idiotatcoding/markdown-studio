import { useSyncExternalStore } from 'react';

/**
 * Texto del documento abierto. Vive fuera de React para que un fallo del editor
 * o de la vista previa no lo pierda. `src/documents/session.ts` lo guarda.
 */
let text = '';
/** Texto del editor aún sin convertir en cadena: con 100 KB, hacerlo en cada tecla la frena. */
let pending: (() => string) | null = null;
let length = 0;
let dirty = false;
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => {
    listener();
  });
}

export function getDraftText(): string {
  if (pending) {
    text = pending();
    pending = null;
  }
  return text;
}

/** Longitud del borrador, sin tener que componer el texto. */
export const draftLength = (): number => length;

/** ¿Hay texto que todavía no está en el dispositivo? */
export function isDraftDirty(): boolean {
  return dirty;
}

/** La persona ha cambiado el texto. */
export function setDraftText(next: string): void {
  if (next === getDraftText()) return;
  text = next;
  length = next.length;
  dirty = true;
  emit();
}

/**
 * Como `setDraftText`, pero el texto se pide cuando hace falta. `read` debe devolver siempre lo
 * mismo, sin depender de que el editor siga vivo.
 */
export function setDraftSource(read: () => string, size: number): void {
  pending = read;
  length = size;
  dirty = true;
  emit();
}

/** El texto viene del dispositivo: no hay nada que guardar. */
export function loadDraft(next: string): void {
  pending = null;
  text = next;
  length = next.length;
  dirty = false;
  emit();
}

/** `saved` ya está en el dispositivo; si se ha seguido escribiendo, quedan cambios. */
export function markDraftSaved(saved: string): void {
  dirty = getDraftText() !== saved;
}

export function subscribeDraft(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useDraftText(): string {
  return useSyncExternalStore(subscribeDraft, getDraftText);
}
