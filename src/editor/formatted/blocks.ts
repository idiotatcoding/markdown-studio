import { syntaxTree } from '@codemirror/language';
import { type EditorState, type Extension, Prec, StateField } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView, keymap, type WidgetType } from '@codemirror/view';
import { findFrontmatter } from '../../frontmatter/block';
import { isRevealed, reveal } from './reveal';
import { DiagramWidget, FormulaBlockWidget, TableWidget } from './widgets';

/** Trozo de varias líneas que se sustituye entero. */
interface Block {
  from: number;
  to: number;
  widget: WidgetType;
}

interface Blocks {
  /** Donde acaban las propiedades del principio, que no son Markdown. */
  start: number;
  all: readonly Block[];
  shown: readonly Block[];
  decorations: DecorationSet;
}

/** Más propiedades que estas no se buscan: hay que hacerlo en cada tecla. */
const MAX_FRONTMATTER = 20_000;

function frontmatterEnd(state: EditorState): number {
  if (!state.doc.line(1).text.startsWith('---')) return 0;
  return findFrontmatter(state.sliceDoc(0, MAX_FRONTMATTER))?.end ?? 0;
}

/** Fórmulas `$$...$$` en bloque, que la gramática de Markdown no conoce. */
function findFormulas(state: EditorState, start: number): Block[] {
  const { doc } = state;
  const found: Block[] = [];
  let open: { from: number; text: string[] } | null = null;
  let position = 0;
  for (const text of doc.iterLines()) {
    const from = position;
    position += text.length + 1;
    let rest = text;
    if (!open) {
      if (from < start || !/^ {0,3}\$\$/.test(text)) continue;
      if (/Code/.test(syntaxTree(state).resolveInner(from + text.indexOf('$'), 1).name)) continue;
      open = { from, text: [] };
      rest = text.trimStart().slice(2);
    }
    const closed = rest.trimEnd().endsWith('$$');
    open.text.push(closed ? rest.trimEnd().slice(0, -2) : rest);
    if (!closed) continue;
    const tex = open.text.join('\n').trim();
    const to = from + text.length;
    if (tex && !tex.includes('$$')) {
      const source = state.sliceDoc(open.from, to);
      found.push({ from: open.from, to, widget: new FormulaBlockWidget(source, tex) });
    }
    open = null;
  }
  return found;
}

function findBlocks(state: EditorState, start: number): Block[] {
  const { doc } = state;
  const formulas = findFormulas(state, start);
  const found = [...formulas];
  // Solo las del primer nivel: dentro de una cita o de una lista se quedan como texto.
  for (let node = syntaxTree(state).topNode.firstChild; node; node = node.nextSibling) {
    const { name, from, to } = node;
    if (from < start || (name !== 'Table' && name !== 'FencedCode')) continue;
    if (doc.lineAt(from).from !== from || doc.lineAt(to).to !== to) continue;
    if (formulas.some((formula) => formula.from <= to && formula.to >= from)) continue;
    const source = doc.sliceString(from, to);
    if (name === 'Table') found.push({ from, to, widget: new TableWidget(source, state, from) });
    else {
      const info = node.getChild('CodeInfo');
      const code = node.getChild('CodeText');
      const closed = node.getChildren('CodeMark').length > 1;
      if (!info || !code || !closed) continue;
      if (!/^mermaid\b/i.test(doc.sliceString(info.from, info.to))) continue;
      const diagram = new DiagramWidget(source, doc.sliceString(code.from, code.to));
      found.push({ from, to, widget: diagram });
    }
  }
  return found.sort((a, b) => a.from - b.from);
}

function show(state: EditorState, start: number, all: readonly Block[]): Blocks {
  const shown = all.filter(({ from, to }) => !isRevealed(state, from, to));
  const decorations = Decoration.set(
    shown.map(({ from, to, widget }) => Decoration.replace({ widget, block: true }).range(from, to)),
  );
  return { start, all, shown, decorations };
}

export const blocks = StateField.define<Blocks>({
  create: (state) => {
    const start = frontmatterEnd(state);
    return show(state, start, findBlocks(state, start));
  },
  update: (value, { docChanged, state, startState }) => {
    if (docChanged || syntaxTree(state) !== syntaxTree(startState)) {
      const start = docChanged ? frontmatterEnd(state) : value.start;
      return show(state, start, findBlocks(state, start));
    }
    // Al activarse, el estado anterior todavía no tiene este campo.
    return state.field(reveal).ranges === startState.field(reveal, false)?.ranges
      ? value
      : show(state, value.start, value.all);
  },
  provide: (field) => EditorView.decorations.from(field, ({ decorations }) => decorations),
});

/** Con las flechas, el cursor entra en un bloque dibujado en lugar de saltárselo. */
function enterBlock(view: EditorView, forward: boolean): boolean {
  const { state } = view;
  const { main, ranges } = state.selection;
  if (!main.empty || ranges.length > 1) return false;
  const line = state.doc.lineAt(main.head);
  const beside = forward ? line.to + 1 : line.from - 1;
  const block = state.field(blocks).shown.find(({ from, to }) => from <= beside && to >= beside);
  if (!block) return false;
  // Una línea larga ocupa varias filas: antes hay que llegar a la última.
  const { head } = view.moveVertically(main, forward);
  if (head !== main.head && head >= line.from && head <= line.to) return false;
  view.dispatch({
    selection: { anchor: forward ? block.from : state.doc.lineAt(block.to).from },
    scrollIntoView: true,
    userEvent: 'select',
  });
  return true;
}

export const blockWidgets: Extension = [
  blocks,
  Prec.high(
    keymap.of([
      { key: 'ArrowDown', run: (view) => enterBlock(view, true) },
      { key: 'ArrowUp', run: (view) => enterBlock(view, false) },
    ]),
  ),
];
