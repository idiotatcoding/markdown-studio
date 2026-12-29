import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';

/** Un iPad se presenta como un Mac, pero con pantalla táctil. */
const isAppleTouch = (): boolean =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

/**
 * CodeMirror los desactiva porque está pensado para código; aquí se escribe prosa. En iPhone y iPad,
 * `spellcheck` activa también las comillas y los guiones tipográficos, que estropean el Markdown:
 * allí solo se activan la autocorrección y las mayúsculas del teclado.
 */
export const spelling = (enabled: boolean): Extension =>
  enabled
    ? EditorView.contentAttributes.of({
        spellcheck: String(!isAppleTouch()),
        autocorrect: 'on',
        autocapitalize: 'sentences',
      })
    : [];
