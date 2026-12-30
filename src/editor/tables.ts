import { completionStatus } from '@codemirror/autocomplete';
import { type EditorState, type Extension, Prec, StateField } from '@codemirror/state';
import { type EditorView, keymap, type Panel, showPanel } from '@codemirror/view';
import { type TableDictionary, tableDictionaries } from '../i18n/table';
import { getPreferences } from '../state/preferences';
import { type Align, type Cell, cellAt, type Table, tableAt, writeTable } from './tableModel';
import './tables.css';

/** Tabla y celda del cursor, o null si no se puede editar ahí. */
function current(state: EditorState): { table: Table; cell: Cell } | null {
  const { main, ranges } = state.selection;
  if (state.readOnly || ranges.length > 1) return null;
  const table = tableAt(state, main.head);
  if (!table || main.anchor < table.from || main.anchor > table.to) return null;
  return { table, cell: cellAt(state, table, main.head) };
}

/** Escribe la tabla y selecciona el contenido de una celda. */
function put(view: EditorView, table: Table, cell: Cell): void {
  const { from, to } = table;
  const { text, rangeOf } = writeTable(table);
  const range = rangeOf(cell);
  const same = view.state.sliceDoc(from, to) === text;
  view.dispatch({
    ...(same ? {} : { changes: { from, to, insert: text } }),
    selection: { anchor: from + range.from, head: from + range.to },
    userEvent: same ? 'select' : 'input.table',
    scrollIntoView: true,
  });
}

const emptyRow = ({ aligns }: Table): string[] => aligns.map(() => '');

const insertAt = <T>(list: readonly T[], index: number, item: T): T[] => [
  ...list.slice(0, index),
  item,
  ...list.slice(index),
];
const removeAt = <T>(list: readonly T[], index: number): T[] =>
  list.filter((_item, at) => at !== index);

type Edit = (table: Table, cell: Cell) => { table: Table; cell: Cell } | null;

const edits = {
  addRow: (table, { row, column }) => ({
    table: { ...table, rows: insertAt(table.rows, row + 1, emptyRow(table)) },
    cell: { row: row + 1, column },
  }),
  // Una tabla no puede quedarse sin cabecera.
  removeRow: (table, { row, column }) =>
    row === 0
      ? null
      : {
          table: { ...table, rows: removeAt(table.rows, row) },
          cell: { row: Math.min(row, table.rows.length - 2), column },
        },
  addBefore: (table, cell) => addColumn(table, cell, cell.column),
  addAfter: (table, cell) => addColumn(table, cell, cell.column + 1),
  removeColumn: (table, { row, column }) =>
    table.aligns.length === 1
      ? null
      : {
          table: {
            ...table,
            rows: table.rows.map((cells) => removeAt(cells, column)),
            aligns: removeAt(table.aligns, column),
          },
          cell: { row, column: Math.min(column, table.aligns.length - 2) },
        },
  left: (table, cell) => align(table, cell, 'left'),
  center: (table, cell) => align(table, cell, 'center'),
  right: (table, cell) => align(table, cell, 'right'),
} satisfies Partial<Record<keyof TableDictionary, Edit>>;

type EditName = keyof typeof edits;

function addColumn(table: Table, { row }: Cell, column: number) {
  return {
    table: {
      ...table,
      rows: table.rows.map((cells) => insertAt(cells, column, '')),
      aligns: insertAt(table.aligns, column, null),
    },
    cell: { row, column },
  };
}

function align(table: Table, cell: Cell, value: Align) {
  // Volver a elegir la misma la quita.
  const next = table.aligns[cell.column] === value ? null : value;
  return {
    table: { ...table, aligns: table.aligns.map((old, at) => (at === cell.column ? next : old)) },
    cell,
  };
}

export function editTable(view: EditorView, name: EditName): boolean {
  const found = current(view.state);
  const result = found && edits[name](found.table, found.cell);
  if (!result) return false;
  put(view, result.table, result.cell);
  return true;
}

/** Celda siguiente o anterior. Después de la última se añade una fila. */
function moveBy(view: EditorView, step: 1 | -1): boolean {
  const found = current(view.state);
  if (!found) return false;
  const { table, cell } = found;
  const columns = table.aligns.length;
  const index = cell.row * columns + cell.column + step;
  if (index < 0) return true;
  const target = { row: Math.floor(index / columns), column: index % columns };
  const rows = target.row < table.rows.length ? table.rows : [...table.rows, emptyRow(table)];
  put(view, { ...table, rows }, target);
  return true;
}

/** Celda de debajo. En una última fila vacía, sale de la tabla y la quita. */
function moveDown(view: EditorView): boolean {
  const { state } = view;
  const found = current(state);
  if (!found || completionStatus(state) === 'active') return false;
  const { table, cell } = found;
  const { head, empty } = state.selection.main;
  const line = state.doc.lineAt(head);
  // Detrás de la última barra se está escribiendo la tabla a mano.
  if (empty && state.sliceDoc(head, line.to).trim() === '' && /\|\s*$/.test(line.text)) return false;
  const last = table.rows.length - 1;
  if (cell.row === last && last > 0 && table.rows[last]?.every((text) => text === '')) {
    const rows = table.rows.slice(0, -1);
    const { text } = writeTable({ ...table, rows });
    const insert = `${text}\n${table.prefix}\n${table.prefix}`;
    view.dispatch({
      changes: { from: table.from, to: table.to, insert },
      selection: { anchor: table.from + insert.length },
      userEvent: 'input.table',
      scrollIntoView: true,
    });
    return true;
  }
  const rows = cell.row === last ? [...table.rows, emptyRow(table)] : table.rows;
  put(view, { ...table, rows }, { row: cell.row + 1, column: cell.column });
  return true;
}

/** Botones para la tabla del cursor, en la parte de abajo del editor. */
function tablePanel(view: EditorView): Panel {
  const dom = document.createElement('div');
  dom.className = 'table-tools';
  dom.setAttribute('role', 'group');
  let shown = '';
  const buttons = new Map<EditName, HTMLButtonElement>();
  for (const name of Object.keys(edits) as EditName[]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button';
    // El clic no quita el foco al editor.
    button.addEventListener('mousedown', (event) => {
      event.preventDefault();
    });
    button.addEventListener('click', () => {
      editTable(view, name);
      view.focus();
    });
    buttons.set(name, button);
    dom.append(button);
  }
  const update = () => {
    const { locale } = getPreferences();
    if (locale !== shown) {
      shown = locale;
      const texts = tableDictionaries[locale];
      dom.setAttribute('aria-label', texts.label);
      for (const [name, button] of buttons) button.textContent = texts[name];
    }
    const found = current(view.state);
    if (!found) return;
    const { table, cell } = found;
    for (const [name, button] of buttons) {
      const possible = name !== 'removeRow' || cell.row > 0;
      button.setAttribute('aria-disabled', String(!possible || (name === 'removeColumn' && table.aligns.length === 1)));
      if (name === 'left' || name === 'center' || name === 'right') {
        button.setAttribute('aria-pressed', String(table.aligns[cell.column] === name));
      }
    }
  };
  update();
  const { dataset } = document.documentElement;
  return {
    dom,
    update,
    // Para los estilos: `:has()` se comprobaría en cada pulsación.
    mount: () => {
      dataset.table = '';
    },
    destroy: () => {
      delete dataset.table;
    },
  };
}

const inTable = StateField.define<boolean>({
  create: (state) => current(state) !== null,
  update: (value, { docChanged, selection, state, startState }) =>
    docChanged || selection || state.readOnly !== startState.readOnly
      ? current(state) !== null
      : value,
  provide: (field) => showPanel.from(field, (inside) => (inside ? tablePanel : null)),
});

/** Tab y Entrar se mueven por las celdas, y unos botones cambian las filas y las columnas. */
export const tableEditing: Extension = [
  inTable,
  Prec.highest(
    keymap.of([
      { key: 'Tab', run: (view) => moveBy(view, 1), shift: (view) => moveBy(view, -1) },
      { key: 'Enter', run: moveDown },
    ]),
  ),
];
