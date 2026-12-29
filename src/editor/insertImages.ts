import type { EditorView } from '@codemirror/view';
import { dictionaries } from '../i18n';
import { notify } from '../state/notice';
import { getPreferences } from '../state/preferences';
import { replaceSelectionLater } from './pendingRanges';

const ACCEPT = 'image/png,image/jpeg,image/gif,image/webp,image/avif';

/** Guarda las imágenes en el dispositivo. null si no se ha podido con ninguna. */
export async function storeImages(images: File[]): Promise<string | null> {
  const { locale } = getPreferences();
  try {
    return await (await import('./pasteContent')).storeImages(images, locale);
  } catch {
    notify(dictionaries[locale].loadFailed);
    return null;
  }
}

/** Las añade en `at` o detrás del cursor, sin borrar la selección. */
export function insertImages(view: EditorView, images: File[], at?: number | null): void {
  if (images.length === 0 || view.state.readOnly) return;
  view.dispatch({ selection: { anchor: at ?? view.state.selection.main.to } });
  view.focus();
  void replaceSelectionLater(view, storeImages(images));
}

/** Hay que llamarla desde una pulsación, o el navegador no abre el selector. */
export function pickImages(view: EditorView): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = ACCEPT;
  input.multiple = true;
  input.addEventListener('change', () => {
    insertImages(view, [...(input.files ?? [])]);
  });
  input.click();
}
