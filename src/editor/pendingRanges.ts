import type { ChangeDesc } from '@codemirror/state';
import { EditorView } from '@codemirror/view';

interface Range {
  from: number;
  to: number;
}

const pending = new WeakMap<EditorView, Set<Range>>();

function mapRanges(ranges: Set<Range>, changes: ChangeDesc): void {
  for (const range of ranges) {
    range.from = changes.mapPos(range.from, 1);
    range.to = Math.max(range.from, changes.mapPos(range.to, -1));
  }
}

/** Mantiene al día los rangos que esperan un resultado mientras se sigue escribiendo. */
export const pendingRanges = EditorView.updateListener.of(({ view, docChanged, changes }) => {
  const ranges = pending.get(view);
  if (docChanged && ranges) mapRanges(ranges, changes);
});

/**
 * Sustituye la selección actual por un texto que tarda en llegar. Si no llega (`null`), no cambia
 * nada. Lo que se escriba entretanto se conserva.
 */
export async function replaceSelectionLater(
  view: EditorView,
  text: Promise<string | null>,
): Promise<void> {
  const { from, to } = view.state.selection.main;
  const range = { from, to };
  const ranges = pending.get(view) ?? new Set();
  pending.set(view, ranges.add(range));
  const insert = await text;
  ranges.delete(range);
  // Cerrado mientras tanto: `isConnected` es false tras destroy().
  if (insert === null || !view.dom.isConnected) return;
  const { main } = view.state.selection;
  const untouched = main.from === range.from && main.to === range.to;
  view.dispatch({
    changes: { ...range, insert },
    ...(untouched ? { selection: { anchor: range.from + insert.length } } : {}),
    userEvent: 'input.paste',
    scrollIntoView: untouched,
  });
}
