import { getDraftText, setDraftText } from '../state/draft';
import { getEditor } from './activeEditor';

/** Cambia un trozo del documento desde fuera del editor. Se puede deshacer en él. */
export function editDraft(from: number, to: number, insert: string): void {
  const { view } = getEditor();
  if (view) view.dispatch({ changes: { from, to, insert }, userEvent: 'input.properties' });
  else {
    const text = getDraftText();
    setDraftText(text.slice(0, from) + insert + text.slice(to));
  }
}
