import { syntaxTree } from '@codemirror/language';
import { EditorState, type Extension, Prec, RangeSetBuilder } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';

const dimmed = Decoration.line({ class: 'cm-dimmed' });

/** Bloque de primer nivel que contiene el cursor, o la línea si está en blanco. */
function currentBlock(state: EditorState): { from: number; to: number } {
  const { head } = state.selection.main;
  const line = state.doc.lineAt(head);
  for (const [position, side] of [
    [head, -1],
    [line.from, 1],
  ] as const) {
    let node = syntaxTree(state).resolveInner(position, side);
    while (node.parent?.parent) node = node.parent;
    if (node.parent) return { from: Math.min(node.from, line.from), to: Math.max(node.to, line.to) };
  }
  return line;
}

function dim(view: EditorView): DecorationSet {
  const { state } = view;
  const block = currentBlock(state);
  const builder = new RangeSetBuilder<Decoration>();
  for (const { from, to } of view.visibleRanges) {
    for (let position = from; position <= to; ) {
      const line = state.doc.lineAt(position);
      if (line.to < block.from || line.from > block.to) builder.add(line.from, line.from, dimmed);
      position = line.to + 1;
    }
  }
  return builder.finish();
}

/** Atenúa los bloques sin cursor. */
export const focusMode: Extension = ViewPlugin.define(
  (view) => {
    const plugin = {
      decorations: dim(view),
      update: (update: ViewUpdate) => {
        const { docChanged, selectionSet, viewportChanged, state, startState } = update;
        const parsed = syntaxTree(state) !== syntaxTree(startState);
        if (docChanged || selectionSet || viewportChanged || parsed) {
          plugin.decorations = dim(update.view);
        }
      },
    };
    return plugin;
  },
  { decorations: (plugin) => plugin.decorations },
);

/**
 * Mantiene centrada la línea activa. El salto es inmediato, sin animación, así que no hay nada que
 * reducir con `prefers-reduced-motion`. Con el puntero no se mueve: descolocaría la selección.
 */
export const typewriterMode: Extension = [
  EditorState.transactionExtender.of((transaction) =>
    (transaction.docChanged || transaction.selection) && !transaction.isUserEvent('select.pointer')
      ? { effects: EditorView.scrollIntoView(transaction.newSelection.main.head, { y: 'center' }) }
      : null,
  ),
  // Media pantalla libre arriba y abajo, para centrar también la primera y la última línea.
  Prec.high(EditorView.theme({ '.cm-content': { paddingTop: '45vh', paddingBottom: '45vh' } })),
];
