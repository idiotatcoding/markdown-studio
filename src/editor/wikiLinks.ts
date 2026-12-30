import type { CompletionContext } from '@codemirror/autocomplete';
import { markdownLanguage } from '@codemirror/lang-markdown';
import type { EditorState, Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { hasMod } from '../navigation/shortcuts';
import { inCode } from './slashCommands';

/** Destino del `[[enlace]]` que hay en una posición, o null. */
export function linkAt(state: EditorState, position: number): string | null {
  const line = state.doc.lineAt(position);
  for (const { 0: link, 1: target = '', index } of line.text.matchAll(/\[\[([^[\]|]+)[^[\]]*\]\]/g)) {
    const from = line.from + index;
    if (position < from || position > from + link.length) continue;
    return inCode(state, from + 1) ? null : target.trim() || null;
  }
  return null;
}

/** `[[` propone documentos y `Ctrl` + clic abre el enlace. Lo demás se descarga al usarlo. */
export const wikiLinkEditing: Extension = [
  markdownLanguage.data.of({
    autocomplete: (context: CompletionContext) => {
      if (!context.matchBefore(/\[\[[^[\]|]*$/) || inCode(context.state, context.pos)) return null;
      return import('../navigation/completion').then(
        ({ completeLink }) => completeLink(context),
        () => null,
      );
    },
  }),
  EditorView.domEventHandlers({
    mousedown: (event, view) => {
      const position = hasMod(event) ? view.posAtCoords(event) : null;
      const target = position === null ? null : linkAt(view.state, position);
      if (target === null) return false;
      void import('../navigation/follow').then(({ followLink }) => followLink(target));
      return true;
    },
  }),
];
