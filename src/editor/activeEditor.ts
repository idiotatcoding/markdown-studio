import { redoDepth, undoDepth } from '@codemirror/commands';
import type { Extension } from '@codemirror/state';
import { EditorView, ViewPlugin } from '@codemirror/view';
import { useSyncExternalStore } from 'react';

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

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getEditor = (): ActiveEditor => active;

export function useEditor(): ActiveEditor {
  return useSyncExternalStore(subscribe, getEditor);
}
