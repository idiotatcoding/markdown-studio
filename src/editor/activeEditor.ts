import { redoDepth, undoDepth } from '@codemirror/commands';
import { Annotation, EditorState, type Extension, type Transaction } from '@codemirror/state';
import { EditorView, ViewPlugin } from '@codemirror/view';
import { useSyncExternalStore } from 'react';
import { focusSoon } from '../ui/focus';

interface ActiveEditor {
  /** null hasta que se crea y mientras escribe el `textarea` de emergencia. */
  view: EditorView | null;
  failed: boolean;
  canUndo: boolean;
  canRedo: boolean;
}

const NONE: ActiveEditor = { view: null, failed: false, canUndo: false, canRedo: false };
let active = NONE;
const listeners = new Set<() => void>();

function set(next: ActiveEditor): void {
  if (
    next.view === active.view &&
    next.failed === active.failed &&
    next.canUndo === active.canUndo &&
    next.canRedo === active.canRedo
  ) {
    return;
  }
  active = next;
  listeners.forEach((listener) => {
    listener();
  });
}

const read = (view: EditorView): ActiveEditor => ({
  view,
  failed: false,
  canUndo: undoDepth(view.state) > 0,
  canRedo: redoDepth(view.state) > 0,
});

/** Da acceso al editor desde la barra de herramientas y la vista previa. */
export const activeEditor: Extension = [
  ViewPlugin.define((view) => {
    set(read(view));
    return {
      destroy: () => {
        if (active.view === view) set(NONE);
      },
    };
  }),
  EditorView.updateListener.of(({ view }) => {
    set(read(view));
  }),
];

/** El editor de emergencia lo avisa al aparecer y al desaparecer. */
export function setEditorFailed(failed: boolean): void {
  set({ ...active, failed });
}

/** Texto que llega del almacenamiento, no de la persona: también vale en solo lectura. */
const external = Annotation.define<boolean>();
export const isExternal = (transaction: Transaction): boolean =>
  transaction.annotation(external) === true;

export const readOnlyEditor: Extension = [
  EditorState.readOnly.of(true),
  // `readOnly` solo informa: los botones, las tareas y las inserciones pendientes no lo respetan.
  EditorState.changeFilter.of(isExternal),
];

/** Pone el texto en el editor cambiando solo lo distinto, para conservar el cursor y el scroll. */
export function replaceEditorText(text: string): void {
  const { view } = active;
  if (!view) return;
  const before = view.state.doc.toString();
  const limit = Math.min(before.length, text.length);
  let from = 0;
  while (from < limit && before[from] === text[from]) from++;
  let end = 0;
  while (end < limit - from && before.at(-1 - end) === text.at(-1 - end)) end++;
  view.dispatch({
    changes: { from, to: before.length - end, insert: text.slice(from, text.length - end) },
    annotations: external.of(true),
  });
}

/** Tras cerrar un menú o una ventana, que antes devuelven el foco a otro sitio. */
export function focusEditor(): void {
  focusSoon(() => {
    active.view?.focus();
    return active.view?.hasFocus ?? false;
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getEditor = (): ActiveEditor => active;

export function useEditor(): ActiveEditor {
  return useSyncExternalStore(subscribe, getEditor);
}
