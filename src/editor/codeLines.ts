import { syntaxTree } from '@codemirror/language';
import { type Extension, RangeSetBuilder } from '@codemirror/state';
import { Decoration, type DecorationSet, type EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';

/** El corrector no debe marcar código, direcciones ni etiquetas. */
const attributes = { spellcheck: 'false' };
const code = Decoration.line({ class: 'cm-code', attributes });
/** Una tabla se alinea como el código, pero lleva texto corriente. */
const table = Decoration.line({ class: 'cm-code' });
const unchecked = Decoration.mark({ attributes });
const BLOCKS = /^(FencedCode|CodeBlock|Table|HTMLBlock)$/;
const INLINE = /^(InlineCode|URL|HTMLTag)$/;

function decorate({ state, visibleRanges }: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  let done = -1;
  for (const { from, to } of visibleRanges) {
    syntaxTree(state).iterate({
      from,
      to,
      enter: (node) => {
        if (INLINE.test(node.name)) {
          // Una línea muy larga puede repartirse en varios tramos visibles.
          if (node.from > done) builder.add(node.from, node.to, unchecked);
          done = Math.max(done, node.to - 1);
          return false;
        }
        if (!BLOCKS.test(node.name)) return;
        const decoration = node.name === 'Table' ? table : code;
        const end = Math.min(node.to, to);
        for (let position = Math.max(node.from, from, done + 1); position <= end; ) {
          const line = state.doc.lineAt(position);
          if (line.from > done) builder.add(line.from, line.from, decoration);
          done = line.to;
          position = line.to + 1;
        }
        return false;
      },
    });
  }
  return builder.finish();
}

/** El texto se escribe con la letra del tema. Lo que se alinea por columnas, con la de código. */
export const codeLines: Extension = ViewPlugin.define(
  (view) => {
    const plugin = {
      decorations: decorate(view),
      update: (update: ViewUpdate) => {
        const parsed = syntaxTree(update.state) !== syntaxTree(update.startState);
        if (update.docChanged || update.viewportChanged || parsed) {
          plugin.decorations = decorate(update.view);
        }
      },
    };
    return plugin;
  },
  { decorations: (plugin) => plugin.decorations },
);
