import { getDraftText, setDraftText } from '../state/draft';
import { getEditor } from './activeEditor';

/** Marca de tarea, también dentro de citas y listas anidadas. */
const TASK = /^((?:[\s>]|[-+*]\s|\d+[.)]\s)*\[)([ xX])\]/;

/**
 * Cambia en el documento la casilla de una línea (desde 0). `rendered` es el texto que muestra la
 * vista previa: si esa línea ya no es la misma en el editor, no toca nada y devuelve false.
 */
export function setTask(line: number, checked: boolean, rendered: string): boolean {
  const lines = getDraftText().split('\n');
  const text = lines[line];
  const prefix = TASK.exec(text ?? '')?.[1];
  if (text === undefined || prefix === undefined || rendered.split('\n')[line] !== text) {
    return false;
  }
  const mark = checked ? 'x' : ' ';
  const { view } = getEditor();
  if (view?.state.readOnly) return false;
  if (view) {
    const from = view.state.doc.line(line + 1).from + prefix.length;
    view.dispatch({ changes: { from, to: from + 1, insert: mark }, userEvent: 'input.task' });
  } else {
    lines[line] = `${prefix}${mark}${text.slice(prefix.length + 1)}`;
    setDraftText(lines.join('\n'));
  }
  return true;
}
