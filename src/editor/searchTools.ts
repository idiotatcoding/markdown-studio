import { highlightSelectionMatches, searchKeymap } from '@codemirror/search';
import type { Extension } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { tableEditing } from './tables';

export { openSearchPanel } from '@codemirror/search';

/** Lo que no hace falta para empezar a escribir. Se descarga aparte para aligerar la carga inicial. */
export const searchTools: Extension = [
  highlightSelectionMatches(),
  keymap.of(searchKeymap),
  tableEditing,
];
