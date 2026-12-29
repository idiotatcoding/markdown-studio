import { indentLess, indentMore } from '@codemirror/commands';
import { indentUnit } from '@codemirror/language';
import { type ChangeSpec, EditorSelection } from '@codemirror/state';
import type { EditorView, KeyBinding } from '@codemirror/view';

export type ListKind = 'bullet' | 'ordered' | 'task';

const HEADING = /^(#{1,6})(?:[ \t]+|$)/;
const LIST = /^([-+*][ \t]+\[[ xX]\]|[-+*]|\d+[.)])(?:[ \t]+|$)/;
const QUOTE = /^>[ \t]?/;

/** Sustituye el prefijo de cada línea seleccionada. `edit` recibe el texto sin sangría. */
function editPrefixes(
  view: EditorView,
  edit: (text: string, index: number) => { cut: number; insert: string } | null,
): void {
  const { state } = view;
  const { from, to } = state.selection.main;
  const first = state.doc.lineAt(from).number;
  const last = state.doc.lineAt(to).number;
  const changes: ChangeSpec[] = [];
  let index = 0;
  for (let number = first; number <= last; number++) {
    const line = state.doc.line(number);
    // Las líneas en blanco de una selección larga se quedan como están.
    if (first !== last && line.text.trim() === '') continue;
    const indent = /^\s*/.exec(line.text)?.[0].length ?? 0;
    const result = edit(line.text.slice(indent), index++);
    if (!result) continue;
    const start = line.from + indent;
    changes.push({ from: start, to: start + result.cut, insert: result.insert });
  }
  const set = state.changes(changes);
  view.dispatch({
    changes: set,
    selection: state.selection.map(set, 1),
    userEvent: 'input.format',
    scrollIntoView: true,
  });
}

function selectedTexts(view: EditorView): string[] {
  const { doc, selection } = view.state;
  const { from, to } = selection.main;
  const lines = doc.slice(doc.lineAt(from).from, doc.lineAt(to).to).toString().split('\n');
  const filled = lines.map((line) => line.trimStart()).filter((line) => line !== '');
  return filled.length > 0 ? filled : [''];
}

export function toggleHeading(view: EditorView, level: number): void {
  const active = selectedTexts(view).every((text) => HEADING.exec(text)?.[1]?.length === level);
  editPrefixes(view, (text) => ({
    cut: HEADING.exec(text)?.[0].length ?? 0,
    insert: active ? '' : `${'#'.repeat(level)} `,
  }));
}

function listKind(text: string): ListKind | null {
  const mark = LIST.exec(text)?.[1];
  if (!mark) return null;
  if (mark.endsWith(']')) return 'task';
  return /^\d/.test(mark) ? 'ordered' : 'bullet';
}

export function toggleList(view: EditorView, kind: ListKind): void {
  const active = selectedTexts(view).every((text) => listKind(text) === kind);
  editPrefixes(view, (text, index) => ({
    cut: LIST.exec(text)?.[0].length ?? 0,
    insert: active ? '' : { bullet: '- ', ordered: `${index + 1}. `, task: '- [ ] ' }[kind],
  }));
}

export function toggleQuote(view: EditorView): void {
  const active = selectedTexts(view).every((text) => QUOTE.test(text));
  editPrefixes(view, (text) => ({
    cut: active ? (QUOTE.exec(text)?.[0].length ?? 0) : 0,
    insert: active ? '' : '> ',
  }));
}

/** ¿Rodea `marker` a la selección? `**` y `*` comparten carácter: `***` es negrita y cursiva. */
function isWrapped(marker: string, before: string, after: string): boolean {
  const char = marker.charAt(0);
  let run = 0;
  while (before.at(-1 - run) === char && after.at(run) === char) run++;
  if (char !== '*') return run >= marker.length;
  return marker === '**' ? run >= 2 : run % 2 === 1;
}

/** Pone o quita un marcador a los lados de cada selección. */
export function toggleInline(view: EditorView, marker: string): void {
  const { state } = view;
  const size = marker.length;
  const spec = state.changeByRange((range) => {
    // Un espacio junto al marcador impediría que Markdown lo reconociera.
    const text = state.sliceDoc(range.from, range.to);
    const blank = text.trim() === '';
    const from = blank ? range.from : range.from + text.length - text.trimStart().length;
    const to = blank ? range.to : range.to - (text.length - text.trimEnd().length);
    const before = state.sliceDoc(Math.max(0, from - 3), from);
    const after = state.sliceDoc(to, to + 3);
    if (isWrapped(marker, before, after)) {
      return {
        changes: [
          { from: from - size, to: from },
          { from: to, to: to + size },
        ],
        range: EditorSelection.range(from - size, to - size),
      };
    }
    return {
      changes: [
        { from, insert: marker },
        { from: to, insert: marker },
      ],
      range: EditorSelection.range(from + size, to + size),
    };
  });
  view.dispatch(state.update(spec, { userEvent: 'input.format', scrollIntoView: true }));
}

/** Código en línea o, si la selección ocupa varias líneas, un bloque. */
export function toggleCode(view: EditorView): void {
  const { from, to } = view.state.selection.main;
  const text = view.state.sliceDoc(from, to);
  if (!text.includes('\n')) {
    toggleInline(view, '`');
    return;
  }
  // La valla debe ser más larga que cualquiera que haya dentro.
  const longest = Math.max(2, ...[...text.matchAll(/`{3,}/g)].map(([run]) => run.length));
  const fence = '`'.repeat(longest + 1);
  insertBlock(view, { from, to }, `${fence}\n${text.replace(/\n$/, '')}\n${fence}`, longest + 1);
}

/** Inserta `[texto](url)` y selecciona la parte que falta por escribir. */
export function insertLink(view: EditorView, image = false): void {
  const { state } = view;
  const prefix = image ? '![' : '[';
  const url = 'https://';
  const spec = state.changeByRange((range) => {
    const text = state.sliceDoc(range.from, range.to);
    const isUrl = /^https?:\/\/\S+$/.test(text);
    const insert = isUrl ? `${prefix}](${text})` : `${prefix}${text}](${url})`;
    const labelAt = range.from + prefix.length;
    const urlAt = labelAt + text.length + 2;
    return {
      changes: { from: range.from, to: range.to, insert },
      range:
        isUrl || text === ''
          ? EditorSelection.cursor(labelAt)
          : EditorSelection.range(urlAt, urlAt + url.length),
    };
  });
  view.dispatch(state.update(spec, { userEvent: 'input.format', scrollIntoView: true }));
}

/**
 * Sustituye un rango por un bloque separado del resto con líneas en blanco. El cursor queda en
 * `cursor` (posición dentro del bloque) o detrás de él.
 */
export function insertBlock(
  view: EditorView,
  { from, to }: { from: number; to: number },
  text: string,
  cursor = text.length,
): void {
  const { doc } = view.state;
  const before = doc.sliceString(Math.max(0, from - 2), from);
  const after = doc.sliceString(to, to + 2);
  const gap = (newlines: number) => '\n'.repeat(newlines);
  const lead = gap(from === 0 || before === '\n\n' ? 0 : before.endsWith('\n') ? (from === 1 ? 0 : 1) : 2);
  const trail = gap(after === '' ? 1 : after === '\n\n' ? 0 : after.startsWith('\n') ? 1 : 2);
  view.dispatch({
    changes: { from, to, insert: `${lead}${text}${trail}` },
    selection: { anchor: from + lead.length + cursor },
    userEvent: 'input.complete',
    scrollIntoView: true,
  });
}

/** Inserta un bloque detrás de la línea del cursor, sin partirla ni borrar la selección. */
export function appendBlock(view: EditorView, text: string, cursor?: number): void {
  const line = view.state.doc.lineAt(view.state.selection.main.to);
  const at = line.text.trim() === '' ? line.from : line.to;
  insertBlock(view, { from: at, to: line.to }, text, cursor);
}

const bind =
  (run: (view: EditorView) => void) =>
  (view: EditorView): boolean => {
    run(view);
    return true;
  };

export const formatKeymap: readonly KeyBinding[] = [
  { key: 'Mod-b', run: bind((view) => { toggleInline(view, '**'); }) },
  { key: 'Mod-i', run: bind((view) => { toggleInline(view, '*'); }) },
  {
    key: 'Tab',
    run: (view) => {
      const { state } = view;
      const { main } = state.selection;
      const inList = LIST.test(state.doc.lineAt(main.head).text.trimStart());
      if (!main.empty || state.selection.ranges.length > 1 || inList) return indentMore(view);
      view.dispatch(
        state.update(state.replaceSelection(state.facet(indentUnit)), {
          userEvent: 'input.indent',
          scrollIntoView: true,
        }),
      );
      return true;
    },
    shift: indentLess,
  },
];
