import { highlightSelectionMatches, searchKeymap } from '@codemirror/search';
import type { Extension } from '@codemirror/state';
import { keymap } from '@codemirror/view';

export { openSearchPanel } from '@codemirror/search';

/** Buscar y reemplazar en el documento. Se descarga aparte para aligerar la carga inicial. */
export const searchTools: Extension = [highlightSelectionMatches(), keymap.of(searchKeymap)];
