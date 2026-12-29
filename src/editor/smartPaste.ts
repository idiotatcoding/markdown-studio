import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { dictionaries } from '../i18n';
import { notify } from '../state/notice';
import type { Locale } from '../types';
import { replaceSelectionLater } from './pendingRanges';
import { inCode } from './slashCommands';

/** Sin ninguna de estas etiquetas, el HTML no aporta nada al texto plano. */
const FORMATTED = /<(h[1-6]|strong|b|em|i|a|ul|ol|table|blockquote|img|code|del|s|hr)[\s>]/i;
const URL_ONLY = /^(?:https?:\/\/|mailto:)\S+$/i;

/** La conversión y el almacén de imágenes se descargan al pegar por primera vez. */
const loadContent = () => import('./pasteContent');

async function convert(html: string, plain: string, locale: Locale): Promise<string> {
  try {
    return (await (await loadContent()).convertHtml(html, locale)) || plain;
  } catch {
    return plain; // Sin red o con HTML imposible de convertir, al menos no se pierde el texto.
  }
}

async function storeImages(images: File[], locale: Locale): Promise<string | null> {
  try {
    return await (await loadContent()).storeImages(images, locale);
  } catch {
    notify(dictionaries[locale].loadFailed);
    return null;
  }
}

function handlePaste(event: ClipboardEvent, view: EditorView, locale: Locale): boolean {
  const { clipboardData } = event;
  const { state } = view;
  if (!clipboardData || state.readOnly || inCode(state, state.selection.main.from)) return false;

  const plain = clipboardData.getData('text/plain');
  const url = plain.trim();
  if (URL_ONLY.test(url) && !state.selection.main.empty) {
    const { main } = state.selection;
    const selected = state.sliceDoc(main.from, main.to);
    if (selected.includes('\n') || URL_ONLY.test(selected.trim())) return false;
    const target = url.replace(/\(/g, '%28').replace(/\)/g, '%29');
    view.dispatch(state.replaceSelection(`[${selected}](${target})`), {
      userEvent: 'input.paste',
      scrollIntoView: true,
    });
    return true;
  }

  // Los programas de oficina adjuntan una captura junto al texto: manda el texto.
  const images = [...clipboardData.files].filter((file) => file.type.startsWith('image/'));
  if (images.length > 0 && plain.trim() === '') {
    void replaceSelectionLater(view, storeImages(images, locale));
    return true;
  }

  // El HTML de un editor de código solo contiene colores.
  const html = clipboardData.getData('text/html');
  const fromCodeEditor = clipboardData.types.includes('vscode-editor-data');
  if (!html || fromCodeEditor || URL_ONLY.test(url) || !FORMATTED.test(html)) return false;
  void replaceSelectionLater(view, convert(html, plain, locale));
  return true;
}

export function smartPaste(locale: Locale): Extension {
  return EditorView.domEventHandlers({
    paste: (event, view) => {
      if (!handlePaste(event, view, locale)) return false;
      event.preventDefault();
      return true;
    },
  });
}
