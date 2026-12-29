import { saveNow } from '../documents/actions';
import { session } from '../documents/session';
import { focusEditor } from '../editor/activeEditor';
import { dialog, openDialog, type PageDialog } from '../state/dialog';
import { getPreferences, setPreferences } from '../state/preferences';
import type { ViewMode } from '../types';

const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);

/** `K` pasa a ser `Ctrl+K`, o `Cmd+K` en un Mac. */
export const shortcut = (keys: string): string => `${isMac ? 'Cmd' : 'Ctrl'}+${keys}`;

/** Solo la del sistema: en un Mac, `Ctrl+K` y otras son de edición de texto. */
export const hasMod = (event: KeyboardEvent | MouseEvent): boolean =>
  isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;

/** Cambia de vista y lleva el foco a ella: donde estaba puede haberse ocultado. */
export function showView(viewMode: ViewMode): void {
  setPreferences({ viewMode });
  if (viewMode !== 'preview') focusEditor();
  else {
    requestAnimationFrame(() => {
      document.querySelector<HTMLElement>('.pane-preview')?.focus();
    });
  }
}

export const toggleView = (): void => {
  showView(getPreferences().viewMode === 'preview' ? 'editor' : 'preview');
};

const VIEWS: Partial<Record<string, ViewMode>> = { 1: 'editor', 2: 'preview', 3: 'split' };
const DIALOGS: Partial<Record<string, PageDialog>> = {
  k: 'commands',
  p: 'documents',
  o: 'headings',
  'shift+f': 'search',
};

function actionFor(event: KeyboardEvent): (() => void) | null {
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(event.code)?.[1];
  const letter = event.key.toLowerCase();
  // Con un teclado que no es latino, cuenta la posición de la tecla.
  const key = digit ?? (/^[a-z]$/.test(letter) ? letter : event.code.replace('Key', '').toLowerCase());
  const keys = event.shiftKey ? `shift+${key}` : key;
  if (keys === 's') return () => void saveNow();

  const page = DIALOGS[keys];
  const view = VIEWS[keys];
  const current = dialog.get()?.name;
  if (page) {
    return () => {
      // Otra ventana puede tener cambios sin guardar: no se sustituye.
      const free = !current || Object.values(DIALOGS).some((name) => name === current);
      const needsDocument = page === 'search' || page === 'documents';
      if (free && (!needsDocument || session.get().doc)) openDialog({ name: page });
    };
  }
  if (!view && keys !== 'e') return null;
  return () => {
    if (current) return;
    if (view) showView(view);
    else toggleView();
  };
}

/** Aunque la acción no se pueda hacer ahora, el navegador no abre su propia ventana. */
export function onShortcut(event: KeyboardEvent): void {
  if (!hasMod(event) || event.altKey) return;
  const action = actionFor(event);
  if (!action) return;
  event.preventDefault();
  action();
}
